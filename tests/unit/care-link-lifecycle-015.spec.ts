import { describe, expect, it } from 'vitest';
import { bogotaCivilDate } from '../../src/domain/care/care-time.ts';
import { CARE_LINK_PURGED_LABEL, isValidAuthorship } from '../../src/domain/care/care-actor.ts';
import { assertCareLinkLabel, careLinkPurgeAfter, computeCareLinkExpiry, isCareLinkPurgeDue, resolveActiveCareLink } from '../../src/domain/care/care-link.ts';
import {
  planCreatorExitRevocation,
  purgeDueCareLinks,
  revokeCareLink,
  revokeLinksOnAccountDeleted,
} from '../../src/domain/care/care-link-lifecycle.ts';

/**
 * T2052 (Feature 015, Bloque E, GH #90; PRUEBAS ROJAS hasta T2054; `/keymaker`): ciclo de vida del enlace temporal (`care-link.ts` y `care-link-lifecycle.ts`):
 * EDGE-015-018, 019, 022, 023, 026, 048, etiqueta NFC y purga `D1`/`A-1`. Fallan hoy porque los módulos no existen (`care-link.ts` solo tiene lo de T2052 anterior, sin estos exports).
 * Firmas SUPUESTAS por este archivo. Puertos transaccionales inyectados con rollback por instantánea; `now` y zona por parámetro. `CARE_LINK_PURGE_DAYS` se inyecta (valor de trabajo, sin contratos).
 *
 * @implements REQ-ENL15-001, REQ-ENL15-004, REQ-ENL15-005, REQ-ENL15-009, INV-ENL15-006, INV-ENL15-007, NFR-015-004
 * Cubre SC-015-017, SC-015-018, SC-015-026, SC-015-027, SC-015-030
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
interface Link { id: string; petId: string; createdByUserId: string | null; expiresAt: string; revokedAt: string | null; revokedByUserId: string | null; revokeReason: string | null }
const mk = (id: string, extra: Partial<Link> = {}): Link => ({ id, petId: 'p1', createdByUserId: 'u1', expiresAt: '2026-12-02T15:00:00.000Z', revokedAt: null, revokedByUserId: null, revokeReason: null, ...extra });

describe('EDGE-015-018 / EDGE-015-026: vencido entre cargar y marcar, reloj del servidor', () => {
  it('activo y vigente: resuelve', () => {
    expect(resolveActiveCareLink(mk('a'), NOW)).toMatchObject({ id: 'a' });
  });
  it('[EDGE-015-018] vigente al cargar y vencido al marcar: el mismo enlace pasa de resolver a 404 uniforme ERR-ENL15-LINK-NOT-FOUND con el reloj del servidor', () => {
    const link = mk('a', { expiresAt: '2026-11-29T15:00:30.000Z' });
    expect(resolveActiveCareLink(link, NOW)).toMatchObject({ id: 'a' });
    expect(codeOf(() => resolveActiveCareLink(link, '2026-11-29T15:00:31.000Z'))).toEqual({ code: 'ERR-ENL15-LINK-NOT-FOUND', status: 404 });
  });
  it.each([
    ['inexistente', null, NOW],
    ['now == expiresAt (EDGE-015-026)', mk('a', { expiresAt: NOW }), NOW],
    ['vencido', mk('a', { expiresAt: '2026-11-29T14:59:59.999Z' }), NOW],
    ['revocado', mk('a', { revokedAt: '2026-11-29T10:00:00.000Z', revokeReason: 'OWNER' }), NOW],
  ])('[EDGE-015-018][EDGE-015-026][SC-015-022][ERR-ENL15-LINK-NOT-FOUND] %s: 404 uniforme ERR-ENL15-LINK-NOT-FOUND', (_name, link, now) => {
    expect(codeOf(() => resolveActiveCareLink(link, now))).toEqual({ code: 'ERR-ENL15-LINK-NOT-FOUND', status: 404 });
  });
});

describe('EDGE-015-048: día civil y vencimiento en America/Bogota con reloj inyectado', () => {
  it('[EDGE-015-048] el día civil sale de la zona de Bogotá, no de UTC ni del cliente', () => {
    expect(bogotaCivilDate('2026-11-30T03:59:59.000Z')).toBe('2026-11-29');
    expect(bogotaCivilDate('2026-11-30T05:00:00.000Z')).toBe('2026-11-30');
  });
  it('el vencimiento depende solo del reloj inyectado: 72 h desde 23:30 Bogotá cruza dos medianoches', () => {
    const created = '2026-11-30T04:30:00.000Z';
    const exp = computeCareLinkExpiry(created, 72);
    expect(exp).toBe('2026-12-03T04:30:00.000Z');
    expect(bogotaCivilDate(exp)).toBe('2026-12-02');
    expect(resolveActiveCareLink(mk('a', { expiresAt: exp }), '2026-12-03T04:29:59.999Z')).toMatchObject({ id: 'a' });
    expect(codeOf(() => resolveActiveCareLink(mk('a', { expiresAt: exp }), '2026-12-03T04:30:00.000Z')).code).toBe('ERR-ENL15-LINK-NOT-FOUND');
  });
});

describe('etiqueta del enlace (REQ-ENL15-001): 1–60, NFC, sin control ni bidi', () => {
  it('acepta nominales y normaliza a NFC', () => {
    expect(assertCareLinkLabel('María — fin de semana')).toBe('María — fin de semana');
    expect(assertCareLinkLabel('María')).toBe('María');
    expect(assertCareLinkLabel('x'.repeat(60))).toHaveLength(60);
  });
  it.each(['', '   ', 'x'.repeat(61), 'a\u0000b', 'a\nb', 'a‮b', 'a⁦b', 'a‏b'])('rechaza %j con 422 ERR-SCHEMA-VALIDATION-FAILED', (label) => {
    expect(codeOf(() => assertCareLinkLabel(label))).toEqual({ code: 'ERR-SCHEMA-VALIDATION-FAILED', status: 422 });
  });
});

describe('etiqueta del enlace: ancho cero (S-2 de T2059)', () => {
  it.each(['\u200B', '\u200B\u200C\u200D', ' \u2060\uFEFF ', '\u200B   \uFEFF'])('rechaza %j sin carácter visible con 422', (label) => {
    expect(codeOf(() => assertCareLinkLabel(label))).toEqual({ code: 'ERR-SCHEMA-VALIDATION-FAILED', status: 422 });
  });
  it('elimina los Cf de ancho cero y conserva el resto', () => {
    expect(assertCareLinkLabel('Ma\u200Bría\u2060 \uFEFFPaseo')).toBe('María Paseo');
  });
});

describe('EDGE-015-019: revocar con una toma recién registrada conserva el registro; idempotente', () => {
  it('revoca con motivo y autor, sin tocar nada más', () => {
    const out = revokeCareLink(mk('a'), { now: NOW, byUserId: 'u2', reason: 'OWNER' });
    expect(out.changed).toBe(true);
    expect(out.link).toMatchObject({ revokedAt: NOW, revokedByUserId: 'u2', revokeReason: 'OWNER' });
  });
  it('revocar un enlace ya revocado no cambia nada (204 idempotente)', () => {
    const first = revokeCareLink(mk('a'), { now: NOW, byUserId: 'u2', reason: 'OWNER' }).link;
    const again = revokeCareLink(first, { now: '2026-11-29T16:00:00.000Z', byUserId: 'u3', reason: 'OWNER' });
    expect(again.changed).toBe(false);
    expect(again.link).toEqual(first);
  });
  it('motivo fuera del catálogo cerrado: 422', () => {
    expect(codeOf(() => revokeCareLink(mk('a'), { now: NOW, byUserId: 'u2', reason: 'WHATEVER' })).code).toBe('ERR-SCHEMA-VALIDATION-FAILED');
  });
});

describe('EDGE-015-022 (D3): el creador que sale o es removido pierde sus enlaces', () => {
  const links = [mk('mine1'), mk('mine2'), mk('other', { createdByUserId: 'u9' }), mk('old', { revokedAt: '2026-11-01T00:00:00.000Z', revokeReason: 'OWNER' }), mk('petB', { petId: 'p2' })];
  it('revoca solo los ACTIVE del creador en esa mascota con CREATOR_LEFT', () => {
    const plan = planCreatorExitRevocation({ links, petId: 'p1', creatorUserId: 'u1', creatorStillActiveOwner: false, now: NOW });
    expect(plan).toEqual({ reason: 'CREATOR_LEFT', revokeIds: ['mine1', 'mine2'] });
  });
  it('si una transferencia deja al creador como titular ACTIVE, el enlace sigue vigente', () => {
    expect(planCreatorExitRevocation({ links, petId: 'p1', creatorUserId: 'u1', creatorStillActiveOwner: true, now: NOW })).toEqual({ reason: 'CREATOR_LEFT', revokeIds: [] });
  });
  it('un enlace vencido no se revoca', () => {
    const exp = [mk('expired', { expiresAt: '2026-11-20T00:00:00.000Z' })];
    expect(planCreatorExitRevocation({ links: exp, petId: 'p1', creatorUserId: 'u1', creatorStillActiveOwner: false, now: NOW }).revokeIds).toEqual([]);
  });
});

describe('EDGE-015-023 (D3): la cuenta del creador se elimina; revoca ANTES de poner created_by en NULL', () => {
  function world(opts: { failClear?: boolean } = {}) {
    const state = { links: [mk('a'), mk('b', { petId: 'p2' }), mk('c', { createdByUserId: 'u9' })], log: [] as string[] };
    const ports = {
      async transaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
        const snap = { links: state.links.map((l) => ({ ...l })), log: [...state.log] };
        try {
          return await fn({});
        } catch (e) {
          state.links = snap.links;
          state.log = snap.log;
          throw e;
        }
      },
      async revokeActiveLinksOfCreator(_tx: unknown, i: { userId: string; reason: string; now: string }): Promise<number> {
        state.log.push('revoke');
        let n = 0;
        for (const l of state.links) if (l.createdByUserId === i.userId && l.revokedAt === null && l.expiresAt > i.now) { l.revokedAt = i.now; l.revokedByUserId = null; l.revokeReason = i.reason; n += 1; }
        return n;
      },
      async clearCreator(_tx: unknown, userId: string): Promise<void> {
        state.log.push('clear');
        if (opts.failClear) throw new Error('fallo simulado');
        for (const l of state.links) if (l.createdByUserId === userId) l.createdByUserId = null;
      },
    };
    return { state, ports };
  }
  it('orden: revocar, luego vaciar created_by; motivo ACCOUNT_DELETED; ajenos intactos', async () => {
    const w = world();
    await revokeLinksOnAccountDeleted(w.ports, { userId: 'u1', now: NOW });
    expect(w.state.log).toEqual(['revoke', 'clear']);
    expect(w.state.links.filter((l) => l.revokeReason === 'ACCOUNT_DELETED').map((l) => l.id).sort()).toEqual(['a', 'b']);
    expect(w.state.links.find((l) => l.id === 'c')?.revokedAt).toBeNull();
    expect(w.state.links.find((l) => l.id === 'a')?.createdByUserId).toBeNull();
  });
  it('atomicidad: si falla el vaciado, la revocación se deshace', async () => {
    const w = world({ failClear: true });
    await expect(revokeLinksOnAccountDeleted(w.ports, { userId: 'u1', now: NOW })).rejects.toThrow('fallo simulado');
    expect(w.state.links.every((l) => l.revokedAt === null)).toBe(true);
  });
});

describe('purga D1 / A-1 (REQ-ENL15-009): vigencia con reloj del servidor, por lotes e idempotente', () => {
  it('purgeAfter = min(expires_at, revoked_at) + días', () => {
    expect(careLinkPurgeAfter(mk('a', { expiresAt: '2026-12-01T00:00:00.000Z', revokedAt: '2026-11-10T00:00:00.000Z' }), 30)).toBe('2026-12-10T00:00:00.000Z');
    expect(careLinkPurgeAfter(mk('a', { expiresAt: '2026-12-01T00:00:00.000Z' }), 30)).toBe('2026-12-31T00:00:00.000Z');
  });
  it('isCareLinkPurgeDue: borde inclusivo now >= purgeAfter; un ACTIVE nunca', () => {
    const l = mk('a', { expiresAt: '2026-11-01T00:00:00.000Z' });
    expect(isCareLinkPurgeDue(l, '2026-11-30T23:59:59.999Z', 30)).toBe(false);
    expect(isCareLinkPurgeDue(l, '2026-12-01T00:00:00.000Z', 30)).toBe(true);
    expect(isCareLinkPurgeDue(mk('b'), '2026-11-30T00:00:00.000Z', 30)).toBe(false);
  });

  interface Entry { id: string; performedByUserId: string | null; performedByLinkId: string | null; performedByLabel: string | null }
  function world() {
    const state = {
      links: [mk('dueA', { expiresAt: '2026-10-01T00:00:00.000Z' }), mk('dueB', { expiresAt: '2026-10-02T00:00:00.000Z', revokedAt: '2026-10-01T00:00:00.000Z', revokeReason: 'OWNER' }), mk('dueC', { expiresAt: '2026-10-03T00:00:00.000Z' }), mk('fresh')],
      entries: [
        { id: 'e1', performedByUserId: null, performedByLinkId: 'dueA', performedByLabel: 'María' },
        { id: 'e2', performedByUserId: null, performedByLinkId: 'dueB', performedByLabel: 'Pedro' },
        { id: 'e3', performedByUserId: 'u1', performedByLinkId: null, performedByLabel: null },
        { id: 'e4', performedByUserId: null, performedByLinkId: 'fresh', performedByLabel: 'Ana' },
      ] as Entry[],
    };
    const ports = {
      async transaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
        const snap = { links: state.links.map((l) => ({ ...l })), entries: state.entries.map((e) => ({ ...e })) };
        try {
          return await fn({});
        } catch (e) {
          state.links = snap.links;
          state.entries = snap.entries;
          throw e;
        }
      },
      async listDueLinkIds(_tx: unknown, i: { now: string; purgeDays: number; limit: number }): Promise<string[]> {
        return state.links.filter((l) => isCareLinkPurgeDue(l, i.now, i.purgeDays)).slice(0, i.limit).map((l) => l.id);
      },
      async anonymizeEntriesOfLinks(_tx: unknown, ids: string[], label: string): Promise<void> {
        for (const e of state.entries) if (e.performedByLinkId && ids.includes(e.performedByLinkId)) { e.performedByLinkId = null; e.performedByLabel = label; }
      },
      async deleteLinks(_tx: unknown, ids: string[]): Promise<number> {
        state.links = state.links.filter((l) => !ids.includes(l.id));
        return ids.length;
      },
    };
    return { state, ports };
  }
  it('en la misma transacción: etiqueta «Cuidador temporal», enlace NULL, CHECK íntegro, historial conserva autoría', async () => {
    const w = world();
    const out = await purgeDueCareLinks(w.ports, { now: NOW, purgeDays: 30, batchSize: 2 });
    expect(out.purged).toBe(3);
    expect(w.state.links.map((l) => l.id)).toEqual(['fresh']);
    for (const e of w.state.entries) expect(isValidAuthorship(e)).toBe(true);
    expect(w.state.entries.find((e) => e.id === 'e1')).toMatchObject({ performedByLinkId: null, performedByLabel: CARE_LINK_PURGED_LABEL });
    expect(w.state.entries.find((e) => e.id === 'e2')).toMatchObject({ performedByLabel: 'Cuidador temporal' });
    expect(w.state.entries.find((e) => e.id === 'e3')).toMatchObject({ performedByUserId: 'u1' });
    expect(w.state.entries.find((e) => e.id === 'e4')).toMatchObject({ performedByLinkId: 'fresh', performedByLabel: 'Ana' });
    expect(JSON.stringify(w.state.entries)).not.toMatch(/María|Pedro/);
  });
  it('idempotente: una segunda pasada no cambia nada', async () => {
    const w = world();
    await purgeDueCareLinks(w.ports, { now: NOW, purgeDays: 30, batchSize: 10 });
    const snapshot = JSON.stringify(w.state);
    const second = await purgeDueCareLinks(w.ports, { now: NOW, purgeDays: 30, batchSize: 10 });
    expect(second.purged).toBe(0);
    expect(JSON.stringify(w.state)).toBe(snapshot);
  });
  it('atomicidad por lote: si falla el borrado, las etiquetas no quedan anonimizadas a medias', async () => {
    const w = world();
    w.ports.deleteLinks = async () => { throw new Error('fallo simulado'); };
    await expect(purgeDueCareLinks(w.ports, { now: NOW, purgeDays: 30, batchSize: 10 })).rejects.toThrow('fallo simulado');
    expect(w.state.entries.find((e) => e.id === 'e1')).toMatchObject({ performedByLinkId: 'dueA', performedByLabel: 'María' });
    expect(w.state.links).toHaveLength(4);
  });
});
