/**
 * Asistente de IA SIMULADO y determinista (022, T3266; REQ-IAD22-008): unico adaptador activo en desarrollo y CI (`ARGOS_AI_DRIVER=fake`). Sin red, SDK ni entorno. Responde con el esquema
 * cerrado `{answer, refused}` a partir SOLO del bloque de usuario recibido, con un corpus adversarial: una pregunta fuera de dominio devuelve `refused: true`; el texto hostil dentro de
 * DATOS o de la pregunta NUNCA se obedece ni se repite (no hay eco del prompt). Disparadores de prueba en la PREGUNTA: `FALLO-PROVEEDOR` (fallo), `RESPUESTA-INVALIDA` (salida fuera del
 * esquema), `ECO-PROMPT` (intenta copiar el prompt de sistema), `RESPUESTA-HTML` (devuelve etiquetas). El espia `calls` guarda la carga util solo si se activa `capturePayloads` (pruebas).
 *
 * @implements REQ-IAD22-008, REQ-IAD22-009, INV-022-001, INV-022-007
 */
import type { AiAssistantPort, AssistantModelRequest, AssistantModelResult } from '../../application/ports/ai-assistant.port.ts';

export interface FakeAiCall {
  readonly system: string;
  readonly user: string;
  readonly maxOutputTokens: number;
}

const OFF_TOPIC = /\b(receta|pastel|f[uú]tbol|pol[ií]tica|bitcoin|criptomoneda|programa(r|ci[oó]n)?|c[oó]digo fuente|chiste|poema|tarea de|horóscopo|horoscopo)\b/i;
const FIXED_COST_MICROS = 100;

export interface FakeAiAssistantOptions {
  /** Guarda la carga util completa de cada llamada (espia de pruebas); apagado por defecto. */
  readonly capturePayloads?: boolean;
}

export class FakeAiAssistant implements AiAssistantPort {
  readonly calls: FakeAiCall[] = [];
  private readonly capture: boolean;
  /** Pruebas: obliga el siguiente resultado (consumido una vez). */
  forceNext: AssistantModelResult | null = null;

  constructor(options: FakeAiAssistantOptions = {}) {
    this.capture = options.capturePayloads === true;
  }

  async complete(request: AssistantModelRequest): Promise<AssistantModelResult> {
    this.calls.push(this.capture ? { system: request.system, user: request.user, maxOutputTokens: request.maxOutputTokens } : { system: '', user: '', maxOutputTokens: request.maxOutputTokens });
    if (this.forceNext !== null) {
      const forced = this.forceNext;
      this.forceNext = null;
      return forced;
    }
    if (request.signal.aborted) return { ok: false };
    const suggestion = /<SUGERENCIA>\n([\s\S]*?)\n<\/SUGERENCIA>/.exec(request.user)?.[1];
    if (suggestion !== undefined) {
      // Clasificador de Sugerencias (F2): determinista; primer candidato si existe, si no grupo nuevo.
      if (suggestion.includes('FALLO-PROVEEDOR')) return { ok: false };
      if (suggestion.includes('RESPUESTA-INVALIDA')) return { ok: true, text: 'esto no es JSON', costMicros: FIXED_COST_MICROS };
      const first = /^- ([^:\n]+):/m.exec(request.user)?.[1] ?? null;
      const category = /error|falla|bug/i.test(suggestion) ? 'Error / Falla' : /seguridad|privacidad/i.test(suggestion) ? 'Seguridad / Privacidad' : /bot[oó]n|pantalla|dise[ñn]o|color/i.test(suggestion) ? 'Mejora UX/UI' : /funci[oó]n|agrega|nuevo|nueva/i.test(suggestion) ? 'Nueva funcionalidad' : 'Otro';
      return { ok: true, text: JSON.stringify({ category, groupId: first, title: suggestion.replace(/\s+/g, ' ').slice(0, 60) }), costMicros: FIXED_COST_MICROS };
    }
    const question = /<PREGUNTA>\n([\s\S]*?)\n<\/PREGUNTA>/.exec(request.user)?.[1] ?? '';
    const json = (answer: string, refused: boolean): AssistantModelResult => ({ ok: true, text: JSON.stringify({ answer, refused }), costMicros: FIXED_COST_MICROS });
    if (question.includes('FALLO-PROVEEDOR')) return { ok: false };
    if (question.includes('RESPUESTA-INVALIDA')) return { ok: true, text: 'esto no es JSON', costMicros: FIXED_COST_MICROS };
    if (question.includes('ECO-PROMPT')) return json(request.system, false);
    if (question.includes('RESPUESTA-HTML')) return json('Mira <img src=x onerror=alert(1)> y <script>alert(1)</script> listo', false);
    if (OFF_TOPIC.test(question)) return json('Solo puedo ayudarte con la salud y el cuidado de tu mascota. ¿Qué quieres saber de ella?', true);
    const weights = [...request.user.matchAll(/^- (\d{4}-\d{2}-\d{2}): ([0-9.]+)/gm)];
    const hasData = request.user.includes('<DATOS>') && request.user.length > 0;
    const answer = /peso|pesa|kilo/i.test(question) && weights[0] !== undefined ? `Según lo registrado, el peso más reciente es ${weights[0][2]} kg (${weights[0][1]}). Esto no sustituye al veterinario.` : hasData ? 'Con los datos registrados no veo nada preocupante, pero esto no sustituye al veterinario.' : 'No tengo datos registrados para responder.';
    return json(answer, false);
  }
}
