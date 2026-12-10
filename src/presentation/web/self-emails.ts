/**
 * Correos propios de la cuenta en la SPA (Feature 023, Bloque A, E1, T3803; contrato `auth-registration` 0.2.0, `SelfEmailsDelta`; REQ-AUT23-009, REQ-AUT23-011, REQ-AUT23-012).
 * - `readSelfEmails` lee `emails` de la sesión del titular (solo existe si la cuenta tiene un correo de Google); sin él la cuenta muestra solo su correo local.
 * - `resolvePrimaryEmail` replica la función pura del servidor: el elegido si existe y, si falta, el otro.
 * - `setPrimaryEmail` llama `PUT /account/primary-email` por el cliente tipado de la SPA (la ruta aún no está en los tipos generados: la 023 no se compila todavía).
 * Sin `localStorage`: el estado vive en la sesión.
 *
 * @implements REQ-AUT23-009, REQ-AUT23-011, REQ-AUT23-012, INV-023-009
 */
import { CSRF_PARAMS, unwrap, type ApiClient } from './api.ts';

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
export async function setPrimaryEmail(api: ApiClient, source: PrimaryEmailSource): Promise<SelfEmailsView> {
  const put = (api as unknown as { PUT(path: string, options: object): Promise<{ data?: unknown; error?: unknown; response: Response }> }).PUT;
  const data = await unwrap(put.call(api, '/account/primary-email', { params: CSRF_PARAMS, body: { source } }));
  const emails = readSelfEmails({ emails: data });
  if (emails === null) throw new Error('respuesta de correo principal inválida');
  return emails;
}
