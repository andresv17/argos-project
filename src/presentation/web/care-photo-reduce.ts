/**
 * Preparacion de la foto del cuidador EN EL CLIENTE (023, Bloque I, T3696, [GH:#112]; B1 de Neo): el servidor NO recomprime ni usa libreria de imagenes, de modo que el cliente reduce por `canvas` a <= 2 MiB y lado
 * mayor <= 2048 px (la misma escalera de `exportFullImage` del avatar) y de paso elimina EXIF y GPS. Si nada cabe o la foto no se puede leer, se informa y NUNCA se sube el original. El servidor valida y sanea otra vez.
 *
 * @implements REQ-FOT23-002, NFR-023-003
 */
import { AvatarExportError, AvatarTooHeavyError, exportFullImage, isLargeEnough, type FullImageCanvasPort, type ImageSize } from './avatar-framing.ts';
import { CARE_PHOTO_TEXTS } from './care-photo-view.ts';

export type CarePhotoPrepareReason = 'DECODE' | 'TOO_SMALL' | 'TOO_HEAVY';
export class CarePhotoPrepareError extends Error {
  constructor(public readonly reason: CarePhotoPrepareReason) {
    super(reason === 'DECODE' ? CARE_PHOTO_TEXTS.unreadable : reason === 'TOO_SMALL' ? CARE_PHOTO_TEXTS.tooSmall : CARE_PHOTO_TEXTS.tooHeavy);
    this.name = 'CarePhotoPrepareError';
  }
}

export interface DecodedCarePhoto {
  readonly size: ImageSize;
  readonly canvas: FullImageCanvasPort;
}
/** Decodifica con la orientacion aplicada; `null` si el navegador no puede leerla. */
export type CarePhotoDecoder = (file: Blob) => Promise<DecodedCarePhoto | null>;

/** Decodificador real del navegador: `createImageBitmap` con orientacion EXIF y un `canvas` fuera de pantalla. */
export const browserCarePhotoDecoder: CarePhotoDecoder = async (file) => {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const canvas = document.createElement('canvas');
    const size = { width: bitmap.width, height: bitmap.height };
    return {
      size,
      canvas: {
        drawScaled(width, height) {
          canvas.width = width;
          canvas.height = height;
          canvas.getContext('2d')?.drawImage(bitmap, 0, 0, width, height);
        },
        toBlob: (type, quality) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality)),
      },
    };
  } catch {
    return null;
  }
};

/** Foto lista para subir: <= 2 MiB, sin EXIF/GPS. Lanza `CarePhotoPrepareError` (no se sube nada). */
export async function prepareCarePhoto(file: File, decode: CarePhotoDecoder = browserCarePhotoDecoder): Promise<Blob> {
  const decoded = await decode(file);
  if (decoded === null) throw new CarePhotoPrepareError('DECODE');
  if (!isLargeEnough(decoded.size)) throw new CarePhotoPrepareError('TOO_SMALL');
  try {
    return (await exportFullImage(decoded.canvas, decoded.size)).blob;
  } catch (error) {
    if (error instanceof AvatarTooHeavyError) throw new CarePhotoPrepareError('TOO_HEAVY');
    if (error instanceof AvatarExportError) throw new CarePhotoPrepareError('DECODE');
    throw error;
  }
}
