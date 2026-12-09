/**
 * Gestion de sugerencias en `/admin` (022, Bloque F, #34; T3313; contrato `suggestions` 0.1.0, superficie de administracion): bandeja por grupo (filtros y demanda), detalle con textos SIN autor
 * ni correo, edicion de estado/prioridad/categoria/titulo publico, fusion con destino y mover una sugerencia (clasificacion manual de las `UNCLASSIFIED`; sin boton «Reclasificar», H-03).
 * - La demanda cuenta usuarios DISTINTOS del grupo y de los grupos fusionados en el (recursivo); el autor NUNCA sale (REQ-SUG22-012): se usa solo para contar.
 * - Orden: grupo inexistente (404) -> forma (422 `ERR-SCHEMA-VALIDATION-FAILED`) -> regla (422 `ERR-SUG-INVALID`). No depende de `suggestions.enabled`. Ultima escritura gana (sin If-Match).
 * - Cambiar el estado libera el cupo de pendientes del usuario porque ese cupo se DERIVA del grupo efectivo (REQ-SUG22-009). Sacar un grupo de `Duplicate / Grouped` lo desfusiona (`mergedInto=null`).
 * - Mover: si el grupo de origen queda sin autores se borra con su embedding y titulos; si conserva otros se anulan sus derivados (`reconcileSuggestionGroups`).
 * Los textos son TEXTO: nunca se interpretan (REQ-SUG22-013).
 *
 * @implements REQ-SUG22-006, REQ-SUG22-007, REQ-SUG22-009, REQ-SUG22-012, REQ-SUG22-013, EDGE-022-007, INV-022-003
 */
import { SUGGESTION_CATEGORIES, SUGGESTION_PRIORITIES, SUGGESTION_STATUSES, canMergeInto, type ClassificationStatus, type GroupNode, type SuggestionCategory, type SuggestionPriority, type SuggestionStatus } from '../../domain/suggestions/suggestion-groups.ts';
import { validatePublicDescription, validatePublicTitle } from '../../domain/suggestions/suggestion-limits.ts';
import { DomainError } from '../../generated/v44/index.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import type { SuggestionGroupRow, SuggestionRow } from '../ports/suggestions.port.ts';
import { SUGGESTION_AUDIT_ACTIONS, auditSuggestionMutation } from './suggestion-admin-audit.ts';
import { reconcileSuggestionGroups } from './suggestion-retention.ts';
import type { ApplicationDeps } from './use-case-support.ts';

/** Grupo, sugerencia o destino inexistente: la ruta lo traduce al 404 uniforme de `/api/admin`. */
export class SuggestionNotFoundError extends Error {
  constructor() {
    super('suggestion not found');
    this.name = 'SuggestionNotFoundError';
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY_MS = 86_400_000;
const invalidShape = (detail: string, field?: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', detail, field ?? null);
const invalidRule = (detail?: string): DomainError => (detail === undefined ? new DomainError('ERR-SUG-INVALID') : new DomainError('ERR-SUG-INVALID', detail));
const notFound = (): SuggestionNotFoundError => new SuggestionNotFoundError();

export interface AdminGroupSummary {
  readonly id: string;
  readonly status: SuggestionStatus;
  readonly priority: SuggestionPriority | null;
  readonly category: SuggestionCategory;
  readonly title: string | null;
  readonly publicTitle: string | null;
  /** Descripcion publica curada (0.4.0): siempre presente, `string | null`. */
  readonly publicDescription: string | null;
  readonly demand: number;
  readonly suggestionCount: number;
  readonly classificationStatus: ClassificationStatus;
  readonly mergedInto: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}
export interface AdminGroupDetail extends AdminGroupSummary {
  readonly items: readonly { readonly id: string; readonly text: string; readonly createdAt: string }[];
}
export interface AdminGroupPage {
  readonly items: readonly AdminGroupSummary[];
  readonly nextCursor: string | null;
}

interface Snapshot {
  readonly groups: ReadonlyMap<string, SuggestionGroupRow>;
  readonly byGroup: ReadonlyMap<string, readonly SuggestionRow[]>;
  readonly children: ReadonlyMap<string, readonly string[]>;
}

async function snapshot(r: RepositorySet): Promise<Snapshot> {
  const groups = new Map((await r.suggestionGroups.listByStatuses(SUGGESTION_STATUSES)).map((g) => [g.id, g] as const));
  const byGroup = new Map<string, SuggestionRow[]>();
  for (const s of await r.suggestions.listByGroups([...groups.keys()])) byGroup.set(s.groupId, [...(byGroup.get(s.groupId) ?? []), s]);
  const children = new Map<string, string[]>();
  for (const g of groups.values()) if (g.mergedInto !== null && groups.has(g.mergedInto)) children.set(g.mergedInto, [...(children.get(g.mergedInto) ?? []), g.id]);
  return { groups, byGroup, children };
}

/** Grupo y todos los fusionados en el, recursivamente (con guarda de ciclos). */
function closureOf(id: string, snap: Snapshot): string[] {
  const seen = new Set<string>();
  const stack = [id];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (seen.has(current)) continue;
    seen.add(current);
    stack.push(...(snap.children.get(current) ?? []));
  }
  return [...seen];
}

function summaryOf(g: SuggestionGroupRow, snap: Snapshot): AdminGroupSummary {
  const rows = closureOf(g.id, snap).flatMap((id) => snap.byGroup.get(id) ?? []);
  return {
    id: g.id, status: g.status, priority: g.priority, category: g.category, title: g.title, publicTitle: g.publicTitle, publicDescription: g.publicDescription ?? null,
    demand: new Set(rows.map((s) => s.userId)).size, suggestionCount: rows.length, classificationStatus: g.classificationStatus, mergedInto: g.mergedInto, createdAt: g.createdAt, updatedAt: g.updatedAt,
  };
}

function detailOf(g: SuggestionGroupRow, snap: Snapshot): AdminGroupDetail {
  const rows = closureOf(g.id, snap).flatMap((id) => snap.byGroup.get(id) ?? []);
  const items = [...rows].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)).map((s) => ({ id: s.id, text: s.body, createdAt: s.createdAt }));
  return { ...summaryOf(g, snap), items };
}

function pathGroup(snap: Snapshot, groupId: string): SuggestionGroupRow {
  const found = UUID.test(groupId) ? snap.groups.get(groupId) : undefined;
  if (found === undefined) throw notFound();
  return found;
}

function exactBody(input: unknown, keys: readonly string[], minProperties: number): Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw invalidShape('El cuerpo debe ser un objeto.');
  const body = input as Record<string, unknown>;
  if (Object.keys(body).some((k) => !keys.includes(k))) throw invalidShape('El cuerpo trae propiedades no admitidas.');
  if (Object.keys(body).length < minProperties) throw invalidShape('El cuerpo no trae ninguna propiedad.');
  return body;
}
const oneOf = <T extends string>(set: readonly T[], value: unknown): value is T => typeof value === 'string' && (set as readonly string[]).includes(value);

export interface AdminListQuery {
  readonly status?: string | undefined;
  readonly category?: string | undefined;
  readonly priority?: string | undefined;
  readonly classification?: string | undefined;
  readonly olderThanDays?: string | undefined;
  readonly newerThanDays?: string | undefined;
  readonly cursor?: string | undefined;
  readonly limit?: string | undefined;
}

export const intIn = (raw: string | undefined, min: number, max: number, field: string): number | undefined => {
  if (raw === undefined) return undefined;
  if (!/^[0-9]{1,6}$/.test(raw) || Number(raw) < min || Number(raw) > max) throw invalidShape('Parametro de consulta fuera de rango.', field);
  return Number(raw);
};
export const encodeCursor = (offset: number): string => Buffer.from(String(offset), 'utf8').toString('base64url');
export function decodeCursor(raw: string | undefined): number {
  if (raw === undefined) return 0;
  if (!/^[A-Za-z0-9_-]{1,32}$/.test(raw)) throw invalidShape('Cursor invalido.', 'cursor');
  const text = Buffer.from(raw, 'base64url').toString('utf8');
  if (!/^[0-9]{1,6}$/.test(text)) throw invalidShape('Cursor invalido.', 'cursor');
  return Number(text);
}

/** `GET /api/admin/suggestions`: mas recientes primero, paginada por cursor opaco. */
export class ListAdminSuggestionGroupsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(query: AdminListQuery): Promise<AdminGroupPage> {
    if (query.status !== undefined && !oneOf(SUGGESTION_STATUSES, query.status)) throw invalidShape('Estado fuera de catalogo.', 'status');
    if (query.category !== undefined && !oneOf(SUGGESTION_CATEGORIES, query.category)) throw invalidShape('Categoria fuera de catalogo.', 'category');
    if (query.priority !== undefined && !oneOf(SUGGESTION_PRIORITIES, query.priority)) throw invalidShape('Prioridad fuera de catalogo.', 'priority');
    if (query.classification !== undefined && query.classification !== 'DONE' && query.classification !== 'UNCLASSIFIED') throw invalidShape('Clasificacion fuera de catalogo.', 'classification');
    const older = intIn(query.olderThanDays, 1, 365, 'olderThanDays');
    const newer = intIn(query.newerThanDays, 1, 365, 'newerThanDays');
    const limit = intIn(query.limit, 1, 100, 'limit') ?? 25;
    const offset = decodeCursor(query.cursor);
    const nowMs = Date.parse(this.deps.clock.nowIsoTimestamp());
    return this.deps.uow.runInTransaction(async (r) => {
      const snap = await snapshot(r);
      const matching = [...snap.groups.values()]
        .filter((g) => (query.status === undefined || g.status === query.status) && (query.category === undefined || g.category === query.category) && (query.priority === undefined || g.priority === query.priority))
        .filter((g) => query.classification === undefined || g.classificationStatus === query.classification)
        .filter((g) => older === undefined || Date.parse(g.createdAt) <= nowMs - older * DAY_MS)
        .filter((g) => newer === undefined || Date.parse(g.createdAt) >= nowMs - newer * DAY_MS)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
      const page = matching.slice(offset, offset + limit);
      return { items: page.map((g) => summaryOf(g, snap)), nextCursor: offset + limit < matching.length ? encodeCursor(offset + limit) : null };
    });
  }
}

/** `GET /api/admin/suggestions/{groupId}`. */
export class GetAdminSuggestionGroupUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(groupId: string): Promise<AdminGroupDetail> {
    return this.deps.uow.runInTransaction(async (r) => {
      const snap = await snapshot(r);
      return detailOf(pathGroup(snap, groupId), snap);
    });
  }
}

/** `PATCH /api/admin/suggestions/{groupId}`. */
export class UpdateAdminSuggestionGroupUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(adminId: string, groupId: string, input: unknown): Promise<AdminGroupSummary> {
    const now = this.deps.clock.nowIsoTimestamp();
    return this.deps.uow.runInTransaction(async (r) => {
      const snap = await snapshot(r);
      const group = pathGroup(snap, groupId);
      const body = exactBody(input, ['status', 'priority', 'category', 'publicTitle', 'publicDescription'], 1);
      if ('status' in body && !oneOf(SUGGESTION_STATUSES, body['status'])) throw invalidShape('Estado fuera de catalogo.', 'status');
      if ('priority' in body && body['priority'] !== null && !oneOf(SUGGESTION_PRIORITIES, body['priority'])) throw invalidShape('Prioridad fuera de catalogo.', 'priority');
      if ('category' in body && !oneOf(SUGGESTION_CATEGORIES, body['category'])) throw invalidShape('Categoria fuera de catalogo.', 'category');
      if ('publicTitle' in body && body['publicTitle'] !== null && typeof body['publicTitle'] !== 'string') throw invalidShape('Titulo publico invalido.', 'publicTitle');
      if ('publicDescription' in body && body['publicDescription'] !== null && typeof body['publicDescription'] !== 'string') throw invalidShape('Descripcion publica invalida.', 'publicDescription');
      if (body['status'] === 'Duplicate / Grouped') throw invalidRule('Para marcar un grupo como duplicado hay que fusionarlo con un destino.');
      const title = 'publicTitle' in body ? validatePublicTitle(body['publicTitle']) : null;
      if (title !== null && !title.ok) throw invalidRule('El titulo publico debe tener entre 1 y 120 caracteres de texto.');
      const description = 'publicDescription' in body ? validatePublicDescription(body['publicDescription']) : null;
      if (description !== null && !description.ok) throw invalidRule('La descripcion publica debe ser una sola linea de entre 1 y 300 caracteres de texto.');
      const status = (body['status'] as SuggestionStatus | undefined) ?? group.status;
      const next: SuggestionGroupRow = {
        ...group,
        status,
        // Salir de «Duplicate / Grouped» desfusiona: el grupo vuelve a ser raiz.
        mergedInto: group.status === 'Duplicate / Grouped' && status !== 'Duplicate / Grouped' ? null : group.mergedInto,
        priority: 'priority' in body ? (body['priority'] as SuggestionPriority | null) : group.priority,
        category: 'category' in body ? (body['category'] as SuggestionCategory) : group.category,
        publicTitle: title !== null && title.ok ? title.title : group.publicTitle,
        publicDescription: description !== null && description.ok ? description.title : (group.publicDescription ?? null),
        classificationStatus: 'category' in body ? 'DONE' : group.classificationStatus,
        updatedAt: now,
      };
      await r.suggestionGroups.update(next);
      await auditSuggestionMutation(r, this.deps, adminId, SUGGESTION_AUDIT_ACTIONS.groupUpdated, group.id, Object.keys(body), now);
      const after = await snapshot(r);
      return summaryOf(next, after);
    });
  }
}

const UUID_BODY = (body: Record<string, unknown>): string => {
  const target = body['targetGroupId'];
  if (typeof target !== 'string' || !UUID.test(target)) throw invalidShape('Se espera un identificador de grupo destino.', 'targetGroupId');
  return target;
};

/** `POST /api/admin/suggestions/{groupId}/merge`. */
export class MergeAdminSuggestionGroupUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(adminId: string, groupId: string, input: unknown): Promise<AdminGroupSummary> {
    const now = this.deps.clock.nowIsoTimestamp();
    return this.deps.uow.runInTransaction(async (r) => {
      const snap = await snapshot(r);
      const source = pathGroup(snap, groupId);
      const targetId = UUID_BODY(exactBody(input, ['targetGroupId'], 1));
      if (!snap.groups.has(targetId)) throw notFound();
      const nodes = new Map<string, GroupNode>([...snap.groups.values()].map((g) => [g.id, { id: g.id, status: g.status, mergedInto: g.mergedInto }] as const));
      if (!canMergeInto(source.id, targetId, nodes)) throw invalidRule('No se puede fusionar un grupo consigo mismo ni con uno que ya esta fusionado en el.');
      const next: SuggestionGroupRow = { ...source, status: 'Duplicate / Grouped', mergedInto: targetId, updatedAt: now };
      await r.suggestionGroups.update(next);
      await auditSuggestionMutation(r, this.deps, adminId, SUGGESTION_AUDIT_ACTIONS.groupMerged, source.id, ['mergedInto'], now);
      return summaryOf(next, await snapshot(r));
    });
  }
}

/** `POST /api/admin/suggestions/items/{suggestionId}/move`: devuelve el grupo DESTINO. */
export class MoveAdminSuggestionUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(adminId: string, suggestionId: string, input: unknown): Promise<AdminGroupSummary> {
    const now = this.deps.clock.nowIsoTimestamp();
    return this.deps.uow.runInTransaction(async (r) => {
      const item = UUID.test(suggestionId) ? await r.suggestions.find(suggestionId) : null;
      if (item === null) throw notFound();
      const targetId = UUID_BODY(exactBody(input, ['targetGroupId'], 1));
      const target = await r.suggestionGroups.find(targetId);
      if (target === null) throw notFound();
      if (item.groupId === targetId) throw invalidRule('La sugerencia ya esta en ese grupo.');
      await r.suggestions.moveToGroup(item.id, targetId);
      await reconcileSuggestionGroups(r, [item.groupId]);
      // Moverla a un grupo la deja clasificada a mano (H-03): el destino ya no esta pendiente de clasificar por esta sugerencia.
      const updated = (await r.suggestionGroups.find(targetId)) ?? target;
      const next = updated.classificationStatus === 'DONE' ? updated : { ...updated, classificationStatus: 'DONE' as const, updatedAt: now };
      if (next !== updated) await r.suggestionGroups.update(next);
      await auditSuggestionMutation(r, this.deps, adminId, SUGGESTION_AUDIT_ACTIONS.moved, item.id, ['groupId'], now);
      return summaryOf(next, await snapshot(r));
    });
  }
}

/** Frase exacta que confirma el vaciado total de la bandeja (suggestions 0.3.0). */
export const SUGGESTION_CLEANUP_PHRASE = 'VACIAR SUGERENCIAS';
export interface SuggestionCleanupResult {
  readonly scope: 'GROUPS' | 'ALL';
  readonly deletedSuggestions: number;
  readonly deletedGroups: number;
}

/**
 * `POST /api/admin/suggestions/cleanup` (suggestions 0.3.0): elimina sugerencias de prueba o basura y libera los cupos al instante (se derivan de las filas). Una transaccion: borra filas de
 * `suggestions`, reconcilia los grupos (sin autores = borrado completo con embedding y titulos; con otros autores se anulan derivados) y audita SIN PII (solo scope y cifras). No toca personajes,
 * cabecera ni fotos. `groupId` inexistente se ignora (cuenta 0). Orden: forma (422 SCHEMA) -> frase (422 ERR-SUG-CLEANUP-NOT-CONFIRMED).
 */
export class CleanupAdminSuggestionsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(adminId: string, input: unknown): Promise<SuggestionCleanupResult> {
    const body = exactBody(input, ['confirm', 'scope', 'groupIds', 'confirmPhrase'], 1);
    if (body['confirm'] !== true) throw invalidShape('confirm debe ser true.', 'confirm');
    const scope = body['scope'];
    if (scope !== 'GROUPS' && scope !== 'ALL') throw invalidShape('scope debe ser GROUPS o ALL.', 'scope');
    let groupIds: string[] = [];
    if (scope === 'GROUPS') {
      const raw = body['groupIds'];
      if (!Array.isArray(raw) || raw.length < 1 || raw.length > 100 || raw.some((x) => typeof x !== 'string' || !UUID.test(x))) throw invalidShape('groupIds debe traer de 1 a 100 identificadores.', 'groupIds');
      groupIds = [...new Set(raw as string[])];
      if (body['confirmPhrase'] !== undefined) throw invalidShape('confirmPhrase no aplica con scope GROUPS.', 'confirmPhrase');
    } else if (body['groupIds'] !== undefined) throw invalidShape('groupIds no aplica con scope ALL.', 'groupIds');
    if (scope === 'ALL' && body['confirmPhrase'] !== SUGGESTION_CLEANUP_PHRASE) throw new DomainError('ERR-SUG-CLEANUP-NOT-CONFIRMED');
    const now = this.deps.clock.nowIsoTimestamp();
    return this.deps.uow.runInTransaction(async (r) => {
      const affected = scope === 'ALL' ? await r.suggestions.deleteAll() : await r.suggestions.deleteInGroups(groupIds);
      const deletedGroups = affected.length === 0 && scope === 'GROUPS' ? 0 : await reconcileSuggestionGroups(r, scope === 'ALL' ? await allGroupIds(r, affected) : groupIds);
      await r.adminAudit.insert({
        id: this.deps.ids.nextId(),
        adminId,
        action: SUGGESTION_AUDIT_ACTIONS.cleanup,
        objectRef: scope,
        occurredAt: now,
        metadata: JSON.stringify({ scope, deletedSuggestions: affected.length, deletedGroups }),
      });
      return { scope, deletedSuggestions: affected.length, deletedGroups };
    });
  }
}

/** `ALL`: ademas de los grupos con filas borradas, reconcilia TODOS los grupos (los que ya estaban vacios tambien quedan sin autores y se borran: la bandeja queda en 0). */
async function allGroupIds(r: RepositorySet, affected: readonly string[]): Promise<string[]> {
  const all = await r.suggestionGroups.listByStatuses([...SUGGESTION_STATUSES]);
  return [...new Set([...affected, ...all.map((g) => g.id)])];
}
