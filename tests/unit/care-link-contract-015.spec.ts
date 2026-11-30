import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STATE_CARELINK15_001, STATE_CARELINK15_001_STATES } from '../../src/generated/v39/machines/care-link.machine.ts';
import {
  validateCareLink,
  validateCareLinkCreated,
  validateCareLinkLogRequest,
  validateCareLinkOccurrence,
  validateCareLinkRoutineOptIn,
  validateCareLinkTtlHours,
  validateCareLinkView,
  validateCreateCareLinkRequest,
  validateOpenCareLinkRequest,
  validateRevertCareLinkEntryRequest,
  validateSetCareLinkRoutineOptInRequest,
} from '../../src/generated/v39/schemas/validators.mjs';

/**
 * T2052 (Feature 015, Bloque E, GH #90; `/keymaker`): contrato `care-link.schema.json` 0.4.0 y máquina `STATE-CARELINK15-001` 0.4.0 contra lo COMPILADO en `src/generated/v39`.
 * Son pruebas de conformidad del contrato: pasan en cuanto `compile-contracts.sh --feature 015` genera v39 (no dependen de T2054). No editan contratos ni generados.
 *
 * @implements REQ-ENL15-001, REQ-ENL15-005, REQ-ENL15-009, INV-ENL15-001, INV-ENL15-003, INV-ENL15-007, INV-ENL15-009, INV-ENL15-010, MAG-E-01, MAG-E-03, MAG-E-08, ENM-015-04
 * Cubre SC-015-017, SC-015-019, EDGE-015-018, EDGE-015-019, EDGE-015-022, EDGE-015-023, EDGE-015-026
 */
const ID = '11111111-1111-4111-8111-111111111111';
const ID2 = '22222222-2222-4222-8222-222222222222';
const TOKEN = 'A'.repeat(43);
const TS = '2026-11-29T15:00:00.000Z';
const schemaDefs = JSON.parse(readFileSync(new URL('../../specs/015-invitaciones-cuidador-qr-admin/contracts/schemas/care-link.schema.json', import.meta.url), 'utf8')).$defs as Record<string, { properties?: Record<string, unknown>; additionalProperties?: unknown }>;

const link = { id: ID, petId: ID2, label: 'María — fin de semana', state: 'ACTIVE', createdAt: TS, expiresAt: '2026-12-02T15:00:00.000Z', revokedAt: null };

describe('care-link.schema.json 0.4.0: objetos cerrados (additionalProperties: false)', () => {
  it.each(Object.entries(schemaDefs).filter(([, d]) => d.properties).map(([name]) => [name]))('%s es cerrado', (name) => {
    expect(schemaDefs[name]?.additionalProperties).toBe(false);
  });
  it('CareLink acepta el nominal y rechaza campos extra, label vacía o larga y estado fuera del dominio', () => {
    expect(validateCareLink(link)).toBe(true);
    expect(validateCareLink({ ...link, extra: 1 })).toBe(false);
    expect(validateCareLink({ ...link, label: '' })).toBe(false);
    expect(validateCareLink({ ...link, label: 'x'.repeat(61) })).toBe(false);
    expect(validateCareLink({ ...link, state: 'PURGED' })).toBe(false);
  });
  it('CreateCareLinkRequest: vigencia solo de la lista cerrada 24/48/72/168', () => {
    for (const h of [24, 48, 72, 168]) expect(validateCreateCareLinkRequest({ label: 'Ana', ttlHours: h })).toBe(true);
    for (const h of [0, 1, 25, 169, 336, 24.5, '24']) expect(validateCreateCareLinkRequest({ label: 'Ana', ttlHours: h })).toBe(false);
    expect(validateCareLinkTtlHours(72)).toBe(true);
    expect(validateCareLinkTtlHours(73)).toBe(false);
  });
});

describe('el token solo existe en CareLinkCreated y en el cuerpo de las peticiones públicas (D5, INV-ENL15-010)', () => {
  const created = { link, token: TOKEN, path: `/c/#${TOKEN}` };
  it('CareLinkCreated exige token de 43 caracteres base64url y path con fragmento', () => {
    expect(validateCareLinkCreated(created)).toBe(true);
    expect(validateCareLinkCreated({ ...created, token: 'A'.repeat(42) })).toBe(false);
    expect(validateCareLinkCreated({ ...created, token: `${'A'.repeat(42)}+` })).toBe(false);
    expect(validateCareLinkCreated({ ...created, path: `/c/${TOKEN}` })).toBe(false);
    expect(validateCareLinkCreated({ ...created, path: `/c?t=${TOKEN}` })).toBe(false);
    expect(validateCareLinkCreated({ ...created, extra: true })).toBe(false);
  });
  it('ningún otro esquema de respuesta declara una propiedad token', () => {
    const withToken = Object.entries(schemaDefs).filter(([, d]) => d.properties && 'token' in d.properties).map(([n]) => n).sort();
    expect(withToken).toEqual(['CareLinkCreated', 'CareLinkLogRequest', 'OpenCareLinkRequest', 'RevertCareLinkEntryRequest']);
  });
  it('CareLink y CareLinkView rechazan un token colado', () => {
    expect(validateCareLink({ ...link, token: TOKEN })).toBe(false);
    expect(validateCareLinkView({ petName: 'Nube', label: 'Ana', expiresAt: TS, routines: [], today: [], next: null, token: TOKEN })).toBe(false);
  });
  it('las peticiones públicas llevan el token en el cuerpo y son cerradas', () => {
    expect(validateOpenCareLinkRequest({ token: TOKEN })).toBe(true);
    expect(validateOpenCareLinkRequest({})).toBe(false);
    expect(validateOpenCareLinkRequest({ token: TOKEN, extra: 1 })).toBe(false);
    expect(validateCareLinkLogRequest({ token: TOKEN, routineId: ID, date: '2026-11-29', time: '08:00' })).toBe(true);
    expect(validateCareLinkLogRequest({ token: TOKEN, routineId: ID, date: '2026-11-29', time: '08:00', status: 'SKIPPED' })).toBe(false);
    expect(validateCareLinkLogRequest({ token: TOKEN, routineId: ID, date: '2026-11-29', time: '08:00', note: 'x' })).toBe(false);
  });
});

describe('0.4.0 (ENM-015-04): confirmNotGiven y opt-in por rutina', () => {
  it('RevertCareLinkEntryRequest: confirmNotGiven opcional y booleano; sin campos extra', () => {
    expect(validateRevertCareLinkEntryRequest({ token: TOKEN, entryId: ID })).toBe(true);
    expect(validateRevertCareLinkEntryRequest({ token: TOKEN, entryId: ID, confirmNotGiven: true })).toBe(true);
    expect(validateRevertCareLinkEntryRequest({ token: TOKEN, entryId: ID, confirmNotGiven: false })).toBe(true);
    expect(validateRevertCareLinkEntryRequest({ token: TOKEN, entryId: ID, confirmNotGiven: 'yes' })).toBe(false);
    expect(validateRevertCareLinkEntryRequest({ token: TOKEN, entryId: ID, confirm: true })).toBe(false);
  });
  it('CareLinkRoutineOptIn: enabled booleano y enabledAt nulo o fecha-hora', () => {
    expect(validateCareLinkRoutineOptIn({ routineId: ID, enabled: false, enabledAt: null, eligible: false, ineligibleReason: 'NOT_OPTED_IN' })).toBe(true);
    expect(validateCareLinkRoutineOptIn({ routineId: ID, enabled: true, enabledAt: TS, eligible: true, ineligibleReason: null })).toBe(true);
    expect(validateCareLinkRoutineOptIn({ routineId: ID, enabled: true, eligible: true, ineligibleReason: null })).toBe(false);
    expect(validateCareLinkRoutineOptIn({ routineId: ID, enabled: 1, enabledAt: null, eligible: true, ineligibleReason: null })).toBe(false);
    expect(validateCareLinkRoutineOptIn({ routineId: ID, enabled: true, enabledAt: TS, eligible: true, ineligibleReason: null, x: 1 })).toBe(false);
    expect(validateCareLinkRoutineOptIn({ routineId: ID, enabled: true, enabledAt: TS })).toBe(false);
    expect(validateCareLinkRoutineOptIn({ routineId: ID, enabled: true, enabledAt: TS, eligible: false, ineligibleReason: 'OTRO' })).toBe(false);
  });
  it('SetCareLinkRoutineOptInRequest solo acepta enabled', () => {
    expect(validateSetCareLinkRoutineOptInRequest({ enabled: true })).toBe(true);
    expect(validateSetCareLinkRoutineOptInRequest({})).toBe(false);
    expect(validateSetCareLinkRoutineOptInRequest({ enabled: true, routineId: ID })).toBe(false);
  });
  it('CareLinkOccurrence: autoría genérica y canRevert booleano (INV-ENL15-009)', () => {
    const occ = { routineId: ID, seriesId: ID2, date: '2026-11-29', time: '08:00', status: 'OVERDUE', loggedBy: null, loggedAt: null, entryId: null, canRevert: false };
    expect(validateCareLinkOccurrence(occ)).toBe(true);
    expect(validateCareLinkOccurrence({ ...occ, status: 'SKIPPED' })).toBe(false);
    expect(validateCareLinkOccurrence({ ...occ, userId: ID })).toBe(false);
  });
});

describe('STATE-CARELINK15-001 0.4.0: transiciones y terminales', () => {
  const t = STATE_CARELINK15_001.transitions as readonly { from: string; to: string; event: string }[];
  const has = (from: string, to: string, event: string) => t.some((x) => x.from === from && x.to === to && x.event === event);
  it('[STATE-CARELINK15-001] estados y estado inicial', () => {
    expect([...STATE_CARELINK15_001_STATES]).toEqual(['ACTIVE', 'EXPIRED', 'REVOKED', 'PURGED']);
    expect(STATE_CARELINK15_001.initialState).toBe('ACTIVE');
  });
  it('EXPIRED, REVOKED y PURGED son terminales; ACTIVE no', () => {
    const s = STATE_CARELINK15_001.states as Record<string, { isTerminal: boolean }>;
    expect(s.ACTIVE?.isTerminal).toBe(false);
    for (const k of ['EXPIRED', 'REVOKED', 'PURGED']) expect(s[k]?.isTerminal).toBe(true);
  });
  it('transiciones exactas, incluidas CREATOR_LEFT, ACCOUNT_DELETED y PET_DECEASED', () => {
    expect(has('(ninguno)', 'ACTIVE', 'CREATE')).toBe(true);
    expect(has('ACTIVE', 'REVOKED', 'REVOKE')).toBe(true);
    expect(has('ACTIVE', 'REVOKED', 'CREATOR_LEFT')).toBe(true);
    expect(has('ACTIVE', 'REVOKED', 'ACCOUNT_DELETED')).toBe(true);
    expect(has('ACTIVE', 'REVOKED', 'PET_DECEASED')).toBe(true);
    expect(has('ACTIVE', 'EXPIRED', 'TIME_PASSES')).toBe(true);
    expect(has('ACTIVE', 'PURGED', 'PET_DELETED')).toBe(true);
    expect(has('EXPIRED', 'PURGED', 'PURGE')).toBe(true);
    expect(has('REVOKED', 'PURGED', 'PURGE')).toBe(true);
    expect(t).toHaveLength(9);
  });
  it('ninguna transición sale de un terminal salvo la purga', () => {
    for (const x of t.filter((x) => ['EXPIRED', 'REVOKED', 'PURGED'].includes(x.from))) expect(x.event).toBe('PURGE');
    expect(t.some((x) => x.from === 'PURGED')).toBe(false);
  });
  it('catálogo cerrado de motivos de revocación (MAG-E-08)', () => {
    const reasons = (STATE_CARELINK15_001.context as { revokeReasons: string }).revokeReasons;
    for (const r of ['OWNER', 'CREATOR_LEFT', 'ACCOUNT_DELETED', 'PET_DECEASED']) expect(reasons).toContain(r);
  });
});
