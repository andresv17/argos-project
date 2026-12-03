/**
 * Destino de una invitación (T2816, REQ-CLI20-004, INV-020-005): el campo acepta un `username` o un correo completo (se detecta por la `@`).
 * Es presentación: el servidor normaliza, resuelve y responde igual exista o no la cuenta; aquí solo se arma el cuerpo y se valida la forma del correo.
 * El correo no genera sugerencias, no se muestra en pantalla ni se escribe en registros.
 *
 * @implements REQ-CLI20-004, INV-020-005
 */
export const isEmailTarget = (typed: string): boolean => typed.includes('@');

/** Forma del correo del contrato `InviteeEmail` (3 a 254, sin espacios, un `@` y un punto en el dominio). */
export const isValidInviteEmail = (email: string): boolean => email.length >= 3 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

/** Mensaje de error del campo cuando el correo no tiene forma válida (sin reflejar lo escrito). */
export const INVITE_EMAIL_INVALID_MESSAGE = 'Escribe un correo completo, por ejemplo nombre@dominio.com.';

/** Cuerpo de `POST /pets/{petId}/co-owners`: `{ email }` o `{ username }` (mutuamente excluyentes). */
export const coOwnerInviteBody = (typed: string): { readonly email: string } | { readonly username: string } => (isEmailTarget(typed) ? { email: typed.trim() } : { username: typed });

/** Cuerpo de `POST /households/{id}/invitations`: `{ email, role }` o `{ username, roleOnJoin }` (contrato `InviteMemberInputV20`). */
export const householdInviteBody = (typed: string, role: string): Record<string, string> => (isEmailTarget(typed) ? { email: typed.trim(), role } : { username: typed, roleOnJoin: role });
