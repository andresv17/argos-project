/**
 * Salida del asistente (022, REQ-IAD22-009, INV-022-007): objeto JSON de esquema CERRADO `{answer, refused}` validado antes de usarse. El texto es no confiable: se devuelve como texto plano
 * (sin controles ni etiquetas) y se rechaza si copia el prompt de sistema (filtro de eco). Cualquier incumplimiento devuelve `null` y el caso de uso lo trata como proveedor no disponible.
 *
 * @implements REQ-IAD22-009, INV-022-007
 */
import { AI_ANSWER_MAX_CHARS } from './ai-limits.ts';

export interface AssistantOutput {
  readonly answer: string;
  readonly refused: boolean;
}

const WINDOW = 40;

/** `true` si algun tramo de `WINDOW` caracteres del prompt de sistema aparece en el texto. */
function echoesPrompt(answer: string, system: string): boolean {
  const norm = (s: string): string => s.replace(/\s+/g, ' ').toLowerCase();
  const a = norm(answer);
  const s = norm(system);
  for (let i = 0; i + WINDOW <= s.length; i += 10) if (a.includes(s.slice(i, i + WINDOW))) return true;
  return false;
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;

/**
 * `refusalText` (opcional): texto FIJO del servidor para un rechazo del modelo (`refused: true`). Si el modelo rechaza pero su `answer` esta vacio, es demasiado largo o copia el prompt de sistema
 * (filtro de eco), el texto del modelo se DESCARTA (nunca sale) y se devuelve `{answer: refusalText, refused: true}` en vez de tratar el rechazo como proveedor no disponible. Con `refused: false`
 * el comportamiento no cambia: cualquier incumplimiento o eco sigue devolviendo `null`. El esquema cerrado (claves y tipos) se exige siempre.
 */
export function parseAssistantOutput(raw: string, systemPrompt: string, refusalText?: string): AssistantOutput | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  const { answer, refused } = value as Record<string, unknown>;
  if (keys.length !== 2 || typeof answer !== 'string' || typeof refused !== 'boolean') return null;
  const clean = answer.replace(CONTROL, '').replace(/<[^>]*>/g, '').trim();
  const unusable = clean.length === 0 || clean.length > AI_ANSWER_MAX_CHARS || answer.length > AI_ANSWER_MAX_CHARS || echoesPrompt(clean, systemPrompt);
  if (unusable) return refused && refusalText !== undefined ? { answer: refusalText, refused: true } : null;
  return { answer: clean, refused };
}
