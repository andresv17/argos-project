/**
 * Lógica pura de «Mi perfil» en /admin (021, I-bis, T3144; REQ-ADM21-006, REQ-ADM21-008): validación del formulario con las reglas del servidor (`profile-view.ts`), foco al primer error, guardado con `If-Match`
 * (solo lo cambiado; nada si no hay cambios) y textos de fallo y de resumen. Sin DOM. La red va únicamente por `profile-api.ts` (solo `/api/admin/*`).
 *
 * @implements REQ-ADM21-006, REQ-ADM21-008, NFR-021-007
 */
import { saveOwnProfile, type ProfileOutcome, type ProfileSnapshot } from './profile-api.ts';
import { validateDisplayName, validateTimeZone, profileChanges } from './profile-view.ts';

export type ProfileFieldId = 'pf-name' | 'pf-tz';
export interface ProfileFieldErrors {
  readonly displayName?: string;
  readonly timeZone?: string;
}
export interface ProfileDraft {
  readonly displayName: string;
  /** Vacía = la del navegador. */
  readonly timeZone: string;
  readonly notifyPendingRegistrations: boolean;
  readonly notifyOpenDisputes: boolean;
}
export type ProfileFailureKind = Exclude<ProfileOutcome<never>['kind'], 'OK'>;

export const PROFILE_FIELD_IDS = { displayName: 'pf-name', timeZone: 'pf-tz' } as const;
export const DISPLAY_NAME_ERRORS = { LONG: 'El nombre puede tener hasta 60 caracteres.', CHARS: 'El nombre no puede llevar «<», «>» ni caracteres de control.' } as const;
export const TIME_ZONE_ERROR = 'Escribe una zona horaria válida, por ejemplo America/Bogota, o déjala vacía para usar la de tu navegador.';

export function validateProfileForm(input: { readonly displayName: string; readonly timeZone: string }): {
  readonly errors: ProfileFieldErrors;
  readonly displayName: string | null;
  readonly timeZone: string | null;
} {
  const name = validateDisplayName(input.displayName);
  const zone = validateTimeZone(input.timeZone);
  return {
    errors: { ...(name.ok ? {} : { displayName: DISPLAY_NAME_ERRORS[name.reason] }), ...(zone.ok ? {} : { timeZone: TIME_ZONE_ERROR }) },
    displayName: name.ok ? name.value : null,
    timeZone: zone.ok ? zone.value : null,
  };
}

/** Primer campo con error en el orden visual del formulario; el foco va ahí (WCAG 3.3.1). */
export function firstInvalidProfileFieldId(errors: ProfileFieldErrors): ProfileFieldId | null {
  if (errors.displayName !== undefined) return 'pf-name';
  if (errors.timeZone !== undefined) return 'pf-tz';
  return null;
}

/** Grupos de «Mi perfil» (mismo orden y rótulos que el perfil del portal web, AD-17-08): el valor es el identificador de la pestaña. */
export type ProfileTabId = 'datos' | 'seguridad' | 'preferencias';
export const PROFILE_TABS: ReadonlyArray<{ readonly value: ProfileTabId; readonly label: string }> = [
  { value: 'datos', label: 'Datos personales y contacto' },
  { value: 'seguridad', label: 'Seguridad y sesión' },
  { value: 'preferencias', label: 'Preferencias' },
];

/** Grupo donde vive cada campo editable: el foco al primer error abre antes ese grupo. */
export function profileTabOfField(field: ProfileFieldId | null): ProfileTabId | null {
  if (field === 'pf-name') return 'datos';
  if (field === 'pf-tz') return 'preferencias';
  return null;
}

/** Pestaña a la que llevan las flechas, Inicio y Fin desde `current` (circular); `null` para cualquier otra tecla. */
export function nextProfileTab(key: string, current: ProfileTabId): ProfileTabId | null {
  const index = PROFILE_TABS.findIndex((tab) => tab.value === current);
  const count = PROFILE_TABS.length;
  const to = key === 'ArrowRight' || key === 'ArrowDown' ? (index + 1) % count : key === 'ArrowLeft' || key === 'ArrowUp' ? (index - 1 + count) % count : key === 'Home' ? 0 : key === 'End' ? count - 1 : null;
  return to === null ? null : (PROFILE_TABS[to]?.value ?? null);
}

export type SaveResult =
  | { readonly kind: 'NOTHING' }
  | { readonly kind: 'INVALID'; readonly errors: ProfileFieldErrors }
  | { readonly kind: 'SAVED'; readonly snapshot: ProfileSnapshot }
  | { readonly kind: 'FAILED'; readonly failure: ProfileFailureKind };

/** Valida, calcula el cuerpo parcial y lo envía con el ETag de la última lectura. */
export async function saveProfileDraft(saved: ProfileSnapshot, draft: ProfileDraft): Promise<SaveResult> {
  const checked = validateProfileForm(draft);
  if (Object.keys(checked.errors).length > 0) return { kind: 'INVALID', errors: checked.errors };
  const changes = profileChanges(saved.profile, {
    displayName: checked.displayName,
    preferences: { language: 'es', timeZone: checked.timeZone, notifyPendingRegistrations: draft.notifyPendingRegistrations, notifyOpenDisputes: draft.notifyOpenDisputes },
  });
  if (changes === null) return { kind: 'NOTHING' };
  const outcome = await saveOwnProfile(saved.etag, changes);
  return outcome.kind === 'OK' ? { kind: 'SAVED', snapshot: outcome.value } : { kind: 'FAILED', failure: outcome.kind };
}

const FAILURE_TEXT: Readonly<Record<ProfileFailureKind, string>> = {
  SESSION_LOST: 'Tu sesión terminó. Vuelve a entrar para continuar.',
  PASSWORD_CHANGE_REQUIRED: 'Antes de seguir debes cambiar tu contraseña temporal.',
  FORBIDDEN: 'No tienes permiso para hacer este cambio.',
  STALE: 'Tu perfil cambió en otra sesión. Lo actualizamos; revisa los datos y guarda de nuevo.',
  PRECONDITION_REQUIRED: 'No se pudo comprobar la versión de tu perfil. Recarga la página e inténtalo de nuevo.',
  INVALID: 'Algún dato no es válido. Revisa el nombre y la zona horaria.',
  TOO_LARGE: 'La foto pesa demasiado. Prueba con otra más ligera.',
  WRONG_TYPE: 'La foto debe ser JPEG, PNG o WebP.',
  RATE_LIMITED: 'Hiciste muchos intentos seguidos. Espera un momento e inténtalo de nuevo.',
  FAILED: 'No se pudo completar la operación. Inténtalo de nuevo.',
};

export const profileFailureText = (kind: ProfileFailureKind): string => FAILURE_TEXT[kind];

export const PROFILE_LOAD_FAILED = 'No se pudo cargar tu perfil. Inténtalo de nuevo.';
export const PROFILE_SAVED = 'Cambios guardados.';
export const PROFILE_NOTHING_TO_SAVE = 'No hay cambios que guardar.';

export function revokeSummary(revoked: number): string {
  if (revoked === 0) return 'No había otras sesiones abiertas. Esta sesión sigue activa.';
  return `Cerramos ${revoked} ${revoked === 1 ? 'sesión abierta' : 'sesiones abiertas'}.`;
}
