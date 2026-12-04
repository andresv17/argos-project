/** @implements EDGE-020-007, REQ-MED20-006 */
/**
 * 020 (T2778, REQ-MED20-006, EDGE-020-007, AD-20-11): plan de la tanda de subida del Álbum. Acepta como máximo `min(10, cupo)` fotos, donde el cupo sale de `getAlbumLimits`
 * (`maxPhotosPerPet - photoCount`; el tope no se cablea); lo sobrante se descarta con un aviso y no se encola. Sin límites cargados solo rige el tope de la tanda.
 */
import type { AlbumLimits } from './media-api.ts';

export const ALBUM_BATCH_MAX = 10;

export interface AlbumBatchPlan {
  readonly accept: number;
  readonly discarded: number;
  readonly notice: string | null;
}

export function planAlbumBatch(pickedCount: number, limits: Pick<AlbumLimits, 'photoCount' | 'maxPhotosPerPet'> | null): AlbumBatchPlan {
  const cupo = limits === null ? Number.POSITIVE_INFINITY : Math.max(0, limits.maxPhotosPerPet - limits.photoCount);
  const accept = Math.max(0, Math.min(pickedCount, ALBUM_BATCH_MAX, cupo));
  const discarded = Math.max(0, pickedCount - accept);
  if (discarded === 0) return { accept, discarded, notice: null };
  const reason = cupo < ALBUM_BATCH_MAX ? 'es lo que cabe en el álbum' : `el máximo por tanda es ${ALBUM_BATCH_MAX}`;
  const added = accept === 0 ? 'no se agregó ninguna' : accept === 1 ? 'se agregó la primera' : `se agregaron las primeras ${accept}`;
  const rest = discarded === 1 ? 'La otra no se subió.' : `Las otras ${discarded} no se subieron.`;
  return { accept, discarded, notice: `Elegiste ${pickedCount} fotos; ${added} (${reason}). ${rest}` };
}
