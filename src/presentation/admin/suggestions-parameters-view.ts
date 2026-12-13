/**
 * Textos y reglas de la tarjeta «Sugerencias» de /admin → Parámetros (022, T3312; enmienda admin 1.10.0 APPROVED). Las validaciones previas al envío espejan las del servidor (que sigue siendo
 * la autoridad): enteros canónicos dentro del rango que informa el servidor y texto de cabecera de hasta 600 caracteres, sin caracteres de control. Sin identificadores ni correos.
 *
 * @implements REQ-SUG22-002, REQ-SUG22-008, REQ-SUG22-010, INV-022-005, REQ-CFG9-001
 */
import type { ParameterConstraints, ParameterKey } from './parameters-api.ts';

export const SUGGESTIONS_KEYS = ['suggestions.enabled', 'suggestions.daily_limit', 'suggestions.pending_cap', 'suggestions.header_text', 'suggestions.global_monthly_quota_max', 'suggestions.user_monthly_limit'] as const satisfies readonly ParameterKey[];
export type SuggestionsKey = (typeof SUGGESTIONS_KEYS)[number];
export const isSuggestionsKey = (key: string): key is SuggestionsKey => (SUGGESTIONS_KEYS as readonly string[]).includes(key);

export const SUGGESTIONS_CARD_TITLE = 'Sugerencias';
export const SUGGESTIONS_CARD_PURPOSE = 'Interruptor y cupos de la sección de sugerencias del portal; la cabecera se edita en la sección Sugerencias. Los cambios se aplican de inmediato.';
export const SUGGESTIONS_ENABLED_TEXT = 'Sugerencias habilitadas';
export const SUGGESTIONS_DISABLED_TEXT = 'Sugerencias deshabilitadas';
export const SUGGESTIONS_TOGGLE_HINT_OFF = 'Mientras estén deshabilitadas la sección desaparece por completo del portal y nadie puede enviar ni ver sugerencias en la zona pública.';
export const SUGGESTIONS_TOGGLE_HINT_ON = 'Las personas con sesión podrán enviar sugerencias, dentro de sus cupos, y la zona pública mostrará lo que esté planeado o en curso.';
export const SUGGESTIONS_SAVED_SUFFIX = 'guardado.';
export const SUGGESTIONS_HEADER_EMPTY = 'Texto por defecto';

export const SUGGESTIONS_FIELD = {
  // 023 (T3618, admin 1.15.1 APPROVED): topes mensuales del prototipo aprobado, en su orden (global al mes, personal por mes, personal al día).
  'suggestions.global_monthly_quota_max': { heading: 'Sugerencias globales al mes', label: 'Sugerencias globales al mes', help: 'Entre todas las personas se aceptan hasta este número de sugerencias por mes calendario. Al agotarse, nadie envía hasta el mes siguiente. No se reinicia por persona: se recupera subiendo el máximo.', kind: 'integer' },
  'suggestions.user_monthly_limit': { heading: 'Sugerencias personales por mes', label: 'Sugerencias personales por mes', help: 'Cada persona puede enviar hasta este número de sugerencias por mes calendario, además de su límite por día. Si el envío no se guarda, la unidad se devuelve. El reinicio de la cuenta de la persona lo pone a cero.', kind: 'integer' },
  'suggestions.daily_limit': { heading: 'Sugerencias personales al día', label: 'Sugerencias personales al día', help: 'Cada persona puede enviar hasta este número de sugerencias por día (día civil, hora local).', kind: 'integer' },
  'suggestions.pending_cap': { heading: 'Sugerencias pendientes por persona', label: 'Sugerencias pendientes por persona', help: 'Mientras la persona tenga este número de sugerencias esperando revisión no puede enviar otra; el cupo se libera cuando el equipo avanza con alguna.', kind: 'integer' },
  'suggestions.header_text': { heading: 'Texto de la cabecera', label: 'Texto de la cabecera (hasta 600 caracteres)', help: 'Se muestra dentro de la tarjeta de la pantalla de sugerencias. Solo texto: no escribas datos de personas. Vacío usa el texto por defecto.', kind: 'text' },
} as const satisfies Readonly<Record<Exclude<SuggestionsKey, 'suggestions.enabled'>, { readonly heading: string; readonly label: string; readonly help: string; readonly kind: 'integer' | 'text' }>>;
/** El texto de cabecera ya no se edita en Parámetros: vive en la sección «Sugerencias» junto a la foto y los operadores (orden de Neo, #34). La clave sigue en el catálogo de la API. */
/** Unidad junto al campo (prototipo T3614). */
export const SUGGESTIONS_UNIT: Readonly<Record<string, string>> = { 'suggestions.daily_limit': 'sugerencias al día', 'suggestions.pending_cap': 'sugerencias', 'suggestions.global_monthly_quota_max': 'sugerencias al mes', 'suggestions.user_monthly_limit': 'sugerencias por mes' };
/** Filas de la tarjeta, según el prototipo aprobado (T3618 reabierta): `suggestions.pending_cap` NO tiene fila en el prototipo y no se pinta (la clave sigue en el catálogo de la API); el texto de cabecera vive en «Cabecera y operadores». */
export const SUGGESTIONS_FIELD_KEYS = (Object.keys(SUGGESTIONS_FIELD) as ReadonlyArray<keyof typeof SUGGESTIONS_FIELD>).filter((k) => k !== 'suggestions.header_text' && k !== 'suggestions.pending_cap');

const INTEGER = /^[1-9][0-9]{0,6}$/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/;
export const HEADER_MAX = 600;
const INVISIBLE = /[\u00ad\u200b-\u200d\u2060\ufeff]/;

export type SuggestionsFieldCheck = { readonly ok: true; readonly value: string } | { readonly ok: false; readonly message: string };

export function validateSuggestionsField(key: keyof typeof SUGGESTIONS_FIELD, raw: string, constraints: ParameterConstraints): SuggestionsFieldCheck {
  if (SUGGESTIONS_FIELD[key].kind === 'text') {
    return raw.length <= HEADER_MAX && !CONTROL.test(raw) && !INVISIBLE.test(raw) ? { ok: true, value: raw } : { ok: false, message: `Escribe un texto de hasta ${HEADER_MAX} caracteres, sin caracteres de control ni invisibles (guion blando, espacios de ancho cero).` };
  }
  const min = constraints.min ?? 1;
  const max = constraints.max ?? 1;
  return INTEGER.test(raw) && Number(raw) >= min && Number(raw) <= max ? { ok: true, value: raw } : { ok: false, message: `Escribe un número entero entre ${min} y ${max}, sin espacios.` };
}
