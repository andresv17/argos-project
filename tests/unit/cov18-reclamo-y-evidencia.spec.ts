import { afterEach, describe, expect, it } from 'vitest';
import { CreateChipClaimUseCase, ListMyChipRequestsUseCase, requireChipFormat } from '../../src/application/use-cases/chip-claim-use-cases.ts';
import { ConsumeChipMultipartUseCase, assertEvidenceShape } from '../../src/application/use-cases/chip-dispute-use-cases.ts';
import { ANDRES, CARLOS, ENGINE_FACTORIES, MARIA, PET, type Engine012 } from '../fixtures/co-ownership-012.ts';
import { CHIP_A, CHIP_FREE } from '../fixtures/chip-012.ts';

/**
 * Cobertura de ramas de chip-claim y chip-dispute (Feature 018, Bloque C, T2582; REQ-COV18-001, REQ-COV18-003): mensaje y formato del chip, forma de la evidencia y cupo multipart.
 * @implements REQ-COV18-001, REQ-COV18-003
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});
const NOW = '2026-11-26T10:00:00.000Z';
async function failure(promise: Promise<unknown> | (() => unknown)): Promise<string> {
  try {
    await (typeof promise === 'function' ? promise() : promise);
    return 'OK';
  } catch (error) {
    const e = error as { code?: string; field?: string };
    return `${e.code}:${e.field ?? ''}`;
  }
}

describe('forma de la evidencia', () => {
  it('exige entre 1 y 5 archivos de tipo permitido, no vacíos y dentro del tope', async () => {
    const png = { contentType: 'image/png', bytes: Uint8Array.from([1, 2, 3]) };
    expect(await failure(() => assertEvidenceShape('no es lista', 10))).toBe('ERR-SCHEMA-VALIDATION-FAILED:evidence');
    expect(await failure(() => assertEvidenceShape([], 10))).toBe('ERR-SCHEMA-VALIDATION-FAILED:evidence');
    expect(await failure(() => assertEvidenceShape(Array(6).fill(png), 10))).toBe('ERR-SCHEMA-VALIDATION-FAILED:evidence');
    expect(await failure(() => assertEvidenceShape([{ contentType: 'text/html', bytes: png.bytes }], 10))).toBe('ERR-SCHEMA-VALIDATION-FAILED:evidence');
    expect(await failure(() => assertEvidenceShape([{ contentType: 'image/png', bytes: 'texto' }], 10))).toBe('ERR-SCHEMA-VALIDATION-FAILED:evidence');
    expect(await failure(() => assertEvidenceShape([{ contentType: 'image/png', bytes: new Uint8Array(0) }], 10))).toBe('ERR-SCHEMA-VALIDATION-FAILED:evidence');
    expect(await failure(() => assertEvidenceShape([{ contentType: 'image/png', bytes: new Uint8Array(11) }], 10))).toBe('ERR-SCHEMA-VALIDATION-FAILED:evidence');
    expect(await failure(() => assertEvidenceShape([png], 10))).toBe('OK');
  });
});

describe('reclamación de co-propiedad por chip', () => {
  it('valida chip y mensaje, no crea fila para un chip libre o propio y es idempotente con una reclamación pendiente', async () => {
    engine = await ENGINE_FACTORIES.find((f) => f.name === 'memoria')!.make();
    const e = engine;
    e.setNow(NOW);
    const claim = new CreateChipClaimUseCase(e.deps);
    expect(await failure(() => requireChipFormat('123'))).toBe('ERR-SCHEMA-VALIDATION-FAILED:microchipId');
    expect(await failure(claim.execute(CARLOS, { microchipId: CHIP_A, message: 42 }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:message');
    expect(await failure(claim.execute(CARLOS, { microchipId: CHIP_A, message: 'x'.repeat(2000) }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:message');
    await claim.execute(CARLOS, { microchipId: CHIP_FREE, message: '   ' });
    expect(await e.run((r) => r.ownerRequests.listAll())).toEqual([]);
    await e.run(async (r) => r.pets.save({ ...(await r.pets.findById(PET))!, microchipId: CHIP_A }));
    await claim.execute(ANDRES, { microchipId: CHIP_A });
    expect(await e.run((r) => r.ownerRequests.listAll())).toEqual([]);
    await claim.execute(CARLOS, { microchipId: CHIP_A, message: ' soy yo ' });
    await claim.execute(CARLOS, { microchipId: CHIP_A });
    const rows = await e.run((r) => r.ownerRequests.listAll());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ action: 'CLAIM_CO_OWNERSHIP', status: 'PENDING', message: 'soy yo', petId: PET });
    const mine = await new ListMyChipRequestsUseCase(e.deps).execute(CARLOS);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ status: 'PENDING' });
    expect(await new ListMyChipRequestsUseCase(e.deps).execute(MARIA)).toEqual([]);
  });
  it('el contador multipart consume cupo por usuario', async () => {
    engine = await ENGINE_FACTORIES.find((f) => f.name === 'memoria')!.make();
    engine.setNow(NOW);
    await new ConsumeChipMultipartUseCase(engine.deps).execute(ANDRES, { ip: '5.5.5.5', trustProxyHops: 1 });
    expect(await engine.run((r) => r.ipRateEvents.countSince('CHIP_MULTIPART', '*', '2000-01-01T00:00:00.000Z'))).toBe(0);
  });
});
