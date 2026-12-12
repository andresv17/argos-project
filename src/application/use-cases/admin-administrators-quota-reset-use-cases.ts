/**
 * Reinicio de cuota de ADMINISTRADORES desde `/admin → Parámetros` (023, Bloque D, T3617; admin-parameters 1.15.0 APPROVED por Neo, T3829; D23-25 c, REQ-ADM23-010, REQ-ADM23-001, REQ-ADM23-002):
 * `POST /api/admin/ai/quota/reset` (Asistente IA del usuario) y `POST /api/admin/suggestions/quota/reset` (envíos de Sugerencias). SOLO `SUPER_ADMIN`; reinicia a TODOS los `SUPER_ADMIN` a la vez
 * (la raíz de `ARGOS_ADMIN_EMAILS` y los delegados `ACTIVE` con rol `SUPER_ADMIN`) y nunca a usuarios (esos viven en Gestión de usuarios, `resetUserQuota`). El reinicio de Escena es el existente
 * (`POST /api/admin/parameters/scene-quota/reset`). Cuerpo cerrado `{ confirm: true }` (sin confirmación = 400 `ERR-ADM23-CONFIRM-REQUIRED`); una sola transacción; una entrada de auditoría sin datos
 * personales (sin ids de cuentas ni contadores). NO borra sugerencias ni toca la bandeja (D23-18 B).
 *
 * Cuentas alcanzadas: las cuentas de USUARIO vinculadas a esos administradores por el `sub` de Google (`auth_identities`) o por un correo verificado igual; una cuenta de administración con contraseña
 * (021, Bloque O) no tiene cuenta de usuario y no consume cuota.
 *
 * @implements REQ-ADM23-010, REQ-ADM23-001, REQ-ADM23-002, INV-023-007, ERR-ADM23-CONFIRM-REQUIRED
 */
import { DomainError as DomainErrorV46 } from '../../generated/v46/index.ts';
import { DomainError } from '../../generated/index.ts';
import { SUPER_ADMIN } from '../../domain/admin/platform-role.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { assertSuperAdmin, resetAssistantCounters, resetSuggestionCounters, type AdminActor } from './admin-users-use-cases.ts';
import type { ApplicationDeps } from './use-case-support.ts';

export const ADMIN_QUOTA_RESET_AUDIT_ACTIONS = {
  assistant: 'ADMIN_AI_QUOTA_RESET',
  suggestions: 'ADMIN_SUGGESTIONS_QUOTA_RESET',
} as const;

export type AdminQuotaResetFeature = 'ASSISTANT' | 'SUGGESTIONS';
export interface AdminQuotaResetResult {
  readonly affected: number;
  readonly scope: 'SUPER_ADMIN_ACCOUNTS';
}

const DELEGATE_ROW_LIMIT = 1000;

/** `sub` y correos de TODOS los `SUPER_ADMIN` vigentes: la raiz de configuracion y los delegados `ACTIVE` con ese rol (sin duplicados, correos en minusculas). */
async function superAdminIdentities(deps: ApplicationDeps, r: RepositorySet): Promise<{ readonly subjects: readonly string[]; readonly emails: readonly string[] }> {
  if (deps.admin === undefined) throw new DomainError('ERR-INTERNAL-UNEXPECTED');
  const emails = new Set(deps.admin.allowedEmails.map((e) => e.trim().toLowerCase()));
  const subjects = new Set<string>();
  for (const row of await r.adminDelegates.list(DELEGATE_ROW_LIMIT)) {
    if (row.role === SUPER_ADMIN && row.status === 'ACTIVE') {
      emails.add(row.email.trim().toLowerCase());
      if (row.providerSubject !== null) subjects.add(row.providerSubject);
    }
  }
  for (const email of emails) {
    const identity = await r.adminIdentities.findByEmail(email);
    if (identity !== null) subjects.add(identity.providerSubject);
  }
  return { subjects: [...subjects], emails: [...emails] };
}

function parseConfirm(body: unknown): void {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'El cuerpo debe ser un objeto.', 'body');
  if (Object.keys(body).some((key) => key !== 'confirm')) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'El cuerpo contiene una propiedad no permitida.', 'body');
  if ((body as { confirm?: unknown }).confirm !== true) throw new DomainErrorV46('ERR-ADM23-CONFIRM-REQUIRED');
}

export class ResetAdministratorsQuotaUseCase {
  constructor(
    private readonly deps: ApplicationDeps,
    private readonly feature: AdminQuotaResetFeature,
  ) {}

  async execute(actor: AdminActor, body: unknown): Promise<AdminQuotaResetResult> {
    assertSuperAdmin(actor);
    parseConfirm(body);
    const { deps } = this;
    const now = deps.clock.nowIsoTimestamp();
    const today = deps.clock.todayIsoDate();
    return deps.uow.runInTransaction(async (r) => {
      const { subjects, emails } = await superAdminIdentities(deps, r);
      const userIds = await r.adminParameters.listAdminAccountUserIds(subjects, emails);
      let affected = 0;
      for (const userId of userIds) affected += this.feature === 'ASSISTANT' ? await resetAssistantCounters(r, userId, today) : await resetSuggestionCounters(r, userId, today);
      await r.adminAudit.insert({
        id: deps.auditIds.nextId(),
        adminId: actor.adminId,
        action: this.feature === 'ASSISTANT' ? ADMIN_QUOTA_RESET_AUDIT_ACTIONS.assistant : ADMIN_QUOTA_RESET_AUDIT_ACTIONS.suggestions,
        objectRef: null,
        occurredAt: now,
      });
      return { affected, scope: 'SUPER_ADMIN_ACCOUNTS' } as const;
    });
  }
}
