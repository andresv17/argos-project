import { pino } from 'pino';
import { describe, expect, it } from 'vitest';
import { cloudLoggerOptions } from '../../../src/infrastructure/http/cloud-logging.ts';
import { EMAIL_CIPHER_NONCE_BYTES, EMAIL_CIPHER_TAG_BYTES, inviteEmailAad, openInviteEmail, sealInviteEmail } from '../../../src/infrastructure/adapters/invite-email-cipher.ts';
import { AesGcmInviteEmailCipher } from '../../../src/infrastructure/adapters/aes-gcm-invite-email-cipher.adapter.ts';
import { loadInviteEmailEncConfig } from '../../../src/infrastructure/config/invite-email-enc-config.ts';

/**
 * Cifrado del correo de las invitaciones PENDIENTES (023 F, D23-27; email-invitations 0.2.0 APPROVED; veredicto /trinity 2026-12-12, seccion 6): ida y vuelta, nonce distinto, integridad, AAD, versiones N y PREV y configuracion.
 * @implements REQ-INV23-005, REQ-INV23-010, INV-023-003
 */
const KEY_A = new Uint8Array(32).fill(0xa1);
const KEY_B = new Uint8Array(32).fill(0xb2);
const NONCE = new Uint8Array(12).fill(7);
const EMAIL = 'lucia.centinela@ejemplo.com';
const BIND = { id: 'inv-1', inviterUserId: 'user-1', keyVersion: 1 };
const CTX = { id: 'inv-1', inviterUserId: 'user-1' };
const hex = (bytes: Uint8Array): string => Buffer.from(bytes).toString('hex');
const b64 = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64');

describe('1. ida y vuelta y nonce [trinity 6.1]', () => {
  it('cifrar y descifrar devuelve el correo normalizado exacto; formato nonce(12) || ct || tag(16) y el correo no aparece en claro', () => {
    const blob = sealInviteEmail(KEY_A, NONCE, BIND, EMAIL);
    expect(blob.length).toBe(EMAIL_CIPHER_NONCE_BYTES + Buffer.byteLength(EMAIL) + EMAIL_CIPHER_TAG_BYTES);
    expect(Buffer.from(blob).subarray(0, 12).equals(Buffer.from(NONCE))).toBe(true);
    expect(Buffer.from(blob).toString('utf8')).not.toContain('centinela');
    expect(openInviteEmail(KEY_A, BIND, blob)).toBe(EMAIL);
  });
  it('dos cifrados del mismo correo con el adaptador real producen nonce y ciphertext distintos (12 bytes aleatorios)', () => {
    const cipher = new AesGcmInviteEmailCipher({ key: KEY_A, version: 1 });
    const one = cipher.seal(EMAIL, CTX);
    const two = cipher.seal(EMAIL, CTX);
    expect(one.ciphertext).toHaveLength(two.ciphertext.length);
    expect(hex(one.ciphertext.subarray(0, 12))).not.toBe(hex(two.ciphertext.subarray(0, 12)));
    expect(hex(one.ciphertext)).not.toBe(hex(two.ciphertext));
    expect(cipher.open(one, CTX)).toEqual({ email: EMAIL, stale: false });
    expect(cipher.open(two, CTX)).toEqual({ email: EMAIL, stale: false });
  });
  it('uso incorrecto: clave o nonce de largo erroneo y correo vacio o de mas de 254 bytes lanzan; nunca cifra a medias', () => {
    expect(() => sealInviteEmail(new Uint8Array(16), NONCE, BIND, EMAIL)).toThrow(RangeError);
    expect(() => sealInviteEmail(KEY_A, new Uint8Array(8), BIND, EMAIL)).toThrow(RangeError);
    expect(() => sealInviteEmail(KEY_A, NONCE, BIND, '')).toThrow(RangeError);
    expect(() => sealInviteEmail(KEY_A, NONCE, BIND, 'a'.repeat(255))).toThrow(RangeError);
  });
});

describe('2. integridad [trinity 6.2]', () => {
  const blob = sealInviteEmail(KEY_A, NONCE, BIND, EMAIL);
  it('alterar un byte de nonce, ciphertext o tag, truncar o alargar es fallo (null, nunca excepcion ni basura)', () => {
    for (const index of [0, 5, 12, blob.length - 20, blob.length - 1]) {
      const bad = new Uint8Array(blob);
      bad[index] = bad[index]! ^ 0xff;
      expect(openInviteEmail(KEY_A, BIND, bad), `byte ${index}`).toBeNull();
    }
    expect(openInviteEmail(KEY_A, BIND, blob.subarray(0, blob.length - 1))).toBeNull();
    expect(openInviteEmail(KEY_A, BIND, new Uint8Array([...blob, 0]))).toBeNull();
    expect(openInviteEmail(KEY_A, BIND, new Uint8Array(0))).toBeNull();
    expect(openInviteEmail(KEY_A, BIND, new Uint8Array(11))).toBeNull(); // nonce de largo erroneo
    expect(openInviteEmail(KEY_B, BIND, blob)).toBeNull(); // clave erronea
    expect(openInviteEmail(new Uint8Array(5), BIND, blob)).toBeNull();
  });
});

describe('3. AAD [trinity 6.3]', () => {
  it('el AAD canonico ata id, titular y version; mover el blob a otra fila, a otro titular o cambiar la version rompe el tag', () => {
    expect(inviteEmailAad(BIND).toString('utf8')).toBe('argos:email-invitation:v1|inv-1|user-1|1');
    const blob = sealInviteEmail(KEY_A, NONCE, BIND, EMAIL);
    expect(openInviteEmail(KEY_A, { ...BIND, id: 'inv-2' }, blob)).toBeNull();
    expect(openInviteEmail(KEY_A, { ...BIND, inviterUserId: 'user-2' }, blob)).toBeNull();
    expect(openInviteEmail(KEY_A, { ...BIND, keyVersion: 2 }, blob)).toBeNull();
    expect(openInviteEmail(KEY_A, BIND, blob)).toBe(EMAIL);
  });
});

describe('4. versiones N y PREV [trinity 6.4]', () => {
  const old = new AesGcmInviteEmailCipher({ key: KEY_A, version: 1 });
  const sealedOld = old.seal(EMAIL, CTX);
  it('tras rotar, la fila de la version N se abre con la clave PREV (stale = true) y el re-cifrado queda en N+1 con nonce nuevo', () => {
    const rotated = new AesGcmInviteEmailCipher({ key: KEY_B, version: 2 }, { key: KEY_A, version: 1 });
    expect(sealedOld.keyVersion).toBe(1);
    const opened = rotated.open(sealedOld, CTX);
    expect(opened).toEqual({ email: EMAIL, stale: true });
    const rewrapped = rotated.seal(opened!.email, CTX);
    expect(rewrapped.keyVersion).toBe(2);
    expect(hex(rewrapped.ciphertext.subarray(0, 12))).not.toBe(hex(sealedOld.ciphertext.subarray(0, 12)));
    expect(rotated.open(rewrapped, CTX)).toEqual({ email: EMAIL, stale: false });
  });
  it('sin PREV tras la rotacion, la version vieja no se abre; una version desconocida es fallo cerrado; rebajar la version del registro rompe el AAD', () => {
    const rotated = new AesGcmInviteEmailCipher({ key: KEY_B, version: 2 });
    expect(rotated.open(sealedOld, CTX)).toBeNull();
    expect(rotated.open({ ciphertext: sealedOld.ciphertext, keyVersion: 9 }, CTX)).toBeNull();
    const withPrev = new AesGcmInviteEmailCipher({ key: KEY_B, version: 2 }, { key: KEY_A, version: 1 });
    expect(withPrev.open({ ciphertext: sealedOld.ciphertext, keyVersion: 2 }, CTX)).toBeNull(); // version declarada distinta de la que cifro
  });
});

describe('5. configuracion [trinity 6.5]', () => {
  const FORBIDDEN = ['h'.repeat(40), 'i'.repeat(64)];
  const okEnv = { ARGOS_INVITE_EMAIL_ENC_KEY: hex(KEY_A) };
  const load = (env: Record<string, string | undefined>, emailConnected = false) => loadInviteEmailEncConfig({ emailConnected, forbiddenSecrets: FORBIDDEN }, env);

  it('acepta 64 hex o base64 de 32 bytes; version por defecto 1; PREV con su version', () => {
    expect(load(okEnv)).toMatchObject({ current: { version: 1 }, previous: null });
    expect(hex(load(okEnv)!.current.key)).toBe(hex(KEY_A));
    expect(hex(load({ ARGOS_INVITE_EMAIL_ENC_KEY: b64(KEY_A), ARGOS_INVITE_EMAIL_ENC_KEY_VERSION: '4' })!.current.key)).toBe(hex(KEY_A));
    const withPrev = load({ ...okEnv, ARGOS_INVITE_EMAIL_ENC_KEY_VERSION: '2', ARGOS_INVITE_EMAIL_ENC_KEY_PREV: hex(KEY_B), ARGOS_INVITE_EMAIL_ENC_KEY_PREV_VERSION: '1' })!;
    expect([withPrev.current.version, withPrev.previous?.version]).toEqual([2, 1]);
  });
  it('clave ausente: en produccion o con correo conectado no arranca; en desarrollo devuelve null (crear falla cerrado)', () => {
    expect(() => load({ NODE_ENV: 'production' })).toThrow(/ARGOS_INVITE_EMAIL_ENC_KEY ausente/);
    expect(() => load({}, true)).toThrow(/ARGOS_INVITE_EMAIL_ENC_KEY ausente/);
    expect(() => load({ ARGOS_INVITE_EMAIL_ENC_KEY: '' }, true)).toThrow(/ausente/);
    expect(load({})).toBeNull();
  });
  it('largo distinto de 32 bytes o formato invalido no arranca, sin copiar el valor en el mensaje', () => {
    for (const raw of ['corta', 'a'.repeat(63), hex(new Uint8Array(31)), b64(new Uint8Array(24)), `${hex(KEY_A)}00`, 'no es base64 ni hex!!']) {
      expect(() => load({ ARGOS_INVITE_EMAIL_ENC_KEY: raw }), raw).toThrow(/ARGOS_INVITE_EMAIL_ENC_KEY inválida/);
    }
    expect(() => load({ ARGOS_INVITE_EMAIL_ENC_KEY: 'corta-secreta-visible' })).toThrow(/^(?!.*corta-secreta-visible)/s);
  });
  it('igual a alguna clave HMAC (texto o bytes) no arranca; version invalida o PREV sin version, igual a la vigente o repetida no arrancan', () => {
    expect(() => loadInviteEmailEncConfig({ emailConnected: false, forbiddenSecrets: ['a'.repeat(64)] }, { ARGOS_INVITE_EMAIL_ENC_KEY: 'a'.repeat(64) })).toThrow(/distinta de las claves HMAC/); // un secreto HMAC de 64 hex reutilizado como clave
    const asSecretBytes = 'k'.repeat(32); // 32 caracteres ASCII = 32 bytes UTF-8 con la misma forma que un secreto HMAC
    expect(() => loadInviteEmailEncConfig({ emailConnected: false, forbiddenSecrets: [asSecretBytes] }, { ARGOS_INVITE_EMAIL_ENC_KEY: b64(Buffer.from(asSecretBytes)) })).toThrow(/distinta de las claves HMAC/);
    expect(() => loadInviteEmailEncConfig({ emailConnected: false, forbiddenSecrets: [hex(KEY_A)] }, okEnv)).toThrow(/distinta de las claves HMAC/);
    expect(() => load({ ...okEnv, ARGOS_INVITE_EMAIL_ENC_KEY_VERSION: '0' })).toThrow(/ARGOS_INVITE_EMAIL_ENC_KEY_VERSION/);
    expect(() => load({ ...okEnv, ARGOS_INVITE_EMAIL_ENC_KEY_PREV: hex(KEY_B) })).toThrow(/PREV_VERSION ausente/);
    expect(() => load({ ...okEnv, ARGOS_INVITE_EMAIL_ENC_KEY_PREV: hex(KEY_B), ARGOS_INVITE_EMAIL_ENC_KEY_PREV_VERSION: '1' })).toThrow(/distinta de la versión vigente/);
    expect(() => load({ ...okEnv, ARGOS_INVITE_EMAIL_ENC_KEY_PREV: hex(KEY_A), ARGOS_INVITE_EMAIL_ENC_KEY_PREV_VERSION: '2' })).toThrow(/PREV inválida/);
  });
});

describe('logger [trinity 6.6, I-2]: el redactor ignora el correo y el ciphertext de una invitacion', () => {
  it('email, email_ciphertext, emailCiphertext y ciphertext no salen en ningun campo ni anidados; el correo suelto en un texto tambien se oculta', () => {
    const lines: string[] = [];
    const logger = pino(cloudLoggerOptions(), { write: (line: string) => void lines.push(line) });
    logger.warn({ email: EMAIL, email_ciphertext: 'BLOB-SECRETO-1', emailCiphertext: 'BLOB-SECRETO-2', ciphertext: 'BLOB-SECRETO-3', nested: { invitation: { email_ciphertext: 'BLOB-SECRETO-4', email: EMAIL } } }, `fallo con ${EMAIL}`);
    expect(lines).toHaveLength(1);
    for (const secret of [EMAIL, 'centinela', 'BLOB-SECRETO']) expect(lines[0]!).not.toContain(secret);
  });
});
