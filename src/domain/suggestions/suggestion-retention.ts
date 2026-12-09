/**
 * Retencion y derecho al olvido de Sugerencias (022, Bloque F, #34; D22-14, REQ-SUG22-012, INV-022-008). El plazo es de 12 meses calendario desde `created_at` (constante en codigo, NO parametro
 * de `/admin`). «Sin autores» incluye a los autores de los grupos fusionados en el, de forma recursiva. Dominio puro y sin `Date` (INV-ARCH-001).
 *
 * @implements REQ-SUG22-012, INV-022-008
 */
import { SUGGESTION_RETENTION_MONTHS } from './suggestion-limits.ts';

const ISO = /^(\d{4})-(\d{2})-(\d{2})(T.*)$/;
const pad = (n: number, w: number): string => String(n).padStart(w, '0');
const isLeap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysIn = (y: number, m: number): number => (m === 2 ? (isLeap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31);

/** Instante ISO UTC `nowIso` menos `SUGGESTION_RETENTION_MONTHS` meses calendario (el 29-feb pasa al 28-feb). Lo anterior a este corte vence; el instante exacto se conserva. */
export function retentionCutoffIso(nowIso: string): string {
  const m = ISO.exec(nowIso);
  if (m === null) throw new Error('retentionCutoffIso: marca ISO invalida');
  let year = Number(m[1]);
  let month = Number(m[2]) - SUGGESTION_RETENTION_MONTHS;
  while (month < 1) {
    month += 12;
    year -= 1;
  }
  const day = Math.min(Number(m[3]), daysIn(year, month));
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}${m[4]}`;
}

export interface GroupLink {
  readonly id: string;
  readonly mergedInto: string | null;
}

/**
 * Ids de `groups` SIN autores: sin sugerencias propias (`ownCount`) y sin ninguna fuente fusionada en ellos (directa o indirecta, dentro de `groups`) con autores. Tolera ciclos defensivos.
 */
export function groupsWithoutAuthors(groups: readonly GroupLink[], ownCount: ReadonlyMap<string, number>): string[] {
  const sources = new Map<string, string[]>();
  for (const g of groups) if (g.mergedInto !== null) sources.set(g.mergedInto, [...(sources.get(g.mergedInto) ?? []), g.id]);
  const memo = new Map<string, boolean>();
  const hasAuthors = (id: string, path: Set<string>): boolean => {
    const known = memo.get(id);
    if (known !== undefined) return known;
    if ((ownCount.get(id) ?? 0) > 0) return true;
    if (path.has(id)) return false;
    path.add(id);
    const result = (sources.get(id) ?? []).some((s) => hasAuthors(s, path));
    path.delete(id);
    memo.set(id, result);
    return result;
  };
  return groups.filter((g) => !hasAuthors(g.id, new Set())).map((g) => g.id);
}
