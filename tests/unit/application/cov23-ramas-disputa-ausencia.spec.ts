import { afterEach, describe, expect, it } from 'vitest';
import { OpenAbsenceDisputeUseCase, RespondAbsenceDisputeUseCase } from '../../../src/application/use-cases/absence-dispute-use-cases.ts';
import type { OwnerRequestRecord } from '../../../src/application/ports/co-ownership.port.ts';
import type { RepositorySet } from '../../../src/application/ports/repositories.port.ts';
import { ANDRES, CARLOS, ENGINE_FACTORIES, MARIA, PET, allRequestRows, codeOf, makeCoOwners, unshare, type Engine012 } from '../../fixtures/co-ownership-012.ts';

/**
 * COV23 (Feature 023, cierre de cobertura de ramas, `/keymaker`): ramas de `absence-dispute-use-cases.ts` que las suites 012/015 no ejercen: cooldown de 90 días y cada condición que lo desactiva,
 * tope de disputas abiertas por usuario, parámetro de plataforma ausente, entrada no objeto en la respuesta y carreras (la disputa desaparece o el UPDATE de respuesta afecta 0 filas).
 * Memoria y SQLite comparten el escenario de 012; los oráculos son códigos de error exactos y filas persistidas.
 *
 * @implements REQ-OWN12-009, REQ-OWN12-011, INV-OWN12-004, SC-012-091, SC-012-102
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});

const DAY = 86_400_000;
const B = '2027-01-01T00:00:00.000Z';
const at = (days: number): string => new Date(Date.parse(B) + days * DAY).toISOString();
const NOW = at(30);
const ID = (n: number): string => `93000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const record = (id: string, over: Partial<OwnerRequestRecord> = {}): OwnerRequestRecord => ({
  id, action: 'INVITE_CO_OWNER', petId: PET, petVersion: 1, requesterUserId: ANDRES, requesterPseudonym: null, targetUserId: null, targetUsernameSealed: null, targetResponse: null, triggerRequestIds: null,
  status: 'EXPIRED', approverSet: [MARIA], approvals: [], rejectedBy: null, rejectedByPseudonym: null, message: null, createdAt: B, expiresAt: at(7), decidedAt: at(7), staleReason: null, disputeReason: null,
  chipLast4: null, chipHmac: null, frozenUntil: null, freezeExtendedAt: null, slaDueAt: null, escalatedAt: null, resolvedAt: null, resolution: null, mootReason: null, resolvedByUserId: null, secondApproverUserId: null,
  executesAfter: null, version: 1, ...over,
});

async function scenario(e: Engine012, extra: readonly OwnerRequestRecord[] = []): Promise<void> {
  await unshare(e.deps);
  await makeCoOwners(e, [MARIA]);
  await e.run(async (r) => {
    await r.ownerRequests.insert(record(ID(1)));
    await r.ownerRequests.insert(record(ID(2), { action: 'TRANSFER_PRINCIPAL', createdAt: at(7), expiresAt: at(14), decidedAt: at(14) }));
    for (const row of extra) await r.ownerRequests.insert(row);
  });
  e.setNow(NOW);
}
const open = (e: Engine012) => new OpenAbsenceDisputeUseCase(e.deps).execute(ANDRES, PET, { targetUserId: MARIA, disputeReason: 'CO_OWNER_ABSENT_OR_BLOCKING' });
const memory = ENGINE_FACTORIES[0]!;

/** Disputa previa ya resuelta con REJECT sobre la misma ancla (ANDRES contra MARIA en PET, hace 10 días). */
const rejected = (id: string, over: Partial<OwnerRequestRecord> = {}): OwnerRequestRecord =>
  record(id, { action: 'CHIP_DISPUTE', status: 'RESOLVED', targetUserId: MARIA, disputeReason: 'CO_OWNER_ABSENT_OR_BLOCKING', resolution: 'REJECT', resolvedAt: at(20), createdAt: at(1), ...over });

describe('COV23 disputa por ausencia: ramas de cooldown, tope y carreras (023)', () => {
  it('[SC-012-091] un REJECT de /admin de hace 10 días sobre la misma ancla activa el cooldown: ERR-CHP12-DISPUTE-COOLDOWN y no se crea disputa', async () => {
    engine = await memory.make();
    await scenario(engine, [rejected(ID(3))]);
    expect(await codeOf(open(engine))).toBe('ERR-CHP12-DISPUTE-COOLDOWN');
    expect((await allRequestRows(engine)).filter((r) => r['action'] === 'CHIP_DISPUTE' && r['status'] === 'UNDER_REVIEW')).toEqual([]);
  });

  it.each([
    ['otra mascota', { petId: 'otra-mascota' }],
    ['otro target', { targetUserId: CARLOS }],
    ['resolución distinta de REJECT', { resolution: 'EXECUTE' as const }],
    ['cierre sin efecto (mootReason)', { mootReason: 'TARGET_LEFT' as const }],
    ['sin fecha de resolución', { resolvedAt: null }],
    ['REJECT anterior a la ventana de 90 días', { resolvedAt: at(-100) }],
    ['otra acción distinta de CHIP_DISPUTE', { action: 'DELETE_PET' as const }],
  ] as const)('[SC-012-091] una disputa previa que difiere en %s NO activa el cooldown y la nueva se abre', async (_name, over) => {
    engine = await memory.make();
    await scenario(engine, [rejected(ID(3), over as Partial<OwnerRequestRecord>)]);
    expect(await open(engine)).toMatchObject({ status: 'UNDER_REVIEW', frozenUntil: at(60) });
    expect((await allRequestRows(engine)).filter((r) => r['status'] === 'UNDER_REVIEW' && r['action'] === 'CHIP_DISPUTE')).toHaveLength(1);
  });

  it('[REQ-CHP12-004] con 3 disputas abiertas del solicitante en otras mascotas se rechaza con ERR-CHP12-DISPUTE-LIMIT; con 2 aún se abre', async () => {
    const open3 = (n: number): OwnerRequestRecord[] => Array.from({ length: n }, (_v, i) => record(ID(10 + i), { action: 'CHIP_DISPUTE', status: 'UNDER_REVIEW', petId: `mascota-${i}`, targetUserId: `target-${i}`, disputeReason: 'CO_OWNER_ABSENT_OR_BLOCKING' }));
    engine = await memory.make();
    await scenario(engine, open3(3));
    expect(await codeOf(open(engine))).toBe('ERR-CHP12-DISPUTE-LIMIT');
    await engine.dispose();
    engine = await memory.make();
    await scenario(engine, open3(2));
    expect(await codeOf(open(engine))).toBe('OK');
  });

  it('[REQ-ADM15-001] con puerto de parametros rige el umbral de plataforma (se consulta la clave de inactividad); sin puerto rige el defecto de 30 dias', async () => {
    engine = await memory.make();
    await scenario(engine);
    const asked: string[] = [];
    const withPort = { ...engine.deps, platformParameters: { getInt: async (key: string) => (asked.push(key), 30) } } as unknown as typeof engine.deps;
    expect(await new OpenAbsenceDisputeUseCase(withPort).execute(ANDRES, PET, { targetUserId: MARIA, disputeReason: 'CO_OWNER_ABSENT_OR_BLOCKING' })).toMatchObject({ status: 'UNDER_REVIEW' });
    expect(asked).toEqual(['care.absence_min_inactive_days']); // se lee UNA vez, antes de la transaccion
    await engine.dispose();
    engine = await memory.make();
    await scenario(engine);
    expect(engine.deps.platformParameters).toBeUndefined(); // el arnes no lo conecta: este es el caso por defecto
    expect(await open(engine)).toMatchObject({ status: 'UNDER_REVIEW' });
  });

  it('[INV-OWN12-004] si la mascota desaparece entre autorizar y tomar el candado (carrera con el borrado) abrir y responder dan el mismo 404 uniforme y no escriben', async () => {
    engine = await memory.make();
    await scenario(engine);
    await open(engine);
    const wrap = (r: RepositorySet): RepositorySet => ({ ...r, pets: new Proxy(r.pets as object, { get: (t, p, rc) => {
      const v = Reflect.get(t, p, rc) as unknown;
      if (typeof v !== 'function') return v;
      return p === 'findOwnershipForUpdate' ? async () => null : (v as (...a: unknown[]) => unknown).bind(t);
    } }) as RepositorySet['pets'] });
    const gone = { ...engine.deps, uow: { ...engine.deps.uow, runInTransaction: (work: (r: RepositorySet) => Promise<unknown>, options?: unknown) => (engine!.deps.uow.runInTransaction as (w: unknown, o?: unknown) => Promise<unknown>)((r: RepositorySet) => work(wrap(r)), options) } } as typeof engine.deps;
    expect(await codeOf(new OpenAbsenceDisputeUseCase(gone).execute(ANDRES, PET, { targetUserId: MARIA, disputeReason: 'CO_OWNER_ABSENT_OR_BLOCKING' }))).toBe('ERR-PET-NOT-FOUND');
    expect(await codeOf(new RespondAbsenceDisputeUseCase(gone).execute(MARIA, PET, { response: 'hola' }))).toBe('ERR-PET-NOT-FOUND');
    expect((await allRequestRows(engine)).find((r) => r['action'] === 'CHIP_DISPUTE')!['targetResponse']).toBeNull();
  });

  describe('respuesta del target', () => {
    const respond = (e: Engine012, actor: string, input: unknown, deps = e.deps) => new RespondAbsenceDisputeUseCase(deps).execute(actor, PET, input);

    it('[SC-012-102] una entrada que no es un objeto, sin campo response o con response no textual es ERR-SCHEMA-VALIDATION-FAILED', async () => {
      engine = await memory.make();
      await scenario(engine);
      await open(engine);
      for (const bad of [null, 'texto', 42, {}, { response: 7 }]) expect(await codeOf(respond(engine, MARIA, bad))).toBe('ERR-SCHEMA-VALIDATION-FAILED');
      expect((await allRequestRows(engine)).find((r) => r['action'] === 'CHIP_DISPUTE')!['targetResponse']).toBeNull();
    });

    it('[SC-012-102] la respuesta se normaliza a NFC antes de guardarla', async () => {
      engine = await memory.make();
      await scenario(engine);
      await open(engine);
      expect(await respond(engine, MARIA, { response: 'café' })).toBe(204);
      expect((await allRequestRows(engine)).find((r) => r['action'] === 'CHIP_DISPUTE')!['targetResponse']).toBe('café');
    });

    it('[SC-012-102] si la disputa desaparece entre las dos lecturas (carrera) la respuesta es ERR-OWN12-STALE', async () => {
      engine = await memory.make();
      await scenario(engine);
      await open(engine);
      let reads = 0;
      const wrap = (r: RepositorySet): RepositorySet => ({ ...r, ownerRequests: new Proxy(r.ownerRequests as object, { get: (t, p, rc) => {
        const v = Reflect.get(t, p, rc) as unknown;
        if (p !== 'listByPet' || typeof v !== 'function') return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
        return async (...a: unknown[]) => { reads += 1; return reads > 1 ? [] : (v as (...x: unknown[]) => Promise<unknown>).apply(t, a); };
      } }) as RepositorySet['ownerRequests'] });
      const raced = { ...engine.deps, uow: { ...engine.deps.uow, runInTransaction: (work: (r: RepositorySet) => Promise<unknown>, options?: unknown) => (engine!.deps.uow.runInTransaction as (w: unknown, o?: unknown) => Promise<unknown>)((r: RepositorySet) => work(wrap(r)), options) } } as typeof engine.deps;
      expect(await codeOf(respond(engine, MARIA, { response: 'estoy aqui' }, raced))).toBe('ERR-OWN12-STALE');
      expect((await allRequestRows(engine)).find((r) => r['action'] === 'CHIP_DISPUTE')!['targetResponse']).toBeNull();
    });

    it('[SC-012-102] si el UPDATE de escritura única afecta 0 filas (otro proceso respondió primero) es ERR-OWN12-STALE y no queda texto', async () => {
      engine = await memory.make();
      await scenario(engine);
      await open(engine);
      const wrap = (r: RepositorySet): RepositorySet => ({ ...r, ownerRequests: new Proxy(r.ownerRequests as object, { get: (t, p, rc) => {
        const v = Reflect.get(t, p, rc) as unknown;
        if (typeof v !== 'function') return v;
        return p === 'update' ? async () => false : (v as (...a: unknown[]) => unknown).bind(t);
      } }) as RepositorySet['ownerRequests'] });
      const zero = { ...engine.deps, uow: { ...engine.deps.uow, runInTransaction: (work: (r: RepositorySet) => Promise<unknown>, options?: unknown) => (engine!.deps.uow.runInTransaction as (w: unknown, o?: unknown) => Promise<unknown>)((r: RepositorySet) => work(wrap(r)), options) } } as typeof engine.deps;
      expect(await codeOf(respond(engine, MARIA, { response: 'hola' }, zero))).toBe('ERR-OWN12-STALE');
      expect((await allRequestRows(engine)).find((r) => r['action'] === 'CHIP_DISPUTE')!['targetResponse']).toBeNull();
    });
  });
});
