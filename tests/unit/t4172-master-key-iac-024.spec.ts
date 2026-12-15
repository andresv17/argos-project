import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * T4172 (024, Bloque O; `/keymaker`): IaC de la clave maestra HKDF `argos-master-key`: contenedor del secreto (sin versión ni valor en el repositorio ni en el state), acceso mínimo de argos-run
 * e inyección obligatoria de `ARGOS_MASTER_KEY` en el despliegue. Solo código: nada se aplica contra la nube.
 *
 * @implements REQ-SEC24-001, INV-024-006
 */
const read = (path: string): string => readFileSync(path, 'utf8');
const secretManager = read('terraform/secret_manager.tf');
const iam = read('terraform/iam.tf');
const workflow = read('.github/workflows/deploy-argos.yml');

describe('T4172 clave maestra en IaC', () => {
  it('secret_manager.tf: contenedor argos-master-key con replicación automática, prevent_destroy y SIN versión', () => {
    const block = secretManager.match(/resource\s+"google_secret_manager_secret"\s+"master_key"\s*\{[^]*?\n\}/)?.[0] ?? '';
    expect(block).toMatch(/secret_id\s*=\s*"\$\{var\.project_prefix\}-master-key"/);
    expect(block).toMatch(/auto\s*\{\s*\}/);
    expect(block).toMatch(/prevent_destroy\s*=\s*true/);
    expect(block).toMatch(/managed-by\s*=\s*"terraform"/);
    expect(secretManager).not.toMatch(/google_secret_manager_secret_version"\s+"master_key"/);
    expect(secretManager).not.toMatch(/var\.master_key/);
  });
  it('iam.tf: argos-run solo secretAccessor y el deployer solo viewer sobre la maestra', () => {
    const run = iam.match(/resource\s+"google_secret_manager_secret_iam_member"\s+"run_master_key"\s*\{[^]*?\n\}/)?.[0] ?? '';
    expect(run).toContain('google_secret_manager_secret.master_key.secret_id');
    expect(run).toContain('roles/secretmanager.secretAccessor');
    expect(run).toContain('google_service_account.run.email');
    const deployer = iam.match(/resource\s+"google_secret_manager_secret_iam_member"\s+"deployer_secret_viewer_master_key"\s*\{[^]*?\n\}/)?.[0] ?? '';
    expect(deployer).toContain('roles/secretmanager.viewer');
    expect(deployer).not.toContain('secretAccessor');
    expect(deployer).toContain('google_service_account.deployer.email');
  });
  it('deploy-argos.yml: versión numérica obligatoria (aborta sin ella), enmascarada, nunca latest, inyecta ARGOS_MASTER_KEY', () => {
    expect(workflow).toMatch(/MASTER_KEY_VERSION="\$\(latest_version argos-master-key\)"/);
    expect(workflow).toMatch(/argos-master-key sin versión numérica habilitada[^\n]*se aborta el despliegue/);
    expect(workflow).toContain('::add-mask::${MASTER_KEY_VERSION}');
    expect(workflow).toContain('ARGOS_MASTER_KEY=argos-master-key:${MASTER_KEY_VERSION}');
    expect(workflow).not.toMatch(/argos-master-key:latest/);
  });
});
