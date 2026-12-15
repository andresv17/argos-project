import { describe, expect, it } from 'vitest';
import { chooseHouseholdSuccessor } from '../../src/domain/account/account-deletion-guards.ts';
import type { LegacyHouseholdMember } from '../../src/domain/households/household-policies.ts';

/**
 * T3943 (Feature 024, baja administrativa forzada, decision de Neo 2026-12-14): sucesor del hogar = miembro ACTIVE mas antiguo, con prioridad al ADMIN.
 * @implements REQ-USR24-009, EDGE-024-004
 */
const row = (userId: string, role: LegacyHouseholdMember['role'], status: LegacyHouseholdMember['status'], since: string, householdId = 'h1'): LegacyHouseholdMember => ({
  membershipId: `m-${userId}`, householdId, userId, role, status, joinedAt: since, firstJoinedAt: since, updatedAt: since,
});

describe('chooseHouseholdSuccessor [REQ-USR24-009]', () => {
  const owner = { ...row('owner', 'ADMIN', 'ACTIVE', '2026-01-01T00:00:00.000Z'), isHouseholdOwner: true };
  it('elige al miembro ACTIVE mas antiguo cuando no hay ADMIN', () => {
    const rows = [owner, row('b', 'CAREGIVER', 'ACTIVE', '2026-03-01T00:00:00.000Z'), row('a', 'READER', 'ACTIVE', '2026-02-01T00:00:00.000Z')];
    expect(chooseHouseholdSuccessor(rows, 'h1', 'owner')?.userId).toBe('a');
  });
  it('da prioridad al ADMIN aunque sea mas reciente', () => {
    const rows = [owner, row('a', 'READER', 'ACTIVE', '2026-02-01T00:00:00.000Z'), row('z', 'ADMIN', 'ACTIVE', '2026-05-01T00:00:00.000Z')];
    expect(chooseHouseholdSuccessor(rows, 'h1', 'owner')?.userId).toBe('z');
  });
  it('ignora INVITED, LEFT, REMOVED, a la propia persona y a otros hogares; sin candidatos devuelve null', () => {
    const rows = [owner, row('i', 'ADMIN', 'INVITED', '2026-01-02T00:00:00.000Z'), row('l', 'ADMIN', 'LEFT', '2026-01-02T00:00:00.000Z'), row('o', 'ADMIN', 'ACTIVE', '2026-01-02T00:00:00.000Z', 'h2')];
    expect(chooseHouseholdSuccessor(rows, 'h1', 'owner')).toBeNull();
  });
  it('empate de antiguedad y rol se rompe por userId (orden estable)', () => {
    const rows = [owner, row('b', 'READER', 'ACTIVE', '2026-02-01T00:00:00.000Z'), row('a', 'READER', 'ACTIVE', '2026-02-01T00:00:00.000Z')];
    expect(chooseHouseholdSuccessor(rows, 'h1', 'owner')?.userId).toBe('a');
  });
});
