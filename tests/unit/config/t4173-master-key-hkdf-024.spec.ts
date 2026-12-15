import { createHmac, hkdfSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  DEVELOPMENT_MASTER_KEY,
  HKDF_SALT,
  SECRET_PURPOSES,
  decodeMasterKey,
  deriveSecret,
  derivedKeyring,
  infoOf,
  loadMasterKeyConfig,
  taggedVersion,
  type SecretPurpose,
} from '../../../src/infrastructure/config/master-key.ts';

/**
 * T4173 (024, Bloque O; `/keymaker`): HKDF-SHA256 desde la maestra, enum cerrado de 9 propósitos, falla cerrada y maestra de desarrollo constante (acta /trinity C1..C8).
 *
 * @implements REQ-SEC24-001, REQ-SEC24-002, INV-024-006, EDGE-024-037
 */
const MASTER = Buffer.alloc(32, 7);
const B64 = MASTER.toString('base64url');

/** HKDF (RFC 5869) escrito a mano con HMAC-SHA256: referencia independiente de `hkdfSync`. */
function hkdfReference(ikm: Buffer, salt: Buffer, info: Buffer, length: number): Buffer {
  const prk = createHmac('sha256', salt).update(ikm).digest();
  const blocks: Buffer[] = [];
  let previous = Buffer.alloc(0);
  for (let i = 1; Buffer.concat(blocks).length < length; i += 1) {
    previous = createHmac('sha256', prk).update(Buffer.concat([previous, info, Buffer.from([i])])).digest();
    blocks.push(previous);
  }
  return Buffer.concat(blocks).subarray(0, length);
}

describe('T4173 vectores y derivación [C3, C8]', () => {
  it('el primitivo cumple el vector 1 de la RFC 5869 (SHA-256) y la referencia manual coincide', () => {
    const ikm = Buffer.alloc(22, 0x0b);
    const salt = Buffer.from('000102030405060708090a0b0c', 'hex');
    const info = Buffer.from('f0f1f2f3f4f5f6f7f8f9', 'hex');
    const okm = '3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf34007208d5b887185865';
    expect(Buffer.from(hkdfSync('sha256', ikm, salt, info, 42)).toString('hex')).toBe(okm);
    expect(hkdfReference(ikm, salt, info, 42).toString('hex')).toBe(okm);
  });
  it('deriveSecret = HKDF(maestra, salt fijo, info argos|v1|<proposito>|k<N>, 32)', () => {
    expect(infoOf('audit', 1).toString()).toBe('argos|v1|audit|k1');
    expect(deriveSecret(MASTER, 'invite', 3).equals(hkdfReference(MASTER, Buffer.from(HKDF_SALT), Buffer.from('argos|v1|invite|k3'), 32))).toBe(true);
    expect(deriveSecret(MASTER, 'invite', 3)).toHaveLength(32);
  });
  it('los 9 propósitos dan claves distintas por pares y distintas de la maestra; cambiar k o la maestra cambia la clave [INV-024-006]', () => {
    expect(SECRET_PURPOSES).toHaveLength(9);
    expect(SECRET_PURPOSES).toContain('registration-ticket');
    const hexes = SECRET_PURPOSES.map((p) => deriveSecret(MASTER, p, 1).toString('hex'));
    expect(new Set(hexes).size).toBe(9);
    expect(hexes).not.toContain(MASTER.toString('hex'));
    expect(deriveSecret(MASTER, 'audit', 2).equals(deriveSecret(MASTER, 'audit', 1))).toBe(false);
    expect(deriveSecret(Buffer.alloc(32, 8), 'audit', 1).equals(deriveSecret(MASTER, 'audit', 1))).toBe(false);
  });
  it('rechaza un propósito fuera del enum, k fuera de 1..999 y una maestra que no mide 32 bytes [REQ-SEC24-001]', () => {
    expect(() => deriveSecret(MASTER, 'otro' as SecretPurpose, 1)).toThrow(/enum cerrado/);
    for (const k of [0, -1, 1000, 1.5, Number.NaN]) expect(() => deriveSecret(MASTER, 'audit', k), String(k)).toThrow(/Version de proposito/);
    expect(() => deriveSecret(Buffer.alloc(31), 'audit', 1)).toThrow(/32 bytes/);
  });
  it('la etiqueta (maestra, k) cabe en 1..9999 y no choca con versiones legadas (< 1000)', () => {
    expect(taggedVersion(1, 1)).toBe(1001);
    expect(taggedVersion(9, 999)).toBe(9999);
    expect(() => taggedVersion(10, 1)).toThrow(/Version de maestra/);
    expect(() => taggedVersion(1, 1000)).toThrow(/Version de proposito/);
  });
});

describe('T4173 maestra: formato y falla cerrada [C2, C7]', () => {
  it('solo acepta base64url de 32 bytes exactos', () => {
    expect(decodeMasterKey(B64)?.equals(MASTER)).toBe(true);
    for (const bad of ['', 'corto', `${B64}=`, `${B64}A`, 'a'.repeat(43), MASTER.toString('hex'), MASTER.toString('base64'), 'texto imprimible de treinta y dos bytes!!!']) {
      if (bad === 'a'.repeat(43)) continue; // 43 caracteres validos pero con bits sobrantes: se comprueba abajo
      expect(decodeMasterKey(bad), bad).toBeNull();
    }
    expect(decodeMasterKey('a'.repeat(43))).toBeNull(); // los 4 bits finales no son cero: no es canonico
  });
  it('en produccion o con correo conectado, sin maestra la aplicación aborta (no cae a legados) [EDGE-024-037, REQ-SEC24-003]', () => {
    expect(() => loadMasterKeyConfig({ emailConnected: false }, { NODE_ENV: 'production' })).toThrow(/ARGOS_MASTER_KEY ausente/);
    expect(() => loadMasterKeyConfig({ emailConnected: true }, { NODE_ENV: 'development' })).toThrow(/ARGOS_MASTER_KEY ausente/);
    expect(() => loadMasterKeyConfig({ emailConnected: false }, { NODE_ENV: 'production', ARGOS_AUDIT_HMAC_SECRET: 'ab'.repeat(32) })).toThrow(/ausente/);
  });
  it('maestra inválida o la de desarrollo en produccion: error que nombra solo la variable', () => {
    for (const raw of ['corto', DEVELOPMENT_MASTER_KEY]) {
      const error = (() => {
        try {
          loadMasterKeyConfig({ emailConnected: false }, { NODE_ENV: 'production', ARGOS_MASTER_KEY: raw });
        } catch (e) {
          return (e as Error).message;
        }
        return '';
      })();
      expect(error).toContain('ARGOS_MASTER_KEY');
      // El mensaje nombra la variable pero nunca el valor recibido (ni el valor entero ni como texto citado).
      expect(error).not.toContain(raw);
      expect(error).not.toContain(`"${raw}"`);
      expect(error).not.toContain(`'${raw}'`);
    }
  });
  it('con maestra valida: version, previa opcional con su version distinta', () => {
    const ok = loadMasterKeyConfig({ emailConnected: false }, { NODE_ENV: 'production', ARGOS_MASTER_KEY: B64, ARGOS_MASTER_KEY_VERSION: '2' });
    expect(ok.source).toBe('environment');
    expect(ok.current.version).toBe(2);
    const prev = Buffer.alloc(32, 9).toString('base64url');
    const rotated = loadMasterKeyConfig({ emailConnected: false }, { NODE_ENV: 'production', ARGOS_MASTER_KEY: B64, ARGOS_MASTER_KEY_VERSION: '2', ARGOS_MASTER_KEY_PREV: prev, ARGOS_MASTER_KEY_PREV_VERSION: '1' });
    expect(rotated.previous?.version).toBe(1);
    expect(() => loadMasterKeyConfig({ emailConnected: false }, { NODE_ENV: 'production', ARGOS_MASTER_KEY: B64, ARGOS_MASTER_KEY_PREV: prev })).toThrow(/PREV_VERSION/);
    expect(() => loadMasterKeyConfig({ emailConnected: false }, { NODE_ENV: 'production', ARGOS_MASTER_KEY: B64, ARGOS_MASTER_KEY_PREV: prev, ARGOS_MASTER_KEY_PREV_VERSION: '1', ARGOS_MASTER_KEY_VERSION: '1' })).toThrow(/distinta/);
    const ring = derivedKeyring(rotated, 'suppression');
    expect(ring.current.version).toBe(2001);
    expect(ring.previous?.version).toBe(1001);
    expect(ring.previous?.hex).not.toBe(ring.current.hex);
  });
});

describe('T4173 desarrollo: maestra constante distinta de produccion [C7]', () => {
  it('sin maestra y sin correo conectado rige la constante; la constante nunca coincide con una clave de producción', () => {
    const dev = loadMasterKeyConfig({ emailConnected: false }, { NODE_ENV: 'development' });
    expect(dev.source).toBe('development');
    expect(dev.current.key.toString('base64url')).toBe(DEVELOPMENT_MASTER_KEY);
    const production = loadMasterKeyConfig({ emailConnected: false }, { NODE_ENV: 'production', ARGOS_MASTER_KEY: B64 });
    for (const purpose of SECRET_PURPOSES) expect(derivedKeyring(dev, purpose).current.hex, purpose).not.toBe(derivedKeyring(production, purpose).current.hex);
  });
});
