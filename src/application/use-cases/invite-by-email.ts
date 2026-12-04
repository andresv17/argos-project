/**
 * Invitar por correo (T2815, REQ-CLI20-004, INV-020-005, EDGE-020-006): utilidades comunes a `inviteMember` (Tipi) e `inviteCoOwner` (co-propiedad).
 * El correo se normaliza (NFC, trim, minúsculas), se resuelve SOLO con `findVerifiedByEmail` y NUNCA se guarda, registra, audita ni devuelve:
 * las filas que dejan los destinos sin cuenta elegible llevan una etiqueta genérica con un sufijo del id (sin identificador del invitado).
 *
 * @implements REQ-CLI20-004, INV-020-005, EDGE-020-006, NFR-020-003
 */

/** Etiqueta genérica de una invitación por correo (no hay username que mostrar). */
export const EMAIL_INVITE_LABEL = 'por correo';

/** `por correo a1b2c3d4`: única por invitación (índice abierto por hogar) y sin dato del correo. */
export const emailInviteLabel = (id: string): string => `${EMAIL_INVITE_LABEL} ${id.replace(/-/g, '').slice(0, 8)}`;

/** ¿El cuerpo viene por correo? Presencia de la clave `email` (el `oneOf` del contrato lo valida después, sin mezclar con `username`). */
export const isEmailInvite = (input: unknown): boolean => typeof input === 'object' && input !== null && !Array.isArray(input) && Object.hasOwn(input, 'email');

/** Copia del cuerpo con el correo normalizado (NFC, recortado, minúsculas); un valor que no es texto se deja tal cual para que el esquema lo rechace. */
export function withNormalizedEmail(input: unknown): unknown {
  if (!isEmailInvite(input)) return input;
  const body = input as Record<string, unknown>;
  const email = body['email'];
  return { ...body, email: typeof email === 'string' ? email.normalize('NFC').trim().toLowerCase() : email };
}
