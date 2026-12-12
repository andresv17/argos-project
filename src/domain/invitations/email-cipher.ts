/**
 * Cifrado del correo de una invitacion PENDIENTE (feature 023, Bloque F; contrato `email-invitations` 0.2.0 APPROVED, spec D23-27; veredicto /trinity 2026-12-12).
 * AES-256-GCM, formato `nonce(12) || ciphertext || tag(16)`. El nonce lo aporta el llamador (aleatorio de 12 bytes EN CADA cifrado, tambien en cada reenvio; nunca derivado del id, de un contador ni del tiempo)
 * para que este modulo siga puro y determinista bajo prueba. AAD canonico (UTF-8): `argos:email-invitation:v1|<id>|<inviter_user_id>|<key_version>`: ata el blob a su fila, a su titular y a la version de clave.
 * `openInviteEmail` NUNCA lanza ni devuelve basura: cualquier fallo (tag, AAD, nonce o blob de largo erroneo) es `null` (falla cerrado). Jamas recibe ni devuelve algo distinto del correo normalizado.
 *
 * @implements REQ-INV23-005, REQ-INV23-010, INV-023-003
 */
import { createCipheriv, createDecipheriv } from 'node:crypto';

export const EMAIL_CIPHER_KEY_BYTES = 32;
export const EMAIL_CIPHER_NONCE_BYTES = 12;
export const EMAIL_CIPHER_TAG_BYTES = 16;
/** Correo normalizado: 1..254 bytes. */
export const EMAIL_PLAINTEXT_MAX_BYTES = 254;
export const EMAIL_CIPHERTEXT_MIN_BYTES = EMAIL_CIPHER_NONCE_BYTES + 1 + EMAIL_CIPHER_TAG_BYTES;
export const EMAIL_CIPHERTEXT_MAX_BYTES = EMAIL_CIPHER_NONCE_BYTES + EMAIL_PLAINTEXT_MAX_BYTES + EMAIL_CIPHER_TAG_BYTES;

export interface InviteEmailBinding {
  readonly id: string;
  readonly inviterUserId: string;
  readonly keyVersion: number;
}

/** AAD canonico del cifrado. */
export const inviteEmailAad = (binding: InviteEmailBinding): Buffer => Buffer.from(`argos:email-invitation:v1|${binding.id}|${binding.inviterUserId}|${binding.keyVersion}`, 'utf8');

/** Cifra el correo normalizado; lanza solo ante un uso incorrecto (clave o nonce de largo erroneo, correo vacio o demasiado largo), nunca por datos de otra fila. */
export function sealInviteEmail(key: Uint8Array, nonce: Uint8Array, binding: InviteEmailBinding, email: string): Uint8Array {
  if (key.length !== EMAIL_CIPHER_KEY_BYTES) throw new RangeError('invite email key must be 32 bytes');
  if (nonce.length !== EMAIL_CIPHER_NONCE_BYTES) throw new RangeError('invite email nonce must be 12 bytes');
  const plain = Buffer.from(email, 'utf8');
  if (plain.length < 1 || plain.length > EMAIL_PLAINTEXT_MAX_BYTES) throw new RangeError('invite email length out of range');
  const cipher = createCipheriv('aes-256-gcm', key, nonce, { authTagLength: EMAIL_CIPHER_TAG_BYTES });
  cipher.setAAD(inviteEmailAad(binding));
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return new Uint8Array(Buffer.concat([Buffer.from(nonce), body, cipher.getAuthTag()]));
}

/** Descifra; `null` ante cualquier fallo. */
export function openInviteEmail(key: Uint8Array, binding: InviteEmailBinding, blob: Uint8Array): string | null {
  try {
    if (key.length !== EMAIL_CIPHER_KEY_BYTES || blob.length < EMAIL_CIPHERTEXT_MIN_BYTES || blob.length > EMAIL_CIPHERTEXT_MAX_BYTES) return null;
    const buffer = Buffer.from(blob.buffer, blob.byteOffset, blob.byteLength);
    const nonce = buffer.subarray(0, EMAIL_CIPHER_NONCE_BYTES);
    const tag = buffer.subarray(buffer.length - EMAIL_CIPHER_TAG_BYTES);
    const body = buffer.subarray(EMAIL_CIPHER_NONCE_BYTES, buffer.length - EMAIL_CIPHER_TAG_BYTES);
    const decipher = createDecipheriv('aes-256-gcm', key, nonce, { authTagLength: EMAIL_CIPHER_TAG_BYTES });
    decipher.setAAD(inviteEmailAad(binding));
    decipher.setAuthTag(tag);
    const email = Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8');
    return email.length === 0 ? null : email;
  } catch {
    return null;
  }
}
