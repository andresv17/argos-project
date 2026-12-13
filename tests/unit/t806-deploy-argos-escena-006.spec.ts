import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * T806 [N2] (INV-ESC6-013; REQ-ESC6-031; SC-ESC6-034, SC-ESC6-092; R-LINK-006-3; N2-08):
 * deploy-argos.yml lleva las variables ARGOS_SCENE_* no secretas en --set-env-vars (que reemplaza todo el entorno),
 * nunca ARGOS_SCENE_DRIVER=real y ningún secreto nuevo. Pruebas estáticas por lectura del texto.
 */
const text = readFileSync(join(process.cwd(), '.github', 'workflows', 'deploy-argos.yml'), 'utf8');
const body = text.replace(/^\s*#.*$/gm, '');
const deployCmd = body.slice(body.indexOf('gcloud run deploy argos'));
const envFlag = (/--set-env-vars\s+"([^"]*)"/.exec(deployCmd)?.[1] ?? '');
const pairs = envFlag.split(',').map((x) => x.trim()).filter((x) => x !== '');
const keys = pairs.map((x) => x.split('=')[0] ?? '');
const val = (k: string): string => {
  const p = pairs.find((x) => x.startsWith(`${k}=`));
  return p === undefined ? '' : p.slice(k.length + 1);
};

describe('deploy-argos.yml con la 006 (T806)', () => {
  it('declara las variables ARGOS_SCENE_* no secretas de plan.md 1.3 en --set-env-vars', () => {
    for (const k of ['ARGOS_SCENE_DRIVER', 'ARGOS_SCENE_GEN_TIMEOUT_SECONDS', 'ARGOS_SCENE_QUEUE', 'ARGOS_SCENE_TASKS_SA_EMAIL', 'ARGOS_SCENE_WORKER_URL', 'ARGOS_SCENE_PROJECT_ID']) {
      expect(keys).toContain(k);
    }
  });

  it('fija el driver en real con modelo y región, sin clave de API (T952, D6-22; sustituye a «fake y nunca real» de R-LINK-006-3)', () => {
    expect(val('ARGOS_SCENE_DRIVER')).toBe('real');
    expect(val('ARGOS_SCENE_MODEL')).toBe('gemini-2.5-flash-image');
    expect(val('ARGOS_SCENE_LOCATION')).toBe('us-central1');
    // D9-30 (8) / T1316 sustituye la prohibición: GEMINI_API_KEY solo por secreto y versión numérica opcional, nunca latest ni x-goog-api-key.
    expect(body).not.toMatch(/x-goog-api-key/);
    expect(body).toMatch(/GEMINI_API_KEY=argos-gemini-api-key:\$\{GEMINI_API_KEY_VERSION\}/);
    expect(body).not.toMatch(/argos-gemini-api-key:latest/);
    expect(body).not.toMatch(/GEMINI_API_KEY=[^a]/);
  });

  it('usa valores dentro de rango y de forma segura para la URL del worker', () => {
    expect(keys.filter((k) => /^ARGOS_SCENE_(?:MAX_PETS|QUOTA_MAX)$/.test(k))).toEqual([]); // 017 AD-17-31: variables retiradas
    expect(val('ARGOS_SCENE_GEN_TIMEOUT_SECONDS')).toBe('90');
    expect(val('ARGOS_SCENE_QUEUE')).toBe('argos-scene');
    expect(val('ARGOS_SCENE_WORKER_URL')).toMatch(/^\$\{?OIDC_AUDIENCE\}?\/internal\/scene-worker$/);
    expect(val('ARGOS_SCENE_TASKS_SA_EMAIL')).toMatch(/^\$\{?ARGOS_SCENE_TASKS_SA_EMAIL\}?$/);
    expect(body).toMatch(/ARGOS_SCENE_TASKS_SA_EMAIL:\s*argos-scene-tasks@\$\{\{\s*vars\.TF_VAR_project_id\s*\}\}\.iam\.gserviceaccount\.com/);
  });

  it('conserva las variables previas (el flag reemplaza todo el entorno) y las ARGOS_SHARE_* intactas', () => {
    for (const k of ['COOKIE_SECURE', 'ARGOS_SCHEDULER_EMAIL', 'ARGOS_OIDC_AUDIENCE', 'ARGOS_PUBLIC_BASE_URL', 'ARGOS_MEDIA_DRIVER', 'ARGOS_MEDIA_BUCKET']) {
      expect(keys).toContain(k);
    }
    const secrets = /--set-secrets\s+"([^"]*)"/.exec(deployCmd)?.[1] ?? '';
    expect(secrets).toContain('ARGOS_SHARE_IP_HMAC_SECRET=argos-share-ip-hmac-secret:${SHARE_HMAC_VERSION}');
    // Feature 012, Bloque E: la única ARGOS_SHARE_* del entorno es la bandera de la Fase 1 (creación PETS), fijada a true (cutover único autorizado por Neo).
    expect(keys.filter((k) => k.startsWith('ARGOS_SHARE_'))).toEqual(['ARGOS_SHARE_PETS_CREATE_ENABLED']);
    expect(/--set-env-vars\s+"[^"]*,ARGOS_SHARE_PETS_CREATE_ENABLED=true[,"]/.test(deployCmd)).toBe(true);
  });

  it('no añade secretos de la escena salvo el HMAC dedicado de la cuota por correo (017, AD-17-30): --set-secrets conserva los 3 existentes más GOOGLE_OAUTH_CLIENT_SECRET (008), ARGOS_ADMIN_EMAILS (009, GH:#19) y ARGOS_SCENE_QUOTA_HMAC_SECRET', () => {
    const secrets = /--set-secrets\s+"([^"]*)"/.exec(deployCmd)?.[1] ?? '';
    expect(secrets.split(',').map((x) => x.split('=')[0]).sort()).toEqual([
      'ARGOS_ADMIN_EMAILS',
      'ARGOS_AUDIT_HMAC_SECRET',
      'ARGOS_ORIGIN_VERIFY_SECRET', // 018 T2516 (R3): verificación de origen obligatoria, versión numérica literal en --set-secrets
      'ARGOS_SCENE_QUOTA_HMAC_SECRET',
      'ARGOS_SHARE_IP_HMAC_SECRET',
      'DATABASE_URL',
      'GOOGLE_OAUTH_CLIENT_SECRET',
    ]);
    // 023: ARGOS_INVITE_EMAIL_ENC_KEY_VERSION es solo el numero de version (1) del cifrado de invitaciones; el secreto va por --set-secrets.
    expect(envFlag.replace('ARGOS_INVITE_EMAIL_ENC_KEY_VERSION=1', '')).not.toMatch(/SECRET|TOKEN|PASSWORD|KEY/i);
  });
});
