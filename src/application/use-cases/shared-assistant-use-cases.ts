/**
 * Asistente del veterinario por enlace (022, Bloque G, #28; contrato `ai-assistant` 0.3.0 APPROVED; REQ-VET22-001..005, INV-022-001, INV-022-002, INV-022-004, INV-022-005, EDGE-022-011): superficie PUBLICA por token,
 * sin cookie ni CSRF ni consentimiento (el aviso de proveedor se muestra en la vista). Orden (sin oraculo de existencia): limite de tasa por IP de 005 -> forma (422, igual para cualquier token) -> `ai.vet.enabled`
 * apagado (404 uniforme) -> CUOTA por hash del texto del token e IP, ANTES de resolver y para cualquier token (429 `ERR-VET-QUOTA-EXCEEDED`) -> resolucion de 005 con la autoridad VIGENTE del creador en CADA pregunta
 * (404) -> guardia de dominio y proveedor (200 / 503). Fuente unica: el resumen clinico acotado de las mascotas del alcance (resuelto en el servidor; el cliente nunca envia petId); nada de identificadores ni datos
 * del dueno viajan al modelo. No se persiste texto: solo contadores. Reintegro de la unidad en rechazo de dominio y 503. Las consultas cuentan en el tope global y el tope USD compartidos. `fake` por defecto.
 *
 * @implements REQ-VET22-001, REQ-VET22-002, REQ-VET22-003, REQ-VET22-004, REQ-VET22-005, INV-022-001, INV-022-002, INV-022-004, INV-022-005, EDGE-022-011, SC-022-009, REQ-ADM23-012
 */
import { recordUsage } from './usage-recorder.ts';
import { AI_ANSWER_MAX_OUTPUT_TOKENS, AI_CONVERSATION_MAX_TURNS, AI_QUESTION_MAX_CHARS, AI_SUMMARY_MAX_CHARS, refusalCapFor, validateQuestion, validateTurns } from '../../domain/ai/ai-limits.ts';
import { localGuard } from '../../domain/ai/ai-guard.ts';
import { parseAssistantOutput } from '../../domain/ai/ai-output.ts';
import type { AiParameters } from '../../domain/ai/ai-parameters.ts';
import { buildAssistantPrompt, buildPetContext } from '../../domain/ai/ai-prompt.ts';
import { monthOf, shiftIsoDate } from '../../domain/ai/ai-days.ts';
import { hashToken } from '../../domain/sharing/share-token.ts';
import { buildClinicalSummary } from '../../domain/summary/clinical-summary.ts';
import { DomainError } from '../../generated/v44/index.ts';
import { DomainError as DomainErrorV46 } from '../../generated/v46/index.ts';
import type { AiUsageKey } from '../ports/ai-usage.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { globalMonthlyKey, globalWindowKey, readAiParameters } from './ai-assistant-use-cases.ts';
import { PublicAccess, readSnapshot, resolveShare } from './shared-view-use-cases.ts';
import type { ApplicationDeps } from './use-case-support.ts';

const BOGOTA_MIDNIGHT_UTC = 'T05:00:00.000Z';
const RESET_LOCAL = '00:00';
const REFUSAL_TEXT = 'Solo puedo ayudarte con la salud y el cuidado de la mascota de este enlace. ¿Qué te gustaría saber de ella?';

/** 429 `ERR-VET-QUOTA-EXCEEDED` con `resetsAt` (VetQuotaProblem: sin `scope`) y segundos hasta el reinicio para `Retry-After`. */
export class VetQuotaExceededError extends DomainError {
  constructor(
    readonly resetsAt: string,
    readonly retryAfterSeconds: number,
  ) {
    super('ERR-VET-QUOTA-EXCEEDED', 'Este enlace o esta conexion ya usaron todas las consultas de hoy con el asistente. Vuelve a intentarlo manana a partir de las {resetsAtLocal} (hora local).'.replace('{resetsAtLocal}', RESET_LOCAL));
    this.name = 'VetQuotaExceededError';
  }
}

/** 429 `ERR-VET-LINK-CAP-REACHED` (023, T3616; catalogo v45 0.2.3, REQ-ADM23-012): el enlace gasto sus consultas de toda la vida (`ai.vet.link_total_cap`); cuentan tambien las rechazadas por fuera de tema. */
export class VetLinkCapReachedError extends DomainErrorV46 {
  constructor() {
    super('ERR-VET-LINK-CAP-REACHED');
    this.name = 'VetLinkCapReachedError';
  }
}

export interface SharedAssistantAnswer {
  readonly answer: string;
  readonly refused: boolean;
  readonly remainingQuota: number;
}
export interface SharedAssistantStatus {
  readonly enabled: true;
  readonly noticeVersion: string;
  readonly quota: { readonly dailyLimit: number; readonly remaining: number; readonly resetsAt: string };
  readonly limits: { readonly maxQuestionChars: number; readonly maxOutputTokens: number; readonly maxTurns: number };
}

const resetsAtOf = (today: string): string => `${shiftIsoDate(today, 1)}${BOGOTA_MIDNIGHT_UTC}`;
const invalidShape = (detail: string, field?: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', detail, field ?? null);
const unavailable = (): DomainError => new DomainError('ERR-VET-UNAVAILABLE');

/** `ai_usage.subject_key` admite hasta 64 caracteres: prefijo `vet:t:`/`vet:i:` (6) + 48 hex del hash (192 bits). */
const SUBJECT_HASH_CHARS = 48;

/** Contadores del veterinario: dos filas independientes (hash del token e IP efectiva) en `ai_usage` (ambito OWNER con clave propia `vet:*`; sin migracion; se purgan a los 35 dias como el resto). */
const tokenKey = (token: string, day: string, kind: 'CALL' | 'REFUSAL' = 'CALL'): AiUsageKey => ({ scope: 'OWNER', subjectKey: `vet:t:${hashToken(token).slice(0, SUBJECT_HASH_CHARS)}`, day, kind });
const ipKey = (ipHmac: string, day: string, kind: 'CALL' | 'REFUSAL' = 'CALL'): AiUsageKey => ({ scope: 'OWNER', subjectKey: `vet:i:${ipHmac.slice(0, SUBJECT_HASH_CHARS)}`, day, kind });

/** Consultas que aun quedan: lo menor entre el cupo del dia (token e IP) y las de vida del enlace (023, T3616). */
async function remaining(r: RepositorySet, params: AiParameters, token: string, ipHmac: string, day: string, linkId: string): Promise<number> {
  const used = Math.max(await r.aiUsage.used(tokenKey(token, day)), await r.aiUsage.used(ipKey(ipHmac, day)));
  const lifetimeLeft = Math.max(params.vetLinkTotalCap - (await r.aiUsage.usedLinkTotal(linkId)), 0);
  return Math.min(Math.max(params.vetDailyQuota - used, 0), lifetimeLeft);
}

/** Tope USD con corte (mismo criterio que el asistente del dueno): sin tope fijado solo pasa el `fake`. */
async function usdAllows(r: RepositorySet, params: AiParameters, today: string, realDriver: boolean): Promise<boolean> {
  if (params.monthlyUsdCapMicros === null) return !realDriver;
  if (realDriver && (params.costInputMicrosPerMillion <= 0 || params.costOutputMicrosPerMillion <= 0)) return false;
  return (await r.aiUsage.costOfMonth(monthOf(today))) < params.monthlyUsdCapMicros;
}

/** `GET /api/shared/{token}/assistant/status`: 200 solo con token valido, autoridad vigente y `ai.vet.enabled`; si no, el 404 uniforme (la vista oculta la seccion). No consume cuota. */
export class GetSharedAssistantStatusUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(token: string, clientIp: string): Promise<SharedAssistantStatus> {
    const { deps } = this;
    const access = new PublicAccess(deps, clientIp);
    access.assertNotLimited();
    const today = deps.clock.todayIsoDate();
    const found = await readSnapshot(deps, async (r) => {
      const params = await readAiParameters(r);
      const resolved = await resolveShare(r, token, access.now);
      if (resolved === null || !params.vetEnabled || deps.ai === undefined) return null;
      return { params, left: await remaining(r, params, token, access.ipHmac, today, resolved.link.id) };
    });
    if (found === null) return access.fail();
    return {
      enabled: true,
      noticeVersion: deps.ai!.noticeVersion,
      quota: { dailyLimit: found.params.vetDailyQuota, remaining: found.left, resetsAt: resetsAtOf(today) },
      limits: { maxQuestionChars: AI_QUESTION_MAX_CHARS, maxOutputTokens: AI_ANSWER_MAX_OUTPUT_TOKENS, maxTurns: AI_CONVERSATION_MAX_TURNS },
    };
  }
}

/** `POST /api/shared/{token}/assistant`. */
export class AskSharedAssistantUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(token: string, clientIp: string, input: unknown): Promise<SharedAssistantAnswer> {
    const { deps } = this;
    const access = new PublicAccess(deps, clientIp);
    access.assertNotLimited();
    // 3) Forma y pregunta: identicas para cualquier token, sin resolverlo ni consumir cuota.
    if (typeof input !== 'object' || input === null || Array.isArray(input)) throw invalidShape('El cuerpo debe ser un objeto.');
    const body = input as Record<string, unknown>;
    if (Object.keys(body).some((k) => k !== 'question' && k !== 'turns')) throw invalidShape('El cuerpo trae propiedades no admitidas.');
    if (typeof body['question'] !== 'string') throw invalidShape('Se espera question.', 'question');
    const turns = validateTurns(body['turns']);
    if (turns === null) throw invalidShape('turns no es válido (hasta 6 pares pregunta/respuesta).', 'turns');
    const checked = validateQuestion(body['question']);
    if (!checked.ok) throw new DomainError('ERR-AI-QUESTION-INVALID', undefined, 'question');
    const question = checked.question;
    const today = deps.clock.todayIsoDate();
    const resetsAt = resetsAtOf(today);

    // 4) Interruptor independiente: apagado (o sin servicio) = 404 uniforme.
    const params = await deps.uow.runInTransaction((r) => readAiParameters(r));
    const ai = deps.ai;
    if (!params.vetEnabled || ai === undefined) return access.fail();

    // 5) Cuota propia por token e IP, ANTES de resolver y para cualquier token (indistinguible entre valido sin cuota e inexistente).
    const refusalCap = refusalCapFor(params.vetDailyQuota);
    const quota = await deps.uow.runInTransaction(async (r) => {
      // M-1: el tope de rechazos (3x la cuota, como el dueño) se comprueba ANTES de consumir cuota: un token valido no repite preguntas rechazadas sin limite.
      if ((await r.aiUsage.used(tokenKey(token, today, 'REFUSAL'))) >= refusalCap || (await r.aiUsage.used(ipKey(access.ipHmac, today, 'REFUSAL'))) >= refusalCap) return 'EXCEEDED' as const;
      if (!(await r.aiUsage.consume(tokenKey(token, today), params.vetDailyQuota))) return 'EXCEEDED' as const;
      if (!(await r.aiUsage.consume(ipKey(access.ipHmac, today), params.vetDailyQuota))) {
        await r.aiUsage.release(tokenKey(token, today));
        return 'EXCEEDED' as const;
      }
      await recordUsage(r, access.now, 'ASSISTANT_QUERIES_VET'); // 024 (Bloque M, T4134): contador agregado, best-effort.
      return 'OK' as const;
    });
    if (quota === 'EXCEEDED') throw new VetQuotaExceededError(resetsAt, Math.max(Math.ceil((Date.parse(resetsAt) - Date.parse(access.now)) / 1000), 1));

    // 6) Resolucion de 005 con la autoridad VIGENTE del creador, en cada pregunta (INV-022-002); el resumen se arma en el servidor.
    const found = await readSnapshot(deps, async (r) => {
      const resolved = await resolveShare(r, token, access.now);
      if (resolved === null) return null;
      const inputs = [];
      for (const pet of resolved.pets) inputs.push({ pet, records: await r.records.listForPet(pet.id), files: [] });
      const summary = buildClinicalSummary(resolved.link.scope, inputs, access.now, { includeMicrochip: false, includeClinicalFiles: false });
      const contexts = summary.pets.map((p) => buildPetContext(p));
      return { linkId: resolved.link.id, context: { text: (contexts.length === 1 ? contexts[0]!.text : contexts.map((c, i) => `MASCOTA ${i + 1}:\n${c.text}`).join('\n\n')).slice(0, AI_SUMMARY_MAX_CHARS), truncated: contexts.some((c) => c.truncated) } };
    });
    if (found === null) return access.fail();
    const linkId = found.linkId;

    // 6b) Tope de VIDA del enlace (023, T3616, D23-25 a): cada consulta cuenta, tambien las que se rechazan por fuera de tema; agotado = 429 `ERR-VET-LINK-CAP-REACHED` y se devuelven las unidades del dia.
    const linkLeft = await deps.uow.runInTransaction((r) => r.aiUsage.consumeLinkTotal(linkId, params.vetLinkTotalCap));
    if (!linkLeft) {
      await deps.uow.runInTransaction(async (r) => {
        await r.aiUsage.release(tokenKey(token, today));
        await r.aiUsage.release(ipKey(access.ipHmac, today));
      });
      throw new VetLinkCapReachedError();
    }

    // Fallo del proveedor o sin capacidad (503): la consulta no ocurrio, se devuelven tambien la unidad de vida y la del tope global compartido.
    const release = (units: { token: boolean; ip: boolean; global: boolean; link?: boolean }): Promise<void> =>
      deps.uow.runInTransaction(async (r) => {
        if (units.token) await r.aiUsage.release(tokenKey(token, today));
        if (units.ip) await r.aiUsage.release(ipKey(access.ipHmac, today));
        if (units.global) {
          await r.aiUsage.release(globalWindowKey(params, today));
          await r.aiUsage.release(globalMonthlyKey(today));
        }
        if (units.link === true) await r.aiUsage.releaseLinkTotal(linkId);
      });
    /** Rechazo de dominio: devuelve la unidad de cuota y suma un rechazo por token e IP (tope `refusalCap`). */
    const refuse = (): Promise<void> =>
      deps.uow.runInTransaction(async (r) => {
        await r.aiUsage.release(tokenKey(token, today));
        await r.aiUsage.release(ipKey(access.ipHmac, today));
        await r.aiUsage.consume(tokenKey(token, today, 'REFUSAL'), refusalCap);
        await r.aiUsage.consume(ipKey(access.ipHmac, today, 'REFUSAL'), refusalCap);
      });
    const left = (): Promise<number> => deps.uow.runInTransaction((r) => remaining(r, params, token, access.ipHmac, today, linkId));

    // 7) Guardia local: rechaza sin llamar y devuelve la unidad.
    if (!localGuard(question).allowed) {
      await refuse(); // B-2: la guardia local tambien cuenta como rechazo (auditoria acotada)
      await access.ok(found.linkId);
      return { answer: REFUSAL_TEXT, refused: true, remainingQuota: await left() };
    }

    // 8) Tope global y USD compartidos con el dueno: sin cupo = 503 (sin gastar cuota propia).
    const capacity = await deps.uow.runInTransaction(async (r) => {
      if (!(await usdAllows(r, params, today, ai.realDriver))) return false;
      // 023 (T3618, 1.15.2 (c4)): el tope mensual de la plataforma lo comparten el dueno y el veterinario; se evalua antes del tope por periodo y se devuelve si este falla.
      if (!(await r.aiUsage.consume(globalMonthlyKey(today), params.globalMonthlyQuotaMax))) return false;
      if (await r.aiUsage.consume(globalWindowKey(params, today), params.globalQuotaMax)) return true;
      await r.aiUsage.release(globalMonthlyKey(today));
      return false;
    });
    if (!capacity) {
      await release({ token: true, ip: true, global: false, link: true });
      throw unavailable();
    }

    // 9) Proveedor (fuera de toda transaccion; nada se persiste).
    const prompt = buildAssistantPrompt({ context: found.context, question, turns, editable: params.vetSystemPrompt });
    const result = await ai.assistant.complete({ system: prompt.system, user: prompt.user, maxOutputTokens: params.maxOutputTokens, signal: AbortSignal.timeout(ai.timeoutSeconds * 1000) }).catch(() => ({ ok: false as const }));
    const output = result.ok ? parseAssistantOutput(result.text, prompt.system, REFUSAL_TEXT) : null;
    if (!result.ok || output === null) {
      // B-1: si el proveedor respondio (ya se facturo) pero la salida es invalida, el costo cuenta aunque se devuelva el 503.
      if (result.ok) await deps.uow.runInTransaction((r) => r.aiUsage.addCost('VET', today, result.costMicros));
      await release({ token: true, ip: true, global: true, link: true });
      throw unavailable();
    }
    // 10) Contabilidad: el costo cuenta siempre; un rechazo del modelo devuelve la unidad propia.
    await deps.uow.runInTransaction((r) => r.aiUsage.addCost('VET', today, result.costMicros));
    if (output.refused) await refuse();
    await access.ok(found.linkId);
    return { answer: output.answer, refused: output.refused, remainingQuota: await left() };
  }
}
