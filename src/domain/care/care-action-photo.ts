/**
 * Dominio puro de la foto opcional del cuidador como evidencia de una accion de cuidado (023, Bloque I, T3693, [GH:#112]; contrato `care-action-photo` 0.2.0 APPROVED; REQ-FOT23-001..005, D23-12, B1..B4 de Neo).
 * - Validacion y saneo (B1): SIN recomprimir ni libreria de imagenes; peso 2 MiB y resolucion 64..4096 px / 8 MP sobre la entrada Y sobre la SALIDA saneada (EXIF/GPS fuera por lista blanca). `TOO_LARGE` = 413, el resto = 415.
 * - Sin purga (0.2.0, D23-12 simplificada por Neo): la foto se conserva asociada a la accion; solo el borrado de la mascota la elimina.
 * - Ventana de adjuntar (B4): la misma de reversion del registro (`canRevertUntil`, `CARE_LOG_UNDO_MINUTES`).
 *
 * @implements REQ-FOT23-002, REQ-FOT23-003, REQ-FOT23-005, INV-023-006, EDGE-023-011, INV-ARC-001
 */
import { sanitizeAvatarImage } from '../images/avatar-image.ts';
import type { StrippableMime } from '../images/image-metadata-stripper.ts';
import { CARE_LOG_UNDO_MINUTES } from '../platform/feature-012-limits.ts';
import { MINUTE_MS } from './care-time.ts';

export type CarePhotoVerdict =
  | { readonly ok: true; readonly mime: StrippableMime; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly reason: 'TOO_LARGE' | 'UNSUPPORTED' };

/** Valida y sanea la foto; devuelve SOLO la version saneada. `TOO_LARGE` (413) por peso; firma desconocida, animada, ilegible o fuera de 64..4096 px / 8 MP, `UNSUPPORTED` (415). Nunca lanza. */
export function sanitizeCareActionPhoto(bytes: Uint8Array): CarePhotoVerdict {
  const verdict = sanitizeAvatarImage(bytes);
  if (verdict.ok) return { ok: true, mime: verdict.mime, bytes: verdict.bytes };
  return { ok: false, reason: verdict.reason === 'TOO_LARGE' ? 'TOO_LARGE' : 'UNSUPPORTED' };
}

/** Ventana de adjuntar: solo mientras el registro pueda revertirse (`performedAt` + `CARE_LOG_UNDO_MINUTES`, inclusivo). */
export function isWithinAttachWindow(performedAt: string, now: string): boolean {
  return Date.parse(now) - Date.parse(performedAt) <= CARE_LOG_UNDO_MINUTES * MINUTE_MS;
}

/** Ambito del contador diario: `user:<id>` o `link:<id>` (sin PII adicional). */
export const carePhotoScope = (kind: 'ACCOUNT' | 'LINK', id: string): string => `${kind === 'ACCOUNT' ? 'user' : 'link'}:${id}`;
