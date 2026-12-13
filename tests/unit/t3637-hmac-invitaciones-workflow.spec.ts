import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * T3637 (023, Bloque F, REQ-INV23-010/011; ALTA A-1 de /oracle): deploy-argos.yml inyecta ARGOS_INVITE_HMAC_SECRET
 * SIEMPRE (es obligatorio en producción, NODE_ENV=production) y aborta si falta su versión numérica. EMAIL_DRIVER=resend
 * y la clave de Resend son opcionales y van juntos; el HMAC no depende de Resend. Pruebas estáticas por lectura del texto.
 */
const yml = readFileSync(join(process.cwd(), '.github', 'workflows', 'deploy-argos.yml'), 'utf8');
const code = yml.replace(/^\s*#.*$/gm, '');
const at = (needle: string): number => code.indexOf(needle);

describe('T3637 deploy-argos.yml: HMAC de invitaciones obligatorio e independiente de Resend', () => {
  it('resuelve la versión del HMAC con latest_version (no opcional) y aborta si no es numérica', () => {
    const needle = 'INVITE_HMAC_VERSION="$(latest_version argos-invite-hmac-secret)"';
    const idx = at(needle);
    expect(idx).toBeGreaterThan(-1);
    expect(code.indexOf(needle, idx + 1)).toBe(-1);
    expect(code.slice(idx, idx + needle.length)).toBe(needle);
    const after = code.slice(idx + needle.length, idx + needle.length + 400);
    expect(after).toMatch(/^\s*if ! printf '%s' "\$INVITE_HMAC_VERSION" \| grep -Eq '\^\[0-9\]\+\$'; then\s*\n[\s\S]*?exit 1\s*\n\s*fi/);
    expect(code).not.toMatch(/optional_latest_version argos-invite-hmac-secret/);
  });

  it('inyecta ARGOS_INVITE_HMAC_SECRET fuera del condicional de Resend y en --set-secrets', () => {
    const assign = at('EMAIL_SECRET_FLAG=",ARGOS_INVITE_HMAC_SECRET=argos-invite-hmac-secret:${INVITE_HMAC_VERSION}"');
    const resendIf = at('if [ -n "$RESEND_API_KEY_VERSION" ]; then');
    expect(assign).toBeGreaterThan(-1);
    expect(resendIf).toBeGreaterThan(assign);
    expect(code).toMatch(/--set-secrets "[^"]*\$\{EMAIL_SECRET_FLAG\}"/);
  });

  it('EMAIL_DRIVER=resend solo dentro del bloque de Resend, y RESEND_API_KEY se prepende al flag del HMAC', () => {
    const resendIf = at('if [ -n "$RESEND_API_KEY_VERSION" ]; then');
    const driver = at('EMAIL_ENV_FLAG=",EMAIL_DRIVER=resend,EMAIL_FROM=no-reply@tipi.pet"');
    const prepend = at('EMAIL_SECRET_FLAG=",RESEND_API_KEY=argos-resend-api-key:${RESEND_API_KEY_VERSION}${EMAIL_SECRET_FLAG}"');
    expect(driver).toBeGreaterThan(resendIf);
    expect(prepend).toBeGreaterThan(resendIf);
    expect(code.match(/EMAIL_DRIVER=resend/g)?.length).toBe(1);
  });

  it('el mensaje de aborto nombra el secreto del HMAC y que es obligatorio en producción', () => {
    expect(yml).toMatch(/argos-invite-hmac-secret sin versión numérica habilitada: ARGOS_INVITE_HMAC_SECRET es obligatorio en producción/);
  });

  it('no escribe ningún valor de secreto en el workflow (solo nombres y versiones)', () => {
    expect(code).not.toMatch(/re_[A-Za-z0-9]{8,}/);
  });
});
