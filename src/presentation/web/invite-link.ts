/**
 * Token del enlace `/register?invite=<token>` (Feature 023, Bloque F, T3631; contrato `email-invitations` 0.1.0, nota (a)): llega en la consulta, se lee UNA vez y pasa al fragmento (`#invite=`) con un
 * reemplazo del historial, de modo que no queda en la URL consultable, en el historial ni en `Referer`. Solo vive en memoria del componente; nunca se guarda en almacenamiento del navegador.
 *
 * @implements REQ-INV23-006, REQ-INV23-010
 */
const TOKEN_SHAPE = /^[A-Za-z0-9_-]{20,128}$/;

/** Token de la consulta o, si ya se movió, del fragmento; `null` si no hay o no tiene forma de token. */
export function readInviteToken(search: string, hash: string): string | null {
  const fromQuery = new URLSearchParams(search).get('invite');
  const fromHash = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash).get('invite');
  const token = fromQuery ?? fromHash;
  return token !== null && TOKEN_SHAPE.test(token) ? token : null;
}

/** Ruta con el token en el fragmento y SIN consulta (`/register#invite=<token>`). */
export const inviteFragmentPath = (pathname: string, token: string): string => `${pathname}#invite=${encodeURIComponent(token)}`;

export const INVITE_INVALID_MESSAGE = 'Este enlace de invitación ya no sirve. Puede haber vencido o ya haberse usado. Pídele a quien te invitó que te envíe uno nuevo, o crea tu cuenta sin invitación.';
export const INVITE_MISMATCH_MESSAGE = 'No pudimos usar la invitación con ese correo. Escribe el mismo correo al que llegó la invitación o crea tu cuenta sin invitación.';
