/**
 * Dominio puro de la foto opcional del cuidador como evidencia de una accion de cuidado (023, Bloque I, T3693, [GH:#112]; contrato `care-action-photo` 0.1.0 APPROVED; REQ-FOT23-001..005, D23-12, B1..B4 de Neo).
 * - Validacion y saneo (B1): SIN recomprimir ni libreria de imagenes; peso 2 MiB y resolucion 64..4096 px / 8 MP sobre la entrada Y sobre la SALIDA saneada (EXIF/GPS fuera por lista blanca). `TOO_LARGE` = 413, el resto = 415.
 * - Fin de la retencion (B2): `purgeAfter` = lo menor entre creacion + 90 dias y los fines de acceso que apliquen (enlace: vencimiento y revocacion; cuenta: `care_until` o revocacion del acceso).
 * - Ventana de adjuntar (B4): la misma de reversion del registro (`canRevertUntil`, `CARE_LOG_UNDO_MINUTES`).
 *
 * @implements REQ-FOT23-002, REQ-FOT23-003, REQ-FOT23-005, INV-023-006, EDGE-023-011, INV-ARC-001
 */
import { sanitizeAvatarImage } from '../images/avatar-image.ts';
import type { StrippableMime } from '../images/image-metadata-stripper.ts';
import { CARE_PHOTO_RETENTION_DAYS } from '../platform/feature-023-limits.ts';
import { CARE_LOG_UNDO_MINUTES } from '../platform/feature-012-limits.ts';
import { bogotaInstantMs, isoFromEpochMs, MINUTE_MS } from './care-time.ts';

const DAY_MS = 86_400_000;

export type CarePhotoVerdict =
  | { readonly ok: true; readonly mime: StrippableMime; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly reason: 'TOO_LARGE' | 'UNSUPPORTED' };

/** Valida y sanea la foto; devuelve SOLO la version saneada. `TOO_LARGE` (413) por peso; firma desconocida, animada, ilegible o fuera de 64..4096 px / 8 MP, `UNSUPPORTED` (415). Nunca lanza. */
export function sanitizeCareActionPhoto(bytes: Uint8Array): CarePhotoVerdict {
  const verdict = sanitizeAvatarImage(bytes);
  if (verdict.ok) return { ok: true, mime: verdict.mime, bytes: verdict.bytes };
  return { ok: false, reason: verdict.reason === 'TOO_LARGE' ? 'TOO_LARGE' : 'UNSUPPORTED' };
}

/** Instante (ISO UTC) en que deja de aplicar un `care_until` inclusivo `YYYY-MM-DD`: las 00:00 de Bogota del dia siguiente. */
export function careUntilEndsAt(careUntil: string): string {
  return isoFromEpochMs(bogotaInstantMs(careUntil, '00:00') + DAY_MS);
}

/** `purgeAfter` = lo menor entre `createdAt` + 90 dias y los fines de acceso presentes (los `null` no limitan). */
export function carePhotoPurgeAfter(createdAt: string, accessEnds: ReadonlyArray<string | null>): string {
  let min = Date.parse(createdAt) + CARE_PHOTO_RETENTION_DAYS * DAY_MS;
  for (const end of accessEnds) if (end !== null && Date.parse(end) < min) min = Date.parse(end);
  return isoFromEpochMs(min);
}

/** Ventana de adjuntar: solo mientras el registro pueda revertirse (`performedAt` + `CARE_LOG_UNDO_MINUTES`, inclusivo). */
export function isWithinAttachWindow(performedAt: string, now: string): boolean {
  return Date.parse(now) - Date.parse(performedAt) <= CARE_LOG_UNDO_MINUTES * MINUTE_MS;
}

/** Ambito del contador diario: `user:<id>` o `link:<id>` (sin PII adicional). */
export const carePhotoScope = (kind: 'ACCOUNT' | 'LINK', id: string): string => `${kind === 'ACCOUNT' ? 'user' : 'link'}:${id}`;
