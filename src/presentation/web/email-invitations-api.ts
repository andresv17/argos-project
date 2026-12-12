/**
 * Cliente HTTP de las invitaciones por correo (Feature 023, Bloque F, T3631; contrato `email-invitations` 0.2.0). `fetch` propio, como `notifications-api.ts`: el cliente tipado no declara estas rutas.
 * Toda petición lleva `X-Argos-Request`, usa rutas relativas y notifica la actividad si hay sesión; el correo y el token viajan SOLO en el cuerpo (nunca en la URL), sin almacenamiento ni registro.
 * El texto de un error sale de su código; el 202 de enviar es neutro y no se interpreta.
 *
 * @implements REQ-INV23-002, REQ-INV23-005, REQ-INV23-006, REQ-INV23-010, INV-023-004
 */
import type { operations } from '../../generated/v46/api/openapi-types.ts';
import { notifyActivity } from './activity.ts';

/** Elemento de `listEmailInvitations` (email-invitations 0.2.0): el correo completo, solo para su titular; sin token, hashes ni codigo. */
export interface EmailInvitationRow {
  readonly id: string;
  readonly email: string;
  readonly status: 'PENDING';
  readonly expiresAt: string;
}
/** Respuesta de `validateInvitationToken` (email-invitations 0.1.1, compilado en v45): quien invita y el vencimiento; nunca correo. */
export type ValidatedInvitationView = operations['validateInvitationToken']['responses'][200]['content']['application/json'];
/** Cuerpo de `resendEmailInvitation` (0.1.1): el correo se reescribe y se compara con el HMAC guardado. */
/** Respuesta de `startGoogleInvite` (email-invitations 0.1.2): URL de autorizacion de Google. */
export type StartGoogleInviteView = operations['startGoogleInvite']['responses'][200]['content']['application/json'];
export type ResendBody = operations['resendEmailInvitation']['requestBody']['content']['application/json'];

export const EMAIL_INVITATION_UNEXPECTED_CODE = 'ERR-INTERNAL-UNEXPECTED';
export class EmailInvitationApiError extends Error {
  constructor(public readonly code: string, public readonly status: number) {
    super(code);
    this.name = 'EmailInvitationApiError';
  }
}

/** Texto de la interfaz por código; lo desconocido cae al genérico (sin detalle del servidor). */
export function emailInvitationProblemMessage(code: string): string {
  switch (code) {
    case 'ERR-INV23-SENDING-PAUSED':
      return 'El envío de invitaciones está en pausa por ahora. Inténtalo más tarde.';
    case 'ERR-INV23-LIMIT-REACHED':
      return 'Alcanzaste el límite de invitaciones activas. Revoca alguna pendiente o espera a que venza.';
    case 'ERR-INV23-NOT-FOUND':
      return 'No encontramos esa invitación con ese correo. Revisa que sea el mismo al que la enviaste.';
    case 'ERR-RATE-LIMITED':
      return 'Hiciste muchos intentos seguidos. Espera un momento e inténtalo de nuevo.';
    case 'ERR-SCHEMA-VALIDATION-FAILED':
      return 'Escribe un correo válido, por ejemplo nombre@ejemplo.com.';
    default:
      return 'No se pudo completar la acción. Inténtalo de nuevo.';
  }
}

async function sendJson<T>(fetchImpl: typeof fetch, method: 'GET' | 'POST' | 'DELETE', path: string, options: { readonly body?: unknown; readonly session?: boolean } = {}): Promise<T> {
  const { body, session = true } = options;
  let response: Response;
  try {
    response = await fetchImpl(path, {
      method,
      headers: { 'X-Argos-Request': '1', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new EmailInvitationApiError(EMAIL_INVITATION_UNEXPECTED_CODE, 0);
  }
  if (!response.ok) {
    let code = EMAIL_INVITATION_UNEXPECTED_CODE;
    try {
      const problem = (await response.json()) as { code?: unknown };
      if (typeof problem.code === 'string') code = problem.code;
    } catch {
      // Cuerpo no JSON: se informa como inesperado con el estado HTTP real.
    }
    throw new EmailInvitationApiError(code, response.status);
  }
  if (session) notifyActivity();
  if (response.status === 204 || response.headers.get('content-length') === '0') return undefined as T;
  const raw = await response.text();
  if (raw === '') return undefined as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new EmailInvitationApiError(EMAIL_INVITATION_UNEXPECTED_CODE, response.status);
  }
}

export interface EmailInvitationsApi {
  send(email: string): Promise<void>;
  list(): Promise<readonly EmailInvitationRow[]>;
  /** Reenviar rota el token y exige escribir otra vez el correo (no se guarda en claro). */
  resend(id: string, email: string): Promise<void>;
  revoke(id: string): Promise<void>;
  /** Pública: sin sesión ni actividad. */
  validate(token: string): Promise<ValidatedInvitationView>;
  /** Alta con Google desde la invitacion: POST con el token en el cuerpo; devuelve la URL de autorizacion de Google (el estado del flujo queda en el servidor). Publica. */
  startGoogleInvite(token: string): Promise<string>;
  /** Verificacion de correo (T3811): publica; el token va en el cuerpo. */
  verifyEmail(token: string): Promise<void>;
  /** Reenvio del enlace de verificacion con las credenciales como el login; el 202 es neutro. */
  resendVerification(identifier: string, password: string): Promise<void>;
  /** Restablecimiento de contrasena (R1, T3740): publica; el correo y el token viajan solo en el cuerpo. La solicitud es neutra (202) y la confirmacion da 204 o 404 uniforme. */
  requestPasswordReset(email: string): Promise<void>;
  confirmPasswordReset(token: string, newPassword: string): Promise<void>;
}

export function createEmailInvitationsApi(fetchImpl: typeof fetch = (...args) => fetch(...args)): EmailInvitationsApi {
  return {
    send: async (email) => {
      await sendJson<unknown>(fetchImpl, 'POST', '/api/invitations/email', { body: { email } });
    },
    list: async () => (await sendJson<{ items: EmailInvitationRow[] }>(fetchImpl, 'GET', '/api/invitations/email')).items,
    resend: async (id, email) => {
      const body: ResendBody = { email };
      await sendJson<unknown>(fetchImpl, 'POST', `/api/invitations/email/${encodeURIComponent(id)}/resend`, { body });
    },
    revoke: async (id) => {
      await sendJson<void>(fetchImpl, 'DELETE', `/api/invitations/email/${encodeURIComponent(id)}`);
    },
    validate: (token) => sendJson<ValidatedInvitationView>(fetchImpl, 'POST', '/api/invitations/email/validate', { body: { token }, session: false }),
    verifyEmail: async (token) => {
      await sendJson<void>(fetchImpl, 'POST', '/api/auth/email/verify', { body: { token }, session: false });
    },
    resendVerification: async (identifier, password) => {
      await sendJson<void>(fetchImpl, 'POST', '/api/auth/email/verification/resend', { body: { identifier, password }, session: false });
    },
    requestPasswordReset: async (email) => {
      await sendJson<void>(fetchImpl, 'POST', '/api/auth/password-reset/request', { body: { email }, session: false });
    },
    confirmPasswordReset: async (token, newPassword) => {
      await sendJson<void>(fetchImpl, 'POST', '/api/auth/password-reset/confirm', { body: { token, newPassword }, session: false });
    },
    startGoogleInvite: async (token) => (await sendJson<StartGoogleInviteView>(fetchImpl, 'POST', '/api/auth/google/start-invite', { body: { inviteToken: token }, session: false })).authorizationUrl,
  };
}

/** Correo con forma plausible (≤ 254), mismo criterio que el servidor para el formato local. */
export const isInvitableEmail = (value: string): boolean => value.trim().length <= 254 && /^[^\s@<>"',;:()[\]\\]+@[^\s@<>"',;:()[\]\\]+\.[^\s@<>"',;:()[\]\\]+$/.test(value.trim());
