import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * T3774 (023, R7, REQ-INV23-030, INV-023-013): contenedores, accesores y cableado de despliegue de los secretos del correo de listas y baja
 * (webhook de Resend, clave HMAC de baja y de supresión). Solo contenedores en Secret Manager (sin versiones), secretAccessor solo para argos-run,
 * viewer para argos-deployer y versión numérica en el despliegue (nunca latest, sin _PREV). Lectura estática del texto.
 */
const read = (p: string): string => readFileSync(join(process.cwd(), p), 'utf8');
const sm = read('terraform/secret_manager.tf');
const iam = read('terraform/iam.tf');
const yml = read('.github/workflows/deploy-argos.yml');
const code = yml.replace(/^\s*#.*$/gm, '');
const NAMES = ['email_webhook_secret', 'unsubscribe_hmac_secret', 'suppression_hmac_secret'] as const;

describe('T3774 secretos del correo de listas y baja', () => {
  it('REQ-INV23-030: declara los tres contenedores y ninguna versión (el valor no entra al state)', () => {
    for (const n of NAMES) expect(sm).toMatch(new RegExp(`resource "google_secret_manager_secret" "${n}"`));
    expect(sm).toContain('"${var.project_prefix}-email-webhook-secret"');
    expect(sm).toContain('"${var.project_prefix}-unsubscribe-hmac-secret"');
    expect(sm).toContain('"${var.project_prefix}-suppression-hmac-secret"');
    for (const n of NAMES) expect(sm).not.toMatch(new RegExp(`google_secret_manager_secret_version" "${n}"`));
    expect(sm).not.toMatch(/-prev"/);
  });
  it('secretAccessor solo para argos-run y viewer solo para argos-deployer', () => {
    for (const n of NAMES) {
      expect(iam).toMatch(new RegExp(`"run_${n}" \\{[^}]*secretAccessor[^}]*service_account\\.run\\.email`));
      expect(iam).toMatch(new RegExp(`"deployer_secret_viewer_${n}" \\{[^}]*secretmanager\\.viewer[^}]*service_account\\.deployer\\.email`));
      expect(iam).not.toMatch(new RegExp(`"deployer_[a-z_]*${n}" \\{[^}]*secretAccessor`));
    }
  });
  it('el despliegue resuelve la versión numérica y la inyecta por --set-secrets, sin latest ni _PREV', () => {
    expect(code).toContain('add_email_list_secret EMAIL_WEBHOOK_SECRET argos-email-webhook-secret optional');
    expect(code).toContain('add_email_list_secret ARGOS_UNSUBSCRIBE_HMAC_SECRET argos-unsubscribe-hmac-secret required');
    expect(code).toContain('add_email_list_secret ARGOS_SUPPRESSION_HMAC_SECRET argos-suppression-hmac-secret required');
    expect(code).toContain('EMAIL_SECRET_FLAG="${EMAIL_SECRET_FLAG}${EMAIL_LISTS_SECRET_FLAG}"');
    expect(code).toMatch(/grep -Eq '\^\[0-9\]\+\$'/);
    expect(code).not.toMatch(/_PREV/);
    expect(code).not.toMatch(/(webhook|unsubscribe|suppression)[a-z-]*:latest/);
  });
  it('con Resend activo, las dos claves HMAC son obligatorias (aborta); sin Resend no lo son', () => {
    const resendIf = code.indexOf('if [ -n "$RESEND_API_KEY_VERSION" ]; then\n            add_email_list_secret ARGOS_UNSUBSCRIBE_HMAC_SECRET');
    expect(resendIf).toBeGreaterThan(0);
    expect(code).toMatch(/obligatorio con el correo de Resend activo; se aborta el despliegue/);
  });
});
