/**
 * Adaptador AES-256-GCM del correo de las invitaciones PENDIENTES (feature 023, Bloque F; email-invitations 0.2.0 APPROVED, D23-27; veredicto /trinity 2026-12-12). Claves y versiones vienen de `invite-email-enc-config.ts`.
 * Nonce de 12 bytes de `node:crypto` por CADA cifrado (reenvios incluidos). Descifra con la clave de la version guardada (vigente o `_PREV`); version desconocida o cualquier fallo = `null` (falla cerrado, sin detalle).
 *
 * @implements REQ-INV23-005, REQ-INV23-010, INV-023-003
 */
import { randomBytes } from 'node:crypto';
import { EMAIL_CIPHER_NONCE_BYTES, openInviteEmail, sealInviteEmail } from '../../domain/invitations/email-cipher.ts';
import type { InviteEmailBindingContext, InviteEmailCipherPort, SealedEmail } from '../../application/ports/invite-email-cipher.port.ts';

export interface InviteEmailEncKey {
  readonly key: Uint8Array;
  readonly version: number;
}

export class AesGcmInviteEmailCipher implements InviteEmailCipherPort {
  constructor(
    private readonly current: InviteEmailEncKey,
    private readonly previous: InviteEmailEncKey | null = null,
    private readonly nonce: () => Uint8Array = () => randomBytes(EMAIL_CIPHER_NONCE_BYTES),
  ) {}

  seal(email: string, context: InviteEmailBindingContext): SealedEmail {
    const binding = { id: context.id, inviterUserId: context.inviterUserId, keyVersion: this.current.version };
    return { ciphertext: sealInviteEmail(this.current.key, this.nonce(), binding, email), keyVersion: this.current.version };
  }

  open(sealed: SealedEmail, context: InviteEmailBindingContext): { readonly email: string; readonly stale: boolean } | null {
    const key = sealed.keyVersion === this.current.version ? this.current : this.previous !== null && sealed.keyVersion === this.previous.version ? this.previous : null;
    if (key === null) return null;
    const email = openInviteEmail(key.key, { id: context.id, inviterUserId: context.inviterUserId, keyVersion: key.version }, sealed.ciphertext);
    return email === null ? null : { email, stale: key !== this.current };
  }
}
