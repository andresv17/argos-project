import { describe, expect, it } from 'vitest';
import { PROD_SCENE, loadAppConfigActivated as loadAppConfig } from '../fixtures/scene-config-fixtures.ts';

/**
 * D-1 de Neo (T269), superada en 024 (T4174, orden de Neo 2026-12-15): ARGOS_AUDIT_HMAC_SECRET ya no es obligatoria; la clave se deriva de ARGOS_MASTER_KEY. Si viene, se sigue validando su formato.
 * @implements REQ-AUD-001, SC-014, INV-ARCH-006
 */
const VALID_SECRET = 'ab'.repeat(32);
const PROD_MEDIA = { ARGOS_MEDIA_DRIVER: 'gcs', ARGOS_MEDIA_BUCKET: 'argos-test-media', COOKIE_SECURE: 'true', ARGOS_ORIGIN_VERIFY_SECRET: 'ab'.repeat(32), ...PROD_SCENE }; // T566 (SC-ALM-023): en production el driver de medios debe ser gcs con bucket.

describe('ARGOS_AUDIT_HMAC_SECRET opcional (derivada de la maestra desde 024) (src/infrastructure/config/app-config.ts)', () => {
  it.each(['development', 'production', undefined])('[REQ-AUD-001][SC-014] con NODE_ENV=%s y sin la variable, la configuración carga: la clave de auditoría se DERIVA de ARGOS_MASTER_KEY (024, T4174)', (nodeEnv) => {
    const config = loadAppConfig({ ...(nodeEnv === undefined ? {} : { NODE_ENV: nodeEnv, ...(nodeEnv === 'production' ? { ...PROD_MEDIA, ARGOS_ADMIN_EMAILS: 'admin.raiz@example.test' } : {}) }) });
    expect(config.auditHmacSecret).toBeNull();
  });

  it('[REQ-AUD-001] con NODE_ENV=test y sin la variable, la configuración carga (el servidor aplica la clave fija de prueba)', () => {
    expect(loadAppConfig({ NODE_ENV: 'test' }).auditHmacSecret).toBeNull();
  });

  it('[REQ-AUD-001][SC-014] con la variable presente se usa su valor, en desarrollo y en pruebas', () => {
    expect([
      loadAppConfig({ NODE_ENV: 'development', ARGOS_SCENE_QUOTA_HMAC_SECRET: 'c3'.repeat(32), ARGOS_AUDIT_HMAC_SECRET: VALID_SECRET }).auditHmacSecret,
      loadAppConfig({ NODE_ENV: 'test', ARGOS_SCENE_QUOTA_HMAC_SECRET: 'c3'.repeat(32), ARGOS_AUDIT_HMAC_SECRET: VALID_SECRET }).auditHmacSecret,
    ]).toEqual([VALID_SECRET, VALID_SECRET]);
  });

  it('[REQ-AUD-001][SC-014] un valor inválido no se copia al mensaje de error', () => {
    expect(() => loadAppConfig({ NODE_ENV: 'development', ARGOS_SCENE_QUOTA_HMAC_SECRET: 'c3'.repeat(32), ARGOS_AUDIT_HMAC_SECRET: 'mal-secreto' })).toThrowError(/^Configuración inválida: ARGOS_AUDIT_HMAC_SECRET\. Revisa \.env\.example\.$/);
  });
});
