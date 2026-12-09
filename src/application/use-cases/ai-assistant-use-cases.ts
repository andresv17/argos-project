/**
 * Asistente de IA del dueno (022, Bloque E, #27; T3269): `AskPetAssistant`, estado, y consentimiento versionado. Contrato `ai-assistant` 0.1.0 (APPROVED, T3262), orden de comprobaciones de la derivada (d):
 * (sesion y CSRF en el borde) -> 404 `ERR-AI-DISABLED` -> 404/403 acceso a la mascota (`READ_ALERTS`: OWNER, ADMIN y CAREGIVER; READER 403) -> 422 forma -> 403 consentimiento -> guardia local
 * (200 refused, sin llamada ni cuota) -> 429 cuota (tope de rechazos, usuario, global, USD) -> llamada -> 503.
 *
 * - UN `petId` y UN `ClinicalSummary` por peticion, armado en el servidor y por lista blanca (INV-022-001/002): al modelo no viaja nada que identifique a nadie.
 * - La cuota se RESERVA en transacciones propias ANTES de la llamada (atomica por usuario y global) y se DEVUELVE si el proveedor falla o responde fuera de esquema (INV-022-006); el rechazo
 *   de dominio devuelve la unidad de preguntas y suma un rechazo (tope 3x, REQ-IAD22-010). El costo estimado se suma al gasto del mes (tope USD con corte).
 * - NO se persiste ni se registra el texto de preguntas ni respuestas: ni en la BD (solo contadores), ni en el `catch`, ni en logs (INV-022-004).
 * - `ai.owner.enabled` se lee en cada peticion desde la fila (efecto inmediato); apagado = 404 `ERR-AI-DISABLED` salvo `status`, que responde 200 `enabled=false` (derivada c).
 *
 * @implements REQ-IAD22-001, REQ-IAD22-002, REQ-IAD22-003, REQ-IAD22-004, REQ-IAD22-005, REQ-IAD22-006, REQ-IAD22-007, REQ-IAD22-009, REQ-IAD22-010, REQ-IAD22-011, REQ-IAD22-012, INV-022-002, INV-022-004, INV-022-005, INV-022-006, EDGE-022-016, EDGE-022-003, EDGE-022-013, SC-022-006
 */
import { shiftIsoDate } from '../../domain/ai/ai-days.ts';
import { localGuard } from '../../domain/ai/ai-guard.ts';
import { AI_ANSWER_MAX_OUTPUT_TOKENS, AI_CONVERSATION_MAX_TURNS, AI_QUESTION_MAX_CHARS, refusalCapFor, validateQuestion, validateTurns } from '../../domain/ai/ai-limits.ts';
import { AI_PARAMETER_KEYS, interpretAiParameters, type AiParameters } from '../../domain/ai/ai-parameters.ts';
import { parseAssistantOutput } from '../../domain/ai/ai-output.ts';
import { buildAssistantPrompt, buildPetContext } from '../../domain/ai/ai-prompt.ts';
import { buildClinicalSummary } from '../../domain/summary/clinical-summary.ts';
import { DomainError, ERROR_CATALOG, type components } from '../../generated/v44/index.ts';
import type { AiCostFunction, AiUsageKey } from '../ports/ai-usage.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { requirePetAction, type AiServices, type ApplicationDeps } from './use-case-support.ts';

export type AssistantAnswer = components['schemas']['AssistantAnswer'];
export type AssistantStatus = components['schemas']['AssistantStatus'];
export type AssistantConsent = components['schemas']['AssistantConsent'];

/** 429 `ERR-AI-QUOTA-EXCEEDED` con `scope` y `resetsAt` (QuotaProblem del contrato). */
export class AiQuotaExceededError extends DomainError {
  constructor(
    readonly scope: 'USER' | 'GLOBAL',
    readonly resetsAt: string,
  ) {
    super('ERR-AI-QUOTA-EXCEEDED', (scope === 'USER' ? ERROR_CATALOG['ERR-AI-QUOTA-EXCEEDED'].detailTemplate : GLOBAL_DETAIL).replace('{resetsAtLocal}', RESET_LOCAL));
    this.name = 'AiQuotaExceededError';
  }
}
const GLOBAL_DETAIL = 'El asistente ya atendió todas las consultas de hoy. Vuelve a intentarlo mañana a partir de las {resetsAtLocal} (hora de Bogotá).';
/** Hora local de reinicio: medianoche civil de America/Bogota (UTC-5, sin horario de verano). */
const RESET_LOCAL = '00:00';
const REFUSAL_TEXT = 'Solo puedo ayudarte con la salud y el cuidado de tu mascota. ¿Qué te gustaría saber de ella?';
const BOGOTA_MIDNIGHT_UTC = 'T05:00:00.000Z';

const disabled = (): DomainError => new DomainError('ERR-AI-DISABLED');
const invalidShape = (detail: string, field?: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', detail, field ?? null);

const resetsAtOf = (today: string): string => `${shiftIsoDate(today, 1)}${BOGOTA_MIDNIGHT_UTC}`;

/** Parametros vigentes leidos de las filas EN CADA peticion (sin cache: el efecto del interruptor es inmediato). */
export async function readAiParameters(r: RepositorySet): Promise<AiParameters> {
  const rows = new Map<string, string | null>();
  for (const key of AI_PARAMETER_KEYS) rows.set(key, (await r.adminParameters.find(key))?.value ?? null);
  return interpretAiParameters((key) => rows.get(key));
}

const requireAi = (deps: ApplicationDeps): AiServices => {
  if (deps.ai === undefined) throw disabled();
  return deps.ai;
};

const ownerKey = (userId: string, day: string, kind: 'CALL' | 'REFUSAL' = 'CALL'): AiUsageKey => ({ scope: 'OWNER', subjectKey: userId, day, kind });
const globalKey = (day: string): AiUsageKey => ({ scope: 'GLOBAL', subjectKey: '', day, kind: 'CALL' });
const monthOf = (day: string): string => day.slice(0, 7);
const COST_FN: AiCostFunction = 'ASSISTANT';

/** Cuerpo `{...}` exacto: objeto sin claves ajenas. */
function exactBody(input: unknown, keys: readonly string[]): Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw invalidShape('El cuerpo debe ser un objeto.');
  const body = input as Record<string, unknown>;
  if (Object.keys(body).some((k) => !keys.includes(k))) throw invalidShape('El cuerpo trae propiedades no admitidas.');
  return body;
}

/** `GET /api/assistant/status` (REQ-IAD22-004, REQ-IAD22-005): cualquier sesion de usuario; sin llamada al proveedor. */
export class GetAssistantStatusUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string): Promise<AssistantStatus> {
    const { deps } = this;
    const ai = deps.ai;
    const today = deps.clock.todayIsoDate();
    return deps.uow.runInTransaction(async (r) => {
      const params = await readAiParameters(r);
      const noticeVersion = ai?.noticeVersion ?? '';
      const enabled = ai !== undefined && params.enabled;
      const consent = enabled ? await r.aiConsents.find(userId, 'ASSISTANT', noticeVersion) : null;
      const used = await r.aiUsage.used(ownerKey(userId, today));
      const globalUsed = await r.aiUsage.used(globalKey(today));
      return {
        enabled,
        consentRequired: enabled && consent === null,
        noticeVersion,
        quota: { dailyLimit: params.dailyQuota, remaining: Math.max(params.dailyQuota - used, 0), resetsAt: resetsAtOf(today) },
        globalCapReached: globalUsed >= params.globalDailyCap,
        limits: { maxQuestionChars: AI_QUESTION_MAX_CHARS, maxOutputTokens: AI_ANSWER_MAX_OUTPUT_TOKENS, maxTurns: AI_CONVERSATION_MAX_TURNS },
      } as AssistantStatus;
    });
  }
}

/** `GET /api/assistant/consent`. */
export class GetAssistantConsentUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string): Promise<AssistantConsent> {
    const ai = requireAi(this.deps);
    return this.deps.uow.runInTransaction(async (r) => {
      if (!(await readAiParameters(r)).enabled) throw disabled();
      const found = await r.aiConsents.find(userId, 'ASSISTANT', ai.noticeVersion);
      return { purpose: 'ASSISTANT', noticeVersion: ai.noticeVersion, granted: found !== null, grantedAt: found?.grantedAt ?? null } as AssistantConsent;
    });
  }
}

/** `POST /api/assistant/consent`: idempotente; otra version = 400 `ERR-AI-NOTICE-OUTDATED`. */
export class GrantAssistantConsentUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, input: unknown): Promise<AssistantConsent> {
    const { deps } = this;
    const ai = requireAi(deps);
    return deps.uow.runInTransaction(async (r) => {
      if (!(await readAiParameters(r)).enabled) throw disabled();
      const body = exactBody(input, ['noticeVersion']);
      const version = body['noticeVersion'];
      if (typeof version !== 'string' || version.length < 1 || version.length > 64) throw invalidShape('Se espera noticeVersion.', 'noticeVersion');
      if (version !== ai.noticeVersion) throw new DomainError('ERR-AI-NOTICE-OUTDATED');
      await r.aiConsents.grant(userId, 'ASSISTANT', version, deps.clock.nowIsoTimestamp());
      const found = await r.aiConsents.find(userId, 'ASSISTANT', version);
      return { purpose: 'ASSISTANT', noticeVersion: version, granted: found !== null, grantedAt: found?.grantedAt ?? null } as AssistantConsent;
    });
  }
}

/**
 * `POST /api/assistant/consent/withdraw` (ai-assistant 0.2.0, opcion B de Neo): retira el consentimiento ASSISTANT del usuario. Idempotente; SIN comprobar `ai.owner.enabled` (200 con la funcion apagada:
 * retirar es un derecho de privacidad); sin 400 por version (el cuerpo es informativo); responde con la version VIGENTE del aviso. No toca contadores `ai_usage` ni persiste texto.
 */
export class WithdrawAssistantConsentUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, input: unknown): Promise<AssistantConsent> {
    const { deps } = this;
    const ai = requireAi(deps);
    const body = exactBody(input, ['noticeVersion']);
    const version = body['noticeVersion'];
    if (typeof version !== 'string' || version.length < 1 || version.length > 64) throw invalidShape('Se espera noticeVersion.', 'noticeVersion');
    await deps.uow.runInTransaction(async (r) => r.aiConsents.withdraw(userId, 'ASSISTANT'));
    return { purpose: 'ASSISTANT', noticeVersion: ai.noticeVersion, granted: false, grantedAt: null } as AssistantConsent;
  }
}

interface Prepared {
  readonly params: AiParameters;
  readonly context: ReturnType<typeof buildPetContext>;
}

/** `POST /api/pets/{petId}/assistant`. */
export class AskPetAssistantUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, petId: string, input: unknown): Promise<AssistantAnswer> {
    const { deps } = this;
    const ai = requireAi(deps);
    const today = deps.clock.todayIsoDate();
    const now = deps.clock.nowIsoTimestamp();
    const resetsAt = resetsAtOf(today);

    // 1-5: apagado, acceso, forma, consentimiento y resumen (una transaccion de lectura; el resumen se arma en el servidor).
    const prepared = await deps.uow.runInTransaction(async (r): Promise<Prepared & { question: string; turns: ReturnType<typeof validateTurns> & unknown[] }> => {
      const params = await readAiParameters(r);
      if (!params.enabled) throw disabled();
      const access = await requirePetAction(r, userId, petId, 'READ_ALERTS');
      const body = exactBody(input, ['question', 'turns']);
      if (typeof body['question'] !== 'string') throw invalidShape('Se espera question.', 'question');
      const turns = validateTurns(body['turns']);
      if (turns === null) throw invalidShape('turns no es válido (hasta 6 pares pregunta/respuesta).', 'turns');
      const checked = validateQuestion(body['question']);
      if (!checked.ok) throw new DomainError('ERR-AI-QUESTION-INVALID', undefined, 'question');
      if ((await r.aiConsents.find(userId, 'ASSISTANT', ai.noticeVersion)) === null) throw new DomainError('ERR-AI-CONSENT-REQUIRED');
      const records = await r.records.listForPet(access.pet.id);
      const summary = buildClinicalSummary('PET', [{ pet: access.pet, records, files: [] }], now, { includeMicrochip: false, includeClinicalFiles: false });
      return { params, context: buildPetContext(summary.pets[0]!), question: checked.question, turns };
    });
    const { params, context, question, turns } = prepared;

    // Guardia local: rechaza antes de llamar y SIN consumir nada (REQ-IAD22-003/010).
    if (!localGuard(question).allowed) return { answer: REFUSAL_TEXT, refused: true, remainingQuota: await this.remaining(userId, today, params) };

    // 6: reserva atomica de cuota (rechazos, usuario, global y USD) en su propia transaccion, ANTES de la llamada.
    await deps.uow.runInTransaction(async (r) => {
      if ((await r.aiUsage.used(ownerKey(userId, today, 'REFUSAL'))) >= refusalCapFor(params.dailyQuota)) throw new AiQuotaExceededError('USER', resetsAt);
      if (!(await this.usdAllows(r, params, today, ai))) throw new AiQuotaExceededError('GLOBAL', resetsAt);
      if (!(await r.aiUsage.consume(ownerKey(userId, today), params.dailyQuota))) throw new AiQuotaExceededError('USER', resetsAt);
      if (!(await r.aiUsage.consume(globalKey(today), params.globalDailyCap))) {
        await r.aiUsage.release(ownerKey(userId, today));
        // Tope global agotado: la unidad de usuario se devuelve y se confirma ANTES de responder 429 GLOBAL (lanzar dentro revertiria el release).
        return 'GLOBAL' as const;
      }
      return 'OK' as const;
    }).then((outcome) => {
      if (outcome === 'GLOBAL') throw new AiQuotaExceededError('GLOBAL', resetsAt);
    });

    // 7: llamada al proveedor (fuera de toda transaccion). Prompt y respuesta solo viven en memoria.
    const prompt = buildAssistantPrompt({ context, question, turns, editable: params.ownerSystemPrompt });
    const result = await ai.assistant.complete({ system: prompt.system, user: prompt.user, maxOutputTokens: params.maxOutputTokens, signal: AbortSignal.timeout(ai.timeoutSeconds * 1000) }).catch(() => ({ ok: false as const }));
    const output = result.ok ? parseAssistantOutput(result.text, prompt.system, REFUSAL_TEXT) : null;
    if (!result.ok || output === null) {
      await deps.uow.runInTransaction(async (r) => {
        await r.aiUsage.release(ownerKey(userId, today));
        await r.aiUsage.release(globalKey(today));
      });
      throw new DomainError('ERR-AI-UNAVAILABLE');
    }

    // 8: contabilidad. Un rechazo del modelo devuelve la unidad de preguntas y cuenta un rechazo; el costo estimado se suma siempre que hubo llamada.
    return deps.uow.runInTransaction(async (r) => {
      await r.aiUsage.addCost(COST_FN, today, result.costMicros);
      if (output.refused) {
        await r.aiUsage.release(ownerKey(userId, today));
        await r.aiUsage.consume(ownerKey(userId, today, 'REFUSAL'), refusalCapFor(params.dailyQuota));
      }
      const used = await r.aiUsage.used(ownerKey(userId, today));
      this.alertIfNeeded(await r.aiUsage.costOfMonth(monthOf(today)), params);
      return { answer: output.answer, refused: output.refused, remainingQuota: Math.max(params.dailyQuota - used, 0) };
    });
  }

  private async remaining(userId: string, today: string, params: AiParameters): Promise<number> {
    const used = await this.deps.uow.runInTransaction((r) => r.aiUsage.used(ownerKey(userId, today)));
    return Math.max(params.dailyQuota - used, 0);
  }

  /** Tope USD con corte: gasto del mes >= tope corta; con el driver real y sin tope fijado, o con una tarifa en 0, tambien corta (falla cerrado). */
  private async usdAllows(r: RepositorySet, params: AiParameters, today: string, ai: AiServices): Promise<boolean> {
    if (params.monthlyUsdCapMicros === null) return !ai.realDriver;
    // MEDIA-1: con el driver real una tarifa 0 = «sin configurar» (el costo estimado seria 0 y el tope nunca cortaria): falla cerrado.
    if (ai.realDriver && (params.costInputMicrosPerMillion <= 0 || params.costOutputMicrosPerMillion <= 0)) return false;
    return (await r.aiUsage.costOfMonth(monthOf(today))) < params.monthlyUsdCapMicros;
  }

  /** Alerta operativa sin datos personales ni texto: solo el umbral cruzado (nunca el gasto exacto de nadie). */
  private alertIfNeeded(spent: number, params: AiParameters): void {
    if (params.monthlyUsdCapMicros === null) return;
    if (spent * 100 >= params.monthlyUsdCapMicros * params.usdAlertThresholdPercent) this.deps.structuredLog?.warn('ai-usd-threshold', { thresholdPercent: params.usdAlertThresholdPercent });
  }
}
