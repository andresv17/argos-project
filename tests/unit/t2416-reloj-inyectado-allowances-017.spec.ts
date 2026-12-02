/**
 * T2416 (ajuste de pureza t826): el enfriamiento restante de `getSceneAllowances` se calcula con el instante del reloj inyectado y aritmetica entera, sin `Date.parse`.
 * @implements INV-ESC6-001
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isoTimestampToEpochMs, shiftIsoTimestamp } from '../../src/domain/shared/date-utils.ts';

describe('isoTimestampToEpochMs (T2416, INV-ESC6-001)', () => {
  it('[INV-ESC6-001] coincide con la epoca conocida y con el desplazamiento de shiftIsoTimestamp', () => {
    expect(isoTimestampToEpochMs('1970-01-01T00:00:00.000Z')).toBe(0);
    expect(isoTimestampToEpochMs('2026-12-01T10:00:00.500Z')).toBe(1_796_119_200_500);
    const base = '2026-12-31T23:59:30.000Z';
    expect(isoTimestampToEpochMs(shiftIsoTimestamp(base, 90_000)) - isoTimestampToEpochMs(base)).toBe(90_000);
  });

  it('[INV-ESC6-001] el enfriamiento restante con reloj fijo es el mismo que daba Date.parse (redondeo hacia arriba)', () => {
    const now = '2026-12-01T10:00:20.000Z';
    const lastStartedAt = '2026-12-01T10:00:00.000Z';
    const readyAt = isoTimestampToEpochMs(shiftIsoTimestamp(lastStartedAt, 60_000));
    const remaining = Math.max(0, Math.ceil((readyAt - isoTimestampToEpochMs(now)) / 1000));
    expect(remaining).toBe(40);
  });

  it('[INV-ESC6-001] un instante no canonico se rechaza', () => {
    expect(() => isoTimestampToEpochMs('2026-12-01')).toThrow(RangeError);
  });

  it('[INV-ESC6-001] scene-allowances-use-case no usa Date.parse ni new Date', () => {
    const src = readFileSync(join(process.cwd(), 'src/application/use-cases/scene-allowances-use-case.ts'), 'utf8');
    expect(/\bDate\s*\.\s*(?:now|parse|UTC)\b|\bnew\s+Date\b/.test(src)).toBe(false);
  });
});
