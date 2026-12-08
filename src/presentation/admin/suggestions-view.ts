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
