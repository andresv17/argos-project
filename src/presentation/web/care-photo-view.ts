/**
 * Textos y reglas puras de la foto opcional del cuidador como evidencia (023, Bloque I, T3696, [GH:#112]; contrato `care-action-photo` 0.2.0 APPROVED; prototipo `claude/prototipos-023-foto-evidencia/`; B4 de Neo).
 * Se llama «foto», nunca «evidencia». Sin foto el flujo de siempre no cambia (REQ-FOT23-005): nada de esto se pinta si la funcionalidad esta apagada.
 *
 * INTERRUPTOR: `CARE_PHOTO_UI_ENABLED` esta ACTIVADO (`true`, orden de Neo, Nivel 2, 2026-12-11): las pantallas crean el cliente de fotos y pintan los controles de foto. Un `carePhotoApi` inyectado (p. ej. en pruebas) sigue
 * mandando sobre el interruptor. Sin aviso de retencion (0.2.0: la foto no se purga). Queda pendiente la Politica de Privacidad (H-RAMA-FOT-03); el servidor la tiene habilitada por defecto y solo responde 404 si
 * `ARGOS_CARE_PHOTO_ENABLED=false` se fija de forma explicita (el despliegue la fija en `true`).
 *
 * @implements REQ-FOT23-001, REQ-FOT23-002, REQ-FOT23-003, REQ-FOT23-005, NFR-023-004
 */

/** Interruptor de la interfaz (activado por orden de Neo, 2026-12-11; el servidor sigue fail-closed por `ARGOS_CARE_PHOTO_ENABLED`). */
export const CARE_PHOTO_UI_ENABLED = true;

/** Tipos que el selector ofrece (el servidor decide por la firma de los bytes). */
export const CARE_PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';
export const CARE_PHOTO_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];

/** Quien ve la foto (0.2.0): solo los propietarios de la mascota (OWNER y CO_OWNER); coincide con la regla del servidor (`care-action-photo-use-cases.ts`). Texto propuesto, pendiente de confirmacion de Neo. */
export const CARE_PHOTO_VISIBILITY = 'La ven el titular y los co-propietarios de la mascota.';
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
  ownerNotice: 'Foto del cuidador.',
} as const;

/** Peso legible: «1,4 MB» / «320 KB». */
export function photoSizeText(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1).replace('.', ',')} MB`;
  return `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

/** Tipo ofrecido por el selector. */
export const isAcceptedPhotoType = (type: string): boolean => CARE_PHOTO_TYPES.includes(type);
