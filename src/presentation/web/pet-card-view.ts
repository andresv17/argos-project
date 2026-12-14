/**
 * Carné digital de la mascota (Feature 023, Bloque H, `[GH:#103]`; T3672; REQ-CAR23-001..004, EDGE-023-010): función PURA que convierte los datos de una mascota en el modelo de vista del carné
 * (qué filas se dibujan, textos, nombre por tramos, QR como módulos, nombre de archivo y texto alternativo). Sin DOM ni canvas: el pintado vive en `pet-card-render.ts`, y esta pieza
 * no depende de la ficha (REQ-CAR23-004), de modo que las adopciones de la Feature 025 puedan reutilizarla con un objeto simple.
 *
 * Reglas (prototipo aprobado por Neo, T3671): un dato ausente no se dibuja (sin huecos ni «—»); sin foto se pinta la inicial; el nombre baja de tamaño por tramos y nunca se trunca;
 * el QR solo existe con un SVG de emergencia seguro (QR-1: lo aporta quien lo conoce, justo tras activar o regenerar) y NUNCA en una mascota fallecida; sin datos del dueño en el frente ni en el QR (el reverso del PNG los lleva solo con su interruptor, T4122).
 *
 * @implements REQ-CAR23-001, REQ-CAR23-002, REQ-CAR23-003, REQ-CAR23-004, EDGE-023-010
 */
import { parseQrModules } from './emergency-view.ts';
import { SEX_LABEL, SPECIES_LABEL, type ComputedAge, type PetProfile } from './view-model.ts';

/** Feature 024 (Bloque L, T4122; prototipo aprobado por Neo): carné CR80 horizontal (85,6 x 54 mm) a 600 ppp = 2022 x 1276 px por cara. El PNG apila frente y reverso con un margen. */
export const PET_CARD_FACE_WIDTH = 2022;
export const PET_CARD_FACE_HEIGHT = 1276;
/** Margen del lienzo alrededor de las caras y entre ellas (3 % del ancho de la cara). */
export const PET_CARD_MARGIN = 61;
export const PET_CARD_WIDTH = PET_CARD_FACE_WIDTH + 2 * PET_CARD_MARGIN;
export const PET_CARD_HEIGHT = 2 * PET_CARD_FACE_HEIGHT + 3 * PET_CARD_MARGIN;
/** Mayúsculas del PNG del carné (rótulos e inicial); única conversión a mayúsculas del carné (t2618). */
export const cardCaps = (text: string): string => text.toLocaleUpperCase('es');

/** Entrada simple y plana: no depende de `PetProfile` ni de la página. */
export interface PetCardInput {
  readonly name: string;
  /** Etiqueta ya en español («Perro»). */
  readonly speciesLabel: string;
  readonly breed?: string | null | undefined;
  /** «Hembra» / «Macho»; vacío o ausente = no se dibuja. */
  readonly sexLabel?: string | null | undefined;
  /** `YYYY-MM-DD`. */
  readonly birthDate?: string | null | undefined;
  readonly birthDateIsEstimate?: boolean | undefined;
  readonly age?: { readonly years: number; readonly months: number } | null | undefined;
  readonly microchipId?: string | null | undefined;
  /** Interruptores del usuario: microchip apagado y fecha de nacimiento encendida por defecto (decisión de Neo). */
  readonly includeMicrochip: boolean;
  readonly includeBirthDate: boolean;
  readonly deceased?: boolean | undefined;
  /** SVG del QR de emergencia; solo se conoce justo tras activar o regenerar la tarjeta (QR-1). */
  readonly qrSvg?: string | null | undefined;
  /** 024 (T4122, D24-17, REQ-CAR24-004): datos del responsable para el reverso; DTO interno, nunca entra en el QR ni en una respuesta pública. Solo se arma para la titular (D24-17-b). */
  readonly owner?: PetCardOwnerInput | null | undefined;
  /** 024 (T4122): alergias y dieta del reverso (lecturas autenticadas ya existentes). */
  readonly medicalAlerts?: PetCardMedicalAlertsInput | null | undefined;
  /** Interruptores del reverso (REQ-CAR24-005): apagados por defecto; ausente = apagado. */
  readonly includeOwner?: boolean | undefined;
  readonly includeMedicalAlerts?: boolean | undefined;
}

export interface PetCardOwnerInput {
  readonly name?: string | null | undefined;
  readonly phone?: string | null | undefined;
  readonly email?: string | null | undefined;
}

export interface PetCardMedicalAlertsInput {
  readonly allergies?: readonly string[] | null | undefined;
  readonly diet?: string | null | undefined;
}

export interface PetCardAlertRow {
  readonly label: string;
  readonly value: string;
}

/** Fila del bloque RESPONSABLE del reverso; `icon` elige el pictograma (usuario, teléfono, correo). */
export interface PetCardOwnerRow {
  readonly icon: 'user' | 'phone' | 'mail' | 'pin';
  readonly label: string;
  readonly value: string;
}

export interface PetCardRow {
  readonly label: string;
  readonly value: string;
  readonly mono?: boolean;
}

export interface PetCardModel {
  readonly name: string;
  /** Tamaño de letra del nombre en px del PNG según el tramo de longitud (14 / 28 / más caracteres): 8,6 / 6,6 / 5 % del ancho de la cara. */
  readonly nameFontPx: number;
  /** Especie y raza («Perro · Criollo»). */
  readonly subtitle: string;
  readonly initial: string;
  readonly rows: readonly PetCardRow[];
  /** Mascota fallecida: marca «En memoria» y sin QR. */
  readonly memorial: boolean;
  readonly kindLabel: string;
  /** Segunda línea de la cabecera («Registro en Tipi»). */
  readonly brandLine: string;
  /** QR real (módulos); `null` sin QR, y siempre en memoria. */
  readonly qr: { readonly dim: number; readonly modules: ReadonlyArray<readonly [number, number]> } | null;
  /** Cabecera del reverso (siempre «Información de contacto & salud»). */
  readonly backTitle: string;
  /**
   * Reverso (T4122, orden de Neo 2026-12-14 sobre D24-17): bloque RESPONSABLE (nombre, teléfono, correo, dirección) y caja de alertas (alergias, dieta, condición) SIEMPRE con todas sus filas;
   * sin dato o sin permiso, el valor queda vacío. Dirección y condición no existen en el modelo (siempre vacías). Sin insignias y sin QR.
   */
  readonly back: {
    readonly ownerHeading: string;
    readonly ownerRows: readonly PetCardOwnerRow[];
    readonly alertsHeading: string;
    /** Filas siempre presentes (Alergias, Dieta, Condición); `value` vacío si no hay dato. */
    readonly alertRows: readonly PetCardAlertRow[];
  };
  readonly footLeft: string;
  readonly footRight: string;
  readonly fileName: string;
  readonly altText: string;
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] as const;

export const PET_CARD_TEXTS = {
  kind: 'Carné de mascota',
  memorial: 'En memoria',
  backTitle: 'Información de contacto & salud',
  ownerHeading: 'Responsable',
  ownerNameLabel: 'Propietaria',
  ownerPhoneLabel: 'Teléfono',
  ownerEmailLabel: 'Email',
  alertsHeading: 'Alertas médicas & alergias',
  dietPrefix: 'Dieta: ',
  ownerAddressLabel: 'Dirección',
  alertAllergiesLabel: 'Alergias',
  alertDietLabel: 'Dieta',
  alertConditionLabel: 'Condición',
  brandLine: 'Registro en Tipi',
  footLeft: 'tipi.pet',
  footRight: 'Carné digital',
  /** Nota de la ficha cuando el carné sale sin QR (QR-1). */
  noQrNote: 'El código QR se incluye al activar o regenerar la tarjeta de emergencia.',
} as const;

/** Días reales del mes (con año bisiesto): el 31 de febrero no es una fecha. */
function daysInMonth(year: number, month: number): number {
  if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** `YYYY-MM-DD` → «12 ago 2023»; `null` si no es una fecha de calendario. Sin `Date` (sin zonas horarias). */
function formatCardDate(iso: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (m === null) return null;
  const month = Number(m[2]);
  const day = Number(m[3]);
  const year = Number(m[1]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return `${day} ${MONTHS[month - 1]} ${m[1]}`;
}

/** «3 años y 4 meses», «8 meses», «7 años»; «menos de un mes» si ambos son cero. */
function formatCardAge(age: { readonly years: number; readonly months: number }): string {
  const parts: string[] = [];
  if (age.years > 0) parts.push(`${age.years} ${age.years === 1 ? 'año' : 'años'}`);
  if (age.months > 0) parts.push(`${age.months} ${age.months === 1 ? 'mes' : 'meses'}`);
  return parts.length === 0 ? 'menos de un mes' : parts.join(' y ');
}

/** Microchip de 15 dígitos agrupado de a 3; cualquier otro formato se muestra tal cual. */
function formatChip(chip: string): string {
  const clean = chip.trim();
  return /^\d{15}$/.test(clean) ? (clean.match(/.{3}/g) ?? [clean]).join(' ') : clean;
}

/** Tramos del nombre (prototipo): hasta 14 caracteres grande, hasta 28 mediano, más largo pequeño; nunca se trunca. */
function nameFontPx(name: string): number {
  const length = [...name].length;
  return length > 28 ? 101 : length > 14 ? 133 : 174;
}

/** `carne-{nombre}.png`: minúsculas, sin tildes ni símbolos, máximo 40 caracteres del nombre. */
function cardFileName(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return `carne-${slug === '' ? 'mascota' : slug}.png`;
}

const clean = (value: string | null | undefined): string => (typeof value === 'string' ? value.trim() : '');

/** Reverso (T4122, D24-17, REQ-CAR24-003..005): filas solo con dato; el responsable y las alertas solo con su interruptor encendido. Máx. 3 alergias (R-CAR24-DATOS). */
function buildBack(input: PetCardInput): PetCardModel['back'] {
  const owner = input.includeOwner === true ? input.owner : null;
  const alerts = input.includeMedicalAlerts === true ? input.medicalAlerts : null;
  const ownerRows: PetCardOwnerRow[] = [
    { icon: 'user', label: PET_CARD_TEXTS.ownerNameLabel, value: clean(owner?.name) },
    { icon: 'phone', label: PET_CARD_TEXTS.ownerPhoneLabel, value: clean(owner?.phone) },
    { icon: 'mail', label: PET_CARD_TEXTS.ownerEmailLabel, value: clean(owner?.email) },
    { icon: 'pin', label: PET_CARD_TEXTS.ownerAddressLabel, value: '' }, // no existe en el modelo (D24-17-a)
  ];
  const allergies = (alerts?.allergies ?? []).map(clean).filter((a) => a !== '').slice(0, 3).join(', ');
  const alertRows: PetCardAlertRow[] = [
    { label: PET_CARD_TEXTS.alertAllergiesLabel, value: allergies },
    { label: PET_CARD_TEXTS.alertDietLabel, value: clean(alerts?.diet) },
    { label: PET_CARD_TEXTS.alertConditionLabel, value: '' }, // no existe en el modelo (D24-17-a)
  ];
  return { ownerHeading: PET_CARD_TEXTS.ownerHeading, ownerRows, alertsHeading: PET_CARD_TEXTS.alertsHeading, alertRows };
}

/** Alergias y dieta del reverso desde lecturas ya existentes (REQ-CAR24-004): primero las críticas; sin ellas, el último registro ALLERGY; dieta = último DIET_CHANGE. Sin dato, `null`. */
export function medicalAlertsFromRecords(
  criticalAllergies: readonly string[] | null | undefined,
  customParameters: ReadonlyArray<{ readonly category: string; readonly title: string; readonly recordedAt: string }> | null | undefined,
): PetCardMedicalAlertsInput | null {
  const latest = (category: string): string | undefined =>
    [...(customParameters ?? [])].filter((r) => r.category === category && clean(r.title) !== '').sort((a, b) => (a.recordedAt < b.recordedAt ? 1 : a.recordedAt > b.recordedAt ? -1 : 0))[0]?.title;
  const critical = (criticalAllergies ?? []).map(clean).filter((a) => a !== '');
  const fallback = latest('ALLERGY');
  const allergies = critical.length > 0 ? critical : fallback === undefined ? [] : [clean(fallback)];
  const diet = latest('DIET_CHANGE');
  if (allergies.length === 0 && diet === undefined) return null;
  return { allergies, diet: diet === undefined ? null : clean(diet) };
}

export function buildPetCardModel(input: PetCardInput): PetCardModel {
  const name = clean(input.name) === '' ? 'Mascota' : clean(input.name);
  const memorial = input.deceased === true;
  const breed = clean(input.breed);
  const subtitle = [clean(input.speciesLabel), breed].filter((part) => part !== '').join(' · ');

  const rows: PetCardRow[] = [];
  if (input.age !== null && input.age !== undefined) {
    const lived = formatCardAge(input.age);
    const approx = input.birthDateIsEstimate === true ? 'aprox. ' : '';
    rows.push({ label: memorial ? 'Vivió' : 'Edad', value: `${approx}${lived}` });
  }
  const born = input.includeBirthDate ? formatCardDate(clean(input.birthDate)) : null;
  if (born !== null) rows.push({ label: 'Nació', value: input.birthDateIsEstimate === true ? `aprox. ${born}` : born });
  if (clean(input.sexLabel) !== '') rows.push({ label: 'Sexo', value: clean(input.sexLabel) });
  if (input.includeMicrochip && clean(input.microchipId) !== '') rows.push({ label: 'Microchip', value: formatChip(clean(input.microchipId)), mono: true });

  const parsedQr = !memorial && typeof input.qrSvg === 'string' ? parseQrModules(input.qrSvg) : null;
  const qr = parsedQr === null ? null : { dim: parsedQr.dim, modules: parsedQr.modules };
  const back = buildBack(input);

  const spoken = [`Carné de ${name}`, clean(input.speciesLabel), breed, ...rows.map((r) => `${r.label.toLowerCase()} ${r.value}`)].filter((p) => p !== '');
  const backSpoken = [
    ...back.ownerRows.filter((r) => r.value !== '').map((r) => `${r.label.toLowerCase()} ${r.value}`),
    ...back.alertRows.filter((r) => r.value !== '').map((r) => `${r.label.toLowerCase()} ${r.value}`),
  ];
  const altText = `${spoken.join(', ')}${memorial ? '. En memoria' : ''}. Reverso${backSpoken.length === 0 ? ': sin datos de contacto ni de salud incluidos.' : `. ${backSpoken.join('. ')}.`}`;

  return {
    name,
    nameFontPx: nameFontPx(name),
    subtitle,
    initial: cardCaps([...name][0] ?? '?'),
    rows,
    memorial,
    kindLabel: memorial ? PET_CARD_TEXTS.memorial : PET_CARD_TEXTS.kind,
    brandLine: PET_CARD_TEXTS.brandLine,
    qr,
    backTitle: PET_CARD_TEXTS.backTitle,
    back,
    footLeft: PET_CARD_TEXTS.footLeft,
    footRight: PET_CARD_TEXTS.footRight,
    fileName: cardFileName(name),
    altText,
  };
}

/** Puente desde la ficha: arma la entrada plana con las etiquetas existentes (`SPECIES_LABEL`, `SEX_LABEL`). */
export function petCardInputFromProfile(
  profile: Pick<PetProfile, 'name' | 'species' | 'breed' | 'sex' | 'birthDate' | 'birthDateIsEstimate' | 'microchipId' | 'lifeStatus'> & { readonly speciesOther?: string | null },
  age: ComputedAge | null | undefined,
  options: {
    readonly includeMicrochip: boolean;
    readonly includeBirthDate: boolean;
    readonly qrSvg?: string | null;
    readonly owner?: PetCardOwnerInput | null;
    readonly medicalAlerts?: PetCardMedicalAlertsInput | null;
    readonly includeOwner?: boolean;
    readonly includeMedicalAlerts?: boolean;
  },
): PetCardInput {
  const other = clean(profile.speciesOther);
  return {
    name: profile.name,
    speciesLabel: profile.species === 'OTHER' && other !== '' ? other : SPECIES_LABEL[profile.species],
    breed: profile.breed,
    sexLabel: SEX_LABEL[profile.sex],
    birthDate: profile.birthDate,
    birthDateIsEstimate: profile.birthDateIsEstimate === true,
    age: age ?? null,
    microchipId: profile.microchipId,
    includeMicrochip: options.includeMicrochip,
    includeBirthDate: options.includeBirthDate,
    deceased: profile.lifeStatus === 'DECEASED',
    qrSvg: options.qrSvg ?? null,
    owner: options.owner ?? null,
    medicalAlerts: options.medicalAlerts ?? null,
    includeOwner: options.includeOwner === true,
    includeMedicalAlerts: options.includeMedicalAlerts === true,
  };
}
