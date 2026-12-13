/**
 * Correos propios de la cuenta en la SPA (Feature 023, Bloque A, E1, T3803; contrato `auth-registration` 0.2.0, `SelfEmailsDelta`; REQ-AUT23-009, REQ-AUT23-011, REQ-AUT23-012).
 * - `readSelfEmails` lee `emails` de la sesión del titular (desde T3819 siempre existe; `google` es `null` sin Google, y entonces solo se muestra el correo local).
 * - `resolvePrimaryEmail` replica la función pura del servidor: el elegido si existe y, si falta, el otro.
 * - `setPrimaryEmail` llama `PUT /account/primary-email` por el cliente tipado de la SPA (T3820: cliente tipado `v45`).
 * Sin `localStorage`: el estado vive en la sesión.
 *
 * @implements REQ-AUT23-009, REQ-AUT23-011, REQ-AUT23-012, INV-023-009
 */
import { unwrap, type AccountApi } from './api.ts';

export type PrimaryEmailSource = 'LOCAL' | 'GOOGLE';

export interface SelfEmailsView {
  readonly primarySource: PrimaryEmailSource;
  readonly local: { readonly address: string; readonly verified: boolean } | null;
  readonly google: { readonly address: string } | null;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** `emails` del perfil propio, o `null` si la cuenta no tiene correo de Google (o la forma no es la del contrato). */
export function readSelfEmails(user: unknown): SelfEmailsView | null {
  if (!isObject(user) || !isObject(user['emails'])) return null;
  const emails = user['emails'];
  const local = isObject(emails['local']) && typeof emails['local']['address'] === 'string' ? { address: emails['local']['address'], verified: emails['local']['verified'] === true } : null;
  const google = isObject(emails['google']) && typeof emails['google']['address'] === 'string' ? { address: emails['google']['address'] } : null;
  const primarySource = emails['primarySource'] === 'GOOGLE' ? 'GOOGLE' : 'LOCAL';
  return { primarySource, local, google };
}

/** Correo principal efectivo (REQ-AUT23-012): el elegido si existe; si falta, la otra fuente; sin ninguna, `null`. */
export function resolvePrimaryEmail(emails: SelfEmailsView): { readonly source: PrimaryEmailSource; readonly address: string } | null {
  const local = emails.local === null ? null : { source: 'LOCAL' as const, address: emails.local.address };
  const google = emails.google === null ? null : { source: 'GOOGLE' as const, address: emails.google.address };
  return (emails.primarySource === 'GOOGLE' ? google : local) ?? local ?? google;
}

/** `PUT /account/primary-email`: devuelve los correos propios ya actualizados. */
export async function setPrimaryEmail(api: AccountApi, source: PrimaryEmailSource): Promise<SelfEmailsView> {
  const data = await unwrap(api.PUT('/account/primary-email', { body: { source } }));
  const emails = readSelfEmails({ emails: data });
  if (emails === null) throw new Error('respuesta de correo principal inválida');
  return emails;
}

/** Resultado de pedir el enlace de verificacion del correo local (T3836, account-email-verification 0.1.0): el 202 es SIEMPRE el mismo, haya o no envio, y la interfaz no distingue. */
export type VerificationRequestOutcome =
  | { readonly kind: 'REQUESTED' }
  /** 429: enfriamiento de la cuenta (<= 60 s) o limite por IP (espera larga); `retryAfterSeconds` viene de `Retry-After`. */
  | { readonly kind: 'COOLDOWN'; readonly retryAfterSeconds: number }
  | { readonly kind: 'FAILED' };

/** `POST /account/email/verification` por el cliente tipado (sesion y CSRF; sin cuerpo). Nunca lanza: red caida o rechazo = `FAILED`. */
export async function requestOwnEmailVerification(api: AccountApi): Promise<VerificationRequestOutcome> {
  try {
    const result = await api.POST('/account/email/verification', { params: { header: { 'X-Argos-Request': '1' } } });
    if (result.response.status === 202) return { kind: 'REQUESTED' };
    if (result.response.status === 429) {
      const seconds = Number(result.response.headers.get('retry-after'));
      return { kind: 'COOLDOWN', retryAfterSeconds: Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 60 };
    }
    return { kind: 'FAILED' };
  } catch {
    return { kind: 'FAILED' };
  }
}
