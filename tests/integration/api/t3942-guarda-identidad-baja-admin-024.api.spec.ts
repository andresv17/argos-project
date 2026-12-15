import { afterEach, describe, expect, it } from 'vitest';
import { stateHash } from '../../../src/domain/audit/state-hash.ts';
import { addAdmin, bootGov, problem, type Gov } from '../../fixtures/admin-governance-015.ts';

/**
 * T3942 (Feature 024, EDGE-024-026, REQ-USR24-010; remediacion H-2/H-3 del acta /lock Bloque B r2 y H-1 = A de Neo, 2026-12-14): la guarda de la baja administrativa compara por IDENTIDAD
 * (`provider_subject`), no solo por correo; la normalizacion es la del sistema (`trim().toLowerCase()`, sin reglas de alias); un correo ajeno no marca a la cuenta equivocada; y la baja de la
 * cuenta de una persona SUPER_ADMIN delegada deja inactiva su fila de delegado en la misma transaccion.
 */
let g: Gov | null = null;
afterEach(async () => {
  await g?.api.close();
  g = null;
});

const idOf = (h: Gov, username: string): string => (h.api.db.prepare('SELECT id FROM users WHERE username = ?').get(username) as { id: string }).id;
const subOf = (h: Gov, adminId: string): string => h.api.db.prepare('SELECT provider_subject FROM admin_identities WHERE admin_id = ?').pluck().get(adminId) as string;
const linkGoogle = (h: Gov, userId: string, sub: string, email: string | null): void => {
  h.api.db.prepare("INSERT INTO auth_identities (provider, provider_subject, user_id, created_at, email) VALUES ('GOOGLE', ?, ?, '2026-11-01T00:00:00.000Z', ?)").run(sub, userId, email);
};
const deactivate = async (h: Gov, id: string, username: string) => {
  const grant = await h.call(h.root, 'POST', '/api/admin/governance/step-up', { action: 'deactivate_user', targetId: id });
  return h.call(h.root, 'POST', `/api/admin/users/${id}/deactivate`, { stepUpGrantId: (grant.json as { grantId: string }).grantId, confirm: true, confirmUsername: username, reason: 'OWNER_REQUEST' });
};
const delegateStatus = (h: Gov, adminId: string): string => h.api.db.prepare('SELECT status FROM admin_delegates WHERE admin_id = ?').pluck().get(adminId) as string;

describe('T3942 guarda por identidad [EDGE-024-026, REQ-USR24-010]', () => {
  it('H-2: autobaja con correo de cuenta DISTINTO al de la raiz pero con su mismo sub de Google responde 409 ERR-USR24-LAST-SUPER-ADMIN y no deja efectos', async () => {
    g = await bootGov();
    const lucia = idOf(g, 'lucia.r');
    g.api.db.prepare('UPDATE users SET email = ? WHERE id = ?').run('otra.cuenta@example.test', lucia);
    linkGoogle(g, lucia, subOf(g, g.root.adminId), 'otro.google@example.test');
    expect(problem(await deactivate(g, lucia, 'lucia.r'))).toEqual({ status: 409, code: 'ERR-USR24-LAST-SUPER-ADMIN' });
    expect(g.api.db.prepare('SELECT count(*) FROM users WHERE id = ?').pluck().get(lucia)).toBe(1);
    expect(g.api.db.prepare('SELECT count(*) FROM user_existence_trace').pluck().get()).toBe(0);
  });

  it('H-3 (alias Gmail): sin reglas de alias, un correo que solo difiere por puntos del de la raiz NO es la raiz: la baja procede', async () => {
    g = await bootGov();
    const lucia = idOf(g, 'lucia.r');
    const [local, domain] = g.root.email.split('@') as [string, string];
    g.api.db.prepare('UPDATE users SET email = ? WHERE id = ?').run(`${local.replace('.', '')}.x@${domain}`, lucia);
    expect((await deactivate(g, lucia, 'lucia.r')).status).toBe(200);
  });

  it('H-3 (mayusculas y espacios): la normalizacion del sistema (trim + minusculas) si coincide y bloquea la autobaja', async () => {
    g = await bootGov();
    const lucia = idOf(g, 'lucia.r');
    g.api.db.prepare('UPDATE users SET email = ? WHERE id = ?').run(g.root.email.toUpperCase(), lucia);
    expect(problem(await deactivate(g, lucia, 'lucia.r'))).toEqual({ status: 409, code: 'ERR-USR24-LAST-SUPER-ADMIN' });
  });

  it('H-3 (colision users.email / auth_identities.email): el correo de un delegado SUPER que es users.email de la cuenta A pero identidad de Google de la cuenta B NO marca a A: la baja procede y el delegado sigue ACTIVE', async () => {
    g = await bootGov();
    const delegate = await addAdmin(g, 'SUPER_NONROOT', 'sa3');
    const lucia = idOf(g, 'lucia.r');
    const maria = idOf(g, 'maria.v');
    linkGoogle(g, maria, 'sub-ajeno-maria', delegate.email); // B (maria) posee el correo del delegado como identidad de Google
    g.api.db.prepare('UPDATE users SET email = ? WHERE id = ?').run(delegate.email, lucia); // A (lucia) lo tiene como correo local: colision cruzada
    expect((await deactivate(g, lucia, 'lucia.r')).status).toBe(200);
    expect(delegateStatus(g, delegate.adminId)).toBe('ACTIVE'); // no era su cuenta: su rol no se toca
    expect(g.api.db.prepare('SELECT count(*) FROM users WHERE id = ?').pluck().get(maria)).toBe(1);
  });
});

describe('H-1 = A: la baja de la cuenta de una persona SUPER_ADMIN delegada desactiva su fila de delegado [decision de Neo 2026-12-14]', () => {
  it('por correo (users.email = correo del delegado): el delegado queda DISABLED y sus sesiones de administracion se cierran, en la misma transaccion', async () => {
    g = await bootGov();
    const delegate = await addAdmin(g, 'SUPER_NONROOT', 'sa2');
    const lucia = idOf(g, 'lucia.r');
    g.api.db.prepare('UPDATE users SET email = ? WHERE id = ?').run(delegate.email, lucia);
    expect((await deactivate(g, lucia, 'lucia.r')).status).toBe(200);
    expect(delegateStatus(g, delegate.adminId)).toBe('DISABLED');
    expect(g.api.db.prepare('SELECT count(*) FROM admin_sessions WHERE admin_id = ?').pluck().get(delegate.adminId)).toBe(0);
  });

  it('por identidad (mismo sub, correo de cuenta distinto): el delegado queda DISABLED; la raiz sigue activa (nunca cero SUPER_ADMIN)', async () => {
    g = await bootGov();
    const delegate = await addAdmin(g, 'SUPER_NONROOT', 'sa4');
    const lucia = idOf(g, 'lucia.r');
    linkGoogle(g, lucia, subOf(g, delegate.adminId), null);
    expect((await deactivate(g, lucia, 'lucia.r')).status).toBe(200);
    expect(delegateStatus(g, delegate.adminId)).toBe('DISABLED');
    expect(g.api.db.prepare('SELECT count(*) FROM admin_identities WHERE admin_id = ?').pluck().get(g.root.adminId)).toBe(1);
  });

  it('la ultima SUPER_ADMIN sigue bloqueada: la autobaja de la raiz es 409 y no toca ninguna fila de delegado', async () => {
    g = await bootGov();
    const delegate = await addAdmin(g, 'SUPER_NONROOT', 'sa5');
    const lucia = idOf(g, 'lucia.r');
    g.api.db.prepare('UPDATE users SET email = ? WHERE id = ?').run(g.root.email, lucia);
    expect(problem(await deactivate(g, lucia, 'lucia.r'))).toEqual({ status: 409, code: 'ERR-USR24-LAST-SUPER-ADMIN' });
    expect(delegateStatus(g, delegate.adminId)).toBe('ACTIVE');
  });
});

describe('T3944 auditoria ACCOUNT_DELETE: campos minimos y HMAC con clave [REQ-USR24-003, REQ-USR24-009]', () => {
  it('el previousStateHash no es el SHA-256 sin clave ni del perfil completo ni de los campos minimos (no permite verificar una identidad), y la fila no contiene users.id ni username', async () => {
    g = await bootGov();
    const lucia = idOf(g, 'lucia.r');
    const account = g.api.db.prepare('SELECT * FROM users WHERE id = ?').get(lucia) as { created_at: string; username: string };
    expect((await deactivate(g, lucia, 'lucia.r')).status).toBe(200);
    const row = g.api.db.prepare("SELECT * FROM audit_log WHERE mutation_type = 'ACCOUNT_DELETE'").get() as Record<string, string | null>;
    expect(row.previous_state_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.new_state_hash).toBeNull();
    for (const unkeyed of [stateHash({ accountStatus: 'ACTIVE', createdAt: account.created_at, channel: 'ADMIN_BAJA' }), stateHash({ username: account.username }), stateHash({ id: lucia, username: account.username })]) expect(row.previous_state_hash).not.toBe(unkeyed);
    expect(JSON.stringify(row)).not.toContain(lucia);
    expect(JSON.stringify(row)).not.toContain(account.username);
  });
});

describe('T3943 dos hogares: sucesor propio por hogar, asignaciones de terceros y aviso al sucesor [REQ-USR24-009, EDGE-024-004, BAJA-3, BAJA-4]', () => {
  const H1 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01';
  const H2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02';
  const PET = '11111111-1111-4111-8111-111111111101';
  const member = (h: Gov, household: string, userId: string, role: string, owner: 0 | 1, joinedAt: string): void => {
    const mid = `cccccccc-cccc-4ccc-8ccc-${household.slice(-2)}${userId.slice(-10)}`;
    const data = JSON.stringify({ membershipId: mid, householdId: household, userId, role: owner === 1 ? 'OWNER' : role, status: 'ACTIVE', invitedByUserId: null, invitedAt: null, joinedAt, firstJoinedAt: joinedAt, updatedAt: joinedAt });
    h.api.db.prepare('INSERT INTO household_members (membership_id, household_id, user_id, status, first_joined_at, data, role, is_household_owner) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(mid, household, userId, 'ACTIVE', joinedAt, data, role, owner);
  };
  const seed = (h: Gov, mariaInH2: boolean): { andres: string; maria: string; carlos: string } => {
    const andres = idOf(h, 'andres');
    const maria = idOf(h, 'maria.v');
    const carlos = idOf(h, 'carlos_88');
    h.api.db.prepare('INSERT INTO households (id, owner_user_id, data) VALUES (?, ?, ?)').run(H2, andres, JSON.stringify({ id: H2, name: 'Casa 2', ownerUserId: andres, createdAt: '2026-02-03T10:00:00.000Z' }));
    member(h, H2, andres, 'ADMIN', 1, '2026-02-03T10:00:00.000Z');
    member(h, H2, carlos, 'ADMIN', 0, '2026-06-01T10:00:00.000Z');
    if (mariaInH2) member(h, H2, maria, 'READER', 0, '2026-02-04T10:00:00.000Z');
    h.api.db.prepare("INSERT INTO pet_assignments (pet_id, household_id, assigned_by_user_id, assigned_at) VALUES (?, ?, ?, '2026-02-05T10:00:00.000Z')").run(PET, H2, andres);
    return { andres, maria, carlos };
  };
  const owner = (h: Gov, table: 'households' | 'pets', id: string): string => h.api.db.prepare(`SELECT owner_user_id FROM ${table} WHERE id = ?`).pluck().get(id) as string;
  const assigned = (h: Gov, household: string): number => h.api.db.prepare('SELECT count(*) FROM pet_assignments WHERE pet_id = ? AND household_id = ?').pluck().get(PET, household) as number;

  it('cada hogar tiene su propio sucesor (H1: maria; H2: carlos, ADMIN); la asignacion de la mascota al hogar donde el nuevo propietario NO es miembro se retira; el sucesor recibe un aviso por mascota traspasada, sin duplicados', async () => {
    g = await bootGov();
    const { andres, maria, carlos } = seed(g, false);
    expect((await deactivate(g, andres, 'andres')).status).toBe(200);
    expect(owner(g, 'households', H1)).toBe(maria);
    expect(owner(g, 'households', H2)).toBe(carlos);
    expect(owner(g, 'pets', PET)).toBe(maria);
    expect(assigned(g, H1)).toBe(1); // conservada: maria es miembro ACTIVE de H1
    expect(assigned(g, H2)).toBe(0); // retirada: maria no es miembro de H2
    expect(g.api.db.prepare("SELECT count(*) FROM notifications WHERE type = 'PROMOTED_TO_PRINCIPAL' AND recipient_user_id = ?").pluck().get(maria)).toBe(5); // las 5 mascotas de andres, una por mascota
    expect(g.api.db.prepare("SELECT count(DISTINCT dedupe_key) FROM notifications WHERE type = 'PROMOTED_TO_PRINCIPAL' AND recipient_user_id = ?").pluck().get(maria)).toBe(5);
  });

  it('la asignacion a un segundo hogar se CONSERVA si el nuevo propietario es miembro ACTIVE de ese hogar (aunque el sucesor del hogar sea otro)', async () => {
    g = await bootGov();
    const { andres, maria, carlos } = seed(g, true);
    expect((await deactivate(g, andres, 'andres')).status).toBe(200);
    expect(owner(g, 'households', H2)).toBe(carlos);
    expect(owner(g, 'pets', PET)).toBe(maria);
    expect(assigned(g, H1)).toBe(1);
    expect(assigned(g, H2)).toBe(1);
  });
});
