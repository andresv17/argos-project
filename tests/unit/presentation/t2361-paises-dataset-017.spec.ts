import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { normalizeE164 } from '../../../src/domain/emergency/phone.ts';
import { DEFAULT_COUNTRY_ID, OTHER_COUNTRY_ID, PHONE_COUNTRIES, composeE164, splitE164 } from '../../../src/presentation/web/phone-e164.ts';

/**
 * T2361 (Feature 017, Bloque F, GH #125; PRUEBAS ROJAS hasta T2362; `/keymaker`): dataset estatico de paises (ISO 3166-1 alfa-2 + indicativo E.164), validacion del numero resultante sin regresion de
 * `ERR-QR12-PHONE-INVALID` y desempate de prefijos compartidos. Criterios D1, D2 y F2 del acta `claude/sati-017-T2360-2026-12-01.md` (research R-1; H-17-F1).
 *
 * Contrato que fija esta prueba para T2362: `src/presentation/web/phone-countries.ts` exporta `PHONE_COUNTRY_DATASET: readonly { id: string; name: string; dial: string; primary?: boolean }[]` (cabecera con fuente
 * ITU-T E.164 / ISO 3166-1 y fecha de corte AAAA-MM-DD); `phone-e164.ts` conserva `PHONE_COUNTRIES` (ahora derivado del dataset + `OTHER`), `OTHER_COUNTRY_ID`, `DEFAULT_COUNTRY_ID`, `composeE164` y `splitE164`.
 * `dial` es solo el codigo de pais (sin codigos de area). Guardas verdes HOY: el numero se compone y valida como antes (CO, MX, US, ES) y los rechazos del dominio no cambian.
 *
 * @implements REQ-UXC17-002, REQ-UXC17-003, EDGE-017-007, SC-017-008
 */
interface Row { readonly id: string; readonly name: string; readonly dial: string; readonly primary?: boolean }
const MODULE = 'src/presentation/web/phone-countries.ts';
const INVALID = 'ERR-QR12-PHONE-INVALID';

async function dataset(): Promise<readonly Row[]> {
  expect(existsSync(MODULE), `${MODULE} debe existir (T2362)`).toBe(true);
  const mod = (await import(/* @vite-ignore */ `../../../${MODULE}`)) as { PHONE_COUNTRY_DATASET?: readonly Row[] };
  expect(Array.isArray(mod.PHONE_COUNTRY_DATASET), 'PHONE_COUNTRY_DATASET debe estar exportado').toBe(true);
  return mod.PHONE_COUNTRY_DATASET as readonly Row[];
}
const codeOf = (fn: () => unknown): string | null => {
  try {
    fn();
    return null;
  } catch (error) {
    return (error as { code?: string }).code ?? 'sin-code';
  }
};

describe('T2361 (1) dataset ISO 3166-1 con indicativo E.164 (D1, REQ-UXC17-002, REQ-UXC17-003)', () => {
  it('[REQ-UXC17-003] [D1] al menos 240 entradas, id ISO alfa-2 unico, indicativo 1-4 digitos sin 0 inicial y nombre en espanol no vacio', async () => {
    const rows = await dataset();
    expect(rows.length).toBeGreaterThanOrEqual(240);
    const ids = rows.map((r) => r.id);
    expect(new Set(ids).size, 'sin ISO duplicados').toBe(ids.length);
    for (const r of rows) {
      expect(r.id, r.id).toMatch(/^[A-Z]{2}$/);
      expect(r.dial, r.id).toMatch(/^[1-9][0-9]{0,3}$/);
      expect(r.name.trim(), r.id).not.toBe('');
    }
    expect(ids).not.toContain(OTHER_COUNTRY_ID);
  });

  it('[D1] Colombia es +57 y los paises del catalogo base y de territorios con prefijo propio estan presentes', async () => {
    const byId = new Map((await dataset()).map((r) => [r.id, r]));
    const expected: Record<string, string> = {
      CO: '57', MX: '52', US: '1', ES: '34', AR: '54', CL: '56', PE: '51', EC: '593', CA: '1', PR: '1', DO: '1', JM: '1', RU: '7', KZ: '7', GB: '44', JE: '44', GG: '44', IM: '44', FR: '33', DE: '49',
      JP: '81', CN: '86', IN: '91', BR: '55', AU: '61', ZA: '27', TR: '90', AE: '971', IL: '972', EG: '20', NZ: '64', VA: '379', RE: '262', YT: '262', NO: '47', SJ: '47', FI: '358', AX: '358',
    };
    for (const [id, dial] of Object.entries(expected)) expect(byId.get(id)?.dial, id).toBe(dial);
    expect(byId.get('CO')?.name).toBe('Colombia');
    expect(byId.get('US')?.name).toContain('Estados Unidos');
    expect(byId.get('DE')?.name).toBe('Alemania');
    expect(byId.get('ES')?.name).toBe('España');
    expect(byId.get('JP')?.name).toBe('Japón');
  });

  it('[D1][NFR-017-003] la cabecera del modulo cita la fuente (ITU-T E.164 / ISO 3166-1) y una fecha de corte', () => {
    expect(existsSync(MODULE), `${MODULE} debe existir (T2362)`).toBe(true);
    const head = readFileSync(MODULE, 'utf8').split('\n').slice(0, 25).join('\n');
    expect(head).toMatch(/E\.164/);
    expect(head).toMatch(/ISO 3166-1/);
    expect(head).toMatch(/20\d\d-\d\d-\d\d/);
  });

  it('[D1] PHONE_COUNTRIES (phone-e164.ts) pasa a derivarse del dataset: >= 240 paises + «Otro país» al final; DEFAULT_COUNTRY_ID sigue siendo CO', () => {
    expect(PHONE_COUNTRIES.length).toBeGreaterThanOrEqual(241);
    expect(PHONE_COUNTRIES[PHONE_COUNTRIES.length - 1]?.id).toBe(OTHER_COUNTRY_ID);
    expect(PHONE_COUNTRIES.find((c) => c.id === 'CO')).toMatchObject({ dial: '57' });
    expect(DEFAULT_COUNTRY_ID).toBe('CO');
  });
});

describe('T2361 (4) prefijos compartidos: ISO distingue, desempate por prefijo mas largo y pais primary (D2, EDGE-017-007)', () => {
  it('[D2] varios paises comparten +1 (EE. UU., Canada, Puerto Rico...) y cada indicativo compartido tiene EXACTAMENTE un pais primary', async () => {
    const rows = await dataset();
    const plus1 = rows.filter((r) => r.dial === '1');
    expect(plus1.length).toBeGreaterThanOrEqual(2);
    expect(plus1.map((r) => r.id)).toEqual(expect.arrayContaining(['US', 'CA', 'PR']));
    const byDial = new Map<string, Row[]>();
    for (const r of rows) byDial.set(r.dial, [...(byDial.get(r.dial) ?? []), r]);
    for (const [dial, group] of byDial) if (group.length > 1) expect(group.filter((r) => r.primary === true).length, `+${dial}`).toBe(1);
    expect(rows.find((r) => r.id === 'US')?.primary).toBe(true);
    expect(rows.find((r) => r.id === 'RU')?.primary).toBe(true);
    expect(rows.find((r) => r.id === 'GB')?.primary).toBe(true);
  });

  it('[D2][EDGE-017-007] splitE164: +1 -> EE. UU.; +1787 (Puerto Rico) recarga como EE. UU.; +7 -> Rusia (tambien Kazajistan); el resto del numero se conserva', () => {
    expect(splitE164('+14155550123')).toEqual({ countryId: 'US', national: '4155550123' });
    expect(splitE164('+17875550123')).toEqual({ countryId: 'US', national: '7875550123' });
    expect(splitE164('+79161234567')).toEqual({ countryId: 'RU', national: '9161234567' });
    expect(splitE164('+77011234567')).toEqual({ countryId: 'RU', national: '7011234567' });
    expect(splitE164('+442071234567')).toEqual({ countryId: 'GB', national: '2071234567' });
  });

  it('[D2] splitE164 elige el prefijo mas largo y, en empate, el primary (propiedad sobre todo el dataset)', async () => {
    const rows = await dataset();
    const dials = [...new Set(rows.map((r) => r.dial))];
    for (const row of rows) {
      const e164 = `+${row.dial}5551234567`;
      const longest = Math.max(...dials.filter((d) => e164.startsWith(`+${d}`)).map((d) => d.length));
      const candidates = rows.filter((r) => r.dial.length === longest && e164.startsWith(`+${r.dial}`));
      const expected = candidates.length === 1 ? candidates[0] : candidates.find((r) => r.primary === true);
      expect(splitE164(e164).countryId, e164).toBe(expected?.id);
    }
  });

  it('[D2][EDGE-017-007] elegir Puerto Rico compone +1 y el E.164 completo se valida como cualquier otro; recargar lo muestra como EE. UU. con el mismo numero', () => {
    const composed = composeE164('PR', '787 555 0123');
    expect(composed).toEqual({ ok: true, e164: '+17875550123' });
    expect(codeOf(() => normalizeE164('+17875550123'))).toBeNull();
    expect(splitE164('+17875550123').national).toBe('7875550123');
    expect(composeE164('CA', '(416) 555-0100')).toEqual({ ok: true, e164: '+14165550100' });
  });
});

describe('T2361 (3) el numero resultante se valida igual que hoy; ERR-QR12-PHONE-INVALID no regresa (F2, REQ-UXC17-002)', () => {
  it('[F2] cada pais del dataset compone un E.164 que el dominio acepta sin cambios (normalizeE164 es identidad) y se descompone a un pais con el mismo indicativo', async () => {
    for (const row of await dataset()) {
      const composed = composeE164(row.id, '3001234567');
      expect(composed, row.id).toEqual({ ok: true, e164: `+${row.dial}3001234567` });
      const e164 = (composed as { e164: string }).e164;
      expect(normalizeE164(e164), row.id).toBe(e164);
      expect(PHONE_COUNTRIES.find((c) => c.id === splitE164(e164).countryId)?.dial, row.id).toBe(row.dial);
    }
  });

  it('[F2] rechazos de composicion sin cambios en paises nuevos: prefijo repetido, letras y «Otro país» sin +', () => {
    expect(composeE164('DE', '+49 30 1234567')).toEqual({ ok: false, reason: 'repeated-prefix' });
    expect(composeE164('DE', '0049 30 1234567')).toEqual({ ok: false, reason: 'repeated-prefix' });
    expect(composeE164('DE', '30 abc')).toEqual({ ok: false, reason: 'not-digits' });
    expect(composeE164(OTHER_COUNTRY_ID, '4930123456')).toEqual({ ok: false, reason: 'missing-plus' });
    expect(composeE164('DE', '   ')).toEqual({ ok: true, e164: null });
  });

  it('[F2][guarda verde] el dominio sigue rechazando con ERR-QR12-PHONE-INVALID lo no E.164 (sin eco) y el numero de Colombia se guarda igual', () => {
    for (const bad of ['3001234567', '+0123456789', '+57', '+57300abc4567', '+573001234567890123']) expect(codeOf(() => normalizeE164(bad)), bad).toBe(INVALID);
    expect(composeE164('CO', '300 123 4567')).toEqual({ ok: true, e164: '+573001234567' });
    expect(normalizeE164('+573001234567')).toBe('+573001234567');
  });
});
