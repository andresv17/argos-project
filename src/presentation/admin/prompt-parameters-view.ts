/**
 * Textos y reglas del editor de prompts de /admin → Parámetros (022, Bloque H, T3414; enmienda admin 1.12.0): `ai.owner.system_prompt` (tarjeta «Asistente IA») y `ai.vet.system_prompt`
 * (tarjeta «Asistente para veterinarios»). Solo se edita el bloque EDITABLE (rol, tono y alcance de ayuda); el sobre de seguridad es fijo en código y no se muestra como parámetro (INV-022-011).
 * La validación previa espeja la del servidor (20..2000 sin `<`/`>`/controles, límites leídos de `constraints`); el servidor es la autoridad. Sin claves ni datos personales en los textos.
 *
 * @implements REQ-IAD22-015, REQ-VET22-006, INV-022-011
 */
import type { ParameterConstraints, ParameterKey } from './parameters-api.ts';

export const PROMPT_KEYS = ['ai.owner.system_prompt', 'ai.vet.system_prompt'] as const satisfies readonly ParameterKey[];
export type PromptKey = (typeof PROMPT_KEYS)[number];
export const isPromptKey = (key: string): key is PromptKey => (PROMPT_KEYS as readonly string[]).includes(key);

export const PROMPT_TEXT: Readonly<Record<PromptKey, { readonly heading: string; readonly label: string; readonly help: string }>> = {
  'ai.owner.system_prompt': {
    heading: 'Instrucciones del asistente (dueño)',
    label: 'Instrucciones del asistente (dueño)',
    help: 'Define el rol, el tono y cómo ayuda el asistente de la ficha y de la Manada. Se aplica en la siguiente pregunta.',
  },
  'ai.vet.system_prompt': {
    heading: 'Instrucciones del asistente (veterinario)',
    label: 'Instrucciones del asistente (veterinario)',
    help: 'Define el rol, el tono y cómo ayuda el asistente de la vista compartida con el veterinario. Es independiente del texto del dueño.',
  },
};
export const PROMPT_WARNING = 'No escribas claves, datos personales ni instrucciones de seguridad: las reglas de seguridad no se pueden cambiar desde aquí.';
export const PROMPT_RESTORE = 'Restaurar texto por defecto';
export const PROMPT_DEFAULT_LABEL = 'Texto por defecto';
export const PROMPT_SAVED_SUFFIX = 'guardado.';
export const PROMPT_RESTORED = 'Se restauró el texto por defecto.';
export const promptCounter = (length: number, max: number): string => `${length}/${max}`;

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/;
export type PromptCheck = { readonly ok: true; readonly value: string } | { readonly ok: false; readonly message: string };
export function validatePromptDraft(raw: string, constraints: ParameterConstraints): PromptCheck {
  const min = constraints.min ?? 20;
  const max = constraints.max ?? 2000;
  if (raw.length < min || raw.length > max) return { ok: false, message: `Escribe entre ${min} y ${max} caracteres.` };
  if (/[<>]/.test(raw)) return { ok: false, message: 'No uses los signos < ni >.' };
  if (CONTROL.test(raw)) return { ok: false, message: 'El texto tiene caracteres que no se pueden guardar. Usa solo letras, números, signos y saltos de línea.' };
  return { ok: true, value: raw };
}
