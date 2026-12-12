/**
 * Textos y reglas puras de la foto opcional del cuidador como evidencia (023, Bloque I, T3696, [GH:#112]; contrato `care-action-photo` 0.1.0 APPROVED; prototipo `claude/prototipos-023-foto-evidencia/`; B4 de Neo).
 * Se llama «foto», nunca «evidencia». Sin foto el flujo de siempre no cambia (REQ-FOT23-005): nada de esto se pinta si la funcionalidad esta apagada.
 *
 * INTERRUPTOR: `CARE_PHOTO_UI_ENABLED` esta ACTIVADO (`true`, orden de Neo, Nivel 2, 2026-12-11): las pantallas crean el cliente de fotos y pintan los controles de foto. Un `carePhotoApi` inyectado (p. ej. en pruebas) sigue
 * mandando sobre el interruptor. Queda pendiente la Politica de Privacidad (H-RAMA-FOT-03) (los textos de retencion ya estan aprobados por Neo); el servidor la tiene habilitada por defecto y solo responde 404 si
 * `ARGOS_CARE_PHOTO_ENABLED=false` se fija de forma explicita (el despliegue la fija en `true`).
 *
 * @implements REQ-FOT23-001, REQ-FOT23-002, REQ-FOT23-003, REQ-FOT23-005, NFR-023-004
 */

/** Interruptor de la interfaz (activado por orden de Neo, 2026-12-11; el servidor sigue fail-closed por `ARGOS_CARE_PHOTO_ENABLED`). */
export const CARE_PHOTO_UI_ENABLED = true;

/** Tipos que el selector ofrece (el servidor decide por la firma de los bytes). */
export const CARE_PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';
export const CARE_PHOTO_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];

/** Aviso de retencion para el cuidador CON CUENTA (sin enlace). Texto APROBADO por Neo (`claude/texto-retencion-foto-cuidador-cuenta-2026-12-11.md`, seccion 3). */
export const CARE_PHOTO_RETENTION_ACCOUNT = 'Se borra sola cuando termine tu acceso de cuidador a esta mascota o en 90 días, lo que pase primero.';
/** Aviso para un TITULAR (principal o co-propietario) que adjunta una foto: sin fin de acceso, rige solo el plazo de 90 dias. Aprobado por Neo. */
export const CARE_PHOTO_RETENTION_OWNER = 'Se borra sola en 90 días.';
/** Aviso de retencion para el cuidador con ENLACE: texto del contrato (h) (APPROVED). La variante con «lo que pase primero» de /rama no entra en esta orden de Neo. */
export const CARE_PHOTO_RETENTION_LINK = 'Se borra sola cuando termine tu enlace o en 90 días.';
/** Quien ve la foto (orden de Neo, H-CONS-01): coincide con la regla del servidor (`care-action-photo-use-cases.ts`: titular o co-propietario, y quien la subio). Texto EXACTO, no se parafrasea. */
export const CARE_PHOTO_VISIBILITY = 'La ven el titular o co-propietario de la mascota y quien la subió.';
/** Aviso APROBADO por Neo junto a la foto en la vista del dueno; `{fecha}` = `purgeAfter` en dia civil. */
export const CARE_PHOTO_OWNER_NOTICE = (date: string): string => `Foto del cuidador. Se borra sola el ${date} o antes, si se revoca su acceso.`;

export const CARE_PHOTO_TEXTS = {
  legend: 'Foto',
  optional: '(opcional)',
  help: 'Una foto como prueba de que lo hiciste. Puede ser JPEG, PNG o WebP. La preparamos para que pese menos de 2 MB. Sin foto también puedes marcar la tarea como hecha.',
  camera: 'Tomar foto',
  gallery: 'Elegir de la galería',
  remove: 'Quitar foto',
  previewAlt: 'Foto del cuidador elegida',
  markWithPhoto: 'Marcar como hecho con foto',
  markWithPhotoFem: 'Marcar como hecha con foto',
  preparing: 'Preparando la foto…',
  uploading: 'Subiendo la foto…',
  retry: 'Reintentar',
  markWithoutPhoto: 'Marcar sin foto',
  cancelAction: 'Cancelar',
  failedTitle: 'La tarea quedó registrada, pero la foto no se guardó.',
  unsupported: 'Ese archivo no es una foto JPEG, PNG o WebP. Elige otra o marca la tarea sin foto.',
  tooSmall: 'La foto es demasiado pequeña (mínimo 64 px por lado). Elige otra o marca la tarea sin foto.',
  tooHeavy: 'La foto sigue pesando más de 2 MB aun reducida. Elige otra o marca la tarea sin foto.',
  unreadable: 'No pudimos leer esa foto. Elige otra o marca la tarea sin foto.',
  doneWithPhoto: 'Registrado como hecho con foto.',
  doneWithoutPhoto: 'Registrado como hecho, sin foto.',
  doneAwaitingPhoto: 'Registrado como hecho.',
  cancelled: 'Registro cancelado: la tarea quedó pendiente.',
  cancelFailed: 'No pudimos cancelar el registro. Puedes usar «Deshacer el registro» mientras esté disponible.',
  ownerOpen: 'Ver foto del cuidador',
  ownerAlt: 'Foto del cuidador',
  ownerLightboxTitle: 'Foto del cuidador',
} as const;

/** Peso legible: «1,4 MB» / «320 KB». */
export function photoSizeText(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1).replace('.', ',')} MB`;
  return `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

/** Tipo ofrecido por el selector. */
export const isAcceptedPhotoType = (type: string): boolean => CARE_PHOTO_TYPES.includes(type);

/** Fecha civil legible de `purgeAfter` (zona America/Bogota): «10 de marzo de 2027». */
export function purgeDateText(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  return new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(ms));
}
