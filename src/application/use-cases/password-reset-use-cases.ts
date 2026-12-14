/**
 * Restablecimiento de contrasena por correo (feature 023, Bloque F, R1, T3738/T3739; contrato `auth-password-reset` 0.1.0, APPROVED T3737; REQ-INV23-012, REQ-INV23-013, INV-023-012, INV-023-013, EDGE-023-023..025).
 * - `request`: SIEMPRE el mismo 202 y el mismo cuerpo vacio (cuenta local, solo-Google o inexistente); solo cambia lo interno. Cuenta con contrasena local = token de un solo uso (solo su hash SHA-256; vigencia
 *   `auth.password_reset.ttl_minutes`, 30 por defecto; solo vale el ultimo) y correo con enlace `/restablecer-clave#token=`; cuenta solo-Google = correo «ingresa con Google» SIN enlace; sin cuenta (o no `ACTIVE`) = nada.
 *   El envio sale DESPUES de la respuesta. Limitado por IP y por correo (el contador por correo sube igual exista o no la cuenta). El unico 422 posible es la forma del correo.
 *   MEDIA-2 (/trinity): si el correo local NO esta verificado (`emailVerifiedAt`) y no es el de una identidad de Google, no se envia nada (mismo 202).
 *   024 (T3972): una cuenta solo-Google con correo verificado recibe el mismo enlace (sigue el 202 neutro); `PASSWORD_RESET_GOOGLE_ONLY` ya no se emite desde aqui.
 * - `confirm`: valida primero la politica de contrasenas (si falla, el token NO se consume), luego consume el token en la misma transaccion (404 uniforme `ERR-AUTH23-RESET-TOKEN-INVALID` para inexistente, vencido,
 *   usado, reemplazado o de cuenta eliminada), reemplaza el hash, limpia `must_change_password` (EDGE-023-025), REVOCA TODAS las sesiones (no abre una nueva) y encola el aviso `PASSWORD_CHANGED` al correo principal.
 * - S-R1-02: borra los intentos fallidos de login de la cuenta (usuario y correo) en la misma transaccion, para que la clave nueva no quede bloqueada.
 * - Ni el correo ni el token ni la contrasena aparecen en logs, auditoria ni respuestas. Los parametros `auth.password_reset.*` de `admin-parameters` 1.16.0 (DRAFT hasta T3771) se leen de sus filas en cada
 *   peticion; mientras la clave no exista en el catalogo de `/admin` rigen los defectos del contrato (30 min, 10 por IP y hora, 3 por correo y hora).
 *
 * @implements REQ-INV23-012, REQ-INV23-013, INV-023-012, INV-023-013, EDGE-023-023, EDGE-023-024, EDGE-023-025, SC-023-013, SC-023-015, REQ-CRD24-001, REQ-CRD24-004, EDGE-024-007, INV-024-004
 */
import { DomainError, validateChangePasswordInput, type ChangePasswordInput } from '../../generated/index.ts';
import { DomainError as DomainErrorV46 } from '../../generated/v46/index.ts';
import { normalizeInviteEmail, hashInviteToken, isInviteTokenShape } from '../../domain/invitations/email-invitation.ts';
import { addMillis } from '../../domain/auth/utc-timestamp.ts';
import { normalizeLoginIdentifier } from '../../domain/auth/auth-policies.ts';
import { isAccountActive } from '../../domain/account/account-status.ts';
import { hasPassword } from '../../domain/auth/password-sentinel.ts';
import type { RepositorySet, UserAccount } from '../ports/repositories.port.ts';
import { recordAudit } from './audit-support.ts';
import { resolveLoginAccount } from './auth-use-cases.ts';
import { emailHashOf } from './invite-key.ts';
import { deliverTransactional, pendingForPrimaryEmail, type PendingTransactional } from './transactional-email.ts';
import { assertMatchesAnnotatedSchema, type ApplicationDeps } from './use-case-support.ts';

export const PASSWORD_RESET_TTL_MINUTES_DEFAULT = 30;
export const PASSWORD_RESET_IP_PER_HOUR_DEFAULT = 10;
export const PASSWORD_RESET_EMAIL_PER_HOUR_DEFAULT = 3;
/** Tope por IP y hora de la confirmacion (contrato: 429 por IP): holgado para que equivocarse con la politica no bloquee a una persona legitima. */
export const PASSWORD_RESET_CONFIRM_IP_PER_HOUR = 30;

/** Limitador por clave con ventana de 1 hora (puerto de la capa de aplicacion; lo implementa `KeyedHourLimiter`). */
export interface PasswordResetLimiter {
  consume(key: string, maxPerHour: number): void;
}

export interface PasswordResetParameters {
  readonly ttlMinutes: number;
  readonly ipPerHour: number;
  readonly emailPerHour: number;
}

const canonicalInt = (raw: string | undefined, fallback: number, min: number, max: number): number => (raw !== undefined && /^[1-9][0-9]{0,6}$/.test(raw) && Number(raw) >= min && Number(raw) <= max ? Number(raw) : fallback);

/** Parametros vigentes de las filas EN CADA peticion; fila ausente o ilegible = defecto del contrato (INV-CFG9-003). */
export async function readPasswordResetParameters(r: RepositorySet): Promise<PasswordResetParameters> {
  const raw = async (key: string): Promise<string | undefined> => (await r.adminParameters.find(key))?.value;
  return {
    ttlMinutes: canonicalInt(await raw('auth.password_reset.ttl_minutes'), PASSWORD_RESET_TTL_MINUTES_DEFAULT, 10, 60),
    ipPerHour: canonicalInt(await raw('auth.password_reset.ip_limit_per_hour'), PASSWORD_RESET_IP_PER_HOUR_DEFAULT, 1, 1000),
    emailPerHour: canonicalInt(await raw('auth.password_reset.email_limit_per_hour'), PASSWORD_RESET_EMAIL_PER_HOUR_DEFAULT, 1, 100),
  };
}

const schemaError = (detail: string, field: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', detail, field);
const tokenInvalid = (): DomainErrorV46 => new DomainErrorV46('ERR-AUTH23-RESET-TOKEN-INVALID');

function parseBody(input: unknown, keys: readonly string[]): Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw schemaError('El cuerpo debe ser un objeto.', keys[0] ?? 'body');
  const body = input as Record<string, unknown>;
  for (const key of Object.keys(body)) if (!keys.includes(key)) throw schemaError(`Campo no permitido: ${key}.`, key);
  return body;
}

/** @implements REQ-INV23-012, INV-023-012, INV-023-013, EDGE-023-023 */
export class RequestPasswordResetUseCase {
  constructor(private readonly deps: ApplicationDeps, private readonly ipLimiter: PasswordResetLimiter, private readonly emailLimiter: PasswordResetLimiter) {}

  async execute(input: unknown, clientIp: string): Promise<void> {
    const params = await this.deps.uow.runInTransaction((r) => readPasswordResetParameters(r));
    // Limite por IP ANTES de leer el cuerpo ni consultar nada (cada peticion cuenta, exista o no la cuenta).
    this.ipLimiter.consume(clientIp, params.ipPerHour);
    const body = parseBody(input, ['email']);
    const email = normalizeInviteEmail(body['email']);
    if (email === null) throw schemaError('El correo no es válido.', 'email');
    // Contador por correo normalizado (HMAC, nunca en claro): sube igual para cuentas existentes e inexistentes.
    this.emailLimiter.consume(emailHashOf(this.deps, email), params.emailPerHour);
    const now = this.deps.clock.nowIsoTimestamp();
    const pending = await this.deps.uow.runInTransaction(async (r): Promise<PendingTransactional | null> => {
      const account = await resolveLoginAccount(r, normalizeLoginIdentifier(email));
      // El token se genera y se resume SIEMPRE (mismo trabajo exista o no la cuenta); solo se guarda si hay una cuenta con contrasena local.
      const token = this.deps.tokens.nextConfirmationToken();
      const tokenHash = hashInviteToken(token);
      if (account === null || !isAccountActive(account.accountStatus) || this.deps.email === undefined) return null;
      // MEDIA-2 /trinity: el enlace solo sale a un correo verificado (local con `emailVerifiedAt` o el de una identidad de Google). Un correo local sin verificar se trata como cuenta sin correo: mismo 202 y nada se envia ni se guarda.
      const viaGoogle = (await r.authIdentities.listByUser(account.id)).some((identity) => identity.email?.toLowerCase() === email);
      if (!viaGoogle && account.emailVerifiedAt === undefined) return null;
      // 024 (T3972, REQ-CRD24-001, EDGE-024-007; decision de Neo sobre T24-04): una cuenta SOLO-Google (sin contrasena local) con correo VERIFICADO (el de Google nace verificado; el local, con `emailVerifiedAt`; arriba ya se descarto
      // lo no verificado) recibe el MISMO enlace de un solo uso que una cuenta local, no el correo «ingresa con Google». El trabajo interno es identico (token, invalidar, insertar): el tiempo de respuesta no distingue el metodo de acceso.
      await r.passwordResets.invalidateForUser(account.id, now);
      await r.passwordResets.insert({ id: this.deps.ids.nextId(), userId: account.id, tokenHash, createdAt: now, expiresAt: addMillis(now, params.ttlMinutes * 60_000), consumedAt: null });
      return { to: email, type: 'PASSWORD_RESET_LINK', fields: { token, expiresInMinutes: params.ttlMinutes } };
    });
    deliverTransactional(this.deps, pending);
  }
}

/** @implements REQ-INV23-013, INV-023-013, EDGE-023-024, EDGE-023-025 */
export class ConfirmPasswordResetUseCase {
  constructor(private readonly deps: ApplicationDeps, private readonly ipLimiter: PasswordResetLimiter) {}

  async execute(input: unknown, clientIp: string): Promise<void> {
    this.ipLimiter.consume(clientIp, PASSWORD_RESET_CONFIRM_IP_PER_HOUR);
    const body = parseBody(input, ['token', 'newPassword']);
    const token = body['token'];
    if (typeof token !== 'string' || token.length < 1 || token.length > 512) throw schemaError('Falta el token.', 'token');
    // Politica de contrasenas vigente (la de registro y changePassword de 002) ANTES de tocar el token: una clave debil no lo consume. `currentPassword` de relleno nunca se lee.
    const valid = assertMatchesAnnotatedSchema<ChangePasswordInput>('ChangePasswordInput', validateChangePasswordInput, { currentPassword: 'x', newPassword: body['newPassword'] });
    const now = this.deps.clock.nowIsoTimestamp();
    const notice = await this.deps.uow.runInTransaction(async (r): Promise<readonly (PendingTransactional | null)[]> => {
      if (!isInviteTokenShape(token)) throw tokenInvalid();
      const row = await r.passwordResets.findByTokenHash(hashInviteToken(token));
      if (row === null || row.consumedAt !== null || row.expiresAt <= now) throw tokenInvalid();
      const account = await r.users.findById(row.userId);
      if (account === null || !isAccountActive(account.accountStatus)) throw tokenInvalid();
      const passwordHash = await this.deps.hasher.hash(valid.newPassword);
      // Un solo uso: el compare-and-set decide la carrera; el perdedor recibe el mismo 404.
      if (!(await r.passwordResets.consume(row.id, now))) throw tokenInvalid();
      // 024 (T3973, REQ-CRD24-001): quien no tenia contrasena local (cuenta solo-Google) fija su PRIMERA contrasena: el aviso es `PASSWORD_CREATED`, no `PASSWORD_CHANGED`.
      const firstPassword = !hasPassword(account.passwordHash);
      const changed: UserAccount = { ...account, passwordHash };
      await r.users.update(changed);
      // EDGE-023-025: el reset limpia la clave temporal administrativa pendiente (la temporal deja de servir porque el hash se reemplazo).
      await r.users.setTemporaryPasswordState(account.id, null);
      await r.passwordResets.invalidateForUser(account.id, now);
      // S-R1-02 /seraph (aprobado por Neo, directiva 258): el correo probo la titularidad, asi que los fallos de login previos de la cuenta (por usuario y por correo) se borran en esta transaccion; sin esto la clave nueva seguiria bloqueada (429) hasta vencer la ventana.
      await r.loginAttempts.deleteFailures(normalizeLoginIdentifier(account.username));
      if (account.email) await r.loginAttempts.deleteFailures(normalizeLoginIdentifier(account.email));
      await recordAudit(this.deps, r, { executorUserId: account.id, mutationType: 'UPDATE', entityType: 'USER', entityId: account.id, previous: account, next: changed });
      // TODAS las sesiones: la cadena vacia no coincide con ningun hash, asi que no se conserva ninguna (no se abre una sesion nueva).
      await r.sessions.revokeOthersByTokenHash(account.id, '', now);
      if (!firstPassword) return [await pendingForPrimaryEmail(this.deps, r, changed, 'PASSWORD_CHANGED', { changedAt: now, scope: 'ALL' })];
      // Mitigacion residual de T24-04: el aviso de la primera contrasena sale al correo principal Y al correo local si existe y es distinto (sin token ni contrasena).
      const fields = { username: account.username, createdAt: now, via: 'RESET_LINK' } as const;
      const primary = await pendingForPrimaryEmail(this.deps, r, changed, 'PASSWORD_CREATED', fields);
      const local = account.email === null || account.email === undefined || account.email.trim() === '' ? null : account.email.trim().toLowerCase();
      return [primary, this.deps.email === undefined || local === null || local === primary?.to ? null : { to: local, type: 'PASSWORD_CREATED' as const, fields }];
    });
    deliverTransactional(this.deps, notice);
  }
}
