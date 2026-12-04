/**
 * T2815 [REQ-CLI20-004][INV-020-005][EDGE-020-006][NFR-020-003] invitar por correo en el Tipi (`inviteMember`): mismo `202` y mismo trabajo en
 * los puertos de resolución y almacenamiento exista o no la cuenta, sea o no elegible; 422 sin reflejar el valor; el correo no se guarda ni se audita.
 */
import { describe, expect, it } from 'vitest';
import { DomainError } from '../../src/generated/index.ts';
import { InviteMemberUseCase } from '../../src/application/use-cases/household-use-cases.ts';
import { InviteCoOwnerUseCase } from '../../src/application/use-cases/co-ownership-use-cases.ts';
import { ListSentCoOwnerInvitationsUseCase } from '../../src/application/use-cases/invitations-sent-use-cases.ts';
import { ListMyOwnerRequestsUseCase } from '../../src/application/use-cases/owner-request-use-cases.ts';
import { ANDRES, ARGOS, CARLOS, HOUSEHOLD, LUCIA, MARIA, canonicalState, createHarness } from '../fixtures/application-harness.ts';

const H = HOUSEHOLD.id;
const SECRET = 'lucia.secreta@correo.test';

function stateWithEmails() {
  const state = canonicalState();
  const verifiedAt = '2026-01-01T00:00:00.000Z';
  state.users = state.users.map((u) => {
    if (u.id === LUCIA) return { ...u, email: SECRET, emailVerifiedAt: verifiedAt };
    if (u.id === MARIA) return { ...u, email: 'maria@correo.test', emailVerifiedAt: verifiedAt };
    if (u.id === CARLOS) return { ...u, email: 'carlos@correo.test' }; // sin verificar
    return u;
  });
  return state;
}

/** Cuenta las llamadas a los puertos de resolución y almacenamiento de la invitación (sin households.* ni users.listByIds: lo usa solo la emisión aparte del aviso genérico, que existe únicamente con destino real, igual que en la invitación por username). */
async function run(email: string, role: string = 'READER') {
  const harness = createHarness(stateWithEmails());
  const calls: string[] = [];
  const spy = <T extends object>(name: string, repo: T): T => new Proxy(repo, { get: (t, p, r) => { const v = Reflect.get(t, p, r); return typeof v === 'function' ? (...a: unknown[]) => { calls.push(`${name}.${String(p)}`); return v.apply(t, a); } : v; } });
  const deps = { ...harness.deps, uow: { runInTransaction: <R>(fn: (r: never) => Promise<R>) => harness.deps.uow.runInTransaction((r) => fn({ ...r, users: spy('users', r.users), invitations: spy('invitations', r.invitations), households: spy('households', r.households) } as never)) } } as typeof harness.deps;
  let outcome: unknown;
  try {
    outcome = await new InviteMemberUseCase(deps).execute(ANDRES, H, { email, role });
  } catch (error) {
    outcome = error instanceof DomainError ? { code: error.code, message: error.message } : error;
  }
  const audits = JSON.stringify(await harness.uow.runInTransaction(async (r) => (r as unknown as { auditLog?: unknown }).auditLog ?? null));
  return { outcome, calls: calls.filter((c) => !c.startsWith('households.') && c !== 'users.listByIds'), harness, audits };
}

describe('T2815 invitar por correo al Tipi (REQ-CLI20-004, INV-020-005)', () => {
  it('[INV-020-005] cuenta existe, no existe, ya miembro, sin verificar y duplicado: mismo 202 y mismas llamadas a los puertos', async () => {
    const exists = await run(SECRET);
    const none = await run('nadie@correo.test');
    const member = await run('maria@correo.test'); // ya miembro ACTIVE de Casa Vallejo
    const unverified = await run('carlos@correo.test');
    const upper = await run(`  ${SECRET.toUpperCase()} `); // se normaliza (trim, minúsculas)
    for (const r of [exists, none, member, unverified, upper]) expect(r.outcome).toEqual({ received: true });
    for (const r of [none, member, unverified, upper]) expect(r.calls).toEqual(exists.calls);
  });

  it('[REQ-CLI20-004] con cuenta elegible se crea la invitación real (con id de la cuenta); sin ella, una inerte; el correo no se guarda en ninguna', async () => {
    const real = await run(SECRET);
    const inert = await run('nadie@correo.test');
    const inv = (h: Awaited<ReturnType<typeof run>>) => h.harness.uow.runInTransaction((r) => r.invitations.listByHousehold(H));
    const realRows = (await inv(real)).filter((i) => i.inviteeUsername.startsWith('por correo'));
    const inertRows = (await inv(inert)).filter((i) => i.inviteeUsername.startsWith('por correo'));
    expect([realRows.length, realRows[0]!.inviteeUserId, inertRows.length, inertRows[0]!.inviteeUserId]).toEqual([1, LUCIA, 1, null]);
    for (const row of [...realRows, ...inertRows]) expect(JSON.stringify(row)).not.toMatch(/@|correo\.test|lucia/i);
  });

  it('[EDGE-020-006] [NFR-020-003] correo inválido o cuerpo mixto: 422 sin reflejar el valor', async () => {
    for (const bad of ['sin-arroba', 'a@b', 'x'.repeat(260) + '@c.co']) {
      const r = await run(bad);
      expect((r.outcome as { code: string }).code).toBe('ERR-SCHEMA-VALIDATION-FAILED');
      expect(JSON.stringify(r.outcome)).not.toContain(bad);
    }
    const harness = createHarness(stateWithEmails());
    const mixed = await new InviteMemberUseCase(harness.deps).execute(ANDRES, H, { email: SECRET, username: 'lucia.r', role: 'READER' }).catch((e: DomainError) => e.code);
    expect(mixed).toBe('ERR-SCHEMA-VALIDATION-FAILED');
  });
});

describe('T2815 invitar a co-propietario por correo (REQ-CLI20-004, INV-020-005)', () => {
  const invite = async (email: string) => {
    const harness = createHarness(stateWithEmails());
    try {
      return { out: await new InviteCoOwnerUseCase(harness.deps).execute(ANDRES, ARGOS.id, { email }), harness };
    } catch (error) {
      return { out: error instanceof DomainError ? error.code : error, harness };
    }
  };
  it('[INV-020-005] cuenta que existe, que no existe y titular ya existente dan la misma respuesta (sin ERR-OWN12-ALREADY-OWNER)', async () => {
    const results = await Promise.all([invite(SECRET), invite('nadie@correo.test'), invite('carlos@correo.test')]);
    expect(results.map((r) => r.out)).toEqual(Array(3).fill({ status: 'RECEIVED' }));
  });
});

/** T2821 (trinity MEDIA): por correo, elegible e inelegible se ven IGUAL para el invitador (nunca el username real de la cuenta). */
describe('T2821 invitación por correo: vista idéntica elegible/inelegible (sin oráculo correo→username)', () => {
  const LABEL = /^por correo [0-9a-f]{8}$/;
  it('[INV-020-005] «Invitaciones enviadas» (1 propietario): la fila real INVITED muestra la etiqueta, no el username', async () => {
    const views: Array<{ username: string | null; status: string }[]> = [];
    for (const email of [SECRET, 'nadie@correo.test']) {
      const harness = createHarness(stateWithEmails());
      await new InviteCoOwnerUseCase(harness.deps).execute(ANDRES, ARGOS.id, { email });
      views.push(await new ListSentCoOwnerInvitationsUseCase(harness.deps).execute(ANDRES, ARGOS.id));
    }
    for (const v of views) {
      expect(v).toHaveLength(1);
      expect(v[0]!.status).toBe('INVITED');
      expect(v[0]!.username).toMatch(LABEL);
    }
    expect(JSON.stringify(views)).not.toContain('lucia');
  });
  it('[INV-020-005] solicitudes con 2 o más propietarios: elegible e inelegible muestran la misma etiqueta de destino', async () => {
    const targets: Array<string | null | undefined> = [];
    for (const email of [SECRET, 'nadie@correo.test']) {
      const harness = createHarness(stateWithEmails());
      await harness.uow.runInTransaction(async (r) => {
        await r.coOwners.insert({ id: 'co-t2821', petId: ARGOS.id, userId: CARLOS, userPseudonym: null, status: 'ACTIVE', invitedByUserId: null, invitedAt: '2026-01-01T00:00:00.000Z', expiresAt: '2026-01-01T00:00:00.000Z', joinedAt: '2026-01-01T00:00:00.000Z', leftAt: null, promotionKind: null, promotionNoticeAckAt: null, version: 1 });
      });
      await new InviteCoOwnerUseCase(harness.deps).execute(ANDRES, ARGOS.id, { email });
      const list = await new ListMyOwnerRequestsUseCase(harness.deps).execute(ANDRES);
      targets.push((list[0] as { targetUsername?: string | null }).targetUsername);
    }
    expect(targets[0]).toMatch(LABEL);
    expect(targets[1]).toMatch(LABEL);
  });
});
