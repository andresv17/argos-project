/**
 * Foto opcional al crear una mascota (022, T3223/T3224, [GH:#154]; REQ-FOT22-001..004, EDGE-022-001, AD-22-02): validacion de archivo compartida con el recortador y orquestacion
 * «crear (POST /pets) y luego subir el avatar (PUT /pets/{id}/avatar)». Sin foto es identico a crear sin selector; si la subida falla la mascota permanece y no se relanza el error.
 *
 * @implements REQ-FOT22-002, REQ-FOT22-003, REQ-FOT22-004, SC-022-003
 */
import { AVATAR_MAX_UPLOAD_BYTES, isLargeEnough, type ImageSize } from './avatar-framing.ts';
import { PHOTO_ACCEPT } from './media-view.ts';

export const PHOTO_FORMAT_MESSAGE = 'Ese formato no se admite. Usa JPEG, PNG o WebP.';
export const PHOTO_TOO_LARGE_MESSAGE = 'La foto supera el máximo de 2 MB. Prueba con otra más ligera.';
export const PHOTO_TOO_SMALL_MESSAGE = 'La foto es demasiado pequeña: usa una de al menos 64 × 64 px.';
export const PHOTO_LIMITS_HELP = 'JPEG, PNG o WebP, hasta 2 MB y de al menos 64 × 64 px.';

const ACCEPTED: ReadonlySet<string> = new Set(PHOTO_ACCEPT.split(','));

/** Tipo y peso del archivo elegido, antes de decodificarlo (mismos limites que el `PUT` de avatar). */
export function validatePhotoFile(file: { readonly type: string; readonly size: number }): string | null {
  if (!ACCEPTED.has(file.type)) return PHOTO_FORMAT_MESSAGE;
  return file.size > AVATAR_MAX_UPLOAD_BYTES ? PHOTO_TOO_LARGE_MESSAGE : null;
}

/** Lado minimo de 64 px, ya decodificada la imagen. */
export const validatePhotoDimensions = (size: ImageSize): string | null => (isLargeEnough(size) ? null : PHOTO_TOO_SMALL_MESSAGE);

/** Aviso (Advertencia) de EDGE-022-001: la mascota existe pero la foto no se guardo. */
export const photoUploadFailedNotice = (name: string): string => `${name} se creó, pero no pudimos guardar su foto. Puedes añadirla de nuevo desde su ficha.`;

export interface CreateWithPhotoArgs<P extends { readonly id: string; readonly name: string }> {
  /** `POST /pets`; `null` cuando el alta se resuelve en otro dialogo (409 de microchip). */
  readonly create: () => Promise<P | null>;
  readonly putAvatar: (petId: string, blob: Blob) => Promise<unknown>;
  readonly photo: Blob | null | undefined;
}

/** Crea y despues sube la foto; el fallo de la subida no pierde la mascota (`photoFailed`). El fallo de la creacion se propaga y no sube nada. */
export async function createPetWithPhoto<P extends { readonly id: string; readonly name: string }>({ create, putAvatar, photo }: CreateWithPhotoArgs<P>): Promise<{ readonly pet: P; readonly photoFailed: boolean } | null> {
  const pet = await create();
  if (pet === null) return null;
  if (photo === null || photo === undefined) return { pet, photoFailed: false };
  try {
    await putAvatar(pet.id, photo);
    return { pet, photoFailed: false };
  } catch {
    return { pet, photoFailed: true };
  }
}
