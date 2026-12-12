/**
 * Puerto del cifrado del correo de las invitaciones PENDIENTES (feature 023, Bloque F; contrato `email-invitations` 0.2.0 APPROVED, D23-27). La implementacion (AES-256-GCM, claves de Secret Manager, nonce aleatorio)
 * vive en infraestructura; la aplicacion solo sella y abre. Sin puerto inyectado (sin clave) la creacion falla cerrado y la lista responde un 5xx generico.
 *
 * @implements REQ-INV23-005, REQ-INV23-010, INV-023-003
 */

/** Correo sellado tal como se guarda: `nonce || ciphertext || tag` y la version de la clave que lo cifro. */
export interface SealedEmail {
  readonly ciphertext: Uint8Array;
  readonly keyVersion: number;
}

export interface InviteEmailBindingContext {
  readonly id: string;
  readonly inviterUserId: string;
}

export interface InviteEmailCipherPort {
  /** Cifra el correo normalizado con la clave VIGENTE y un nonce aleatorio nuevo. */
  seal(email: string, context: InviteEmailBindingContext): SealedEmail;
  /** Descifra con la clave de la version del registro (vigente o `_PREV`); `null` ante cualquier fallo (falla cerrado). `stale` = se abrio con la version anterior (re-cifrado perezoso). */
  open(sealed: SealedEmail, context: InviteEmailBindingContext): { readonly email: string; readonly stale: boolean } | null;
}
