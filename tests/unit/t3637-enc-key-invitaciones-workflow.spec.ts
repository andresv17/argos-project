import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * T3790 (023, Bloque F; email-invitations 0.2.0 APPROVED, D23-27): deploy-argos.yml inyecta ARGOS_INVITE_EMAIL_ENC_KEY SIEMPRE
 * (es obligatoria en producción, NODE_ENV=production) y aborta si falta su versión numérica. ARGOS_INVITE_EMAIL_ENC_KEY_VERSION=1
 * es variable normal. Análoga a t3637-hmac-invitaciones-workflow.spec.ts. Pruebas estáticas por lectura del texto.
 */
const yml = readFileSync(join(process.cwd(), '.github', 'workflows', 'deploy-argos.yml'), 'utf8');
const code = yml.replace(/^\s*#.*$/gm, '');
const at = (needle: string): number => code.indexOf(needle);

describe('T3790 deploy-argos.yml: clave de cifrado de invitaciones obligatoria e independiente de Resend', () => {
  it('resuelve la versión con latest_version (no opcional) y aborta si no es numérica', () => {
    const needle = 'INVITE_EMAIL_ENC_KEY_VERSION="$(latest_version argos-invite-email-enc-key)"';
    const idx = at(needle);
    expect(idx).toBeGreaterThan(-1);
    expect(code.indexOf(needle, idx + 1)).toBe(-1);
    const after = code.slice(idx + needle.length, idx + needle.length + 400);
    expect(after).toMatch(/^\s*if ! printf '%s' "\$INVITE_EMAIL_ENC_KEY_VERSION" \| grep -Eq '\^\[0-9\]\+\$'; then\s*\n[\s\S]*?exit 1\s*\n\s*fi/);
    expect(code).not.toMatch(/optional_latest_version argos-invite-email-enc-key/);
  });

  it('el mensaje de aborto nombra el secreto y que es obligatorio en producción', () => {
    expect(yml).toMatch(/argos-invite-email-enc-key sin versión numérica habilitada: ARGOS_INVITE_EMAIL_ENC_KEY es obligatorio en producción/);
  });

  it('inyecta ARGOS_INVITE_EMAIL_ENC_KEY=argos-invite-email-enc-key:<versión> fuera del condicional de Resend', () => {
    const assign = at('EMAIL_SECRET_FLAG="${EMAIL_SECRET_FLAG},ARGOS_INVITE_EMAIL_ENC_KEY=argos-invite-email-enc-key:${INVITE_EMAIL_ENC_KEY_VERSION}"');
    const resendIf = at('if [ -n "$RESEND_API_KEY_VERSION" ]; then');
    expect(assign).toBeGreaterThan(-1);
    expect(assign).toBeLessThan(resendIf);
    expect(assign).toBeGreaterThan(at('ARGOS_INVITE_HMAC_SECRET=argos-invite-hmac-secret:${INVITE_HMAC_VERSION}"'));
    expect(code).toMatch(/--set-secrets "[^"]*\$\{EMAIL_SECRET_FLAG\}"/);
  });

  it('la versión de la clave se resuelve antes de que se use en el flag', () => {
    expect(at('INVITE_EMAIL_ENC_KEY_VERSION="$(latest_version')).toBeLessThan(at('argos-invite-email-enc-key:${INVITE_EMAIL_ENC_KEY_VERSION}'));
  });

  it('ARGOS_INVITE_EMAIL_ENC_KEY_VERSION=1 va como variable normal en --set-env-vars, no como secreto', () => {
    expect(code).toMatch(/--set-env-vars "[^"]*ARGOS_INVITE_EMAIL_ENC_KEY_VERSION=1,/);
    expect(code).not.toMatch(/ARGOS_INVITE_EMAIL_ENC_KEY_VERSION=argos/);
  });

  it('no escribe ningún valor de clave en el workflow (solo nombres y versiones)', () => {
    expect(code).not.toMatch(/ARGOS_INVITE_EMAIL_ENC_KEY=[A-Za-z0-9+/=_-]{32,}/);
    expect(code).not.toMatch(/[0-9a-fA-F]{64}/);
  });
});
