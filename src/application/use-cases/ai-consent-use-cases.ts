/**
 * Consentimiento UNICO de IA (022, Bloque I, E1; T3440; contrato `ai-consent` 0.2.0 APPROVED (0.1.0 + N y D vigentes), D22-19): `GET`/`POST /api/ai-consent` y `POST /api/ai-consent/withdraw`. UNA fila `ai_consents` con proposito `AI` y version
 * `ai-1` cubre Escenas, Asistente y Sugerencias (por usuario, nunca por mascota: INV-022-005). Asistente y Sugerencias exigen SOLO este consentimiento; Escenas acepta este O el de escena de 006 (`hasActiveConsent`).
 * El retiro es transaccional e idempotente (200 tambien con las funciones apagadas: derecho de privacidad): borra los consentimientos (`AI` y los antiguos por proposito), TODO el historial del asistente, ANULA
 * `embedding` y titulo generado de los grupos con sugerencias del usuario (C5.1; el texto se conserva), y revoca los `SceneConsent` de 006 con purga de imagenes por la cola de medios (REQ-ESC6-025; sin periodo de gracia).
 * Auditoria: solo evento e ID/HMAC, nunca texto (INV-022-016).
 *
 * @implements REQ-IAD22-006, REQ-IAD22-012, REQ-IAD22-018, REQ-IAD22-020, REQ-IAD22-021, REQ-IAD22-023, INV-022-005, INV-022-009, INV-022-014, INV-022-016, EDGE-022-020, SC-022-012
 */
import { AI_CONSENT_PURPOSE, AI_NOTICE_VERSION } from '../../domain/ai/ai-notice.ts';
import { DomainError } from '../../generated/v44/index.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { readAiParameters } from './ai-assistant-use-cases.ts';
import { recordAiAudit } from './ai-audit.ts';
import { purgeObjects } from './media-use-cases.ts';
import { revokeSceneConsentsInTransaction } from './scene-consent-use-cases.ts';
import { hasActiveConsent } from './scene-use-cases.ts';
import { nullifyGroupDerivatives } from './suggestion-retention.ts';
import type { ApplicationDeps } from './use-case-support.ts';

export interface AiConsentView {
  readonly purpose: 'AI';
  readonly noticeVersion: string;
  readonly granted: boolean;
  readonly grantedAt: string | null;
  readonly effective: { readonly SCENES: boolean; readonly ASSISTANT: boolean; readonly SUGGESTIONS: boolean };
  /** `ai-consent` 0.2.0: N vigente (`ai.owner.history_max_turns`, 1..50, defecto 10); siempre presente. */
  readonly historyMaxTurns: number;
  /** `ai-consent` 0.2.0: D vigente (`ai.owner.history_retention_days`, 1..365, defecto 30); siempre presente. */
  readonly historyRetentionDays: number;
}

/** `true` si el usuario tiene el consentimiento unico de IA vigente (`ai-1`). */
export async function hasUnifiedAiConsent(r: RepositorySet, userId: string): Promise<boolean> {
  return (await r.aiConsents.find(userId, AI_CONSENT_PURPOSE, AI_NOTICE_VERSION)) !== null;
}

const invalidShape = (detail: string, field?: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', detail, field ?? null);

function versionOf(input: unknown): string {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw invalidShape('El cuerpo debe ser un objeto.');
  const body = input as Record<string, unknown>;
  if (Object.keys(body).some((k) => k !== 'noticeVersion')) throw invalidShape('El cuerpo trae propiedades no admitidas.');
  const version = body['noticeVersion'];
  if (typeof version !== 'string' || version.length < 1 || version.length > 64) throw invalidShape('Se espera noticeVersion.', 'noticeVersion');
  return version;
}

async function viewOf(deps: ApplicationDeps, r: RepositorySet, userId: string): Promise<AiConsentView> {
  const found = await r.aiConsents.find(userId, AI_CONSENT_PURPOSE, AI_NOTICE_VERSION);
  const granted = found !== null;
  const scenes = granted || (deps.scene !== undefined && ((await hasActiveConsent(r, deps.scene, userId, 'PET_PHOTOS')) || (await hasActiveConsent(r, deps.scene, userId, 'HOUSEHOLD_PHOTO'))));
  const params = await readAiParameters(r);
  return { purpose: AI_CONSENT_PURPOSE, noticeVersion: AI_NOTICE_VERSION, granted, grantedAt: found?.grantedAt ?? null, effective: { SCENES: scenes, ASSISTANT: granted, SUGGESTIONS: granted }, historyMaxTurns: params.historyMaxTurns, historyRetentionDays: params.historyRetentionDays };
}

/**
 * Campos OPCIONALES del alta (`ai-consent` 0.1.0, derivada (f); `RegisterAiConsentFields`): `aiConsentAccepted` (boolean, defecto false) y `aiNoticeVersion` (obligatoria si `aiConsentAccepted=true`; debe ser la vigente `ai-1`).
 * Se separan del cuerpo ANTES de validar con el esquema de 021 (que sigue cerrado y sin cambios, igual orden de validacion): version invalida o tipos incorrectos = 422 `ERR-SCHEMA-VALIDATION-FAILED` SIN crear cuenta.
 * No marcar la casilla NUNCA bloquea el registro.
 */
export function splitAiConsentFields(input: unknown): { readonly rest: unknown; readonly aiConsentAccepted: boolean; readonly aiFieldsPresent: boolean } {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return { rest: input, aiConsentAccepted: false, aiFieldsPresent: false };
  const { aiConsentAccepted, aiNoticeVersion, ...rest } = input as Record<string, unknown>;
  const present = 'aiConsentAccepted' in (input as object) || 'aiNoticeVersion' in (input as object);
  if (aiConsentAccepted !== undefined && typeof aiConsentAccepted !== 'boolean') throw invalidShape('aiConsentAccepted debe ser verdadero o falso.', 'aiConsentAccepted');
  if (aiNoticeVersion !== undefined && (typeof aiNoticeVersion !== 'string' || aiNoticeVersion.length < 1 || aiNoticeVersion.length > 64)) throw invalidShape('aiNoticeVersion no es válida.', 'aiNoticeVersion');
  if (aiConsentAccepted === true && aiNoticeVersion !== AI_NOTICE_VERSION) throw invalidShape('Falta la versión vigente del aviso de IA.', 'aiNoticeVersion');
  return { rest, aiConsentAccepted: aiConsentAccepted === true, aiFieldsPresent: present };
}

/** Concede el consentimiento unico dentro de la transaccion del llamador (idempotente: conserva el primer instante). Lo usan el alta, `POST /api/ai-consent` y los alias. */
export async function grantUnifiedAiConsent(deps: ApplicationDeps, r: RepositorySet, userId: string): Promise<void> {
  await r.aiConsents.grant(userId, AI_CONSENT_PURPOSE, AI_NOTICE_VERSION, deps.clock.nowIsoTimestamp());
}

/**
 * Retiro completo dentro de la transaccion del llamador. Devuelve las claves de imagenes a purgar TRAS el COMMIT. Idempotente. `executorUserId` es quien ejecuta (el propio usuario).
 */
export async function withdrawUnifiedAiConsent(deps: ApplicationDeps, r: RepositorySet, userId: string): Promise<string[]> {
  const had = await hasUnifiedAiConsent(r, userId);
  await r.aiConsents.withdraw(userId, AI_CONSENT_PURPOSE);
  await r.aiConsents.withdraw(userId, 'ASSISTANT');
  await r.aiConsents.withdraw(userId, 'SUGGESTIONS');
  const turns = await r.aiAssistantTurns.deleteByUser(userId);
  const keys = deps.scene === undefined ? [] : await revokeSceneConsentsInTransaction(deps, r, deps.scene, userId);
  const derived = await nullifyGroupDerivatives(r, await r.suggestions.groupIdsOfUser(userId));
  if (had || turns > 0 || keys.length > 0 || derived > 0) {
    await recordAiAudit(deps, r, { executorUserId: userId, subjectUserId: userId, event: 'AI_CONSENT_WITHDRAWN', detail: { turns, sceneImages: keys.length, derivedGroups: derived } });
  }
  if (turns > 0) await recordAiAudit(deps, r, { executorUserId: userId, subjectUserId: userId, event: 'AI_HISTORY_DELETED', detail: { cause: 'CONSENT_WITHDRAWN', turns } });
  return keys;
}

/** `GET /api/ai-consent`: estado propio y efectivo por funcion; sin 404 por funcion apagada (es estado de cuenta). */
export class GetAiConsentUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string): Promise<AiConsentView> {
    return this.deps.uow.runInTransaction((r) => viewOf(this.deps, r, userId));
  }
}

/** `POST /api/ai-consent`: idempotente; otra version = 400 `ERR-AI-NOTICE-OUTDATED` (no concede). */
export class GrantAiConsentUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, input: unknown): Promise<AiConsentView> {
    const version = versionOf(input);
    if (version !== AI_NOTICE_VERSION) throw new DomainError('ERR-AI-NOTICE-OUTDATED');
    return this.deps.uow.runInTransaction(async (r) => {
      await grantUnifiedAiConsent(this.deps, r, userId);
      return viewOf(this.deps, r, userId);
    });
  }
}

/** `POST /api/ai-consent/withdraw`: idempotente; 200 con las funciones apagadas; sin 400 por version (informativa). */
export class WithdrawAiConsentUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, input: unknown): Promise<AiConsentView> {
    versionOf(input);
    const outcome = await this.deps.uow.runInTransaction(async (r) => ({ keys: await withdrawUnifiedAiConsent(this.deps, r, userId), view: await viewOf(this.deps, r, userId) }));
    await purgeObjects(this.deps, outcome.keys, { keepRowIfAbsent: true });
    return outcome.view;
  }
}
