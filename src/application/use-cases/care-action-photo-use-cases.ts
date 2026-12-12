/**
 * Foto opcional del cuidador como evidencia de una accion de cuidado (023, Bloque I, T3693/T3694/T3695, [GH:#112]; contrato `care-action-photo` 0.2.0 APPROVED; REQ-FOT23-001..005, D23-12, INV-023-006, EDGE-023-011).
 *
 * - ADJUNTAR (cuenta: `PUT /care-actions/{id}/photo`; enlace: `POST /care-links/photo`, token en el cuerpo): orden = disponibilidad -> (token, limite por token) -> cuota diaria 429 -> accion propia y dentro de la ventana
 *   de adjuntar (`canRevertUntil`) 404 uniforme -> 409 ya adjunta -> validacion y saneo 413/415 (SIN recomprimir; el cliente reduce) -> intencion en la cola -> `put` fuera de toda transaccion -> transaccion final
 *   (candado de la mascota, todo re-verificado, fila + contador +1, retiro de la intencion). 409, 413 y 415 NO consumen cupo (el contador solo sube al aceptar). Clave `care/<petId>/photo/<objectId>`.
 * - LECTURA: URL firmada de vida corta (`signedUrlTtlSeconds`) SOLO para los propietarios de la mascota (OWNER y CO_OWNER); cuidadores (incluido quien la subio) y miembros sin titularidad, 404 uniforme.
 * - SIN PURGA (0.2.0): la foto se conserva asociada a la accion tras el fin, la revocacion o la baja del cuidador; solo la elimina la cascada del borrado de la mascota (o deshacer la accion).
 * - Interruptor `deps.carePhotoEnabled` (la composicion lo habilita por defecto; solo ARGOS_CARE_PHOTO_ENABLED=false lo apaga): apagado, 404 uniforme y nada se escribe.
 *
 * @implements REQ-FOT23-001, REQ-FOT23-002, REQ-FOT23-003, REQ-FOT23-004, REQ-FOT23-005, INV-023-006, EDGE-023-011, INV-ARC-001, INV-GCS-002, ERR-FOT23-ALREADY-ATTACHED, ERR-FOT23-DAILY-LIMIT, ERR-FOT23-TOO-LARGE, ERR-FOT23-UNSUPPORTED-TYPE, SC-023-009
 */
import { DomainError } from '../../generated/v46/index.ts';
import { carePhotoScope, isWithinAttachWindow, sanitizeCareActionPhoto } from '../../domain/care/care-action-photo.ts';
import { bogotaCivilDate } from '../../domain/care/care-time.ts';
import { careActionPhotoObjectKey, neutralFilename } from '../../domain/media/index.ts';
import { CARE_PHOTO_DAILY_LIMIT, CARE_PHOTO_LIST_MAX } from '../../domain/platform/feature-023-limits.ts';
import type { CareActionPhotoRecord } from '../ports/care-action-photo.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { petNotFound, requireCareContext } from './care-support.ts';
import { precheckToken, resolveLink, resolveLocked, type AfterToken } from './care-link-use-cases.ts';
import { mapStorageError, purgeObjects, requireMedia } from './media-use-cases.ts';
import { lockPet, type ApplicationDeps } from './use-case-support.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 404 uniforme de la cuenta: accion inexistente, ajena, fuera de la ventana, sin permiso o funcionalidad apagada (nunca distingue causas). */
const notFound = (): unknown => petNotFound();
/** 404 uniforme del enlace (el mismo del resto del espacio). */
const linkNotFound = (): DomainError => new DomainError('ERR-ENL15-LINK-NOT-FOUND');

/** Interruptor de disponibilidad (apagado por defecto). */
export const isCarePhotoEnabled = (deps: Pick<ApplicationDeps, 'carePhotoEnabled'>): boolean => deps.carePhotoEnabled === true;

/** Lo que decide la fase 1 y se re-verifica en la transaccion final. */
interface AttachContext {
  readonly actionId: string;
  readonly petId: string;
  readonly uploadedBy: 'ACCOUNT' | 'LINK';
  readonly userId: string | null;
  readonly linkId: string | null;
  readonly scope: string;
  readonly day: string;
}

async function assertQuota(r: RepositorySet, scope: string, day: string): Promise<void> {
  if ((await r.careActionPhotos.uploadedOnDay(scope, day)) >= CARE_PHOTO_DAILY_LIMIT) throw new DomainError('ERR-FOT23-DAILY-LIMIT');
}

async function assertNotAttached(r: RepositorySet, actionId: string): Promise<void> {
  if ((await r.careActionPhotos.findByAction(actionId)) !== null) throw new DomainError('ERR-FOT23-ALREADY-ATTACHED');
}

/** Cuenta: la accion es propia (`performed_by_user_id` = sesion), DONE, no revertida y dentro de la ventana; la cuenta aun puede registrar cuidado (`BASIC_LOG` o titular). */
async function resolveAccountContext(r: RepositorySet, userId: string, actionId: string, now: string): Promise<AttachContext> {
  const scope = carePhotoScope('ACCOUNT', userId);
  const day = bogotaCivilDate(now);
  await assertQuota(r, scope, day);
  const ref = UUID.test(actionId) ? await r.careActionPhotos.findActionRef(actionId) : null;
  if (ref === null || ref.performedByUserId !== userId || ref.status !== 'DONE' || ref.revertedAt !== null || !isWithinAttachWindow(ref.performedAt, now)) throw notFound();
  const ctx = await requireCareContext(r, userId, ref.petId, now);
  if (!ctx.access.canLogCare) throw notFound();
  await assertNotAttached(r, actionId);
  return { actionId, petId: ref.petId, uploadedBy: 'ACCOUNT', userId, linkId: null, scope, day };
}

/** Enlace: la accion es de ESTE enlace y de SU mascota (registrada por el), DONE, no revertida y dentro de la ventana; el enlace sigue activo. */
async function resolveLinkContext(r: RepositorySet, linkId: string, petId: string, actionId: string, now: string): Promise<AttachContext> {
  const scope = carePhotoScope('LINK', linkId);
  const day = bogotaCivilDate(now);
  await assertQuota(r, scope, day);
  const ref = UUID.test(actionId) ? await r.careActionPhotos.findActionRef(actionId) : null;
  if (ref === null || ref.petId !== petId || ref.performedByLinkId !== linkId || ref.status !== 'DONE' || ref.revertedAt !== null || !isWithinAttachWindow(ref.performedAt, now)) throw linkNotFound();
  await assertNotAttached(r, actionId);
  return { actionId, petId, uploadedBy: 'LINK', userId: null, linkId, scope, day };
}

interface Stored {
  readonly actionId: string;
}

/**
 * Fases 2 a 5 comunes: saneo (413/415), intencion, `put`, transaccion final. `reverify` repite la fase 1 bajo el candado de la mascota (la accion pudo revertirse, vencer la ventana, revocarse el acceso o agotarse el cupo).
 */
async function sanitizeAndStore(
  deps: ApplicationDeps,
  first: AttachContext,
  bytes: Uint8Array,
  reverify: (r: RepositorySet, now: string) => Promise<AttachContext>,
): Promise<Stored> {
  const media = requireMedia(deps);
  const verdict = sanitizeCareActionPhoto(bytes);
  if (!verdict.ok) throw new DomainError(verdict.reason === 'TOO_LARGE' ? 'ERR-FOT23-TOO-LARGE' : 'ERR-FOT23-UNSUPPORTED-TYPE');
  const objectId = deps.ids.nextId();
  const key = careActionPhotoObjectKey(first.petId, objectId);
  await deps.uow.runInTransaction((r) => r.mediaQueue.enqueue(key, 'INTENT', deps.clock.nowIsoTimestamp()));
  try {
    await media.storage.put(key, verdict.bytes, verdict.mime);
  } catch (error) {
    throw mapStorageError(error); // la fila INTENT sigue; el mantenimiento la convierte en DELETE tras 1 h
  }
  try {
    return await deps.uow.runInTransaction(async (r) => {
      await lockPet(r, first.petId);
      const now = deps.clock.nowIsoTimestamp();
      const ctx = await reverify(r, now);
      const record: CareActionPhotoRecord = {
        id: objectId,
        careLogEntryId: ctx.actionId,
        petId: ctx.petId,
        objectKey: key,
        mime: verdict.mime,
        sizeBytes: verdict.bytes.length,
        uploadedBy: ctx.uploadedBy,
        careAccessRef: ctx.scope,
        uploadedByUserId: ctx.userId,
        uploadedByLinkId: ctx.linkId,
        createdAt: now,
      };
      await r.careActionPhotos.insert(record);
      // B-3 de /rama-trinity T3698: el contador se suma de forma atomica con el tope; dos subidas del mismo usuario en mascotas distintas (candados distintos) no pasan de 10 al dia. Sin cupo: 429 y la transaccion se revierte.
      if (!(await r.careActionPhotos.bumpDay(ctx.scope, ctx.day, CARE_PHOTO_DAILY_LIMIT))) throw new DomainError('ERR-FOT23-DAILY-LIMIT');
      await r.mediaQueue.remove(key);
      return { actionId: ctx.actionId };
    });
  } catch (error) {
    try {
      await deps.uow.runInTransaction((r) => r.mediaQueue.enqueue(key, 'DELETE', deps.clock.nowIsoTimestamp()));
      await purgeObjects(deps, [key]);
    } catch {
      // la fila INTENT sigue; el mantenimiento la convierte en DELETE tras 1 h
    }
    if (isUniqueViolation(error)) throw new DomainError('ERR-FOT23-ALREADY-ATTACHED'); // carrera con otra subida de la misma accion
    throw error;
  }
}

const isUniqueViolation = (error: unknown): boolean => {
  const e = error as { code?: unknown; message?: unknown } | null;
  return (typeof e?.code === 'string' && (e.code === '23505' || e.code.startsWith('SQLITE_CONSTRAINT'))) && typeof e.message === 'string' && /care_log_entry_id|care_action_photos/.test(e.message);
};

/** Cuenta (cookie): `PUT /care-actions/{actionId}/photo`, cuerpo binario crudo. @implements REQ-FOT23-001, REQ-FOT23-002, REQ-FOT23-005 */
export class AttachCareActionPhotoUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, actionId: string, bytes: Uint8Array): Promise<Stored> {
    if (!isCarePhotoEnabled(this.deps)) throw notFound();
    const { deps } = this;
    const first = await deps.uow.runInTransaction((r) => resolveAccountContext(r, userId, actionId, deps.clock.nowIsoTimestamp()));
    return sanitizeAndStore(deps, first, bytes, (r, now) => resolveAccountContext(r, userId, actionId, now));
  }
}

/** Enlace temporal: `POST /care-links/photo` (multipart; el token viaja en el cuerpo). El orden de guardas HTTP lo fija la ruta; aqui: token (404 uniforme) -> limite por token -> cuota -> accion. @implements REQ-FOT23-004 */
export class AttachCareActionPhotoByLinkUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(token: unknown, actionId: string, bytes: Uint8Array, afterToken?: AfterToken): Promise<Stored> {
    if (!isCarePhotoEnabled(this.deps)) throw linkNotFound();
    const { deps } = this;
    await precheckToken(deps, token);
    const first = await deps.uow.runInTransaction(async (r) => {
      const now = deps.clock.nowIsoTimestamp();
      const { link, tokenHash } = await resolveLink(r, token, now);
      afterToken?.(tokenHash);
      return resolveLinkContext(r, link.id, link.petId, actionId, now);
    });
    return sanitizeAndStore(deps, first, bytes, async (r, now) => {
      const { link, petId } = await resolveLocked(r, token, now);
      return resolveLinkContext(r, link.id, petId, actionId, now);
    });
  }
}

export interface CareActionPhotoReadUrl {
  readonly url: string;
  readonly expiresAt: string;
}

/** `GET /care-actions/{actionId}/photo`: URL firmada de lectura de 300 s (`ARGOS_MEDIA_SIGNED_URL_TTL_SECONDS`). @implements REQ-FOT23-002 */
export class GetCareActionPhotoUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, actionId: string): Promise<CareActionPhotoReadUrl> {
    if (!isCarePhotoEnabled(this.deps)) throw notFound();
    const media = requireMedia(this.deps);
    const found = await this.deps.uow.runInTransaction(async (r) => {
      const now = this.deps.clock.nowIsoTimestamp();
      const photo = UUID.test(actionId) ? await r.careActionPhotos.findByAction(actionId) : null;
      if (photo === null) throw notFound();
      const ctx = await requireCareContext(r, userId, photo.petId, now); // 404 si la mascota no es legible
      if (!ctx.titular) throw notFound(); // solo OWNER y CO_OWNER (0.2.0): ni miembros sin titularidad ni cuidadores, incluido quien la subio
      return photo;
    });
    try {
      const signed = await media.storage.createReadUrl({
        key: found.objectKey,
        contentType: found.mime,
        filename: neutralFilename('PHOTO', found.mime as 'image/jpeg' | 'image/png' | 'image/webp'),
        ttlSeconds: media.limits.signedUrlTtlSeconds,
      });
      return { url: signed.url, expiresAt: signed.expiresAt };
    } catch (error) {
      throw mapStorageError(error);
    }
  }
}

export interface CareActionPhotoListItem {
  readonly actionId: string;
  readonly uploadedBy: 'ACCOUNT' | 'LINK';
  readonly createdAt: string;
}

/** `GET /pets/{petId}/care-photos`: solo metadatos (sin URL, sin nombres ni datos del enlace). `entryIds` = ids separados por coma (maximo 100). @implements REQ-FOT23-002 */
export class ListCareActionPhotosUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  execute(userId: string, petId: string, rawEntryIds: unknown): Promise<{ photos: CareActionPhotoListItem[] }> {
    if (!isCarePhotoEnabled(this.deps)) throw notFound();
    const entryIds = parseEntryIds(rawEntryIds);
    return this.deps.uow.runInTransaction(async (r) => {
      const now = this.deps.clock.nowIsoTimestamp();
      const ctx = await requireCareContext(r, userId, petId, now); // 404 uniforme si no es legible
      if (!ctx.titular) throw notFound(); // solo OWNER y CO_OWNER (0.2.0)
      const rows = await r.careActionPhotos.listByPet(petId, entryIds, CARE_PHOTO_LIST_MAX);
      return { photos: rows.map((p) => ({ actionId: p.careLogEntryId, uploadedBy: p.uploadedBy, createdAt: p.createdAt })) };
    });
  }
}

function parseEntryIds(raw: unknown): string[] | null {
  if (raw === undefined) return null;
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > CARE_PHOTO_LIST_MAX * 37) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', undefined, 'entryIds');
  const ids = raw.split(',');
  if (ids.length > CARE_PHOTO_LIST_MAX || ids.some((id) => !UUID.test(id))) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', undefined, 'entryIds');
  return ids;
}
