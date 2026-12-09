/**
 * T3316 (022): la baja de cuenta y el mantenimiento diario aplican la retencion de sugerencias (cascada + grupo sin autores; vencimiento de 12 meses) en su propia transaccion.
 *
 * @implements REQ-SUG22-012, INV-022-008, INV-022-009
 */
import { describe, expect, it } from 'vitest';
import { DeleteAccountUseCase } from '../../../src/application/use-cases/account-use-cases.ts';
import { runMaintenance } from '../../../src/application/use-cases/maintenance-use-cases.ts';
import { createHarness } from '../../fixtures/application-harness.ts';
import { ELENA, IDENTITY_PASSWORDS, REFERENCE_NOW, REFERENCE_TODAY, identityState } from '../../fixtures/identity-fixtures.ts';

const group = (id: string) => ({ id, status: 'Pending Review' as const, priority: null, category: 'Otro' as const, title: 't', publicTitle: null, mergedInto: null, embedding: [1], classificationStatus: 'DONE' as const, createdAt: REFERENCE_NOW, updatedAt: REFERENCE_NOW });

describe('T3316 cableado de la retencion de sugerencias', () => {
  it('[INV-022-009] eliminar la cuenta borra sus sugerencias y el grupo que se queda sin autores (0 filas, embedding y titulos incluidos)', async () => {
    const h = createHarness(identityState());
    h.clock.setClock(REFERENCE_TODAY, REFERENCE_NOW);
    await h.uow.runInTransaction(async (r) => {
      await r.suggestionGroups.insert(group('G1'));
      await r.suggestions.insert({ id: 's1', userId: ELENA, groupId: 'G1', body: 'hola', createdAt: REFERENCE_NOW });
      await r.sessions.save('ses', { userId: ELENA, createdAt: REFERENCE_NOW, lastActivityAt: REFERENCE_NOW, revokedAt: null });
    });
    const token = (await h.uow.runInTransaction((r) => h.deps.backupTokens.issue(r, ELENA, REFERENCE_NOW))).token;
    await new DeleteAccountUseCase(h.deps).execute(ELENA, 'ses', { confirmationPhrase: 'ELIMINAR MI CUENTA', password: IDENTITY_PASSWORDS['elena.solo']!, backupConfirmationToken: token });
    const snap = h.uow.snapshot();
    expect(snap.suggestions ?? []).toEqual([]);
    expect(snap.suggestionGroups ?? []).toEqual([]);
  });

  it('[REQ-SUG22-012] el mantenimiento diario purga las sugerencias de mas de 12 meses y su grupo, y conserva las vigentes', async () => {
    const h = createHarness(identityState());
    h.clock.setClock('2026-12-07', '2026-12-07T10:00:00.000Z');
    await h.uow.runInTransaction(async (r) => {
      await r.suggestionGroups.insert(group('OLD'));
      await r.suggestionGroups.insert(group('NEW'));
      await r.suggestions.insert({ id: 'old', userId: ELENA, groupId: 'OLD', body: 'vieja', createdAt: '2025-12-01T10:00:00.000Z' });
      await r.suggestions.insert({ id: 'new', userId: ELENA, groupId: 'NEW', body: 'vigente', createdAt: '2026-06-01T10:00:00.000Z' });
    });
    await runMaintenance(h.deps);
    const snap = h.uow.snapshot();
    expect(snap.suggestions?.map((s) => s.id)).toEqual(['new']);
    expect(snap.suggestionGroups?.map((g) => g.id)).toEqual(['NEW']);
  });
});
