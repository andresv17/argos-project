/**
 * Transformación pura del sobre de respaldo v1.0.0 al v2.0.0 (, estado MIGRATING_LEGACY_ENVELOPE de
 * STATE-BACKUP-001, contracts/state-machines/backup-import.machine.json):
 * - ownerUserId de cada mascota y exportedByUserId = usuario autenticado;
 * - updatedAt = createdAt;
 * - exportedAt y todos los createdAt se normalizan a UTC canónico YYYY-MM-DDTHH:mm:ss.sssZ (INV-SORT-001).
 * Ningún otro campo cambia. El resultado es un candidato: la capa de aplicación lo revalida como v2 y, si no cumple,
 * el evento es MIGRATION_SCHEMA_INVALID (p. ej. un nombre con espacios extremos o un UUID que no es v4 en minúsculas,
 * que el formato v1 admitía).
 * Sin reloj ni entropía: solo aritmética de calendario (INV-ARCH-001, INV-ARCH-002).
 *
 * Especie en la lectura de respaldos antiguos (T233, REQ-BACKUP2-002, INV-PET2-001): `DOG` se lee como `CANINE` y `CAT`
 * como `FELINE`. El resto de la migración a 3.0.0 llega en T276.
 *
 * @implements STATE-BACKUP-001, REQ-BACKUP-002, REQ-BACKUP2-002, INV-PET2-001, INV-SORT-001, INV-ARCH-001, INV-ARCH-004, REQ-FAL7-009
 */

import type { BackupEnvelopeV1Legacy, BackupEnvelopeV2Legacy, LegacyPetProfileV2 } from '../../generated/index.ts';
import { fromEpochMillis, MS_PER_DAY, MS_PER_MINUTE } from '../auth/utc-timestamp.ts';
import { isIsoCalendarDate, toEpochDays } from '../shared/date-utils.ts';

/**
 * Formas de date-time que admite el validador v1 (ajv-formats): separador T, t o espacio; fracción de cualquier
 * longitud; zona Z, z, ±HH:MM, ±HHMM o ±HH.
 */
const RFC3339_DATE_TIME = /^(\d{4}-\d{2}-\d{2})[Tt ](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(?:[Zz]|([+-])(\d{2})(?::?(\d{2}))?)$/;

/**
 * Normaliza un date-time RFC 3339 a UTC canónico con milisegundos.
 * - La fracción se trunca a milisegundos (`.123456` → `.123`) y se completa con ceros (`.5` → `.500`).
 * - El desfase se resta: `2026-01-01T05:00:00-05:00` → `2026-01-01T10:00:00.000Z`.
 * - El segundo intercalar que admite el formato (`23:59:60` en UTC) se cuenta como un segundo más:
 *   `2026-12-31T23:59:60Z` → `2027-01-01T00:00:00.000Z`.
 * Un valor que no tiene esa forma se devuelve sin cambios, para que la revalidación v2 lo rechace.
 *
 * @implements STATE-BACKUP-001, INV-SORT-001
 */
export function normalizeToCanonicalUtc(value: string): string {
  const match = RFC3339_DATE_TIME.exec(value);
  const calendarDate = match?.[1];
  if (match === null || calendarDate === undefined || !isIsoCalendarDate(calendarDate)) return value;
  const [, date, hours, minutes, seconds, fraction, sign, offsetHours, offsetMinutes] = match as unknown as [
    string,
    string,
    string,
    string,
    string,
    string | undefined,
    string | undefined,
    string | undefined,
    string | undefined,
  ];
  const millis = Number((fraction ?? '').slice(0, 3).padEnd(3, '0'));
  const localMillis = toEpochDays(date) * MS_PER_DAY + ((Number(hours) * 60 + Number(minutes)) * 60 + Number(seconds)) * 1000 + millis;
  const offsetMillis =
    sign === undefined ? 0 : (sign === '-' ? -1 : 1) * (Number(offsetHours) * 60 + Number(offsetMinutes ?? 0)) * MS_PER_MINUTE;
  return fromEpochMillis(localMillis - offsetMillis);
}

type LegacyRecords = BackupEnvelopeV1Legacy['records'];
type V2Records = BackupEnvelopeV2Legacy['records'];

function migrateRecords<K extends keyof LegacyRecords>(records: LegacyRecords[K]): V2Records[K] {
  return records.map((record) => ({ ...record, createdAt: normalizeToCanonicalUtc(record.createdAt) })) as V2Records[K];
}

/**
 * Sobre v1 → candidato v2 para el usuario autenticado. No muta la entrada.
 *
 * T233 PENDIENTE: la migración 1.0.0 a 3.0.0 (DOG a CANINE, campos nuevos) sustituye a este paso; el resultado sigue en la forma 2.0.0 heredada.
 *
 * @implements STATE-BACKUP-001, REQ-BACKUP-002, INV-SORT-001
 */
export function migrateLegacyEnvelope(legacy: BackupEnvelopeV1Legacy, userId: string): BackupEnvelopeV2Legacy {
  const pets = legacy.pets.map((pet): LegacyPetProfileV2 => {
    const createdAt = normalizeToCanonicalUtc(pet.createdAt);
    return { ...pet, ownerUserId: userId, createdAt, updatedAt: createdAt };
  });
  return {
    schemaVersion: '2.0.0',
    exportedAt: normalizeToCanonicalUtc(legacy.exportedAt),
    exportedByUserId: userId,
    pets,
    records: {
      weights: migrateRecords<'weights'>(legacy.records.weights),
      bodyMeasurements: migrateRecords<'bodyMeasurements'>(legacy.records.bodyMeasurements),
      vaccinations: migrateRecords<'vaccinations'>(legacy.records.vaccinations),
      dewormings: migrateRecords<'dewormings'>(legacy.records.dewormings),
      medicalVisits: migrateRecords<'medicalVisits'>(legacy.records.medicalVisits),
      customParameters: migrateRecords<'customParameters'>(legacy.records.customParameters),
    },
  };
}

const LEGACY_SPECIES_TO_V3: Readonly<Record<string, string>> = { DOG: 'CANINE', CAT: 'FELINE' };

/**
 * Especie de un respaldo 1.0.0 o 2.0.0 en el vocabulario 3.0.0: DOG → CANINE, CAT → FELINE. Cualquier otro valor se
 * devuelve sin cambios, para que la validación final 3.0.0 lo acepte (ya es de las 8) o lo rechace (no lo es).
 * @implements REQ-BACKUP2-002, INV-PET2-001
 */
export function mapLegacySpecies(species: string): string {
  return Object.hasOwn(LEGACY_SPECIES_TO_V3, species) ? LEGACY_SPECIES_TO_V3[species]! : species;
}

/**
 * Sobre 1.0.0 (ya migrado a 2.0.0) o 2.0.0 con la especie de cada mascota leída en 3.0.0. No muta la entrada ni toca
 * ningún otro campo: los campos nuevos de la mascota y la forma 3.0.0 del sobre llegan con T276.
 * T233 PENDIENTE: el tipo de `species` queda en el vocabulario heredado hasta que T276 produzca el sobre 3.0.0 completo.
 * @implements REQ-BACKUP2-002, INV-PET2-001
 */
export function mapLegacyEnvelopeSpecies<E extends { readonly pets: ReadonlyArray<{ readonly species: string }> }>(
  envelope: E,
): Omit<E, 'pets'> & { readonly pets: ReadonlyArray<Omit<E['pets'][number], 'species'> & { readonly species: string }> } {
  const { pets, ...rest } = envelope;
  return { ...rest, pets: pets.map((pet) => ({ ...pet, species: mapLegacySpecies(pet.species) })) } as ReturnType<typeof mapLegacyEnvelopeSpecies<E>>;
}

/** Candidato 3.0.0: el resultado de una migración que el llamador debe validar con la MISMA validación final de un 3.0.0. */
export interface BackupEnvelopeV3Candidate {
  readonly schemaVersion: '3.0.0';
  readonly exportedAt: string;
  readonly pets: ReadonlyArray<Record<string, unknown>>;
  readonly records: Readonly<Record<string, ReadonlyArray<Record<string, unknown>>>>;
}

/**
 * Sobre 2.0.0 válido → candidato 3.0.0 (STATE-BACKUP-001, MIGRATING_LEGACY_ENVELOPE; T276):
 * - DOG → CANINE, CAT → FELINE; `speciesOther` y `neutered` y `microchipId` nulos; `birthDateIsEstimate` false;
 * - `category` derivada (`VACCINE` en vacunas, `DEWORMING` en desparasitaciones); `veterinarianName` y
 *   `veterinarianLicense` nulos; `batchOrClinic` nulo en desparasitaciones (las vacunas ya lo traen);
 * - se descartan `ownerUserId` de cada mascota y `exportedByUserId`: nada del archivo es autoridad de propiedad (P-14).
 * No muta la entrada. El resultado no está validado: la capa de aplicación lo valida como 3.0.0 y, si no cumple, el
 * evento es MIGRATION_SCHEMA_INVALID.
 *
 * @implements STATE-BACKUP-001, REQ-BACKUP2-002, INV-PET2-001, INV-BACKUP-001
 */
export function migrateEnvelopeV2ToV3(legacy: BackupEnvelopeV2Legacy): BackupEnvelopeV3Candidate {
  const pets = legacy.pets.map((pet) => {
    const { ownerUserId: _ownerUserId, ...rest } = pet as unknown as Record<string, unknown> & { species: string };
    // Los campos nuevos van primero y el resto conserva su orden: el mismo orden de clave que un 3.0.0 equivalente.
    return { speciesOther: null, birthDateIsEstimate: false, neutered: null, microchipId: null, ...rest, species: mapLegacySpecies(pet.species) };
  });
  const records = legacy.records as unknown as Record<string, ReadonlyArray<Record<string, unknown>>>;
  return {
    schemaVersion: '3.0.0',
    exportedAt: legacy.exportedAt,
    pets,
    records: {
      ...records,
      vaccinations: (records['vaccinations'] ?? []).map((r) => ({ category: 'VACCINE', veterinarianName: null, veterinarianLicense: null, ...r })),
      dewormings: (records['dewormings'] ?? []).map((r) => ({ category: 'DEWORMING', batchOrClinic: null, veterinarianName: null, veterinarianLicense: null, ...r })),
    },
  };
}

/** Sobre 3.1.0 en su forma estructural mínima: lo que produce la lectura de cualquier versión anterior. */
export interface BackupEnvelopeV31Shape {
  readonly schemaVersion: '3.1.0';
  readonly exportedAt: string;
  readonly pets: ReadonlyArray<Record<string, unknown>>;
  readonly records: Readonly<Record<string, ReadonlyArray<Record<string, unknown>>>>;
}

/**
 * Sobre 3.0.0 ya validado → sobre en forma 3.1.0 para el resto de la importación (T617, REQ-BACKUP2-002, REQ-RAZ-003, REQ-SIN-001):
 * cada mascota lleva `breedCode` nulo (el texto `breed` se conserva tal cual) y cada parámetro adicional `symptomType` y `severity` nulos.
 * No muta la entrada. Los campos que 3.0.0 ya traía no cambian.
 * @implements REQ-BACKUP2-002, REQ-RAZ-003, REQ-SIN-001, INV-RAZ-001
 */
export function liftEnvelopeV3ToV31<E extends { readonly exportedAt: string; readonly pets: ReadonlyArray<object>; readonly records: object }>(
  envelope: E,
): BackupEnvelopeV31Shape {
  const records = envelope.records as Readonly<Record<string, ReadonlyArray<Record<string, unknown>>>>;
  return {
    schemaVersion: '3.1.0',
    exportedAt: envelope.exportedAt,
    pets: envelope.pets.map((pet) => ({ ...pet, breedCode: null })),
    records: { ...records, customParameters: (records['customParameters'] ?? []).map((c) => ({ ...c, symptomType: null, severity: null })) },
  };
}

/** Sobre 3.2.0 en su forma estructural mínima: lo que produce la lectura de cualquier versión anterior o del propio 3.2.0 (007, REQ-FAL7-009). */
export interface BackupEnvelopeV32Shape {
  readonly schemaVersion: '3.2.0';
  readonly exportedAt: string;
  readonly pets: ReadonlyArray<Record<string, unknown>>;
  readonly records: Readonly<Record<string, ReadonlyArray<Record<string, unknown>>>>;
}

/**
 * Sobre 3.1.0 (o 3.2.0) ya validado -> sobre en forma 3.2.0 para el resto de la importación (T1022, REQ-FAL7-009, EDGE-007-006): cada mascota lleva
 * `lifeStatus` y `deceasedAt`; los respaldos que no los traen (1.0.0, 2.0.0, 3.0.0, 3.1.0 y los de 006) se leen `ALIVE` y sin fecha, y los que sí
 * los traen los conservan. No muta la entrada.
 * @implements REQ-FAL7-009, EDGE-007-006, REQ-FAL7-001, REQ-BIO8-004
 */
export function liftEnvelopeV31ToV32<E extends { readonly exportedAt: string; readonly pets: ReadonlyArray<object>; readonly records: object }>(envelope: E): BackupEnvelopeV32Shape {
  return {
    schemaVersion: '3.2.0',
    exportedAt: envelope.exportedAt,
    pets: envelope.pets.map((pet) => {
      const { biography, ...rest } = pet as { lifeStatus?: unknown; deceasedAt?: unknown; biography?: unknown };
      // REQ-BIO8-004 (008): la biografía del 3.3.0 se recorta y, vacía o nula, no deja la clave (la importación la guarda como NULL); 3.2.0 y anteriores no la traen.
      const trimmed = typeof biography === 'string' ? biography.trim() : '';
      return { ...rest, lifeStatus: rest.lifeStatus ?? 'ALIVE', deceasedAt: rest.deceasedAt ?? null, ...(trimmed === '' ? {} : { biography: trimmed }) };
    }),
    records: envelope.records as Readonly<Record<string, ReadonlyArray<Record<string, unknown>>>>,
  };
}

/** Sobre 3.4.0 en su forma estructural mínima: lo que produce la lectura de cualquier versión anterior o del propio 3.4.0 (017, REQ-PAR17-004). */
export interface BackupEnvelopeV34Shape {
  readonly schemaVersion: '3.4.0';
  readonly exportedAt: string;
  readonly pets: ReadonlyArray<Record<string, unknown>>;
  readonly records: Readonly<Record<string, ReadonlyArray<Record<string, unknown>>>>;
}

/**
 * Sobre 3.3.0 (o anterior ya elevado, o el propio 3.4.0) ya validado -> sobre en forma 3.4.0 para el resto de la importación (017, REQ-PAR17-004, EDGE-017-004):
 * cada parámetro adicional lleva `occurredTime`; los respaldos que no la traen (1.0.0 .. 3.3.0) se leen con `null`, SIN inventar la hora a partir de
 * `recordedAt` ni de `createdAt`, y los 3.4.0 conservan la suya. No muta la entrada.
 * @implements REQ-PAR17-004, EDGE-017-004
 */
export function liftEnvelopeV33ToV34<E extends { readonly exportedAt: string; readonly pets: ReadonlyArray<object>; readonly records: object }>(envelope: E): BackupEnvelopeV34Shape {
  const records = envelope.records as Readonly<Record<string, ReadonlyArray<Record<string, unknown>>>>;
  return {
    schemaVersion: '3.4.0',
    exportedAt: envelope.exportedAt,
    pets: envelope.pets as ReadonlyArray<Record<string, unknown>>,
    records: { ...records, customParameters: (records['customParameters'] ?? []).map((c) => ({ ...c, occurredTime: c['occurredTime'] ?? null })) },
  };
}
