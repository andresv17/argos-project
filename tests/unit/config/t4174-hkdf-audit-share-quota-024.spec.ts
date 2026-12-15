import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HmacAuditPseudonymAdapter } from '../../../src/infrastructure/adapters/hmac-audit-pseudonym.adapter.ts';
import { HmacSceneQuotaKeyAdapter, SCENE_QUOTA_SECRET_PATTERN } from '../../../src/infrastructure/adapters/hmac-scene-quota-key.adapter.ts';
import { SECRET_PURPOSES, derivedKeyring, loadMasterKeyConfig, MIGRATION_WINDOW_OPEN } from '../../../src/infrastructure/config/master-key.ts';

/**
 * T4174 al 100% (024; orden de Neo 2026-12-15, deuda HKDF residual rechazada): `audit`, `share-ip` y `scene-quota` derivan de `ARGOS_MASTER_KEY`; 9/9 propositos desde la maestra y ventana cerrada.
 *
 * @implements REQ-SEC24-002, INV-024-006, SC-024-013
 */
const env = (key: number, version?: string): Record<string, string | undefined> => ({ NODE_ENV: 'production', ARGOS_MASTER_KEY: Buffer.alloc(32, key).toString('base64url'), ...(version === undefined ? {} : { ARGOS_MASTER_KEY_VERSION: version }) });
const MASTER = loadMasterKeyConfig({ emailConnected: false }, env(7));
const HEX_64 = /^[0-9a-f]{64}$/;

describe('T4174: audit, share-ip y scene-quota derivan de la maestra (9/9)', () => {
  it('el enum cerrado tiene 9 propositos y los tres restantes producen claves hex de 32 bytes, deterministas y todas distintas entre si', () => {
    expect(SECRET_PURPOSES).toHaveLength(9);
    const hexes = SECRET_PURPOSES.map((p) => derivedKeyring(MASTER, p).current.hex);
    for (const hex of hexes) expect(hex).toMatch(HEX_64);
    expect(new Set(hexes).size).toBe(9);
    for (const purpose of ['audit', 'share-ip', 'scene-quota'] as const) expect(derivedKeyring(loadMasterKeyConfig({ emailConnected: false }, env(7)), purpose).current.hex).toBe(derivedKeyring(MASTER, purpose).current.hex);
  });

  it('otra maestra da otras claves y la version etiquetada es (maestra, k): 1001 con la version 1', () => {
    const other = loadMasterKeyConfig({ emailConnected: false }, env(8, '2'));
    for (const purpose of ['audit', 'share-ip', 'scene-quota'] as const) {
      expect(derivedKeyring(other, purpose).current.hex).not.toBe(derivedKeyring(MASTER, purpose).current.hex);
      expect(derivedKeyring(MASTER, purpose).current.version).toBe(1001);
      expect(derivedKeyring(other, purpose).current.version).toBe(2001);
    }
  });

  it('audit: la clave derivada cumple el patron del seudonimo HMAC y da un seudonimo estable distinto al de otro proposito', () => {
    const pseudonym = new HmacAuditPseudonymAdapter();
    const audit = derivedKeyring(MASTER, 'audit').current.hex;
    const a = pseudonym.hmacUserId('user-1', audit);
    expect(a).toBe(pseudonym.hmacUserId('user-1', audit));
    expect(a).not.toBe(pseudonym.hmacUserId('user-1', derivedKeyring(MASTER, 'share-ip').current.hex));
  });

  it('share-ip: la clave derivada es hexadecimal de 32 bytes valida para el HMAC de la IP del enlace y distinta de la de auditoria', () => {
    const share = derivedKeyring(MASTER, 'share-ip').current.hex;
    expect(share).toMatch(/^(?:[0-9a-fA-F]{2}){32,}$/);
    expect(share).not.toBe(derivedKeyring(MASTER, 'audit').current.hex);
  });

  it('scene-quota: el adaptador acepta la clave derivada, deriva claves de cuota estables y distintas de las que daria otro proposito', () => {
    const quota = derivedKeyring(MASTER, 'scene-quota').current.hex;
    expect(quota).toMatch(SCENE_QUOTA_SECRET_PATTERN);
    const adapter = new HmacSceneQuotaKeyAdapter(quota);
    const other = new HmacSceneQuotaKeyAdapter(derivedKeyring(MASTER, 'audit').current.hex);
    expect(adapter.derive('user:u-1')).toBe(adapter.derive('user:u-1'));
    expect(adapter.derive('user:u-1')).not.toBe(other.derive('user:u-1'));
  });

  it('la rotacion de la maestra (_PREV) entrega tambien la clave anterior de cada proposito', () => {
    const rotating = loadMasterKeyConfig({ emailConnected: false }, { ...env(9, '2'), ARGOS_MASTER_KEY_PREV: Buffer.alloc(32, 7).toString('base64url'), ARGOS_MASTER_KEY_PREV_VERSION: '1' });
    for (const purpose of ['audit', 'share-ip', 'scene-quota'] as const) expect(derivedKeyring(rotating, purpose).previous?.hex).toBe(derivedKeyring(MASTER, purpose).current.hex);
  });

  it('la ventana de migracion esta cerrada y el servidor ya no lee las variables legadas de auditoria, IP del enlace ni cuota', () => {
    expect(MIGRATION_WINDOW_OPEN).toBe(false);
    const server = readFileSync(join(process.cwd(), 'src', 'infrastructure', 'http', 'server.ts'), 'utf8');
    expect(server).toContain("derivedKeyring(master, 'audit')");
    expect(server).toContain("derivedKeyring(master, 'share-ip')");
    expect(server).toContain("derivedKeyring(master, 'scene-quota')");
    expect(server).not.toMatch(/config\.auditHmacSecret|quotaHmacSecret|loadShareConfig/);
  });
});
