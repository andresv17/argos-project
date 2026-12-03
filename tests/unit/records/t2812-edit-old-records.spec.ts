/**
 * T2812 [REQ-CLI20-001] los registros históricos (reemplazados por uno posterior) se editan: desparasitaciones y vacunas, en memoria y SQLite.
 * Se conserva INV-REG-002 (no se deja SUPERSEDED a un vigente) y el borrado de un SUPERSEDED sigue en 409.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { AddDewormingUseCase, DeleteRecordUseCase, UpdateRecordUseCase } from '../../../src/application/use-cases/record-use-cases.ts';
import { ANDRES, ARGOS } from '../../fixtures/application-harness.ts';
import { codeOf, createEngines, type Engine } from '../../fixtures/record-engines.ts';

const open: Engine[] = [];
afterEach(() => open.splice(0).forEach((e) => e.close()));
const D = (appliedAt: string, next: string) => ({ productBrand: 'Drontal', dewormingType: 'INTERNAL', appliedAt, nextSuggestedDoseAt: next });

describe.each(['memoria', 'SQLite'] as const)('T2812 edición de registros antiguos (%s)', (name) => {
  const engineOf = async () => {
    const list = await createEngines(null);
    open.push(...list);
    return list.find((e) => e.name === name)!;
  };

  it('[REQ-CLI20-001] una desparasitación anterior (reemplazada por una posterior) se edita y queda auditada; borrarla sigue en 409', async () => {
    const { deps, audit } = await engineOf();
    const add = new AddDewormingUseCase(deps);
    const old = await add.execute(ANDRES, ARGOS.id, D('2026-01-10', '2026-02-10'));
    await add.execute(ANDRES, ARGOS.id, D('2026-03-10', '2026-04-10'));
    const update = new UpdateRecordUseCase(deps);
    const edited = (await update.execute(ANDRES, ARGOS.id, 'dewormings', old.record.id, { collection: 'dewormings', notes: 'corregido', productBrand: 'Drontal Plus' }, 0)) as { productBrand: string; notes: string };
    expect([edited.productBrand, edited.notes]).toEqual(['Drontal Plus', 'corregido']);
    expect((await audit(old.record.id)).filter((r) => r.mutationType === 'UPDATE')).toHaveLength(1);
    expect(await codeOf(new DeleteRecordUseCase(deps).execute(ANDRES, ARGOS.id, 'dewormings', old.record.id))).toBe('ERR-REC-SUPERSEDED-IMMUTABLE');
  });

  it('[INV-REG-002] la edición que dejaría SUPERSEDED a la desparasitación vigente se rechaza', async () => {
    const { deps } = await engineOf();
    const add = new AddDewormingUseCase(deps);
    await add.execute(ANDRES, ARGOS.id, D('2026-01-10', '2026-02-10'));
    const newer = await add.execute(ANDRES, ARGOS.id, D('2026-03-10', '2026-04-10'));
    expect(await codeOf(new UpdateRecordUseCase(deps).execute(ANDRES, ARGOS.id, 'dewormings', newer.record.id, { collection: 'dewormings', appliedAt: '2025-12-01', nextSuggestedDoseAt: '2026-01-01' }, 0))).toBe('ERR-REC-SUPERSEDED-IMMUTABLE');
  });

  it('[REQ-BOR-002] editar un histórico a una fecha posterior a la vigente no cambia la vigencia (409); sin cambiar la vigencia se edita', async () => {
    const { deps } = await engineOf();
    const add = new AddDewormingUseCase(deps);
    const old = await add.execute(ANDRES, ARGOS.id, D('2026-01-10', '2026-02-10'));
    await add.execute(ANDRES, ARGOS.id, D('2026-03-10', '2026-04-10'));
    const update = new UpdateRecordUseCase(deps);
    expect(await codeOf(update.execute(ANDRES, ARGOS.id, 'dewormings', old.record.id, { collection: 'dewormings', appliedAt: '2026-05-01', nextSuggestedDoseAt: '2026-06-01' }, 0))).toBe('ERR-REC-SUPERSEDED-IMMUTABLE');
    const ok = (await update.execute(ANDRES, ARGOS.id, 'dewormings', old.record.id, { collection: 'dewormings', appliedAt: '2026-02-01', nextSuggestedDoseAt: '2026-03-01' }, 0)) as { appliedAt: string };
    expect(ok.appliedAt).toBe('2026-02-01');
  });
});
