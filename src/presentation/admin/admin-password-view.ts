/**
 * Lógica pura de las vistas de /admin con usuario y contraseña (021, Bloque O, T3124; REQ-ADM21-010, REQ-ADM21-011, REQ-ADM21-012): reglas del cliente (solo comodidad; el servidor decide),
 * textos de error y orden de foco. Sin DOM ni red. «Repetir contraseña» se valida solo aquí y nunca viaja (decisión de Neo).
 *
 * @implements REQ-ADM21-010, REQ-ADM21-011, REQ-ADM21-012, INV-021-010
 */

export const USERNAME_PATTERN = /^[A-Za-z0-9._-]{3,64}$/;
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;
const SYMBOLS = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~';

export type FieldErrors<K extends string> = Readonly<Partial<Record<K, string>>>;

/** `EMPTY`: sin texto tras recortar; `INVALID`: fuera de 3..64 o con caracteres no permitidos; `null`: válido. */
export function validateUsername(raw: string): 'EMPTY' | 'INVALID' | null {
  const value = raw.trim();
  if (value.length === 0) return 'EMPTY';
  return USERNAME_PATTERN.test(value) ? null : 'INVALID';
}

export interface PasswordRules {
  readonly length: boolean;
  readonly upper: boolean;
  readonly number: boolean;
  readonly symbol: boolean;
}

/** Requisitos de la contraseña nueva (INV-AUTH2-001): longitud en puntos de código, mayúscula Unicode, dígito ASCII y uno de los 32 símbolos ASCII. */
export function passwordRules(password: string): PasswordRules {
  const characters = Array.from(password);
  return {
    length: characters.length >= PASSWORD_MIN && characters.length <= PASSWORD_MAX,
    upper: /\p{Lu}/u.test(password),
    number: /[0-9]/.test(password),
    symbol: characters.some((c) => SYMBOLS.includes(c)),
  };
}

export const RULE_TEXT: Readonly<Record<keyof PasswordRules, string>> = {
  length: 'Entre 10 y 128 caracteres',
  upper: 'Una letra mayúscula',
  number: 'Un número',
  symbol: 'Un símbolo',
};

export const USERNAME_EMPTY_TEXT = 'Escribe tu usuario.';
export const PASSWORD_EMPTY_TEXT = 'Escribe tu contraseña.';
export const USERNAME_INVALID_TEXT = 'El usuario debe tener entre 3 y 64 caracteres: letras, números, punto, guion o guion bajo.';
export const USERNAME_TAKEN_TEXT = 'Ya existe una cuenta con ese nombre de usuario.';
export const CURRENT_EMPTY_TEXT = 'Escribe la contraseña actual.';
export const NEXT_WEAK_TEXT = 'La contraseña debe tener entre 10 y 128 caracteres e incluir al menos una mayúscula, un número y un símbolo.';
export const REPEAT_MISMATCH_TEXT = 'Escribe la misma contraseña nueva en los dos campos.';

export function validateLoginForm(v: { readonly username: string; readonly password: string }): FieldErrors<'username' | 'password'> {
  return {
    ...(v.username.trim().length === 0 ? { username: USERNAME_EMPTY_TEXT } : {}),
    ...(v.password.length === 0 ? { password: PASSWORD_EMPTY_TEXT } : {}),
  };
}

export function validateChangeForm(v: { readonly current: string; readonly next: string; readonly repeat: string }): FieldErrors<'current' | 'next' | 'repeat'> {
  const rules = passwordRules(v.next);
  const weak = !(rules.length && rules.upper && rules.number && rules.symbol);
  return {
    ...(v.current.length === 0 ? { current: CURRENT_EMPTY_TEXT } : {}),
    ...(weak ? { next: NEXT_WEAK_TEXT } : {}),
    // Solo se compara cuando la nueva es válida: así el primer error visible es el de la nueva.
    ...(!weak && v.repeat !== v.next ? { repeat: REPEAT_MISMATCH_TEXT } : {}),
  };
}

/** Primer campo con error en el orden visual del formulario; `null` si no hay ninguno. */
export function firstInvalidFieldId<K extends string>(order: readonly K[], errors: FieldErrors<K>): K | null {
  return order.find((key) => errors[key] !== undefined) ?? null;
}

export type LoginFailure = 'INVALID' | 'LOCKED' | 'FAILED';
export const LOGIN_FAILURE: Readonly<Record<LoginFailure, string>> = {
  INVALID: 'Usuario o contraseña incorrectos.',
  LOCKED: 'Demasiados intentos fallidos. Intenta de nuevo en 15 minutos.',
  FAILED: 'No pudimos completar el acceso. Inténtalo de nuevo.',
};

export type ChangeFailure = 'WRONG_CURRENT' | 'WEAK' | 'LOCKED' | 'NOT_PASSWORD_SESSION' | 'FAILED';
export const CHANGE_FAILURE: Readonly<Record<ChangeFailure, string>> = {
  WRONG_CURRENT: 'La contraseña actual no es correcta.',
  WEAK: NEXT_WEAK_TEXT,
  LOCKED: 'Demasiados intentos fallidos. Intenta de nuevo en 15 minutos.',
  NOT_PASSWORD_SESSION: 'Para cambiar la contraseña entra con tu usuario y contraseña.',
  FAILED: 'No pudimos cambiar la contraseña. Inténtalo de nuevo.',
};

export type CreateFailure = 'TAKEN' | 'INVALID' | 'GRANT_FORBIDDEN' | 'LIMIT' | 'FAILED';
export const CREATE_FAILURE: Readonly<Record<CreateFailure, string>> = {
  TAKEN: USERNAME_TAKEN_TEXT,
  INVALID: USERNAME_INVALID_TEXT,
  GRANT_FORBIDDEN: 'Esta operación sobre roles de super-administrador solo la puede hacer el administrador raíz.',
  LIMIT: 'Se alcanzó el límite de administradores. Desactiva a alguien antes de añadir otro.',
  FAILED: 'No pudimos crear la cuenta. Inténtalo de nuevo.',
};
