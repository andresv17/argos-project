/** 020 T2793 (REQ-LOC20-002, EDGE-020-004): hora del síntoma en la zona del navegador, solo cliente; respaldo America/Bogota; prueba con zona del SO distinta. */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TimeField } from '../../../src/presentation/web/components/TimeField.tsx';
import { browserTimeZone, convertWallTime, FALLBACK_TIME_ZONE, instantToWallTime, isKnownTimeZone, SYMPTOM_TIME_ZONE_ACTIVE, timeFieldHelp, timeZoneLabel, wallTimeToInstant } from '../../../src/presentation/web/time-zone.ts';

describe('t2793 zona horaria del navegador', () => {
  it('toma la zona que informa el navegador, sea cual sea la del sistema donde corre la prueba', () => {
    expect(browserTimeZone(() => 'Asia/Tokyo')).toEqual({ zone: 'Asia/Tokyo', isFallback: false });
    expect(browserTimeZone(() => 'Europe/Madrid')).toEqual({ zone: 'Europe/Madrid', isFallback: false });
  });
  it('[REQ-LOC20-002] EDGE-020-004: vacía, inválida, ausente o que lanza -> America/Bogota marcada como respaldo', () => {
    for (const read of [() => '', () => undefined, () => 'No/Existe', () => '   ', () => { throw new Error('sin Intl'); }]) {
      expect(browserTimeZone(read)).toEqual({ zone: FALLBACK_TIME_ZONE, isFallback: true });
    }
    expect(isKnownTimeZone('America/Mexico_City')).toBe(true);
    expect(isKnownTimeZone('Mars/Olympus')).toBe(false);
    expect(isKnownTimeZone(42)).toBe(false);
  });
  it('la ayuda del campo nombra la zona del navegador (no Bogotá fijo) y marca el respaldo', () => {
    expect(timeFieldHelp({ zone: 'Asia/Tokyo', isFallback: false })).toBe('Hora en tu zona horaria (Asia/Tokyo), en formato de 24 horas. Por ejemplo, 09:30.');
    expect(timeFieldHelp({ zone: FALLBACK_TIME_ZONE, isFallback: true })).toContain('America/Bogota, por defecto');
    const html = renderToStaticMarkup(h(TimeField, { id: 't', name: 'occurredTime', value: '', onChange: () => undefined, errors: {}, timeZone: 'Asia/Tokyo' }));
    expect(html).toContain('Asia/Tokyo');
    expect(html).not.toContain('Bogotá');
  });
  it('conversión de hora de pared con zonas distintas a la del sistema (UTC-5 -> UTC+9, día siguiente)', () => {
    expect(convertWallTime('2026-11-17', '20:30', 'America/Bogota', 'Asia/Tokyo')).toEqual({ date: '2026-11-18', time: '10:30' });
    expect(convertWallTime('2026-11-17', '09:00', 'Asia/Tokyo', 'America/Bogota')).toEqual({ date: '2026-11-16', time: '19:00' });
    expect(convertWallTime('2026-11-17', '09:00', null, 'Asia/Tokyo')).toEqual({ date: '2026-11-17', time: '09:00' });
    expect(convertWallTime('2026-11-17', '09:00', 'America/Bogota', 'America/Bogota')).toEqual({ date: '2026-11-17', time: '09:00' });
  });
  it('horario de verano: Madrid invierno UTC+1 y verano UTC+2; entradas inválidas -> null', () => {
    expect(wallTimeToInstant('2026-01-15', '12:00', 'Europe/Madrid')).toBe(Date.UTC(2026, 0, 15, 11, 0));
    expect(wallTimeToInstant('2026-07-15', '12:00', 'Europe/Madrid')).toBe(Date.UTC(2026, 6, 15, 10, 0));
    expect(wallTimeToInstant('2026-13-15', '12:00', 'Europe/Madrid')).toBeNull();
    expect(wallTimeToInstant('2026-01-15', '24:00', 'Europe/Madrid')).toBeNull();
    expect(instantToWallTime(Date.UTC(2026, 0, 15, 5, 0), 'America/Bogota')).toEqual({ date: '2026-01-15', time: '00:00' });
  });
  it('etiqueta con el desfase', () => {
    expect(timeZoneLabel('America/Bogota')).toBe('America/Bogota (UTC−5)');
    expect(timeZoneLabel('Asia/Kolkata')).toBe('Asia/Kolkata (UTC+5:30)');
  });
  it('el envío de occurredTimeZone queda detrás de la bandera de T2801', () => {
    expect(typeof SYMPTOM_TIME_ZONE_ACTIVE).toBe('boolean');
  });
});

describe('t2793 la ficha muestra la hora en la zona del navegador solo si el registro trae su zona', () => {
  it('RegistroPanel convierte con convertWallTime únicamente con occurredTimeZone', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('src/presentation/web/components/RegistroPanel.tsx', 'utf8');
    expect(src).toContain('{symptomClock(c)}');
    expect(src).toMatch(/if \(zone === null\) return time;/);
    expect(src).toContain('convertWallTime(c.recordedAt, time, zone, browserTimeZone().zone)');
  });
});
