import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ADMIN_SECTIONS } from '../../../src/presentation/admin/admin-sections.ts';
import { UsageDetailView, UsageTotalsView } from '../../../src/presentation/admin/UsageStatsPanel.tsx';
import { parseUsageStats, USAGE_METRICS, type UsageStats } from '../../../src/presentation/admin/usage-stats-api.ts';
import { METRIC_LABEL, addDays, barPercent, detailTable, formatCount, isEmptyStats, presetRange, rangeDays, validateRange } from '../../../src/presentation/admin/usage-stats-view.ts';

/**
 * T4136 parte web (Feature 024, Bloque M, GH #181; `/keymaker`): vista «Estadísticas» de /admin. Sin jsdom: lógica pura y `renderToStaticMarkup`.
 *
 * @implements REQ-EST24-001, REQ-EST24-004, INV-024-003, NFR-024-004
 * Cubre SC-024-012
 */
const stats: UsageStats = {
  from: '2026-11-29',
  to: '2026-12-02',
  totals: [
    { metric: 'LOGINS', total: 1200 },
    { metric: 'ACTIVE_USERS_MONTHLY', total: 7 },
  ],
  days: [
    { day: '2026-11-29', totals: [{ metric: 'LOGINS', total: 5 }, { metric: 'ACTIVE_USERS_MONTHLY', total: 3 }] },
    { day: '2026-11-30', totals: [{ metric: 'LOGINS', total: 0 }, { metric: 'ACTIVE_USERS_MONTHLY', total: 4 }] },
    { day: '2026-12-01', totals: [{ metric: 'LOGINS', total: 10 }, { metric: 'ACTIVE_USERS_MONTHLY', total: 7 }] },
    { day: '2026-12-02', totals: [{ metric: 'LOGINS', total: 2 }, { metric: 'ACTIVE_USERS_MONTHLY', total: 2 }] },
  ],
};

describe('T4136 web: entrada «Estadísticas» y roles (REQ-EST24-004)', () => {
  const entry = ADMIN_SECTIONS.find((s) => s.id === 'estadisticas');
  it('hay entrada propia «Estadísticas»; SUPPORT no la ve y SUPER_ADMIN/OPERATOR sí', () => {
    expect(entry?.label).toBe('Estadísticas');
    const self = (role: string) => ({ role }) as never;
    expect(entry?.visible(self('SUPPORT'))).toBe(false);
    expect(entry?.visible(self('OPERATOR'))).toBe(true);
    expect(entry?.visible(self('SUPER_ADMIN'))).toBe(true);
  });
});

describe('T4136 web: rango (zona America/Bogota, <= 366 días)', () => {
  it('rango por defecto = últimos 30 días terminando hoy en Bogotá', () => {
    const now = Date.UTC(2026, 11, 14, 3, 0, 0); // 13-dic 22:00 en Bogotá
    expect(presetRange(now, 30)).toEqual({ from: '2026-11-14', to: '2026-12-13' });
  });
  it('valida vacío, invertido y > 366 días; 366 es válido', () => {
    expect(validateRange('', '2026-12-01')).toMatch(/AAAA-MM-DD/);
    expect(validateRange('2026-12-02', '2026-12-01')).toMatch(/posterior/);
    expect(validateRange('2025-01-01', '2026-12-01')).toMatch(/366/);
    expect(validateRange(addDays('2026-12-01', -365), '2026-12-01')).toBeNull();
    expect(rangeDays('2026-02-30', '2026-03-01')).toBeNull();
  });
});

describe('T4136 web: respuesta y totales (INV-024-003)', () => {
  it('parsea solo la forma del contrato y rechaza métricas ajenas o negativos', () => {
    expect(parseUsageStats(stats)).toEqual(stats);
    expect(parseUsageStats({ ...stats, totals: [{ metric: 'EMAIL', total: 1 }] })).toBeNull();
    expect(parseUsageStats({ ...stats, totals: [{ metric: 'LOGINS', total: -1 }] })).toBeNull();
    expect(parseUsageStats({ ...stats, from: 'ayer' })).toBeNull();
  });
  it('los totales se pintan en 6 grupos con las 15 métricas y es-CO; sin dinero ni personas', () => {
    const html = renderToStaticMarkup(h(UsageTotalsView, { stats }));
    expect(html.match(/data-testid="stats-group-/g)).toHaveLength(6);
    for (const m of USAGE_METRICS) expect(html).toContain(`stats-total-${m}`);
    expect(html).toContain('1.200');
    expect(html).not.toMatch(/USD|correo electrónico de|userId/i);
    expect(formatCount(1200)).toBe('1.200');
  });
  it('el rótulo de HOUSEHOLDS_CREATED usa el término de producto «Manadas creadas» (BAJA-5)', () => {
    expect(METRIC_LABEL.HOUSEHOLDS_CREATED).toBe('Manadas creadas');
    expect(renderToStaticMarkup(h(UsageTotalsView, { stats }))).not.toContain('Hogares creados');
  });
  it('estado vacío cuando todos los totales son 0', () => {
    expect(isEmptyStats({ ...stats, totals: [{ metric: 'LOGINS', total: 0 }] })).toBe(true);
    expect(isEmptyStats(stats)).toBe(false);
  });
});

describe('T4136 web: detalle por día y por mes', () => {
  it('por día: valor en texto y barra decorativa aria-hidden; los días en 0 se conservan', () => {
    const html = renderToStaticMarkup(h(UsageDetailView, { stats, metric: 'LOGINS', granularity: 'DAY', onMetric: () => undefined, onGranularity: () => undefined }));
    expect(html).toContain('<caption');
    expect(html).toContain('scope="col"');
    expect(html).toContain('aria-hidden="true"');
    expect(detailTable(stats, 'LOGINS', 'DAY').rows.map((r) => r.value)).toEqual([5, 0, 10, 2]);
  });
  it('por mes: suma, salvo activos del mes = máximo', () => {
    expect(detailTable(stats, 'LOGINS', 'MONTH').rows.map((r) => r.value)).toEqual([5, 12]);
    expect(detailTable(stats, 'ACTIVE_USERS_MONTHLY', 'MONTH').rows.map((r) => r.value)).toEqual([4, 7]);
  });
  it('limita a 31 filas y barPercent acota 0..100', () => {
    const days = Array.from({ length: 40 }, (_, i) => ({ day: addDays('2026-10-01', i), totals: [{ metric: 'LOGINS' as const, total: i }] }));
    const t = detailTable({ ...stats, days }, 'LOGINS', 'DAY');
    expect(t.rows).toHaveLength(31);
    expect(t.totalRows).toBe(40);
    expect(barPercent(5, 0)).toBe(0);
    expect(barPercent(50, 100)).toBe(50);
  });
});
