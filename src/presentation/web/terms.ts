/**
 * Término visible del hogar compartido (022, #151, D22-04): única fuente de «Tipi» para este portal. `BRAND_NAME` (`brand.ts`) NO cambia.
 * Copia propia por portal (bundles aparte); `t3241` verifica paridad con el otro portal y con el servidor.
 *
 * @implements REQ-MAN22-001, REQ-MAN22-004, EDGE-022-012, REQ-MAN22-002, REQ-MAN22-003, REQ-MAN22-005, SC-022-005
 */
export const HOUSEHOLD_TERM = {
  singular: 'Tipi',
  plural: 'Tipis',
  singularLower: 'tipi',
  pluralLower: 'tipis',
} as const;

const S = HOUSEHOLD_TERM.singular;
const P = HOUSEHOLD_TERM.plural;
const SL = HOUSEHOLD_TERM.singularLower;
const PL = HOUSEHOLD_TERM.pluralLower;

/**
 * Frases completas con artículo/adjetivo concordados (EDGE-022-012): si el término provisional cambia de género, se edita aquí y no en cada pantalla.
 * Mayúscula en títulos, botones, pestañas y etiquetas y como nombre de una entidad concreta; minúscula en prosa genérica y plurales de uso general (D22-04).
 */
export const HOUSEHOLD_PHRASE = {
  s: S,
  p: P,
  sl: SL,
  pl: PL,
  una: `un ${S}`,
  Una: `Un ${S}`,
  la: `el ${S}`,
  La: `El ${S}`,
  esta: `este ${S}`,
  Esta: `Este ${S}`,
  esa: `ese ${S}`,
  del: `del ${S}`,
  al: `al ${S}`,
  ninguna: `ningún ${S}`,
  otra: `otro ${S}`,
  nueva: `nuevo ${S}`,
  delNueva: `del nuevo ${S}`,
  misma: `mismo ${S}`,
  ultima: `último ${S}`,
  toda: `todo el ${S}`,
  Toda: `Todo el ${S}`,
} as const;
