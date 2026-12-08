/**
 * Cliente de `/admin` para el perfil propio (021, I-bis, T3141; REQ-ADM21-005..008): `GET`/`PUT /api/admin/profile`, foto propia (`PUT`/`DELETE /api/admin/profile/avatar`) y
 * `POST /api/admin/session/revoke-others`. Habla SOLO con `/api/admin/*` (misma origen, cookie propia, `X-Argos-Request` en toda escritura); el sujeto es el de la sesión y ningún método recibe ni
 * envía un identificador de administrador (`viewerId` es el único nombre interno, INV-021-012; la guarda T1235 reserva el otro literal a `AdminPortal.tsx`). La foto es el JPEG/WebP que exporta el
 * recortador (<= 512 KiB). Nunca conserva texto libre del servidor.
 *
 * @implements REQ-ADM21-005, REQ-ADM21-006, REQ-ADM21-007, REQ-ADM21-008, INV-021-012, REQ-BUG22-001, REQ-BUG22-002, REQ-BUG22-003, SC-022-001, SC-022-002
 */
import { parseOwnProfile, type OwnProfile, type ProfilePreferences } from './profile-view.ts';

/** `SESSION_LOST`: 401/404 de texto plano; `PASSWORD_CHANGE_REQUIRED`: 403 con el código del cambio obligatorio; `FORBIDDEN`: otro 403; `STALE`: 412; `PRECONDITION_REQUIRED`: 428. */
export type ProfileOutcome<T> =
  | { readonly kind: 'OK'; readonly value: T }
  | { readonly kind: 'SESSION_LOST' }
  | { readonly kind: 'PASSWORD_CHANGE_REQUIRED' }
  | { readonly kind: 'FORBIDDEN' }
  | { readonly kind: 'STALE' }
  | { readonly kind: 'PRECONDITION_REQUIRED' }
  | { readonly kind: 'INVALID' }
  | { readonly kind: 'TOO_LARGE' }
  | { readonly kind: 'WRONG_TYPE' }
  | { readonly kind: 'RATE_LIMITED' }
  | { readonly kind: 'FAILED'; readonly status: number | null; readonly cause: string };

/** Diagnóstico (022, T3212; REQ-BUG22-002): `cause` es un código estable en mayúsculas, sin texto del servidor ni datos personales. */
const failed = (status: number | null, cause: string): { readonly kind: 'FAILED'; readonly status: number | null; readonly cause: string } => ({ kind: 'FAILED', status, cause });

class CauseError extends Error {
  constructor(readonly cause: string) {
    super(cause);
  }
}

export interface ProfileSnapshot {
  readonly profile: OwnProfile;
  /** ETag vigente: el siguiente `PUT` lo envía como `If-Match`. */
  readonly etag: string;
}

const BASE = '/api/admin';
const ETAG = /^"[A-Za-z0-9_-]{8,64}"$/;

async function problemCode(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.json();
    const code = typeof body === 'object' && body !== null ? (body as { code?: unknown }).code : undefined;
    return typeof code === 'string' && /^ERR-[A-Z0-9-]+$/.test(code) ? code : null;
  } catch {
    return null;
  }
}

async function failureOf<T>(response: Response): Promise<ProfileOutcome<T>> {
  const isProblem = (response.headers.get('content-type') ?? '').startsWith('application/problem+json');
  if (response.status === 401) return { kind: 'SESSION_LOST' };
  if (response.status === 404) return isProblem ? failed(404, 'NOT_FOUND_PROBLEM') : { kind: 'SESSION_LOST' };
  if (response.status === 403) return isProblem && (await problemCode(response)) === 'ERR-ADM21-PASSWORD-CHANGE-REQUIRED' ? { kind: 'PASSWORD_CHANGE_REQUIRED' } : { kind: 'FORBIDDEN' };
  if (response.status === 412) return { kind: 'STALE' };
  if (response.status === 428) return { kind: 'PRECONDITION_REQUIRED' };
  if (response.status === 413) return { kind: 'TOO_LARGE' };
  if (response.status === 415) return { kind: 'WRONG_TYPE' };
  if (response.status === 422) return { kind: 'INVALID' };
  if (response.status === 429) return { kind: 'RATE_LIMITED' };
  return failed(response.status, response.status >= 500 ? 'SERVER_ERROR' : 'HTTP_ERROR');
}

async function send<T>(path: string, init: { readonly method: 'GET' | 'PUT' | 'POST' | 'DELETE'; readonly headers?: Record<string, string>; readonly body?: BodyInit }, parse: (response: Response) => Promise<T | null>): Promise<ProfileOutcome<T>> {
  try {
    const response = await fetch(`${BASE}${path}`, {
      method: init.method,
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...(init.method === 'GET' ? {} : { 'X-Argos-Request': '1' }), ...(init.headers ?? {}) },
      ...(init.body === undefined ? {} : { body: init.body }),
    });
    if (response.status === 200 || response.status === 204) {
      try {
        const value = await parse(response);
        return value === null ? failed(response.status, 'BODY_INVALID') : { kind: 'OK', value };
      } catch (error) {
        return failed(response.status, error instanceof CauseError ? error.cause : 'BODY_INVALID');
      }
    }
    return await failureOf<T>(response);
  } catch {
    return failed(null, 'NETWORK');
  }
}

async function snapshotOf(response: Response): Promise<ProfileSnapshot | null> {
  const etag = response.headers.get('etag');
  if (etag === null || !ETAG.test(etag)) throw new CauseError('ETAG_INVALID');
  const profile = parseOwnProfile(await response.json());
  return profile === null ? null : { profile, etag };
}

export const getOwnProfile = (): Promise<ProfileOutcome<ProfileSnapshot>> => send('/profile', { method: 'GET' }, snapshotOf);

/** Reemplazo parcial a nivel de campo raíz; `etag` es el de la última lectura (`If-Match`). */
export const saveOwnProfile = (etag: string, changes: { readonly displayName?: string | null; readonly preferences?: ProfilePreferences }): Promise<ProfileOutcome<ProfileSnapshot>> =>
  send('/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'If-Match': etag }, body: JSON.stringify(changes) }, snapshotOf);

const parseVersion = async (response: Response): Promise<number | null> => {
  const version = ((await response.json()) as { avatarVersion?: unknown } | null)?.avatarVersion;
  return typeof version === 'number' && Number.isInteger(version) && version >= 1 ? version : null;
};

/** Sube la foto ya recortada y exportada (el tipo declarado debe coincidir con la firma); devuelve la versión nueva. */
export const uploadOwnAvatar = (photo: Blob): Promise<ProfileOutcome<number>> => send('/profile/avatar', { method: 'PUT', headers: { 'Content-Type': photo.type }, body: photo }, parseVersion);

export const deleteOwnAvatar = (): Promise<ProfileOutcome<true>> => send<true>('/profile/avatar', { method: 'DELETE' }, async () => true);

/** Cierra las demás sesiones del mismo administrador y conserva la actual; devuelve cuántas cerró. */
export const revokeOtherSessions = (): Promise<ProfileOutcome<number>> =>
  send('/session/revoke-others', { method: 'POST' }, async (response) => {
    const revoked = ((await response.json()) as { revoked?: unknown } | null)?.revoked;
    return typeof revoked === 'number' && Number.isInteger(revoked) && revoked >= 0 ? revoked : null;
  });

/** URL de la foto propia con su versión (la misma origen; sin la clave del objeto). */
export const ownAvatarUrl = (version: number): string => `${BASE}/profile/avatar?v=${encodeURIComponent(String(version))}`;
