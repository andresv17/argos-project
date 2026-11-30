import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CryptoOneTimeTokenEntropyAdapter } from '../../src/infrastructure/adapters/crypto-one-time-token-entropy.adapter.ts';
import { PID_23, PID_24, PID_24_B, PID_8, loadGovernanceModule } from '../fixtures/admin-governance-015.ts';

/**
 * T2073 (Feature 015, Bloque F, GH #91; PRUEBAS ROJAS hasta T2075; `/keymaker`): dominio puro de `person_id` (`src/domain/admin/person-id.ts`, módulo AUSENTE: rojo por ausencia). Formato `^[A-Za-z0-9_-]{8,64}$`, forma canónica en
 * minúsculas (M-4), máscara `abc…xyz` SOLO si la longitud es >= 24 (TRI-F-25, INV-ADM15-006, RD-03) y generación con CSPRNG de 18 bytes -> 24 caracteres base64url (TRI-F-17, RD-05).
 * API supuesta (derivada de `plan.md` y del contrato): `isValidPersonId`, `canonicalPersonId`, `maskPersonId`, `generatePersonId(randomBytes?)`, `PERSON_ID_MASK_MIN_LENGTH`.
 *
 * @implements REQ-ADM15-002, INV-ADM15-006, TRI-F-17, TRI-F-25, RD-03, RD-05
 * Cubre SC-015-033, SC-015-034
 */
interface PersonIdModule {
  isValidPersonId(value: unknown): boolean;
  canonicalPersonId(value: string): string;
  maskPersonId(value: string): string | null;
  generatePersonId(entropy: { nextEntropyBytes(length: number): Uint8Array }): string;
  readonly PERSON_ID_MASK_MIN_LENGTH: number;
}
const load = (): Promise<PersonIdModule> => loadGovernanceModule<PersonIdModule>('person-id');
const ELLIPSIS = '…';

describe('T2073 person-id: formato y forma canónica (M-4, TRI-F-17)', () => {
  it('[REQ-ADM15-002] acepta 8 y 64 caracteres del alfabeto [A-Za-z0-9_-] y rechaza 7, 65, espacios, acentos, puntos y no cadenas', async () => {
    const m = await load();
    expect(m.isValidPersonId('a'.repeat(8))).toBe(true);
    expect(m.isValidPersonId('Z_-9'.repeat(16))).toBe(true);
    expect(m.isValidPersonId('a'.repeat(7))).toBe(false);
    expect(m.isValidPersonId('a'.repeat(65))).toBe(false);
    for (const bad of ['persona 0001', 'persona.0001', 'personá_0001', 'persona/0001', '', ' '.repeat(10), 'abcdefgh\n']) expect(m.isValidPersonId(bad), JSON.stringify(bad)).toBe(false);
    for (const bad of [null, undefined, 12345678, {}, ['abcdefgh']]) expect(m.isValidPersonId(bad), String(bad)).toBe(false);
  });

  it('[M-4][EDGE-015-050] la forma canónica es minúsculas: AbC12345 y abc12345 son la MISMA persona; el original no se altera', async () => {
    const m = await load();
    expect(m.canonicalPersonId('AbC12345')).toBe('abc12345');
    expect(m.canonicalPersonId('abc12345')).toBe(m.canonicalPersonId('ABC12345'));
    expect(m.canonicalPersonId(PID_24)).toBe(PID_24.toLowerCase());
    expect(m.canonicalPersonId('Ab_-9Z12')).toBe('ab_-9z12');
  });
});

describe('T2073 person-id: máscara solo desde 24 caracteres (TRI-F-25, INV-ADM15-006, RD-03)', () => {
  it('[SC-015-033] el umbral de máscara es 24', async () => {
    expect((await load()).PERSON_ID_MASK_MIN_LENGTH).toBe(24);
  });

  it('[TRI-F-25] longitudes 8 y 23: ningún fragmento (null); 24 y 64: abc…xyz con 3 + 3 caracteres (<= 25 % visible)', async () => {
    const m = await load();
    expect(m.maskPersonId(PID_8)).toBe(null);
    expect(m.maskPersonId(PID_23)).toBe(null);
    expect(m.maskPersonId(PID_24)).toBe(`${PID_24.slice(0, 3)}${ELLIPSIS}${PID_24.slice(-3)}`);
    const long = 'A1b2C3d4'.repeat(8); // 64
    const masked = m.maskPersonId(long)!;
    expect(masked).toBe(`${long.slice(0, 3)}${ELLIPSIS}${long.slice(-3)}`);
    expect(masked.length).toBe(7);
    expect((masked.length - 1) / long.length).toBeLessThanOrEqual(0.25);
  });

  it('[TRI-F-25] la máscara de 24 caracteres deja visible como máximo el 25 % y no contiene el centro del valor', async () => {
    const m = await load();
    const masked = m.maskPersonId(PID_24_B)!;
    expect(masked.replace(ELLIPSIS, '').length / PID_24_B.length).toBeLessThanOrEqual(0.25);
    expect(PID_24_B.slice(3, -3)).not.toContain(masked);
    expect(masked).not.toContain(PID_24_B.slice(3, 6));
  });
});

describe('T2073 person-id: «Generar» con CSPRNG de 18 bytes (TRI-F-17, RD-05)', () => {
  it('[TRI-F-17] 18 bytes -> 24 caracteres base64url, válidos como person_id', async () => {
    const m = await load();
    let asked = 0;
    const value = m.generatePersonId({
      nextEntropyBytes: (n) => {
        asked = n;
        return new Uint8Array(n).fill(0xff);
      },
    });
    expect(asked).toBe(18);
    expect(value).toBe('_'.repeat(24));
    expect(m.isValidPersonId(value)).toBe(true);
    expect(m.generatePersonId({ nextEntropyBytes: () => new Uint8Array(18) })).toBe('A'.repeat(24));
  });

  it('[TRI-F-17] dos generaciones consecutivas con el CSPRNG real son distintas, de 24 caracteres base64url', async () => {
    const m = await load();
    const a = m.generatePersonId(new CryptoOneTimeTokenEntropyAdapter());
    const b = m.generatePersonId(new CryptoOneTimeTokenEntropyAdapter());
    expect(a).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(b).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(a).not.toBe(b);
  });

  it('[TRI-F-17] el módulo recibe la entropía inyectada (puerto), no importa node:crypto y nunca usa Math.random', async () => {
    await load();
    const source = readFileSync(new URL('../../src/domain/admin/person-id.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/Math\.random/);
    expect(source).toMatch(/nextEntropyBytes/);
    expect(source).not.toMatch(/from 'node:crypto'|randomBytes\(/);
  });
});
