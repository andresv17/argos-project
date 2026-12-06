/**
 * Saneo de lo YA guardado (020, T2905; ENM-004-AVA-SANEO §3, NFR-020-003, INV-020-003): caso de uso INTERNO (sin ruta HTTP) que el script operativo `scripts/sanitize-stored-images.ts` invoca una vez por imagen.
 * Cubre cuatro alcances con `sanitizeKeepingOrientation`: foto de mascota (`pets.avatar_object_id`), foto de perfil (`users.avatar_object_id`), foto de hogar (`household_photos`) y foto de álbum (`pet_media` kind PHOTO;
 * PDF y archivos clínicos NO se tocan).
 *
 * - IDEMPOTENTE por punto fijo: si sanear los bytes guardados da los mismos bytes (`CLEAN`) no se escribe nada; una segunda pasada no cambia nada. Sin marca ni columna nueva (0 DDL).
 * - REANUDABLE: cada imagen es una unidad independiente (sin transacción larga); un corte a medias deja la fila INTENT que el mantenimiento resuelve (1 h) y la conciliación diaria.
 * - Fotos de mascota y de perfil: mismo flujo que `PutAvatar` (INTENT -> put de objeto NUEVO -> transacción con candado, `replaceAvatar` (versión +1, invalida cachés), cola DELETE de la clave vieja y purga inmediata).
 *   Foto de hogar y de álbum: se reescribe EN SU MISMA CLAVE (la etiqueta/el id no cambian, así que la escena no se marca desactualizada ni cambian los ids del álbum) y se actualiza el tamaño registrado; si la transacción falla tras el put se restaura el original (H-02) y el error es reintentable.
 * - Carrera con PUT/DELETE concurrentes: dentro de la transacción final se compara el estado con el leído; si cambió, se descarta lo subido (cola DELETE) y el resultado es `CHANGED`.
 * - No saneable (ilegible, animada, firma incoherente): resultado `UNREADABLE`; NUNCA se borra ni se sustituye (se lista para decisión de Neo). Objeto ausente: `MISSING`.
 * - `dryRun`: lee y calcula, no escribe (`WOULD_SANITIZE`).
 * - Privacidad: el resultado solo lleva un código y el tamaño en bytes; jamás valores EXIF, coordenadas, nombres de archivo ni bytes. Irreversible por diseño (sin copia previa).
 *
 * @implements NFR-020-003, INV-020-003, REQ-QRF20-002, INV-GCS-002
 */

import { sanitizeKeepingOrientation } from '../../domain/images/sanitize-keeping-orientation.ts';
import { avatarObjectKey, detectMediaType, householdPhotoObjectKey, mediaObjectKey, userAvatarObjectKey } from '../../domain/media/index.ts';
import { MediaStorageUnavailableError } from '../ports/media-storage.port.ts';
import { mapStorageError as mapStorageErrorBase, purgeObjects } from './media-use-cases.ts';
import { lockPet, type ApplicationDeps } from './use-case-support.ts';

/**
 * Igual que `mapStorageError`, pero el error de dominio conserva el motivo saneado (`FORBIDDEN` | `OTRO`) en una propiedad no enumerable `storageReason` para que el script lo clasifique (021, REQ-FOT21-002). Solo un valor
 * de dos opciones: nunca el mensaje, la ruta ni el nombre del objeto.
 */
function mapStorageError(error: unknown): unknown {
  const mapped = mapStorageErrorBase(error);
  if (error instanceof MediaStorageUnavailableError && typeof mapped === 'object' && mapped !== null) Object.defineProperty(mapped, 'storageReason', { value: error.reason, enumerable: false });
  return mapped;
}

export type StoredMediaScope = 'PET_AVATAR' | 'USER_AVATAR' | 'HOUSEHOLD_PHOTO' | 'ALBUM_PHOTO';

/** Una imagen a revisar: `ownerId` = id de mascota, usuario u hogar según el alcance; `mediaId` solo en el álbum. */
export interface StoredMediaTarget {
  readonly scope: StoredMediaScope;
  readonly ownerId: string;
  readonly mediaId?: string;
}

export type SanitizeOutcome = 'CLEAN' | 'SANITIZED' | 'WOULD_SANITIZE' | 'UNREADABLE' | 'MISSING' | 'CHANGED';
export interface SanitizeStoredResult {
  readonly outcome: SanitizeOutcome;
  /** Bytes que se ahorran (solo informativo; nunca contenido). */
  readonly savedBytes: number;
}

/** Dependencias mínimas: el script no necesita el resto de la aplicación. */
export type SanitizeStoredMediaDeps = Pick<ApplicationDeps, 'uow' | 'clock' | 'ids' | 'media'>;

interface Current {
  /** Clave del objeto guardado, o `null` si no hay imagen (o ya no existe la fila). */
  readonly key: string | null;
  /** Identidad del estado leído (para detectar la carrera): objectId del avatar/hogar, o el id del álbum. */
  readonly stamp: string | null;
}

export class SanitizeStoredMediaUseCase {
  constructor(private readonly deps: SanitizeStoredMediaDeps) {}

  async execute(target: StoredMediaTarget, options: { readonly dryRun: boolean }): Promise<SanitizeStoredResult> {
    const storage = this.deps.media?.storage;
    if (storage === undefined) throw new Error('El almacenamiento de medios no está configurado.');
    const before = await this.read(target);
    if (before.key === null) return { outcome: 'MISSING', savedBytes: 0 };
    let object;
    try {
      object = await storage.get(before.key);
    } catch (error) {
      throw mapStorageError(error);
    }
    if (object === null) return { outcome: 'MISSING', savedBytes: 0 };
    const detected = detectMediaType(object.bytes);
    if (!detected.ok || detected.mime === 'application/pdf') return { outcome: 'UNREADABLE', savedBytes: 0 };
    const sanitized = sanitizeKeepingOrientation(detected.mime, object.bytes);
    if (!sanitized.ok) return { outcome: 'UNREADABLE', savedBytes: 0 };
    if (sanitized.bytes.length === object.bytes.length && sanitized.bytes.every((x, i) => x === object.bytes[i])) return { outcome: 'CLEAN', savedBytes: 0 };
    const savedBytes = object.bytes.length - sanitized.bytes.length;
    if (options.dryRun) return { outcome: 'WOULD_SANITIZE', savedBytes };
    const applied = target.scope === 'PET_AVATAR' || target.scope === 'USER_AVATAR' ? await this.replaceObject(target, before, sanitized.bytes, detected.mime) : await this.rewriteInPlace(target, before, sanitized.bytes, detected.mime, object.bytes);
    return { outcome: applied ? 'SANITIZED' : 'CHANGED', savedBytes: applied ? savedBytes : 0 };
  }

  private async read(target: StoredMediaTarget): Promise<Current> {
    return this.deps.uow.runInTransaction(async (r): Promise<Current> => {
      if (target.scope === 'PET_AVATAR') {
        const state = await r.pets.findAvatar(target.ownerId);
        return state?.objectId == null ? { key: null, stamp: null } : { key: avatarObjectKey(target.ownerId, state.objectId), stamp: state.objectId };
      }
      if (target.scope === 'USER_AVATAR') {
        const state = await r.users.findAvatar(target.ownerId);
        return state?.objectId == null ? { key: null, stamp: null } : { key: userAvatarObjectKey(target.ownerId, state.objectId), stamp: state.objectId };
      }
      if (target.scope === 'HOUSEHOLD_PHOTO') {
        const photo = await r.scenes.findHouseholdPhoto(target.ownerId);
        return photo === null ? { key: null, stamp: null } : { key: householdPhotoObjectKey(target.ownerId, photo.objectId), stamp: photo.objectId };
      }
      const row = target.mediaId === undefined ? null : await r.media.findById(target.ownerId, target.mediaId);
      return row === null || row.kind !== 'PHOTO' ? { key: null, stamp: null } : { key: mediaObjectKey(target.ownerId, 'PHOTO', row.id), stamp: row.id };
    });
  }

  /** Fotos de mascota y de perfil: objeto NUEVO + `replaceAvatar` (misma secuencia que `PutAvatar`). Devuelve `false` si el estado cambió mientras tanto. */
  private async replaceObject(target: StoredMediaTarget, before: Current, bytes: Uint8Array, mime: string): Promise<boolean> {
    const { deps } = this;
    const storage = deps.media!.storage;
    const objectId = deps.ids.nextId();
    const key = target.scope === 'PET_AVATAR' ? avatarObjectKey(target.ownerId, objectId) : userAvatarObjectKey(target.ownerId, objectId);
    await deps.uow.runInTransaction((r) => r.mediaQueue.enqueue(key, 'INTENT', deps.clock.nowIsoTimestamp()));
    try {
      await storage.put(key, bytes, mime);
    } catch (error) {
      throw mapStorageError(error);
    }
    let oldKey: string | null = null;
    try {
      const swapped = await deps.uow.runInTransaction(async (r) => {
        if (target.scope === 'PET_AVATAR') await lockPet(r, target.ownerId);
        else if ((await r.users.findByIdForUpdate(target.ownerId)) === null) return false;
        const current = target.scope === 'PET_AVATAR' ? await r.pets.findAvatar(target.ownerId) : await r.users.findAvatar(target.ownerId);
        if (current?.objectId == null || current.objectId !== before.stamp) return false; // PUT o DELETE concurrente: gana el usuario
        if (target.scope === 'PET_AVATAR') await r.pets.replaceAvatar(target.ownerId, objectId, current.focus); // el reencuadre del usuario se conserva
        else await r.users.replaceAvatar(target.ownerId, objectId, current.focus);
        oldKey = before.key;
        await r.mediaQueue.enqueue(before.key!, 'DELETE', deps.clock.nowIsoTimestamp());
        await r.mediaQueue.remove(key);
        return true;
      });
      if (!swapped) {
        await this.discard(key);
        return false;
      }
      if (oldKey !== null) await purgeObjects(deps as ApplicationDeps, [oldKey]);
      return true;
    } catch (error) {
      await this.discard(key);
      throw error;
    }
  }

  /** Foto de hogar y de álbum: misma clave (el id/etiqueta no cambia) y tamaño registrado actualizado. Devuelve `false` si la fila cambió o desapareció. */
  private async rewriteInPlace(target: StoredMediaTarget, before: Current, bytes: Uint8Array, mime: string, originalBytes: Uint8Array): Promise<boolean> {
    const { deps } = this;
    const storage = deps.media!.storage;
    try {
      await storage.put(before.key!, bytes, mime);
    } catch (error) {
      throw mapStorageError(error);
    }
    let updated: boolean;
    try {
      updated = await deps.uow.runInTransaction(async (r) => {
      if (target.scope === 'HOUSEHOLD_PHOTO') {
        const photo = await r.scenes.findHouseholdPhoto(target.ownerId);
        if (photo === null || photo.objectId !== before.stamp) return false;
        await r.scenes.putHouseholdPhoto({ ...photo, sizeBytes: bytes.length });
        return true;
      }
      const row = await r.media.findById(target.ownerId, target.mediaId!);
      if (row === null || row.id !== before.stamp) return false;
      await r.media.remove(target.ownerId, row.id);
      await r.media.insert({ ...row, sizeBytes: bytes.length });
      return true;
      });
    } catch (error) {
      // H-02: la transaccion fallo con el objeto ya reescrito; se restaura el original para que size_bytes (cuota) y objeto coincidan y el reintento (idempotente) vuelva a sanear.
      try {
        await storage.put(before.key!, originalBytes, mime);
      } catch {
        // si tampoco se puede restaurar, la excepcion original sigue siendo reintentable: el script la cuenta como fallo y se reconcilia en la siguiente pasada
      }
      throw error;
    }
    // La fila desapareció mientras tanto (borrado concurrente): el objeto reescrito no debe sobrevivir sin fila.
    if (!updated) await this.discard(before.key!);
    return updated;
  }

  private async discard(key: string): Promise<void> {
    try {
      await this.deps.uow.runInTransaction((r) => r.mediaQueue.enqueue(key, 'DELETE', this.deps.clock.nowIsoTimestamp()));
      await purgeObjects(this.deps as ApplicationDeps, [key]);
    } catch {
      // la fila INTENT/DELETE sigue; el mantenimiento la resuelve
    }
  }
}
