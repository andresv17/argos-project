/**
 * Textos y reglas puras de la foto opcional del cuidador como evidencia (023, Bloque I, T3696, [GH:#112]; contrato `care-action-photo` 0.1.0 APPROVED; prototipo `claude/prototipos-023-foto-evidencia/`; B4 de Neo).
 * Se llama «foto», nunca «evidencia». Sin foto el flujo de siempre no cambia (REQ-FOT23-005): nada de esto se pinta si la funcionalidad esta apagada.
 *
 * INTERRUPTOR: `CARE_PHOTO_UI_ENABLED` esta APAGADO por defecto. Mientras este en `false`, ninguna pantalla crea el cliente de fotos ni pinta controles de foto (solo un `carePhotoApi` inyectado, p. ej. en pruebas, las
 * activa). Encenderlo en produccion es decision de Neo (Nivel 2) y exige antes resolver la Politica de Privacidad (H-RAMA-FOT-03) y aprobar los textos de retencion marcados PENDIENTE; ademas el servidor
 * responde 404 mientras `ARGOS_CARE_PHOTO_ENABLED` no sea `true`.
 *
 * @implements REQ-FOT23-001, REQ-FOT23-002, REQ-FOT23-003, REQ-FOT23-005, NFR-023-004
 */

/** Interruptor de la interfaz (apagado por defecto; fail-closed). */
export const CARE_PHOTO_UI_ENABLED = false;

/** Tipos que el selector ofrece (el servidor decide por la firma de los bytes). */
export const CARE_PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';
export const CARE_PHOTO_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * PENDIENTE DE APROBACION DE NEO (Nivel 2; propuesta de /rama en `claude/texto-retencion-foto-cuidador-cuenta-2026-12-11.md`, seccion 3): aviso de retencion para el cuidador CON CUENTA (sin enlace). No es texto
 * legal definitivo: no se activa en produccion hasta que Neo lo apruebe y se resuelva la Politica de Privacidad (H-RAMA-FOT-03).
 */
export const CARE_PHOTO_RETENTION_ACCOUNT_PENDING = 'Se borra sola cuando termine tu acceso de cuidador a esta mascota o en 90 días, lo que pase primero.';
/** PENDIENTE DE APROBACION DE NEO: aviso para un TITULAR (principal o co-propietario) que adjunta una foto: sin fin de acceso, rige solo el plazo de 90 dias. */
export const CARE_PHOTO_RETENTION_OWNER_PENDING = 'Se borra sola en 90 días.';
/** Aviso de retencion para el cuidador con ENLACE: texto del contrato (h) (APPROVED). La variante con «lo que pase primero» de /rama sigue pendiente de Neo. */
export const CARE_PHOTO_RETENTION_LINK = 'Se borra sola cuando termine tu enlace o en 90 días.';
/** PENDIENTE DE APROBACION DE NEO (sugerencia de /rama, seccion 3): aviso junto a la foto en la vista del dueno; `{fecha}` = `purgeAfter` en dia civil. */
export const CARE_PHOTO_OWNER_NOTICE_PENDING = (date: string): string => `Foto del cuidador. Se borra sola el ${date} o antes, si se revoca su acceso.`;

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
