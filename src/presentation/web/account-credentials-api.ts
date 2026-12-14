/**
 * Credenciales de «Mi cuenta» desde la SPA (Feature 024, Bloque D, T3977, GH #180; contrato `account-credentials` 0.1.1 APPROVED y `error-catalog` 0.2.2 APPROVED):
 * - `POST /api/account/password/create/reauth` (inicio de la re-autenticacion reciente con Google; 200 `{authorizationUrl}`),
 * - `POST /api/account/password/create` (primera contrasena local; 204),
 * - `DELETE /api/account/google` (desvincular con la contrasena actual; 204).
 * Usa el transporte crudo de `api.ts` (sin llamadas directas a la red, INV-AUTH2-002; `X-Argos-Request` en toda peticion, INV-AUTH-007). La prueba de Google vive en el servidor: la SPA no la ve ni la guarda.
 * Nunca se muestra el cuerpo del error del servidor: solo su `code`, con el texto del catalogo (`detailTemplate`; la prueba t3977 los compara con `error-catalog-0.2.2`). Las contrasenas nunca se registran ni se conservan.
 *
 * @implements REQ-CRD24-002, REQ-CRD24-003, INV-024-005, INV-AUTH2-002, INV-AUTH-007, EDGE-024-008, EDGE-024-030, EDGE-024-031
 */
import { notifyActivity } from './activity.ts';
import { createRawTransport, type RawTransport } from './api.ts';

const UNEXPECTED_CODE = 'ERR-INTERNAL-UNEXPECTED';
const GOOGLE_URL = /^https:\/\/accounts\.google\.com\//;

/** Texto literal de `detailTemplate` en `error-catalog-0.2.1/0.2.2` de la 024 (la SPA no importa `generated/v47`; t3977 lo compara con el catalogo). */
export const CREDENTIAL_MESSAGES = {
  'ERR-CRD24-PASSWORD-ALREADY-SET': 'Tu cuenta ya tiene una contraseña. Para cambiarla usa «Cambiar contraseña».',
  'ERR-CRD24-REAUTH-REQUIRED': 'Confirma tu identidad con Google para continuar.',
  'ERR-CRD24-LAST-ACCESS-METHOD': 'Crea primero una contraseña para poder desvincular Google.',
  'ERR-CRD24-NO-LOCAL-EMAIL': 'Agrega y verifica primero un correo local en tu cuenta.',
  'ERR-CRD24-GOOGLE-NOT-LINKED': 'Tu cuenta ya no tiene Google vinculado.',
} as const;
export type CredentialErrorCode = keyof typeof CREDENTIAL_MESSAGES;

export const WRONG_PASSWORD_MESSAGE = 'La contraseña no es correcta.';
export const INVALID_NEW_PASSWORD_MESSAGE = 'Usa entre 10 y 128 caracteres, con una mayúscula, un número y un símbolo.';
export const RATE_LIMITED_MESSAGE = 'Hiciste muchos intentos. Espera un momento y vuelve a intentarlo.';
export const GENERIC_FAILURE_MESSAGE = 'No pudimos completar la acción y no cambió nada. Intenta de nuevo.';
export const SESSION_LOST_MESSAGE = 'Tu sesión terminó. Vuelve a entrar para continuar.';

/** Error de la API: `code` estable (o `ERR-INTERNAL-UNEXPECTED`) y estado HTTP (0 sin respuesta). */
export class CredentialsApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
  ) {
    super(code);
    this.name = 'CredentialsApiError';
  }
}

export interface AccountCredentialsApi {
  /** URL de autorizacion de Google (solo `https://accounts.google.com/`). */
  startCreatePasswordReauth(): Promise<string>;
  createPassword(newPassword: string): Promise<void>;
  unlinkGoogle(currentPassword: string): Promise<void>;
}

export function createAccountCredentialsApi(transport: RawTransport = createRawTransport(''), baseUrl = '/api'): AccountCredentialsApi {
  async function send(method: 'POST' | 'DELETE', path: string, body?: string): Promise<Response> {
    let response: Response;
    try {
      response = await transport(`${baseUrl}${path}`, { method, headers: { 'X-Argos-Request': '1', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, ...(body === undefined ? {} : { body }) });
    } catch {
      throw new CredentialsApiError(UNEXPECTED_CODE, 0);
    }
    if (!response.ok) {
      let code = UNEXPECTED_CODE;
      try {
        const problem = (await response.json()) as { code?: unknown };
        if (typeof problem.code === 'string') code = problem.code;
      } catch {
        // Cuerpo no JSON: se informa como inesperado con el estado HTTP real.
      }
      throw new CredentialsApiError(code, response.status);
    }
    notifyActivity();
    return response;
  }
  return {
    async startCreatePasswordReauth() {
      const response = await send('POST', '/account/password/create/reauth');
      let url: unknown;
      try {
        url = ((await response.json()) as { authorizationUrl?: unknown }).authorizationUrl;
      } catch {
        url = undefined;
      }
      if (typeof url !== 'string' || !GOOGLE_URL.test(url)) throw new CredentialsApiError(UNEXPECTED_CODE, response.status);
      return url;
    },
    async createPassword(newPassword) {
      await send('POST', '/account/password/create', JSON.stringify({ newPassword }));
    },
    async unlinkGoogle(currentPassword) {
      await send('DELETE', '/account/google', JSON.stringify({ currentPassword }));
    },
  };
}

export type CredentialsAction = 'reauth' | 'create' | 'unlink';
export interface CredentialsFeedback {
  /** `field` = el error pertenece al campo de contrasena; `reauth` = hay que volver al paso 1; `already` = la cuenta ya tiene contrasena; `global` = mensaje general. */
  readonly kind: 'field' | 'reauth' | 'already' | 'notLinked' | 'global';
  readonly message: string;
}

/** Traduce un fallo a texto del catalogo (nunca el cuerpo crudo del servidor). */
export function credentialsFeedback(error: unknown, action: CredentialsAction): CredentialsFeedback {
  const failure = error instanceof CredentialsApiError ? error : new CredentialsApiError(UNEXPECTED_CODE, 0);
  if (failure.code === 'ERR-CRD24-REAUTH-REQUIRED') return { kind: 'reauth', message: CREDENTIAL_MESSAGES['ERR-CRD24-REAUTH-REQUIRED'] };
  if (failure.code === 'ERR-CRD24-PASSWORD-ALREADY-SET') return { kind: 'already', message: CREDENTIAL_MESSAGES['ERR-CRD24-PASSWORD-ALREADY-SET'] };
  if (failure.code === 'ERR-CRD24-GOOGLE-NOT-LINKED') return { kind: 'notLinked', message: CREDENTIAL_MESSAGES['ERR-CRD24-GOOGLE-NOT-LINKED'] };
  if (failure.code === 'ERR-CRD24-LAST-ACCESS-METHOD' || failure.code === 'ERR-CRD24-NO-LOCAL-EMAIL') return { kind: 'global', message: CREDENTIAL_MESSAGES[failure.code] };
  if (failure.status === 429) return { kind: 'global', message: RATE_LIMITED_MESSAGE };
  if (action === 'unlink' && failure.status === 401 && failure.code === 'ERR-AUTH-INVALID-CREDENTIALS') return { kind: 'field', message: WRONG_PASSWORD_MESSAGE };
  if (action === 'create' && (failure.status === 422 || failure.status === 413 || failure.code === 'ERR-AUTH-WEAK-PASSWORD')) return { kind: 'field', message: INVALID_NEW_PASSWORD_MESSAGE };
  if (failure.status === 401) return { kind: 'global', message: SESSION_LOST_MESSAGE };
  return { kind: 'global', message: GENERIC_FAILURE_MESSAGE };
}
