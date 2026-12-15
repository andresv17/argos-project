/**
 * 024, Bloque A (T3916, T3917, GH #192): regla de autoeliminación con hogar o mascotas compartidos (EDGE-024-021, [DECISION-NEO-2026-12-14]) en puertos aislados (memoria).
 * Propietaria con hogar o mascotas compartidos -> 409 y nada cambia; co-propietaria no principal -> se retira su vínculo y la eliminación sigue sin afectar al principal.
 * También EDGE-024-020: la segunda eliminación con el mismo permiso responde sin error de servidor y sin segundo aviso ni efectos.
 * REQ-CTA24-004, EDGE-024-021, EDGE-024-020, INV-024-001.
 */
import { describe, expect, it } from 'vitest';
import { DomainError } from '../../src/generated/index.ts';
import type { PetCoOwnerRecord } from '../../src/application/ports/co-ownership.port.ts';
import { DeleteAccountUseCase } from '../../src/application/use-cases/account-use-cases.ts';
import { CONFIRMATION_PHRASE } from '../../src/domain/account/account-deletion-guards.ts';
import { createHarness } from '../fixtures/application-harness.ts';
import { ANA, BRUNO, DIEGO, ELENA, ELENA_PET, HOUSEHOLD_ANA, IDENTITY_PASSWORDS, REFERENCE_NOW, REFERENCE_TODAY, identityState } from '../fixtures/identity-fixtures.ts';

const coOwner = (userId: string, petId: string): PetCoOwnerRecord => ({
  id: 'e0000000-0000-4000-8000-000000000001',
  petId,
  userId,
  userPseudonym: null,
  status: 'ACTIVE',
  invitedByUserId: ELENA,
  invitedAt: '2026-03-02T10:00:00.000Z',
  expiresAt: '2027-03-02T10:00:00.000Z',
  joinedAt: '2026-03-03T10:00:00.000Z',
  leftAt: null,
  promotionKind: null,
  promotionNoticeAckAt: null,
  version: 1,
});

function setup(coOwners: PetCoOwnerRecord[] = []) {
  const state = identityState();
  state.coOwners = coOwners;
  const harness = createHarness(state);
  harness.clock.setClock(REFERENCE_TODAY, REFERENCE_NOW);
  const useCase = new DeleteAccountUseCase(harness.deps);
  const session = (userId: string, token: string) => harness.deps.uow.runInTransaction(async (r) => r.sessions.save(token, { userId, createdAt: REFERENCE_NOW, lastActivityAt: REFERENCE_NOW, revokedAt: null }));
  const issue = async (userId: string) => (await harness.deps.uow.runInTransaction((r) => harness.deps.backupTokens.issue(r, userId, REFERENCE_NOW))).token;
  const request = (username: string, token: string) => ({ confirmationPhrase: CONFIRMATION_PHRASE, password: IDENTITY_PASSWORDS[username], backupConfirmationToken: token });
  return { ...harness, useCase, session, issue, request };
}
async function outcome(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return 'OK';
  } catch (error) {
    if (error instanceof DomainError) return error.code;
    throw error;
  }
}

describe('autoeliminación con hogar o mascotas compartidos (REQ-CTA24-004, EDGE-024-021)', () => {
  it('[REQ-CTA24-004][EDGE-024-021][INV-024-001] la propietaria principal de un hogar con otro miembro ACTIVE recibe 409 (ERR-ACCOUNT-OWNS-SHARED-HOUSEHOLD) y no cambia nada', async () => {
    const t = setup();
    await t.session(ANA, 'ses-ana');
    const token = await t.issue(ANA);
    const before = t.uow.snapshot();
    expect(await outcome(t.useCase.execute(ANA, 'ses-ana', t.request('ana.duena', token)))).toBe('ERR-ACCOUNT-OWNS-SHARED-HOUSEHOLD');
    expect(t.uow.snapshot()).toEqual(before);
  });

  it('[T3916][EDGE-024-021][DECISION-NEO-2026-12-14] la principal con mascota en co-propiedad ACTIVE y sin hogar compartido elimina su cuenta sin 409 y la mascota pasa al co-propietario', async () => {
    const t = setup([coOwner(DIEGO, ELENA_PET.id)]);
    await t.session(ELENA, 'ses-elena');
    const token = await t.issue(ELENA);
    expect(await t.useCase.execute(ELENA, 'ses-elena', t.request('elena.solo', token))).toBe(204);
    const after = t.uow.snapshot();
    expect(after.users.some((u) => u.id === ELENA)).toBe(false);
    expect(after.users.some((u) => u.id === DIEGO)).toBe(true);
    expect(after.pets.filter((p) => p.id === ELENA_PET.id).map((p) => p.ownerUserId)).toEqual([DIEGO]);
  });

  it('[REQ-CTA24-004][EDGE-024-021] la co-propietaria NO principal retira su vínculo y elimina su cuenta; la mascota y su principal siguen intactos', async () => {
    const t = setup([coOwner(DIEGO, ELENA_PET.id)]);
    await t.session(DIEGO, 'ses-diego');
    const token = await t.issue(DIEGO);
    expect(await t.useCase.execute(DIEGO, 'ses-diego', t.request('diego.lector', token))).toBe(204);
    const after = t.uow.snapshot();
    expect(after.users.some((u) => u.id === DIEGO)).toBe(false);
    expect(after.users.some((u) => u.id === ELENA)).toBe(true);
    expect(after.pets.filter((p) => p.id === ELENA_PET.id).map((p) => p.ownerUserId)).toEqual([ELENA]);
    const rows = (after.coOwners ?? []).filter((c) => c.petId === ELENA_PET.id);
    expect(rows.filter((c) => c.status === 'ACTIVE')).toEqual([]);
    expect(rows.map((c) => c.status)).toEqual(['LEFT']);
  });

  it('[REQ-CTA24-004][EDGE-024-021] una cuenta con otro rol en el hogar compartido (miembro) elimina sin tocar a la propietaria del hogar', async () => {
    const t = setup();
    await t.session(BRUNO, 'ses-bruno');
    const token = await t.issue(BRUNO);
    expect(await t.useCase.execute(BRUNO, 'ses-bruno', t.request('bruno.admin', token))).toBe(204);
    expect(t.uow.snapshot().memberships.filter((m) => m.householdId === HOUSEHOLD_ANA.id).map((m) => m.userId)).toEqual([ANA]);
  });

  it('[INV-024-001] las guardas de contraseña y token no cambian: contraseña incorrecta y token ausente no eliminan a la co-propietaria', async () => {
    const t = setup([coOwner(DIEGO, ELENA_PET.id)]);
    await t.session(DIEGO, 'ses-diego');
    const token = await t.issue(DIEGO);
    expect(await outcome(t.useCase.execute(DIEGO, 'ses-diego', { ...t.request('diego.lector', token), password: 'incorrecta' }))).toBe('ERR-AUTH-INVALID-CREDENTIALS');
    expect(await outcome(t.useCase.execute(DIEGO, 'ses-diego', { confirmationPhrase: CONFIRMATION_PHRASE, password: IDENTITY_PASSWORDS['diego.lector'] }))).toBe('ERR-ACCOUNT-CONFIRMATION-MISMATCH');
    expect(t.uow.snapshot().users.some((u) => u.id === DIEGO)).toBe(true);
  });
});

describe('eliminación duplicada entre pestañas (EDGE-024-020)', () => {
  it('[EDGE-024-020] la segunda petición con el mismo permiso responde 401/403/404 o conflicto de dominio, nunca error de servidor, y no repite efectos', async () => {
    const t = setup();
    await t.session(ELENA, 'ses-elena');
    const token = await t.issue(ELENA);
    const body = t.request('elena.solo', token);
    expect(await t.useCase.execute(ELENA, 'ses-elena', body)).toBe(204);
    const afterFirst = t.uow.snapshot();
    const second = await outcome(t.useCase.execute(ELENA, 'ses-elena', body));
    expect(['OK', 'ERR-INTERNAL-UNEXPECTED']).not.toContain(second);
    expect(t.uow.snapshot()).toEqual(afterFirst);
  });
});
