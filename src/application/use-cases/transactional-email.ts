/**
 * Entrega de los correos transaccionales de cuenta (feature 023, Bloque F, R1 y R2; contrato `email-transactional` 0.1.0): catalogo cerrado de `domain/email/transactional-templates.ts`, destinatario = correo
 * PRINCIPAL de la cuenta (D23-20), envio DESPUES de la respuesta y modo de envio reevaluado al enviar (como H-07 de las invitaciones).
 * - Modo efectivo: `PAUSED` si `email.sending_paused = true` (clave de 1.15.4); si no, `email.sending_mode` (1.16.0, aun sin clave en el catalogo de `/admin`: fila ausente o ilegible = `ALL`). Una plantilla `CRITICAL`
 *   sale en `ALL` y `CRITICAL_ONLY`; una `ALL`, solo en `ALL`; en `PAUSED` ninguna.
 * - Un fallo del proveedor o de la plantilla no altera la respuesta: se registra solo el tipo y el motivo, sin correo ni token (INV-023-013).
 *
 * @implements REQ-INV23-012, REQ-INV23-013, REQ-INV23-015, REQ-INV23-017, INV-023-011, INV-023-013
 */
import { buildTransactionalEmail, templateAllowedInMode, type TransactionalFields, type TransactionalTemplateType } from '../../domain/email/transactional-templates.ts';
import type { components } from '../../generated/v46/index.ts';
import { EmailSendError } from '../ports/email-sender.port.ts';
import type { AuthIdentityRecord } from '../ports/auth-identity.port.ts';
import type { RepositorySet, UserAccount } from '../ports/repositories.port.ts';
import type { ApplicationDeps } from './use-case-support.ts';

export type EmailSendingMode = components['schemas']['EmailSendingMode'];

/** Un correo por enviar: destinatario ya resuelto (en memoria hasta el envio; nunca se guarda ni se registra). */
export interface PendingTransactional {
  readonly to: string;
  readonly type: TransactionalTemplateType;
  readonly fields: TransactionalFields;
}

/** Modo de envio vigente de las filas EN CADA envio; fila ausente o ilegible = `ALL`. */
export async function readEmailSendingMode(r: RepositorySet): Promise<EmailSendingMode> {
  if ((await r.adminParameters.find('email.sending_paused'))?.value === 'true') return 'PAUSED';
  const raw = (await r.adminParameters.find('email.sending_mode'))?.value;
  return raw === 'CRITICAL_ONLY' || raw === 'PAUSED' ? raw : 'ALL';
}

/**
 * Correo PRINCIPAL de la cuenta (D23-20): el de la fuente elegida (`primary_email_source`); si esa fuente ya no existe, el otro. `null` si la cuenta no tiene ninguno. Normalizado (recorte y minusculas).
 */
export function primaryEmailOf(account: UserAccount, identities: readonly AuthIdentityRecord[]): string | null {
  const local = account.email === null || account.email === undefined || account.email.trim() === '' ? null : account.email.trim().toLowerCase();
  const google = identities.find((identity) => identity.provider === 'GOOGLE' && identity.email !== undefined && identity.email.trim() !== '')?.email?.trim().toLowerCase() ?? null;
  const preferred = (account.primaryEmailSource ?? 'LOCAL') === 'GOOGLE' ? google ?? local : local ?? google;
  return preferred;
}

/** Resuelve (dentro de la transaccion del llamador) el aviso para el correo principal de la cuenta; `null` si el correo no esta conectado o la cuenta no tiene correo. */
export async function pendingForPrimaryEmail(deps: ApplicationDeps, r: RepositorySet, account: UserAccount, type: TransactionalTemplateType, fields: TransactionalFields = {}): Promise<PendingTransactional | null> {
  if (deps.email === undefined) return null;
  const to = primaryEmailOf(account, await r.authIdentities.listByUser(account.id));
  return to === null ? null : { to, type, fields };
}

/**
 * 024 (T3973/T3974, mitigacion residual de T24-04): aviso `PASSWORD_CREATED` de la primera contrasena local al correo PRINCIPAL y, si existe y es distinto, tambien al correo local (sin token ni contrasena).
 * Se resuelve dentro de la transaccion del llamador; `[]` si el correo no esta conectado.
 */
export async function pendingForFirstPassword(deps: ApplicationDeps, r: RepositorySet, account: UserAccount, via: 'RESET_LINK' | 'ACCOUNT_PAGE', createdAt: string): Promise<PendingTransactional[]> {
  if (deps.email === undefined) return [];
  const fields = { username: account.username, createdAt, via } as const;
  const primary = await pendingForPrimaryEmail(deps, r, account, 'PASSWORD_CREATED', fields);
  const local = account.email === null || account.email === undefined || account.email.trim() === '' ? null : account.email.trim().toLowerCase();
  return [...(primary === null ? [] : [primary]), ...(local === null || local === primary?.to ? [] : [{ to: local, type: 'PASSWORD_CREATED' as const, fields }])];
}

/** Entrega posterior a la respuesta; acepta uno o varios (cada uno por separado: el fallo de uno no frena a los demas). */
export function deliverTransactional(deps: ApplicationDeps, pending: PendingTransactional | readonly (PendingTransactional | null)[] | null): void {
  const email = deps.email;
  const list = (pending === null ? [] : Array.isArray(pending) ? pending : [pending]).filter((p): p is PendingTransactional => p !== null);
  if (email === undefined || list.length === 0) return;
  const task = async (): Promise<void> => {
    let mode: EmailSendingMode = 'ALL';
    try {
      mode = await deps.uow.runInTransaction((r) => readEmailSendingMode(r));
    } catch {
      mode = 'PAUSED'; // sin poder leer el modo no se envia (falla cerrado)
    }
    for (const item of list) {
      try {
        if (!templateAllowedInMode(item.type, mode)) continue;
        if (email.suppression !== undefined && (await email.suppression.isSuppressed(item.to, 'ALL'))) continue; // rebote duro: ningun correo; una queja no bloquea (H-R4-02)
        await email.sender.send({ to: item.to, ...buildTransactionalEmail(item.type, email.publicBaseUrl, item.fields) });
      } catch (error) {
        deps.structuredLog?.warn('transactional_email_send_failed', { type: item.type, reason: error instanceof EmailSendError ? error.reason : 'UNKNOWN', providerStatus: error instanceof EmailSendError ? error.providerStatus : null });
      }
    }
  };
  if (deps.emitAfterResponse !== undefined) deps.emitAfterResponse(task);
  else void Promise.resolve().then(task);
}
