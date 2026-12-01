/**
 * `getSceneAllowances` (feature 017, Bloque A2, T2416; REQ-BUG17-010, REQ-BUG17-011, INV-BUG17-007, AD-17-16, AD-17-24; contrato `scene-limits.openapi.yaml` `GET /scene/allowances`): remanentes
 * PROPIOS del usuario autenticado y cuando se renueva cada uno. Cuota propia (calendario, tabla por correo) y cupo de la plataforma (calendario mensual, solo conteo de imagenes; `null` si no hay
 * lectura) y antiabuso en ventana movil de 24 h (intentos del usuario, y con `sceneId` los fallos y cerrados de ESA escena y el enfriamiento). Solo lectura: no escribe nada, no cancela intentos
 * ni crea escenas. NUNCA cifras de USD ni costos. Una escena ajena responde igual que una inexistente (404 `ERR-HOUSE-NOT-FOUND`, sin revelar existencia ni dueno).
 *
 * @implements REQ-BUG17-010, REQ-BUG17-011, INV-BUG17-007, SC-017-018
 */
import { isPrincipalOfPet } from '../../domain/access/pet-ownership.ts';
import { ATTEMPT_WINDOW_SECONDS } from '../../domain/scene/attempt-limits.ts';
import { quotaWindowOf } from '../../domain/scene/quota-window.ts';
import { SCENE_GLOBAL_QUOTA_USED_PREFIX } from '../../domain/scene/provider-parameters.ts';
import { userQuotaWindow } from '../../domain/scene/scene-limits.ts';
import { isoTimestampToEpochMs, shiftIsoTimestamp } from '../../domain/shared/date-utils.ts';
import { DomainError } from '../../generated/index.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { sceneQuotaKeyOf } from './scene-email-quota-support.ts';
import { readSceneLimits } from './scene-limits-runtime.ts';
import { resolveSceneAccess } from './scene-use-cases.ts';
import type { ApplicationDeps, SceneServices } from './use-case-support.ts';

export interface AllowanceWindowView {
  readonly max: number;
  readonly remaining: number;
  readonly windowType: 'CALENDAR' | 'ROLLING_24H';
  readonly windowKey: string | null;
  readonly resetsAt: string | null;
}

export interface SceneAllowancesView {
  readonly period: 'DAY' | 'WEEK' | 'MONTH';
  readonly userQuota: AllowanceWindowView;
  readonly platformQuota: AllowanceWindowView | null;
  readonly antiAbuse: {
    readonly attemptsPerDay: AllowanceWindowView;
    readonly failedForScene: AllowanceWindowView | null;
    readonly closedWithoutCallForScene: AllowanceWindowView | null;
    readonly cooldownSecondsRemaining: number;
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const COOLDOWN_CAP_SECONDS = 3_600;
/** Desfase de `America/Bogota` (sin horario de verano) para la ventana de calendario cuando la composicion de la escena no esta conectada. */
const DEFAULT_UTC_OFFSET_MINUTES = -300;
const USED_TEXT = /^[0-9]{1,9}$/;

function rolling(max: number, count: number, oldestAt: string | null): AllowanceWindowView {
  return { max, remaining: Math.max(0, max - count), windowType: 'ROLLING_24H', windowKey: null, resetsAt: count > 0 && oldestAt !== null ? shiftIsoTimestamp(oldestAt, ATTEMPT_WINDOW_SECONDS * 1000) : null };
}

export class GetSceneAllowancesUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, sceneIdRaw: unknown): Promise<SceneAllowancesView> {
    const { deps } = this;
    // Solo lectura de contadores propios: no exige la composicion de la generacion (sin ella los limites salen de las filas o de la semilla).
    const svc = deps.scene;
    const utcOffset = svc?.utcOffsetMinutes ?? DEFAULT_UTC_OFFSET_MINUTES;
    if (sceneIdRaw !== undefined && (typeof sceneIdRaw !== 'string' || !UUID.test(sceneIdRaw))) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'sceneId debe ser un UUID.', 'sceneId');
    return deps.uow.runInTransaction(async (r) => {
      const now = deps.clock.nowIsoTimestamp();
      const sceneId = sceneIdRaw === undefined ? null : await this.authorizedScene(r, userId, sceneIdRaw as string);
      const limits = await readSceneLimits(r, svc ?? ({} as SceneServices));

      const calendar = userQuotaWindow(limits.userQuotaPeriod, deps.clock.todayIsoDate(), utcOffset);
      const used = await r.sceneEmailQuota.used(await sceneQuotaKeyOf(deps, r, userId), calendar.windowKey);
      const userQuota: AllowanceWindowView = { max: limits.userQuotaMax, remaining: Math.max(0, limits.userQuotaMax - used), windowType: 'CALENDAR', windowKey: calendar.windowKey, resetsAt: calendar.resetsAt };

      const month = userQuotaWindow('MONTH', deps.clock.todayIsoDate(), utcOffset);
      // Conteo del cupo de la plataforma: fila `scene.global_quota_used.YYYY-MM` (ausente = 0) frente al cupo vigente; una fila ilegible = sin dato (la interfaz omite la fila).
      const usedRow = (await r.adminParameters.find(`${SCENE_GLOBAL_QUOTA_USED_PREFIX}${quotaWindowOf(deps.clock.todayIsoDate())}`))?.value ?? '0';
      const platformQuota: AllowanceWindowView | null = USED_TEXT.test(usedRow)
        ? { max: limits.globalQuotaMax, remaining: Math.max(0, limits.globalQuotaMax - Number(usedRow)), windowType: 'CALENDAR', windowKey: month.windowKey, resetsAt: month.resetsAt }
        : null;

      // Misma ventana movil que la generacion: ahora - 24 h, o la marca de reinicio mas reciente de la escena o del usuario (D9-31).
      const since = shiftIsoTimestamp(now, -ATTEMPT_WINDOW_SECONDS * 1000);
      const marks = await r.scenes.findLimitResetMarks(sceneId ?? '', userId);
      const after = (...stamps: readonly (string | null)[]): string => stamps.reduce<string>((acc, m) => { const next = m === null ? acc : shiftIsoTimestamp(m, 1); return next > acc ? next : acc; }, since);
      const from = after(sceneId === null ? null : marks.scene, marks.actor);
      const attemptsPerDay = rolling(limits.attemptsPerUserDay, await r.scenes.countAttemptsByActor(userId, from), await r.scenes.oldestActorAttemptAt(userId, from));

      let failedForScene: AllowanceWindowView | null = null;
      let closedWithoutCallForScene: AllowanceWindowView | null = null;
      let cooldownSecondsRemaining = 0;
      if (sceneId !== null) {
        const failed = await r.scenes.countFailedAttemptsByScene(sceneId, from, userId);
        const closed = await r.scenes.countClosedWithoutCallByScene(sceneId, from, userId);
        failedForScene = rolling(limits.failedPerUserSceneDay, failed.count, failed.oldestAt);
        closedWithoutCallForScene = rolling(limits.closedPerUserSceneDay, closed.count, closed.oldestAt);
        const lastStartedAt = await r.scenes.lastAttemptStartedAt(sceneId, userId);
        if (limits.cooldownSeconds > 0 && lastStartedAt !== null && (await r.scenes.lastAttemptOutcome(sceneId, userId)) === 'SUCCEEDED') {
          const readyAt = isoTimestampToEpochMs(shiftIsoTimestamp(lastStartedAt, limits.cooldownSeconds * 1000));
          cooldownSecondsRemaining = Math.min(COOLDOWN_CAP_SECONDS, Math.max(0, Math.ceil((readyAt - isoTimestampToEpochMs(now)) / 1000)));
        }
      }
      return { period: limits.userQuotaPeriod, userQuota, platformQuota, antiAbuse: { attemptsPerDay, failedForScene, closedWithoutCallForScene, cooldownSecondsRemaining } };
    });
  }

  /** Escena propia (de su hogar con membresia ACTIVE o del propietario sin hogar); ajena o inexistente = el mismo 404 (INV-BUG17-007). */
  private async authorizedScene(r: RepositorySet, userId: string, sceneId: string): Promise<string> {
    const scene = await r.scenes.findById(sceneId);
    const notFound = (): DomainError => new DomainError('ERR-HOUSE-NOT-FOUND', undefined, 'sceneId');
    if (scene === null) throw notFound();
    if (scene.householdId !== null) {
      await resolveSceneAccess(r, userId, { kind: 'HOUSEHOLD', householdId: scene.householdId }).catch(() => {
        throw notFound();
      });
      return scene.id;
    }
    // Escena sin hogar: unico principal = propietario de la escena (primitiva autorizada de src/domain/access; un `ownerUserId` nulo no otorga nada).
    const sceneOwner = scene.ownerUserId;
    if (sceneOwner == null || !isPrincipalOfPet(userId, { ownerUserId: sceneOwner })) throw notFound();
    return scene.id;
  }
}
