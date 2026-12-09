/**
 * T3310 (022, Bloque F, #34): rojos del nucleo transaccional de envio. Carrera en el limite diario y de pendientes (EDGE-022-006), cupo derivado por fusiones (EDGE-022-007), operador elegido por el
 * servidor SIN guardar identidad de operador (REQ-SUG22-003, INV-022-008) y suggestion sin IA: grupo propio `Otro` / `UNCLASSIFIED` (INV-022-006, driver fake; sin reintento, decision 3).
 *
 * @implements REQ-SUG22-003, REQ-SUG22-008, REQ-SUG22-009, INV-022-006, INV-022-008, EDGE-022-006, EDGE-022-007
 */
import { describe, expect, it } from 'vitest';
import { submitSuggestionCore, SuggestionQuotaError } from '../../../src/application/use-cases/suggestion-core.ts';
import { createHarness } from '../../fixtures/application-harness.ts';
import { ELENA, REFERENCE_NOW, REFERENCE_TODAY, identityState } from '../../fixtures/identity-fixtures.ts';

const OPS = [
  { id: 'op-1', name: 'Mara', message: 'Hola, soy Mara', photoObjectId: null, position: 0, active: true, createdAt: REFERENCE_NOW },
  { id: 'op-2', name: 'Pancho', message: 'Hola, soy Pancho', photoObjectId: null, position: 1, active: false, createdAt: REFERENCE_NOW },
];

async function setup() {
  const h = createHarness(identityState());
  h.clock.setClock(REFERENCE_TODAY, REFERENCE_NOW);
  await h.uow.runInTransaction(async (r) => {
    for (const o of OPS) await r.suggestionOperators.insert(o);
  });
  let n = 0;
  const base = { userId: ELENA, now: REFERENCE_NOW, day: REFERENCE_TODAY, dailyLimit: 2, pendingCap: 5, newId: () => `id-${++n}`, random: 0.3 };
  return { h, base };
}

describe('T3310 envio: cupos transaccionales [REQ-SUG22-008, EDGE-022-006]', () => {
  it('guarda el texto en un grupo propio Otro/UNCLASSIFIED/Pending Review y devuelve el operador activo del servidor (sin IA)', async () => {
    const { h, base } = await setup();
    const out = await submitSuggestionCore(h.uow, { ...base, text: 'Quiero recordatorios' });
    expect(out.operator).toEqual({ id: 'op-1', name: 'Mara', message: 'Hola, soy Mara', photoObjectId: null });
    expect([out.dailyRemaining, out.pendingRemaining]).toEqual([1, 4]);
    const snap = h.uow.snapshot();
    expect(snap.suggestions).toHaveLength(1);
    expect(snap.suggestions?.[0]).toMatchObject({ userId: ELENA, body: 'Quiero recordatorios', createdAt: REFERENCE_NOW });
    expect(snap.suggestionGroups?.[0]).toMatchObject({ status: 'Pending Review', category: 'Otro', classificationStatus: 'UNCLASSIFIED', mergedInto: null, publicTitle: null, embedding: null });
  });
  it('[INV-022-008] la BD no guarda identidad de operador: la sugerencia y su grupo no referencian al personaje mostrado', async () => {
    const { h, base } = await setup();
    await submitSuggestionCore(h.uow, { ...base, text: 'x' });
    const snap = h.uow.snapshot();
    expect(JSON.stringify(snap.suggestions)).not.toMatch(/op-1|Mara|operator/i);
    expect(JSON.stringify(snap.suggestionGroups)).not.toMatch(/op-1|Mara|operator/i);
  });
  it('el tercer envio del dia es ERR-SUG-DAILY-LIMIT (429) y no deja filas; el dia siguiente Bogota vuelve a contar desde cero', async () => {
    const { h, base } = await setup();
    await submitSuggestionCore(h.uow, { ...base, text: 'uno' });
    await submitSuggestionCore(h.uow, { ...base, text: 'dos' });
    await expect(submitSuggestionCore(h.uow, { ...base, text: 'tres' })).rejects.toMatchObject({ code: 'ERR-SUG-DAILY-LIMIT' });
    expect(h.uow.snapshot().suggestions).toHaveLength(2);
    const next = await submitSuggestionCore(h.uow, { ...base, text: 'manana', now: '2026-12-08T05:00:00.000Z', day: '2026-12-08' });
    expect(next.dailyRemaining).toBe(1);
  });
  it('un envio a las 04:59Z (23:59 Bogota del dia previo) cuenta en el dia previo, no en el siguiente', async () => {
    const { h, base } = await setup();
    await submitSuggestionCore(h.uow, { ...base, text: 'tarde', now: '2026-12-08T04:59:59.000Z', day: '2026-12-07' });
    const next = await submitSuggestionCore(h.uow, { ...base, text: 'madrugada', now: '2026-12-08T05:00:00.000Z', day: '2026-12-08' });
    expect(next.dailyRemaining).toBe(1);
  });
  it('con 5 pendientes el siguiente es ERR-SUG-PENDING-CAP aunque quede cupo diario', async () => {
    const { h, base } = await setup();
    for (let i = 0; i < 5; i += 1) await submitSuggestionCore(h.uow, { ...base, text: `s${i}`, day: `2026-11-0${i + 1}`, now: `2026-11-0${i + 1}T15:00:00.000Z` });
    await expect(submitSuggestionCore(h.uow, { ...base, text: 'seis' })).rejects.toMatchObject({ code: 'ERR-SUG-PENDING-CAP' });
    expect(h.uow.snapshot().suggestions).toHaveLength(5);
  });
  it('[EDGE-022-006] carrera: 6 envios simultaneos del mismo usuario con limite 2 guardan exactamente 2 y el resto es DAILY-LIMIT', async () => {
    const { h, base } = await setup();
    const results = await Promise.allSettled(Array.from({ length: 6 }, (_, i) => submitSuggestionCore(h.uow, { ...base, text: `c${i}` })));
    expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(2);
    const rejected = results.filter((x): x is PromiseRejectedResult => x.status === 'rejected');
    expect(rejected).toHaveLength(4);
    for (const x of rejected) expect(x.reason).toBeInstanceOf(SuggestionQuotaError);
    expect(h.uow.snapshot().suggestions).toHaveLength(2);
  });
  it('[EDGE-022-006] carrera en el tope de pendientes: con 4 pendientes y cupo diario holgado, 3 simultaneos guardan solo 1', async () => {
    const { h, base } = await setup();
    for (let i = 0; i < 4; i += 1) await submitSuggestionCore(h.uow, { ...base, text: `s${i}`, day: `2026-11-0${i + 1}`, now: `2026-11-0${i + 1}T15:00:00.000Z` });
    const results = await Promise.allSettled([1, 2, 3].map((i) => submitSuggestionCore(h.uow, { ...base, text: `p${i}`, dailyLimit: 10 })));
    expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(h.uow.snapshot().suggestions).toHaveLength(5);
  });
  it('[EDGE-022-007] fusionar los grupos del usuario en un destino Planned libera el cupo; sin operador activo el envio falla cerrado sin guardar', async () => {
    const { h, base } = await setup();
    for (let i = 0; i < 5; i += 1) await submitSuggestionCore(h.uow, { ...base, text: `s${i}`, day: `2026-11-0${i + 1}`, now: `2026-11-0${i + 1}T15:00:00.000Z` });
    await h.uow.runInTransaction(async (r) => {
      const groups = await r.suggestionGroups.findMany(await r.suggestions.groupIdsOfUser(ELENA));
      const [target, ...rest] = groups;
      await r.suggestionGroups.update({ ...target!, status: 'Planned' });
      for (const x of rest) await r.suggestionGroups.update({ ...x, status: 'Duplicate / Grouped', mergedInto: target!.id });
    });
    const ok = await submitSuggestionCore(h.uow, { ...base, text: 'libre' });
    expect(ok.pendingRemaining).toBe(4); // las 5 anteriores cuelgan de un destino Planned (0 pendientes); la nueva es la unica pendiente
  });
  it('sin ningun operador activo no se guarda nada (invariante >= 1 activo)', async () => {
    const h = createHarness(identityState());
    await expect(submitSuggestionCore(h.uow, { userId: ELENA, text: 'x', now: REFERENCE_NOW, day: REFERENCE_TODAY, dailyLimit: 2, pendingCap: 5, newId: () => 'z', random: 0.1 })).rejects.toMatchObject({ code: 'ERR-SUG-INVALID' });
    expect(h.uow.snapshot().suggestions ?? []).toHaveLength(0);
  });
});
