/**
 * Cliente de /admin para el acceso con usuario y contraseña (021, Bloque O, T3124; contrato `admin-credentials`): `POST /api/admin/auth/password/login`, `POST /api/admin/session/password`
 * (cambio obligatorio y voluntario) y el alta `POST /api/admin/administrators` con `mode: "PASSWORD"`. Misma origen, cookie propia y `X-Argos-Request` en toda escritura. El resultado se reduce a un
 * tipo cerrado: nunca se conserva texto libre del servidor. La contraseña temporal del alta viaja solo en el valor devuelto (una vez) y este módulo no la guarda en ningún sitio.
 *
 * @implements REQ-ADM21-010, REQ-ADM21-011, REQ-ADM21-012, INV-021-009
 */
import type { PlatformRole } from './administrators-view.ts';

const BASE = '/api/admin';
/** Código del 403 de la puerta única mientras la contraseña temporal sigue vigente (INV-021-011). */
export const PASSWORD_CHANGE_REQUIRED_CODE = 'ERR-ADM21-PASSWORD-CHANGE-REQUIRED';

interface Reply {
  readonly status: number;
  readonly problem: boolean;
  readonly code: string | null;
  readonly body: unknown;
}

async function post(path: string, body: unknown): Promise<Reply | null> {
  const hasBody = body !== undefined;
  try {
    const response = await fetch(`${BASE}${path}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { Accept: 'application/json', 'X-Argos-Request': '1', ...(hasBody ? { 'Content-Type': 'application/json' } : {}) },
      ...(hasBody ? { body: JSON.stringify(body) } : {}),
    });
    const problem = (response.headers.get('content-type') ?? '').startsWith('application/problem+json');
    let parsed: unknown = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }
    const rawCode = typeof parsed === 'object' && parsed !== null ? (parsed as { code?: unknown }).code : undefined;
    const code = problem && typeof rawCode === 'string' && /^ERR-[A-Z0-9-]+$/.test(rawCode) ? rawCode : null;
    return { status: response.status, problem, code, body: parsed };
  } catch {
    return null;
  }
}

export type LoginResult = { readonly kind: 'OK'; readonly mustChangePassword: boolean } | { readonly kind: 'INVALID' } | { readonly kind: 'LOCKED' } | { readonly kind: 'FAILED' };

export async function passwordLogin(username: string, password: string): Promise<LoginResult> {
  const reply = await post('/auth/password/login', { username, password });
  if (reply === null) return { kind: 'FAILED' };
  if (reply.status === 200) {
    const parsed = reply.body as { authenticated?: unknown; mustChangePassword?: unknown } | null;
    return parsed?.authenticated === true && typeof parsed.mustChangePassword === 'boolean' ? { kind: 'OK', mustChangePassword: parsed.mustChangePassword } : { kind: 'FAILED' };
  }
  if (reply.status === 401) return { kind: 'INVALID' };
  if (reply.status === 429) return { kind: 'LOCKED' };
  return { kind: 'FAILED' };
}

export type ChangeResult = { readonly kind: 'OK' } | { readonly kind: 'WRONG_CURRENT' } | { readonly kind: 'WEAK' } | { readonly kind: 'LOCKED' } | { readonly kind: 'SESSION_LOST' } | { readonly kind: 'FAILED' };

/** La repetición de la contraseña nueva se valida solo en el cliente y no viaja. */
export async function changePassword(currentPassword: string, newPassword: string): Promise<ChangeResult> {
  const reply = await post('/session/password', { currentPassword, newPassword });
  if (reply === null) return { kind: 'FAILED' };
  if (reply.status === 204) return { kind: 'OK' };
  if (reply.status === 401) return { kind: 'WRONG_CURRENT' };
  if (reply.status === 429) return { kind: 'LOCKED' };
  if (reply.status === 422 && reply.code === 'ERR-AUTH-WEAK-PASSWORD') return { kind: 'WEAK' };
  if (reply.status === 404 && !reply.problem) return { kind: 'SESSION_LOST' };
  return { kind: 'FAILED' };
}

export type CreateResult =
  | { readonly kind: 'OK'; readonly username: string; readonly temporaryPassword: string }
  | { readonly kind: 'TAKEN' }
  | { readonly kind: 'INVALID' }
  | { readonly kind: 'GRANT_FORBIDDEN' }
  | { readonly kind: 'LIMIT' }
  | { readonly kind: 'SESSION_LOST' }
  | { readonly kind: 'FAILED' };

export async function createPasswordAdmin(username: string, role: PlatformRole): Promise<CreateResult> {
  const reply = await post('/administrators', { mode: 'PASSWORD', username, role });
  if (reply === null) return { kind: 'FAILED' };
  if (reply.status === 201) {
    const parsed = reply.body as { username?: unknown; temporaryPassword?: unknown } | null;
    const temp = parsed?.temporaryPassword;
    if (typeof parsed?.username !== 'string' || typeof temp !== 'string' || temp.length < 10 || temp.length > 128) return { kind: 'FAILED' };
    return { kind: 'OK', username: parsed.username, temporaryPassword: temp };
  }
  if (reply.status === 404 && !reply.problem) return { kind: 'SESSION_LOST' };
  if (reply.code === 'ERR-AUTH-USERNAME-TAKEN') return { kind: 'TAKEN' };
  if (reply.code === 'ERR-ADM11-GRANT-FORBIDDEN') return { kind: 'GRANT_FORBIDDEN' };
  if (reply.code === 'ERR-ADM11-DELEGATE-LIMIT-REACHED') return { kind: 'LIMIT' };
  if (reply.status === 422) return { kind: 'INVALID' };
  return { kind: 'FAILED' };
}

/** Cuenta con contraseña tal como la lista `GET /administrators` (`passwordAdmins`): nunca trae la huella ni la contraseña (INV-021-009). */
export interface PasswordAdminRow {
  readonly accountId: string;
  readonly username: string;
  readonly role: PlatformRole;
  readonly status: 'ACTIVE' | 'DISABLED';
  readonly mustChangePassword: boolean;
  readonly createdAt: string;
}

export type StatusResult = { readonly kind: 'OK' } | { readonly kind: 'SESSION_LOST' } | { readonly kind: 'ERROR'; readonly code: string | null };

/**
 * Desactivar o reactivar una cuenta con contraseña con las rutas existentes `POST /administrators/{id}/{disable,reactivate}` (el servidor resuelve que el id es una cuenta con contraseña;
 * sin `If-Match` ni cuerpo). Desactivar revoca de inmediato sus sesiones (EDGE-021-029). El resultado se reduce al código `ERR-*`.
 */
export async function setPasswordAdminStatus(accountId: string, to: 'ACTIVE' | 'DISABLED'): Promise<StatusResult> {
  const reply = await post(`/administrators/${encodeURIComponent(accountId)}/${to === 'DISABLED' ? 'disable' : 'reactivate'}`, undefined);
  if (reply === null) return { kind: 'ERROR', code: null };
  if (reply.status === 200) return { kind: 'OK' };
  if (reply.status === 404 && !reply.problem) return { kind: 'SESSION_LOST' };
  return { kind: 'ERROR', code: reply.code };
}
