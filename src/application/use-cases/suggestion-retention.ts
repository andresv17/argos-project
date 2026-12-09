/**
 * Retencion y derecho al olvido de Sugerencias (022, Bloque F, #34; T3316; D22-14, REQ-SUG22-012, INV-022-008, INV-022-009, EDGE-022-015). Constante `SUGGESTION_RETENTION_MONTHS = 12` en codigo
 * (no parametro). El barrido diario de mantenimiento borra las sugerencias vencidas (plazo maximo <= 24 h tras el vencimiento: corre cada pasada diaria) y RECONCILIA los grupos afectados en la
 * MISMA transaccion: un grupo sin autores (los de grupos fusionados en el cuentan, recursivo) se borra completo con `embedding` y titulos; si continua con otros autores se anulan sus derivados
 * (`embedding` y `title` generado o recortado; el titulo publico curado lo escribe el administrador y se conserva). Una clasificacion o fusion en vuelo no resucita nada porque `update` nunca inserta.
 *
 * @implements REQ-SUG22-012, INV-022-008, INV-022-009, EDGE-022-015
 */
import { retentionCutoffIso, groupsWithoutAuthors } from '../../domain/suggestions/suggestion-retention.ts';
import type { ClockPort } from '../ports/clock.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import type { SuggestionGroupRow } from '../ports/suggestions.port.ts';
import type { UnitOfWorkPort } from '../ports/unit-of-work.port.ts';

/**
 * Tras borrar sugerencias de `affectedGroupIds` (vencimiento o cuenta eliminada): borra los grupos sin autores y anula los derivados de los que continuan. Recorre hacia arriba por `mergedInto`
 * (el destino puede quedar sin autores al borrarse su ultima fuente). Devuelve la cantidad de grupos borrados. Corre dentro de la transaccion del llamador.
 */
export async function reconcileSuggestionGroups(r: RepositorySet, affectedGroupIds: readonly string[]): Promise<number> {
  const seen = new Set<string>();
  let frontier = [...new Set(affectedGroupIds)];
  const known = new Map<string, SuggestionGroupRow>();
  while (frontier.length > 0) {
    for (const row of await r.suggestionGroups.findMany(frontier)) {
      known.set(row.id, row);
      seen.add(row.id);
    }
    frontier = [...new Set([...known.values()].map((g) => g.mergedInto).filter((id): id is string => id !== null && !seen.has(id)))];
  }
  // Fuentes (hacia abajo) de los grupos conocidos: necesarias para decidir «sin autores» de forma recursiva.
  let sources = [...known.keys()];
  while (sources.length > 0) {
    const found = (await r.suggestionGroups.findMergedInto(sources)).filter((g) => !known.has(g.id));
    for (const g of found) known.set(g.id, g);
    sources = found.map((g) => g.id);
  }
  const own = new Map<string, number>();
  for (const id of known.keys()) own.set(id, await r.suggestions.countInGroup(id));
  const orphan = new Set(groupsWithoutAuthors([...known.values()], own));
  let deleted = 0;
  // Las fuentes (hojas) antes que sus destinos: `merged_into` apunta hacia el destino.
  const depth = (id: string, guard = 0): number => (guard > known.size ? 0 : (known.get(id)?.mergedInto ?? null) === null ? 0 : 1 + depth(known.get(id)!.mergedInto!, guard + 1));
  for (const id of [...orphan].sort((a, b) => depth(b) - depth(a))) {
    await r.suggestionGroups.delete(id);
    deleted += 1;
  }
  for (const id of new Set(affectedGroupIds)) {
    const row = known.get(id);
    if (row !== undefined && !orphan.has(id) && (row.embedding !== null || row.title !== null)) await r.suggestionGroups.update({ ...row, embedding: null, title: null });
  }
  return deleted;
}

/**
 * Retiro del consentimiento de IA (022 E1, C5.1, REQ-SUG22-012, REQ-IAD22-023): ANULA `embedding` y `title` (generado o recortado) de los grupos de `groupIds` y de sus destinos de fusion (`mergedInto`, hacia arriba),
 * SIN borrar texto de sugerencias ni `public_title`. Devuelve los grupos modificados. Corre dentro de la transaccion del llamador.
 */
export async function nullifyGroupDerivatives(r: RepositorySet, groupIds: readonly string[]): Promise<number> {
  const seen = new Set<string>();
  let frontier = [...new Set(groupIds)];
  let changed = 0;
  while (frontier.length > 0) {
    const rows = await r.suggestionGroups.findMany(frontier);
    for (const row of rows) seen.add(row.id);
    for (const row of rows) {
      if (row.embedding !== null || row.title !== null) {
        await r.suggestionGroups.update({ ...row, embedding: null, title: null });
        changed += 1;
      }
    }
    frontier = [...new Set(rows.map((g) => g.mergedInto).filter((id): id is string => id !== null && !seen.has(id)))];
  }
  return changed;
}

export interface SuggestionPurgeCounts {
  readonly suggestions: number;
  readonly groups: number;
}

/** Barrido de retencion de 12 meses: una transaccion; nunca lanza (la siguiente pasada lo reintenta). */
export async function purgeExpiredSuggestions(deps: { readonly uow: UnitOfWorkPort; readonly clock: Pick<ClockPort, 'nowIsoTimestamp'>; readonly onFailure?: (errorName: string) => void }): Promise<SuggestionPurgeCounts> {
  try {
    const cutoff = retentionCutoffIso(deps.clock.nowIsoTimestamp());
    return await deps.uow.runInTransaction(async (r) => {
      const affected = await r.suggestions.deleteCreatedBefore(cutoff);
      if (affected.length === 0) return { suggestions: 0, groups: 0 };
      return { suggestions: affected.length, groups: await reconcileSuggestionGroups(r, affected) };
    });
  } catch (error) {
    // BAJA-2 (F1): rastro tecnico SIN dato personal (solo el nombre de la clase del error; nunca mensaje, ids ni texto) para que un fallo persistente no rompa INV-022-008 en silencio.
    deps.onFailure?.(error instanceof Error ? error.name : 'UnknownError');
    console.warn(`[maintenance] purgeExpiredSuggestions fallo: ${error instanceof Error ? error.name : 'UnknownError'}`);
    return { suggestions: 0, groups: 0 };
  }
}
