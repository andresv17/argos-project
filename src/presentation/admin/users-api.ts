/**
 * Cliente de /admin para la Gestión de usuarios (023, Bloque C, T3580, [GH:#164]; contrato `admin-users` 0.1.0 + `admin-governance` 0.4.0). Habla solo con `/api/admin/users*`, `/api/admin/signup-requests/accepted` y el step-up
 * `/api/admin/governance/step-up` (cookie propia `argos_admin_session`, cabecera `X-Argos-Request` en las escrituras). Cada respuesta se valida en forma y solo se conservan los campos del contrato: jamás correo, fecha de nacimiento,
 * edad ni contraseña (INV-023-001, D23-23). La clave temporal llega UNA vez y la interfaz no la guarda fuera del estado del componente.
 * TODO(T3580 compile): el compilador de la 023 no genera tipos de `admin-users`; las formas se tipan a mano según el contrato.
 *
 * @implements REQ-USR23-001, REQ-USR23-002, REQ-USR23-003, REQ-USR23-006, REQ-USR23-007, REQ-USR23-008, REQ-USR23-009, REQ-USR23-010, INV-023-001
 */
export type UserStatus = 'ACTIVE' | 'INACTIVE';
export type StatusFilter = 'ACTIVE' | 'INACTIVE' | 'ALL';
export type DeletionChannel = 'ADMIN_BAJA' | 'SELF_PORTAL';
export type QuotaFeature = 'SCENES' | 'ASSISTANT' | 'SUGGESTIONS';
export type DeactivationReason = 'ABUSE' | 'DUPLICATE_ACCOUNT' | 'OWNER_REQUEST' | 'LEGAL_REQUEST' | 'TEST_ACCOUNT' | 'OTHER';
const REASONS: readonly string[] = ['ABUSE', 'DUPLICATE_ACCOUNT', 'OWNER_REQUEST', 'LEGAL_REQUEST', 'TEST_ACCOUNT', 'OTHER'];

export interface QuotaCounter {
  readonly used: number;
  readonly limit: number;
}
export interface UserItem {
  readonly userRef: string;
  readonly username: string;
  readonly status: UserStatus;
  readonly requestedAt: string;
  readonly acceptedAt: string | null;
  readonly deletedAt: string | null;
  readonly deletionChannel: DeletionChannel | null;
  /** Contrato 0.1.3: código de la baja; `null` en ACTIVE, SELF_PORTAL y bajas históricas sin dato. */
  readonly deletionReason: DeactivationReason | null;
  /** Contrato 0.1.1: solo ACTIVE; ausente se trata como no bloqueada. */
  readonly locked: boolean;
  readonly quota: Readonly<Record<QuotaFeature, QuotaCounter>> | null;
  /** Contrato admin-users 0.2.0: ultima actividad UTC; `null` = «Sin dato». El servidor solo la envia a SUPER_ADMIN y OPERATOR (INV-024-002); ausente se trata como `null`. */
  readonly lastActiveAt: string | null;
}
/** Fila del historial de reinicios de cuota (admin-users 0.2.0): sin correo, usuario ni texto libre. */
export interface QuotaResetItem {
  readonly id: string;
  readonly feature: QuotaFeature;
  readonly resetAt: string;
  readonly valueBefore: number;
  readonly valueAfter: number;
  readonly actorRef: string;
  /** Nombre visible o usuario del administrador (HUM 024); `null` si el servidor no lo envía o no tiene. */
  readonly actorName: string | null;
}
export interface QuotaResetPage {
  readonly items: readonly QuotaResetItem[];
  readonly nextCursor: string | null;
}
export interface UserPage {
  readonly items: readonly UserItem[];
  readonly nextCursor: string | null;
  readonly total: number;
}
export interface AcceptedItem {
  readonly username: string;
  readonly requestedAt: string;
  readonly acceptedAt: string;
}

/**
 * `SESSION_LOST`: 401 o 404 de texto plano (sesión de /admin vencida); `NOT_FOUND`: 404 `problem+json` (la cuenta ya no existe); `FORBIDDEN`: 403 (rol o step-up, sin decir cuál); `CONFLICT`: 409 con su código de catálogo;
 * `INVALID`: 422; `RATE_LIMITED`: 429; `FAILED`: red, 5xx u otra forma.
 */
export type UsersOutcome<T> =
  | { readonly kind: 'OK'; readonly value: T }
  | { readonly kind: 'SESSION_LOST' }
  | { readonly kind: 'NOT_FOUND' }
  | { readonly kind: 'FORBIDDEN' }
  | { readonly kind: 'CONFLICT'; readonly code: string | null }
  | { readonly kind: 'INVALID' }
  | { readonly kind: 'RATE_LIMITED' }
  | { readonly kind: 'FAILED' };

const BASE = '/api/admin';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE = /^ERR-[A-Z0-9-]+$/;
const FEATURES: readonly QuotaFeature[] = ['SCENES', 'ASSISTANT', 'SUGGESTIONS'];
const isInstant = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const isInstantOrNull = (v: unknown): v is string | null => v === null || isInstant(v);
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

function parseQuota(raw: unknown): UserItem['quota'] | undefined {
  if (raw === undefined) return null;
  if (typeof raw !== 'object' || raw === null) return undefined;
  const out: Partial<Record<QuotaFeature, QuotaCounter>> = {};
  for (const feature of FEATURES) {
    const key = feature === 'SCENES' ? 'scenes' : feature === 'ASSISTANT' ? 'assistant' : 'suggestions';
    const counter = (raw as Record<string, unknown>)[key];
    if (typeof counter !== 'object' || counter === null) return undefined;
    const { used, limit } = counter as { used?: unknown; limit?: unknown };
    if (!isCount(used) || !isCount(limit)) return undefined;
    out[feature] = { used, limit };
  }
  return out as Record<QuotaFeature, QuotaCounter>;
}

export function parseUserItem(raw: unknown): UserItem | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { userRef, username, status, requestedAt, acceptedAt, deletedAt, deletionChannel, deletionReason, quota, locked, lastActiveAt } = raw as Record<string, unknown>;
  if (typeof userRef !== 'string' || !UUID.test(userRef) || typeof username !== 'string' || username.length === 0) return null;
  if (status !== 'ACTIVE' && status !== 'INACTIVE') return null;
  if (!isInstant(requestedAt) || !isInstantOrNull(acceptedAt) || !isInstantOrNull(deletedAt)) return null;
  if (deletionChannel !== null && deletionChannel !== 'ADMIN_BAJA' && deletionChannel !== 'SELF_PORTAL') return null;
  if (deletionReason !== undefined && deletionReason !== null && (typeof deletionReason !== 'string' || !REASONS.includes(deletionReason))) return null;
  if (locked !== undefined && typeof locked !== 'boolean') return null;
  if (lastActiveAt !== undefined && !isInstantOrNull(lastActiveAt)) return null;
  const parsedQuota = parseQuota(quota);
  if (parsedQuota === undefined) return null;
  return { userRef, username, status, requestedAt, acceptedAt, deletedAt, deletionChannel, deletionReason: (deletionReason ?? null) as DeactivationReason | null, locked: locked === true, quota: parsedQuota, lastActiveAt: lastActiveAt ?? null };
}

export function parseUserPage(body: unknown): UserPage | null {
  if (typeof body !== 'object' || body === null) return null;
  const { items, nextCursor, total } = body as { items?: unknown; nextCursor?: unknown; total?: unknown };
  if (!Array.isArray(items) || (nextCursor !== null && typeof nextCursor !== 'string') || !isCount(total)) return null;
  const parsed: UserItem[] = [];
  for (const raw of items) {
    const item = parseUserItem(raw);
    if (item === null) return null;
    parsed.push(item);
  }
  return { items: parsed, nextCursor: nextCursor as string | null, total };
}

export function parseQuotaResetPage(body: unknown): QuotaResetPage | null {
  if (typeof body !== 'object' || body === null) return null;
  const { items, nextCursor } = body as { items?: unknown; nextCursor?: unknown };
  if (!Array.isArray(items) || (nextCursor !== null && typeof nextCursor !== 'string')) return null;
  const out: QuotaResetItem[] = [];
  for (const raw of items) {
    if (typeof raw !== 'object' || raw === null) return null;
    const { id, feature, resetAt, valueBefore, valueAfter, actorRef, actorName } = raw as Record<string, unknown>;
    if (typeof id !== 'string' || !FEATURES.includes(feature as QuotaFeature) || !isInstant(resetAt) || !isCount(valueBefore) || !isCount(valueAfter) || typeof actorRef !== 'string') return null;
    out.push({ id, feature: feature as QuotaFeature, resetAt, valueBefore, valueAfter, actorRef, actorName: typeof actorName === 'string' && actorName.trim() !== '' ? actorName.trim() : null });
  }
  return { items: out, nextCursor: nextCursor as string | null };
}

export function parseAccepted(body: unknown): readonly AcceptedItem[] | null {
  const items = typeof body === 'object' && body !== null ? (body as { items?: unknown }).items : undefined;
  if (!Array.isArray(items)) return null;
  const out: AcceptedItem[] = [];
  for (const raw of items) {
    if (typeof raw !== 'object' || raw === null) return null;
    const { username, requestedAt, acceptedAt } = raw as Record<string, unknown>;
    if (typeof username !== 'string' || !isInstant(requestedAt) || !isInstant(acceptedAt)) return null;
    out.push({ username, requestedAt, acceptedAt });
  }
  return out;
}

async function problemCode(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.json();
    const code = typeof body === 'object' && body !== null ? (body as { code?: unknown }).code : undefined;
    return typeof code === 'string' && CODE.test(code) ? code : null;
  } catch {
    return null;
  }
}

async function call<T>(path: string, init: { readonly method: 'GET' | 'POST'; readonly body?: unknown }, parse: (body: unknown) => T | null): Promise<UsersOutcome<T>> {
  try {
    const response = await fetch(`${BASE}${path}`, {
      method: init.method,
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...(init.method === 'GET' ? {} : { 'X-Argos-Request': '1' }), ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
    if (response.status === 200) {
      const value = parse(await response.json());
      return value === null ? { kind: 'FAILED' } : { kind: 'OK', value };
    }
    const isProblem = (response.headers.get('content-type') ?? '').startsWith('application/problem+json');
    if (response.status === 401) return { kind: 'SESSION_LOST' };
    if (response.status === 404) return isProblem ? { kind: 'NOT_FOUND' } : { kind: 'SESSION_LOST' };
    if (response.status === 403) return { kind: 'FORBIDDEN' };
    if (response.status === 409) return { kind: 'CONFLICT', code: isProblem ? await problemCode(response) : null };
    if (response.status === 422) return { kind: 'INVALID' };
    if (response.status === 429) return { kind: 'RATE_LIMITED' };
    return { kind: 'FAILED' };
  } catch {
    return { kind: 'FAILED' };
  }
}

const refPath = (userRef: string): string => `/users/${encodeURIComponent(userRef)}`;
const anything = (): true => true;

export function fetchUsers(input: { readonly q: string; readonly status: StatusFilter; readonly cursor: string | null }): Promise<UsersOutcome<UserPage>> {
  const params = new URLSearchParams({ status: input.status, limit: '20' });
  if (input.q.trim() !== '') params.set('q', input.q.trim());
  if (input.cursor !== null) params.set('cursor', input.cursor);
  return call(`/users?${params.toString()}`, { method: 'GET' }, parseUserPage);
}
export const fetchUser = (userRef: string): Promise<UsersOutcome<UserItem>> => call(refPath(userRef), { method: 'GET' }, parseUserItem);
/** Historial de reinicios de cuota de una cuenta (admin-users 0.2.0, solo lectura): mas reciente primero; el cliente guarda solo el ultimo cursor. */
export function fetchQuotaResets(userRef: string, cursor: string | null): Promise<UsersOutcome<QuotaResetPage>> {
  const params = new URLSearchParams({ limit: '10' });
  if (cursor !== null) params.set('cursor', cursor);
  return call(`${refPath(userRef)}/quota-resets?${params.toString()}`, { method: 'GET' }, parseQuotaResetPage);
}
export const fetchAccepted = (): Promise<UsersOutcome<readonly AcceptedItem[]>> => call('/signup-requests/accepted', { method: 'GET' }, parseAccepted);
export const resetQuota = (userRef: string, feature: QuotaFeature): Promise<UsersOutcome<true>> => call(`${refPath(userRef)}/quota/reset`, { method: 'POST', body: { feature, confirm: true } }, anything);
export const revokeSessions = (userRef: string): Promise<UsersOutcome<true>> => call(`${refPath(userRef)}/sessions/revoke`, { method: 'POST', body: {} }, anything);
export const unlockAccount = (userRef: string): Promise<UsersOutcome<true>> => call(`${refPath(userRef)}/unlock`, { method: 'POST', body: {} }, anything);
/** Pide el grant de un solo uso de `action` ligado a la cuenta (vale 5 minutos). */
const requestGrant = (userRef: string, action: 'deactivate_user' | 'reset_password'): Promise<UsersOutcome<string>> =>
  call('/governance/step-up', { method: 'POST', body: { action, targetId: userRef } }, (body) => {
    const grantId = typeof body === 'object' && body !== null ? (body as { grantId?: unknown }).grantId : undefined;
    return typeof grantId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(grantId) ? grantId : null;
  });
/** Clave temporal (admin-users 0.1.2): primero el grant `reset_password` de esta cuenta y despues el restablecimiento con `stepUpGrantId`. */
export const issueTemporaryPassword = async (userRef: string): Promise<UsersOutcome<string>> => {
  const grant = await requestGrant(userRef, 'reset_password');
  if (grant.kind !== 'OK') return grant as UsersOutcome<string>;
  return call(`${refPath(userRef)}/password-reset`, { method: 'POST', body: { stepUpGrantId: grant.value } }, (body) => {
    const value = typeof body === 'object' && body !== null ? (body as { temporaryPassword?: unknown }).temporaryPassword : undefined;
    return typeof value === 'string' && value.length > 0 ? value : null;
  });
};

/** Paso 1 de la baja: el grant de un solo uso de la acción `deactivate_user` ligado a esta cuenta (vale 5 minutos). */
export const requestDeactivationGrant = (userRef: string): Promise<UsersOutcome<string>> => requestGrant(userRef, 'deactivate_user');
/** Paso 2: la baja con el grant, el nombre de usuario reescrito y el motivo codificado. */
export const deactivateUser = (userRef: string, input: { readonly stepUpGrantId: string; readonly confirmUsername: string; readonly reason: DeactivationReason }): Promise<UsersOutcome<true>> =>
  call(`${refPath(userRef)}/deactivate`, { method: 'POST', body: { stepUpGrantId: input.stepUpGrantId, confirm: true, confirmUsername: input.confirmUsername, reason: input.reason } }, anything);
