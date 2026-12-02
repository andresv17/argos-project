/**
 * T2512 (018, ADR-018-01, REQ-IAC18-002, SC-018-001): pruebas ROJAS de deriva IaC <-> codigo <-> workflow.
 * Cada secreto que lee `src/infrastructure/config/app-config.ts` debe tener: recurso Terraform, IAM `secretAccessor` de `argos-run`
 * y su `--set-secrets` en `deploy-argos.yml`. La version del secreto de cuota (Q18-06 = B) la gestiona Terraform por `TF_VAR`,
 * sin carga manual con `gcloud`. Solo lectura estatica de archivos; no ejecuta Terraform.
 *
 * @implements REQ-IAC18-002, SC-018-001
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (...parts: string[]): string => readFileSync(join(process.cwd(), ...parts), 'utf8');
const stripHcl = (s: string): string => s.replace(/^\s*(#|\/\/).*$/gm, '');
const stripYaml = (s: string): string => s.replace(/^\s*#.*$/gm, '');

const appConfig = read('src', 'infrastructure', 'config', 'app-config.ts');
const secretManager = stripHcl(read('terraform', 'secret_manager.tf'));
const secretManagerRaw = read('terraform', 'secret_manager.tf');
const iam = stripHcl(read('terraform', 'iam.tf'));
const variables = stripHcl(read('terraform', 'variables.tf'));
const deploy = stripYaml(read('.github', 'workflows', 'deploy-argos.yml'));
const infra = stripYaml(read('.github', 'workflows', 'infraestructura.yml'));

const SECRET_LIKE = /SECRET|API_KEY|^DATABASE_URL$|^ARGOS_ADMIN_EMAILS$/;
/** Variables de entorno secretas que app-config.ts declara con `const X_NAME = '...'`. */
const appConfigSecretEnvs = [...appConfig.matchAll(/^const \w+_NAME = '([A-Z0-9_]+)';/gm)].map((m) => m[1]!).filter((n) => SECRET_LIKE.test(n));

/** ENV -> nombre del secreto (`argos-...`) tal como lo inyecta `--set-secrets` en deploy-argos.yml. */
const setSecrets = new Map<string, string>([...deploy.matchAll(/([A-Z][A-Z0-9_]+)=(argos-[a-z0-9-]+):/g)].map((m) => [m[1]!, m[2]!]));

/** secret_id sufijo (`audit-hmac-secret`) -> nombre del recurso TF. */
const tfSecrets = new Map<string, string>(
  [...secretManager.matchAll(/resource "google_secret_manager_secret" "(\w+)" \{[^}]*?secret_id\s*=\s*"\$\{var\.project_prefix\}-([a-z0-9-]+)"/g)].map((m) => [m[2]!, m[1]!]),
);

const runAccessorFor = (tfName: string): boolean =>
  [...iam.matchAll(/resource "google_secret_manager_secret_iam_member" "\w+" \{([\s\S]*?)\n\}/g)].some(
    ([, body]) =>
      body!.includes(`google_secret_manager_secret.${tfName}.secret_id`) && body!.includes('roles/secretmanager.secretAccessor') && body!.includes('google_service_account.run.email'),
  );

describe('T2512 deriva IaC <-> codigo <-> workflow (REQ-IAC18-002, SC-018-001)', () => {
  it('[REQ-IAC18-001] app-config.ts declara secretos (la derivacion no es vacia)', () => {
    expect(appConfigSecretEnvs).toEqual(expect.arrayContaining(['DATABASE_URL', 'ARGOS_AUDIT_HMAC_SECRET', 'ARGOS_SCENE_QUOTA_HMAC_SECRET', 'ARGOS_ORIGIN_VERIFY_SECRET']));
  });

  it.each(appConfigSecretEnvs)('[REQ-IAC18-002][SC-018-001] [%s] tiene --set-secrets en deploy-argos.yml', (env) => {
    expect(setSecrets.has(env), `${env} no se inyecta por --set-secrets`).toBe(true);
  });

  it.each([...setSecrets.entries()])('[REQ-IAC18-001][REQ-IAC18-002][SC-018-001] [%s -> %s] tiene recurso TF e IAM secretAccessor de argos-run', (env, secretName) => {
    const suffix = secretName.replace(/^argos-/, '');
    const tfName = tfSecrets.get(suffix);
    expect(tfName ?? '', `${env}: falta google_secret_manager_secret con secret_id ${secretName}`).toMatch(/^[a-z][a-z0-9_]*$/);
    expect(runAccessorFor(tfName!), `${env}: falta secretAccessor de argos-run sobre ${secretName}`).toBe(true);
  });

  describe('Q18-06 = B: version del secreto de cuota gestionada por Terraform via TF_VAR', () => {
    it('variables.tf declara scene_quota_hmac_secret sensitive', () => {
      const m = variables.match(/variable "scene_quota_hmac_secret" \{([\s\S]*?)\n\}/);
      expect(m?.[1] ?? '', 'falta variable "scene_quota_hmac_secret"').toMatch(/\btype\s*=/);
      expect(m![1]).toMatch(/sensitive\s*=\s*true/);
    });

    it('secret_manager.tf tiene google_secret_manager_secret_version del secreto de cuota desde la variable', () => {
      const m = secretManager.match(/resource "google_secret_manager_secret_version" "scene_quota_hmac_secret" \{([\s\S]*?)\n\}/);
      expect(m?.[1] ?? '', 'falta google_secret_manager_secret_version "scene_quota_hmac_secret"').toMatch(/\bsecret\s*=/);
      expect(m![1]).toContain('google_secret_manager_secret.scene_quota_hmac_secret.id');
      expect(m![1]).toContain('var.scene_quota_hmac_secret');
    });

    it('infraestructura.yml inyecta TF_VAR_scene_quota_hmac_secret desde GitHub Secrets en validacion, plan y apply', () => {
      const occurrences = infra.match(/TF_VAR_scene_quota_hmac_secret:\s*\$\{\{\s*secrets\.[A-Za-z0-9_]+\s*\}\}/g) ?? [];
      expect(occurrences.length).toBeGreaterThanOrEqual(3);
    });

    it('sin carga manual con gcloud para el secreto de cuota (ni comentario ni instruccion)', () => {
      expect(secretManagerRaw).not.toMatch(/gcloud secrets versions add argos-scene-quota-hmac-secret/);
    });
  });
});
