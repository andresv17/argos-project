import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * T489 / D-30 (REQ-IAC-006, REQ-CICD-009, REQ-CICD-012): argos-deployer@ lee solo metadatos de sus 2 secretos
 * (secretmanager.viewer a nivel de secreto, sin versions.access) y el binding WIF no usa comodines.
 * Pruebas estaticas por lectura (Terraform no se ejecuta aqui).
 */
const read = (f: string): string => readFileSync(join(process.cwd(), 'terraform', f), 'utf8').replace(/^\s*(#|\/\/).*$/gm, '');
const iam = (): string => read('iam.tf');
const blocks = (): Array<{ type: string; name: string; body: string }> =>
  [...iam().matchAll(/resource\s+"([a-z0-9_]+)"\s+"([a-z0-9_]+)"\s*\{([^]*?)\n\}/g)].map((m) => ({
    type: m[1] ?? '',
    name: m[2] ?? '',
    body: m[3] ?? '',
  }));
const viewer = () =>
  blocks().filter((b) => b.type === 'google_secret_manager_secret_iam_member' && /roles\/secretmanager\.viewer/.test(b.body));

describe('terraform/iam.tf: permisos de secretos del deployer y binding WIF (T489, D-30)', () => {
  it('exactamente 16 recursos secretmanager.viewer (023 T3774 añade email_webhook_secret, unsubscribe_hmac_secret y suppression_hmac_secret) (023 T3637 añade resend_api_key e invite_hmac_secret) (017 AD-17-30 añade scene_quota_hmac_secret) (D9-30 (8) / T1316 añade gemini_api_key; Feature 012 Bloque D añade phone_hmac_key; H-01 añade origin_verify_secret, solo metadatos), del deployer, sobre admin_emails, database_url, audit_hmac_secret, share_ip_hmac_secret, google_oauth_client_secret, origin_verify_secret, gemini_api_key y phone_hmac_key', () => {
    const v = viewer();
    expect(v.map((b) => b.name).sort()).toEqual(['deployer_secret_viewer_admin_emails', 'deployer_secret_viewer_audit_hmac', 'deployer_secret_viewer_database_url', 'deployer_secret_viewer_email_webhook_secret', 'deployer_secret_viewer_gemini_api_key', 'deployer_secret_viewer_google_oauth_client_secret', 'deployer_secret_viewer_invite_email_enc_key', 'deployer_secret_viewer_invite_hmac_secret', 'deployer_secret_viewer_master_key', 'deployer_secret_viewer_origin_verify_secret', 'deployer_secret_viewer_phone_hmac_key', 'deployer_secret_viewer_resend_api_key', 'deployer_secret_viewer_scene_quota_hmac', 'deployer_secret_viewer_share_ip_hmac', 'deployer_secret_viewer_suppression_hmac_secret', 'deployer_secret_viewer_unsubscribe_hmac_secret']);
    for (const b of v) {
      expect(b.body).toMatch(/member\s*=\s*"serviceAccount:\$\{google_service_account\.deployer\.email\}"/);
    }
    expect(v.map((b) => b.body.match(/secret_id\s*=\s*([^\n]+)/)?.[1]?.trim()).sort()).toEqual([
      'google_secret_manager_secret.admin_emails.secret_id',
      'google_secret_manager_secret.audit_hmac_secret.secret_id',
      'google_secret_manager_secret.database_url.secret_id',
      'google_secret_manager_secret.email_webhook_secret.secret_id',
      'google_secret_manager_secret.gemini_api_key.secret_id',
      'google_secret_manager_secret.google_oauth_client_secret.secret_id',
      'google_secret_manager_secret.invite_email_enc_key.secret_id',
      'google_secret_manager_secret.invite_hmac_secret.secret_id',
      'google_secret_manager_secret.master_key.secret_id',
      'google_secret_manager_secret.origin_verify_secret.secret_id',
      'google_secret_manager_secret.phone_hmac_key.secret_id',
      'google_secret_manager_secret.resend_api_key.secret_id',
      'google_secret_manager_secret.scene_quota_hmac_secret.secret_id',
      'google_secret_manager_secret.share_ip_hmac_secret.secret_id',
      'google_secret_manager_secret.suppression_hmac_secret.secret_id',
      'google_secret_manager_secret.unsubscribe_hmac_secret.secret_id',
    ]);
  });

  it('ningun secretAccessor para el deployer (solo argos-run lo tiene)', () => {
    for (const b of blocks()) {
      if (/secretAccessor/.test(b.body)) expect(b.body).not.toContain('google_service_account.deployer');
    }
    expect(blocks().filter((b) => /secretAccessor/.test(b.body))).toHaveLength(16); // 024 T4172: +master_key.  023 (cierre): añade invite_email_enc_key (cifrado del correo de invitaciones).  023 T3774 añade email_webhook_secret, unsubscribe_hmac_secret y suppression_hmac_secret (14). 023 T3637 añade resend_api_key e invite_hmac_secret (11). 017 AD-17-30 añade scene_quota_hmac_secret: 9. D9-30 (8) / T1316: 6 secretAccessor; Feature 012 Bloque D añade phone_hmac_key: 7; H-01 añade origin_verify_secret: 8, todos de argos-run
  });

  it('ningun roles/secretmanager.* a nivel de proyecto', () => {
    const c = iam();
    // Excepción documentada de la enmienda 006 (N2-05): el único google_project_iam_member es roles/aiplatform.user de argos-run; ningún rol secretmanager a nivel de proyecto.
    expect(c.replace(/resource\s+"google_project_iam_member"\s+"run_aiplatform_user"\s*\{[^]*?\n\}/, '')).not.toMatch(/google_project_iam/);
    for (const b of blocks().filter((x) => /roles\/secretmanager\./.test(x.body))) {
      expect(b.type).toBe('google_secret_manager_secret_iam_member');
    }
  });

  it('github_repository esta validada owner/name y no tiene default', () => {
    const v = read('variables.tf').match(/variable\s+"github_repository"\s*\{[^]*?\n\}/)?.[0] ?? '';
    expect(v).not.toBe('');
    expect(v).not.toMatch(/\bdefault\s*=/);
    expect(v).toMatch(/type\s*=\s*string/);
    expect(v).toContain('validation');
    expect(v).toContain('^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$');
  });

  it('el principalSet del binding WIF no tiene comodines y es un unico member de workloadIdentityUser', () => {
    const wif = blocks().filter((b) => /roles\/iam\.workloadIdentityUser/.test(b.body));
    expect(wif).toHaveLength(1);
    const body = wif[0]?.body ?? '';
    const member = body.match(/member\s*=\s*"([^"]+)"/)?.[1] ?? '';
    expect(member).toMatch(
      /^principalSet:\/\/iam\.googleapis\.com\/projects\/\$\{[^}]+\}\/locations\/global\/workloadIdentityPools\/\$\{var\.project_prefix\}-github\/attribute\.job_workflow_ref\/\$\{var\.github_repository\}\/\.github\/workflows\/deploy-argos\.yml@refs\/heads\/main$/,
    );
    expect(member).not.toContain('*');
    expect(member).not.toMatch(/attribute\.repository|infraestructura\.yml/);
  });

  it('infraestructura.yml inyecta TF_VAR_github_repository exactamente una vez en cada job plan y apply', () => {
    const wf = readFileSync(join(process.cwd(), '.github', 'workflows', 'infraestructura.yml'), 'utf8');
    const jobsText = wf.slice(wf.search(/^jobs:\s*$/m));
    const parts = jobsText.split(/^ {2}([A-Za-z0-9_-]+):\s*$/m);
    const jobs = new Map<string, string>();
    for (let i = 1; i < parts.length; i += 2) jobs.set(parts[i] ?? '', parts[i + 1] ?? '');
    const line = 'TF_VAR_github_repository: ${{ github.repository }}';
    for (const name of ['plan', 'apply']) {
      const body = jobs.get(name) ?? '';
      expect(body.split(line).length - 1, `job ${name}`).toBe(1);
    }
    expect(wf.split(line).length - 1).toBe(2);
  });
});
