/**
 * T2524 (018, EDGE-018-007, REQ-IAC18-005) y T2525 (018, EDGE-018-008, REQ-IAC18-002): pruebas estáticas de `deploy-argos.yml`.
 * - T2524: el smoke es bidireccional y ocurre ANTES de promover tráfico: *.run.app directo sin cabecera = 403; cabecera válida = 2xx en la
 *   revisión etiquetada; ruta pública con cabecera válida no 403.
 * - T2525: el despliegue aborta si no hay versión de `argos-origin-verify-secret` (no omite el flag) y `ARGOS_ORIGIN_VERIFY_SECRET` va
 *   siempre en `--set-secrets`, sin condicional.
 * Solo lectura estática del YAML; no ejecuta gcloud ni consulta Secret Manager.
 *
 * @implements EDGE-018-007, EDGE-018-008, REQ-IAC18-005, REQ-IAC18-002
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const deploy = readFileSync(join(process.cwd(), '.github', 'workflows', 'deploy-argos.yml'), 'utf8');
const lines = deploy.split('\n').filter((l) => !/^\s*#/.test(l));
const body = lines.join('\n');

/** Texto de un paso del workflow identificado por el prefijo de su `name:`. */
function stepBody(prefix: string): string {
  const start = lines.findIndex((l) => /^\s*- name:/.test(l) && l.includes(prefix));
  if (start < 0) return '';
  const next = lines.findIndex((l, i) => i > start && /^\s*- name:/.test(l));
  return lines.slice(start, next < 0 ? undefined : next).join('\n');
}

const smoke = stepBody('Smoke test bidireccional');
const promote = stepBody('Mover el 100');
const deployStep = stepBody('Desplegar revisión sin tráfico');

describe('T2525 aborto sin versión de origen y flag incondicional (EDGE-018-008, REQ-IAC18-002)', () => {
  it('la versión de argos-origin-verify-secret es obligatoria (latest_version), no opcional', () => {
    expect(body).toMatch(/ORIGIN_VERIFY_VERSION="\$\(latest_version argos-origin-verify-secret\)"/);
    expect(body).not.toMatch(/optional_latest_version argos-origin-verify-secret/);
  });

  it('[EDGE-018-008] sin versión numérica habilitada el paso sale con error antes de desplegar', () => {
    const idx = body.indexOf('ORIGIN_VERIFY_VERSION="$(latest_version argos-origin-verify-secret)"');
    expect(idx).toBeGreaterThan(-1);
    const guard = body.slice(idx, idx + 600);
    expect(guard).toMatch(/grep -Eq '\^\[0-9\]\+\$'/);
    expect(guard).toMatch(/exit 1/);
  });

  it('ARGOS_ORIGIN_VERIFY_SECRET va siempre en --set-secrets, sin condicional ni flag variable', () => {
    expect(deployStep).toMatch(/--set-secrets "[^"]*ARGOS_ORIGIN_VERIFY_SECRET=argos-origin-verify-secret:\$\{ORIGIN_VERIFY_VERSION\}/);
    expect(deployStep).not.toMatch(/ORIGIN_VERIFY_SECRET_FLAG/);
    expect(body).not.toMatch(/ORIGIN_VERIFY_ENABLED/);
  });
});

describe('T2524 smoke bidireccional antes de promover tráfico (EDGE-018-007, REQ-IAC18-005)', () => {
  it('[EDGE-018-007][REQ-IAC18-005] el smoke está antes del paso que mueve el 100 % del tráfico', () => {
    expect(smoke).not.toBe('');
    expect(promote).not.toBe('');
    expect(lines.indexOf(smoke.split('\n')[0]!)).toBeLessThan(lines.indexOf(promote.split('\n')[0]!));
  });

  it('[EDGE-018-007] exige 403 en el acceso directo a *.run.app sin cabecera', () => {
    expect(smoke).toMatch(/STATUS_DIRECT="\$\(curl[^\n]*"\$\{TAG_URL\}\/"\)"/);
    expect(smoke).toMatch(/if \[ "\$STATUS_DIRECT" != "403" \]/);
  });

  it('con cabecera válida la revisión etiquetada responde 2xx', () => {
    expect(smoke).toMatch(/-H "X-Origin-Verify: \$\{ORIGIN_VERIFY_HEADER_VALUE\}" "\$\{TAG_URL\}\/"/);
    expect(smoke).toMatch(/2\?\?\)/);
  });

  it('la ruta pública con cabecera válida no devuelve 403', () => {
    expect(smoke).toMatch(/-H "X-Origin-Verify: \$\{ORIGIN_VERIFY_HEADER_VALUE\}" "\$\{PUBLIC_BASE_URL\}\/"/);
    expect(smoke).toMatch(/403\|000\|5\?\?\)/);
  });

  it('[REQ-IAC18-005] el valor de la cabecera viene de GitHub Secrets y no está escrito en el repositorio', () => {
    expect(smoke).toMatch(/ORIGIN_VERIFY_HEADER_VALUE: \$\{\{ secrets\.TF_VAR_ORIGIN_VERIFY_SECRET \}\}/);
    expect(body).not.toMatch(/ORIGIN_VERIFY_SECRET=[0-9a-zA-Z]{20,}/);
  });

  it('el smoke falla si falta el valor de la cabecera (fail-closed)', () => {
    expect(smoke).toMatch(/if \[ -z "\$\{ORIGIN_VERIFY_HEADER_VALUE:-\}" \]/);
  });
});
