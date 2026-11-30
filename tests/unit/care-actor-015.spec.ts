import { describe, expect, it } from 'vitest';
import {
  CARE_AUTHOR_DELETED_LABEL,
  CARE_LINK_PURGED_LABEL,
  actorAuthorship,
  anonymizeAuthorshipOnAccountDeleted,
  anonymizeAuthorshipOnLinkPurge,
  assertActorCanRevert,
  isValidAuthorship,
  userActor,
  linkActor,
} from '../../src/domain/care/care-actor.ts';

/**
 * T2052 (Feature 015, Bloque E, GH #90; PRUEBAS ROJAS hasta T2054; `/keymaker`): actor polimórfico `USER | LINK` `src/domain/care/care-actor.ts`
 * (autoría del registro, `CHECK` de autoría de tres casos `A-1`, anonimización por purga `D1` y por borrado de cuenta `A-1`, reversión solo de lo propio).
 * Fallan hoy porque el módulo no existe. Firma SUPUESTA por este archivo; `now` por parámetro. Constantes literales de la spec (no importadas).
 *
 * @implements REQ-ENL15-003, REQ-ENL15-005, REQ-ENL15-009, INV-ENL15-004, INV-ENL15-009, EDGE-015-027, SC-015-017
 */
const codeOf = (action: () => unknown): { code: string; status: number } => {
  try {
    action();
  } catch (error) {
    const e = error as { name?: string; code?: unknown; status?: unknown };
    if (e.name === 'DomainError' && typeof e.code === 'string' && typeof e.status === 'number') return { code: e.code, status: e.status };
    throw error;
  }
  throw new Error('no lanzó ningún DomainError');
};
const NOW = '2026-11-29T15:00:00.000Z';

describe('constantes de marcador (D1, A-1)', () => {
  it('literales exactos', () => {
    expect(CARE_LINK_PURGED_LABEL).toBe('Cuidador temporal');
    expect(CARE_AUTHOR_DELETED_LABEL).toBe('Usuario eliminado');
  });
});

describe('autoría por actor', () => {
  it('USER: usuario no nulo, enlace nulo, etiqueta nula', () => {
    expect(actorAuthorship(userActor('u1'))).toEqual({ performedByUserId: 'u1', performedByLinkId: null, performedByLabel: null });
  });
  it('LINK: usuario nulo, enlace y etiqueta (snapshot) no nulos', () => {
    expect(actorAuthorship(linkActor('l1', 'María — fin de semana'))).toEqual({ performedByUserId: null, performedByLinkId: 'l1', performedByLabel: 'María — fin de semana' });
  });
});

describe('CHECK de autoría: tres casos válidos (A-1)', () => {
  const row = (u: string | null, l: string | null, label: string | null) => ({ performedByUserId: u, performedByLinkId: l, performedByLabel: label });
  it('caso 1: usuario', () => expect(isValidAuthorship(row('u1', null, null))).toBe(true));
  it('caso 2: enlace vigente con etiqueta', () => expect(isValidAuthorship(row(null, 'l1', 'Ana'))).toBe(true));
  it('caso 3: anonimizada (enlace purgado o cuenta eliminada)', () => {
    expect(isValidAuthorship(row(null, null, 'Cuidador temporal'))).toBe(true);
    expect(isValidAuthorship(row(null, null, 'Usuario eliminado'))).toBe(true);
  });
  it('nunca ambas columnas de autor no nulas', () => expect(isValidAuthorship(row('u1', 'l1', 'Ana'))).toBe(false));
  it('rechaza «todo NULL» (cuarto caso descartado) y enlace sin etiqueta', () => {
    expect(isValidAuthorship(row(null, null, null))).toBe(false);
    expect(isValidAuthorship(row(null, 'l1', null))).toBe(false);
  });
});

describe('anonimización conserva autoría no nula y CHECK íntegro', () => {
  it('purga del enlace (D1): enlace NULL y etiqueta «Cuidador temporal»; el nombre del tercero no sobrevive', () => {
    const out = anonymizeAuthorshipOnLinkPurge({ performedByUserId: null, performedByLinkId: 'l1', performedByLabel: 'María — fin de semana' });
    expect(out).toEqual({ performedByUserId: null, performedByLinkId: null, performedByLabel: 'Cuidador temporal' });
    expect(isValidAuthorship(out)).toBe(true);
    expect(JSON.stringify(out)).not.toContain('María');
  });
  it('borrado de la cuenta autora (A-1): «Usuario eliminado» solo si la etiqueta era NULL (fila de usuario)', () => {
    const out = anonymizeAuthorshipOnAccountDeleted({ performedByUserId: null, performedByLinkId: null, performedByLabel: null });
    expect(out).toEqual({ performedByUserId: null, performedByLinkId: null, performedByLabel: 'Usuario eliminado' });
    expect(isValidAuthorship(out)).toBe(true);
  });
  it('borrado de cuenta no pisa la etiqueta de una fila de enlace', () => {
    const row = { performedByUserId: null, performedByLinkId: 'l1', performedByLabel: 'Ana' };
    expect(anonymizeAuthorshipOnAccountDeleted(row)).toEqual(row);
  });
  it('el backfill de huérfanas deja el CHECK aplicable', () => {
    expect(isValidAuthorship(anonymizeAuthorshipOnAccountDeleted({ performedByUserId: null, performedByLinkId: null, performedByLabel: null }))).toBe(true);
  });
});

describe('reversión por enlace: solo lo propio, dentro de la ventana (EDGE-015-027)', () => {
  const own = { performedByLinkId: 'l1', performedAt: '2026-11-29T14:55:00.000Z', revertedAt: null };
  it('[EDGE-015-027] propio dentro de 10 min: permitido', () => {
    expect(assertActorCanRevert({ actor: linkActor('l1', 'Ana'), entry: own, now: NOW })).toEqual({ action: 'REVERT' });
  });
  it('propio fuera de ventana: 422 ERR-CAR12-OUT-OF-WINDOW', () => {
    const old = { ...own, performedAt: '2026-11-29T14:40:00.000Z' };
    expect(codeOf(() => assertActorCanRevert({ actor: linkActor('l1', 'Ana'), entry: old, now: NOW })).code).toBe('ERR-CAR12-OUT-OF-WINDOW');
  });
  it('registro de otro enlace o de una cuenta: 404 uniforme ERR-ENL15-LINK-NOT-FOUND (no revela existencia)', () => {
    expect(codeOf(() => assertActorCanRevert({ actor: linkActor('l1', 'Ana'), entry: { ...own, performedByLinkId: 'l2' }, now: NOW }))).toEqual({ code: 'ERR-ENL15-LINK-NOT-FOUND', status: 404 });
    expect(codeOf(() => assertActorCanRevert({ actor: linkActor('l1', 'Ana'), entry: { ...own, performedByLinkId: null }, now: NOW }))).toEqual({ code: 'ERR-ENL15-LINK-NOT-FOUND', status: 404 });
  });
  it('ya revertido y propio: idempotente (EDGE-015-049)', () => {
    expect(assertActorCanRevert({ actor: linkActor('l1', 'Ana'), entry: { ...own, revertedAt: '2026-11-29T14:56:00.000Z' }, now: NOW })).toEqual({ action: 'ALREADY_REVERTED' });
  });
});
