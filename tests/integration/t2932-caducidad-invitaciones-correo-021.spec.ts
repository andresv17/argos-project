import { afterEach, describe, expect, it, vi } from 'vitest';
import { purgeEmailInvitations, runMaintenance } from '../../src/application/use-cases/maintenance-use-cases.ts';
import { InviteMemberUseCase, RespondInvitationUseCase } from '../../src/application/use-cases/household-use-cases.ts';
import type { InvitationRecord } from '../../src/application/ports/repositories.port.ts';
import { DomainError } from '../../src/generated/index.ts';
import { ANDRES, CARLOS, ENGINE_FACTORIES, LUCIA, MARIA, type Engine012 } from '../fixtures/co-ownership-012.ts';
import { HOUSEHOLD, canonicalState, createHarness } from '../fixtures/application-harness.ts';

/**
 * T2932 (021, Bloque B, D2; D-A) pruebas ROJAS de la caducidad de 30 dias de las invitaciones de hogar POR CORREO (`inviteChannel = EMAIL`) sin aceptar, con cuenta resuelta o no:
 * borrado duro e inclusivo a 30 d exactos (no a 29 d 23 h); no toca estados terminales ni el canal USERNAME aunque su texto imite la etiqueta `por correo ...`; idempotente; la notificacion de la
 * fila caducada se resuelve (no queda accionable); aceptar tras caducar = invitacion inexistente; reinvitar da el mismo 202 con y sin cuenta; sin correo ni hash en logs ni en el resultado.
 * Memoria y SQLite siempre; PostgreSQL solo con `TEST_DATABASE_URL` (omitida: no cuenta como verde local).
 *
 * @implements REQ-CAD21-001, REQ-CAD21-002, REQ-CAD21-003, REQ-CAD21-004, INV-021-002, EDGE-021-001, EDGE-021-002, EDGE-021-014
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
  vi.restoreAllMocks();
});

const DAY = 86_400_000;
const T0 = '2026-03-01T00:00:00.000Z';
const at = (ms: number): string => new Date(Date.parse(T0) + ms).toISOString();
const ID = (n: number): string => `93000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const H = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01';
const label = (n: number): string => `por correo ${String(n).padStart(8, '0')}`;

const invitation = (n: number, over: Partial<InvitationRecord> = {}): InvitationRecord => ({
  invitationId: ID(n),
  householdId: H,
  inviteeUsername: label(n),
  inviteeUserId: null,
  roleOnJoin: 'READER',
  invitedByUserId: ANDRES,
  status: 'INVITED',
  createdAt: T0,
  respondedAt: null,
  inviteChannel: 'EMAIL',
  ...over,
});

async function seed(e: Engine012): Promise<void> {
  await e.run(async (r) => {
    await r.invitations.save(invitation(1, { inviteeUserId: LUCIA })); // por correo con cuenta resuelta
    await r.invitations.save(invitation(2)); // por correo inerte (sin cuenta)
    await r.invitations.save(invitation(3, { inviteChannel: 'USERNAME', inviteeUsername: label(3), inviteeUserId: CARLOS })); // canal USERNAME cuyo texto imita la etiqueta (EDGE-021-014)
    await r.invitations.save(invitation(4, { inviteChannel: 'USERNAME', inviteeUsername: 'ana.sin.cuenta' })); // por username inerte
    await r.invitations.save(invitation(5, { status: 'ACCEPTED', respondedAt: T0, inviteeUserId: MARIA })); // EMAIL terminal: no se toca
    await r.invitations.save(invitation(6, { status: 'DECLINED', respondedAt: T0 }));
    await r.invitations.save(invitation(7, { status: 'CANCELLED', respondedAt: T0 }));
  });
}
const ids = (e: Engine012): Promise<string[]> => e.run(async (r) => (await r.invitations.listByHousehold(H)).map((i) => i.invitationId).filter((id) => id.startsWith('93')).sort()); // la fila canonica de Carlos (USERNAME) no es de esta prueba

for (const factory of ENGINE_FACTORIES) {
  describe.skipIf(!factory.enabled)(`T2932 caducidad de invitaciones de hogar por correo (${factory.name})`, { timeout: 60_000 }, () => {
    it('[REQ-CAD21-001][REQ-CAD21-002] a 29 d 23 h no se borra nada; a 30 d exactos (inclusivo) se borran las dos EMAIL INVITED, con cuenta o sin ella; el resto queda', async () => {
      engine = await factory.make();
      await seed(engine);
      engine.setNow(at(30 * DAY - 3_600_000));
      expect((await purgeEmailInvitations(engine.deps)).invitationsPurged).toBe(0);
      expect(await ids(engine)).toEqual([1, 2, 3, 4, 5, 6, 7].map(ID));
      engine.setNow(at(30 * DAY));
      expect((await purgeEmailInvitations(engine.deps)).invitationsPurged).toBe(2);
      expect(await ids(engine)).toEqual([3, 4, 5, 6, 7].map(ID));
    });

    it('[EDGE-021-014] el discriminador es el campo inviteChannel, no el texto: la fila USERNAME con etiqueta imitada sobrevive a 400 d; y es idempotente', async () => {
      engine = await factory.make();
      await seed(engine);
      engine.setNow(at(400 * DAY));
      const first = await purgeEmailInvitations(engine.deps);
      const second = await purgeEmailInvitations(engine.deps);
      expect([first.invitationsPurged, second.invitationsPurged]).toEqual([2, 0]);
      const left = (await engine.run((r) => r.invitations.listByHousehold(H))).filter((i) => i.invitationId.startsWith('93'));
      expect(left.find((i) => i.invitationId === ID(3))?.inviteChannel).toBe('USERNAME');
      expect(left.find((i) => i.invitationId === ID(5))?.inviteChannel).toBe('EMAIL');
      expect(left.map((i) => i.invitationId).sort()).toEqual([3, 4, 5, 6, 7].map(ID));
    });

    it('[EDGE-021-002] aceptar tras caducar es igual a una invitacion inexistente; la notificacion de cada fila caducada se resuelve; las demas no', async () => {
      engine = await factory.make();
      await seed(engine);
      engine.setNow(at(31 * DAY));
      const resolved: string[] = [];
      const uow = engine.deps.uow;
      const deps = {
        ...engine.deps,
        uow: { ...uow, runInTransaction: <R>(fn: (r: never) => Promise<R>, o?: never) => uow.runInTransaction((r) => fn({ ...r, notifications: { ...r.notifications, resolveBySource: async (id: string, now: string) => (resolved.push(id), r.notifications.resolveBySource(id, now)) } } as never), o) },
      };
      await purgeEmailInvitations(deps as never);
      expect(resolved.sort()).toEqual([ID(1), ID(2)]);
      const outcome = (): Promise<string> =>
        new RespondInvitationUseCase(engine!.deps).execute(LUCIA, H, 'ACCEPT').then(
          () => 'ok',
          (e: DomainError) => e.code,
        );
      const expired = await outcome();
      const never = await new RespondInvitationUseCase(engine.deps).execute(ANDRES, H, 'ACCEPT').then(
        () => 'ok',
        (e: DomainError) => e.code,
      );
      expect([expired, never]).toEqual(['ERR-HOUSE-INVITATION-NOT-FOUND', 'ERR-HOUSE-INVITATION-NOT-FOUND']);
    });

    it('[REQ-CAD21-004][INV-021-002] el resultado solo trae numeros y ningun log contiene la etiqueta, un correo o un id', async () => {
      engine = await factory.make();
      await seed(engine);
      engine.setNow(at(31 * DAY));
      const spies = (['log', 'info', 'warn', 'error'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
      const logged: unknown[] = [];
      const structuredLog = { info: (...a: unknown[]) => logged.push(a), warn: (...a: unknown[]) => logged.push(a), error: (...a: unknown[]) => logged.push(a) };
      const result = await purgeEmailInvitations({ ...engine.deps, structuredLog } as never);
      const text = JSON.stringify([result, logged, spies.map((s) => s.mock.calls)]);
      expect(Object.values(result).every((v) => typeof v === 'number')).toBe(true);
      expect(text).not.toMatch(/por correo|@|correo\.test|93000000-0000/);
    });

    it('[REQ-CAD21-001] runMaintenance incluye el barrido (a +31 d desaparecen las filas EMAIL INVITED)', async () => {
      engine = await factory.make();
      await seed(engine);
      engine.setNow(at(31 * DAY));
      await runMaintenance(engine.deps);
      expect(await ids(engine)).toEqual([3, 4, 5, 6, 7].map(ID));
    });
  });
}

describe('T2932 reinvitar tras la caducidad (EDGE-021-001): mismo 202 y misma secuencia de lecturas/escrituras con y sin cuenta', () => {
  const SECRET = 'lucia.secreta@correo.test';
  async function reinvite(email: string) {
    const state = canonicalState();
    state.users = state.users.map((u) => (u.id === LUCIA ? { ...u, email: SECRET, emailVerifiedAt: '2026-01-01T00:00:00.000Z' } : u));
    state.invitations = [
      ...state.invitations,
      { ...invitation(1, { inviteeUserId: LUCIA }), householdId: HOUSEHOLD.id },
      { ...invitation(2), householdId: HOUSEHOLD.id },
    ];
    const harness = createHarness(state);
    harness.clock.setClock(at(31 * DAY).slice(0, 10), at(31 * DAY));
    expect((await purgeEmailInvitations(harness.deps)).invitationsPurged).toBe(2);
    const calls: string[] = [];
    const spy = <T extends object>(name: string, repo: T): T =>
      new Proxy(repo, { get: (t, p, rcv) => { const v = Reflect.get(t, p, rcv); return typeof v === 'function' ? (...a: unknown[]) => (calls.push(`${name}.${String(p)}`), v.apply(t, a)) : v; } });
    const deps = { ...harness.deps, uow: { runInTransaction: <R>(fn: (r: never) => Promise<R>) => harness.deps.uow.runInTransaction((r) => fn({ ...r, users: spy('users', r.users), invitations: spy('invitations', r.invitations) } as never)) } };
    const outcome = await new InviteMemberUseCase(deps as never).execute(ANDRES, HOUSEHOLD.id, { email, role: 'READER' });
    return { outcome, calls: calls.filter((c) => c !== 'users.listByIds') }; // el aviso aparte (users.listByIds) existe solo con destino real, igual que en t2815
  }
  it('[EDGE-021-001][REQ-CAD21-003] reinvitar a un correo con cuenta y a otro sin cuenta devuelve 202 {received:true} y las mismas llamadas a los puertos', async () => {
    const withAccount = await reinvite(SECRET);
    const without = await reinvite('nadie@correo.test');
    expect([withAccount.outcome, without.outcome]).toEqual([{ received: true }, { received: true }]);
    expect(without.calls).toEqual(withAccount.calls);
  });
});
