/**
 * Textos y reglas puras del panel «Sugerencias» de /admin (022, T3313): etiquetas en espanol de los estados cerrados, resumen de cada grupo y validacion previa del titulo publico. Sin autor
 * ni correo: la bandeja solo conoce texto, demanda y fecha. Todo texto del usuario se pinta como TEXTO (React lo escapa; nunca `dangerouslySetInnerHTML`).
 *
 * @implements REQ-SUG22-006, REQ-SUG22-012, REQ-SUG22-013
 */
import type { ClassificationStatus, GroupSummary, SuggestionCategory, SuggestionPriority, SuggestionStatus } from './suggestions-api.ts';

export const SUGGESTIONS_HEADING = 'Sugerencias';
export const SUGGESTIONS_PURPOSE = 'Revisa lo que envían las personas usuarias, agrupado por tema y sin datos de quién lo escribió. Aquí clasificas a mano, fusionas duplicados y decides qué se muestra en la zona pública.';
export const LOADING = 'Cargando sugerencias…';
export const LOAD_FAILED = 'No se pudieron cargar las sugerencias.';
export const EMPTY = 'No hay sugerencias con estos filtros.';
export const NO_TITLE = 'Sin título';
export const SAVE_FAILED = 'No se pudo guardar el cambio. Inténtalo de nuevo.';
export const SAVE_INVALID = 'El servidor no aceptó ese valor. Revisa el título público y vuelve a intentarlo.';
export const NOT_FOUND = 'Ese grupo ya no existe. Se recargó la lista.';
export const FORBIDDEN = 'Tu rol no puede gestionar sugerencias.';
export const PUBLIC_DESCRIPTION_HELP = 'Una frase corta bajo el título en «En esto estamos trabajando». Hasta 300 caracteres, en una sola línea y solo texto; vacío la retira. No pegues texto de usuarios, nombres ni datos personales.';
export const PUBLIC_DESCRIPTION_MAX = 300;
export type PublicDescriptionCheck = { readonly ok: true; readonly value: string | null } | { readonly ok: false; readonly message: string };
// eslint-disable-next-line no-control-regex
const ANY_CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
/** Espejo del servidor: vacio = retirar (`null`); si no, 1..300 en UNA linea y sin control. */
export function validatePublicDescriptionDraft(raw: string): PublicDescriptionCheck {
  const text = raw.trim();
  if (text === '') return { ok: true, value: null };
  return text.length <= PUBLIC_DESCRIPTION_MAX && !ANY_CONTROL.test(text) ? { ok: true, value: text } : { ok: false, message: 'Escribe una descripción de hasta 300 caracteres, en una sola línea.' };
}
export const PUBLIC_TITLE_HELP = 'Es lo único que ve el público en «En esto estamos trabajando» y solo con el estado Planeada o En curso. Hasta 120 caracteres, solo texto; vacío lo retira de la zona pública.';
export const MERGE_HELP = 'Fusiona este grupo en otro: queda como duplicado y su demanda se suma al destino.';
export const MOVE_HELP = 'Mueve este texto a otro grupo; si el grupo de origen se queda sin textos se borra.';

export const STATUS_LABEL: Readonly<Record<SuggestionStatus, string>> = {
  'Pending Review': 'Pendiente de revisión',
  'Duplicate / Grouped': 'Duplicada (fusionada)',
  Planned: 'Planeada',
  'In Progress': 'En curso',
  Done: 'Hecha',
  Declined: 'Descartada',
};
export const PRIORITY_LABEL: Readonly<Record<SuggestionPriority, string>> = { P0: 'P0 · crítica', P1: 'P1 · alta', P2: 'P2 · media', P3: 'P3 · baja' };
export const CLASSIFICATION_LABEL: Readonly<Record<ClassificationStatus, string>> = { DONE: 'Clasificada', UNCLASSIFIED: 'Sin clasificar' };
export const CATEGORY_LABEL: Readonly<Record<SuggestionCategory, string>> = {
  'Nueva funcionalidad': 'Nueva funcionalidad',
  'Mejora UX/UI': 'Mejora de uso y diseño',
  'Error / Falla': 'Error o falla',
  'Seguridad / Privacidad': 'Seguridad y privacidad',
  Otro: 'Otro',
};
/** Estados que el administrador puede ELEGIR a mano: «Duplicada» solo se obtiene fusionando con un destino. */
export const EDITABLE_STATUSES: readonly SuggestionStatus[] = ['Pending Review', 'Planned', 'In Progress', 'Done', 'Declined'];

export const AGE_OPTIONS = [
  { id: 'all', label: 'Cualquier antigüedad' },
  { id: 'new7', label: 'Últimos 7 días' },
  { id: 'old30', label: 'Más de 30 días' },
  { id: 'old90', label: 'Más de 90 días' },
] as const;
export type AgeId = (typeof AGE_OPTIONS)[number]['id'];
export function ageFilter(id: AgeId): { readonly olderThanDays?: number; readonly newerThanDays?: number } {
  return id === 'new7' ? { newerThanDays: 7 } : id === 'old30' ? { olderThanDays: 30 } : id === 'old90' ? { olderThanDays: 90 } : {};
}

/** Titulo para mostrar: el publico curado, si no el generado, si no «Sin título». */
export const displayTitle = (g: Pick<GroupSummary, 'publicTitle' | 'title'>): string => g.publicTitle ?? g.title ?? NO_TITLE;
/** Rotulo legible de un grupo para los desplegables «Mover este texto a» y «Grupo destino» (sin identificadores): titulo (acotado), categoria, estado y cuantos textos reune. */
export const groupOptionLabel = (g: Pick<GroupSummary, 'publicTitle' | 'title' | 'category' | 'status' | 'suggestionCount'>): string => {
  const raw = displayTitle(g).replace(/\s+/g, ' ').trim();
  const title = raw.length > 70 ? `${raw.slice(0, 69)}…` : raw;
  const named = g.publicTitle !== null || g.title !== null;
  return `${named ? title : 'Grupo sin título'} · ${CATEGORY_LABEL[g.category]} · ${STATUS_LABEL[g.status]} · ${g.suggestionCount} ${g.suggestionCount === 1 ? 'texto' : 'textos'}`;
};
export const demandText = (g: Pick<GroupSummary, 'demand' | 'suggestionCount'>): string => `${g.demand} ${g.demand === 1 ? 'persona' : 'personas'} · ${g.suggestionCount} ${g.suggestionCount === 1 ? 'texto' : 'textos'}`;

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/;
export type PublicTitleCheck = { readonly ok: true; readonly value: string | null } | { readonly ok: false; readonly message: string };
/** Espejo del servidor: vacio = retirar (`null`); si no, 1..120 caracteres sin control. */
export function validatePublicTitleDraft(raw: string): PublicTitleCheck {
  const text = raw.trim();
  if (text === '') return { ok: true, value: null };
  return text.length <= 120 && !CONTROL.test(text) ? { ok: true, value: text } : { ok: false, message: 'Escribe un título de hasta 120 caracteres, sin caracteres de control.' };
}

/* ---------- Personajes de presentacion y cabecera (022, T3314) ---------- */

export const TEAM_HEADING = 'Cabecera y operadores'; // 023 (T3618, prototipo T3614): una sola zona con la cabecera (texto y foto) y los operadores (agregar y eliminar)
export const TEAM_PURPOSE = 'Quiénes responden al enviar una sugerencia y la foto de la cabecera. Son personajes de presentación (texto y foto): no representan a nadie real ni se guarda cuál vio cada persona. Debe quedar al menos uno activo.';
export const TEAM_LOADING = 'Cargando personajes…';
export const TEAM_LOAD_FAILED = 'No se pudieron cargar los personajes.';
export const TEAM_SAVE_FAILED = 'No se pudo guardar el cambio. Inténtalo de nuevo.';
export const TEAM_INVALID = 'El servidor no aceptó ese valor. Revisa los datos (debe quedar al menos un personaje activo) e inténtalo de nuevo.';
export const TEAM_NOT_FOUND = 'Ese personaje ya no existe. Se recargó la lista.';
export const TEAM_PHOTO_TOO_BIG = 'La foto pesa más de 512 KiB. Elige una más ligera.';
export const TEAM_PHOTO_TYPE = 'La foto debe ser JPEG, PNG o WebP.';
export const TEAM_PHOTO_SAVED = 'Foto guardada.';
export const TEAM_SAVED = 'Cambios guardados.';
export const TEAM_DELETED = 'Personaje eliminado.';
export const TEAM_CREATED = 'Personaje creado.';
export const TEAM_DELETE_QUESTION = (name: string): string => `¿Eliminar a «${name}»? También se borra su foto. Esta acción no se puede deshacer.`;
export const HEADER_HEADING = 'Cabecera';
export const HEADER_TEXT_HELP = 'Foto y texto de la cabecera del portal de sugerencias. El texto se guarda como parámetro; el cambio se aplica de inmediato.';
export const OPERATOR_NAME_LABEL = 'Nombre de presentación (hasta 80 caracteres)';
export const OPERATOR_MESSAGE_LABEL = 'Mensaje que verá la persona (hasta 600 caracteres)';
export const OPERATOR_POSITION_LABEL = 'Orden (0 a 1000)';
export const OPERATOR_ACTIVE_LABEL = 'Activo (puede salir al enviar una sugerencia)';

export type OperatorFormCheck = { readonly ok: true } | { readonly ok: false; readonly message: string };
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/;
/** Espejo de las reglas del servidor: nombre 1..80, mensaje 1..600, orden entero 0..1000, sin caracteres de control. */
export function checkOperatorDraft(d: { readonly name: string; readonly message: string; readonly position: string }): OperatorFormCheck {
  const name = d.name.trim();
  const message = d.message.trim();
  if (name.length < 1 || name.length > 80 || CONTROL_CHARS.test(name)) return { ok: false, message: 'El nombre debe tener entre 1 y 80 caracteres, sin caracteres de control.' };
  if (message.length < 1 || message.length > 600 || CONTROL_CHARS.test(message)) return { ok: false, message: 'El mensaje debe tener entre 1 y 600 caracteres, sin caracteres de control.' };
  if (!/^[0-9]{1,4}$/.test(d.position) || Number(d.position) > 1000) return { ok: false, message: 'El orden debe ser un número entero entre 0 y 1000.' };
  return { ok: true };
}
export function checkPhotoFile(file: { readonly size: number; readonly type: string }): string | null {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return TEAM_PHOTO_TYPE;
  return file.size > 512 * 1024 ? TEAM_PHOTO_TOO_BIG : null;
}

/** Limpieza de la bandeja (suggestions 0.3.0): texto en español de la tarjeta y su confirmación. La frase la exige el servidor. */
export const CLEANUP_PHRASE = 'VACIAR SUGERENCIAS';
export const CLEANUP_HEADING = 'Limpieza de bandeja';
export const CLEANUP_HINT = 'Elimina todas las sugerencias y grupos, y libera de inmediato los cupos de las personas. No toca los personajes ni la foto de la cabecera. No se puede deshacer.';
export const CLEANUP_BUTTON = 'Vaciar sugerencias';
export const CLEANUP_CONFIRM_TITLE = '¿Vaciar toda la bandeja de sugerencias?';
export const CLEANUP_PHRASE_LABEL = `Escribe ${CLEANUP_PHRASE} para confirmar`;
export const CLEANUP_CONFIRM_YES = 'Confirmar vaciado';
export const CLEANUP_PHRASE_WRONG = `Escribe exactamente ${CLEANUP_PHRASE}.`;
export const CLEANUP_FAILED = 'No se pudo vaciar la bandeja. Inténtalo de nuevo.';
export const cleanupDone = (suggestions: number, groups: number): string => `Bandeja vaciada: ${suggestions} ${suggestions === 1 ? 'sugerencia' : 'sugerencias'} y ${groups} ${groups === 1 ? 'grupo' : 'grupos'}.`;

/** Eliminar un grupo de la bandeja (suggestions 0.3.0, `scope: GROUPS`): confirmación en línea sin frase. */
export const GROUP_DELETE_BUTTON = 'Eliminar este grupo';
export const GROUP_DELETE_QUESTION = '¿Eliminar este grupo y sus sugerencias?';
export const GROUP_DELETE_HINT = 'Se borran sus sugerencias y se libera el cupo de las personas. No se puede deshacer.';
export const GROUP_DELETE_YES = 'Sí, eliminar';
export const GROUP_DELETE_FAILED = 'No se pudo eliminar el grupo. Inténtalo de nuevo.';
export const groupDeleted = (suggestions: number): string => `Grupo eliminado: ${suggestions} ${suggestions === 1 ? 'sugerencia' : 'sugerencias'}.`;
