/**
 * Sugerencias de usuarios (022, Bloque F, #34; T3312): `GET /api/suggestions/config`, `POST /api/suggestions` y `GET /api/suggestions/roadmap` del contrato `suggestions` 0.1.0.
 * - `suggestions.enabled` se lee de la fila EN CADA peticion (efecto inmediato); apagado = `SuggestionsDisabledError` y la ruta responde el 404 uniforme (text/plain, igual al de una ruta inexistente).
 *   Es independiente de `ai.owner.enabled` (INV-022-005). La sesion se comprueba ANTES en el borde (401).
 * - Envio: forma exacta `{text}` (ERR-SCHEMA-VALIDATION-FAILED) -> texto (ERR-SUG-INVALID, sin consumir cupo) -> cupos 429 diferenciados (nucleo `submitSuggestionCore`). En F1 el analisis es
 *   siempre `NOT_ANALYZED` (la clasificacion con IA es F2). El personaje de presentacion lo elige el servidor y no se persiste (decision 10).
 * - Zona publica: solo grupos `Planned`/`In Progress` con titulo publico curado y sin fusionar; solo `{publicTitle, category, status}` (nunca texto crudo, demanda, ids ni autor; INV-022-003).
 *
 * @implements REQ-SUG22-001, REQ-SUG22-002, REQ-SUG22-003, REQ-SUG22-007, REQ-SUG22-008, REQ-SUG22-010, REQ-SUG22-013, INV-022-003, INV-022-005, INV-022-006, SC-022-007
 */
import { shiftIsoDate } from '../../domain/ai/ai-days.ts';
import { SUGGESTION_HEADER_TEXT_MAX_CHARS } from '../../domain/platform/admin-parameter-catalog.ts';
import { SUGGESTION_GLOBAL_MONTHLY_DEFAULT, SUGGESTION_GLOBAL_MONTHLY_RANGE, SUGGESTION_USER_MONTHLY_DEFAULT, SUGGESTION_USER_MONTHLY_RANGE, SUGGESTION_DAILY_LIMIT_DEFAULT, SUGGESTION_HEADER_DEFAULT_TEXT, SUGGESTION_PENDING_CAP_DEFAULT, SUGGESTION_TEXT_MAX_CHARS, SUGGESTIONS_NOTICE_VERSION, validateSuggestionText } from '../../domain/suggestions/suggestion-limits.ts';
import { countPendingForUser, type SuggestionCategory } from '../../domain/suggestions/suggestion-groups.ts';
import { bogotaDayBounds } from '../../domain/suggestions/suggestion-quota.ts';
import { DomainError } from '../../generated/v44/index.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import type { ApplicationDeps } from './use-case-support.ts';
import { SUGGESTIONS_HEADER_PHOTO_KEY } from '../../domain/media/media-keys.ts';
import { ensureDefaultOperators, signedPhotoUrl } from './admin-suggestion-operators-use-cases.ts';
import { decodeCursor, encodeCursor, intIn } from './admin-suggestions-use-cases.ts';
import { effectiveGroupId } from '../../domain/suggestions/suggestion-groups.ts';
import type { SuggestionStatus } from '../../domain/suggestions/suggestion-groups.ts';
import { classifySuggestion } from './suggestion-classifier.ts';
import { grantUnifiedAiConsent, hasUnifiedAiConsent, withdrawUnifiedAiConsent } from './ai-consent-use-cases.ts';
import { recordAiAudit, aiOpaqueRef } from './ai-audit.ts';
import { purgeObjects } from './media-use-cases.ts';
import { reconcileSuggestionGroups } from './suggestion-retention.ts';
import { loadGroupClosure, submitSuggestionCore, suggestionDailyUsed } from './suggestion-core.ts';

/** Funcion apagada: la ruta lo traduce al 404 uniforme del servidor (sin cuerpo propio). */
export class SuggestionsDisabledError extends Error {
  constructor() {
    super('suggestions disabled');
    this.name = 'SuggestionsDisabledError';
  }
}

const BOGOTA_MIDNIGHT_UTC = 'T05:00:00.000Z';
const invalidShape = (detail: string, field?: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', detail, field ?? null);
const resetsAtOf = (today: string): string => `${shiftIsoDate(today, 1)}${BOGOTA_MIDNIGHT_UTC}`;
const positiveInt = (raw: string | undefined, fallback: number, min: number, max: number): number => (raw !== undefined && /^[1-9][0-9]{0,3}$/.test(raw) && Number(raw) >= min && Number(raw) <= max ? Number(raw) : fallback);

export interface SuggestionParameters {
  readonly enabled: boolean;
  readonly dailyLimit: number;
  readonly pendingCap: number;
  readonly headerText: string;
  /** 023 (T3618, admin-parameters 1.15.2 (c5)): tope GLOBAL de envios por mes civil (1..1 000 000, defecto 500). */
  readonly globalMonthlyMax: number;
  /** 023 (T3618, 1.15.2 (c6)): limite PERSONAL de envios por mes civil (1..100, defecto 5), ademas del diario. */
  readonly userMonthlyLimit: number;
}

/** Entero canonico dentro de rango; ausente, ilegible o fuera de rango = defecto (INV-CFG9-003). */
const boundedInt = (raw: string | undefined, fallback: number, min: number, max: number): number => (raw !== undefined && /^[1-9][0-9]{0,6}$/.test(raw) && Number(raw) >= min && Number(raw) <= max ? Number(raw) : fallback);

/** Parametros vigentes de las filas EN CADA peticion; fila ausente o ilegible = defecto del codigo (INV-CFG9-003). */
export async function readSuggestionParameters(r: RepositorySet): Promise<SuggestionParameters> {
  const raw = async (key: string): Promise<string | undefined> => (await r.adminParameters.find(key))?.value;
  const header = await raw('suggestions.header_text');
  return {
    enabled: (await raw('suggestions.enabled')) === 'true',
    dailyLimit: positiveInt(await raw('suggestions.daily_limit'), SUGGESTION_DAILY_LIMIT_DEFAULT, 1, 20),
    pendingCap: positiveInt(await raw('suggestions.pending_cap'), SUGGESTION_PENDING_CAP_DEFAULT, 1, 50),
    globalMonthlyMax: boundedInt(await raw('suggestions.global_monthly_quota_max'), SUGGESTION_GLOBAL_MONTHLY_DEFAULT, SUGGESTION_GLOBAL_MONTHLY_RANGE.min, SUGGESTION_GLOBAL_MONTHLY_RANGE.max),
    userMonthlyLimit: boundedInt(await raw('suggestions.user_monthly_limit'), SUGGESTION_USER_MONTHLY_DEFAULT, SUGGESTION_USER_MONTHLY_RANGE.min, SUGGESTION_USER_MONTHLY_RANGE.max),
    headerText: header !== undefined && header.trim().length > 0 && header.length <= SUGGESTION_HEADER_TEXT_MAX_CHARS ? header : SUGGESTION_HEADER_DEFAULT_TEXT,
  };
}

async function requireEnabled(r: RepositorySet): Promise<SuggestionParameters> {
  const params = await readSuggestionParameters(r);
  if (!params.enabled) throw new SuggestionsDisabledError();
  return params;
}

export interface SuggestionsConfig {
  readonly headerText: string;
  readonly headerPhotoUrl: string | null;
  readonly textMaxChars: number;
  readonly dailyLimit: number;
  readonly dailyRemaining: number;
  readonly pendingCap: number;
  readonly pendingRemaining: number;
  readonly resetsAt: string;
  readonly noticeVersion: string;
}

/** `GET /api/suggestions/config`: cabecera, limites y cupos restantes DEL propio usuario (no revela el consumo de terceros). */
export class GetSuggestionsConfigUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string): Promise<SuggestionsConfig> {
    const today = this.deps.clock.todayIsoDate();
    const view = await this.deps.uow.runInTransaction(async (r) => {
      const params = await requireEnabled(r);
      const { fromIso, toIso } = bogotaDayBounds(today);
      const dailyUsed = await suggestionDailyUsed(r, userId, today, fromIso, toIso);
      const groupIds = await r.suggestions.groupIdsOfUser(userId);
      const pendingUsed = countPendingForUser(groupIds, await loadGroupClosure(r, groupIds));
      return {
        headerText: params.headerText,
        headerPhotoUrl: null,
        textMaxChars: SUGGESTION_TEXT_MAX_CHARS,
        dailyLimit: params.dailyLimit,
        dailyRemaining: Math.max(params.dailyLimit - dailyUsed, 0),
        pendingCap: params.pendingCap,
        pendingRemaining: Math.max(params.pendingCap - pendingUsed, 0),
        resetsAt: resetsAtOf(today),
        noticeVersion: SUGGESTIONS_NOTICE_VERSION,
      };
    });
    return { ...view, headerPhotoUrl: await signedPhotoUrl(this.deps, SUGGESTIONS_HEADER_PHOTO_KEY) };
  }
}

export interface CreateSuggestionResponse {
  readonly id: string;
  readonly createdAt: string;
  readonly operator: { readonly name: string; readonly photoUrl: string | null; readonly message: string };
  readonly analysis: 'ANALYZED' | 'NOT_ANALYZED';
  /** Solo con `ANALYZED`: categoria elegida por el clasificador (campo opcional aditivo; ausente si no se analizo). */
  readonly category?: SuggestionCategory;
  readonly dailyRemaining: number;
  readonly pendingRemaining: number;
}

/** `POST /api/suggestions`. */
export class CreateSuggestionUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, input: unknown): Promise<CreateSuggestionResponse> {
    const { deps } = this;
    // 1) Funcion apagada: 404 uniforme antes de mirar el cuerpo.
    const params = await deps.uow.runInTransaction(async (r) => {
      const enabled = await requireEnabled(r);
      await ensureDefaultOperators(r, deps.clock.nowIsoTimestamp());
      return enabled;
    });
    // 2) Forma exacta y texto (sin consumir cupo).
    if (typeof input !== 'object' || input === null || Array.isArray(input)) throw invalidShape('El cuerpo debe ser un objeto.');
    const body = input as Record<string, unknown>;
    if (Object.keys(body).some((k) => k !== 'text')) throw invalidShape('El cuerpo trae propiedades no admitidas.');
    if (typeof body['text'] !== 'string') throw invalidShape('Se espera el texto de la sugerencia.', 'text');
    const checked = validateSuggestionText(body['text']);
    if (!checked.ok) throw new DomainError('ERR-SUG-INVALID');
    // 2b) E1 (D22-18, REQ-SUG22-017): sin consentimiento unico de IA vigente = 403 `ERR-SUG-AI-CONSENT-REQUIRED` ANTES de limites y cupos; nada se guarda ni se consume.
    if (!(await deps.uow.runInTransaction((r) => hasUnifiedAiConsent(r, userId)))) throw new DomainError('ERR-SUG-AI-CONSENT-REQUIRED');
    // 3) Cupos y guardado en una sola transaccion con bloqueo por usuario (F1: sin analisis; F2 lo anade con consentimiento).
    const unit = Number.parseInt(deps.ids.nextId().replace(/-/g, '').slice(0, 8), 16) / 0xffffffff;
    const result = await submitSuggestionCore(deps.uow, {
      userId,
      text: checked.text,
      now: deps.clock.nowIsoTimestamp(),
      day: deps.clock.todayIsoDate(),
      dailyLimit: params.dailyLimit,
      pendingCap: params.pendingCap,
      globalMonthlyMax: params.globalMonthlyMax,
      userMonthlyLimit: params.userMonthlyLimit,
      newId: () => deps.ids.nextId(),
      random: unit,
    });
    // 4) F2: clasificacion sincrona con presupuesto; cualquier fallo deja la sugerencia sin analizar (nunca rompe el envio).
    const analysis = await classifySuggestion(deps, { suggestionId: result.suggestionId, userId, text: checked.text, groupId: result.groupId }).then((o) => o, () => ({ outcome: 'NOT_ANALYZED' as const, category: null }));
    return {
      id: result.suggestionId,
      createdAt: result.createdAt,
      operator: { name: result.operator.name, photoUrl: await signedPhotoUrl(deps, result.operator.photoObjectId), message: result.operator.message },
      analysis: analysis.outcome,
      ...(analysis.outcome === 'ANALYZED' && analysis.category !== null ? { category: analysis.category } : {}),
      dailyRemaining: result.dailyRemaining,
      pendingRemaining: result.pendingRemaining,
    };
  }
}

export interface RoadmapItem {
  readonly publicTitle: string;
  /** Descripcion curada por el administrador (0.4.0): se OMITE si es `null`; nunca publica un grupo sin titulo. */
  readonly publicDescription?: string;
  readonly category: SuggestionCategory;
  readonly status: 'Planned' | 'In Progress';
}

/** `GET /api/suggestions/roadmap` (anonima): «En esto estamos trabajando». Orden: `In Progress` antes que `Planned`, luego titulo. */
export class GetSuggestionsRoadmapUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(): Promise<{ items: RoadmapItem[] }> {
    return this.deps.uow.runInTransaction(async (r) => {
      await requireEnabled(r);
      const groups = await r.suggestionGroups.listByStatuses(['Planned', 'In Progress']);
      const items: RoadmapItem[] = [];
      for (const g of groups) {
        const title = g.publicTitle?.trim() ?? '';
        if (g.mergedInto !== null || title.length === 0 || (g.status !== 'Planned' && g.status !== 'In Progress')) continue;
        const description = g.publicDescription?.trim() ?? '';
        items.push({ publicTitle: title, ...(description.length === 0 ? {} : { publicDescription: description }), category: g.category, status: g.status });
      }
      items.sort((a, b) => (a.status === b.status ? a.publicTitle.localeCompare(b.publicTitle, 'es') : a.status === 'In Progress' ? -1 : 1));
      return { items };
    });
  }
}

export interface MySuggestionView {
  readonly id: string;
  readonly text: string;
  readonly createdAt: string;
  readonly status: SuggestionStatus;
}

/**
 * `GET /api/suggestions/mine` (derivada (g)): SOLO las del propio usuario, mas recientes primero, con el estado de su grupo EFECTIVO (sigue `mergedInto`); nunca titulo, categoria, prioridad ni grupo.
 * Paginada por cursor opaco. Funcion apagada = 404 uniforme.
 */
export class ListMySuggestionsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, query: { readonly cursor?: string | undefined; readonly limit?: string | undefined }): Promise<{ items: MySuggestionView[]; nextCursor: string | null }> {
    const limit = intIn(query.limit, 1, 100, 'limit') ?? 25;
    const offset = decodeCursor(query.cursor);
    return this.deps.uow.runInTransaction(async (r) => {
      await requireEnabled(r);
      const mine = await r.suggestions.listByUser(userId);
      const page = mine.slice(offset, offset + limit);
      const nodes = await loadGroupClosure(r, page.map((s) => s.groupId));
      const items: MySuggestionView[] = [];
      for (const s of page) {
        const effective = effectiveGroupId(s.groupId, nodes);
        const status = effective === null ? undefined : nodes.get(effective)?.status;
        if (status !== undefined) items.push({ id: s.id, text: s.body, createdAt: s.createdAt, status });
      }
      return { items, nextCursor: offset + limit < mine.length ? encodeCursor(offset + limit) : null };
    });
  }
}

export interface SuggestionsConsentView {
  readonly purpose: 'SUGGESTIONS';
  readonly noticeVersion: string;
  readonly granted: boolean;
  readonly grantedAt: string | null;
}

const consentBody = (input: unknown): string => {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw invalidShape('El cuerpo debe ser un objeto.');
  const body = input as Record<string, unknown>;
  if (Object.keys(body).some((k) => k !== 'noticeVersion')) throw invalidShape('El cuerpo trae propiedades no admitidas.');
  const version = body['noticeVersion'];
  if (typeof version !== 'string' || version.length < 1 || version.length > 64) throw invalidShape('Se espera noticeVersion.', 'noticeVersion');
  return version;
};

/** `GET /api/suggestions/consent`: `granted` solo con consentimiento de la version VIGENTE del aviso. Funcion apagada = 404 uniforme. */
export class GetSuggestionsConsentUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string): Promise<SuggestionsConsentView> {
    return this.deps.uow.runInTransaction(async (r) => {
      await requireEnabled(r);
      // E1 (alias DEPRECADO de `ai-consent` 0.1.0): `granted` es el estado del consentimiento unico.
      const found = await r.aiConsents.find(userId, 'AI', SUGGESTIONS_NOTICE_VERSION);
      return { purpose: 'SUGGESTIONS', noticeVersion: SUGGESTIONS_NOTICE_VERSION, granted: found !== null, grantedAt: found?.grantedAt ?? null };
    });
  }
}

/** `POST /api/suggestions/consent`: idempotente; otra version = 400 `ERR-SUG-NOTICE-OUTDATED` (no concede). Funcion apagada = 404 uniforme. */
export class GrantSuggestionsConsentUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, input: unknown): Promise<SuggestionsConsentView> {
    const { deps } = this;
    return deps.uow.runInTransaction(async (r) => {
      await requireEnabled(r);
      const version = consentBody(input);
      if (version !== SUGGESTIONS_NOTICE_VERSION) throw new DomainError('ERR-SUG-NOTICE-OUTDATED');
      await grantUnifiedAiConsent(deps, r, userId); // E1 (alias DEPRECADO): solo `ai-1` concede, y concede el consentimiento unico
      const found = await r.aiConsents.find(userId, 'AI', version);
      return { purpose: 'SUGGESTIONS', noticeVersion: version, granted: found !== null, grantedAt: found?.grantedAt ?? null };
    });
  }
}

/**
 * `POST /api/suggestions/consent/withdraw` (derivada (c)): idempotente; 200 SIEMPRE (tambien con la funcion apagada y sin consentimiento previo); sin 400 por version (el cuerpo es informativo).
 * Borra solo el proposito SUGGESTIONS; las sugerencias ya guardadas no se tocan.
 */
export class WithdrawSuggestionsConsentUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, input: unknown): Promise<SuggestionsConsentView> {
    consentBody(input);
    // E1 (alias DEPRECADO): el retiro por pantalla retira el consentimiento unico COMPLETO (historial, escenas, derivados de sugerencias).
    const keys = await this.deps.uow.runInTransaction((r) => withdrawUnifiedAiConsent(this.deps, r, userId));
    await purgeObjects(this.deps, keys, { keepRowIfAbsent: true });
    return { purpose: 'SUGGESTIONS', noticeVersion: SUGGESTIONS_NOTICE_VERSION, granted: false, grantedAt: null };
  }
}

/**
 * `DELETE /api/suggestions/mine/{suggestionId}` (`suggestions` 0.6.0, REQ-SUG22-018, C5.3; derecho de supresion): el usuario borra una sugerencia PROPIA (texto y vector). Se reconcilia el grupo en la misma transaccion: sin autores
 * se borra completo (con `embedding` y titulos; los autores de grupos fusionados cuentan); con otros autores se anulan `embedding` y titulo generado y se conserva el texto ajeno y `public_title`. 404 uniforme si no existe o no es
 * propia (INV-022-002); responde igual con la funcion apagada o sin consentimiento de IA (no es un uso de IA). Auditoria: solo evento y refs (INV-022-016).
 */
export class DeleteMySuggestionUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, suggestionId: string): Promise<void> {
    const { deps } = this;
    await deps.uow.runInTransaction(async (r) => {
      const found = await r.suggestions.find(suggestionId);
      if (found === null || found.userId !== userId) throw new SuggestionsDisabledError(); // 404 uniforme del servidor (text/plain), igual que una ruta inexistente
      await r.suggestions.deleteById(suggestionId);
      await reconcileSuggestionGroups(r, [found.groupId]);
      await recordAiAudit(deps, r, { executorUserId: userId, subjectUserId: userId, event: 'AI_SUGGESTION_DELETED', detail: { suggestionRef: aiOpaqueRef(deps, suggestionId) } });
    });
  }
}
