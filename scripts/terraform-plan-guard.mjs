#!/usr/bin/env node
// T471 (REQ-IAC-007, REQ-IAC-013, REQ-IAC-014): guardia de un plan de `terraform show -json`.
// Uso: node scripts/terraform-plan-guard.mjs <plan.json> [--label <etiqueta>]...
// Las etiquetas (p. ej. del PR) también pueden venir en PLAN_GUARD_LABELS, separadas por comas.
// Salida: 0 = ok, 1 = violaciones, 2 = entrada inválida. Nunca imprime valores de secretos.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROTATION_LABEL = 'rotacion-secreto';
const MANUAL_LABEL = 'aprobacion-manual';
const PROTECTED = {
  google_secret_manager_secret_version: [ROTATION_LABEL, MANUAL_LABEL],
  google_secret_manager_secret: [MANUAL_LABEL],
  google_cloud_run_v2_service: [MANUAL_LABEL],
  google_storage_bucket: [MANUAL_LABEL],
};
// 018 (Q18-06 = B, T2516): la cuota de escenas también llega por TF_VAR; debe ser hex >= 64 y distinta de la de auditoría.
const QUOTA_VAR = 'TF_VAR_scene_quota_hmac_secret';
const SECRET_VARS = ['TF_VAR_database_url', 'TF_VAR_audit_hmac_secret', QUOTA_VAR];
const QUOTA_PATTERN = /^[0-9a-fA-F]{64,}$/;
const MAPPING = 'google_cloud_run_domain_mapping';

const isSecretValid = (v) => typeof v === 'string' && v.trim().length > 0 && !/[\r\n]/.test(v);

/** @returns {{ok: boolean, violations: Array<{rule: string, address?: string, detail: string}>}} */
export function evaluatePlan(plan, opts = {}) {
  const labels = opts.labels ?? [];
  const env = opts.env ?? process.env;
  const violations = [];

  for (const name of SECRET_VARS) {
    if (!isSecretValid(env[name])) {
      violations.push({ rule: 'secreto-invalido', detail: `${name} es nula, vacía o contiene salto de línea` });
    }
  }
  const quota = env[QUOTA_VAR];
  if (isSecretValid(quota)) {
    const audit = String(env['TF_VAR_audit_hmac_secret'] ?? '');
    if (!QUOTA_PATTERN.test(quota) || quota.toLowerCase() === audit.toLowerCase()) {
      violations.push({ rule: 'cuota-invalida', detail: `${QUOTA_VAR} debe ser hex de 64 o más caracteres y distinta de TF_VAR_audit_hmac_secret` });
    }
  }

  if (plan === null || typeof plan !== 'object' || !Array.isArray(plan.resource_changes)) {
    violations.push({ rule: 'plan-invalido', detail: 'el plan no es un objeto con resource_changes' });
    return { ok: false, violations };
  }
  const changes = plan.resource_changes;

  for (const rc of changes) {
    const allowed = PROTECTED[rc?.type];
    const raw = rc?.change?.actions;
    if (allowed && (!Array.isArray(raw) || raw.length === 0 || raw.some((a) => typeof a !== 'string'))) {
      // R-1: Terraform siempre emite actions; si falta no se puede descartar un borrado: cierra en falso.
      violations.push({
        rule: 'plan-invalido',
        address: rc?.address,
        detail: `${rc?.address ?? rc?.type}: recurso protegido sin change.actions válido`,
      });
      continue;
    }
    const actions = Array.isArray(raw) ? raw : [];
    if (allowed && actions.includes('delete') && !allowed.some((l) => labels.includes(l))) {
      violations.push({
        rule: 'borrado-protegido',
        address: rc.address,
        detail: `${rc.address}: ${actions.join('+')} exige la etiqueta ${allowed.join(' o ')}`,
      });
    }
  }

  const domain = plan.variables?.custom_domain?.value ?? '';
  const mappings = changes.filter(
    (rc) => rc?.type === MAPPING && !(rc.change?.actions ?? []).every((a) => a === 'delete'),
  ).length;
  const expected = domain === '' ? 0 : 1;
  if (mappings !== expected) {
    violations.push({
      rule: 'dominio',
      detail: `custom_domain ${domain === '' ? 'vacío' : 'definido'}: se esperaban ${expected} ${MAPPING} y hay ${mappings}`,
    });
  }

  return { ok: violations.length === 0, violations };
}

function main(argv) {
  const labels = (process.env.PLAN_GUARD_LABELS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  let file;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--label') labels.push(argv[++i] ?? '');
    else file ??= argv[i];
  }
  if (!file) {
    console.error('uso: terraform-plan-guard.mjs <plan.json> [--label <etiqueta>]');
    return 2;
  }
  let plan;
  try {
    plan = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    console.error('plan-invalido: no se pudo leer el JSON del plan');
    return 2;
  }
  const result = evaluatePlan(plan, { labels });
  for (const v of result.violations) console.error(`${v.rule}: ${v.detail}`);
  return result.ok ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main(process.argv.slice(2));
