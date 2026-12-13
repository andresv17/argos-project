/**
 * Textos y reglas de la tarjeta «Asistente para veterinarios» de /admin → Parámetros (022, Bloque G; enmienda admin 1.11.0 APPROVED): interruptor `ai.vet.enabled` (nace APAGADO, independiente de
 * `ai.owner.enabled`, INV-022-005) y `ai.vet.daily_quota` (defecto 10; rango 1..1000, entero canónico). El servidor sigue siendo la autoridad.
 *
 * @implements REQ-VET22-003, REQ-VET22-004, INV-022-005
 */
import type { ParameterConstraints, ParameterKey } from './parameters-api.ts';

export const VET_KEYS = ['ai.vet.enabled', 'ai.vet.daily_quota', 'ai.vet.link_total_cap'] as const satisfies readonly ParameterKey[];
export type VetKey = (typeof VET_KEYS)[number];
export const isVetKey = (key: string): key is VetKey => (VET_KEYS as readonly string[]).includes(key);

export const VET_CARD_TITLE = 'Asistente IA veterinario';
export const VET_CARD_PURPOSE = 'Interruptor y cupo del asistente de la vista compartida con el veterinario. Es independiente de «Asistente IA»; los cambios se aplican de inmediato.';
export const VET_ENABLED_TEXT = 'Asistente para veterinarios habilitado';
export const VET_DISABLED_TEXT = 'Asistente para veterinarios deshabilitado';
export const VET_TOGGLE_HINT_OFF = 'Mientras esté deshabilitado la sección desaparece de la vista compartida y la ruta responde como un enlace inexistente.';
export const VET_TOGGLE_HINT_ON = 'Quien abra un enlace vigente podrá preguntar al asistente, dentro del cupo por enlace y por conexión y de los topes de gasto.';
export const VET_SAVED_SUFFIX = 'guardado.';
export const VET_FIELD = {
  heading: 'Consultas al día',
  label: 'Consultas al día',
  help: 'Cada enlace y cada conexión (IP) pueden hacer hasta este número de preguntas por día (día civil, hora local). Defecto 5. Se agota el primero que llegue al tope.',
  kind: 'integer',
} as const;
/** 023 (T3616, admin 1.15.0 APPROVED, D23-25 a): consultas de toda la vida del enlace; cuentan también las rechazadas por estar fuera del tema. */
export const VET_LINK_FIELD = {
  heading: 'Consultas por enlace',
  label: 'Consultas por enlace',
  help: 'Cuántas preguntas permite cada enlace en toda su vida (de 1 a 1000). Defecto 10. Cuentan también las que el asistente rechaza por estar fuera del tema. Al llegar al tope el enlace se agota.',
  kind: 'integer',
} as const;

const INTEGER = /^[1-9][0-9]{0,3}$/;
export type VetQuotaCheck = { readonly ok: true; readonly value: string } | { readonly ok: false; readonly message: string };
export function validateVetQuota(raw: string, constraints: ParameterConstraints): VetQuotaCheck {
  const min = constraints.min ?? 1;
  const max = constraints.max ?? 1000;
  return INTEGER.test(raw) && Number(raw) >= min && Number(raw) <= max ? { ok: true, value: raw } : { ok: false, message: `Escribe un número entero entre ${min} y ${max}, sin espacios.` };
}
