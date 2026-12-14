/**
 * Carné digital de la mascota (Feature 023, Bloque H, `[GH:#103]`; T3672; REQ-CAR23-001..004, EDGE-023-010): función PURA que convierte los datos de una mascota en el modelo de vista del carné
 * (qué filas se dibujan, textos, nombre por tramos, QR como módulos, nombre de archivo y texto alternativo). Sin DOM ni canvas: el pintado vive en `pet-card-render.ts`, y esta pieza
 * no depende de la ficha (REQ-CAR23-004), de modo que las adopciones de la Feature 025 puedan reutilizarla con un objeto simple.
 *
 * Reglas (prototipo aprobado por Neo, T3671): un dato ausente no se dibuja (sin huecos ni «—»); sin foto se pinta la inicial; el nombre baja de tamaño por tramos y nunca se trunca;
 * el QR solo existe con un SVG de emergencia seguro (QR-1: lo aporta quien lo conoce, justo tras activar o regenerar) y NUNCA en una mascota fallecida; sin teléfono ni datos del dueño.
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
  /** Cabecera del reverso (siempre «Ficha de emergencia»). */
  readonly backTitle: string;
  /** Reverso: con QR, sin QR (aviso M-02) o en memoria. */
  readonly back: {
    readonly kind: 'qr' | 'noQr' | 'memorial';
    /** Texto de la caja del QR cuando no hay QR; `null` con QR. */
    readonly boxText: string | null;
    readonly heading: string;
    readonly text: string;
    /** Aviso literal M-02 (solo sin QR). */
    readonly alert: string | null;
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
  qrTitle: 'Ficha de emergencia',
  brandLine: 'Registro en Tipi',
  qrBody: 'Escanea el código con la cámara de tu teléfono para ver cómo ayudarle.',
  noQrBox: 'Sin código QR en este carné.',
  noQrHeading: 'Carné sin código QR',
  memorialBox: 'Este carné es un recuerdo: no lleva código QR.',
  memorialHeading: 'Siempre en nuestro recuerdo',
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
  const caption = [...name].length > 20 ? 'esta mascota' : name;
  const qr = parsedQr === null ? null : { dim: parsedQr.dim, modules: parsedQr.modules };
  const lived = rows.find((r) => r.label === 'Vivió')?.value;
  const back: PetCardModel['back'] = memorial
    ? { kind: 'memorial', boxText: PET_CARD_TEXTS.memorialBox, heading: PET_CARD_TEXTS.memorialHeading, text: lived === undefined ? '' : `${name} vivió ${lived}.`, alert: null }
    : qr === null
      ? { kind: 'noQr', boxText: PET_CARD_TEXTS.noQrBox, heading: PET_CARD_TEXTS.noQrHeading, text: '', alert: PET_CARD_TEXTS.noQrNote }
      : { kind: 'qr', boxText: null, heading: `Si encuentras a ${caption}`, text: PET_CARD_TEXTS.qrBody, alert: null };

  const spoken = [`Carné de ${name}`, clean(input.speciesLabel), breed, ...rows.map((r) => `${r.label.toLowerCase()} ${r.value}`)].filter((p) => p !== '');
  const altText = `${spoken.join(', ')}${memorial ? '. En memoria' : ''}${qr === null ? '.' : '. Incluye QR de la ficha de emergencia.'}`;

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
    backTitle: PET_CARD_TEXTS.qrTitle,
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
  options: { readonly includeMicrochip: boolean; readonly includeBirthDate: boolean; readonly qrSvg?: string | null },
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
  };
}
