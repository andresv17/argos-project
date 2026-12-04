/**
 * Invariantes puras de los 6 módulos de registros clínicos y biométricos (v2).
 * - REQ-REC-001 Peso, REQ-REC-002 Medidas, REQ-REC-003 Vacunación, REQ-REC-004 Desparasitación,
 *   REQ-REC-005 Citas y controles, REQ-REC-006 Parámetros adicionales.
 * - Precedencia: primero el esquema generado; un fallo sobre el valor de un campo con
 *   x-sdd-error devuelve su código (weightKg → ERR-REC-WEIGHT-OUT-OF-RANGE; medidas → ERR-REC-MEASUREMENT-OUT-OF-RANGE);
 *   un campo ausente, una propiedad no autorizada o cualquier otro fallo, ERR-SCHEMA-VALIDATION-FAILED (incluye
 *   INV-REC-006 vía NonEmptyTrimmedString). Después el dominio: máx. 2 decimales exactos (INV-REC-002/003),
 *   ventana temporal (INV-REC-001, en date-utils) y fecha siguiente estrictamente posterior (INV-REC-004/005).
 * - El peso (REQ-REC2-001, INV-REC2-002) se valida contra la tabla de su especie en gramos enteros (weight-limits.ts); por
 *   eso validar un peso exige la especie de la mascota. deltaKg se calcula en gramos enteros, sin redondeo (EDGE-034);
 *   la 002 retira deltaPercent del contrato.
 *
 * @implements REQ-REC2-001, INV-REC2-002, REQ-REC-001, REQ-REC-002, REQ-REC-003, REQ-REC-004, REQ-REC-005, REQ-REC-006, INV-REC-002, INV-REC-003, INV-REC-004, INV-REC-005, INV-REC-006, ERR-REC-DATE-BEFORE-BIRTH, ERR-REC-FUTURE-EVENT-DATE, ERR-REC-WEIGHT-OUT-OF-RANGE, ERR-REC-MEASUREMENT-OUT-OF-RANGE, ERR-REC-INVALID-BOOSTER-DATE, ERR-REC-INVALID-NEXT-DOSE-DATE, INV-ARCH-001, INV-ARCH-004
 */

import {
  DomainError,
  resolveFieldErrorCode,
  validateCreateDewormingInput,
  validateCreateMedicalVisitInput,
  validateCreateVaccinationInput,
  validateCreateWeightInput,
  validateUpdateDewormingInput,
  validateUpdateMedicalVisitInput,
  validateUpdateVaccinationInput,
  validateUpdateWeightInput,
  type BackupEnvelopeV3,
  type BodyMeasurementRecord,
  type components,
  type CreateBodyMeasurementInput,
  type CreateDewormingInput,
  type CreateMedicalVisitInput,
  type CreateVaccinationInput,
  type CreateWeightInput,
  type CustomParameterRecord,
  type DewormingRecord,
  type ErrorCode,
  type MedicalVisitRecord,
  type Species,
  type VaccinationRecord,
  type WeightRecord,
} from '../../generated/index.ts';
// Contrato 3.1.0 (feature 004): las entradas de medidas son enteras (REQ-MDC-001); los registros siguen en la forma 002 para leer los guardados con decimales.
// Síntomas (REQ-SIN-001): CustomParameter 3.1.0 con symptomType y severity.
import {
  validateBodyMeasurementRecord as validateBodyMeasurementRecordV31,
  validateDewormingRecord as validateDewormingRecordV31,
  validateMedicalVisitRecord as validateMedicalVisitRecordV31,
  validateVaccinationRecord as validateVaccinationRecordV31,
  validateWeightRecord as validateWeightRecordV31,
  validateCreateBodyMeasurementInput as validateCreateBodyMeasurementInputV31,
  validateUpdateBodyMeasurementInput as validateUpdateBodyMeasurementInputV31,
  type CreateCustomParameterInput as CreateCustomParameterInputV31,
} from '../../generated/v31/index.ts';
// Contrato 017 (REQ-PAR17-004, AD-17-35): la hora del síntoma `occurredTime`; sustituye a las formas 3.1.0 del parámetro en la frontera de 017 (004 no se edita).
import {
  validateCreateCustomParameterInputV17,
  validateCustomParameterRecordV17,
  validateUpdateCustomParameterInputV17,
} from '../../generated/v41/index.ts';
import { checkOccurredTimeZone } from './occurred-time-zone.ts';
import { validateEventDateWindow } from '../shared/date-utils.ts';
import { sortHistoricalRecords } from '../sorting/deterministic-sorter.ts';
import { assertWeightWithinSpeciesLimits, weightKgToGrams } from './weight-limits.ts';

export type WeightEntryView = components['schemas']['WeightEntryView'];
type RecordCollections = BackupEnvelopeV3['records'];
/** Las 6 colecciones del sobre v3: weights, bodyMeasurements, vaccinations, dewormings, medicalVisits, customParameters. */
export type RecordModule = keyof RecordCollections;
/**
 * Registro de un módulo. `revision` (REQ-BOR-005, D-16 A) es de solo lectura: los repositorios siempre la devuelven; es opcional en el tipo
 * porque el alta y las fixtures de las pruebas pueden omitirla (el almacenamiento la completa con 0).
 */
export type RecordOf<M extends RecordModule> = RecordCollections[M][number] & { readonly revision?: number };

/** Revisión del registro (0 si aún no la trae). @implements REQ-BOR-005 */
export const revisionOf = (record: unknown): number => {
  const revision = (record as { revision?: unknown } | null)?.revision;
  return typeof revision === 'number' ? revision : 0;
};

export interface RecordInputs {
  weights: CreateWeightInput;
  bodyMeasurements: CreateBodyMeasurementInput;
  vaccinations: CreateVaccinationInput;
  dewormings: CreateDewormingInput;
  medicalVisits: CreateMedicalVisitInput;
  customParameters: CreateCustomParameterInputV31 & { readonly occurredTime?: string | null; readonly occurredTimeZone?: string | null };
}

interface ValidatorWithErrors {
  (data: unknown): boolean;
  errors?: ReadonlyArray<{ instancePath: string; message?: string; params: Record<string, unknown> }> | null;
}

interface SchemaRef {
  readonly name: string;
  readonly validate: ValidatorWithErrors;
}

export interface RecordModuleRules {
  readonly record: SchemaRef;
  readonly input: SchemaRef;
  /** Fecha del evento sujeta a INV-REC-001. */
  readonly eventDateField: string;
  /** Campo de peso en kg, validado por especie (INV-REC2-002); null en los módulos sin peso. */
  readonly weightField: string | null;
  /** Campos numéricos con máx. 2 decimales y el código de su invariante (INV-REC-003). */
  readonly decimalFields: readonly string[];
  readonly decimalError: ErrorCode | null;
  /** Campos que en una entrada nueva o editada deben ser enteros (REQ-MDC-001); los registros ya guardados conservan sus decimales. */
  readonly integerInputFields: readonly string[];
  /** Fecha que debe ser estrictamente posterior a eventDateField y su código (INV-REC-004/005). */
  readonly nextDate: { readonly field: string; readonly error: ErrorCode } | null;
}

export type SymptomType = NonNullable<CreateCustomParameterInputV31['symptomType']>;
export type SymptomSeverity = NonNullable<CreateCustomParameterInputV31['severity']>;
/** Parámetro adicional con los campos de síntoma de la 004; son nulos fuera de la categoría SYMPTOM (REQ-SIN-001). */
export type CustomParameterWithSymptom = CustomParameterRecord & { readonly symptomType: SymptomType | null; readonly severity: SymptomSeverity | null };

/** Parámetro con la hora opcional del síntoma de 017 (`HH:mm`, hora de pared del hogar; `null` = solo fecha). */
export type CustomParameterWithOccurredTime = { readonly occurredTime: string | null };

/**
 * Los parámetros guardados antes de 017 no tienen `occurredTime`: se leen con `null`, sin inventar la hora a partir de `recordedAt` ni de `createdAt` (lectura tolerante, EDGE-017-004).
 * @implements REQ-PAR17-004, EDGE-017-004
 */
export function withOccurredTime<T extends object>(record: T): T & CustomParameterWithOccurredTime {
  const stored = (record as { occurredTime?: string | null }).occurredTime;
  return { ...record, occurredTime: stored ?? null };
}

/** Los parámetros guardados antes de la 004 no tienen symptomType ni severity: se leen con ambos nulos (REQ-SIN-001). @implements REQ-SIN-001 */
export function withSymptomFields(record: CustomParameterRecord): CustomParameterWithSymptom {
  const stored = record as CustomParameterRecord & { symptomType?: SymptomType | null; severity?: SymptomSeverity | null };
  return { ...record, symptomType: stored.symptomType ?? null, severity: stored.severity ?? null };
}

/**
 * Valida un registro guardado o importado contra su esquema 3.1.0 (con `revision` de solo lectura, REQ-BOR-005). El respaldo y las filas
 * anteriores a la 004 no la traen: se completa con 0 solo para esta comprobación. Los parámetros además completan `symptomType` y `severity`
 * nulos (catálogo cerrado y coherencia categoría/tipo, INV-SIN-001).
 * @implements REQ-BOR-005, REQ-SIN-001, INV-SIN-001
 */
function lenientRecordValidator(validate: ValidatorWithErrors, defaults: Readonly<Record<string, unknown>> = {}): ValidatorWithErrors {
  const wrapped: ValidatorWithErrors = Object.assign(
    (data: unknown): boolean => {
      let candidate: unknown = data;
      if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
        const record = data as Record<string, unknown>;
        candidate = { ...record, revision: record['revision'] ?? 0, ...Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, record[key] ?? value])) };
      }
      const ok = validate(candidate);
      wrapped.errors = validate.errors ?? null;
      return ok;
    },
    { errors: null as NonNullable<ValidatorWithErrors['errors']> | null },
  );
  return wrapped;
}
/**
 * T2801 (020, REQ-LOC20-002, EDGE-020-004): `occurredTimeZone` (IANA, opcional-nullable, solo en SYMPTOM) vive en `data` del parámetro. Los esquemas 017 de Create/Update/Record son cerrados y no la
 * conocen; este envoltorio la separa, la valida contra la base IANA del runtime (422 `ERR-SCHEMA-VALIDATION-FAILED` sin reflejar el valor) y valida el resto con el esquema de 017.
 * @implements REQ-LOC20-002, EDGE-020-004, NFR-020-003
 */
function withOccurredZone(validate: ValidatorWithErrors): ValidatorWithErrors {
  const wrapped: ValidatorWithErrors = Object.assign(
    (data: unknown): boolean => {
      if (typeof data !== 'object' || data === null || Array.isArray(data) || !('occurredTimeZone' in data)) {
        const ok = validate(data);
        wrapped.errors = validate.errors ?? null;
        return ok;
      }
      const { occurredTimeZone, ...rest } = data as Record<string, unknown>;
      const zone = checkOccurredTimeZone(occurredTimeZone);
      const category = rest['category'];
      if (!zone.ok || (zone.zone !== null && category !== undefined && category !== 'SYMPTOM')) {
        wrapped.errors = [{ instancePath: '/occurredTimeZone', message: 'no es una zona horaria válida para este registro', params: {} }];
        return false;
      }
      // Edición solo de la zona: el esquema de 017 exige al menos un campo además de `collection`; se valida con un campo neutro (la edición real no lo lleva).
      const probe = 'collection' in rest && Object.keys(rest).length === 1 ? { ...rest, notes: null } : rest;
      const ok = validate(probe);
      wrapped.errors = validate.errors ?? null;
      return ok;
    },
    { errors: null as NonNullable<ValidatorWithErrors['errors']> | null },
  );
  return wrapped;
}
const validateCreateCustomParameter = withOccurredZone(validateCreateCustomParameterInputV17 as ValidatorWithErrors);
const validateUpdateCustomParameter = withOccurredZone(validateUpdateCustomParameterInputV17 as ValidatorWithErrors);
const validateStoredWeight = lenientRecordValidator(validateWeightRecordV31 as ValidatorWithErrors);
const validateStoredBodyMeasurement = lenientRecordValidator(validateBodyMeasurementRecordV31 as ValidatorWithErrors);
const validateStoredVaccination = lenientRecordValidator(validateVaccinationRecordV31 as ValidatorWithErrors);
const validateStoredDeworming = lenientRecordValidator(validateDewormingRecordV31 as ValidatorWithErrors);
const validateStoredMedicalVisit = lenientRecordValidator(validateMedicalVisitRecordV31 as ValidatorWithErrors);
// 017: CustomParameterRecordV17 (con occurredTime obligatoria-nullable) sustituye a la forma 3.1.0; un registro previo sin la clave se lee con null (lectura tolerante).
const validateStoredCustomParameter = lenientRecordValidator(withOccurredZone(validateCustomParameterRecordV17 as ValidatorWithErrors), { symptomType: null, severity: null, occurredTime: null });

/** Comprobaciones de almacenamiento de los 6 módulos (SQLite y PostgreSQL): esquema 3.1.0 con `revision`. @implements REQ-BOR-005 */
export const STORED_RECORD_CHECKS: { readonly [M in RecordModule]: (value: unknown) => value is RecordOf<M> } = {
  weights: validateStoredWeight as unknown as (value: unknown) => value is RecordOf<'weights'>,
  bodyMeasurements: validateStoredBodyMeasurement as unknown as (value: unknown) => value is RecordOf<'bodyMeasurements'>,
  vaccinations: validateStoredVaccination as unknown as (value: unknown) => value is RecordOf<'vaccinations'>,
  dewormings: validateStoredDeworming as unknown as (value: unknown) => value is RecordOf<'dewormings'>,
  medicalVisits: validateStoredMedicalVisit as unknown as (value: unknown) => value is RecordOf<'medicalVisits'>,
  customParameters: validateStoredCustomParameter as unknown as (value: unknown) => value is RecordOf<'customParameters'>,
};

/** Comprobación de almacenamiento de un parámetro adicional (SQLite y PostgreSQL). @implements REQ-SIN-001, INV-SIN-001 */
export function isStoredCustomParameter(value: unknown): value is CustomParameterRecord {
  return validateStoredCustomParameter(value);
}

const ref = (name: string, validate: unknown): SchemaRef => ({ name, validate: validate as ValidatorWithErrors });
const MEASUREMENT_FIELDS = ['neckCm', 'chestCm', 'backLengthCm', 'waistCm'] as const;

/** Reglas por módulo, leídas de medical-records.schema.json y de la spec. */
export const RECORD_MODULES: Readonly<Record<RecordModule, RecordModuleRules>> = {
  weights: {
    record: ref('WeightRecord', validateStoredWeight),
    input: ref('CreateWeightInput', validateCreateWeightInput),
    eventDateField: 'recordedAt',
    weightField: 'weightKg',
    decimalFields: [],
    decimalError: null,
    integerInputFields: [],
    nextDate: null,
  },
  bodyMeasurements: {
    record: ref('BodyMeasurementRecord', validateStoredBodyMeasurement),
    input: ref('CreateBodyMeasurementInput', validateCreateBodyMeasurementInputV31),
    eventDateField: 'recordedAt',
    weightField: null,
    decimalFields: MEASUREMENT_FIELDS,
    decimalError: 'ERR-REC-MEASUREMENT-OUT-OF-RANGE',
    integerInputFields: MEASUREMENT_FIELDS,
    nextDate: null,
  },
  vaccinations: {
    record: ref('VaccinationRecord', validateStoredVaccination),
    input: ref('CreateVaccinationInput', validateCreateVaccinationInput),
    eventDateField: 'appliedAt',
    weightField: null,
    decimalFields: [],
    decimalError: null,
    integerInputFields: [],
    nextDate: { field: 'nextBoosterAt', error: 'ERR-REC-INVALID-BOOSTER-DATE' },
  },
  dewormings: {
    record: ref('DewormingRecord', validateStoredDeworming),
    input: ref('CreateDewormingInput', validateCreateDewormingInput),
    eventDateField: 'appliedAt',
    weightField: null,
    decimalFields: [],
    decimalError: null,
    integerInputFields: [],
    nextDate: { field: 'nextSuggestedDoseAt', error: 'ERR-REC-INVALID-NEXT-DOSE-DATE' },
  },
  medicalVisits: {
    record: ref('MedicalVisitRecord', validateStoredMedicalVisit),
    input: ref('CreateMedicalVisitInput', validateCreateMedicalVisitInput),
    eventDateField: 'visitDate',
    weightField: null,
    decimalFields: [],
    decimalError: null,
    integerInputFields: [],
    nextDate: null,
  },
  customParameters: {
    record: ref('CustomParameterRecord', validateStoredCustomParameter),
    input: ref('CreateCustomParameterInput', validateCreateCustomParameter),
    eventDateField: 'recordedAt',
    weightField: null,
    decimalFields: [],
    decimalError: null,
    integerInputFields: [],
    nextDate: null,
  },
};

/**
 * Regla 4 de la: el código anotado solo se aplica a fallos sobre el valor del campo anotado.
 * Ajv siempre llena `errors` cuando la validación falla.
 * @implements INV-REC-002, INV-REC-003, INV-REC-006, ERR-REC-WEIGHT-OUT-OF-RANGE, ERR-REC-MEASUREMENT-OUT-OF-RANGE
 */
function assertSchema(schema: SchemaRef, value: unknown): void {
  if (schema.validate(value)) return;
  const error = schema.validate.errors![0]!;
  const named = error.params['missingProperty'] ?? error.params['additionalProperty'];
  if (typeof named === 'string') {
    throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', `${schema.name}: ${named} ${String(error.message)}.`, named);
  }
  const field = error.instancePath.split('/')[1] ?? null;
  const annotated = resolveFieldErrorCode(schema.name, error.instancePath);
  if (annotated !== undefined) {
    throw new DomainError(annotated, undefined, field);
  }
  throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', `${schema.name}: ${field ?? '(raíz)'} ${String(error.message)}.`, field);
}

/**
 * Máx. 2 decimales exactos: el valor coincide con su redondeo a centésimas. El esquema generado usa
 * multipleOfPrecision 2, que tolera restos menores de 0.01 centésimas (p. ej. 46.5 + 1e-13), así que el dominio lo cierra.
 * @implements INV-REC-003
 */
export function hasAtMostTwoDecimals(value: number): boolean {
  return Number(value.toFixed(2)) === value;
}

/**
 * Reglas de dominio de un registro o entrada ya válidos según su esquema. El peso exige la especie de la mascota.
 * @implements INV-REC2-002, INV-REC-003, INV-REC-004, INV-REC-005, ERR-REC-DATE-BEFORE-BIRTH, ERR-REC-FUTURE-EVENT-DATE, ERR-REC-INVALID-BOOSTER-DATE, ERR-REC-INVALID-NEXT-DOSE-DATE
 */
function assertDomainRules(
  rules: RecordModuleRules,
  value: Record<string, unknown>,
  petBirthDate: string,
  currentDate: string,
  species: Species | undefined,
): void {
  if (rules.weightField !== null) {
    if (species === undefined) {
      throw new Error('El peso se valida con la especie de la mascota (INV-REC2-002): falta species.');
    }
    assertWeightWithinSpeciesLimits(species, value[rules.weightField] as number, rules.weightField);
  }
  for (const field of rules.decimalFields) {
    if (!hasAtMostTwoDecimals(value[field] as number)) {
      throw new DomainError(rules.decimalError!, `${field} admite como máximo 2 decimales.`, field);
    }
  }
  const eventDate = value[rules.eventDateField] as string;
  validateEventDateWindow(eventDate, petBirthDate, currentDate, rules.eventDateField);
  if (rules.nextDate !== null) {
    const { field, error } = rules.nextDate;
    const nextDate = value[field] as string;
    if (nextDate <= eventDate) {
      throw new DomainError(error, `${field} debe ser estrictamente posterior a ${rules.eventDateField}.`, field);
    }
  }
}

/**
 * REQ-MDC-001: una entrada nueva o editada lleva las medidas en centímetros enteros. El esquema 3.1.0 ya lo exige (multipleOf 1); el dominio lo
 * cierra porque un valor como 46.0000000000001 puede pasar el resto de coma flotante.
 * @implements REQ-MDC-001, ERR-REC-MEASUREMENT-OUT-OF-RANGE
 */
function assertIntegerInputFields(rules: RecordModuleRules, value: Record<string, unknown>): void {
  for (const field of rules.integerInputFields) {
    const measure = value[field];
    if (measure !== undefined && !Number.isInteger(measure)) {
      throw new DomainError(rules.decimalError!, `${field} se registra en centímetros enteros.`, field);
    }
  }
}

/**
 * Valida la entrada de alta de un módulo (petId llega por la ruta; id y createdAt los asigna el servidor).
 * @implements REQ-REC-001, REQ-REC-002, REQ-REC-003, REQ-REC-004, REQ-REC-005, REQ-REC-006
 */
export function validateRecordInput<M extends RecordModule>(
  module: M,
  input: unknown,
  petBirthDate: string,
  currentDate: string,
  species?: Species,
): RecordInputs[M] {
  const rules = RECORD_MODULES[module];
  assertSchema(rules.input, input);
  assertIntegerInputFields(rules, input as Record<string, unknown>);
  assertDomainRules(rules, input as Record<string, unknown>, petBirthDate, currentDate, species);
  return input as RecordInputs[M];
}

/** Módulos con edición parcial (PATCH): los 6 (REQ-REC2-003). */
export type EditableRecordModule = RecordModule;
const UPDATE_SCHEMAS: Readonly<Record<EditableRecordModule, { readonly collection: string; readonly schema: SchemaRef }>> = {
  weights: { collection: 'weights', schema: ref('UpdateWeightInput', validateUpdateWeightInput) },
  bodyMeasurements: { collection: 'measurements', schema: ref('UpdateBodyMeasurementInput', validateUpdateBodyMeasurementInputV31) },
  vaccinations: { collection: 'vaccinations', schema: ref('UpdateVaccinationInput', validateUpdateVaccinationInput) },
  dewormings: { collection: 'dewormings', schema: ref('UpdateDewormingInput', validateUpdateDewormingInput) },
  medicalVisits: { collection: 'visits', schema: ref('UpdateMedicalVisitInput', validateUpdateMedicalVisitInput) },
  customParameters: { collection: 'custom-parameters', schema: ref('UpdateCustomParameterInput', validateUpdateCustomParameter) },
};

/** Módulo de la colección de la ruta `/records/{collection}` (RecordCollection del contrato); undefined si no existe. */
export function moduleOfCollection(collection: string): RecordModule | undefined {
  return (Object.keys(UPDATE_SCHEMAS) as RecordModule[]).find((m) => UPDATE_SCHEMAS[m].collection === collection);
}

/**
 * Edición parcial (REQ-REC2-003): valida el cuerpo contra UpdateXInput (la propiedad collection es obligatoria y debe ser la
 * de la ruta; sin ella o con otra, ERR-SCHEMA-VALIDATION-FAILED), lo fusiona con el registro vigente y revalida el
 * registro completo con las reglas de dominio (fecha del evento, próxima fecha posterior). El id y petId no cambian.
 * @implements REQ-REC2-003, REQ-REC2-002, INV-REC-004
 */
export function applyRecordUpdate<M extends EditableRecordModule>(
  module: M,
  existing: RecordOf<M>,
  input: unknown,
  petBirthDate: string,
  currentDate: string,
  species?: Species,
): RecordOf<M> {
  const { schema, collection } = UPDATE_SCHEMAS[module];
  assertSchema(schema, input);
  const { collection: declared, ...changes } = input as Record<string, unknown>;
  if (declared !== collection) {
    throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', `${schema.name}: collection no coincide con la ruta.`, 'collection');
  }
  assertIntegerInputFields(RECORD_MODULES[module], changes);
  return validateRecord(module, { ...(existing as object), ...changes }, petBirthDate, currentDate, species);
}

/**
 * Valida un registro completo de un módulo (alta ya construida, o importación de respaldo).
 * @implements REQ-REC-001, REQ-REC-002, REQ-REC-003, REQ-REC-004, REQ-REC-005, REQ-REC-006
 */
export function validateRecord<M extends RecordModule>(
  module: M,
  record: unknown,
  petBirthDate: string,
  currentDate: string,
  species?: Species,
): RecordOf<M> {
  const rules = RECORD_MODULES[module];
  assertSchema(rules.record, record);
  assertDomainRules(rules, record as Record<string, unknown>, petBirthDate, currentDate, species);
  return record as RecordOf<M>;
}

/** @implements REQ-REC2-001, INV-REC2-002 */
export function validateWeightRecordDomain(record: WeightRecord, petBirthDate: string, currentDate: string, species: Species): WeightRecord {
  return validateRecord('weights', record, petBirthDate, currentDate, species);
}

/** @implements REQ-REC-002, INV-REC-003 */
export function validateBodyMeasurementRecordDomain(
  record: BodyMeasurementRecord,
  petBirthDate: string,
  currentDate: string,
): BodyMeasurementRecord {
  return validateRecord('bodyMeasurements', record, petBirthDate, currentDate);
}

/** @implements REQ-REC-003, INV-REC-004 */
export function validateVaccinationRecordDomain(
  record: VaccinationRecord,
  petBirthDate: string,
  currentDate: string,
): VaccinationRecord {
  return validateRecord('vaccinations', record, petBirthDate, currentDate);
}

/** @implements REQ-REC-004, INV-REC-005 */
export function validateDewormingRecordDomain(record: DewormingRecord, petBirthDate: string, currentDate: string): DewormingRecord {
  return validateRecord('dewormings', record, petBirthDate, currentDate);
}

/** @implements REQ-REC-005, INV-REC-006 */
export function validateMedicalVisitRecordDomain(
  record: MedicalVisitRecord,
  petBirthDate: string,
  currentDate: string,
): MedicalVisitRecord {
  return validateRecord('medicalVisits', record, petBirthDate, currentDate);
}

/** @implements REQ-REC-006, INV-REC-006 */
export function validateCustomParameterRecordDomain(
  record: CustomParameterRecord,
  petBirthDate: string,
  currentDate: string,
): CustomParameterRecord {
  return validateRecord('customParameters', record, petBirthDate, currentDate);
}

/**
 * INV-REC-006 para textos obligatorios fuera de los esquemas de registros (lo usa la capa de aplicación v1 hasta):
 * trim().length >= 1, sin espacios extremos y como máximo maxLength caracteres.
 * @implements INV-REC-006
 */
export function validateNonEmptyTrimmedField(value: string, fieldName: string, maxLength: number): string {
  if (value.length < 1 || value.length > maxLength || value !== value.trim()) {
    throw new DomainError(
      'ERR-SCHEMA-VALIDATION-FAILED',
      `El campo obligatorio '${fieldName}' no puede estar vacío, tener espacios extremos ni exceder ${maxLength} caracteres.`,
      fieldName,
    );
  }
  return value;
}

/**
 * REQ-REC2-001: serie de evolución en el orden de INV-SORT-001 (más reciente primero). Cada entrada compara con la
 * medición inmediata anterior en ese orden; la primera medición cronológica lleva deltaKg null. deltaKg se calcula con la
 * diferencia de gramos enteros dividida por 1000, sin redondeo (equivale a la unidad más fina de la especie: centésimas
 * para CANINE y FELINE, milésimas para las demás). La 002 retira deltaPercent del contrato.
 * @implements REQ-REC2-001, INV-REC2-002
 */
export function computeWeightEvolutionSeries(records: readonly WeightRecord[]): WeightEntryView[] {
  const sorted = sortHistoricalRecords(records);
  return sorted.map((record, index) => {
    const previous = sorted[index + 1];
    if (previous === undefined) {
      return { record, deltaKg: null };
    }
    return { record, deltaKg: (weightKgToGrams(record.weightKg) - weightKgToGrams(previous.weightKg)) / 1000 };
  });
}
