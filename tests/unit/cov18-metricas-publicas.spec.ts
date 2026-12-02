import { afterEach, describe, expect, it } from 'vitest';
import { CreateAdminPromoQrUseCase, GetAdminVisitsBySourceUseCase, PublicMetricsSettingsReader } from '../../src/application/use-cases/public-metrics-use-cases.ts';
import { ENGINE_FACTORIES, codeOf, type Engine012 } from '../fixtures/co-ownership-012.ts';

/**
 * Cobertura de ramas de public-metrics-use-cases (Feature 018, Bloque C, T2582; REQ-COV18-001, REQ-COV18-003): validación de la consulta de visitas y del QR promocional.
 * @implements REQ-COV18-001, REQ-COV18-003
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});
async function fieldOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return 'OK';
  } catch (error) {
    const e = error as { code?: string; field?: string };
    return `${e.code}:${e.field ?? ''}`;
  }
}

describe('visitas por fuente', () => {
  it('rechaza parámetros extra, fechas inválidas, rangos invertidos y rangos largos con el campo exacto', async () => {
    engine = await ENGINE_FACTORIES.find((f) => f.name === 'memoria')!.make();
    const settings = new PublicMetricsSettingsReader(engine.deps);
    const use = new GetAdminVisitsBySourceUseCase(engine.deps, settings);
    expect(await fieldOf(use.execute({ from: '2026-11-01', to: '2026-11-02', otro: 1 }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:otro');
    expect(await fieldOf(use.execute({ from: '2026-11-01' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:to');
    expect(await fieldOf(use.execute({ from: '2026-13-01', to: '2026-11-02' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:from');
    expect(await fieldOf(use.execute({ from: '20261101', to: '2026-11-02' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:from');
    expect(await fieldOf(use.execute({ from: '2026-11-05', to: '2026-11-02' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:from');
    expect(await fieldOf(use.execute({ from: '2020-01-01', to: '2026-11-02' }))).toBe('ERR-SCHEMA-VALIDATION-FAILED:to');
    expect(await fieldOf(use.execute(undefined))).toBe('ERR-SCHEMA-VALIDATION-FAILED:from');
    const view = await use.execute({ from: '2026-11-01', to: '2026-11-02' });
    expect(view).toMatchObject({ from: '2026-11-01', to: '2026-11-02' });
    expect(Array.isArray(view.rows)).toBe(true);
  });
});

describe('QR promocional', () => {
  it('exige una fuente configurada y una URL base que quepa en el QR', async () => {
    engine = await ENGINE_FACTORIES.find((f) => f.name === 'memoria')!.make();
    const settings = new PublicMetricsSettingsReader(engine.deps);
    const sources = (await settings.read(true)).sources;
    const use = new CreateAdminPromoQrUseCase(settings);
    expect(await fieldOf(use.execute({ src: 'fuente-que-no-existe' }, 'https://tipi.pet'))).toBe('ERR-SCHEMA-VALIDATION-FAILED:src');
    expect(sources.length).toBeGreaterThan(0);
    {
      const ok = await use.execute({ src: sources[0] }, 'https://tipi.pet');
      expect(ok.url).toBe(`https://tipi.pet/?src=${sources[0]}`);
      expect(ok.qrSvg.startsWith('<svg')).toBe(true);
      expect(await codeOf(use.execute({ src: sources[0] }, 'no es una url'))).toBe('ERR-QR12-URL-TOO-LONG');
      expect(await codeOf(use.execute({ src: sources[0] }, `https://${'a'.repeat(120)}.example`))).toBe('ERR-QR12-URL-TOO-LONG');
    }
  });
});
