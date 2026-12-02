/**
 * T2462 (Feature 017, Bloque J2, GH #126; `/keymaker`): lógica pura del calendario propio de `DateField` (`date-calendar.ts`, AD-17-44; criterios K4, K8 del acta /sati Bloque J §3.5).
 * Semana desde el lunes, desplazamientos con ajuste al último día, 29 de febrero solo en bisiesto, «hoy» en Bogotá y tabla de teclado completa. Sin DOM.
 *
 * @implements REQ-PAR17-006, REQ-PAR17-007, EDGE-017-027, EDGE-017-028, SC-017-029
 */
import { describe, expect, it } from 'vitest';
import {
  clampIso,
  dayLabel,
  daysInMonth,
  initialFocusIso,
  isDayDisabled,
  isLeapYear,
  keyAction,
  MONTH_NAMES,
  monthGrid,
  monthLabel,
  parseCivil,
  shiftDay,
  shiftMonth,
  shiftYear,
  todayBogota,
  WEEKDAY_ABBR,
  WEEKDAY_NAMES,
  weekdayMondayFirst,
  yearOptions,
} from '../../../src/presentation/web/date-calendar.ts';
import { parseDateText } from '../../../src/presentation/web/date-segments.ts';

describe('T2462 constantes es-CO (sin Intl)', () => {
  it('[REQ-PAR17-006] 12 meses y 7 días con la semana desde el lunes', () => {
    expect(MONTH_NAMES).toHaveLength(12);
    expect(MONTH_NAMES[0]).toBe('enero');
    expect(MONTH_NAMES[11]).toBe('diciembre');
    expect(WEEKDAY_NAMES).toEqual(['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']);
    expect(WEEKDAY_ABBR).toEqual(['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do']);
  });

  it('[REQ-PAR17-006] nombre accesible del día y del mes sin Intl', () => {
    expect(dayLabel('2026-12-04')).toBe('viernes 4 de diciembre de 2026');
    expect(dayLabel('2026-11-30')).toBe('lunes 30 de noviembre de 2026');
    expect(monthLabel(2026, 12)).toBe('diciembre de 2026');
  });
});

describe('T2462 K8 fechas civiles', () => {
  it('[REQ-PAR17-006][K8] 29 de febrero solo en año bisiesto', () => {
    expect([2024, 2000, 1900, 2100, 2026].map(isLeapYear)).toEqual([true, true, false, false, false]);
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(parseCivil('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 });
    expect(parseCivil('2026-02-29')).toBeNull();
    expect(parseCivil('2026-13-01')).toBeNull();
    expect(parseCivil('2026-04-31')).toBeNull();
    expect(parseCivil('')).toBeNull();
    expect(parseCivil('19/11/2026')).toBeNull();
  });

  it('[REQ-PAR17-006][K8] el ISO de cada celda de febrero bisiesto y no bisiesto pasa parseDateText', () => {
    for (const year of [2024, 2026]) {
      const days = monthGrid(year, 2).flat().filter((cell): cell is string => cell !== null);
      expect(days).toHaveLength(year === 2024 ? 29 : 28);
      for (const iso of days) expect(parseDateText(iso)?.iso).toBe(iso);
    }
  });

  it('[REQ-PAR17-006] día de la semana con el lunes = 0 (1970-01-01 jueves, 2026-12-04 viernes, 2026-12-06 domingo)', () => {
    expect(weekdayMondayFirst('1970-01-01')).toBe(3);
    expect(weekdayMondayFirst('2026-12-04')).toBe(4);
    expect(weekdayMondayFirst('2026-12-06')).toBe(6);
    expect(weekdayMondayFirst('2026-12-07')).toBe(0);
    expect(weekdayMondayFirst('1969-12-31')).toBe(2);
  });
});

describe('T2462 monthGrid', () => {
  it('[REQ-PAR17-006] diciembre de 2026 empieza en martes: 5 filas, 7 columnas, celdas fuera del mes en null', () => {
    const grid = monthGrid(2026, 12);
    expect(grid).toHaveLength(5);
    for (const row of grid) expect(row).toHaveLength(7);
    expect(grid[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(grid[4]).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null, null]);
  });

  it('[REQ-PAR17-006] un mes puede ocupar 6 filas (mayo de 2027 empieza en sábado y tiene 31 días) y febrero de 2027 solo 4', () => {
    expect(monthGrid(2027, 5)).toHaveLength(6);
    expect(monthGrid(2027, 2)).toHaveLength(4);
    expect(monthGrid(2027, 5)[0]![5]).toBe('2027-05-01');
  });
});

describe('T2462 desplazamientos', () => {
  it('[REQ-PAR17-006][K4] cruzan mes y año: 29 ene → 1 feb (+3), 31 dic → 1 ene, 1 ene → 31 dic', () => {
    expect(shiftDay('2026-01-29', 3)).toBe('2026-02-01');
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDay('2027-01-01', -1)).toBe('2026-12-31');
    expect(shiftDay('2024-02-28', 1)).toBe('2024-02-29');
    expect(shiftDay('2026-02-28', 1)).toBe('2026-03-01');
  });

  it('[REQ-PAR17-006][K4] shiftMonth ajusta al último día del mes destino y cruza el año', () => {
    expect(shiftMonth('2026-01-31', 1)).toBe('2026-02-28');
    expect(shiftMonth('2024-01-31', 1)).toBe('2024-02-29');
    expect(shiftMonth('2026-03-31', -1)).toBe('2026-02-28');
    expect(shiftMonth('2026-12-15', 1)).toBe('2027-01-15');
    expect(shiftMonth('2026-01-15', -1)).toBe('2025-12-15');
    expect(shiftMonth('2026-05-31', 13)).toBe('2027-06-30');
  });

  it('[REQ-PAR17-006][K4] shiftYear conserva el día salvo el 29 de febrero', () => {
    expect(shiftYear('2026-12-04', 1)).toBe('2027-12-04');
    expect(shiftYear('2024-02-29', 1)).toBe('2025-02-28');
    expect(shiftYear('2024-02-29', -4)).toBe('2020-02-29');
  });

  it('[REQ-PAR17-006] hoy en Bogotá (UTC−5): a las 04:59 UTC del 2 de diciembre todavía es 1 de diciembre', () => {
    expect(todayBogota(Date.UTC(2026, 11, 2, 4, 59, 59))).toBe('2026-12-01');
    expect(todayBogota(Date.UTC(2026, 11, 2, 5, 0, 0))).toBe('2026-12-02');
    expect(todayBogota(Date.UTC(2026, 0, 1, 2, 0, 0))).toBe('2025-12-31');
  });
});

describe('T2462 K4 tabla de teclado', () => {
  const at = (key: string, from: string, shift = false, min?: string, max?: string) => keyAction(key, shift, from, min, max);

  it('[REQ-PAR17-006][K4] flechas: día y semana', () => {
    expect(at('ArrowLeft', '2026-12-04')).toEqual({ type: 'move', iso: '2026-12-03' });
    expect(at('ArrowRight', '2026-12-04')).toEqual({ type: 'move', iso: '2026-12-05' });
    expect(at('ArrowUp', '2026-12-04')).toEqual({ type: 'move', iso: '2026-11-27' });
    expect(at('ArrowDown', '2026-12-04')).toEqual({ type: 'move', iso: '2026-12-11' });
  });

  it('[REQ-PAR17-006][K4] Inicio/Fin: lunes y domingo de la semana', () => {
    expect(at('Home', '2026-12-04')).toEqual({ type: 'move', iso: '2026-11-30' });
    expect(at('End', '2026-12-04')).toEqual({ type: 'move', iso: '2026-12-06' });
    expect(at('Home', '2026-12-07')).toEqual({ type: 'move', iso: '2026-12-07' });
    expect(at('End', '2026-12-06')).toEqual({ type: 'move', iso: '2026-12-06' });
  });

  it('[REQ-PAR17-006][K4] RePág/AvPág: mes (con ajuste); con Mayús, año', () => {
    expect(at('PageUp', '2026-03-31')).toEqual({ type: 'move', iso: '2026-02-28' });
    expect(at('PageDown', '2026-12-04')).toEqual({ type: 'move', iso: '2027-01-04' });
    expect(at('PageUp', '2026-12-04', true)).toEqual({ type: 'move', iso: '2025-12-04' });
    expect(at('PageDown', '2024-02-29', true)).toEqual({ type: 'move', iso: '2025-02-28' });
  });

  it('[REQ-PAR17-006][K2][K3] Entrar y Espacio eligen; Escape cierra; otras teclas no hacen nada', () => {
    expect(at('Enter', '2026-12-04')).toEqual({ type: 'select' });
    expect(at(' ', '2026-12-04')).toEqual({ type: 'select' });
    expect(at('Escape', '2026-12-04')).toEqual({ type: 'close' });
    expect(at('Tab', '2026-12-04')).toEqual({ type: 'none' });
    expect(at('a', '2026-12-04')).toEqual({ type: 'none' });
  });

  it('[EDGE-017-027] min y max deshabilitan días: el foco se ajusta al límite y un día deshabilitado no se elige', () => {
    expect(isDayDisabled('2026-12-04', '2026-12-05')).toBe(true);
    expect(isDayDisabled('2026-12-05', '2026-12-05', '2026-12-10')).toBe(false);
    expect(isDayDisabled('2026-12-11', '2026-12-05', '2026-12-10')).toBe(true);
    expect(isDayDisabled('2026-12-11', '', '')).toBe(false);
    expect(at('ArrowRight', '2026-12-10', false, '2026-12-05', '2026-12-10')).toEqual({ type: 'move', iso: '2026-12-10' });
    expect(at('PageUp', '2026-12-08', false, '2026-12-05', '2026-12-10')).toEqual({ type: 'move', iso: '2026-12-05' });
    expect(at('Enter', '2026-12-11', false, undefined, '2026-12-10')).toEqual({ type: 'none' });
    expect(clampIso('2027-01-01', '2026-01-01', '2026-12-31')).toBe('2026-12-31');
    expect(clampIso('2025-01-01', '2026-01-01', '2026-12-31')).toBe('2026-01-01');
  });
});

describe('T2462 apertura y selector de años', () => {
  it('[EDGE-017-028] vacío, parcial o inválido abre en hoy; un valor válido abre en el valor', () => {
    expect(initialFocusIso('2026-03-14', '2026-12-01')).toBe('2026-03-14');
    expect(initialFocusIso('', '2026-12-01')).toBe('2026-12-01');
    expect(initialFocusIso('2026-03-', '2026-12-01')).toBe('2026-12-01');
    expect(initialFocusIso('2026-02-30', '2026-12-01')).toBe('2026-12-01');
  });

  it('[EDGE-017-027] la apertura respeta min/max', () => {
    expect(initialFocusIso('', '2026-12-01', undefined, '2026-11-30')).toBe('2026-11-30');
  });

  it('[REQ-PAR17-006] años de 1990 a año actual + 10, ampliados al año del valor y recortados por min/max', () => {
    const years = yearOptions(2026, 2026);
    expect(years[0]).toBe(1990);
    expect(years[years.length - 1]).toBe(2036);
    expect(yearOptions(1985, 2026)[0]).toBe(1985);
    expect(yearOptions(2050, 2026).at(-1)).toBe(2050);
    expect(yearOptions(2026, 2026, '2020-01-01', '2026-12-31')).toEqual([2020, 2021, 2022, 2023, 2024, 2025, 2026]);
  });
});
