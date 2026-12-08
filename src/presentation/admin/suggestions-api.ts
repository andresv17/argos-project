/**
 * Cliente de /admin para la gestion de sugerencias (022, T3313; contrato `suggestions` 0.1.0, superficie de administracion). Habla solo con `/api/admin/suggestions*`: bandeja con filtros,
 * detalle, edicion, fusion y mover (las mutantes con `X-Argos-Request`). Cada respuesta se valida en forma y solo se conservan los campos del contrato; el texto de las sugerencias se trata como
 * TEXTO (nunca HTML). `SESSION_LOST`: 401/404 uniforme; `FORBIDDEN`: 403; `INVALID`: 422; `FAILED`: red, 429, 5xx o forma inesperada.
 *
 * @implements REQ-SUG22-006, REQ-SUG22-012, REQ-SUG22-013
 */
export const SUGGESTION_STATUSES = ['Pending Review', 'Duplicate / Grouped', 'Planned', 'In Progress', 'Done', 'Declined'] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];
export const SUGGESTION_PRIORITIES = ['P0', 'P1', 'P2', 'P3'] as const;
export type SuggestionPriority = (typeof SUGGESTION_PRIORITIES)[number];
export const SUGGESTION_CATEGORIES = ['Nueva funcionalidad', 'Mejora UX/UI', 'Error / Falla', 'Seguridad / Privacidad', 'Otro'] as const;
export type SuggestionCategory = (typeof SUGGESTION_CATEGORIES)[number];
export type ClassificationStatus = 'DONE' | 'UNCLASSIFIED';

export interface GroupSummary {
  readonly id: string;
  readonly status: SuggestionStatus;
  readonly priority: SuggestionPriority | null;
  readonly category: SuggestionCategory;
  readonly title: string | null;
  readonly publicTitle: string | null;
  readonly demand: number;
  readonly suggestionCount: number;
  readonly classificationStatus: ClassificationStatus;
  readonly mergedInto: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}
export interface GroupItem {
  readonly id: string;
  readonly text: string;
  readonly createdAt: string;
}
export interface GroupDetail extends GroupSummary {
  readonly items: readonly GroupItem[];
}
export interface GroupPage {
  readonly items: readonly GroupSummary[];
  readonly nextCursor: string | null;
}
export interface GroupFilters {
  readonly status?: SuggestionStatus;
  readonly category?: SuggestionCategory;
  readonly priority?: SuggestionPriority;
  readonly classification?: ClassificationStatus;
  readonly olderThanDays?: number;
  readonly newerThanDays?: number;
}
export interface GroupPatch {
  readonly status?: SuggestionStatus;
  readonly priority?: SuggestionPriority | null;
  readonly category?: SuggestionCategory;
  readonly publicTitle?: string | null;
}
export type SuggestionsOutcome<T> =
  | { readonly kind: 'OK'; readonly value: T }
  | { readonly kind: 'SESSION_LOST' }
  | { readonly kind: 'FORBIDDEN' }
  | { readonly kind: 'NOT_FOUND' }
  | { readonly kind: 'INVALID' }
  | { readonly kind: 'FAILED' };

const BASE = '/api/admin/suggestions';
const isIso = (v: unknown): v is string => typeof v === 'string' && v.length >= 10 && v.length <= 40;
const oneOf = <T extends string>(set: readonly T[], v: unknown): v is T => typeof v === 'string' && (set as readonly string[]).includes(v);
const nullableText = (v: unknown, max: number): v is string | null => v === null || (typeof v === 'string' && v.length <= max);

export function parseGroupSummary(raw: unknown): GroupSummary | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r['id'] !== 'string' || r['id'].length > 64 || !oneOf(SUGGESTION_STATUSES, r['status']) || !oneOf(SUGGESTION_CATEGORIES, r['category'])) return null;
  if (r['priority'] !== null && !oneOf(SUGGESTION_PRIORITIES, r['priority'])) return null;
  if (!nullableText(r['title'], 200) || !nullableText(r['publicTitle'], 120) || !nullableText(r['mergedInto'], 64)) return null;
  if (typeof r['demand'] !== 'number' || !Number.isInteger(r['demand']) || r['demand'] < 0 || typeof r['suggestionCount'] !== 'number' || !Number.isInteger(r['suggestionCount']) || r['suggestionCount'] < 0) return null;
  if ((r['classificationStatus'] !== 'DONE' && r['classificationStatus'] !== 'UNCLASSIFIED') || !isIso(r['createdAt']) || !isIso(r['updatedAt'])) return null;
  return {
    id: r['id'], status: r['status'], priority: r['priority'] as SuggestionPriority | null, category: r['category'], title: r['title'], publicTitle: r['publicTitle'], demand: r['demand'],
    suggestionCount: r['suggestionCount'], classificationStatus: r['classificationStatus'], mergedInto: r['mergedInto'], createdAt: r['createdAt'], updatedAt: r['updatedAt'],
  };
}

export function parseGroupDetail(raw: unknown): GroupDetail | null {
  const summary = parseGroupSummary(raw);
  const items = (raw as { items?: unknown } | null)?.items;
  if (summary === null || !Array.isArray(items) || items.length > 500) return null;
  const out: GroupItem[] = [];
  for (const x of items) {
    if (typeof x !== 'object' || x === null) return null;
    const { id, text, createdAt } = x as Record<string, unknown>;
    if (typeof id !== 'string' || id.length > 64 || typeof text !== 'string' || text.length > 1000 || !isIso(createdAt)) return null;
    out.push({ id, text, createdAt });
  }
  return { ...summary, items: out };
}

export function parseGroupPage(raw: unknown): GroupPage | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { items, nextCursor } = raw as { items?: unknown; nextCursor?: unknown };
  if (!Array.isArray(items) || items.length > 100 || !(nextCursor === null || (typeof nextCursor === 'string' && nextCursor.length <= 64))) return null;
  const out: GroupSummary[] = [];
  for (const x of items) {
    const g = parseGroupSummary(x);
    if (g === null) return null;
    out.push(g);
  }
  return { items: out, nextCursor };
}

async function call<T>(path: string, init: RequestInit, parse: (body: unknown) => T | null): Promise<SuggestionsOutcome<T>> {
  try {
    const response = await fetch(path, { ...init, credentials: 'same-origin' });
    if (response.status === 200) {
      const value = parse(await response.json());
      return value === null ? { kind: 'FAILED' } : { kind: 'OK', value };
    }
    if (response.status === 401) return { kind: 'SESSION_LOST' };
    if (response.status === 403) return { kind: 'FORBIDDEN' };
    // 404 uniforme: sin sesion de administracion o recurso inexistente; no se distinguen (el cliente recarga y, si la sesion fallo, la siguiente llamada lo confirma).
    if (response.status === 404) return { kind: 'NOT_FOUND' };
    if (response.status === 422) return { kind: 'INVALID' };
    return { kind: 'FAILED' };
  } catch {
    return { kind: 'FAILED' };
  }
}

const JSON_HEADERS = { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Argos-Request': '1' } as const;

export function queryOf(filters: GroupFilters, cursor: string | null): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) if (v !== undefined) q.set(k, String(v));
  if (cursor !== null) q.set('cursor', cursor);
  const text = q.toString();
  return text === '' ? '' : `?${text}`;
}

export const fetchGroups = (filters: GroupFilters, cursor: string | null): Promise<SuggestionsOutcome<GroupPage>> => call(`${BASE}${queryOf(filters, cursor)}`, { method: 'GET', headers: { Accept: 'application/json' } }, parseGroupPage);
export const fetchGroup = (id: string): Promise<SuggestionsOutcome<GroupDetail>> => call(`${BASE}/${encodeURIComponent(id)}`, { method: 'GET', headers: { Accept: 'application/json' } }, parseGroupDetail);
export const patchGroup = (id: string, patch: GroupPatch): Promise<SuggestionsOutcome<GroupSummary>> => call(`${BASE}/${encodeURIComponent(id)}`, { method: 'PATCH', headers: JSON_HEADERS, body: JSON.stringify(patch) }, parseGroupSummary);
export const mergeGroup = (id: string, targetGroupId: string): Promise<SuggestionsOutcome<GroupSummary>> => call(`${BASE}/${encodeURIComponent(id)}/merge`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ targetGroupId }) }, parseGroupSummary);
export const moveSuggestion = (suggestionId: string, targetGroupId: string): Promise<SuggestionsOutcome<GroupSummary>> =>
  call(`${BASE}/items/${encodeURIComponent(suggestionId)}/move`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ targetGroupId }) }, parseGroupSummary);
