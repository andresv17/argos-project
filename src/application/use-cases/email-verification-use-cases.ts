/**
 * Verificación de correo por enlace de los registros nuevos (feature 023, Bloque F, T3810/T3812; D23-19, REQ-AUT23-010; contrato `auth-registration` 0.4.0: `verifyEmail`, `resendEmailVerification`).
 * - Con `email.verification_required` activo (nace apagado) todo registro nuevo con contraseña, y todo cambio del correo local, emite un token de un solo uso (solo hash SHA-256; vigencia `email.verification.ttl_hours`, 24 h)
 *   que se envía por `EmailSenderPort` DESPUÉS de la respuesta. Apagado, el registro funciona como antes y no se escribe nada.
 * - `verify`: 404 uniforme para token inválido, vencido, usado o de un correo que la cuenta ya cambió; marca `users.email_verified_at`.
 * - `resend`: credenciales como el login; 202 con cuerpo idéntico exista o no la cuenta, esté o no verificada o sean válidas o no las credenciales (sin enumeración).
 * - Un token por cuenta: emitir uno nuevo deja consumidos los anteriores. Ni el correo ni el token aparecen en logs, auditoría ni respuestas.
 *
 * @implements REQ-AUT23-010, EDGE-023-021, INV-023-003, INV-023-004, SC-023-012
 */
import { DomainError } from '../../generated/index.ts';
import { buildVerificationEmail } from '../../domain/invitations/email-invitation-template.ts';
import { addDaysIso, hashInviteToken, isInviteTokenShape } from '../../domain/invitations/email-invitation.ts';
import { addMillis } from '../../domain/auth/utc-timestamp.ts';
import { normalizeLoginIdentifier } from '../../domain/auth/auth-policies.ts';
import { hasPassword } from '../../domain/auth/password-sentinel.ts';
import { EmailSendError } from '../ports/email-sender.port.ts';
import type { RepositorySet, UserAccount } from '../ports/repositories.port.ts';
import { emailHashOf, inviteKeyOf, matchesEmailHash } from './invite-key.ts';
import { resolveLoginAccount } from './auth-use-cases.ts';
import { ResendCooldownError, RESEND_COOLDOWN_SECONDS, readEmailInvitationParameters, type InvitationIpLimiter } from './email-invitation-use-cases.ts';
import type { ApplicationDeps } from './use-case-support.ts';

export const EMAIL_VERIFICATION_TTL_HOURS_DEFAULT = 24;

export interface EmailVerificationParameters {
  readonly required: boolean;
  readonly ttlHours: number;
}

/** Parámetros vigentes de las filas EN CADA petición; fila ausente o ilegible = defecto del código (INV-CFG9-003). */
export async function readEmailVerificationParameters(r: RepositorySet): Promise<EmailVerificationParameters> {
  const raw = async (key: string): Promise<string | undefined> => (await r.adminParameters.find(key))?.value;
  const ttl = await raw('email.verification.ttl_hours');
  return {
    required: (await raw('email.verification_required')) === 'true',
    ttlHours: ttl !== undefined && /^[1-9][0-9]{0,2}$/.test(ttl) && Number(ttl) >= 1 && Number(ttl) <= 168 ? Number(ttl) : EMAIL_VERIFICATION_TTL_HOURS_DEFAULT,
  };
}

export interface PendingVerification {
  readonly to: string;
  readonly token: string;
  readonly ttlHours: number;
}

/**
 * Emite (dentro de la transacción del llamador) un token nuevo para el correo LOCAL de la cuenta y deja consumidos los anteriores. `null` si la verificación está apagada, el correo no está conectado, la
 * cuenta no tiene correo local o ya está verificado.
 */
export async function issueEmailVerification(deps: ApplicationDeps, r: RepositorySet, account: UserAccount, now: string): Promise<PendingVerification | null> {
  const params = await readEmailVerificationParameters(r);
  // H-02 (/lock): con la verificacion exigida y SIN envio disponible no se emite token (no hay forma de entregarlo); la aprobacion queda bloqueada por `requiresVerifiedEmail`.
  if (!params.required) return null;
  return emitEmailVerification(deps, r, account, now, params);
}

/**
 * Emision comun (token de un solo uso, solo hash; los anteriores quedan consumidos). Sin condicion sobre `email.verification_required`: quien llama decide si aplica (registro/cambio de correo) o si es la accion explicita del titular
 * (`requestOwnEmailVerification`, 0.1.0). `null` si no hay envio conectado, la cuenta no tiene correo local o ya esta verificado.
 */
async function emitEmailVerification(deps: ApplicationDeps, r: RepositorySet, account: UserAccount, now: string, params: EmailVerificationParameters): Promise<PendingVerification | null> {
  if (deps.email === undefined || account.email === null || account.email === undefined || account.emailVerifiedAt !== undefined) return null;
  const email = account.email.trim().toLowerCase();
  const token = deps.tokens.nextConfirmationToken();
  await r.emailVerifications.invalidateForUser(account.id, now);
  await r.emailVerifications.insert({
    id: deps.ids.nextId(),
    userId: account.id,
    emailHash: emailHashOf(deps, email),
    emailHashVersion: inviteKeyOf(deps).version,
    tokenHash: hashInviteToken(token),
    createdAt: now,
    expiresAt: addMillis(now, params.ttlHours * 3_600_000),
    consumedAt: null,
  });
  return { to: email, token, ttlHours: params.ttlHours };
}

/** Entrega posterior a la respuesta; un fallo no altera la respuesta y se registra sin correo ni token. */
export function deliverEmailVerification(deps: ApplicationDeps, pending: PendingVerification | null): void {
  const email = deps.email;
  if (pending === null || email === undefined) return;
  const task = async (): Promise<void> => {
    try {
      // H-04: `email.sending_paused` cubre tambien los correos de verificacion; se reevalua al enviar (envio diferido).
      if ((await deps.uow.runInTransaction((r) => readEmailInvitationParameters(r))).sendingPaused) return;
      if (email.suppression !== undefined && (await email.suppression.isSuppressed(pending.to, 'ALL'))) return; // rebote duro bloquea; una queja no (H-R4-02)
      await email.sender.send({ to: pending.to, ...buildVerificationEmail({ publicBaseUrl: email.publicBaseUrl, token: pending.token, ttlHours: pending.ttlHours }) });
    } catch (error) {
      deps.structuredLog?.warn('email_verification_send_failed', { reason: error instanceof EmailSendError ? error.reason : 'UNKNOWN', providerStatus: error instanceof EmailSendError ? error.providerStatus : null });
    }
  };
  if (deps.emitAfterResponse !== undefined) deps.emitAfterResponse(task);
  else void Promise.resolve().then(task);
}

/** @implements REQ-AUT23-010, EDGE-023-021 */
export class VerifyEmailUseCase {
  constructor(private readonly deps: ApplicationDeps, private readonly ipLimiter: InvitationIpLimiter) {}

  /** `true` = correo verificado; `false` = 404 uniforme (el llamador responde el 404 genérico de la API, sin código ERR-*). */
  async execute(input: unknown, clientIp: string): Promise<boolean> {
    this.ipLimiter.consume(clientIp, 60);
    const token = typeof input === 'object' && input !== null && !Array.isArray(input) && Object.keys(input).every((k) => k === 'token') ? (input as Record<string, unknown>)['token'] : undefined;
    if (typeof token !== 'string' || token.length < 1 || token.length > 256) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'Falta el token.', 'token');
    const now = this.deps.clock.nowIsoTimestamp();
    return this.deps.uow.runInTransaction(async (r) => {
      if (!isInviteTokenShape(token)) return false;
      const row = await r.emailVerifications.findByTokenHash(hashInviteToken(token));
      if (row === null || row.consumedAt !== null || row.expiresAt <= now) return false;
      const account = await r.users.findById(row.userId);
      // Un correo que la cuenta ya cambió: el token ya no sirve (mismo 404).
      if (account === null || account.email === null || account.email === undefined || !matchesEmailHash(this.deps, row, account.email.trim().toLowerCase())) return false;
      if (!(await r.emailVerifications.consume(row.id, now))) return false;
      await r.users.markEmailVerified(account.id, now);
      return true;
    });
  }
}

/** Enfriamiento por cuenta entre emisiones bajo demanda (contrato account-email-verification 0.1.0, derivado c): 60 s, medido con el `createdAt` del ultimo token. */
export const OWN_VERIFICATION_COOLDOWN_SECONDS = RESEND_COOLDOWN_SECONDS;

/**
 * `POST /account/email/verification` (T3835; contrato `account-email-verification` 0.1.0 APPROVED por Neo, T3834; REQ-AUT23-015, EDGE-023-031, INV-023-004). El titular con sesion pide el enlace de verificacion de SU correo local
 * aunque `email.verification_required` este apagado (la bandera solo gobierna registro nuevo, cambio de correo y aprobacion). Actua SOLO sobre `userId` de la sesion: ni cuerpo ni parametros nombran cuenta o correo.
 * Respuesta siempre igual (el llamador envia 202 vacio): sin correo local, ya verificado, envio no conectado o pausado no se escribe ni se envia nada. Limites: por IP 10/hora (`InvitationIpLimiter`) y 60 s por cuenta (429 con `Retry-After`).
 *
 * @implements REQ-AUT23-010, REQ-AUT23-015, EDGE-023-031, INV-023-004
 */
export class RequestOwnEmailVerificationUseCase {
  constructor(private readonly deps: ApplicationDeps, private readonly ipLimiter: InvitationIpLimiter) {}

  async execute(userId: string, input: unknown, clientIp: string): Promise<void> {
    this.ipLimiter.consume(clientIp, 10);
    // El cuerpo debe estar vacio o ser un objeto SIN propiedades (cualquier correo o id de cuenta se rechaza, INV-023-004).
    const empty = input === undefined || (typeof input === 'object' && input !== null && !Array.isArray(input) && Object.keys(input).length === 0);
    if (!empty) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'La peticion no admite cuerpo.');
    const now = this.deps.clock.nowIsoTimestamp();
    const pending = await this.deps.uow.runInTransaction(async (r) => {
      const account = await r.users.findById(userId);
      if (account === null) return null;
      // Enfriamiento por cuenta: solo cuenta lo que el propio titular ya pidio (o el registro emitio) en los ultimos 60 s.
      const last = await r.emailVerifications.latestCreatedAt(userId);
      if (last !== null) {
        const waitMs = Date.parse(last) + OWN_VERIFICATION_COOLDOWN_SECONDS * 1000 - Date.parse(now);
        if (waitMs > 0) throw new ResendCooldownError(Math.ceil(waitMs / 1000));
      }
      // Envio pausado (`email.sending_paused`): no se emite ni se escribe; la respuesta no cambia.
      if ((await readEmailInvitationParameters(r)).sendingPaused) return null;
      return emitEmailVerification(this.deps, r, account, now, await readEmailVerificationParameters(r));
    });
    deliverEmailVerification(this.deps, pending);
  }
}

/** @implements REQ-AUT23-010, INV-023-004 */
export class ResendEmailVerificationUseCase {
  constructor(private readonly deps: ApplicationDeps, private readonly ipLimiter: InvitationIpLimiter) {}

  async execute(input: unknown, clientIp: string): Promise<void> {
    this.ipLimiter.consume(clientIp, 10);
    const body = typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : null;
    if (body === null || Object.keys(body).some((k) => k !== 'identifier' && k !== 'password') || typeof body['identifier'] !== 'string' || typeof body['password'] !== 'string' || body['identifier'].length > 254) {
      throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'Cuerpo no válido.', 'identifier');
    }
    const password = body['password'];
    const identifier = normalizeLoginIdentifier(body['identifier']);
    const now = this.deps.clock.nowIsoTimestamp();
    const pending = await this.deps.uow.runInTransaction(async (r) => {
      const account = await resolveLoginAccount(r, identifier);
      // Misma carga de scrypt exista o no la cuenta (sin enumeración por tiempo).
      const matches = await this.deps.hasher.verify(password, account?.passwordHash ?? this.deps.dummyPasswordHash);
      if (account === null || !matches || !hasPassword(account.passwordHash)) return null;
      return issueEmailVerification(this.deps, r, account, now);
    });
    deliverEmailVerification(this.deps, pending);
  }
}

export { addDaysIso };

/**
 * Regla de aprobacion (T3812, H-02 /lock): con `email.verification_required` activo se bloquea la aprobacion de una cuenta con correo SIN verificar si la cuenta se registro con verificacion pendiente (tiene token) o si NO hay envio
 * disponible (falla cerrado: no se emitio token porque no habia como entregarlo). Las cuentas previas con envio disponible y sin token no se obligan.
 */
export async function approvalBlockedByVerification(deps: ApplicationDeps, r: RepositorySet, account: UserAccount): Promise<boolean> {
  // B-1 (/oracle): una cuenta SIN correo local no tiene nada que verificar; el fallo cerrado aplica solo a cuentas con correo.
  if (account.email === null || account.email === undefined || account.email === '') return false;
  if (!(await readEmailVerificationParameters(r)).required || account.emailVerifiedAt !== undefined) return false;
  return deps.email === undefined || (await r.emailVerifications.hasAny(account.id));
}
