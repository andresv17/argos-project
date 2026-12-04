import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkOccurredTimeZone, DEFAULT_OCCURRED_TIME_ZONE, effectiveOccurredTimeZone } from '../../src/domain/records/occurred-time-zone.ts';

/**
 * T2801 (020, Bloque D; REQ-LOC20-002, EDGE-020-004, NFR-020-003) — PARTE QUE NO DEPENDE DE LA FIRMA: validación pura de `occurredTimeZone` contra la base IANA del runtime. El cableado a casos de uso,
 * el respaldo 3.5.0 y su ida y vuelta esperan la firma de Neo de T2708 (contrato DRAFT) y la compilación del contrato; ver el reporte del bloque D.
 */
describe('t2801 validación de occurredTimeZone (dominio)', () => {
  it('ausente o null = sin zona (válido); la zona efectiva por defecto es America/Bogota', () => {
    expect(checkOccurredTimeZone(undefined)).toEqual({ ok: true, zone: null });
    expect(checkOccurredTimeZone(null)).toEqual({ ok: true, zone: null });
    expect([effectiveOccurredTimeZone(null), effectiveOccurredTimeZone(undefined), effectiveOccurredTimeZone('Asia/Tokyo')]).toEqual([DEFAULT_OCCURRED_TIME_ZONE, DEFAULT_OCCURRED_TIME_ZONE, 'Asia/Tokyo']);
  });
  it('zonas IANA reconocidas por el runtime (incluidas de tres segmentos y UTC)', () => {
    for (const zone of ['America/Bogota', 'America/Argentina/Buenos_Aires', 'Asia/Kolkata', 'Europe/Madrid', 'UTC', 'America/Indiana/Indianapolis']) expect(checkOccurredTimeZone(zone)).toEqual({ ok: true, zone });
  });
  it('rechaza zonas desconocidas, de forma inválida, vacías, demasiado largas y no cadenas, sin eco del valor', () => {
    for (const bad of ['Mars/Olympus', 'No/Existe', '', ' ', 'America/Bogota ', '../etc/passwd', 'America//Bogota', '<script>', 'a'.repeat(65), 'GMT+25', 42, true, {}, ['UTC']]) {
      const result = checkOccurredTimeZone(bad);
      expect(result).toEqual({ ok: false });
      expect(JSON.stringify(result)).not.toContain('Mars');
    }
  });
  it('la forma coincide con el patrón del contrato symptom-time-zone.schema.json', () => {
    const schema = JSON.parse(readFileSync('specs/020-pulido-ux-qr-localizacion/contracts/schemas/symptom-time-zone.schema.json', 'utf8')) as { $defs: { OccurredTimeZone: { pattern: string; maxLength: number } } };
    const pattern = new RegExp(schema.$defs.OccurredTimeZone.pattern);
    for (const zone of ['America/Bogota', 'America/Argentina/Buenos_Aires', 'UTC']) expect(pattern.test(zone)).toBe(true);
    for (const zone of ['../etc/passwd', 'America//Bogota', '<script>']) expect(pattern.test(zone)).toBe(false);
    expect(schema.$defs.OccurredTimeZone.maxLength).toBe(64);
  });
});
