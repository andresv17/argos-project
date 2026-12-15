/**
 * Asistente de IA del dueno (022, Bloque E, #27; T3269): `AskPetAssistant`, estado, y consentimiento versionado. Contrato `ai-assistant` 0.1.0 (APPROVED, T3262), orden de comprobaciones de la derivada (d):
 * (sesion y CSRF en el borde) -> 404 `ERR-AI-DISABLED` -> 404/403 acceso a la mascota (`READ_ALERTS`: OWNER, ADMIN y CAREGIVER; READER 403) -> 422 forma -> 403 consentimiento -> guardia local
 * (200 refused, sin llamada ni cuota) -> 429 cuota (tope de rechazos, usuario, global, USD) -> llamada -> 503.
 *
 * - UN `petId` y UN `ClinicalSummary` por peticion, armado en el servidor y por lista blanca (INV-022-001/002): al modelo no viaja nada que identifique a nadie.
 * - La cuota se RESERVA en transacciones propias ANTES de la llamada (atomica por usuario y global) y se DEVUELVE si el proveedor falla o responde fuera de esquema (INV-022-006); el rechazo
 *   de dominio devuelve la unidad de preguntas y suma un rechazo (tope 3x, REQ-IAD22-010). El costo estimado se suma al gasto del mes (tope USD con corte).
 * - E1 (D22-17, `ai-assistant` 0.4.0): el turno (pregunta y respuesta) se GUARDA en `ai_assistant_turns` por (usuario, mascota) solo tras una respuesta correcta o un rechazo de dominio; el contexto sale de los ultimos min(N,6)
 *   turnos guardados y vigentes (el cuerpo `turns` esta OBSOLETO: se valida y se IGNORA). El texto NUNCA va a `ai_usage`, auditoria, logs ni `catch` (INV-022-012, INV-022-016). El consentimiento exigido es el UNICO `ai-1` (D22-19).
 * - `ai.owner.enabled` se lee en cada peticion desde la fila (efecto inmediato); apagado = 404 `ERR-AI-DISABLED` salvo `status`, que responde 200 `enabled=false` (derivada c).
 *
 * @implements REQ-IAD22-001, REQ-IAD22-002, REQ-IAD22-003, REQ-IAD22-004, REQ-IAD22-005, REQ-IAD22-006, REQ-IAD22-007, REQ-IAD22-009, REQ-IAD22-010, REQ-IAD22-011, REQ-IAD22-012, INV-022-002, INV-022-004, INV-022-005, INV-022-006, EDGE-022-016, EDGE-022-003, EDGE-022-013, SC-022-006, EDGE-023-014, ERR-AI-MONTHLY-QUOTA-EXCEEDED, REQ-ADM23-006, REQ-ADM23-011, REQ-CUP23-001, SC-023-002
 */
import { recordUsage } from './usage-recorder.ts';
import { monthOf, nextPeriodStartDay, periodStartDay, shiftIsoTimestampDays } from '../../domain/ai/ai-days.ts';
import { localGuard } from '../../domain/ai/ai-guard.ts';
import { AI_ANSWER_MAX_OUTPUT_TOKENS, AI_CONVERSATION_MAX_TURNS, AI_QUESTION_MAX_CHARS, refusalCapFor, validateQuestion, validateTurns } from '../../domain/ai/ai-limits.ts';
import { AI_PARAMETER_KEYS, interpretAiParameters, type AiParameters } from '../../domain/ai/ai-parameters.ts';
import { parseAssistantOutput } from '../../domain/ai/ai-output.ts';
import { buildAssistantPrompt, buildPetContext } from '../../domain/ai/ai-prompt.ts';
import { buildClinicalSummary } from '../../domain/summary/clinical-summary.ts';
import { DomainError, type components } from '../../generated/v44/index.ts';
import { DomainError as DomainErrorV46, ERROR_CATALOG, type components as componentsV46 } from '../../generated/v46/index.ts';
import { hasUnifiedAiConsent, grantUnifiedAiConsent, withdrawUnifiedAiConsent } from './ai-consent-use-cases.ts';
import { recordAiAudit } from './ai-audit.ts';
import { purgeObjects } from './media-use-cases.ts';
import type { AiCostFunction, AiUsageKey } from '../ports/ai-usage.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { requirePetAction, type AiServices, type ApplicationDeps } from './use-case-support.ts';

export type AssistantAnswer = components['schemas']['AssistantAnswer'];
// 023 (T3534/T3824): `ai-assistant` 0.5.1 (v45) reemplaza a `AssistantStatus` de 0.1.0 y agrega `monthlyQuota`/`monthlyRemaining`.
export type AssistantStatus = componentsV46['schemas']['AssistantStatusDelta'];
export type AssistantConsent = components['schemas']['AssistantConsent'];
export type AssistantStoredTurn = components['schemas']['AssistantStoredTurn'];
export type AssistantHistory = components['schemas']['AssistantHistory'];

/** 429 `ERR-AI-QUOTA-EXCEEDED` con `scope` y `resetsAt` (QuotaProblem del contrato). */
export class AiQuotaExceededError extends DomainError {
  constructor(
    readonly scope: 'USER' | 'GLOBAL',
    readonly resetsAt: string,
    /** Ventana que bloqueo (error-catalog 0.2.4): USER = `ai.global_quota_period`; GLOBAL = la ventana que fijo `resetsAt` (MONTH si fue el tope global mensual). Por defecto DAY. */
    readonly window: 'DAY' | 'WEEK' | 'MONTH' = 'DAY',
  ) {
    super('ERR-AI-QUOTA-EXCEEDED', (scope === 'USER' ? USER_DETAIL_BY_WINDOW : GLOBAL_DETAIL_BY_WINDOW)[window].replace('{resetsAtLocal}', RESET_LOCAL));
    this.name = 'AiQuotaExceededError';
  }
}
/** 429 `ERR-AI-MONTHLY-QUOTA-EXCEEDED` (023, T3534; catalogo v45 0.2.1, REQ-CUP23-001): cupo mensual por persona agotado con el diario libre. */
export class AiMonthlyQuotaExceededError extends DomainErrorV46 {
  constructor() {
    super('ERR-AI-MONTHLY-QUOTA-EXCEEDED');
    this.name = 'AiMonthlyQuotaExceededError';
  }
}
/** Plantillas por ventana de `ERR-AI-QUOTA-EXCEEDED` (error-catalog 0.2.4, `detailTemplateByWindow` / `globalDetailTemplateByWindow`); DAY es identica a 0.2.3. El compilador solo emite DAY. */
const USER_DETAIL_BY_WINDOW: Record<'DAY' | 'WEEK' | 'MONTH', string> = {
  DAY: ERROR_CATALOG['ERR-AI-QUOTA-EXCEEDED'].detailTemplate,
  WEEK: 'Esta semana ya usaste todas tus consultas con el asistente. Vuelve a preguntar el lunes a partir de las {resetsAtLocal} (hora local); la manada te espera.',
  MONTH: 'Este mes ya usaste todas tus consultas con el asistente. Vuelve a preguntar el día 1 del mes siguiente a partir de las {resetsAtLocal} (hora local); la manada te espera.',
};
const GLOBAL_DETAIL_BY_WINDOW: Record<'DAY' | 'WEEK' | 'MONTH', string> = {
  DAY: 'El asistente ya atendió todas las consultas de hoy. Vuelve a intentarlo mañana a partir de las {resetsAtLocal} (hora local).',
  WEEK: 'El asistente ya atendió todas las consultas de esta semana. Vuelve a intentarlo el lunes a partir de las {resetsAtLocal} (hora local).',
  MONTH: 'El asistente ya atendió todas las consultas de este mes. Vuelve a intentarlo el día 1 del mes siguiente a partir de las {resetsAtLocal} (hora local).',
};
/** Hora local de reinicio: medianoche civil de America/Bogota (UTC-5, sin horario de verano). */
const RESET_LOCAL = '00:00';
const REFUSAL_TEXT = 'Solo puedo ayudarte con la salud y el cuidado de tu mascota. ¿Qué te gustaría saber de ella?';
const BOGOTA_MIDNIGHT_UTC = 'T05:00:00.000Z';

const disabled = (): DomainError => new DomainError('ERR-AI-DISABLED');
const invalidShape = (detail: string, field?: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', detail, field ?? null);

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
/**
 * 023 (T3618, admin-parameters 1.15.2 (a), H-1): ventana del contador PERSONAL de `ai.owner.period_quota_max`. Periodo = `ai.global_quota_period` (el mismo del tope global). En `DAY` la ventana ES la fila diaria
 * (`subjectKey` = usuario); en `WEEK`/`MONTH` es una fila aparte (`win:`+usuario, `day` = primer dia de la ventana) y la fila diaria sigue sumando para el cupo mensual (`ai.owner.monthly_quota`). Cambiar el periodo
 * cambia la clave: el conteo parte de cero.
 */
export const ownerWindowKey = (userId: string, params: Pick<AiParameters, 'globalQuotaPeriod'>, today: string, kind: 'CALL' | 'REFUSAL' = 'CALL'): AiUsageKey =>
  params.globalQuotaPeriod === 'DAY' ? ownerKey(userId, today, kind) : { scope: 'OWNER', subjectKey: `${OWNER_WINDOW_PREFIX}${userId}`, day: periodStartDay(params.globalQuotaPeriod, today), kind };
/** Prefijo del `subjectKey` de la fila de ventana personal (WEEK/MONTH). Solo numeros; no lo cuenta `usedInMonth` (subject distinto del usuario). */
export const OWNER_WINDOW_PREFIX = 'win:';
/** Fila GLOBAL del tope mensual de la plataforma (023, T3618, 1.15.2 (c4)): `m:ai` del dia 1 del mes civil; compartida con el veterinario. */
export const globalMonthlyKey = (today: string): AiUsageKey => ({ scope: 'GLOBAL', subjectKey: 'm:ai', day: `${monthOf(today)}-01`, kind: 'CALL' });
/** Instante de renovacion del tope mensual: 00:00 local del dia 1 del mes siguiente. */
export const globalMonthlyResetsAtOf = (today: string): string => `${nextPeriodStartDay('MONTH', today)}${BOGOTA_MIDNIGHT_UTC}`;
const globalKey = (day: string): AiUsageKey => ({ scope: 'GLOBAL', subjectKey: '', day, kind: 'CALL' });
/** Fila GLOBAL de la ventana vigente del tope por periodo (023, T3615): su `day` es el primer dia civil de la ventana (DAY/WEEK/MONTH); cambiar el periodo cambia la clave y el contador parte de cero. Compartida con el veterinario. */
export const globalWindowKey = (params: Pick<AiParameters, 'globalQuotaPeriod'>, today: string): AiUsageKey => globalKey(periodStartDay(params.globalQuotaPeriod, today));
/** Instante de renovacion de la ventana personal (= la del tope global: mismo periodo). */
export const ownerResetsAtOf = (params: Pick<AiParameters, 'globalQuotaPeriod'>, today: string): string => globalResetsAtOf(params, today);
/** Devuelve la unidad personal en TODOS los contadores donde se sumo (ventana y, en WEEK/MONTH, tambien la fila diaria del cupo mensual). */
async function releaseOwnerUnit(r: RepositorySet, userId: string, params: Pick<AiParameters, 'globalQuotaPeriod'>, today: string): Promise<void> {
  await r.aiUsage.release(ownerWindowKey(userId, params, today));
  if (params.globalQuotaPeriod !== 'DAY') await r.aiUsage.release(ownerKey(userId, today));
}
/** Instante de renovacion de la ventana global (00:00 local del primer dia de la ventana siguiente). */
export const globalResetsAtOf = (params: Pick<AiParameters, 'globalQuotaPeriod'>, today: string): string => `${nextPeriodStartDay(params.globalQuotaPeriod, today)}${BOGOTA_MIDNIGHT_UTC}`;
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
      const consent = enabled && (await hasUnifiedAiConsent(r, userId)) ? true : null;
      const used = await r.aiUsage.used(ownerWindowKey(userId, params, today));
      const globalUsed = await r.aiUsage.used(globalWindowKey(params, today));
      const globalMonthUsed = await r.aiUsage.used(globalMonthlyKey(today));
      // ai-assistant 0.5.3 (i): ventana del tope global que bloquea; el mensual (ai.global_monthly_quota_max) gana si ambos estan agotados (reabre despues).
      const globalCapWindow = globalMonthUsed >= params.globalMonthlyQuotaMax ? 'MONTH' : globalUsed >= params.globalQuotaMax ? params.globalQuotaPeriod : null;
      const monthUsed = await r.aiUsage.usedInMonth(userId, monthOf(today));
      return {
        enabled,
        consentRequired: enabled && consent === null,
        noticeVersion,
        quota: { dailyLimit: params.ownerPeriodQuota, remaining: Math.max(params.ownerPeriodQuota - used, 0), resetsAt: ownerResetsAtOf(params, today), period: params.globalQuotaPeriod },
        globalCapReached: globalCapWindow !== null,
        globalCapWindow,
        monthlyQuota: params.monthlyQuota,
        monthlyRemaining: Math.max(params.monthlyQuota - monthUsed, 0),
        monthlyResetsAt: globalMonthlyResetsAtOf(today),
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
      // E1 (alias DEPRECADO de `ai-consent` 0.1.0): `granted` es el estado del consentimiento unico.
      const found = await r.aiConsents.find(userId, 'AI', ai.noticeVersion);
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
      // E1 (alias DEPRECADO): solo `ai-1` concede, y concede el consentimiento unico.
      await grantUnifiedAiConsent(deps, r, userId);
      const found = await r.aiConsents.find(userId, 'AI', version);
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
    // E1 (alias DEPRECADO): el retiro por pantalla retira el consentimiento unico COMPLETO (historial, escenas, derivados).
    const keys = await deps.uow.runInTransaction((r) => withdrawUnifiedAiConsent(deps, r, userId));
    await purgeObjects(deps, keys, { keepRowIfAbsent: true });
    return { purpose: 'ASSISTANT', noticeVersion: ai.noticeVersion, granted: false, grantedAt: null } as AssistantConsent;
  }
}

interface Prepared {
  readonly params: AiParameters;
  readonly context: ReturnType<typeof buildPetContext>;
}

/** Instante limite de la ventana de retencion: `now - D dias` (ISO UTC con ms; el orden lexicografico es el cronologico). */
export const historyCutoffIso = (nowIso: string, retentionDays: number): string => shiftIsoTimestampDays(nowIso, -retentionDays);

const toStoredTurn = (row: { readonly id: string; readonly question: string; readonly answer: string; readonly refused: boolean; readonly createdAt: string }): AssistantStoredTurn => ({
  id: row.id,
  question: row.question,
  answer: row.answer,
  refused: row.refused,
  createdAt: row.createdAt,
});

/** `POST /api/pets/{petId}/assistant`. */
export class AskPetAssistantUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, petId: string, input: unknown): Promise<AssistantAnswer> {
    const { deps } = this;
    const ai = requireAi(deps);
    const today = deps.clock.todayIsoDate();
    const now = deps.clock.nowIsoTimestamp();

    // 1-5: apagado, acceso, forma, consentimiento y resumen (una transaccion de lectura; el resumen se arma en el servidor).
    const prepared = await deps.uow.runInTransaction(async (r): Promise<Prepared & { question: string; turns: { question: string; answer: string }[] }> => {
      const params = await readAiParameters(r);
      if (!params.enabled) throw disabled();
      const access = await requirePetAction(r, userId, petId, 'READ_ALERTS');
      const body = exactBody(input, ['question', 'turns']);
      if (typeof body['question'] !== 'string') throw invalidShape('Se espera question.', 'question');
      // E1: `turns` esta OBSOLETO (se valida por compatibilidad y se IGNORA); el contexto sale del historial guardado en el servidor.
      if (validateTurns(body['turns']) === null) throw invalidShape('turns no es válido (hasta 6 pares pregunta/respuesta).', 'turns');
      const checked = validateQuestion(body['question']);
      if (!checked.ok) throw new DomainError('ERR-AI-QUESTION-INVALID', undefined, 'question');
      if (!(await hasUnifiedAiConsent(r, userId))) throw new DomainError('ERR-AI-CONSENT-REQUIRED');
      const stored = await r.aiAssistantTurns.listRecent(userId, petId, historyCutoffIso(now, params.historyRetentionDays), Math.min(params.historyMaxTurns, AI_CONVERSATION_MAX_TURNS));
      const turns = stored.map((t) => ({ question: t.question, answer: t.answer }));
      const records = await r.records.listForPet(access.pet.id);
      const summary = buildClinicalSummary('PET', [{ pet: access.pet, records, files: [] }], now, { includeMicrochip: false, includeClinicalFiles: false });
      return { params, context: buildPetContext(summary.pets[0]!), question: checked.question, turns };
    });
    const { params, context, question, turns } = prepared;

    // Guardia local: rechaza antes de llamar y SIN consumir nada (REQ-IAD22-003/010).
    if (!localGuard(question).allowed) {
      const remainingQuota = await this.remaining(userId, today, params);
      const turn = await deps.uow.runInTransaction((r) => this.saveTurn(r, userId, petId, question, REFUSAL_TEXT, true));
      return { answer: REFUSAL_TEXT, refused: true, remainingQuota, ...(turn === null ? {} : { turn }) };
    }

    // 6: reserva atomica de cuota (rechazos, usuario, global y USD) en su propia transaccion, ANTES de la llamada.
    await deps.uow.runInTransaction(async (r) => {
      if ((await r.aiUsage.used(ownerWindowKey(userId, params, today, 'REFUSAL'))) >= refusalCapFor(params.ownerPeriodQuota)) throw new AiQuotaExceededError('USER', ownerResetsAtOf(params, today), params.globalQuotaPeriod);
      if (!(await this.usdAllows(r, params, today, ai))) throw new AiQuotaExceededError('GLOBAL', globalResetsAtOf(params, today), params.globalQuotaPeriod);
      // 023 (T3534, REQ-CUP23-001, EDGE-023-014): orden funcion apagada, tope global, mensual, diario. El mensual se mide dentro de la transaccion de reserva (suma neta de los dias del mes civil de Bogota).
      // 023 (T3618, 1.15.2 (c4)): orden global mensual -> global por periodo -> personal mensual -> personal del periodo; el primero que bloquea fija codigo y resetsAt.
      if ((await r.aiUsage.used(globalMonthlyKey(today))) >= params.globalMonthlyQuotaMax) throw new AiQuotaExceededError('GLOBAL', globalMonthlyResetsAtOf(today), 'MONTH');
      if ((await r.aiUsage.used(globalWindowKey(params, today))) >= params.globalQuotaMax) throw new AiQuotaExceededError('GLOBAL', globalResetsAtOf(params, today), params.globalQuotaPeriod);
      if ((await r.aiUsage.usedInMonth(userId, monthOf(today))) >= params.monthlyQuota) return 'MONTHLY' as const;
      if (!(await r.aiUsage.consume(ownerWindowKey(userId, params, today), params.ownerPeriodQuota))) throw new AiQuotaExceededError('USER', ownerResetsAtOf(params, today), params.globalQuotaPeriod);
      // WEEK/MONTH: la fila diaria sigue sumando (la lee `usedInMonth`); su tope es el cupo mensual, que ya se verifico arriba.
      if (params.globalQuotaPeriod !== 'DAY' && !(await r.aiUsage.consume(ownerKey(userId, today), params.monthlyQuota))) {
        await r.aiUsage.release(ownerWindowKey(userId, params, today));
        return 'MONTHLY' as const;
      }
      if (!(await r.aiUsage.consume(globalMonthlyKey(today), params.globalMonthlyQuotaMax))) {
        await releaseOwnerUnit(r, userId, params, today);
        return 'GLOBAL_MONTH' as const;
      }
      if (!(await r.aiUsage.consume(globalWindowKey(params, today), params.globalQuotaMax))) {
        await r.aiUsage.release(globalMonthlyKey(today));
        await releaseOwnerUnit(r, userId, params, today);
        // Tope global agotado: la unidad de usuario se devuelve y se confirma ANTES de responder 429 GLOBAL (lanzar dentro revertiria el release).
        return 'GLOBAL' as const;
      }
      await recordUsage(r, now, 'ASSISTANT_QUERIES_OWNER'); // 024 (Bloque M, T4134): contador agregado, best-effort.
      return 'OK' as const;
    }).then((outcome) => {
      if (outcome === 'GLOBAL') throw new AiQuotaExceededError('GLOBAL', globalResetsAtOf(params, today), params.globalQuotaPeriod);
      if (outcome === 'GLOBAL_MONTH') throw new AiQuotaExceededError('GLOBAL', globalMonthlyResetsAtOf(today), 'MONTH');
      if (outcome === 'MONTHLY') throw new AiMonthlyQuotaExceededError();
    });

    // 7: llamada al proveedor (fuera de toda transaccion). Prompt y respuesta solo viven en memoria.
    const prompt = buildAssistantPrompt({ context, question, turns, editable: params.ownerSystemPrompt });
    const result = await ai.assistant.complete({ system: prompt.system, user: prompt.user, maxOutputTokens: params.maxOutputTokens, signal: AbortSignal.timeout(ai.timeoutSeconds * 1000) }).catch(() => ({ ok: false as const }));
    const output = result.ok ? parseAssistantOutput(result.text, prompt.system, REFUSAL_TEXT) : null;
    if (!result.ok || output === null) {
      await deps.uow.runInTransaction(async (r) => {
        await releaseOwnerUnit(r, userId, params, today);
        await r.aiUsage.release(globalWindowKey(params, today));
        await r.aiUsage.release(globalMonthlyKey(today));
      });
      throw new DomainError('ERR-AI-UNAVAILABLE');
    }

    // 8: contabilidad. Un rechazo del modelo devuelve la unidad de preguntas y cuenta un rechazo; el costo estimado se suma siempre que hubo llamada.
    return deps.uow.runInTransaction(async (r) => {
      await r.aiUsage.addCost(COST_FN, today, result.costMicros);
      if (output.refused) {
        await releaseOwnerUnit(r, userId, params, today);
        await r.aiUsage.consume(ownerWindowKey(userId, params, today, 'REFUSAL'), refusalCapFor(params.ownerPeriodQuota));
      }
      const used = await r.aiUsage.used(ownerWindowKey(userId, params, today));
      this.alertIfNeeded(await r.aiUsage.costOfMonth(monthOf(today)), params);
      // E1: guarda el turno (solo tras respuesta o rechazo correctos) en la misma transaccion que la contabilidad.
      const turn = await this.saveTurn(r, userId, petId, question, output.answer, output.refused);
      return { answer: output.answer, refused: output.refused, remainingQuota: Math.max(params.ownerPeriodQuota - used, 0), ...(turn === null ? {} : { turn }) };
    });
  }

  /**
   * Guarda el turno y aplica la retencion (N turnos o D dias) en la MISMA transaccion (REQ-IAD22-016/017). Antes de insertar RECOMPRUEBA el consentimiento unico y el acceso de lectura clinica
   * (el usuario pudo retirar el consentimiento o perder la mascota durante la llamada al proveedor): si fallan, no guarda nada. N y D se leen de las filas vigentes (efecto inmediato de /admin).
   */
  private async saveTurn(r: RepositorySet, userId: string, petId: string, question: string, answer: string, refused: boolean): Promise<AssistantStoredTurn | null> {
    if (!(await hasUnifiedAiConsent(r, userId))) return null;
    try {
      await requirePetAction(r, userId, petId, 'READ_ALERTS');
    } catch {
      return null;
    }
    const params = await readAiParameters(r);
    const createdAt = this.deps.clock.nowIsoTimestamp();
    const row = { id: this.deps.ids.nextId(), userId, petId, question, answer, refused, createdAt };
    await r.aiAssistantTurns.insert(row);
    await r.aiAssistantTurns.trimPair(userId, petId, historyCutoffIso(createdAt, params.historyRetentionDays), params.historyMaxTurns);
    return toStoredTurn(row);
  }

  private async remaining(userId: string, today: string, params: AiParameters): Promise<number> {
    const used = await this.deps.uow.runInTransaction((r) => r.aiUsage.used(ownerWindowKey(userId, params, today)));
    return Math.max(params.ownerPeriodQuota - used, 0);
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

/** Acceso de lectura clinica a la mascota; cualquier fallo (inexistente, ajena, sin lectura clinica) se unifica en el 404 uniforme (EDGE-022-016, INV-022-013). */
async function requireClinicalReadUniform(r: RepositorySet, userId: string, petId: string): Promise<void> {
  try {
    await requirePetAction(r, userId, petId, 'READ_ALERTS');
  } catch {
    throw new DomainError('ERR-PET-NOT-FOUND', undefined, 'petId');
  }
}

/**
 * `GET /api/pets/{petId}/assistant/history` (`ai-assistant` 0.4.0, REQ-IAD22-016/017): turnos vigentes (<= N y no vencidos; la lectura NUNCA sirve vencidos aunque el barrido no corra) del usuario sobre la mascota, del mas
 * antiguo al mas reciente. Funcion apagada = 404 `ERR-AI-DISABLED`; sin lectura clinica = 404 uniforme; sin consentimiento vigente = 200 con `turns` vacio.
 */
export class GetAssistantHistoryUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, petId: string): Promise<AssistantHistory> {
    const { deps } = this;
    requireAi(deps);
    return deps.uow.runInTransaction(async (r) => {
      const params = await readAiParameters(r);
      if (!params.enabled) throw disabled();
      await requireClinicalReadUniform(r, userId, petId);
      const rows = (await hasUnifiedAiConsent(r, userId)) ? await r.aiAssistantTurns.listRecent(userId, petId, historyCutoffIso(deps.clock.nowIsoTimestamp(), params.historyRetentionDays), params.historyMaxTurns) : [];
      return { turns: rows.map(toStoredTurn), maxTurns: params.historyMaxTurns, retentionDays: params.historyRetentionDays };
    });
  }
}

/**
 * `DELETE /api/pets/{petId}/assistant/history` (0.4.0, REQ-IAD22-018, SC-022-011): borra SOLO los turnos del propio usuario sobre la mascota. Idempotente; 204 con la funcion apagada o sin consentimiento (derecho de
 * privacidad: no se consulta `ai.owner.enabled`). Mascota inexistente o ajena = 404 uniforme. Auditoria: solo evento y refs HMAC.
 */
export class ClearAssistantHistoryUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, petId: string): Promise<void> {
    const { deps } = this;
    await deps.uow.runInTransaction(async (r) => {
      await requireClinicalReadUniform(r, userId, petId);
      const turns = await r.aiAssistantTurns.deleteByUserPet(userId, petId);
      if (turns > 0) await recordAiAudit(deps, r, { executorUserId: userId, subjectUserId: userId, event: 'AI_HISTORY_DELETED', detail: { cause: 'ON_REQUEST', turns, petRef: deps.auditPseudonym.hmacUserId(petId, deps.auditHmacSecret) } });
    });
  }
}
