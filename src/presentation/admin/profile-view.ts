/**
 * Lógica pura del perfil propio de `/admin` (021, I-bis, T3141; REQ-ADM21-005, REQ-ADM21-008; esquema `admin-profile`): validación del nombre visible y de las preferencias con las mismas reglas
 * que el servidor, lectura estricta de la respuesta de `GET`/`PUT /api/admin/profile` y comparación de borradores. Sin DOM ni red. El correo no se muestra en ninguna lista y la respuesta nunca
 * trae el identificador del administrador: la interfaz solo conoce su propio perfil (INV-021-012).
 *
 * @implements REQ-ADM21-005, REQ-ADM21-008, INV-021-012
 */

export const DISPLAY_NAME_MAX_LENGTH = 60;
const DISPLAY_NAME_PATTERN = /^[^\u0000-\u001F\u007F-\u009F​-‏‪-‮⁠⁦-⁩﻿<>]+$/;
const TIME_ZONE_PATTERN = /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){0,2}$/;

export type ViewerRole = 'SUPER_ADMIN' | 'OPERATOR' | 'SUPPORT';
const ROLES: readonly string[] = ['SUPER_ADMIN', 'OPERATOR', 'SUPPORT'];

export interface ProfilePreferences {
  readonly language: 'es';
  readonly timeZone: string | null;
  readonly notifyPendingRegistrations: boolean;
  readonly notifyOpenDisputes: boolean;
}

export interface OwnProfile {
  readonly displayName: string | null;
  /** Ausente en una cuenta solo con contraseña. */
  readonly email: string | null;
  readonly role: ViewerRole;
  readonly isRoot: boolean;
  readonly avatarVersion: number | null;
  readonly preferences: ProfilePreferences;
  readonly authMethods: { readonly google: boolean; readonly password: boolean };
}

export type NameVerdict = { readonly ok: true; readonly value: string | null } | { readonly ok: false; readonly reason: 'LONG' | 'CHARS' };

/** Nombre del formulario: vacío (tras recortar) = sin nombre (`null`); más de 60 caracteres o con `<`, `>` o control = rechazo con motivo. */
export function validateDisplayName(raw: string): NameVerdict {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: true, value: null };
  if (Array.from(trimmed).length > DISPLAY_NAME_MAX_LENGTH) return { ok: false, reason: 'LONG' };
  if (!DISPLAY_NAME_PATTERN.test(trimmed)) return { ok: false, reason: 'CHARS' };
  return { ok: true, value: trimmed };
}

/** Zona horaria del formulario: vacía = la del navegador (`null`); si no, un nombre IANA que el motor `Intl` conozca. */
export function validateTimeZone(raw: string): { readonly ok: true; readonly value: string | null } | { readonly ok: false } {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: true, value: null };
  if (trimmed.length > 64 || !TIME_ZONE_PATTERN.test(trimmed)) return { ok: false };
  try {
    new Intl.DateTimeFormat('es', { timeZone: trimmed });
    return { ok: true, value: trimmed };
  } catch {
    return { ok: false };
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export function parsePreferences(raw: unknown): ProfilePreferences | null {
  if (!isRecord(raw) || raw['language'] !== 'es') return null;
  const { timeZone, notifyPendingRegistrations, notifyOpenDisputes } = raw;
  if (timeZone !== null && typeof timeZone !== 'string') return null;
  if (typeof notifyPendingRegistrations !== 'boolean' || typeof notifyOpenDisputes !== 'boolean') return null;
  return { language: 'es', timeZone, notifyPendingRegistrations, notifyOpenDisputes };
}

/** Lectura estricta de la respuesta del perfil: cualquier forma distinta de la del contrato es `null` (la interfaz muestra el error, no datos a medias). */
export function parseOwnProfile(raw: unknown): OwnProfile | null {
  if (!isRecord(raw)) return null;
  const { displayName, email, role, isRoot, avatarVersion, authMethods } = raw;
  const preferences = parsePreferences(raw['preferences']);
  if (preferences === null) return null;
  if (displayName !== null && (typeof displayName !== 'string' || displayName.length === 0)) return null;
  if (email !== undefined && typeof email !== 'string') return null;
  if (typeof role !== 'string' || !ROLES.includes(role) || typeof isRoot !== 'boolean') return null;
  if (avatarVersion !== null && (typeof avatarVersion !== 'number' || !Number.isInteger(avatarVersion) || avatarVersion < 1)) return null;
  if (!isRecord(authMethods) || typeof authMethods['google'] !== 'boolean' || typeof authMethods['password'] !== 'boolean') return null;
  return {
    displayName: displayName as string | null,
    email: typeof email === 'string' ? email : null,
    role: role as ViewerRole,
    isRoot,
    avatarVersion: avatarVersion as number | null,
    preferences,
    authMethods: { google: authMethods['google'], password: authMethods['password'] },
  };
}

export const samePreferences = (a: ProfilePreferences, b: ProfilePreferences): boolean =>
  a.timeZone === b.timeZone && a.notifyPendingRegistrations === b.notifyPendingRegistrations && a.notifyOpenDisputes === b.notifyOpenDisputes;

/** Cuerpo parcial del `PUT`: solo lo que cambió respecto del perfil guardado; `null` si no hay nada que guardar (el botón no hace una petición vacía). */
export function profileChanges(saved: OwnProfile, draft: { readonly displayName: string | null; readonly preferences: ProfilePreferences }): { readonly displayName?: string | null; readonly preferences?: ProfilePreferences } | null {
  const body: { displayName?: string | null; preferences?: ProfilePreferences } = {};
  if (draft.displayName !== saved.displayName) body.displayName = draft.displayName;
  if (!samePreferences(draft.preferences, saved.preferences)) body.preferences = draft.preferences;
  return Object.keys(body).length === 0 ? null : body;
}
