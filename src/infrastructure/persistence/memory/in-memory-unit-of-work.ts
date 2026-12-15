/**
 * Repositorios en memoria detrás de UnitOfWorkPort.
 * - Cada transacción trabaja sobre una copia profunda del estado; si `work` termina y `beforeCommit` no lanza, la
 *   copia reemplaza al estado; si no, se descarta y la promesa se rechaza con el error original (INV-ARCH-005).
 * - Las transacciones se ejecutan en serie, en orden de llegada.
 * - Los objetos devueltos son copias: modificarlos no altera el estado guardado.
 * - Restricciones equivalentes a las de SQLite: id y username (sin distinguir mayúsculas) únicos en usuarios; id único por módulo de registros.
 *
 * @implements INV-ARCH-004, INV-ARCH-005
 */

import type { PetProfile } from '../../../domain/pet/pet-invariants.ts';
import { memoryEmailVerificationRepository, type EmailVerificationMemoryState } from './in-memory-email-verification-repository.ts';
import { memoryPasswordResetRepository, type PasswordResetMemoryState } from './in-memory-password-reset-repository.ts';
import { memoryNotificationEmailRepository, type NotificationEmailMemoryState } from './in-memory-notification-email-repository.ts';
import { memoryEmailSubscriptionRepository, memoryEmailSuppressionRepository, type EmailListsMemoryState } from './in-memory-email-lists-repository.ts';
import { memoryEmailInvitationRepository, type EmailInvitationMemoryState } from './in-memory-email-invitation-repository.ts';
import { memorySuggestionGroupRepository, memorySuggestionOperatorRepository, memorySuggestionRepository, type SuggestionMemoryState } from './in-memory-suggestion-repositories.ts';
import { memoryUserExistenceTraceRepository, type TraceMemoryState } from './in-memory-user-existence-trace.ts';
import { memoryRegistrationSummaryStateRepository } from './in-memory-registration-summary-024.ts';
import { memoryUsageCounterRepository } from './in-memory-usage-counter-024.ts';
import { memoryAdminQuotaResetLogRepository, memoryUserActivityRepository } from './in-memory-admin-users-024.ts';
import type { QuotaResetLogRow } from '../../../application/ports/admin-quota-reset-log.port.ts';
import { memoryAiAssistantTurnRepository, memoryAiConsentRepository, memoryAiUsageRepository, type AiMemoryState } from './in-memory-ai-repositories.ts';
import { memorySceneEmailQuotaRepository, type SceneEmailQuotaMemoryState } from './in-memory-scene-email-quota.ts';
import { memorySceneConsentRepository, memorySceneRepository, type SceneMemoryState } from './in-memory-scene-repositories.ts';
import type { DeterministicFaultInjector } from '../fault-injector.ts';
import { DomainError, type Household } from '../../../generated/index.ts';
import type { AuditEntry } from '../../../generated/v31/index.ts';
import type { LegacyHouseholdMember } from '../../../domain/households/household-policies.ts';
import type {
  AuditLogRepositoryPort,
  ConfirmationTokenRepositoryPort,
  HouseholdRepositoryPort,
  InvitationRecord,
  InvitationRepositoryPort,
  PetAssignmentRecord,
  PetAssignmentRepositoryPort,
  LoginAttemptRepositoryPort,
  MedicalRecordRepositoryPort,
  PetRepositoryPort,
  RateLimitEvent,
  RateLimitRepositoryPort,
  RepositorySet,
  SessionRepositoryPort,
  UserAccount,
  UserRepositoryPort,
  AvatarState,
  MediaDeletionEntry,
  MediaDeletionQueuePort,
  MediaDeletionReason,
  PetMediaRecord,
  PetMediaRepositoryPort,
} from '../../../application/ports/repositories.port.ts';
import { avatarObjectKey, mediaObjectKey } from '../../../domain/media/index.ts';
import { ShareLinkIdempotencyConflictError, type ShareAuditRecord, type ShareLinkAuditRepositoryPort, type ShareLinkPetRepositoryPort, type ShareLinkRepositoryPort } from '../../../application/ports/share-link.port.ts';
import { isOwnerOfPet } from '../../../domain/access/pet-ownership.ts';
import { EXPIRY_DAYS, type ShareLinkRecord, type ShareScope } from '../../../domain/sharing/share-link.ts';
import type { UnitOfWorkPort } from '../../../application/ports/unit-of-work.port.ts';
import type { AboutContentRecord, AboutContentRepositoryPort } from '../../../application/ports/about.port.ts';
import type { AdminCredentialRecord, AdminCredentialRepositoryPort } from '../../../application/ports/admin-credential.port.ts';
import type { AdminProfileRecord, AdminProfileRepositoryPort } from '../../../application/ports/admin-profile.port.ts';
import type { AdminNotificationReadRepositoryPort } from '../../../application/ports/admin-notification-read.port.ts';
import type {
  AdminAuditRecord,
  AdminAuditRepositoryPort,
  AdminDelegateRecord,
  AdminDelegateRepositoryPort,
  AdminParameterRepositoryPort,
  AdminFlowStateRepositoryPort,
  AdminIdentityRepositoryPort,
  AdminSessionRepositoryPort,
  AdminFlowStateRecord,
  AdminIdentityRecord,
  AdminSessionRecord,
  RegistrationDecisionRepositoryPort,
} from '../../../application/ports/admin.port.ts';
import type {
  AuthIdentityRecord,
  AuthIdentityRepositoryPort,
  OAuthFlowStateRecord,
  OAuthFlowStateRepositoryPort,
} from '../../../application/ports/auth-identity.port.ts';
import type { SessionRecord } from '../../../domain/auth/auth-policies.ts';
import { NO_PASSWORD_SENTINEL } from '../../../domain/auth/password-sentinel.ts';
import { hashSessionToken } from '../../../domain/auth/session-policy.ts';
import type { PetRecordCollections } from '../../../domain/pet/pet-invariants.ts';
import type { CoOwnerUnresolvedRecord, OwnerRequestRecord, OwnerRequestSoloRecord, PetCoOwnerRecord } from '../../../application/ports/co-ownership.port.ts';
import { memoryDisputeEvidenceRepository, memoryIpRateEventRepository, type ChipMemoryState } from './in-memory-chip-repositories.ts';
import { memoryPromoVisitRepository, type PromoMemoryState } from './in-memory-promo-visit-repository.ts';
import { memoryNotificationRepository, type NotificationMemoryState } from './in-memory-notification-repository.ts';
import { memoryCareLinkAuditRepository, memoryCareLinkRepository, memoryCareLinkRoutineOptInRepository } from './in-memory-care-link-repositories.ts';
import { memoryCareLogRepository, memoryCareRoutineRepository, memoryCaregiverAccessRepository, type CareMemoryState } from './in-memory-care-repositories.ts';
import { memoryFinderContactRepository, type FinderContactMemoryState } from './in-memory-finder-contact-repository.ts';
import { memoryCareActionPhotoRepository, type CareActionPhotoMemoryState } from './in-memory-care-action-photo-repository.ts';
import { memoryEmergencyCardRepository, memoryEmergencyConsentRepository, type EmergencyMemoryState } from './in-memory-emergency-repositories.ts';
import { memoryCoOwnerRepository, memoryCoOwnerUnresolvedRepository, memoryOwnerRequestRepository, memoryOwnershipOps } from './in-memory-ownership-repositories.ts';
import type { RecordModule, RecordOf } from '../../../domain/records/record-invariants.ts';
import { compareHistoricalRecords } from '../../../domain/sorting/deterministic-sorter.ts';

const RECORD_MODULE_NAMES: readonly RecordModule[] = ['weights', 'bodyMeasurements', 'vaccinations', 'dewormings', 'medicalVisits', 'customParameters'];

export interface MemoryState extends SceneMemoryState, SceneEmailQuotaMemoryState, AiMemoryState, TraceMemoryState, SuggestionMemoryState, CareMemoryState, EmergencyMemoryState, PromoMemoryState, NotificationMemoryState, EmailInvitationMemoryState, EmailVerificationMemoryState, PasswordResetMemoryState, FinderContactMemoryState, CareActionPhotoMemoryState, NotificationEmailMemoryState, EmailListsMemoryState {
  users: UserAccount[];
  sessions: Record<string, SessionRecord>;
  loginFailures: Record<string, string[]>;
  pets: PetProfile[];
  records: PetRecordCollections;
  households: Household[];
  memberships: LegacyHouseholdMember[];
  /** Token de confirmación de respaldo por usuario (una fila por usuario; solo el hash). */
  confirmationTokens: Record<string, StoredConfirmationToken>;
  rateEvents: RateLimitEvent[];
  invitations: InvitationRecord[];
  assignments: PetAssignmentRecord[];
  /** `pet_media` (REQ-GCS-005). */
  media: PetMediaRecord[];
  /** `media_deletion_queue` (REQ-GCS-004); sin relación con las mascotas, como en la base de datos. */
  mediaQueue: MediaDeletionEntry[];
  /** `avatar_version` y `avatar_object_id` por mascota; una mascota sin entrada tiene versión 0 y sin avatar. */
  avatars: Record<string, AvatarState>;
  /** `users.avatar_version` y `users.avatar_object_id` por usuario (feature 011, #78); opcional: ausente = nadie tiene foto. */
  userAvatars?: Record<string, AvatarState>;
  /** Filas de auditoría en orden de inserción (REQ-AUD-001). */
  auditLog: AuditEntry[];
  /** `share_links` (feature 005, REQ-VET-*): solo el hash del token. */
  shareLinks: ShareLinkRecord[];
  /** `share_link_audit` (feature 005, REQ-VET-008). */
  shareAudit: ShareAuditRecord[];
  /** `share_link_pets` (feature 012, ENM-005-E); opcional: ausente = vacía. Las filas cuyo enlace o mascota ya no existen se descartan al leer (como ON DELETE CASCADE). */
  shareLinkPets?: Array<{ shareLinkId: string; petId: string }>;
  /** `auth_identities` (feature 008, REQ-SSO8-001); opcional: ausente = vacía. */
  authIdentities?: AuthIdentityRecord[];
  /** `oauth_flow_states` (feature 008, REQ-SSO8-004); opcional: ausente = vacía. */
  oauthFlows?: OAuthFlowStateRecord[];
  /** Portal de administración (feature 009, Fase 3); opcionales: ausentes = vacías. */
  adminIdentities?: AdminIdentityRecord[];
  adminSessions?: AdminSessionRecord[];
  adminFlows?: AdminFlowStateRecord[];
  adminAudit?: AdminAuditRecord[];
  /** `admin_delegates` (feature 011); opcional: ausente = vacía. */
  adminDelegates?: AdminDelegateRecord[];
  /** Acceso con contraseña y perfil propio del administrador (feature 021, O e I-bis); opcionales: ausentes = vacíos. */
  adminCredentials?: AdminCredentialRecord[];
  adminCredentialSessions?: AdminSessionRecord[];
  adminCredentialAttempts?: Array<{ usernameLower: string; failedAt: string }>;
  adminProfiles?: AdminProfileRecord[];
  /** Estado «leido» de la campana de /admin (feature 021, P); opcional: ausente = vacio. */
  adminNotificationReads?: Array<{ adminId: string; eventKey: string; eventCreatedAt: string; readAt: string }>;
  /** Co-propiedad (feature 012, #22): `pet_co_owners`, `owner_requests` y `pets.ownership_version` (sin entrada = 1); opcionales: ausentes = vacíos. */
  coOwners?: PetCoOwnerRecord[];
  ownerRequests?: OwnerRequestRecord[];
  /** Columnas `solo_*` por expediente (015, T2077); opcional: ausente = nunca habilitada. */
  ownerRequestSolo?: Record<string, OwnerRequestSoloRecord>;
  /** `co_owner_invitation_unresolved` (015, Bloque C, #88); opcional: ausente = vacía. */
  coOwnerUnresolved?: CoOwnerUnresolvedRecord[];
  /** `rate_limit_events` del ámbito `INVITEE_SEARCH_DAILY_IP` (015, C6): solo HMAC, sin usuario; opcional: ausente = vacío. */
  inviteeIpEvents?: Array<{ id: string; ipHmac: string; occurredAt: string }>;
  ownershipVersions?: Record<string, number>;
  /** Bloque B (#23): `ip_rate_events` y `dispute_evidence`; opcionales: ausentes = vacíos. */
  ipRateEvents?: ChipMemoryState['ipRateEvents'];
  disputeEvidence?: ChipMemoryState['disputeEvidence'];
  /** `about_content` (feature 010, T1430): singleton; opcional, ausente o `null` = sin contenido. */
  aboutContent?: AboutContentRecord | null;
  /** Decision de aprobacion por cuenta (T1247): instante y `adminId` de quien decidio. */
  userDecisions?: Record<string, { decidedAt: string; decidedBy: string }>;
  /** 024 Bloque B (#179): historial de reinicios de cuota y `users.last_active_at` por cuenta; opcionales: ausentes = vacios. */
  adminQuotaResetLog?: QuotaResetLogRow[];
  userLastActive?: Record<string, string>;
  /** 024 Bloque F (T4015): `registration_summary_state` (una fila); ausente = sin resumen retenido. */
  registrationSummary?: { nextDueAt: string | null; pendingCount: number };
  /** 024 Bloque M (T4133): `usage_daily_counters` (clave `dia|metrica`). */
  usageDailyCounters?: Map<string, number>;
  /** `platform_parameters` (T1264): clave -> fila; opcional, ausente = vacia. */
  platformParameters?: Record<string, { value: string; description: string; updatedAt: string }>;
  /** Escena del hogar (feature 006): `scenes`, `sceneAttempts`, `sceneConsents` y `sceneQuotaCarry` (opcionales; ausentes = vacías). */
}

export interface StoredConfirmationToken {
  readonly tokenHash: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly usedAt: string | null;
}

export interface InMemoryUnitOfWorkOptions {
  /** Se ejecuta justo antes de confirmar; si lanza, la transacción se descarta (simula un fallo de commit). */
  readonly beforeCommit?: () => void;
  /** Fallo determinista de la escritura N de cada transacción (SC-004, T277). */
  readonly faultInjector?: DeterministicFaultInjector;
}

export function emptyMemoryState(): MemoryState {
  return {
    users: [],
    sessions: {},
    loginFailures: {},
    pets: [],
    records: { weights: [], bodyMeasurements: [], vaccinations: [], dewormings: [], medicalVisits: [], customParameters: [] },
    households: [],
    memberships: [],
    confirmationTokens: {},
    rateEvents: [],
    invitations: [],
    assignments: [],
    media: [],
    mediaQueue: [],
    avatars: {},
    auditLog: [],
    coOwners: [],
    ownerRequests: [],
    shareLinks: [],
    shareAudit: [],
    authIdentities: [],
    oauthFlows: [],
    adminIdentities: [],
    adminSessions: [],
    adminFlows: [],
    adminAudit: [],
    adminDelegates: [],
    adminCredentials: [],
    adminCredentialSessions: [],
    adminCredentialAttempts: [],
    adminProfiles: [],
    adminNotificationReads: [],
    scenes: [],
    sceneAttempts: [],
    sceneConsents: [],
    sceneQuotaCarry: [],
    sceneEmailQuota: [],
    aiUsage: [],
    aiConsents: [],
    aiAssistantTurns: [],
    suggestionGroups: [],
    suggestions: [],
    suggestionOperators: [],
    householdPhotos: [],
  };
}

const copy = <T>(value: T): T => structuredClone(value);

function userRepository(state: MemoryState): UserRepositoryPort {
  return {
    async findById(userId) {
      return copy(state.users.find((u) => u.id === userId) ?? null);
    },
    async findByIdForUpdate(userId) {
      return copy(state.users.find((u) => u.id === userId) ?? null); // las transacciones de memoria van en serie
    },
    async findByUsername(username) {
      return copy(state.users.find((u) => u.username.toLowerCase() === username.toLowerCase()) ?? null);
    },
    async listByEmail(normalizedEmail) {
      return copy(state.users.filter((u) => u.email !== null && u.email.toLowerCase() === normalizedEmail.toLowerCase()).slice(0, 2));
    },
    async findVerifiedByEmail(normalizedEmail) {
      return copy(state.users.find((u) => u.emailVerifiedAt !== undefined && u.email !== null && u.email.toLowerCase() === normalizedEmail.toLowerCase()) ?? null);
    },
    async isEmailInUse(normalizedEmail, exceptUserId) {
      const wanted = normalizedEmail.toLowerCase();
      const byUser = state.users.some((u) => u.id !== exceptUserId && u.email !== null && u.email.toLowerCase() === wanted);
      return byUser || (state.authIdentities ?? []).some((i) => i.userId !== exceptUserId && i.email !== undefined && i.email.toLowerCase() === wanted);
    },
    async markEmailVerified(userId, verifiedAt) {
      const index = state.users.findIndex((u) => u.id === userId);
      if (index < 0) throw new Error('users: el usuario no existe');
      const current = state.users[index]!;
      if (current.emailVerifiedAt === undefined) state.users[index] = { ...current, emailVerifiedAt: verifiedAt };
    },
    async clearEmailVerification(userId) {
      const index = state.users.findIndex((u) => u.id === userId);
      if (index < 0) throw new Error('users: el usuario no existe');
      const { emailVerifiedAt: _previous, ...rest } = state.users[index]!;
      state.users[index] = rest;
    },
    async setPrimaryEmailSource(userId, source) {
      const index = state.users.findIndex((u) => u.id === userId);
      if (index < 0) throw new Error('users: el usuario no existe');
      const { primaryEmailSource: _previous, ...rest } = state.users[index]!;
      state.users[index] = source === 'GOOGLE' ? { ...rest, primaryEmailSource: source } : rest; // LOCAL = valor por defecto de la columna: no se materializa
    },
    async setTemporaryPasswordState(userId, issuedAt) {
      const index = state.users.findIndex((u) => u.id === userId);
      if (index < 0) throw new Error('FOREIGN KEY constraint failed: users');
      const { mustChangePassword: _flag, temporaryPasswordIssuedAt: _issued, ...rest } = state.users[index]!;
      state.users[index] = issuedAt === null ? rest : { ...rest, mustChangePassword: true, temporaryPasswordIssuedAt: issuedAt };
    },
    async setFirstPasswordHash(userId, passwordHash) {
      const index = state.users.findIndex((u) => u.id === userId && u.passwordHash === NO_PASSWORD_SENTINEL);
      if (index < 0) return false;
      state.users[index] = { ...state.users[index]!, passwordHash };
      return true;
    },
    async setBirthDate(userId, birthDate) {
      const index = state.users.findIndex((u) => u.id === userId);
      if (index < 0) throw new Error('users: el usuario no existe');
      const { birthDate: _previous, ...rest } = state.users[index]!;
      state.users[index] = birthDate === null ? rest : { ...rest, birthDate };
    },
    async searchActiveUsernamesByPrefix(lowerPrefix, limit) {
      return state.users
        .filter((u) => (u.accountStatus ?? 'ACTIVE') === 'ACTIVE')
        .map((u) => u.username)
        .filter((name) => name.toLowerCase().startsWith(lowerPrefix))
        .sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0))
        .slice(0, limit);
    },
    async searchUsernamesByPrefix(lowerPrefix, limit) {
      return state.users
        .map((u) => u.username)
        .filter((name) => name.toLowerCase().startsWith(lowerPrefix))
        .sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0))
        .slice(0, limit);
    },
    async listByIds(userIds) {
      return copy(state.users.filter((u) => userIds.includes(u.id)));
    },
    async insert(user) {
      if (state.users.some((u) => u.id === user.id || u.username.toLowerCase() === user.username.toLowerCase())) {
        throw new Error(`users: id o username duplicado (${user.id}, ${user.username})`);
      }
      if (user.email !== null && user.email !== undefined && state.users.some((u) => u.email?.toLowerCase() === user.email?.toLowerCase())) {
        throw Object.assign(new Error("UNIQUE constraint failed: index 'users_email_unique'"), { code: 'SQLITE_CONSTRAINT_UNIQUE' }); // índice único parcial users_email_unique (023)
      }
      const { phone: _phone, ...withoutPhone } = copy(user); // `phone` solo lo fija `setPhone` (columna propia, 012 #32)
      state.users.push(withoutPhone);
    },
    async update(user) {
      const index = state.users.findIndex((u) => u.id === user.id && u.username === user.username);
      if (index < 0) throw new Error(`users: el usuario ${user.id} no existe`);
      const { emailVerifiedAt: _ignored, accountStatus: _status, adultDeclaredAt: _adultAt, adultNoticeVersion: _adultVersion, termsAcceptedAt: _termsAt, termsVersion: _termsVersion, birthDate: _birthDate, mustChangePassword: _mustChange, temporaryPasswordIssuedAt: _tempIssued, phone: _phone, primaryEmailSource: _primarySource, ...rest } = copy(user); // update nunca modifica email_verified_at, account_status (lo decide la aprobación, T1247) ni la declaración 18+ (010)
      const prior = state.users[index]!.emailVerifiedAt;
      const priorStatus = state.users[index]!.accountStatus;
      const priorAdultAt = state.users[index]!.adultDeclaredAt;
      const priorAdultVersion = state.users[index]!.adultNoticeVersion;
      const priorTermsAt = state.users[index]!.termsAcceptedAt; // 021: la aceptacion de T&C solo la fija `insert`
      const priorTermsVersion = state.users[index]!.termsVersion;
      const priorBirthDate = state.users[index]!.birthDate; // 023: la fecha de nacimiento solo la fijan `insert` y `setBirthDate` (INV-023-001)
      const priorMustChange = state.users[index]!.mustChangePassword; // 023 (T3579): solo `setTemporaryPasswordState`
      const priorTempIssued = state.users[index]!.temporaryPasswordIssuedAt;
      const priorPhone = state.users[index]!.phone; // el teléfono (012 #32) solo lo cambia `setPhone`
      const priorPrimary = state.users[index]!.primaryEmailSource; // 023: solo `setPrimaryEmailSource`
      // 023 (REQ-AUT23-009): el correo local nuevo no puede ser el de otra cuenta (índice único users_email_unique)
      if (rest.email !== null && rest.email !== undefined && state.users.some((u) => u.id !== rest.id && u.email?.toLowerCase() === rest.email?.toLowerCase())) throw Object.assign(new Error("UNIQUE constraint failed: index 'users_email_unique'"), { code: 'SQLITE_CONSTRAINT_UNIQUE' });
      state.users[index] = { ...rest, ...(priorMustChange === undefined ? {} : { mustChangePassword: priorMustChange }), ...(priorTempIssued === undefined ? {} : { temporaryPasswordIssuedAt: priorTempIssued }), ...(priorPrimary === undefined ? {} : { primaryEmailSource: priorPrimary }), ...(priorPhone === undefined ? {} : { phone: priorPhone }), ...(prior === undefined ? {} : { emailVerifiedAt: prior }), ...(priorStatus === undefined ? {} : { accountStatus: priorStatus }), ...(priorAdultAt === undefined ? {} : { adultDeclaredAt: priorAdultAt }), ...(priorAdultVersion === undefined ? {} : { adultNoticeVersion: priorAdultVersion }), ...(priorTermsAt === undefined ? {} : { termsAcceptedAt: priorTermsAt }), ...(priorTermsVersion === undefined ? {} : { termsVersion: priorTermsVersion }), ...(priorBirthDate === undefined ? {} : { birthDate: priorBirthDate }) };
    },
    async delete(userId) {
      state.users = state.users.filter((u) => u.id !== userId);
      // Notificaciones (016 #95): las del destinatario caen (CASCADE) y `actor_user_id` queda NULL (SET NULL, Q16-16 = B).
      if (state.notifications !== undefined) state.notifications = state.notifications.filter((n) => n.recipientUserId !== userId).map((n) => (n.actorUserId === userId ? { ...n, actorUserId: null } : n));
      if (state.notificationPreferences !== undefined) state.notificationPreferences = state.notificationPreferences.filter((p) => p.userId !== userId); // como ON DELETE CASCADE de notification_preferences (016 #96)
      if (state.notificationEmailPreferences !== undefined) state.notificationEmailPreferences = state.notificationEmailPreferences.filter((p) => p.userId !== userId); // 023 R3: ON DELETE CASCADE
      if (state.emailSubscriptions !== undefined) state.emailSubscriptions = state.emailSubscriptions.filter((e) => e.userId !== userId); // 023 R4: ON DELETE CASCADE
      if (state.notificationEmailDispatch !== undefined) state.notificationEmailDispatch = state.notificationEmailDispatch.filter((d) => d.userId !== userId); // 023 R3: ON DELETE CASCADE
      if (state.coOwnerUnresolved !== undefined) state.coOwnerUnresolved = state.coOwnerUnresolved.filter((c) => c.inviterUserId !== userId); // como ON DELETE CASCADE
      if (state.suggestions !== undefined) state.suggestions = state.suggestions.filter((s) => s.userId !== userId); // 022 F: suggestions cae con la cuenta (ON DELETE CASCADE)
      if (state.aiConsents !== undefined) state.aiConsents = state.aiConsents.filter((c) => c.userId !== userId); // 022: ai_consents cae con la cuenta (ON DELETE CASCADE)
      if (state.aiAssistantTurns !== undefined) state.aiAssistantTurns = state.aiAssistantTurns.filter((t) => t.userId !== userId); // 022 E1: ai_assistant_turns cae con la cuenta (ON DELETE CASCADE)
      state.shareLinks = (state.shareLinks ?? []).filter((l) => l.createdByUserId !== userId); // como ON DELETE CASCADE
      state.authIdentities = (state.authIdentities ?? []).filter((i) => i.userId !== userId);
      state.oauthFlows = (state.oauthFlows ?? []).filter((f) => f.userId !== userId);
      if (state.userAvatars !== undefined) delete state.userAvatars[userId]; // la foto es una columna de `users`: cae con la fila
      // Ficha QR (012 #32): los consentimientos del usuario caen (CASCADE) y `consented_by_user_id` queda NULL (SET NULL).
      if (state.emergencyConsents !== undefined) state.emergencyConsents = state.emergencyConsents.filter((c) => c.userId !== userId);
      if (state.emergencyCards !== undefined) state.emergencyCards = state.emergencyCards.map((c) => (c.consentedByUserId === userId ? { ...c, consentedByUserId: null } : c));
      // Modo Cuidador (012 #26): niveles del usuario caen (CASCADE); autor, revertidor y concedente quedan NULL (SET NULL, SC-012-076).
      if (state.caregiverAccess !== undefined) state.caregiverAccess = state.caregiverAccess.filter((a) => a.userId !== userId).map((a) => (a.grantedByUserId === userId ? { ...a, grantedByUserId: null } : a));
      if (state.careRoutines !== undefined) state.careRoutines = state.careRoutines.map((r) => (r.createdByUserId === userId ? { ...r, createdByUserId: null } : r));
      // Enlace temporal (015 #90): creador, revocador, habilitador del opt-in y actor de la traza quedan NULL (SET NULL).
      if (state.careLinks !== undefined) state.careLinks = state.careLinks.map((l) => (l.createdByUserId === userId || l.revokedByUserId === userId ? { ...l, createdByUserId: l.createdByUserId === userId ? null : l.createdByUserId, revokedByUserId: l.revokedByUserId === userId ? null : l.revokedByUserId } : l));
      if (state.careLinkOptIns !== undefined) state.careLinkOptIns = state.careLinkOptIns.map((o) => (o.enabledByUserId === userId ? { ...o, enabledByUserId: null } : o));
      if (state.careLinkAudit !== undefined) state.careLinkAudit = state.careLinkAudit.map((a) => (a.actorUserId === userId ? { ...a, actorUserId: null } : a));
      if (state.careActionPhotos !== undefined) state.careActionPhotos = state.careActionPhotos.map((c) => (c.uploadedByUserId === userId ? { ...c, uploadedByUserId: null } : c)); // como ON DELETE SET NULL de care_action_photos.uploaded_by_user_id (023 I, 0.2.0: la foto sobrevive a la baja)
      if (state.careLog !== undefined) state.careLog = state.careLog.map((e) => (e.performedByUserId === userId || e.revertedByUserId === userId ? { ...e, performedByUserId: e.performedByUserId === userId ? null : e.performedByUserId, revertedByUserId: e.revertedByUserId === userId ? null : e.revertedByUserId } : e));
    },
    async findAvatar(userId) {
      if (!state.users.some((u) => u.id === userId)) return null;
      return copy(state.userAvatars?.[userId] ?? { version: 0, objectId: null, focus: null });
    },
    async setAvatarFocus(userId, focus) {
      const current = state.userAvatars?.[userId];
      if (current === undefined || current.objectId === null) return null;
      const next = { ...current, focus: { x: focus.x, y: focus.y } };
      state.userAvatars![userId] = next;
      return copy(next);
    },
    async replaceAvatar(userId, objectId, focus) {
      if (!state.users.some((u) => u.id === userId)) throw new Error('users: el usuario no existe');
      const avatars = (state.userAvatars ??= {});
      const next = { version: (avatars[userId]?.version ?? 0) + 1, objectId, focus: focus === null ? null : { x: focus.x, y: focus.y } };
      avatars[userId] = next;
      return copy(next);
    },
    async setPhone(userId, phone) {
      const index = state.users.findIndex((u) => u.id === userId);
      if (index < 0) throw new Error('users: el usuario no existe');
      const { phone: _previous, ...rest } = state.users[index]!;
      state.users[index] = phone === null ? rest : { ...rest, phone };
    },
    async clearAvatar(userId) {
      const current = state.userAvatars?.[userId];
      if (current !== undefined) state.userAvatars![userId] = { version: current.version, objectId: null, focus: null };
    },
    async countReferences(userId) {
      return (
        state.users.filter((u) => u.id === userId).length +
        state.pets.filter((p) => p.ownerUserId === userId).length +
        state.households.filter((h) => h.ownerUserId === userId).length +
        state.memberships.filter((m) => m.userId === userId).length +
        Object.values(state.sessions).filter((session) => session.userId === userId).length +
        state.invitations.filter((i) => i.invitedByUserId === userId || i.inviteeUserId === userId).length +
        (state.confirmationTokens[userId] === undefined ? 0 : 1) +
        state.rateEvents.filter((e) => e.userId === userId).length +
        (state.authIdentities ?? []).filter((i) => i.userId === userId).length +
        (state.oauthFlows ?? []).filter((f) => f.userId === userId).length
      );
    },
  };
}

function sessionRepository(state: MemoryState): SessionRepositoryPort {
  return {
    async findByToken(token) {
      return copy(state.sessions[token] ?? null);
    },
    async save(token, session) {
      state.sessions[token] = copy(session);
    },
    async revokeOthers(userId, keepToken, nowIsoTimestamp) {
      let revoked = 0;
      for (const [token, session] of Object.entries(state.sessions)) {
        if (token === keepToken || session.userId !== userId || session.revokedAt !== null) continue;
        state.sessions[token] = { ...session, revokedAt: nowIsoTimestamp };
        revoked += 1;
      }
      return revoked;
    },
    async findByTokenHash(tokenHash) {
      const token = Object.keys(state.sessions).find((t) => hashSessionToken(t) === tokenHash);
      return token === undefined ? null : copy(state.sessions[token]!);
    },
    async findLastActivityOfUser(userId) {
      return Object.values(state.sessions).filter((s) => s.userId === userId).map((s) => s.lastActivityAt).sort().at(-1) ?? null;
    },
    async revokeOthersByTokenHash(userId, keepTokenHash, nowIsoTimestamp) {
      let revoked = 0;
      for (const [token, session] of Object.entries(state.sessions)) {
        if (hashSessionToken(token) === keepTokenHash || session.userId !== userId || session.revokedAt !== null) continue;
        state.sessions[token] = { ...session, revokedAt: nowIsoTimestamp };
        revoked += 1;
      }
      return revoked;
    },
    async deleteByUser(userId) {
      for (const [token, session] of Object.entries(state.sessions)) if (session.userId === userId) delete state.sessions[token];
    },
    async findOwnerAccountStatus(userId) {
      const owner = state.users.find((u) => u.id === userId);
      return owner === undefined ? null : (owner.accountStatus ?? 'ACTIVE');
    },
    async findOwnerPasswordRestriction(userId) {
      const owner = state.users.find((u) => u.id === userId);
      return owner?.mustChangePassword === true ? { issuedAt: owner.temporaryPasswordIssuedAt ?? null } : null;
    },
  };
}

function loginAttemptRepository(state: MemoryState): LoginAttemptRepositoryPort {
  return {
    async listFailures(username) {
      return copy(state.loginFailures[username] ?? []);
    },
    async replaceFailures(username, failures) {
      state.loginFailures[username] = [...failures];
    },
    async deleteFailures(username) {
      delete state.loginFailures[username];
    },
  };
}

function confirmationTokenRepository(state: MemoryState): ConfirmationTokenRepositoryPort {
  return {
    async replaceForUser(userId, tokenHash, createdAt, expiresAt) {
      state.confirmationTokens[userId] = { tokenHash, createdAt, expiresAt, usedAt: null };
    },
    async consume(userId, tokenHash, nowIsoTimestamp) {
      const row = state.confirmationTokens[userId];
      if (row === undefined || row.tokenHash !== tokenHash || row.usedAt !== null || !(row.expiresAt > nowIsoTimestamp)) return false;
      state.confirmationTokens[userId] = { ...row, usedAt: nowIsoTimestamp };
      return true;
    },
    async deleteForUser(userId) {
      delete state.confirmationTokens[userId];
    },
  };
}

function rateLimitRepository(state: MemoryState): RateLimitRepositoryPort {
  return {
    async record(event) {
      state.rateEvents.push(copy(event));
    },
    async countSince(scope, userId, sinceExclusive) {
      return state.rateEvents.filter((e) => e.scope === scope && e.userId === userId && e.occurredAt > sinceExclusive).length;
    },
    async deleteForUser(userId) {
      state.rateEvents = state.rateEvents.filter((e) => e.userId !== userId);
    },
    async purgeScopesBefore(scopes, cutoffExclusive) {
      const before = state.rateEvents.length + (state.inviteeIpEvents ?? []).length;
      state.rateEvents = state.rateEvents.filter((e) => !(scopes.includes(e.scope) && e.occurredAt < cutoffExclusive));
      if (scopes.includes('INVITEE_SEARCH_DAILY_IP')) state.inviteeIpEvents = (state.inviteeIpEvents ?? []).filter((e) => !(e.occurredAt < cutoffExclusive));
      return before - state.rateEvents.length - (state.inviteeIpEvents ?? []).length;
    },
    async recordIpEvent(event) {
      state.inviteeIpEvents = [...(state.inviteeIpEvents ?? []), copy(event)];
    },
    async countIpEventsSince(ipHmac, sinceExclusive) {
      return (state.inviteeIpEvents ?? []).filter((e) => e.ipHmac === ipHmac && e.occurredAt > sinceExclusive).length;
    },
  };
}

function invitationRepository(state: MemoryState): InvitationRepositoryPort {
  return {
    async findOpen(householdId, inviteeUsername) {
      return copy(state.invitations.find((i) => i.householdId === householdId && i.inviteeUsername.toLowerCase() === inviteeUsername.toLowerCase() && i.status === 'INVITED') ?? null);
    },
    async save(invitation) {
      const clash = state.invitations.some(
        (i) => i.invitationId !== invitation.invitationId && invitation.status === 'INVITED' && i.status === 'INVITED' && i.householdId === invitation.householdId && i.inviteeUsername.toLowerCase() === invitation.inviteeUsername.toLowerCase(),
      );
      if (clash) throw new Error(`household_invitations: ya hay una invitación INVITED de ${invitation.inviteeUsername} en el hogar`);
      state.invitations = [...state.invitations.filter((i) => i.invitationId !== invitation.invitationId), copy(invitation)];
    },
    async listOpenForUser(userId) {
      return copy(
        state.invitations
          .filter((i) => i.inviteeUserId === userId && i.status === 'INVITED')
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.householdId.localeCompare(b.householdId)),
      );
    },
    async listByHousehold(householdId) {
      return copy(state.invitations.filter((i) => i.householdId === householdId));
    },
    async deleteForUser(userId) {
      state.invitations = state.invitations.filter((i) => i.invitedByUserId !== userId && i.inviteeUserId !== userId);
    },
    async deleteForHousehold(householdId) {
      state.invitations = state.invitations.filter((i) => i.householdId !== householdId);
    },
    async purgeEmailInvitedBefore(cutoffInclusive, limit) {
      const doomed = state.invitations.filter((i) => i.inviteChannel === 'EMAIL' && i.status === 'INVITED' && i.createdAt <= cutoffInclusive).map((i) => i.invitationId).slice(0, limit);
      state.invitations = state.invitations.filter((i) => !doomed.includes(i.invitationId));
      return doomed;
    },
  };
}

/** Como las columnas de 0014/0010 (REQ-FAL7-001): una mascota sembrada sin los campos nuevos se lee ALIVE, sin fecha y en versión 1. */
const withLifeFields = (pet: PetProfile): PetProfile => ({ ...pet, lifeStatus: pet.lifeStatus ?? 'ALIVE', deceasedAt: pet.deceasedAt ?? null, version: pet.version ?? 1 });

function petRepository(state: MemoryState): PetRepositoryPort {
  return {
    async findById(petId) {
      const found = state.pets.find((p) => p.id === petId);
      return found === undefined ? null : copy(withLifeFields(found));
    },
    async findByIdForUpdate(petId) {
      const found = state.pets.find((p) => p.id === petId); // las transacciones de memoria van en serie
      return found === undefined ? null : copy(withLifeFields(found));
    },
    async listByOwners(ownerUserIds) {
      return copy(state.pets.filter((p) => ownerUserIds.includes(p.ownerUserId)).map(withLifeFields));
    },
    async save(pet) {
      // Equivale a `pets_microchip_global` (REQ-PET4-001): el microchip no nulo es único en todo el sistema y la violación imita la de SQLite.
      if (pet.microchipId !== null && state.pets.some((p) => p.id !== pet.id && p.microchipId === pet.microchipId)) {
        throw Object.assign(new Error('UNIQUE constraint failed: pets.microchip_id'), { code: 'SQLITE_CONSTRAINT_UNIQUE' });
      }
      // Como el CHECK cruzado de 0014/0010 (REQ-FAL7-002): DECEASED <=> fecha de fallecimiento.
      if ((pet.lifeStatus === 'DECEASED') !== (pet.deceasedAt != null)) throw new DomainError('ERR-INTERNAL-UNEXPECTED', 'Dato persistido inválido; la transacción se descarta.');
      // Como la columna y el CHECK de 0016/0012 (REQ-BIO8-001, REQ-BIO8-004): biografía de 0 a 280 caracteres, sin caracteres de control; nula o ausente = sin la clave.
      const { biography = null, ...profile } = pet;
      if (biography !== null && ([...biography].length > 280 || /[\u0000-\u001F\u007F]/u.test(biography))) throw new DomainError('ERR-INTERNAL-UNEXPECTED', 'Dato persistido inválido; la transacción se descarta.');
      // Como las columnas de 0014/0010 (REQ-FAL7-001, REQ-FAL7-011): estado y fecha completos; sin `version` explícita, guardar sobre una fila existente la incrementa.
      const previous = state.pets.find((p) => p.id === pet.id);
      const version = pet.version ?? (previous === undefined ? 1 : (previous.version ?? 1) + 1);
      state.pets = [...state.pets.filter((p) => p.id !== pet.id), copy({ ...profile, lifeStatus: pet.lifeStatus ?? 'ALIVE', deceasedAt: pet.deceasedAt ?? null, version, ...(biography === null ? {} : { biography }) })];
    },
    async delete(petId) {
      state.pets = state.pets.filter((p) => p.id !== petId);
      if (state.aiAssistantTurns !== undefined) state.aiAssistantTurns = state.aiAssistantTurns.filter((t) => t.petId !== petId); // 022 E1: ON DELETE CASCADE de ai_assistant_turns.pet_id
      if (state.notifications !== undefined) state.notifications = state.notifications.filter((n) => n.petId !== petId); // como ON DELETE CASCADE de notifications.pet_id (016 #95)
      state.assignments = state.assignments.filter((a) => a.petId !== petId); // como ON DELETE CASCADE
      state.media = state.media.filter((m) => m.petId !== petId); // como ON DELETE CASCADE (la cola no se toca: no tiene clave foránea)
      state.shareLinks = (state.shareLinks ?? []).filter((l) => l.petId !== petId); // como ON DELETE CASCADE
      delete state.avatars[petId];
      if (state.coOwners !== undefined) state.coOwners = state.coOwners.filter((c) => c.petId !== petId); // como ON DELETE CASCADE de pet_co_owners
      if (state.coOwnerUnresolved !== undefined) state.coOwnerUnresolved = state.coOwnerUnresolved.filter((c) => c.petId !== petId); // como ON DELETE CASCADE de co_owner_invitation_unresolved
      if (state.ownerRequests !== undefined) state.ownerRequests = state.ownerRequests.map((r) => (r.petId === petId ? { ...r, petId: null } : r)); // como ON DELETE SET NULL (INV-CHP12-005)
      if (state.ownershipVersions !== undefined) delete state.ownershipVersions[petId];
      // Modo Cuidador (012 #26): ON DELETE CASCADE de rutinas, sus registros y los niveles de la mascota.
      if (state.careRoutines !== undefined) {
        const gone = new Set(state.careRoutines.filter((r) => r.petId === petId).map((r) => r.id));
        state.careRoutines = state.careRoutines.filter((r) => r.petId !== petId);
        if (state.careLinkOptIns !== undefined) state.careLinkOptIns = state.careLinkOptIns.filter((o) => !gone.has(o.routineId)); // como ON DELETE CASCADE de la rutina
        if (state.careLog !== undefined) state.careLog = state.careLog.filter((e) => !gone.has(e.routineId));
      }
      if (state.caregiverAccess !== undefined) state.caregiverAccess = state.caregiverAccess.filter((a) => a.petId !== petId);
      if (state.careLinks !== undefined) state.careLinks = state.careLinks.filter((l) => l.petId !== petId); // como ON DELETE CASCADE (la traza no tiene FK y sobrevive)
      // Ficha QR (012 #32): la ficha, sus consentimientos y las alergias críticas caen con la mascota (CASCADE; `critical_allergies` es columna de `pets`).
      if (state.emergencyCards !== undefined) state.emergencyCards = state.emergencyCards.filter((c) => c.petId !== petId);
      if (state.emergencyConsents !== undefined) state.emergencyConsents = state.emergencyConsents.filter((c) => c.petId !== petId);
      if (state.finderContacts !== undefined) state.finderContacts = state.finderContacts.filter((c) => c.petId !== petId); // como ON DELETE CASCADE de pet_finder_contacts (023 G)
      if (state.finderContactDays !== undefined) state.finderContactDays = state.finderContactDays.filter((d) => d.petId !== petId); // como ON DELETE CASCADE de pet_finder_contact_daily
      if (state.careActionPhotos !== undefined) state.careActionPhotos = state.careActionPhotos.filter((c) => c.petId !== petId); // como ON DELETE CASCADE de care_action_photos (023 I; el objeto entra en la cola por enqueueObjectsOfPet, MEDIA-1)
      if (state.petAllergies !== undefined) delete state.petAllergies[petId];
    },
    async findAvatarVersions(petIds) {
      const wanted = new Set(petIds);
      return new Map(state.pets.filter((p) => wanted.has(p.id)).map((p) => [p.id, state.avatars[p.id]?.objectId != null ? state.avatars[p.id]!.version : null] as const));
    },
    async findAvatar(petId) {
      if (!state.pets.some((p) => p.id === petId)) return null;
      return copy(state.avatars[petId] ?? { version: 0, objectId: null, focus: null });
    },
    async findAvatarFocuses(petIds) {
      const wanted = new Set(petIds);
      return new Map(state.pets.filter((p) => wanted.has(p.id)).map((p) => [p.id, state.avatars[p.id]?.objectId != null ? (state.avatars[p.id]!.focus ?? null) : null] as const));
    },
    async setAvatarFocus(petId, focus) {
      const current = state.avatars[petId];
      if (current === undefined || current.objectId === null) return null;
      const next = { ...current, focus: { x: focus.x, y: focus.y } };
      state.avatars[petId] = next;
      return copy(next);
    },
    async replaceAvatar(petId, objectId, focus) {
      if (!state.pets.some((p) => p.id === petId)) throw new Error('FOREIGN KEY constraint failed');
      const next = { version: (state.avatars[petId]?.version ?? 0) + 1, objectId, focus: focus === null ? null : { x: focus.x, y: focus.y } };
      state.avatars[petId] = next;
      return copy(next);
    },
    async clearAvatar(petId) {
      const current = state.avatars[petId];
      if (current !== undefined) state.avatars[petId] = { version: current.version, objectId: null, focus: null };
    },
    async raiseAvatarVersion(petId, version) {
      if (!state.pets.some((p) => p.id === petId)) return;
      const current = state.avatars[petId] ?? { version: 0, objectId: null, focus: null };
      if (version > current.version) state.avatars[petId] = { version, objectId: current.objectId, focus: current.focus };
    },
    ...memoryOwnershipOps(state),
  };
}

function mediaRepository(state: MemoryState): PetMediaRepositoryPort {
  return {
    async insert(media) {
      if (!state.pets.some((p) => p.id === media.petId)) throw new Error('FOREIGN KEY constraint failed');
      if (state.media.some((m) => m.id === media.id)) throw new Error('UNIQUE constraint failed: pet_media.id');
      state.media = [...state.media, copy(media)];
    },
    async findById(petId, mediaId) {
      return copy(state.media.find((m) => m.id === mediaId && m.petId === petId) ?? null);
    },
    async listPage(petId, kind, limit, offset) {
      const all = state.media
        .filter((m) => m.petId === petId && (kind === null || m.kind === kind))
        .sort((a, b) => (a.createdAt === b.createdAt ? (a.id < b.id ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1));
      return copy({ items: all.slice(offset, offset + limit), total: all.length });
    },
    async countByPetAndKind(petId, kind) {
      return state.media.filter((m) => m.petId === petId && m.kind === kind).length;
    },
    async countBytesOfOwner(ownerUserId) {
      const owned = new Set(state.pets.filter((p) => p.ownerUserId === ownerUserId).map((p) => p.id));
      const ownedHouseholds = new Set(state.households.filter((h) => h.ownerUserId === ownerUserId).map((h) => h.id));
      const photos = (state.householdPhotos ?? []).filter((h) => ownedHouseholds.has(h.householdId)).reduce((sum, h) => sum + h.sizeBytes, 0);
      return state.media.filter((m) => owned.has(m.petId)).reduce((sum, m) => sum + m.sizeBytes, 0) + photos;
    },
    async findInPets(petIds, mediaId) {
      const wanted = new Set(petIds);
      return copy(state.media.find((m) => m.id === mediaId && wanted.has(m.petId)) ?? null);
    },
    async remove(petId, mediaId) {
      const before = state.media.length;
      state.media = state.media.filter((m) => !(m.id === mediaId && m.petId === petId));
      return state.media.length < before;
    },
    async countObjectsOfPets(petIds) {
      const wanted = new Set(petIds);
      return state.media.filter((m) => wanted.has(m.petId)).length + [...wanted].filter((id) => state.pets.some((p) => p.id === id) && (state.avatars[id]?.objectId ?? null) !== null).length;
    },
  };
}

function mediaQueueRepository(state: MemoryState): MediaDeletionQueuePort {
  const upsert = (objectKey: string, reason: MediaDeletionReason, enqueuedAt: string) => {
    const existing = state.mediaQueue.find((e) => e.objectKey === objectKey);
    if (existing === undefined) state.mediaQueue = [...state.mediaQueue, { objectKey, reason, enqueuedAt, attempts: 0 }];
    else if (reason === 'DELETE' && existing.reason === 'INTENT') state.mediaQueue = state.mediaQueue.map((e) => (e.objectKey === objectKey ? { ...e, reason: 'DELETE' } : e));
  };
  return {
    async enqueue(objectKey, reason, enqueuedAt) {
      upsert(objectKey, reason, enqueuedAt);
    },
    async enqueueObjectsOfPet(petId, enqueuedAt) {
      const keys = state.media.filter((m) => m.petId === petId).map((m) => mediaObjectKey(petId, m.kind, m.id));
      const avatarId = state.avatars[petId]?.objectId ?? null;
      if (avatarId !== null) keys.push(avatarObjectKey(petId, avatarId));
      for (const photo of state.careActionPhotos ?? []) if (photo.petId === petId) keys.push(photo.objectKey); // 023 I (MEDIA-1 de /rama T3699): foto del cuidador
      for (const key of keys) upsert(key, 'DELETE', enqueuedAt);
      return keys;
    },
    async findByKey(objectKey) {
      return copy(state.mediaQueue.find((e) => e.objectKey === objectKey) ?? null);
    },
    async listPending(limit) {
      return copy([...state.mediaQueue].sort((a, b) => (a.enqueuedAt === b.enqueuedAt ? (a.objectKey < b.objectKey ? -1 : 1) : a.enqueuedAt < b.enqueuedAt ? -1 : 1)).slice(0, limit));
    },
    async remove(objectKey) {
      state.mediaQueue = state.mediaQueue.filter((e) => e.objectKey !== objectKey);
    },
    async recordFailure(objectKey) {
      state.mediaQueue = state.mediaQueue.map((e) => (e.objectKey === objectKey ? { ...e, attempts: e.attempts + 1 } : e));
    },
    async promoteStaleIntents(olderThanExclusive) {
      let promoted = 0;
      state.mediaQueue = state.mediaQueue.map((e) => {
        if (e.reason !== 'INTENT' || !(e.enqueuedAt < olderThanExclusive)) return e;
        promoted += 1;
        return { ...e, reason: 'DELETE' };
      });
      return promoted;
    },
    async countOlderThan(cutoffExclusive) {
      return state.mediaQueue.filter((e) => e.enqueuedAt < cutoffExclusive).length;
    },
  };
}

function recordRepository(state: MemoryState): MedicalRecordRepositoryPort {
  return {
    async listForPet(petId) {
      const result = emptyMemoryState().records;
      for (const module of RECORD_MODULE_NAMES) {
        // `revision` siempre se devuelve (D-16 A): las filas anteriores a la 004 valen 0.
        (result[module] as unknown[]) = copy((state.records[module] as Array<{ petId: string; revision?: number }>).filter((r) => r.petId === petId)).map((r) => ({ ...r, revision: r.revision ?? 0 }));
      }
      // 017 (REQ-PAR17-004, paridad con SQLite y PostgreSQL): los parámetros previos sin `symptomType`/`severity`/`occurredTime` se leen con null (lectura tolerante) y el listado va por fecha DESC, hora DESC (sin hora al final), createdAt DESC, id ASC.
      result.customParameters = (result.customParameters as unknown as Array<{ symptomType?: string | null; severity?: string | null; occurredTime?: string | null }>).map((r) => ({ ...r, symptomType: r.symptomType ?? null, severity: r.severity ?? null, occurredTime: r.occurredTime ?? null })).sort(compareHistoricalRecords as never) as unknown as typeof result.customParameters;
      return result;
    },
    async findPetIdOfRecord(recordId) {
      for (const module of RECORD_MODULE_NAMES) {
        const found = (state.records[module] as Array<{ id: string; petId: string }>).find((r) => r.id === recordId);
        if (found !== undefined) return found.petId;
      }
      return null;
    },
    async add<M extends RecordModule>(module: M, record: RecordOf<M>) {
      const collection = state.records[module] as Array<RecordOf<M>>;
      if (collection.some((r) => r.id === record.id)) {
        throw new Error(`${module}: id duplicado (${record.id})`);
      }
      collection.push({ ...copy(record), revision: record.revision ?? 0 });
    },
    async replace<M extends RecordModule>(module: M, record: RecordOf<M>) {
      const collection = state.records[module] as Array<RecordOf<M>>;
      const index = collection.findIndex((r) => r.id === record.id);
      if (index < 0) throw new Error(`${module}: registro inexistente (${record.id})`);
      collection[index] = { ...copy(record), revision: record.revision ?? 0 };
    },
    async remove(module, petId, recordId) {
      const collection = state.records[module] as Array<{ id: string; petId: string }>;
      const index = collection.findIndex((r) => r.id === recordId && r.petId === petId);
      if (index < 0) return false;
      collection.splice(index, 1);
      return true;
    },
    async deleteForPet(petId) {
      for (const module of RECORD_MODULE_NAMES) {
        (state.records[module] as unknown[]) = (state.records[module] as Array<{ petId: string }>).filter((r) => r.petId !== petId);
      }
    },
  };
}

function householdRepository(state: MemoryState): HouseholdRepositoryPort {
  return {
    async findById(householdId) {
      return copy(state.households.find((h) => h.id === householdId) ?? null);
    },
    async insert(household) {
      if (state.households.some((h) => h.id === household.id)) {
        throw new Error(`households: id duplicado (${household.id})`);
      }
      state.households.push(copy(household));
    },
    async deleteWithMemberships(householdId) {
      state.households = state.households.filter((h) => h.id !== householdId);
      if (state.notifications !== undefined) state.notifications = state.notifications.filter((n) => n.householdId !== householdId); // como ON DELETE CASCADE de notifications.household_id (016 #95)
      state.memberships = state.memberships.filter((m) => m.householdId !== householdId);
      state.invitations = state.invitations.filter((i) => i.householdId !== householdId); // como ON DELETE CASCADE
      state.assignments = state.assignments.filter((a) => a.householdId !== householdId); // como ON DELETE CASCADE
      state.shareLinks = (state.shareLinks ?? []).filter((l) => l.householdId !== householdId); // como ON DELETE CASCADE
    },
    async listMemberships(householdId) {
      return copy(state.memberships.filter((m) => m.householdId === householdId));
    },
    async listMembershipsOfUsers(userIds) {
      return copy(state.memberships.filter((m) => userIds.includes(m.userId)));
    },
    async saveMembership(membership) {
      state.memberships = [...state.memberships.filter((m) => m.membershipId !== membership.membershipId), copy(membership)];
    },
    async deleteMembershipsOfUser(userId) {
      state.memberships = state.memberships.filter((m) => m.userId !== userId);
    },
    async updateOwner(householdId, ownerUserId) {
      const index = state.households.findIndex((h) => h.id === householdId);
      if (index < 0) throw new Error(`households: el hogar ${householdId} no existe`);
      state.households[index] = { ...state.households[index]!, ownerUserId };
    },
  };
}

function assignmentRepository(state: MemoryState): PetAssignmentRepositoryPort {
  return {
    async listByHousehold(householdId) {
      return copy(state.assignments.filter((a) => a.householdId === householdId));
    },
    async listByPet(petId) {
      return copy(state.assignments.filter((a) => a.petId === petId));
    },
    async save(assignment) {
      state.assignments = [...state.assignments.filter((a) => !(a.petId === assignment.petId && a.householdId === assignment.householdId)), copy(assignment)];
    },
    async remove(petId, householdId) {
      state.assignments = state.assignments.filter((a) => !(a.petId === petId && a.householdId === householdId));
    },
    async deleteForHousehold(householdId) {
      state.assignments = state.assignments.filter((a) => a.householdId !== householdId);
    },
    async deleteForPet(petId) {
      state.assignments = state.assignments.filter((a) => a.petId !== petId);
    },
  };
}

function auditLogRepository(state: MemoryState): AuditLogRepositoryPort {
  return {
    async insert(entry) {
      state.auditLog.push(copy(entry));
    },
    async pseudonymizeUser(userId, hmac) {
      state.auditLog = state.auditLog.map((e) => ({
        ...e,
        executorUserId: e.executorUserId === userId ? hmac : e.executorUserId,
        entityId: e.entityId === userId ? hmac : e.entityId,
      }));
    },
    async listEvents(entityType, entityId, mutationTypes, sinceExclusive) {
      return state.auditLog
        .filter((e) => e.entityType === entityType && e.entityId === entityId && mutationTypes.includes(e.mutationType) && e.timestamp > sinceExclusive)
        .map((e) => ({ mutationType: e.mutationType, executorUserId: e.executorUserId, timestamp: e.timestamp }));
    },
    async purgeMutationTypesBefore(mutationTypes, cutoffExclusive) {
      const before = state.auditLog.length;
      state.auditLog = state.auditLog.filter((e) => !(mutationTypes.includes(e.mutationType) && e.timestamp < cutoffExclusive));
      return before - state.auditLog.length;
    },
  };
}

const constraint = (message: string): Error => Object.assign(new Error(message), { code: 'SQLITE_CONSTRAINT' });

function shareLinkRepository(state: MemoryState): ShareLinkRepositoryPort {
  const links = (): ShareLinkRecord[] => (state.shareLinks ??= []);
  const byId = (a: ShareLinkRecord, b: ShareLinkRecord) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const inScope = (scope: ShareScope, scopeId: string) => (l: ShareLinkRecord) => l.scope === scope && (scope === 'PET' ? l.petId === scopeId : l.householdId === scopeId);
  // ENM-005-E §5.5: el tope del hogar cuenta HOUSEHOLD y PETS de todos los creadores.
  const inCountScope = (scope: ShareScope, scopeId: string) => (l: ShareLinkRecord) => (scope === 'PET' ? l.scope === 'PET' && l.petId === scopeId : (l.scope === 'HOUSEHOLD' || l.scope === 'PETS') && l.householdId === scopeId);
  return {
    async lockScope() {
      // las transacciones de memoria van en serie: ya son el candado
    },
    async lockLink() {
      // las transacciones de memoria van en serie
    },
    async listPetsByHousehold(householdId, retainedSince) {
      const rows = links().filter((l) => l.scope === 'PETS' && l.householdId === householdId && !(l.expiresAt < retainedSince || (l.revokedAt !== null && l.revokedAt < retainedSince)));
      return copy(rows.sort((a, b) => (a.createdAt === b.createdAt ? (a.id < b.id ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1)));
    },
    async listActivePetsByCreator(householdId, createdByUserId, now) {
      return copy(links().filter((l) => l.scope === 'PETS' && l.householdId === householdId && l.createdByUserId === createdByUserId && l.revokedAt === null && l.expiresAt > now).sort(byId));
    },
    async insert(link) {
      const rows = links();
      const coherent =
        (link.scope === 'PET' && link.petId !== null && link.householdId === null && link.petOwnerUserIdAtCreation !== null) ||
        ((link.scope === 'HOUSEHOLD' || link.scope === 'PETS') && link.householdId !== null && link.petId === null && link.petOwnerUserIdAtCreation === null);
      if (!coherent) throw constraint('CHECK constraint failed: share_links scope');
      if (!(EXPIRY_DAYS as readonly number[]).includes(link.expiresInDays)) throw constraint('CHECK constraint failed: share_links expires_in_days');
      if (!(link.expiresAt > link.createdAt)) throw constraint('CHECK constraint failed: share_links expires_at');
      if (link.tokenHash.length !== 64) throw constraint('CHECK constraint failed: share_links token_hash');
      if (rows.some((l) => l.id === link.id || l.tokenHash === link.tokenHash)) throw constraint('UNIQUE constraint failed: share_links.token_hash');
      if (rows.some((l) => l.createdByUserId === link.createdByUserId && l.idempotencyKey === link.idempotencyKey)) throw new ShareLinkIdempotencyConflictError();
      if (!state.users.some((u) => u.id === link.createdByUserId)) throw constraint('FOREIGN KEY constraint failed');
      if (link.petId !== null && !state.pets.some((p) => p.id === link.petId)) throw constraint('FOREIGN KEY constraint failed');
      if (link.householdId !== null && !state.households.some((h) => h.id === link.householdId)) throw constraint('FOREIGN KEY constraint failed');
      state.shareLinks = [...rows, copy(link)];
    },
    async findByTokenHash(tokenHash) {
      return copy(links().find((l) => l.tokenHash === tokenHash) ?? null);
    },
    async findById(id) {
      return copy(links().find((l) => l.id === id) ?? null);
    },
    async findByIdempotencyKey(userId, idempotencyKey) {
      return copy(links().find((l) => l.createdByUserId === userId && l.idempotencyKey === idempotencyKey) ?? null);
    },
    async listByScope(scope, scopeId, retainedSince) {
      if (scope === 'PETS') return []; // los `PETS` viven en `listPetsByHousehold` (annex §5.5)
      const rows = links().filter(inScope(scope, scopeId)).filter((l) => !(l.expiresAt < retainedSince || (l.revokedAt !== null && l.revokedAt < retainedSince)));
      return copy(rows.sort((a, b) => (a.createdAt === b.createdAt ? (a.id < b.id ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1)));
    },
    async countActive(scope, scopeId, now) {
      return links().filter(inCountScope(scope, scopeId)).filter((l) => l.revokedAt === null && l.expiresAt > now).length;
    },
    async revoke(id, now) {
      const link = links().find((l) => l.id === id);
      if (link === undefined || link.revokedAt !== null || !(link.expiresAt > now)) return false;
      state.shareLinks = links().map((l) => (l.id === id ? { ...l, revokedAt: now } : l));
      return true;
    },
    async pseudonymizePetOwnerSnapshot(userId, pseudonym) {
      let changed = 0;
      state.shareLinks = links().map((l) => {
        if (l.petOwnerUserIdAtCreation !== userId) return l;
        changed += 1;
        return { ...l, petOwnerUserIdAtCreation: pseudonym };
      });
      return changed;
    },
    async purge(cutoffExclusive) {
      const before = links().length;
      state.shareLinks = links().filter((l) => !(l.expiresAt < cutoffExclusive || (l.revokedAt !== null && l.revokedAt < cutoffExclusive)));
      return before - state.shareLinks.length;
    },
    async listAll() {
      return copy([...links()].sort(byId));
    },
  };
}

const orderedByName = <T extends { readonly name: string; readonly id: string }>(pets: readonly T[]): T[] => [...pets].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

/** `share_link_pets` en memoria (ENM-005-E): descarta al leer las filas cuyo enlace o mascota ya no existen (como `ON DELETE CASCADE`). */
function shareLinkPetRepository(state: MemoryState): ShareLinkPetRepositoryPort {
  // Solo lectura (no crea la clave del estado): las filas cuyo enlace o mascota ya no existen no se ven.
  const rows = (): Array<{ shareLinkId: string; petId: string }> => (state.shareLinkPets ?? []).filter((row) => (state.shareLinks ?? []).some((l) => l.id === row.shareLinkId) && state.pets.some((p) => p.id === row.petId));
  const ownedBy = (userId: string) => (petId: string): boolean => {
    const pet = state.pets.find((p) => p.id === petId);
    return pet !== undefined && isOwnerOfPet(userId, { ownerUserId: pet.ownerUserId, coOwners: (state.coOwners ?? []).filter((c) => c.petId === petId) });
  };
  const assignedTo = (householdId: string) => (petId: string): boolean => state.assignments.some((a) => a.petId === petId && a.householdId === householdId);
  const profiles = (ids: readonly string[]) => orderedByName(copy(state.pets.filter((p) => ids.includes(p.id)).map(withLifeFields)));
  return {
    async insertMany(shareLinkId, petIds) {
      for (const petId of petIds) {
        if (rows().some((r) => r.shareLinkId === shareLinkId && r.petId === petId)) throw constraint('UNIQUE constraint failed: share_link_pets');
        if (!(state.shareLinks ?? []).some((l) => l.id === shareLinkId) || !state.pets.some((p) => p.id === petId)) throw constraint('FOREIGN KEY constraint failed');
        state.shareLinkPets = [...rows(), { shareLinkId, petId }];
      }
    },
    async listPetIds(shareLinkId) {
      return rows().filter((r) => r.shareLinkId === shareLinkId).map((r) => r.petId).sort();
    },
    async listPetIdsOfLinks(shareLinkIds) {
      const out = new Map<string, string[]>();
      for (const row of rows().filter((r) => shareLinkIds.includes(r.shareLinkId)).sort((a, b) => (a.petId < b.petId ? -1 : 1))) out.set(row.shareLinkId, [...(out.get(row.shareLinkId) ?? []), row.petId]);
      return out;
    },
    async listLinkIdsByPet(petId) {
      return rows().filter((r) => r.petId === petId).map((r) => r.shareLinkId).sort();
    },
    async deleteRow(shareLinkId, petId) {
      const before = rows();
      const after = before.filter((r) => !(r.shareLinkId === shareLinkId && r.petId === petId));
      if (after.length === before.length) return false;
      state.shareLinkPets = after;
      return true;
    },
    async resolveEligible({ userId, householdId, petIds }) {
      const mine = state.pets.map((p) => p.id).filter((id) => assignedTo(householdId)(id) && ownedBy(userId)(id));
      return { eligible: profiles(mine.filter((id) => petIds.includes(id))), hasAnyEligibleInHousehold: mine.length > 0 };
    },
    async revalidateEligible({ shareLinkId, householdId, creatorUserId }) {
      const ids = rows().filter((r) => r.shareLinkId === shareLinkId).map((r) => r.petId).filter((id) => assignedTo(householdId)(id) && ownedBy(creatorUserId)(id));
      return profiles(ids);
    },
  };
}

function shareAuditRepository(state: MemoryState): ShareLinkAuditRepositoryPort {
  const rows = (): ShareAuditRecord[] => (state.shareAudit ??= []);
  return {
    async insert(row) {
      if (!['CREATED', 'REVOKED', 'ACCESS_OK', 'ACCESS_FAILED'].includes(row.eventType)) throw constraint('CHECK constraint failed: share_link_audit event_type');
      if (row.ipHmac !== null && row.ipHmac.length !== 64) throw constraint('CHECK constraint failed: share_link_audit ip_hmac');
      if (rows().some((r) => r.id === row.id)) throw constraint('UNIQUE constraint failed: share_link_audit.id');
      state.shareAudit = [...rows(), copy(row)];
    },
    async recordFailure(id, ipHmac, windowStart) {
      const existing = rows().find((r) => r.eventType === 'ACCESS_FAILED' && r.ipHmac === ipHmac && r.occurredAt === windowStart);
      if (existing !== undefined) {
        state.shareAudit = rows().map((r) => (r === existing ? { ...r, failCount: r.failCount + 1 } : r));
        return;
      }
      state.shareAudit = [...rows(), { id, shareLinkId: null, eventType: 'ACCESS_FAILED', occurredAt: windowStart, actorUserId: null, ipHmac, failCount: 1 }];
    },
    async clearActor(userId) {
      state.shareAudit = rows().map((r) => (r.actorUserId === userId ? { ...r, actorUserId: null } : r));
    },
    async purge({ withoutIpBefore, withIpBefore }) {
      const before = rows().length;
      state.shareAudit = rows().filter((r) => !(r.ipHmac === null ? r.occurredAt < withoutIpBefore : r.occurredAt < withIpBefore));
      return before - state.shareAudit.length;
    },
    async listAll() {
      return copy([...rows()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
    },
  };
}

/** `auth_identities` (feature 008, REQ-SSO8-001): único por (provider, sub); el usuario debe existir (clave foránea). */
function authIdentityRepository(state: MemoryState): AuthIdentityRepositoryPort {
  const all = (): AuthIdentityRecord[] => (state.authIdentities ??= []);
  return {
    async findByEmail(normalizedEmail) {
      return copy(all().find((i) => i.email !== undefined && i.email.toLowerCase() === normalizedEmail.toLowerCase()) ?? null);
    },
    async findBySubject(provider, providerSubject) {
      return copy(all().find((i) => i.provider === provider && i.providerSubject === providerSubject) ?? null);
    },
    async listByUser(userId) {
      return copy(all().filter((i) => i.userId === userId));
    },
    async insertIfAbsent(identity) {
      if (!state.users.some((u) => u.id === identity.userId)) throw new Error('auth_identities: el usuario no existe');
      if (identity.providerSubject === '') throw new Error('auth_identities: provider_subject vacío');
      if (all().some((i) => i.provider === identity.provider && i.providerSubject === identity.providerSubject)) return false;
      if (identity.email !== undefined && all().some((i) => i.email?.toLowerCase() === identity.email?.toLowerCase())) throw Object.assign(new Error("UNIQUE constraint failed: index 'auth_identities_email_unique'"), { code: 'SQLITE_CONSTRAINT_UNIQUE' }); // 023
      all().push(copy(identity));
      return true;
    },
    async deleteByUserAndProvider(userId, provider) {
      const before = all().length;
      state.authIdentities = all().filter((i) => !(i.userId === userId && i.provider === provider));
      return before - state.authIdentities.length;
    },
  };
}

/** Forma coherente de una fila de `oauth_flow_states` (los CHECK de la migración 0017/0013). */
function isCoherentFlow(f: OAuthFlowStateRecord): boolean {
  // 009 (0018): `pendingSubject` solo puede llevar valor en DELETE (marca de la prueba de titularidad).
  const authorization = f.phase === 'AUTHORIZATION' && f.state !== null && f.nonce !== null && f.codeVerifier !== null && (f.pendingSubject === null || f.intent === 'DELETE' || f.intent === 'CREATE_PASSWORD') && f.pendingEmail === null;
  const username = f.phase === 'USERNAME' && f.intent === 'LOGIN' && f.state === null && f.nonce === null && f.codeVerifier === null && f.pendingSubject !== null && f.pendingEmail !== null;
  const bound = f.intent === 'LINK' || f.intent === 'DELETE' || f.intent === 'CREATE_PASSWORD';
  const originOk = bound === (f.originSessionHash !== null) && (f.originSessionHash === null || f.originSessionHash.length === 64);
  return f.tokenHash.length === 64 && f.expiresAt > f.createdAt && (authorization || username) && bound === (f.userId !== null) && originOk;
}

/** `oauth_flow_states` (feature 008, REQ-SSO8-004): un solo uso por compare-and-set, vence a los 900 s. */
function oauthFlowRepository(state: MemoryState): OAuthFlowStateRepositoryPort {
  const all = (): OAuthFlowStateRecord[] => (state.oauthFlows ??= []);
  return {
    async insert(record) {
      if (!isCoherentFlow(record)) throw new Error('oauth_flow_states: fila incoherente');
      if (record.userId !== null && !state.users.some((u) => u.id === record.userId)) throw new Error('oauth_flow_states: el usuario no existe');
      if (all().some((f) => f.tokenHash === record.tokenHash)) throw new Error('oauth_flow_states: identificador duplicado');
      all().push(copy(record));
    },
    async findByTokenHash(tokenHash) {
      return copy(all().find((f) => f.tokenHash === tokenHash) ?? null);
    },
    async consume(tokenHash, nowIsoTimestamp, expectedPhase) {
      const index = all().findIndex((f) => f.tokenHash === tokenHash && f.phase === expectedPhase && f.consumedAt === null && f.expiresAt > nowIsoTimestamp);
      if (index < 0) return null;
      all()[index] = { ...all()[index]!, consumedAt: nowIsoTimestamp };
      return copy(all()[index]!);
    },
    async purgeExpired(nowIsoTimestamp) {
      const before = all().length;
      state.oauthFlows = all().filter((f) => f.expiresAt > nowIsoTimestamp);
      return before - state.oauthFlows.length;
    },
    async findDeletionProof(userId, originSessionHash, nowIsoTimestamp, intent = 'DELETE') {
      const proofs = all()
        .filter((f) => f.intent === intent && f.userId === userId && f.originSessionHash === originSessionHash && f.consumedAt !== null && f.pendingSubject !== null && f.expiresAt > nowIsoTimestamp)
        .sort((a, b) => (b.consumedAt! < a.consumedAt! ? -1 : b.consumedAt! > a.consumedAt! ? 1 : a.tokenHash < b.tokenHash ? -1 : 1));
      return copy(proofs[0] ?? null);
    },
    async markDeletionProof(tokenHash, verifiedSubject, intent = 'DELETE') {
      const index = all().findIndex((f) => f.tokenHash === tokenHash && f.intent === intent && f.consumedAt !== null && f.pendingSubject === null);
      if (index < 0) return false;
      all()[index] = { ...all()[index]!, pendingSubject: verifiedSubject };
      return true;
    },
    async consumeDeletionProof(tokenHash, nowIsoTimestamp, intent = 'DELETE') {
      const index = all().findIndex((f) => f.tokenHash === tokenHash && f.intent === intent && f.consumedAt !== null && f.pendingSubject !== null && f.expiresAt > nowIsoTimestamp);
      if (index < 0) return false;
      all().splice(index, 1);
      return true;
    },
    async deleteProofsByUser(userId) {
      const before = all().length;
      state.oauthFlows = all().filter((f) => !(f.userId === userId && (f.intent === 'DELETE' || f.intent === 'CREATE_PASSWORD')));
      return before - state.oauthFlows.length;
    },
  };
}

/** `admin_identities` (feature 009, REQ-ADM9-003): única por (provider, sub) y por correo; sin relación con `users`. */
function adminIdentityRepository(state: MemoryState): AdminIdentityRepositoryPort {
  const all = (): AdminIdentityRecord[] => (state.adminIdentities ??= []);
  return {
    async findById(adminId) {
      return copy(all().find((i) => i.adminId === adminId) ?? null);
    },
    async findBySubject(provider, providerSubject) {
      return copy(all().find((i) => i.provider === provider && i.providerSubject === providerSubject) ?? null);
    },
    async findPersonId(adminId) {
      return all().find((i) => i.adminId === adminId)?.personId ?? null;
    },
    async findByEmail(email) {
      return copy(all().find((i) => i.email === email) ?? null);
    },
    async insertIfAbsent(identity) {
      if (identity.adminId.length !== 36 || identity.providerSubject === '' || identity.email.length < 3 || identity.email !== identity.email.toLowerCase()) throw new Error('admin_identities: fila incoherente');
      if (all().some((i) => i.adminId === identity.adminId || (i.provider === identity.provider && i.providerSubject === identity.providerSubject) || i.email === identity.email)) return false;
      all().push(copy(identity));
      return true;
    },
    async deleteById(adminId) {
      const before = all().length;
      state.adminIdentities = all().filter((i) => i.adminId !== adminId);
      // ON DELETE CASCADE de admin_sessions.
      state.adminSessions = (state.adminSessions ?? []).filter((session) => session.adminId !== adminId);
      return state.adminIdentities.length < before;
    },
    async anonymizeIdentity(adminId) {
      const index = all().findIndex((i) => i.adminId === adminId);
      if (index < 0) return false;
      const current = all()[index]!;
      all()[index] = { ...current, email: `anon-${adminId}@anonimizado.invalid`, providerSubject: `anon-${adminId}` };
      state.adminSessions = (state.adminSessions ?? []).filter((session) => session.adminId !== adminId);
      return true;
    },
    async listAnonymizedWithPersonId() {
      return all()
        .filter((i) => (i.personId ?? null) !== null && i.email === `anon-${i.adminId}@anonimizado.invalid`)
        .map((i) => i.adminId)
        .sort();
    },
    async clearPersonId(adminId) {
      const index = all().findIndex((i) => i.adminId === adminId && (i.personId ?? null) !== null);
      if (index < 0) return false;
      all()[index] = { ...all()[index]!, personId: null };
      return true;
    },
    async listAll(limit) {
      return [...all()].sort((a, b) => (a.createdAt === b.createdAt ? (a.adminId < b.adminId ? -1 : 1) : a.createdAt < b.createdAt ? -1 : 1)).slice(0, limit).map((i) => copy(i));
    },
    async setPersonId(adminId, personId) {
      const index = all().findIndex((i) => i.adminId === adminId);
      if (index < 0) return false;
      all()[index] = { ...all()[index]!, personId };
      return true;
    },
  };
}

/** `admin_sessions` (feature 009, REQ-ADM9-002): solo el hash; revocación por compare-and-set; la actividad no se renueva si está revocada. */
function adminSessionRepository(state: MemoryState): AdminSessionRepositoryPort {
  const all = (): AdminSessionRecord[] => (state.adminSessions ??= []);
  return {
    async insert(record) {
      if (record.tokenHash.length !== 64) throw new Error('admin_sessions: hash incoherente');
      if (!(state.adminIdentities ?? []).some((i) => i.adminId === record.adminId)) throw new Error('admin_sessions: la identidad no existe');
      if (all().some((s) => s.tokenHash === record.tokenHash)) throw new Error('admin_sessions: identificador duplicado');
      all().push(copy(record));
    },
    async findByTokenHash(tokenHash) {
      return copy(all().find((s) => s.tokenHash === tokenHash) ?? null);
    },
    async touch(tokenHash, lastActivityAt) {
      const index = all().findIndex((s) => s.tokenHash === tokenHash && s.revokedAt === null);
      if (index >= 0) all()[index] = { ...all()[index]!, lastActivityAt };
    },
    async revoke(tokenHash, revokedAt) {
      const index = all().findIndex((s) => s.tokenHash === tokenHash && s.revokedAt === null);
      if (index < 0) return false;
      all()[index] = { ...all()[index]!, revokedAt };
      return true;
    },
    async purgeCreatedBefore(cutoff) {
      const before = all().length;
      state.adminSessions = all().filter((s) => s.createdAt > cutoff);
      return before - state.adminSessions.length;
    },
    async deleteByAdminId(adminId) {
      const before = all().length;
      state.adminSessions = all().filter((s) => s.adminId !== adminId);
      return before - state.adminSessions.length;
    },
    async revokeOthers(adminId, keepTokenHash, revokedAt) {
      let changed = 0;
      state.adminSessions = all().map((s) => {
        if (s.adminId !== adminId || s.revokedAt !== null || s.tokenHash === keepTokenHash) return s;
        changed += 1;
        return { ...s, revokedAt };
      });
      return changed;
    },
  };
}

/** `admin_credentials`, sus sesiones e intentos (feature 021, Bloque O): paridad con SQLite/PostgreSQL; único por `admin_id` y por usuario en minúsculas; escrituras compare-and-set. */
function memoryAdminCredentialRepository(state: MemoryState): AdminCredentialRepositoryPort {
  const rows = (): AdminCredentialRecord[] => (state.adminCredentials ??= []);
  const sessions = (): AdminSessionRecord[] => (state.adminCredentialSessions ??= []);
  const attempts = (): Array<{ usernameLower: string; failedAt: string }> => (state.adminCredentialAttempts ??= []);
  return {
    async insertIfAbsent(record) {
      if (rows().some((r) => r.adminId === record.adminId || r.usernameLower === record.usernameLower)) return false;
      rows().push(copy(record));
      return true;
    },
    async findByUsernameLower(usernameLower) {
      return copy(rows().find((r) => r.usernameLower === usernameLower) ?? null);
    },
    async findByAdminId(adminId) {
      return copy(rows().find((r) => r.adminId === adminId) ?? null);
    },
    async list(limit) {
      return copy([...rows()].sort((a, b) => (a.createdAt === b.createdAt ? a.adminId.localeCompare(b.adminId) : a.createdAt.localeCompare(b.createdAt))).slice(0, limit));
    },
    async findPersonId(adminId) {
      return rows().find((r) => r.adminId === adminId)?.personId ?? null;
    },
    async replacePassword(adminId, expectedHash, next) {
      const index = rows().findIndex((r) => r.adminId === adminId && r.passwordHash === expectedHash);
      if (index < 0) return false;
      rows()[index] = { ...rows()[index]!, passwordHash: next.passwordHash, mustChangePassword: next.mustChangePassword, passwordChangedAt: next.passwordChangedAt, updatedAt: next.updatedAt };
      return true;
    },
    async setStatus(adminId, status, updatedAt) {
      const index = rows().findIndex((r) => r.adminId === adminId);
      if (index < 0) return false;
      rows()[index] = { ...rows()[index]!, status, updatedAt };
      return true;
    },
    async anonymizeDisabledBefore(disabledBefore, now, onlyAdminId, excludeAdminIds) {
      const retired: Array<{ adminId: string; formerUsernameLower: string }> = [];
      rows().forEach((row, index) => {
        if (onlyAdminId !== undefined && row.adminId !== onlyAdminId) return;
        if (excludeAdminIds?.includes(row.adminId) === true) return;
        if (row.status !== 'DISABLED' || row.updatedAt >= disabledBefore || row.passwordHash === NO_PASSWORD_SENTINEL) return;
        const alias = `retirado-${row.adminId}`;
        retired.push({ adminId: row.adminId, formerUsernameLower: row.usernameLower });
        rows()[index] = { ...row, username: alias, usernameLower: alias, passwordHash: NO_PASSWORD_SENTINEL, personId: null, updatedAt: now };
      });
      return retired;
    },
    async insertSession(record) {
      if (record.tokenHash.length !== 64) throw new Error('admin_credential_sessions: hash incoherente');
      if (sessions().some((s) => s.tokenHash === record.tokenHash)) throw new Error('admin_credential_sessions: identificador duplicado');
      sessions().push(copy(record));
    },
    async findSessionByTokenHash(tokenHash) {
      return copy(sessions().find((s) => s.tokenHash === tokenHash) ?? null);
    },
    async touchSession(tokenHash, lastActivityAt) {
      const index = sessions().findIndex((s) => s.tokenHash === tokenHash && s.revokedAt === null);
      if (index >= 0) sessions()[index] = { ...sessions()[index]!, lastActivityAt };
    },
    async revokeSession(tokenHash, revokedAt) {
      const index = sessions().findIndex((s) => s.tokenHash === tokenHash && s.revokedAt === null);
      if (index < 0) return false;
      sessions()[index] = { ...sessions()[index]!, revokedAt };
      return true;
    },
    async revokeOtherSessions(adminId, keepTokenHash, revokedAt) {
      let changed = 0;
      state.adminCredentialSessions = sessions().map((s) => {
        if (s.adminId !== adminId || s.revokedAt !== null || s.tokenHash === keepTokenHash) return s;
        changed += 1;
        return { ...s, revokedAt };
      });
      return changed;
    },
    async purgeSessionsCreatedBefore(cutoff) {
      const before = sessions().length;
      state.adminCredentialSessions = sessions().filter((s) => s.createdAt > cutoff);
      return before - state.adminCredentialSessions.length;
    },
    async deleteSessionsByAdminId(adminId) {
      const before = sessions().length;
      state.adminCredentialSessions = sessions().filter((s) => s.adminId !== adminId);
      return before - state.adminCredentialSessions.length;
    },
    async listFailures(usernameLower) {
      return attempts().filter((a) => a.usernameLower === usernameLower).map((a) => a.failedAt).sort();
    },
    async replaceFailures(usernameLower, next) {
      state.adminCredentialAttempts = [...attempts().filter((a) => a.usernameLower !== usernameLower), ...next.map((failedAt) => ({ usernameLower, failedAt }))];
    },
    async purgeFailuresBefore(cutoff) {
      const before = attempts().length;
      state.adminCredentialAttempts = attempts().filter((a) => a.failedAt >= cutoff);
      return before - state.adminCredentialAttempts.length;
    },
  };
}

/** `admin_profiles` (feature 021, Bloque I-bis): una fila por administrador; `replace` es compare-and-set por `version` y la sube en uno. */
function memoryAdminProfileRepository(state: MemoryState): AdminProfileRepositoryPort {
  const rows = (): AdminProfileRecord[] => (state.adminProfiles ??= []);
  const find = async (adminId: string): Promise<AdminProfileRecord | null> => copy(rows().find((r) => r.adminId === adminId) ?? null);
  return {
    find,
    findForUpdate: find,
    async insertIfAbsent(record) {
      if (rows().some((r) => r.adminId === record.adminId)) return false;
      rows().push(copy(record));
      return true;
    },
    async deleteByAdminId(adminId) {
      const index = rows().findIndex((r) => r.adminId === adminId);
      if (index < 0) return false;
      rows().splice(index, 1);
      return true;
    },
    async replace(next, expectedVersion) {
      const index = rows().findIndex((r) => r.adminId === next.adminId && r.version === expectedVersion);
      if (index < 0) return false;
      rows()[index] = { ...copy(next), version: expectedVersion + 1 };
      return true;
    },
  };
}

/** `admin_notification_reads` (feature 021, Bloque P): PK `(adminId, eventKey)`; `markRead` es idempotente (la primera lectura gana) y el listado sigue el orden de SQL (evento mas reciente primero, desempate por clave). */
function memoryAdminNotificationReadRepository(state: MemoryState): AdminNotificationReadRepositoryPort {
  const rows = (): NonNullable<MemoryState['adminNotificationReads']> => (state.adminNotificationReads ??= []);
  return {
    async listReadKeys(adminId, sinceEventCreatedAt, limit) {
      return rows()
        .filter((r) => r.adminId === adminId && r.eventCreatedAt >= sinceEventCreatedAt)
        .sort((a, b) => (a.eventCreatedAt === b.eventCreatedAt ? (a.eventKey < b.eventKey ? -1 : a.eventKey > b.eventKey ? 1 : 0) : a.eventCreatedAt < b.eventCreatedAt ? 1 : -1))
        .slice(0, limit)
        .map((r) => r.eventKey);
    },
    async markRead(adminId, events, readAt) {
      let marked = 0;
      for (const event of events) {
        if (rows().some((r) => r.adminId === adminId && r.eventKey === event.key)) continue;
        rows().push({ adminId, eventKey: event.key, eventCreatedAt: event.createdAt, readAt });
        marked += 1;
      }
      return marked;
    },
    async purgeEventsCreatedBefore(cutoff, limit) {
      const doomed = rows().filter((r) => r.eventCreatedAt < cutoff).slice(0, limit);
      state.adminNotificationReads = rows().filter((r) => !doomed.includes(r));
      return doomed.length;
    },
    async deleteByAdminId(adminId) {
      const before = rows().length;
      state.adminNotificationReads = rows().filter((r) => r.adminId !== adminId);
      return before - rows().length;
    },
  };
}

/**
 * `admin_delegates` (feature 011): paridad con SQLite/PostgreSQL. Único por correo solo entre filas vivas (`ACTIVE` | `INVITED`, ORA-1 b) y por `(provider, sub)` solo entre `ACTIVE`; todas las
 * escrituras son compare-and-set sobre el estado leído. La unidad de trabajo de memoria serializa por cola, de modo que `lockForGuard` no hace nada.
 */
function adminDelegateRepository(state: MemoryState): AdminDelegateRepositoryPort {
  const all = (): AdminDelegateRecord[] => (state.adminDelegates ??= []);
  const live = (record: Pick<AdminDelegateRecord, 'status'>): boolean => record.status === 'ACTIVE' || record.status === 'INVITED';
  const coherent = (r: AdminDelegateRecord): boolean =>
    r.adminId.length === 36 &&
    r.email.length >= 3 &&
    r.email === r.email.toLowerCase() &&
    ['SUPER_ADMIN', 'OPERATOR', 'SUPPORT'].includes(r.role) &&
    ['INVITED', 'ACTIVE', 'DISABLED'].includes(r.status) &&
    (r.provider === null) === (r.providerSubject === null);
  const conflicts = (candidate: AdminDelegateRecord, ignoreId: string | null): boolean =>
    all().some(
      (other) =>
        other.adminId !== ignoreId &&
        (other.adminId === candidate.adminId ||
          (live(other) && live(candidate) && other.email === candidate.email) ||
          (other.status === 'ACTIVE' && candidate.status === 'ACTIVE' && other.provider === candidate.provider && other.providerSubject === candidate.providerSubject)),
    );
  const ordered = (): AdminDelegateRecord[] => [...all()].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.adminId < b.adminId ? -1 : a.adminId > b.adminId ? 1 : 0));
  return {
    async lockForGuard() {},
    async findById(adminId) {
      return copy(all().find((d) => d.adminId === adminId) ?? null);
    },
    async findLiveByEmail(email) {
      return copy(all().find((d) => live(d) && d.email === email) ?? null);
    },
    async list(limit) {
      return copy(ordered().slice(0, limit));
    },
    async countRows() {
      return all().length;
    },
    async countOccupied(now, excludeAdminId) {
      return all().filter((d) => d.adminId !== excludeAdminId && (d.status === 'ACTIVE' || (d.status === 'INVITED' && d.invitedExpiresAt !== null && d.invitedExpiresAt >= now))).length;
    },
    async countActiveSuperAdmins(excludeEmails, excludeAdminId) {
      return all().filter((d) => d.adminId !== excludeAdminId && d.status === 'ACTIVE' && d.role === 'SUPER_ADMIN' && !excludeEmails.includes(d.email)).length;
    },
    async insert(record) {
      if (!coherent(record) || conflicts(record, null)) return false;
      all().push(copy(record));
      return true;
    },
    async replace(next, expected) {
      const index = all().findIndex((d) => d.adminId === expected.adminId && d.status === expected.status && d.role === expected.role && d.updatedAt === expected.updatedAt && d.providerSubject === expected.providerSubject);
      if (index < 0 || !coherent(next) || conflicts(next, expected.adminId)) return false;
      all()[index] = copy(next);
      return true;
    },
    async anchor(adminId, provider, providerSubject, now) {
      const index = all().findIndex((d) => d.adminId === adminId && d.status === 'INVITED' && d.providerSubject === null && d.invitedExpiresAt !== null && d.invitedExpiresAt >= now);
      if (index < 0) return false;
      const next: AdminDelegateRecord = { ...all()[index]!, status: 'ACTIVE', provider, providerSubject, anchoredAt: now, invitedExpiresAt: null, updatedAt: now };
      if (conflicts(next, adminId)) return false;
      all()[index] = next;
      return true;
    },
    async purgeExpiredInvitations(invitedBefore) {
      const before = all().length;
      state.adminDelegates = all().filter((d) => !(d.status === 'INVITED' && d.invitedAt !== null && d.invitedAt < invitedBefore));
      return before - state.adminDelegates.length;
    },
    async anonymizeDisabledBefore(disabledBefore) {
      const done: string[] = [];
      state.adminDelegates = all().map((d) => {
        const marker = `anon-${d.adminId}@anonimizado.invalid`;
        if (d.status !== 'DISABLED' || d.disabledAt === null || !(d.disabledAt < disabledBefore) || (d.email === marker && d.providerSubject === null)) return d;
        done.push(d.adminId);
        return { ...d, email: marker, provider: null, providerSubject: null };
      });
      return done;
    },
  };
}

/** `admin_oauth_flow_states` (feature 009, REQ-ADM9-006): un solo uso por compare-and-set, vence a los 900 s. */
function adminFlowRepository(state: MemoryState): AdminFlowStateRepositoryPort {
  const all = (): AdminFlowStateRecord[] => (state.adminFlows ??= []);
  return {
    async insert(record) {
      if (record.tokenHash.length !== 64 || record.state === '' || record.nonce === '' || record.codeVerifier === '' || !(record.expiresAt > record.createdAt)) throw new Error('admin_oauth_flow_states: fila incoherente');
      if (all().some((f) => f.tokenHash === record.tokenHash)) throw new Error('admin_oauth_flow_states: identificador duplicado');
      all().push(copy(record));
    },
    async consume(tokenHash, nowIsoTimestamp) {
      const index = all().findIndex((f) => f.tokenHash === tokenHash && f.consumedAt === null && f.expiresAt > nowIsoTimestamp);
      if (index < 0) return null;
      all()[index] = { ...all()[index]!, consumedAt: nowIsoTimestamp };
      return copy(all()[index]!);
    },
    async purgeExpired(nowIsoTimestamp) {
      const before = all().length;
      state.adminFlows = all().filter((f) => f.expiresAt > nowIsoTimestamp);
      return before - state.adminFlows.length;
    },
  };
}

/** `admin_audit_entries` (feature 009, REQ-ADM9-004): auditoría propia, sin relación con `users` ni con la identidad. */
function adminAuditRepository(state: MemoryState): AdminAuditRepositoryPort {
  const all = (): AdminAuditRecord[] => (state.adminAudit ??= []);
  return {
    async insert(record) {
      if (record.id.length !== 36 || record.adminId.length !== 36 || record.action.length < 1 || record.action.length > 64) throw new Error('admin_audit_entries: fila incoherente');
      if (all().some((r) => r.id === record.id)) throw new Error('admin_audit_entries: identificador duplicado');
      if (record.metadata != null && (record.metadata.length < 2 || record.metadata.length > 4096)) throw new Error('admin_audit_entries: metadata incoherente');
      all().push(copy(record.metadata == null ? { id: record.id, adminId: record.adminId, action: record.action, objectRef: record.objectRef, occurredAt: record.occurredAt } : record));
    },
    async listByAdmin(adminId) {
      return copy(all().filter((r) => r.adminId === adminId).sort((a, b) => (a.occurredAt < b.occurredAt ? -1 : a.occurredAt > b.occurredAt ? 1 : a.id < b.id ? -1 : 1)));
    },
  };
}

/**
 * Decision de aprobacion en memoria (T1247). Todo el JavaScript de una transicion corre sin cesion, asi que comprobar y fijar en un solo paso es atomico (paridad con el
 * `UPDATE ... WHERE account_status = 'PENDING'` de SQLite y PostgreSQL). La decision (`decidedAt`, `decidedBy`) queda en `state.userDecisions`.
 */
function registrationRepository(state: MemoryState): RegistrationDecisionRepositoryPort {
  const recent = (createdAfter: string): UserAccount[] => state.users.filter((u) => u.accountStatus === 'PENDING' && u.createdAt > createdAfter);
  const byAge = (a: UserAccount, b: UserAccount): number => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1);
  return {
    async countPending(createdAfter) {
      return recent(createdAfter).length;
    },
    async listPending(createdAfter, limit, after) {
      return recent(createdAfter)
        .sort(byAge)
        .filter((u) => after === null || u.createdAt > after.requestedAt || (u.createdAt === after.requestedAt && u.id > after.registrationId))
        .slice(0, limit)
        .map((u) => ({ registrationId: u.id, username: u.username, requestedAt: u.createdAt, method: u.passwordHash === NO_PASSWORD_SENTINEL ? ('GOOGLE' as const) : ('PASSWORD' as const) }));
    },
    async decide(registrationId, to, decidedBy, decidedAt, createdAfter) {
      const index = state.users.findIndex((u) => u.id === registrationId && u.accountStatus === 'PENDING' && u.createdAt > createdAfter);
      if (index < 0) return false;
      state.users[index] = { ...state.users[index]!, accountStatus: to };
      (state.userDecisions ??= {})[registrationId] = { decidedAt, decidedBy };
      return true;
    },
  };
}

/** Edicion de parametros en memoria (T1264): comprobar y fijar en un solo paso sin cesion es atomico (paridad con el compare-and-set de SQLite y PostgreSQL). */
function adminParameterRepository(state: MemoryState): AdminParameterRepositoryPort {
  const rows = (): Record<string, { value: string; description: string; updatedAt: string }> => (state.platformParameters ??= {});
  return {
    async find(key) {
      const row = rows()[key];
      return row === undefined ? null : { value: row.value, updatedAt: row.updatedAt };
    },
    async compareAndSet(key, description, next, expected) {
      const current = rows()[key];
      if (expected === null) {
        if (current !== undefined) return false;
      } else if (current === undefined || current.value !== expected.value || current.updatedAt !== expected.updatedAt) return false;
      rows()[key] = { value: next.value, description: current?.description ?? description, updatedAt: next.updatedAt };
      return true;
    },
    async lastEditor(action, key) {
      const entries = (state.adminAudit ??= []).filter((r) => r.action === action && r.objectRef === key);
      return entries.length === 0 ? null : entries.reduce((a, b) => (b.occurredAt >= a.occurredAt ? b : a)).adminId;
    },
    async listAdminAccountUserIds(subjects, emails) {
      const wanted = new Set(emails.map((e) => e.toLowerCase()));
      const linked = new Set((state.authIdentities ?? []).filter((i) => i.provider === 'GOOGLE' && subjects.includes(i.providerSubject)).map((i) => i.userId));
      return state.users.filter((u) => linked.has(u.id) || (u.emailVerifiedAt !== undefined && u.email !== null && wanted.has(u.email.toLowerCase()))).map((u) => u.id);
    },
    async resetAdminAccountsSceneQuota(subjects, emails, resetAt) {
      const wanted = new Set(emails.map((e) => e.toLowerCase()));
      const linked = new Set((state.authIdentities ?? []).filter((i) => i.provider === 'GOOGLE' && subjects.includes(i.providerSubject)).map((i) => i.userId));
      const ids = new Set(state.users.filter((u) => linked.has(u.id) || (u.emailVerifiedAt !== undefined && u.email !== null && wanted.has(u.email.toLowerCase()))).map((u) => u.id));
      const ownedHouseholds = new Set(state.households.filter((h) => ids.has(h.ownerUserId)).map((h) => h.id));
      const inScope = (s: { ownerUserId: string | null; householdId: string | null }): boolean => (s.ownerUserId !== null && ids.has(s.ownerUserId)) || (s.householdId !== null && ownedHouseholds.has(s.householdId));
      const sceneIds = new Set((state.scenes ?? []).filter(inScope).map((s) => s.id));
      state.scenes = (state.scenes ?? []).map((s) => {
        if (!inScope(s)) return s;
        const cleared = s.runState === 'failed' ? { runState: null, currentAttemptId: null, leaseExpiresAt: null } : {};
        return { ...s, ...cleared, consumedGenerations: 0 };
      });
      state.sceneQuotaCarry = (state.sceneQuotaCarry ?? []).filter((c) => !ids.has(c.ownerUserId));
      // D9-31: marcas de reinicio por escena y por actor; scene_attempts NO se reescribe.
      state.sceneLimitResets = { ...(state.sceneLimitResets ?? {}), ...Object.fromEntries([...sceneIds].map((id) => [id, resetAt])) };
      state.actorLimitResets = { ...(state.actorLimitResets ?? {}), ...Object.fromEntries([...ids].map((id) => [id, resetAt])) };
      return { accountsReset: ids.size };
    },
    async listSceneSpendAttempts(window) {
      return (state.sceneAttempts ?? []).filter((a) => a.quotaWindow === window).map((a) => ({ providerModel: a.providerModel ?? null, providerLocation: a.providerLocation ?? null, providerCallStartedAt: a.providerCallStartedAt }));
    },
    async listSceneSpendCosts(window) {
      return (state.sceneAttempts ?? []).filter((a) => a.quotaWindow === window).map((a) => ({ providerModel: a.providerModel ?? null, providerCallStartedAt: a.providerCallStartedAt, providerCostMicroUsd: a.providerCostMicroUsd ?? null }));
    },
  };
}

/** `about_content` en memoria (T1430): singleton con compare-and-set (comprobar y fijar sin cesión es atómico; paridad con SQLite y PostgreSQL). */
function aboutContentRepository(state: MemoryState): AboutContentRepositoryPort {
  return {
    async get() {
      return state.aboutContent == null ? null : copy(state.aboutContent);
    },
    async replace(next, expectedVersion) {
      const current = state.aboutContent ?? null;
      if ((current?.version ?? 0) !== expectedVersion) return null;
      const written: AboutContentRecord = { ...next, version: expectedVersion + 1 };
      state.aboutContent = written;
      return copy(written);
    },
  };
}

function repositoriesOver(state: MemoryState): RepositorySet {
  return {
    users: userRepository(state),
    sessions: sessionRepository(state),
    loginAttempts: loginAttemptRepository(state),
    pets: petRepository(state),
    records: recordRepository(state),
    households: householdRepository(state),
    confirmationTokens: confirmationTokenRepository(state),
    rateLimits: rateLimitRepository(state),
    invitations: invitationRepository(state),
    assignments: assignmentRepository(state),
    media: mediaRepository(state),
    mediaQueue: mediaQueueRepository(state),
    auditLog: auditLogRepository(state),
    shareLinks: shareLinkRepository(state),
    shareAudit: shareAuditRepository(state),
    shareLinkPets: shareLinkPetRepository(state),
    scenes: memorySceneRepository(state),
    sceneConsents: memorySceneConsentRepository(state),
    sceneEmailQuota: memorySceneEmailQuotaRepository(state),
    userExistenceTrace: memoryUserExistenceTraceRepository(state),
    adminQuotaResetLog: memoryAdminQuotaResetLogRepository(state),
    registrationSummaryState: memoryRegistrationSummaryStateRepository(state),
    usageCounters: memoryUsageCounterRepository(state),
    userActivity: memoryUserActivityRepository(state),
    aiUsage: memoryAiUsageRepository(state),
    aiConsents: memoryAiConsentRepository(state),
    aiAssistantTurns: memoryAiAssistantTurnRepository(state),
    suggestionGroups: memorySuggestionGroupRepository(state),
    suggestions: memorySuggestionRepository(state),
    suggestionOperators: memorySuggestionOperatorRepository(state),
    authIdentities: authIdentityRepository(state),
    oauthFlows: oauthFlowRepository(state),
    adminIdentities: adminIdentityRepository(state),
    adminSessions: adminSessionRepository(state),
    adminFlows: adminFlowRepository(state),
    adminAudit: adminAuditRepository(state),
    adminDelegates: adminDelegateRepository(state),
    adminCredentials: memoryAdminCredentialRepository(state),
    adminProfiles: memoryAdminProfileRepository(state),
    adminNotificationReads: memoryAdminNotificationReadRepository(state),
    registrations: registrationRepository(state),
    adminParameters: adminParameterRepository(state),
    aboutContent: aboutContentRepository(state),
    coOwners: memoryCoOwnerRepository(state),
    coOwnerUnresolved: memoryCoOwnerUnresolvedRepository(state),
    ownerRequests: memoryOwnerRequestRepository(state),
    ipRateEvents: memoryIpRateEventRepository(state),
    disputeEvidence: memoryDisputeEvidenceRepository(state),
    careRoutines: memoryCareRoutineRepository(state),
    careLog: memoryCareLogRepository(state),
    caregiverAccess: memoryCaregiverAccessRepository(state),
    careLinks: memoryCareLinkRepository(state),
    careLinkOptIns: memoryCareLinkRoutineOptInRepository(state),
    careLinkAudit: memoryCareLinkAuditRepository(state),
    promoVisits: memoryPromoVisitRepository(state),
    emergencyCards: memoryEmergencyCardRepository(state),
    emergencyConsents: memoryEmergencyConsentRepository(state),
    finderContacts: memoryFinderContactRepository(state),
    careActionPhotos: memoryCareActionPhotoRepository(state),
    notifications: memoryNotificationRepository(state),
    emailInvitations: memoryEmailInvitationRepository(state),
    emailVerifications: memoryEmailVerificationRepository(state),
    passwordResets: memoryPasswordResetRepository(state),
    notificationEmail: memoryNotificationEmailRepository(state),
    emailSubscriptions: memoryEmailSubscriptionRepository(state),
    emailSuppressions: memoryEmailSuppressionRepository(state),
  };
}

/** @implements INV-ARCH-005 */
export class InMemoryUnitOfWork implements UnitOfWorkPort {
  private state: MemoryState;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    initialState: MemoryState = emptyMemoryState(),
    private readonly options: InMemoryUnitOfWorkOptions = {},
  ) {
    this.state = copy(initialState);
  }

  runInTransaction<T>(work: (repositories: RepositorySet) => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      const draft = copy(this.state);
      this.options.faultInjector?.beginTransaction();
      const repositories = repositoriesOver(draft);
      const result = await work(this.options.faultInjector?.wrap(repositories) ?? repositories);
      this.options.beforeCommit?.();
      this.state = draft;
      return result;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  /** Lectura sobre una copia que se descarta: nada de lo escrito dentro llega al estado (feature 005, REQ-VET-006). */
  runReadOnly<T>(work: (repositories: RepositorySet) => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => work(repositoriesOver(copy(this.state))));
    this.queue = run.catch(() => undefined);
    return run;
  }

  /** Copia del estado confirmado (para pruebas). */
  snapshot(): MemoryState {
    return copy(this.state);
  }
}
