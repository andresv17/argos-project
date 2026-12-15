/**
 * Worker de la escena (feature 006, T856): `runSceneGeneration` ejecuta UN intento y siempre termina (REQ-ESC6-013, REQ-ESC6-036). Protocolo: (1) CLAIM
 * `PENDING -> RUNNING` por compare-and-set y arrendamiento `claimed_at + T_LEASE` (sin ganarlo, `NOOP`: sin leer referencias ni llamar al proveedor; una entrega
 * duplicada, tardía o ajena es `NOOP` sin oráculo); (2) reverificación de los dueños de los datos (cuenta, mascota asignada, consentimiento del driver real);
 * (3) lectura de referencias con límites y degradación (una referencia ausente o ilegible se omite y el intento queda `degraded`, EDGE-ESC6-028), prompt determinista
 * y `provider_call_started_at` ANTES de llamar al generador; (4) validación de la salida por firma; (5) comprobación de la señal y del arrendamiento inmediatamente
 * antes del `put` (un worker cortado no sube objetos tras el vencimiento, H-LCK-006-11); (6) T2 atómico bajo el candado de la escena (intento vigente, arrendamiento,
 * dueños de datos, cuota con la ventana y el máximo FIJADOS en T1, EDGE-ESC6-031), que publica y borra la imagen anterior y el `INTENT`, o cierra el intento sin
 * publicar y encola el objeto para borrar. Un fallo o timeout no descuenta cuota y deja intacta la imagen anterior. La señal de `T_GEN` entra por parámetro
 * (los temporizadores viven en `infrastructure`). Solo escribe tablas de la escena (INV-ESC6-012). Sin reloj ni entropía propios (INV-ARCH-001/002).
 *
 * 017 A2 (T2414): reverificacion del techo USD con costo y techo vigentes (lectura directa de la fila) al marcar la llamada, devolucion idempotente del cupo global y cuota propia en T2.
 *
 * @implements EDGE-018-010, SC-017-014, SC-017-017, SC-017-020, REQ-BUG17-005, REQ-BUG17-010, INV-BUG17-005, EDGE-017-012, EDGE-009-045, REQ-LIM9-003, REQ-LIM9-006, INV-LIM9-002, EDGE-009-028, EDGE-009-042, REQ-FAL7-006, EDGE-007-014, REQ-ESC6-013, REQ-ESC6-014, REQ-ESC6-027, REQ-ESC6-036, INV-ESC6-003, INV-ESC6-004, INV-ESC6-005, INV-ESC6-012, EDGE-ESC6-003, EDGE-ESC6-004, EDGE-ESC6-005, EDGE-ESC6-006, EDGE-ESC6-009, EDGE-ESC6-021, EDGE-ESC6-024, EDGE-ESC6-025, EDGE-ESC6-026, EDGE-ESC6-027, EDGE-ESC6-028, EDGE-ESC6-031, SC-ESC6-017, SC-ESC6-018, SC-ESC6-020, SC-ESC6-032, SC-ESC6-059, SC-ESC6-062, SC-ESC6-063, SC-ESC6-068, SC-ESC6-069, SC-ESC6-070, SC-ESC6-071
 */

import { recordUsage } from './usage-recorder.ts';
import { isPrincipalOfPet } from '../../domain/access/pet-ownership.ts';
import { avatarObjectKey, householdPhotoObjectKey, sceneImageObjectKey } from '../../domain/media/media-keys.ts';
import { buildImagePrompt } from '../../domain/scene/build-image-prompt.ts';
import { decideMode, type ModePlan } from '../../domain/scene/decide-mode.ts';
import { deriveSceneSeed } from '../../domain/scene/scene-seed.ts';
import { parseInputsSnapshot, type InputsSnapshot } from '../../domain/scene/inputs-snapshot.ts';
import { applyPublication, quotaWindowOf } from '../../domain/scene/quota-window.ts';
import { buildScenePayload } from '../../domain/scene/scene-payload.ts';
import { referenceLabel, type ReferenceSlotKind } from '../../domain/scene/reference-labels.ts';
import { isSpendCapReached, userMonthlyWindow, userQuotaWindow } from '../../domain/scene/scene-limits.ts';
import { shiftIsoTimestamp } from '../../domain/shared/date-utils.ts';
import type { AssetRef, SceneErrorCode } from '../../generated/v34/schemas/types.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import type { SceneReferenceImage } from '../ports/scene-image-generator.port.ts';
import type { SceneAttemptRecord, SceneRecord } from '../ports/scene-repositories.port.ts';
import { notifySceneChanged } from './activity-notifications.ts';
import { purgeObjects, requireMedia } from './media-use-cases.ts';
import { recordSceneAttemptAudit } from './scene-audit.ts';
import { sceneQuotaKeyOf } from './scene-email-quota-support.ts';
import { activeSceneModel, alertSceneSpendThreshold, effectiveCapOf, isSceneGenerationUnavailable, monthSpendOf, readSceneLimits } from './scene-limits-runtime.ts';
import { hasActiveConsent, loadLiveInputs, requireScene } from './scene-use-cases.ts';
import type { ApplicationDeps } from './use-case-support.ts';

export type RunSceneOutcome = 'PUBLISHED' | 'FAILED' | 'CANCELLED' | 'NOOP';

/** Cuerpo de la tarea: solo identificadores opacos (contrato `SceneWorkerTask`). */
export interface SceneWorkerJob {
  readonly sceneId: string;
  readonly attemptId: string;
}

interface Claimed {
  readonly scene: SceneRecord;
  readonly attempt: SceneAttemptRecord;
  readonly snapshot: InputsSnapshot;
  readonly totalPets: number;
}

/** Fotos EFECTIVAMENTE enviadas al proveedor tras los filtros del worker (H-KEY-F5-6): solo ellas definen `scene_image_sources` y el consentimiento recomprobado en T2. */
interface SentPhotos {
  readonly petIds: ReadonlySet<string>;
  readonly household: boolean;
  /** La imagen vigente viajó como referencia (modo incremental): hereda las fuentes de la imagen previa. */
  readonly previousImage: boolean;
}

const REFERENCE_MIMES = new Set(['image/png', 'image/webp', 'image/jpeg']);
const resultKey = (attempt: SceneAttemptRecord, sceneId: string): string => sceneImageObjectKey(sceneId, attempt.resultObjectId);

/** Número de una ranura `IMG_n`. */
const slotNumber = (ref: AssetRef): number => Number(ref.slice(4));

/** Renumera las ranuras `IMG_n` conservando las referencias que sobreviven (en su orden) y poniendo a `null` las omitidas. */
function renumber(plan: ModePlan, dropped: ReadonlySet<AssetRef>): ModePlan {
  const kept = new Map<AssetRef, AssetRef>();
  const ordered = [plan.currentSceneRef, plan.householdRef, ...plan.pets.map((p) => p.ref)].filter((ref): ref is AssetRef => ref !== null).sort((a, b) => slotNumber(a) - slotNumber(b));
  for (const ref of ordered) if (!dropped.has(ref)) kept.set(ref, `IMG_${kept.size + 1}` as AssetRef);
  const map = (ref: AssetRef | null): AssetRef | null => (ref === null ? null : (kept.get(ref) ?? null));
  return { ...plan, currentSceneRef: map(plan.currentSceneRef), householdRef: map(plan.householdRef), pets: plan.pets.map((p) => ({ ...p, ref: map(p.ref) })), slotCount: kept.size };
}

export class RunSceneGenerationUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** Fila `SCENE_PUBLISHED` o `SCENE_FAILED` del intento, en la transacción que lo cierra (REQ-ESC6-021). */
  private audit(r: RepositorySet, scene: SceneRecord, attempt: SceneAttemptRecord, event: 'SCENE_PUBLISHED' | 'SCENE_FAILED', result: string): Promise<void> {
    return recordSceneAttemptAudit(this.deps, r, scene, attempt, event, result);
  }

  async execute(job: SceneWorkerJob, signal: AbortSignal): Promise<RunSceneOutcome> {
    const { deps } = this;
    const svc = requireScene(deps);
    const media = requireMedia(deps);
    const claim = await this.claim(job);
    if ('outcome' in claim) return claim.outcome;
    const { scene, attempt, snapshot } = claim;

    // Referencias, prompt y llamada al proveedor (fuera de toda transacción).
    let degraded = attempt.degraded;
    let references: SceneReferenceImage[] = [];
    let prompt = '';
    let sent: SentPhotos = { petIds: new Set(), household: false, previousImage: false };
    try {
      const last = scene.image === null ? null : parseInputsSnapshot(scene.image.inputsSnapshot);
      const plan = decideMode({ last, now: snapshot, hasImage: scene.image !== null, action: attempt.action }) ?? decideMode({ last: null, now: snapshot, hasImage: false, action: 'UPDATE' });
      if (plan === null || plan.mode !== attempt.mode) return this.close(scene.id, attempt, 'FAILED', 'ERR-SCENE-GENERATION-FAILED', degraded);
      const slots: Array<{ ref: AssetRef; key: string; required: boolean; slot: ReferenceSlotKind; petId?: string; household?: true; keep?: true }> = [];
      if (plan.currentSceneRef !== null && scene.image !== null) slots.push({ ref: plan.currentSceneRef, key: sceneImageObjectKey(scene.id, scene.image.id), required: true, slot: { kind: 'SCENE' } });
      if (plan.householdRef !== null && scene.householdId !== null && snapshot.household !== null) slots.push({ ref: plan.householdRef, key: householdPhotoObjectKey(scene.householdId, snapshot.household), required: false, slot: { kind: 'HOUSEHOLD' }, household: true });
      const visibleOrder = plan.pets.filter((p) => p.action !== 'REMOVE').map((p) => p.petId);
      for (const entry of plan.pets) {
        const pet = snapshot.pets.find((p) => p.id === entry.petId);
        if (entry.ref !== null && pet?.photo != null) slots.push({ ref: entry.ref, key: avatarObjectKey(pet.id, pet.photo), required: false, slot: { kind: 'PET', petOrdinal: visibleOrder.indexOf(pet.id) + 1, species: pet.species }, petId: pet.id, ...(entry.action === 'KEEP' ? { keep: true as const } : {}) });
      }
      // N2-16 (B): las ranuras se entregan y se recortan por número de ranura (escena previa, hogar, ADD/REPLACE y, al final, las KEEP).
      slots.sort((a, b) => slotNumber(a.ref) - slotNumber(b.ref));
      const loaded: Array<{ ref: AssetRef; required: boolean; slot: ReferenceSlotKind; mime: string; bytes: Uint8Array; petId?: string; household?: true; keep?: true }> = [];
      const dropped = new Set<AssetRef>();
      for (const slot of slots) {
        let object: Awaited<ReturnType<typeof media.storage.get>> = null;
        for (let tries = 0; tries < 2 && object === null; tries += 1) {
          try {
            object = await media.storage.get(slot.key);
          } catch {
            object = null;
          }
        }
        const stripped = object !== null && REFERENCE_MIMES.has(object.contentType) ? svc.images.strip(object.contentType, object.bytes) : { ok: false as const };
        if (!stripped.ok) {
          if (slot.required) return this.close(scene.id, attempt, 'FAILED', 'ERR-SCENE-GENERATION-FAILED', degraded);
          dropped.add(slot.ref);
          degraded = true;
          continue;
        }
        loaded.push({ ...slot, mime: stripped.mime, bytes: stripped.bytes });
      }
      const fit = svc.images.fit(loaded.map((l) => l.bytes.length));
      if (fit.degraded) {
        // N2-16 (C): omitir por el tope solo fotos KEEP (su apariencia ya está en la escena previa) no marca el intento como degradado.
        for (const l of loaded.slice(fit.kept)) {
          if (l.required) return this.close(scene.id, attempt, 'FAILED', 'ERR-SCENE-GENERATION-FAILED', true);
          dropped.add(l.ref);
          if (l.keep !== true) degraded = true;
        }
      }
      const adjusted = renumber(plan, dropped);
      const delivered = loaded.filter((l) => !dropped.has(l.ref));
      sent = {
        petIds: new Set(delivered.flatMap((l) => (l.petId === undefined ? [] : [l.petId]))),
        household: delivered.some((l) => l.household === true),
        previousImage: delivered.some((l) => l.required),
      };
      references = loaded.filter((l) => !dropped.has(l.ref)).map((l, i) => ({ ref: `IMG_${i + 1}` as SceneReferenceImage['ref'], mime: l.mime, bytes: l.bytes, label: referenceLabel(i + 1, l.slot) }));
      // T1306: bloques editados en /admin leidos en caliente; si la lectura falla rige el prompt de codigo (INV-CFG9-003).
      const blocks = svc.promptBlocks === undefined ? undefined : await svc.promptBlocks().catch(() => undefined);
      // Enmienda 2026-11-24 (INV-ESC6-010/017): la biografía cruda se lee del repositorio (única fuente: el servidor) y `buildScenePayload` la sanea; nunca se registra ni se guarda en el snapshot.
      const { biographies, speciesOthers, maxPets } = await deps.uow.runInTransaction(async (r) => {
        // 017 A2 (AD-17-18): el tope de mascotas del payload se lee en ESTA solicitud (T2), no del arranque.
        const livePets = (await readSceneLimits(r, svc)).maxPets;
        const found = new Map<string, string | null>();
        // REQ-IA11-004: el texto libre `speciesOther` ya no vive en el snapshot; viaja solo en memoria, leído del repositorio con la biografía.
        const others = new Map<string, string | null>();
        for (const entry of adjusted.pets) {
          const pet = await r.pets.findById(entry.petId);
          others.set(entry.petId, pet?.speciesOther ?? null);
          if (entry.action === 'REMOVE') continue;
          // T968 (C-1, R-1 de `/rama`, decisión de Neo): misma compuerta que la foto de la mascota (`loadLiveInputs`): con el driver real, sin consentimiento `PET_PHOTOS` vigente del propietario no sale su biografía.
          const consented = pet !== null && (!svc.realDriver || (await hasActiveConsent(r, svc, pet.ownerUserId, 'PET_PHOTOS')));
          found.set(entry.petId, consented ? (pet.biography ?? null) : null);
        }
        return { biographies: found, speciesOthers: others, maxPets: livePets };
      });
      prompt = buildImagePrompt(buildScenePayload({ plan: adjusted, last, now: snapshot, householdId: scene.householdId, maxPets, totalPets: claim.totalPets, biographies, speciesOthers }), blocks);
    } catch {
      return this.close(scene.id, attempt, 'FAILED', 'ERR-SCENE-GENERATION-FAILED', degraded);
    }

    // Cuota GLOBAL mensual (Fase 14, T948, N2-02 = A; feature 009 `#60`, ADR-009-01, REQ-LIM9-003, INV-LIM9-002). Orden: (1) verificar vigencia del intento SIN consumir; (2)
    // `tryConsume` (descuento atómico en el puerto de cuota; agotada o ilegible = fallo estable sin llamada ni marca, el motivo interno no se expone); (3) reverificar y marcar
    // `provider_call_started_at` ANTES de llamar al proveedor (H-LCK-006-04); si (3) falla porque el intento ya no es el vigente, `refund` devuelve la unidad.
    // Confirmación de `T1210` (P5-01 = B): `tryConsume` (cliente propio del puerto) y la marca (transacción del `UnitOfWork`) NO comparten transacción; una caída física entre
    // (2) y (3) deja UNA unidad sobrecontada, aceptada (EDGE-009-042), sin reconciliación periódica.
    const window = quotaWindowOf(deps.clock.todayIsoDate());
    const stillCurrent = (r: RepositorySet) =>
      r.scenes.lockScene(scene.id).then(async () => {
        const current = await r.scenes.findById(scene.id);
        return current !== null && current.runState === 'generating' && current.currentAttemptId === attempt.id;
      });
    // T1314 (D9-30 (4)): FALLA CERRADO antes de cualquier cuota o llamada. Si el proveedor seleccionado no tiene credenciales (o no admite el modelo vigente, o la lectura falla) el intento se cierra
    // `FAILED` sin `provider_call_started_at` ni unidad de cuota (INV-LIM9-001); el motivo (`PROVIDER_NOT_CONFIGURED`) lo registra el enrutador sin secretos. Nunca recurre al otro proveedor.
    if (svc.providerRouting !== undefined) {
      const selection = await svc.providerRouting.resolve().catch(() => null);
      if (selection === null || !selection.configured) return this.close(scene.id, attempt, 'FAILED', 'ERR-SCENE-GENERATION-FAILED', degraded);
    }
    let periodWindow: string | null = null;
    if (svc.globalQuota !== undefined) {
      if (!(await deps.uow.runInTransaction(stillCurrent))) return this.close(scene.id, attempt, 'CANCELLED', null, degraded);
      let allowed = false;
      try {
        allowed = await svc.globalQuota.tryConsume(window);
      } catch {
        allowed = false;
      }
      if (!allowed) return this.close(scene.id, attempt, 'FAILED', 'ERR-SCENE-GENERATION-FAILED', degraded);
      // 023 (T3618, admin-parameters 1.15.2 (c1)): cupo GLOBAL por ventana del periodo (`scene.global_period_quota_max`), en el mismo punto y con la misma garantia: agotado = fallo estable sin llamada ni marca
      // y se devuelve la unidad mensual ya descontada.
      if (svc.globalQuota.tryConsumePeriod !== undefined) {
        const limits = await deps.uow.runInTransaction((r) => readSceneLimits(r, svc));
        const periodKey = userQuotaWindow(limits.userQuotaPeriod, deps.clock.todayIsoDate(), svc.utcOffsetMinutes).windowKey;
        let periodAllowed = false;
        try {
          periodAllowed = await svc.globalQuota.tryConsumePeriod(periodKey);
        } catch {
          periodAllowed = false;
        }
        if (!periodAllowed) {
          await svc.globalQuota.refund(window);
          return this.close(scene.id, attempt, 'FAILED', 'ERR-SCENE-GENERATION-FAILED', degraded);
        }
        periodWindow = periodKey;
      }
    }

    // T1296 (h): el par registrado es el EFECTIVO (misma lectura en caliente que el adaptador); si la lectura falla se registra null/null (coste maximo en la regla).
    let providerCall: { model: string | null; location: string | null } = { model: null, location: null };
    if (typeof svc.providerCall === 'function') {
      try {
        providerCall = await svc.providerCall();
      } catch {
        /* null/null: el adaptador falla cerrado con la misma lectura */
      }
    } else if (svc.providerCall !== undefined) providerCall = svc.providerCall;
    // T2414 (REQ-BUG17-005, EDGE-009-045, BAJA-1 de `/oracle` T2413): costo y techo VIGENTES en el momento de marcar la llamada, por LECTURA DIRECTA de las filas (sin la cache de 60 s). Si el techo
    // USD bloquea ahora (gasto + costo > techo efectivo) o el costo del modelo activo es invalido, no hay llamada: se devuelve la unidad del cupo global (idempotente: solo este worker, solo una vez
    // por intento, porque un intento no vigente es `NOOP` en el claim) y el intento se cierra sin marca (EDGE-017-012, INV-BUG17-005).
    const costModel = providerCall.model ?? (await activeSceneModel(svc));
    const marked = await deps.uow.runInTransaction(async (r) => {
      if (!(await stillCurrent(r))) return { kind: 'STALE' } as const;
      const limits = await readSceneLimits(r, svc);
      const costMicroUsd = limits.costs[costModel] ?? null;
      const cap = effectiveCapOf(limits);
      if (costMicroUsd === null || cap === null || isSceneGenerationUnavailable(limits, costModel) || isSpendCapReached(await monthSpendOf(deps, r), cap, costMicroUsd)) return { kind: 'CAP' } as const;
      await r.scenes.markProviderCall(attempt.id, deps.clock.nowIsoTimestamp(), { ...providerCall, costMicroUsd });
      await alertSceneSpendThreshold(deps, r, limits);
      return { kind: 'MARKED' } as const;
    });
    if (marked.kind !== 'MARKED') {
      if (svc.globalQuota !== undefined) await svc.globalQuota.refund(window);
      if (svc.globalQuota?.refundPeriod !== undefined && periodWindow !== null) await svc.globalQuota.refundPeriod(periodWindow);
      return marked.kind === 'STALE' ? this.close(scene.id, attempt, 'CANCELLED', null, degraded) : this.close(scene.id, attempt, 'FAILED', 'ERR-SCENE-GENERATION-FAILED', degraded);
    }

    let generated: Awaited<ReturnType<typeof svc.generator.generate>>;
    try {
      generated = await svc.generator.generate({ prompt, references, seed: deriveSceneSeed(attempt.id), signal });
    } catch {
      return this.close(scene.id, attempt, 'FAILED', 'ERR-SCENE-GENERATION-FAILED', degraded);
    }
    if (!generated.ok) return this.close(scene.id, attempt, 'FAILED', generated.code, degraded);
    const verdict = svc.images.validateOutput(generated.image.mime, generated.image.bytes);
    if (!verdict.ok) return this.close(scene.id, attempt, 'FAILED', verdict.code, degraded);
    if (signal.aborted) return this.close(scene.id, attempt, 'FAILED', 'ERR-SCENE-GENERATION-TIMEOUT', degraded);

    // Antes del `put`: la señal y el arrendamiento vigentes (H-LCK-006-11).
    const gate = await deps.uow.runInTransaction(async (r) => {
      await r.scenes.lockScene(scene.id);
      const current = await r.scenes.findById(scene.id);
      if (current === null || current.runState !== 'generating' || current.currentAttemptId !== attempt.id) return 'CANCELLED' as const;
      const now = deps.clock.nowIsoTimestamp();
      if (current.leaseExpiresAt === null || current.leaseExpiresAt <= now) return 'EXPIRED' as const;
      return 'OK' as const;
    });
    if (gate === 'CANCELLED') return this.close(scene.id, attempt, 'CANCELLED', null, degraded);
    if (gate === 'EXPIRED') return this.close(scene.id, attempt, 'FAILED', 'ERR-SCENE-LEASE-EXPIRED', degraded);
    const key = resultKey(attempt, scene.id);
    try {
      await media.storage.put(key, verdict.bytes, verdict.mime);
    } catch {
      return this.close(scene.id, attempt, 'FAILED', 'ERR-SCENE-GENERATION-FAILED', degraded);
    }

    // T2 atómico.
    const published = await deps.uow.runInTransaction(async (r) => {
      await r.scenes.lockScene(scene.id);
      const current = await r.scenes.findById(scene.id);
      const live = await r.scenes.findAttemptById(attempt.id);
      const now = deps.clock.nowIsoTimestamp();
      const finish = async (outcome: 'FAILED' | 'CANCELLED', code: SceneErrorCode | null, internalReason?: string) => {
        if (live !== null && live.outcome === null && (await r.scenes.closeAttempt({ sceneId: scene.id, attemptId: attempt.id, outcome, errorCode: code, degraded, now }))) {
          await r.mediaQueue.enqueue(key, 'DELETE', now);
          await this.audit(r, scene, attempt, 'SCENE_FAILED', internalReason ?? code ?? outcome);
        }
        return { outcome } as const;
      };
      if (current === null || live === null || live.outcome !== null || current.runState !== 'generating' || current.currentAttemptId !== attempt.id) {
        if (current !== null) await r.mediaQueue.enqueue(key, 'DELETE', now);
        return { outcome: 'CANCELLED' } as const;
      }
      if (current.leaseExpiresAt === null || current.leaseExpiresAt <= now) return finish('FAILED', 'ERR-SCENE-LEASE-EXPIRED');
      const owners = await this.dataOwners(r, current, snapshot, attempt.actorUserId, sent);
      if (owners === null) return finish('CANCELLED', null);
      // 017 A2 (REQ-BUG17-008, INV-BUG17-007): la cuota de T2 es la PROPIA del usuario que genero (publicaciones exitosas suyas en la ventana y con el maximo fijados en T1, EDGE-ESC6-031);
      // lo publicado por otro usuario de la escena no cuenta. El contador por escena (`consumedGenerations`, mes) solo se conserva como arrastre de recreacion del hogar (EDGE-ESC6-033).
      // 017 AD-17-30: la cuota propia es la del CORREO de quien genero (`scene_email_quota_usage`, incremento atomico hasta el maximo fijado en T1): el consumo sobrevive al hogar, a las escenas y a los intentos.
      // 023 (T3618, admin-parameters 1.15.2 (c2)): ademas del periodo rige el cupo PERSONAL MENSUAL (ventana `M`+YYYY-MM, tope leido de la fila en este momento). Se verifica ANTES de descontar el del periodo
      // para no dejar una unidad del periodo sin imagen; ambos descuentos son atomicos y viven en esta transaccion.
      const actorKey = await sceneQuotaKeyOf(deps, r, attempt.actorUserId);
      const monthlyWindow = userMonthlyWindow(deps.clock.todayIsoDate(), svc.utcOffsetMinutes).windowKey;
      const monthlyMax = (await readSceneLimits(r, svc)).userMonthlyQuotaMax;
      if ((await r.sceneEmailQuota.used(actorKey, monthlyWindow)) >= monthlyMax) return finish('FAILED', 'ERR-SCENE-GENERATION-FAILED', 'SCENE_MONTHLY_QUOTA_AT_T2');
      if (!(await r.sceneEmailQuota.consume({ emailKey: actorKey, windowKey: attempt.quotaWindow, max: attempt.quotaMax, now }))) {
        // H-KEY-F5-7: el código visible es el estable; el motivo interno (no es un ERR-*) solo va a la auditoría.
        return finish('FAILED', 'ERR-SCENE-GENERATION-FAILED', 'SCENE_QUOTA_AT_T2');
      }
      if (!(await r.sceneEmailQuota.consume({ emailKey: actorKey, windowKey: monthlyWindow, max: monthlyMax, now }))) return finish('FAILED', 'ERR-SCENE-GENERATION-FAILED', 'SCENE_MONTHLY_QUOTA_AT_T2');
      const bookWindow = /^\d{4}-\d{2}$/.test(attempt.quotaWindow) ? attempt.quotaWindow : quotaWindowOf(deps.clock.todayIsoDate());
      const quota = applyPublication({ consumed: current.consumedGenerations, window: current.quotaWindow, attemptWindow: bookWindow, attemptMax: Number.MAX_SAFE_INTEGER });
      const previous = await r.scenes.publishImage({
        sceneId: scene.id,
        attemptId: attempt.id,
        image: { id: attempt.resultObjectId, mime: verdict.mime, sizeBytes: verdict.bytes.length, fingerprint: attempt.fingerprint, inputsSnapshot: attempt.inputsSnapshot, createdAt: now },
        degraded,
        consumedGenerations: quota.consumed,
        quotaWindow: quota.window,
        ownerUserIds: owners,
        now,
      });
      if (previous !== null) await r.mediaQueue.enqueue(sceneImageObjectKey(scene.id, previous), 'DELETE', now);
      await r.mediaQueue.remove(key);
      await this.audit(r, scene, attempt, 'SCENE_PUBLISHED', 'OK');
      await recordUsage(r, now, 'SCENES_GENERATED'); // 024 (Bloque M, T4134): contador agregado, best-effort.
      // 016 REQ-EMI16-004: solo la escena DEL HOGAR avisa a los demás miembros; el solicitante del intento es el autor (misma transacción que la publicación).
      if (current.householdId !== null) await notifySceneChanged(deps, r, { householdId: current.householdId, attemptId: attempt.id, actorUserId: attempt.actorUserId, now });
      return { outcome: 'PUBLISHED', previous } as const;
    });
    if (published.outcome === 'PUBLISHED') {
      if (published.previous !== null) await purgeObjects(deps, [sceneImageObjectKey(scene.id, published.previous)]);
      return 'PUBLISHED';
    }
    await purgeObjects(deps, [key]);
    return published.outcome;
  }

  /** Claim, reverificación y datos para el prompt; `{ outcome }` si no hay nada que ejecutar. */
  private async claim(job: SceneWorkerJob): Promise<Claimed | { readonly outcome: RunSceneOutcome }> {
    const { deps } = this;
    const svc = requireScene(deps);
    const result = await deps.uow.runInTransaction(async (r): Promise<Claimed | { readonly outcome: RunSceneOutcome; readonly purge?: string }> => {
      const attempt = await r.scenes.findAttemptById(job.attemptId);
      if (attempt === null || attempt.sceneId !== job.sceneId || attempt.phase !== 'PENDING') return { outcome: 'NOOP' };
      const scene = await r.scenes.findById(job.sceneId);
      if (scene === null) return { outcome: 'NOOP' };
      await r.scenes.lockScene(scene.id);
      const now = deps.clock.nowIsoTimestamp();
      const key = resultKey(attempt, scene.id);
      const abandon = async (outcome: 'FAILED' | 'CANCELLED', code: SceneErrorCode | null) => {
        if (await r.scenes.closeAttempt({ sceneId: scene.id, attemptId: attempt.id, outcome, errorCode: code, degraded: false, now })) {
          await r.mediaQueue.enqueue(key, 'DELETE', now);
          await this.audit(r, scene, attempt, 'SCENE_FAILED', code ?? outcome);
        }
        return { outcome: 'NOOP' as const, purge: key };
      };
      if (scene.currentAttemptId !== attempt.id) return abandon('CANCELLED', null);
      if (scene.runState === 'generating' && scene.leaseExpiresAt !== null && scene.leaseExpiresAt <= now) {
        const expired = await r.scenes.expireLease(scene.id, now);
        if (expired !== null) {
          await r.mediaQueue.enqueue(key, 'DELETE', now);
          await this.audit(r, scene, expired, 'SCENE_FAILED', 'ERR-SCENE-LEASE-EXPIRED');
        }
        return { outcome: 'NOOP', purge: key };
      }
      if (!(await r.scenes.claimAttempt({ sceneId: scene.id, attemptId: attempt.id, now, leaseExpiresAt: shiftIsoTimestamp(now, svc.leaseSeconds * 1000) }))) return { outcome: 'NOOP' };
      const snapshot = parseInputsSnapshot(attempt.inputsSnapshot);
      if (snapshot === null) {
        await r.scenes.closeAttempt({ sceneId: scene.id, attemptId: attempt.id, outcome: 'FAILED', errorCode: 'ERR-SCENE-GENERATION-FAILED', degraded: false, now });
        await r.mediaQueue.enqueue(key, 'DELETE', now);
        await this.audit(r, scene, attempt, 'SCENE_FAILED', 'ERR-SCENE-GENERATION-FAILED');
        return { outcome: 'FAILED', purge: key };
      }
      const owners = await this.dataOwners(r, scene, snapshot, attempt.actorUserId, null);
      if (owners === null) return { ...(await abandon('CANCELLED', null)), outcome: 'CANCELLED' };
      const live = await loadLiveInputs(deps, r, { householdId: scene.householdId, ownerUserId: scene.ownerUserId, role: 'OWNER' });
      return { scene, attempt: { ...attempt, phase: 'RUNNING', claimedAt: now }, snapshot, totalPets: live.total };
    });
    if ('outcome' in result) {
      if (result.purge !== undefined) await purgeObjects(deps, [result.purge]);
      return { outcome: result.outcome };
    }
    return result;
  }

  /** Cierra el intento sin publicar (`FAILED` o `CANCELLED`), encola su objeto para borrar y lo purga tras el COMMIT. */
  private async close(sceneId: string, attempt: SceneAttemptRecord, outcome: 'FAILED' | 'CANCELLED', code: SceneErrorCode | null, degraded: boolean): Promise<RunSceneOutcome> {
    const { deps } = this;
    const key = resultKey(attempt, sceneId);
    await deps.uow.runInTransaction(async (r) => {
      await r.scenes.lockScene(sceneId);
      const now = deps.clock.nowIsoTimestamp();
      const scene = await r.scenes.findById(sceneId);
      if (scene === null) return;
      if (code === 'ERR-SCENE-LEASE-EXPIRED') {
        const expired = await r.scenes.expireLease(sceneId, now);
        if (expired !== null) {
          await r.mediaQueue.enqueue(key, 'DELETE', now);
          await this.audit(r, scene, expired, 'SCENE_FAILED', code);
          return;
        }
      }
      if (await r.scenes.closeAttempt({ sceneId, attemptId: attempt.id, outcome, errorCode: code, degraded, now })) {
        await r.mediaQueue.enqueue(key, 'DELETE', now);
        await this.audit(r, scene, attempt, 'SCENE_FAILED', code ?? outcome);
      }
    });
    await purgeObjects(deps, [key]);
    return outcome;
  }

  /**
   * Dueños de los datos de la imagen (REQ-ESC6-036 (4), H-KEY-F5-6). Existencia de cuenta y mascota asignada (o, sin hogar, del propietario sin asignar): TODOS los
   * dueños del snapshot, hayan viajado o no sus fotos. Consentimiento vigente (driver real): el actor y los dueños de fotos ENVIADAS (`sent`); en el claim, que aún no
   * conoce los filtros, `sent` es `null` y se exige para toda foto del snapshot. `null` si falta algo (EDGE-ESC6-025) o si una mascota de la huella está DECEASED (REQ-FAL7-006, EDGE-007-014); si no, los ids únicos de `scene_image_sources`:
   * quien subió la foto del hogar y cada dueño de foto de mascota enviadas, más las fuentes de la imagen previa si viajó como referencia (la imagen nueva deriva de ella).
   */
  private async dataOwners(r: RepositorySet, scene: SceneRecord, snapshot: InputsSnapshot, actorUserId: string, sent: SentPhotos | null): Promise<string[] | null> {
    const svc = requireScene(this.deps);
    const sources = new Set<string>();
    if ((await r.users.findById(actorUserId)) === null) return null;
    if (svc.realDriver && !(await hasActiveConsent(r, svc, actorUserId, 'PET_PHOTOS')) && !(await hasActiveConsent(r, svc, actorUserId, 'HOUSEHOLD_PHOTO'))) return null;
    for (const entry of snapshot.pets) {
      const pet = await r.pets.findById(entry.id);
      if (pet === null || (await r.users.findById(pet.ownerUserId)) === null) return null;
      // REQ-FAL7-006, EDGE-007-014: una mascota de la huella que pasó a DECEASED durante la generación cancela la publicación (CANCELLED, sin cuota).
      if (pet.lifeStatus === 'DECEASED') return null;
      const assignments = await r.assignments.listByPet(pet.id);
      const placed = scene.householdId !== null ? assignments.some((a) => a.householdId === scene.householdId) : isPrincipalOfPet(scene.ownerUserId ?? '', pet) && assignments.length === 0;
      if (!placed) return null;
      const photoSent = entry.photo !== null && (sent === null || sent.petIds.has(pet.id));
      if (photoSent) {
        if (svc.realDriver && !(await hasActiveConsent(r, svc, pet.ownerUserId, 'PET_PHOTOS'))) return null;
        sources.add(pet.ownerUserId);
      }
    }
    if (snapshot.household !== null && scene.householdId !== null) {
      const photo = await r.scenes.findHouseholdPhoto(scene.householdId);
      if (photo === null || photo.objectId !== snapshot.household || (await r.users.findById(photo.uploadedByUserId)) === null) return null;
      if (sent === null || sent.household) {
        if (svc.realDriver && !(await hasActiveConsent(r, svc, photo.uploadedByUserId, 'HOUSEHOLD_PHOTO'))) return null;
        sources.add(photo.uploadedByUserId);
      }
    }
    if (sent !== null && sent.previousImage) for (const owner of await r.scenes.findImageSources(scene.id)) sources.add(owner);
    return [...sources].sort();
  }
}
