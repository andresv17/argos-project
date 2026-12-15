/**
 * Casos de uso que sirve la API, construidos una vez con las dependencias de aplicación.
 *
 * @implements INV-ARCH-004
 */

import { GetUsageStatsUseCase } from '../../../application/use-cases/admin-usage-stats-use-cases.ts';
import { SendNovedadesNoticeUseCase } from '../../../application/use-cases/novedades-notice.ts';
import { ResetAdministratorsQuotaUseCase } from '../../../application/use-cases/admin-administrators-quota-reset-use-cases.ts';
import { AdminResetUserPasswordUseCase, GetAdminUserUseCase, ListAcceptedSignupsUseCase, ListAdminUsersUseCase, ListUserQuotaResetsUseCase, ResetUserQuotaUseCase, RevokeUserSessionsUseCase, UnlockUserAccountUseCase } from '../../../application/use-cases/admin-users-use-cases.ts';
import { DeactivateUserUseCase } from '../../../application/use-cases/admin-user-deactivation-use-case.ts';
import { ChangeAdminPasswordUseCase, CreatePasswordAdminUseCase, CreateRootCredentialUseCase, ListPasswordAdminsUseCase, PasswordLoginAdminUseCase, SetPasswordAdminStatusUseCase } from '../../../application/use-cases/admin-credential-use-cases.ts';
import {
  DeleteAdminOwnAvatarUseCase,
  GetAdminAvatarUseCase,
  GetAdminOwnAvatarUseCase,
  GetAdminOwnProfileUseCase,
  GetAdminProfileUseCase,
  PutAdminOwnAvatarUseCase,
  RevokeOtherAdminSessionsUseCase,
  UpdateAdminOwnProfileUseCase,
} from '../../../application/use-cases/admin-profile-use-cases.ts';
import { GetAdminNotificationReadStateUseCase, MarkAdminNotificationsReadUseCase } from '../../../application/use-cases/admin-notification-read-use-cases.ts';
import { DeleteAboutPhotoUseCase, GetAdminAboutUseCase, GetPublicAboutPhotoUseCase, GetPublicAboutUseCase, PutAboutPhotoUseCase, UpdateAboutTextUseCase } from '../../../application/use-cases/about-use-cases.ts';
import {
  ChangeAdminDelegateRoleUseCase,
  DisableAdminDelegateUseCase,
  InviteAdminDelegateUseCase,
  ListAdminDelegatesUseCase,
  ReactivateAdminDelegateUseCase,
  ReinviteAdminDelegateUseCase,
  type AdminDelegateLimits,
} from '../../../application/use-cases/admin-delegate-use-cases.ts';
import { AuthenticateAdminUseCase, CompleteAdminGoogleLoginUseCase, EndAdminSessionUseCase, StartAdminGoogleLoginUseCase } from '../../../application/use-cases/admin-use-cases.ts';
import { CancelSoloArbitrationUseCase, EnableSoloArbitrationUseCase, ExecuteSoloArbitrationUseCase, GetSoloArbitrationUseCase, SoloDisputeExistsUseCase } from '../../../application/use-cases/admin-solo-arbitration-use-cases.ts';
import { AuthorizeGovernanceStepUpUseCase, ListAdministratorPersonsUseCase, SetAdministratorPersonIdUseCase } from '../../../application/use-cases/admin-governance-use-cases.ts';
import { ListAdminParametersUseCase, ResetAdminSceneQuotaUseCase, UpdateAdminParameterUseCase } from '../../../application/use-cases/admin-parameter-use-cases.ts';
import { ListSceneLimitsUseCase, PreviewSceneLimitUseCase, UpdateSceneLimitUseCase } from '../../../application/use-cases/scene-limits-use-cases.ts';
import { CountPendingRegistrationsUseCase, DecideRegistrationUseCase, ListPendingRegistrationsUseCase } from '../../../application/use-cases/admin-registration-use-cases.ts';
import { ChangePasswordUseCase, ChangeTemporaryPasswordUseCase, DeleteAccountUseCase, SetBirthDateUseCase, SetPrimaryEmailUseCase, UpdateProfileUseCase } from '../../../application/use-cases/account-use-cases.ts';
import { CreateLocalPasswordUseCase, StartCreatePasswordReauthUseCase, UnlinkGoogleUseCase } from '../../../application/use-cases/account-credentials-use-cases.ts';
import { DeleteAccountWithGoogleUseCase, StartAccountDeletionReauthUseCase } from '../../../application/use-cases/account-google-deletion-use-cases.ts';
import { DeleteAvatarUseCase, GetAvatarUseCase, PatchAvatarFocusUseCase, PutAvatarUseCase } from '../../../application/use-cases/avatar-use-cases.ts';
import { AssignPetsToHouseholdUseCase, AssignPetToHouseholdUseCase, ListPetAssignmentsUseCase, UnassignPetFromHouseholdUseCase } from '../../../application/use-cases/assignment-use-cases.ts';
import { AuthenticateRequestUseCase, GetCurrentSessionUseCase, LoginUseCase, LogoutUseCase, RegisterUserUseCase, GetRegistrationStatusUseCase } from '../../../application/use-cases/auth-use-cases.ts';
import { ChooseGoogleUsernameUseCase, CompleteGoogleLoginUseCase, StartGoogleInviteUseCase, StartGoogleLinkUseCase, StartGoogleLoginUseCase } from '../../../application/use-cases/google-auth-use-cases.ts';
import { ExportBackupUseCase, ImportBackupUseCase, PreviewBackupImportUseCase } from '../../../application/use-cases/backup-use-cases.ts';
import {
  CancelHouseholdInvitationUseCase,
  ChangeMemberRoleUseCase,
  CreateHouseholdUseCase,
  DeleteHouseholdUseCase,
  GetHouseholdPetsUseCase,
  GetHouseholdUseCase,
  InviteMemberUseCase,
  LeaveHouseholdUseCase,
  ListMyHouseholdsUseCase,
  ListMyInvitationsUseCase,
  RemoveMemberUseCase,
  RespondInvitationUseCase,
  SearchInviteesUseCase,
  TransferHouseholdOwnershipUseCase,
} from '../../../application/use-cases/household-use-cases.ts';
import { GetNotificationEmailPreferencesUseCase, PutNotificationEmailPreferencesUseCase } from '../../../application/use-cases/notification-email-preferences.ts';
import { GetNotificationPreferencesUseCase, GetNotificationSummaryUseCase, ListNotificationsUseCase, MarkAllNotificationsReadUseCase, MarkNotificationReadUseCase, PutNotificationPreferencesUseCase } from '../../../application/use-cases/notification-use-cases.ts';
import { AttachCareActionPhotoUseCase, GetCareActionPhotoUseCase, ListCareActionPhotosUseCase } from '../../../application/use-cases/care-action-photo-use-cases.ts';
import { DeleteUserAvatarUseCase, GetUserAvatarMetaUseCase, GetUserAvatarUseCase, PatchUserAvatarFocusUseCase, PutUserAvatarUseCase } from '../../../application/use-cases/user-avatar-use-cases.ts';
import { DeleteMediaUseCase, GetAlbumLimitsUseCase, GetMediaAccessUseCase, ListMediaUseCase, UploadMediaUseCase } from '../../../application/use-cases/media-use-cases.ts';
import { CreateAdminSuggestionOperatorUseCase, DeleteAdminSuggestionOperatorUseCase, GetAdminSuggestionsHeaderUseCase, ListAdminSuggestionOperatorsUseCase, PutAdminSuggestionOperatorPhotoUseCase, PutAdminSuggestionsHeaderPhotoUseCase, UpdateAdminSuggestionOperatorUseCase } from '../../../application/use-cases/admin-suggestion-operators-use-cases.ts';
import { AskSharedAssistantUseCase, GetSharedAssistantStatusUseCase } from '../../../application/use-cases/shared-assistant-use-cases.ts';
import { CleanupAdminSuggestionsUseCase, GetAdminSuggestionGroupUseCase, ListAdminSuggestionGroupsUseCase, MergeAdminSuggestionGroupUseCase, MoveAdminSuggestionUseCase, UpdateAdminSuggestionGroupUseCase } from '../../../application/use-cases/admin-suggestions-use-cases.ts';
import { CreateSuggestionUseCase, DeleteMySuggestionUseCase, GetSuggestionsConfigUseCase, GetSuggestionsConsentUseCase, GetSuggestionsRoadmapUseCase, GrantSuggestionsConsentUseCase, ListMySuggestionsUseCase, WithdrawSuggestionsConsentUseCase } from '../../../application/use-cases/suggestions-use-cases.ts';
import { GetAiConsentUseCase, GrantAiConsentUseCase, WithdrawAiConsentUseCase } from '../../../application/use-cases/ai-consent-use-cases.ts';
import { AskPetAssistantUseCase, ClearAssistantHistoryUseCase, GetAssistantConsentUseCase, GetAssistantHistoryUseCase, GetAssistantStatusUseCase, GrantAssistantConsentUseCase, WithdrawAssistantConsentUseCase } from '../../../application/use-cases/ai-assistant-use-cases.ts';
import { GetSceneNoticeUseCase, GrantSceneConsentUseCase, RevokeSceneConsentUseCase } from '../../../application/use-cases/scene-consent-use-cases.ts';
import { DeleteHouseholdPhotoUseCase, GetHouseholdPhotoUseCase, PutHouseholdPhotoUseCase } from '../../../application/use-cases/scene-photo-use-cases.ts';
import { GetSceneAllowancesUseCase } from '../../../application/use-cases/scene-allowances-use-case.ts';
import { GetSceneImageUseCase, GetSceneUseCase, RequestSceneGenerationUseCase } from '../../../application/use-cases/scene-use-cases.ts';
import { CreateShareLinkUseCase, ListShareLinksUseCase, RevokeShareLinkUseCase } from '../../../application/use-cases/share-link-use-cases.ts';
import { CreatePetsShareLinkUseCase, ListHouseholdPetsShareLinksUseCase, ListPetPetsShareLinksUseCase, PreviewPetsClinicalSummaryUseCase, WithdrawPetFromShareLinkUseCase } from '../../../application/use-cases/share-pets-use-cases.ts';
import { GetSharedFileUseCase, GetSharedPetAvatarUseCase, GetSharedSummaryUseCase, PreviewClinicalSummaryUseCase } from '../../../application/use-cases/shared-view-use-cases.ts';
import {
  AcceptCoOwnerInvitationUseCase,
  AckPromotionNoticeUseCase,
  CancelCoOwnerInvitationUseCase,
  DeclineCoOwnerInvitationUseCase,
  GetPetOwnershipUseCase,
  InviteCoOwnerUseCase,
  LeavePetUseCase,
  ListMyCoOwnerInvitationsUseCase,
} from '../../../application/use-cases/co-ownership-use-cases.ts';
import {
  ApproveOwnerRequestUseCase,
  CancelOwnerRequestUseCase,
  CreateOwnerRequestUseCase,
  GetOwnerRequestUseCase,
  ListMyOwnerRequestsUseCase,
  RejectOwnerRequestUseCase,
} from '../../../application/use-cases/owner-request-use-cases.ts';
import { CreateCareLogEntryUseCase, ListCareLogUseCase, RevertCareLogEntryUseCase } from '../../../application/use-cases/care-log-use-cases.ts';
import {
  CreateCareRoutineUseCase,
  DeactivateCareRoutineUseCase,
  GetCareRoutineUseCase,
  GetHouseholdCareTodayUseCase,
  GetMyCareAccessUseCase,
  GetPetCareTodayUseCase,
  ListCareRoutinesUseCase,
  ListCaregiverAccessUseCase,
  RemoveCaregiverAccessUseCase,
  SetCaregiverAccessUseCase,
  UpdateCareRoutineUseCase,
} from '../../../application/use-cases/care-routine-use-cases.ts';
import { CreateChipClaimUseCase, ListMyChipRequestsUseCase } from '../../../application/use-cases/chip-claim-use-cases.ts';
import { prepareDisputeEvidence, type RawEvidenceFile } from '../../../application/use-cases/chip-evidence.ts';
import { ConsumeChipMultipartUseCase, OpenChipDisputeUseCase } from '../../../application/use-cases/chip-dispute-use-cases.ts';
import {
  CancelChipDisputeExecutionUseCase,
  CloseChipDisputeMootUseCase,
  ConfirmChipDisputeDecisionUseCase,
  ExtendChipDisputeFreezeUseCase,
  ReadDisputeEvidenceUseCase,
  ResolveChipDisputeUseCase,
  loadForArbitration,
  auditArbiter,
  type ArbiterActor,
} from '../../../application/use-cases/chip-dispute-admin-use-cases.ts';
import { disputeFileView, GetChipDisputeUseCase, ListChipDisputesUseCase } from '../../../application/use-cases/chip-dispute-admin-views.ts';
import type { OwnerRequestRecord } from '../../../application/ports/co-ownership.port.ts';
import { DomainError as DomainErrorV31 } from '../../../generated/v31/index.ts';
import { TransferPetOwnershipUseCase } from '../../../application/use-cases/ownership-use-cases.ts';
import { DeletePetUseCase, GetPetDashboardUseCase, ListMyPetsUseCase, RegisterPetUseCase, UpdatePetUseCase } from '../../../application/use-cases/pet-use-cases.ts';
import {
  AddBodyMeasurementUseCase,
  AddCustomParameterUseCase,
  AddDewormingUseCase,
  AddMedicalVisitUseCase,
  AddVaccinationUseCase,
  AddWeightRecordUseCase,
  DeleteRecordUseCase,
  UpdateRecordUseCase,
} from '../../../application/use-cases/record-use-cases.ts';
import { ADMIN_DELEGATE_ACTIVE_LIMIT, ADMIN_DELEGATE_INVITATION_TTL_HOURS, ADMIN_DELEGATE_ROW_LIMIT, MAX_HOUSEHOLDS_PER_USER } from '../../config/app-config.ts';
import { INVITEE_SEARCH_LIMITS } from '../../config/invitee-search-config.ts';
import { InviteeSearchRateLimiter } from '../invitee-search-rate-limit.ts';
import { CancelSentCoOwnerInvitationUseCase, ListSentCoOwnerInvitationsUseCase, ListSentHouseholdInvitationsUseCase, SearchPetCoOwnerInviteesUseCase } from '../../../application/use-cases/invitations-sent-use-cases.ts';
import { ListEmailInvitationsUseCase, ResendEmailInvitationUseCase, RevokeEmailInvitationUseCase, SendEmailInvitationUseCase, ValidateInvitationTokenUseCase } from '../../../application/use-cases/email-invitation-use-cases.ts';
import { RequestOwnEmailVerificationUseCase, ResendEmailVerificationUseCase, VerifyEmailUseCase } from '../../../application/use-cases/email-verification-use-cases.ts';
import { ConfirmPasswordResetUseCase, RequestPasswordResetUseCase } from '../../../application/use-cases/password-reset-use-cases.ts';
import { KeyedHourLimiter } from '../keyed-hour-limiter.ts';
import { GetEmailSubscriptionsUseCase, PutEmailSubscriptionsUseCase, ReceiveEmailProviderEventUseCase, UnsubscribeUseCase, ValidateUnsubscribeTokenUseCase } from '../../../application/use-cases/email-lists.ts';
import { EmailInvitationIpLimiter } from '../email-invitation-rate-limit.ts';
import type { ApplicationDeps } from '../../../application/use-cases/use-case-support.ts';

/** Cifras de los delegados de `/admin` (feature 011, INV-ARCH-006): viven solo en `app-config.ts` y la composición las inyecta a la capa de aplicación. */
const ADMIN_DELEGATE_LIMITS: AdminDelegateLimits = {
  activeLimit: ADMIN_DELEGATE_ACTIVE_LIMIT,
  invitationTtlHours: ADMIN_DELEGATE_INVITATION_TTL_HOURS,
  rowLimit: ADMIN_DELEGATE_ROW_LIMIT,
};

export function createUseCases(baseDeps: ApplicationDeps) {
  // Composición del tope de hogares (REQ-HOG11-004, INV-HOG11-001): la cifra viene solo de `app-config.ts` y se inyecta a la capa de aplicación.
  // Se delega por prototipo (no se copia): las lecturas de `uow` y demás siguen siendo en vivo sobre `baseDeps`.
  const deps: ApplicationDeps = Object.create(baseDeps, { maxHouseholdsPerUser: { value: baseDeps.maxHouseholdsPerUser ?? MAX_HOUSEHOLDS_PER_USER, enumerable: true } }) as ApplicationDeps;
  // 023 (Bloque F): un limitador por IP para enviar/reenviar (tope editable en /admin) y otro propio para validar tokens publicos.
  const emailSendLimiter = new EmailInvitationIpLimiter(() => Date.parse(deps.clock.nowIsoTimestamp()));
  const emailValidateLimiter = new EmailInvitationIpLimiter(() => Date.parse(deps.clock.nowIsoTimestamp()));
  return {
    sendEmailInvitation: new SendEmailInvitationUseCase(deps, emailSendLimiter),
    resendEmailInvitation: new ResendEmailInvitationUseCase(deps, emailSendLimiter),
    listEmailInvitations: new ListEmailInvitationsUseCase(deps),
    revokeEmailInvitation: new RevokeEmailInvitationUseCase(deps),
    validateInvitationToken: new ValidateInvitationTokenUseCase(deps, emailValidateLimiter),
    // 023 F (T3810): verificacion de correo por enlace; cada accion con su propio limitador por IP.
    verifyEmail: new VerifyEmailUseCase(deps, new EmailInvitationIpLimiter(() => Date.parse(deps.clock.nowIsoTimestamp()))),
    requestOwnEmailVerification: new RequestOwnEmailVerificationUseCase(deps, new EmailInvitationIpLimiter(() => Date.parse(deps.clock.nowIsoTimestamp()))),
    resendEmailVerification: new ResendEmailVerificationUseCase(deps, new EmailInvitationIpLimiter(() => Date.parse(deps.clock.nowIsoTimestamp()))),
    // 023 F R1 (T3738/T3739): restablecimiento de contrasena por correo; limitadores por IP y por correo (clave HMAC) con el reloj inyectado.
    requestPasswordReset: new RequestPasswordResetUseCase(deps, new EmailInvitationIpLimiter(() => Date.parse(deps.clock.nowIsoTimestamp())), new KeyedHourLimiter(() => Date.parse(deps.clock.nowIsoTimestamp()))),
    confirmPasswordReset: new ConfirmPasswordResetUseCase(deps, new EmailInvitationIpLimiter(() => Date.parse(deps.clock.nowIsoTimestamp()))),
    // 023 F R4 (T3761..T3763): listas de correo, baja en un clic (limitador por IP propio por accion), supresion y webhook del proveedor.
    getEmailSubscriptions: new GetEmailSubscriptionsUseCase(deps),
    putEmailSubscriptions: new PutEmailSubscriptionsUseCase(deps, new KeyedHourLimiter(() => Date.parse(deps.clock.nowIsoTimestamp()))),
    unsubscribeEmail: new UnsubscribeUseCase(deps, new EmailInvitationIpLimiter(() => Date.parse(deps.clock.nowIsoTimestamp()))),
    validateUnsubscribeToken: new ValidateUnsubscribeTokenUseCase(deps, new EmailInvitationIpLimiter(() => Date.parse(deps.clock.nowIsoTimestamp()))),
    receiveEmailProviderEvent: new ReceiveEmailProviderEventUseCase(deps, new EmailInvitationIpLimiter(() => Date.parse(deps.clock.nowIsoTimestamp()))),
    register: new RegisterUserUseCase(deps),
    registrationStatus: new GetRegistrationStatusUseCase(deps),
    login: new LoginUseCase(deps),
    logout: new LogoutUseCase(deps),
    authenticate: new AuthenticateRequestUseCase(deps),
    currentSession: new GetCurrentSessionUseCase(deps),
    googleStart: new StartGoogleLoginUseCase(deps),
    googleComplete: new CompleteGoogleLoginUseCase(deps),
    googleChooseUsername: new ChooseGoogleUsernameUseCase(deps),
    googleLink: new StartGoogleLinkUseCase(deps),
    googleStartInvite: new StartGoogleInviteUseCase(deps),
    adminStart: new StartAdminGoogleLoginUseCase(deps),
    adminComplete: new CompleteAdminGoogleLoginUseCase(deps),
    adminAuthenticate: new AuthenticateAdminUseCase(deps),
    // Gobernanza de /admin (015, Bloque F, T2075): person_id y step-up de acciones propias; solo el SUPER_ADMIN raíz.
    adminListPersons: new ListAdministratorPersonsUseCase(deps),
    adminAuthorizeGovernanceStepUp: new AuthorizeGovernanceStepUpUseCase(deps),
    adminSetPersonId: new SetAdministratorPersonIdUseCase(deps),
    // Arbitraje por administrador único (015, Bloque F, T2077).
    adminSoloExists: new SoloDisputeExistsUseCase(deps),
    adminGetSolo: new GetSoloArbitrationUseCase(deps),
    adminEnableSolo: new EnableSoloArbitrationUseCase(deps),
    adminCancelSolo: new CancelSoloArbitrationUseCase(deps),
    adminExecuteSolo: new ExecuteSoloArbitrationUseCase(deps),
    adminEnd: new EndAdminSessionUseCase(deps),
    adminListDelegates: new ListAdminDelegatesUseCase(deps, ADMIN_DELEGATE_LIMITS),
    adminGetProfile: new GetAdminProfileUseCase(deps),
    adminGetAvatar: new GetAdminAvatarUseCase(deps),
    // Bloque O (021): acceso de administrador con usuario y contraseña.
    adminCreatePasswordAdmin: new CreatePasswordAdminUseCase(deps),
    adminPasswordLogin: new PasswordLoginAdminUseCase(deps),
    adminChangePassword: new ChangeAdminPasswordUseCase(deps),
    adminCreateRootCredential: new CreateRootCredentialUseCase(deps),
    adminListPasswordAdmins: new ListPasswordAdminsUseCase(deps),
    adminSetPasswordAdminStatus: new SetPasswordAdminStatusUseCase(deps),
    // Bloque I-bis (021): perfil propio editable, foto propia y cierre de las demás sesiones.
    adminGetOwnProfile: new GetAdminOwnProfileUseCase(deps),
    adminUpdateOwnProfile: new UpdateAdminOwnProfileUseCase(deps),
    adminPutOwnAvatar: new PutAdminOwnAvatarUseCase(deps),
    adminGetOwnAvatar: new GetAdminOwnAvatarUseCase(deps),
    adminDeleteOwnAvatar: new DeleteAdminOwnAvatarUseCase(deps),
    adminRevokeOtherSessions: new RevokeOtherAdminSessionsUseCase(deps),
    // Bloque P (021): estado leido de la campana de /admin (sujeto = sesion).
    adminGetNotificationReadState: new GetAdminNotificationReadStateUseCase(deps),
    adminMarkNotificationsRead: new MarkAdminNotificationsReadUseCase(deps),
    adminInviteDelegate: new InviteAdminDelegateUseCase(deps, ADMIN_DELEGATE_LIMITS),
    adminChangeDelegateRole: new ChangeAdminDelegateRoleUseCase(deps, ADMIN_DELEGATE_LIMITS),
    adminDisableDelegate: new DisableAdminDelegateUseCase(deps, ADMIN_DELEGATE_LIMITS),
    adminReactivateDelegate: new ReactivateAdminDelegateUseCase(deps, ADMIN_DELEGATE_LIMITS),
    adminReinviteDelegate: new ReinviteAdminDelegateUseCase(deps, ADMIN_DELEGATE_LIMITS),
    adminPendingCount: new CountPendingRegistrationsUseCase(deps),
    adminListRegistrations: new ListPendingRegistrationsUseCase(deps),
    adminDecideRegistration: new DecideRegistrationUseCase(deps),
    // 023 (Bloque C, #164): Gestion de usuarios de /admin (admin-users 0.1.0).
    adminListUsers: new ListAdminUsersUseCase(deps),
    adminGetUser: new GetAdminUserUseCase(deps),
    adminListAcceptedSignups: new ListAcceptedSignupsUseCase(deps),
    adminResetUserQuota: new ResetUserQuotaUseCase(deps),
    adminListUserQuotaResets: new ListUserQuotaResetsUseCase(deps),
    adminUsageStats: new GetUsageStatsUseCase(deps), // 024 (T4136, #181)
    // 023 (Bloque D, T3617): reinicio de cuota de administradores (todos los SUPER_ADMIN a la vez; admin-parameters 1.15.0).
    adminResetAssistantQuota: new ResetAdministratorsQuotaUseCase(deps, 'ASSISTANT'),
    adminResetSuggestionsQuota: new ResetAdministratorsQuotaUseCase(deps, 'SUGGESTIONS'),
    // 023 (Bloque F, R5, T3768): aviso de Novedades por correo, envio manual de un SUPER_ADMIN. ruta POST /api/admin/email/novedades-notice (admin-novedades-notice 0.1.0 APPROVED).
    adminSendNovedadesNotice: new SendNovedadesNoticeUseCase(deps),
    adminRevokeUserSessions: new RevokeUserSessionsUseCase(deps),
    adminUnlockUser: new UnlockUserAccountUseCase(deps),
    adminResetUserPassword: new AdminResetUserPasswordUseCase(deps),
    adminDeactivateUser: new DeactivateUserUseCase(deps),
    adminListParameters: new ListAdminParametersUseCase(deps),
    adminUpdateParameter: new UpdateAdminParameterUseCase(deps),
    adminResetSceneQuota: new ResetAdminSceneQuotaUseCase(deps),
    adminListSceneLimits: new ListSceneLimitsUseCase(deps),
    adminUpdateSceneLimit: new UpdateSceneLimitUseCase(deps),
    adminPreviewSceneLimit: new PreviewSceneLimitUseCase(deps),
    getPublicAbout: new GetPublicAboutUseCase(deps),
    getPublicAboutPhoto: new GetPublicAboutPhotoUseCase(deps),
    getAdminAbout: new GetAdminAboutUseCase(deps),
    updateAboutText: new UpdateAboutTextUseCase(deps),
    putAboutPhoto: new PutAboutPhotoUseCase(deps),
    deleteAboutPhoto: new DeleteAboutPhotoUseCase(deps),
    changePassword: new ChangePasswordUseCase(deps),
    changeTemporaryPassword: new ChangeTemporaryPasswordUseCase(deps),
    updateProfile: new UpdateProfileUseCase(deps),
    setPrimaryEmail: new SetPrimaryEmailUseCase(deps),
    setBirthDate: new SetBirthDateUseCase(deps),
    deleteAccount: new DeleteAccountUseCase(deps),
    startAccountDeletionReauth: new StartAccountDeletionReauthUseCase(deps),
    startCreatePasswordReauth: new StartCreatePasswordReauthUseCase(deps), // 024 (T3974)
    createLocalPassword: new CreateLocalPasswordUseCase(deps), // 024 (T3974)
    unlinkGoogle: new UnlinkGoogleUseCase(deps), // 024 (T3975)
    deleteAccountWithGoogle: new DeleteAccountWithGoogleUseCase(deps),
    registerPet: new RegisterPetUseCase(deps),
    updatePet: new UpdatePetUseCase(deps),
    deletePet: new DeletePetUseCase(deps),
    listMyPets: new ListMyPetsUseCase(deps),
    petDashboard: new GetPetDashboardUseCase(deps),
    addWeight: new AddWeightRecordUseCase(deps),
    addBodyMeasurement: new AddBodyMeasurementUseCase(deps),
    addVaccination: new AddVaccinationUseCase(deps),
    addDeworming: new AddDewormingUseCase(deps),
    addMedicalVisit: new AddMedicalVisitUseCase(deps),
    addCustomParameter: new AddCustomParameterUseCase(deps),
    updateRecord: new UpdateRecordUseCase(deps),
    deleteRecord: new DeleteRecordUseCase(deps),
    createHousehold: new CreateHouseholdUseCase(deps),
    inviteMember: new InviteMemberUseCase(deps),
    cancelInvitation: new CancelHouseholdInvitationUseCase(deps),
    searchInvitees: new SearchInviteesUseCase(deps, new InviteeSearchRateLimiter(() => Date.parse(deps.clock.nowIsoTimestamp()), INVITEE_SEARCH_LIMITS)),
    listMyInvitations: new ListMyInvitationsUseCase(deps),
    respondInvitation: new RespondInvitationUseCase(deps),
    removeMember: new RemoveMemberUseCase(deps),
    changeMemberRole: new ChangeMemberRoleUseCase(deps),
    transferHouseholdOwnership: new TransferHouseholdOwnershipUseCase(deps),
    leaveHousehold: new LeaveHouseholdUseCase(deps),
    deleteHousehold: new DeleteHouseholdUseCase(deps),
    listMyHouseholds: new ListMyHouseholdsUseCase(deps),
    getHousehold: new GetHouseholdUseCase(deps),
    householdPets: new GetHouseholdPetsUseCase(deps),
    listPetAssignments: new ListPetAssignmentsUseCase(deps),
    assignPetToHousehold: new AssignPetToHouseholdUseCase(deps),
    assignPetsToHousehold: new AssignPetsToHouseholdUseCase(deps),
    unassignPetFromHousehold: new UnassignPetFromHouseholdUseCase(deps),
    transferPetOwnership: new TransferPetOwnershipUseCase(deps),
    getPetOwnership: new GetPetOwnershipUseCase(deps),
    inviteCoOwner: new InviteCoOwnerUseCase(deps),
    // 015 (Bloque C, #88): invitaciones enviadas y autocompletado de co-propiedad; el límite por minuto reutiliza `InviteeSearchRateLimiter` con contadores propios (el tope diario va en la base).
    searchPetCoOwnerInvitees: new SearchPetCoOwnerInviteesUseCase(deps, new InviteeSearchRateLimiter(() => Date.parse(deps.clock.nowIsoTimestamp()), INVITEE_SEARCH_LIMITS)),
    listSentCoOwnerInvitations: new ListSentCoOwnerInvitationsUseCase(deps),
    cancelSentCoOwnerInvitation: new CancelSentCoOwnerInvitationUseCase(deps),
    listSentHouseholdInvitations: new ListSentHouseholdInvitationsUseCase(deps),
    cancelCoOwnerInvitation: new CancelCoOwnerInvitationUseCase(deps),
    leavePet: new LeavePetUseCase(deps),
    ackPromotionNotice: new AckPromotionNoticeUseCase(deps),
    listMyCoOwnerInvitations: new ListMyCoOwnerInvitationsUseCase(deps),
    acceptCoOwnerInvitation: new AcceptCoOwnerInvitationUseCase(deps),
    declineCoOwnerInvitation: new DeclineCoOwnerInvitationUseCase(deps),
    createOwnerRequest: new CreateOwnerRequestUseCase(deps),
    listMyOwnerRequests: new ListMyOwnerRequestsUseCase(deps),
    getOwnerRequest: new GetOwnerRequestUseCase(deps),
    approveOwnerRequest: new ApproveOwnerRequestUseCase(deps),
    rejectOwnerRequest: new RejectOwnerRequestUseCase(deps),
    cancelOwnerRequest: new CancelOwnerRequestUseCase(deps),
    // 012, Bloque C (#26, T1656): rutinas, pendientes del día, registro de cumplimiento y niveles del cuidador (los límites viven en la capa HTTP, R-3).
    listCareRoutines: new ListCareRoutinesUseCase(deps),
    createCareRoutine: new CreateCareRoutineUseCase(deps),
    getCareRoutine: new GetCareRoutineUseCase(deps),
    updateCareRoutine: new UpdateCareRoutineUseCase(deps),
    deactivateCareRoutine: new DeactivateCareRoutineUseCase(deps),
    getPetCareToday: new GetPetCareTodayUseCase(deps),
    getHouseholdCareToday: new GetHouseholdCareTodayUseCase(deps),
    listCareLog: new ListCareLogUseCase(deps),
    createCareLogEntry: new CreateCareLogEntryUseCase(deps),
    revertCareLogEntry: new RevertCareLogEntryUseCase(deps),
    listCaregiverAccess: new ListCaregiverAccessUseCase(deps),
    getMyCareAccess: new GetMyCareAccessUseCase(deps),
    setCaregiverAccess: new SetCaregiverAccessUseCase(deps),
    removeCaregiverAccess: new RemoveCaregiverAccessUseCase(deps),
    // 012, Bloque B (#23, T1636): reclamación y disputa por chip, «mis solicitudes» y cola de arbitraje de /admin.
    createChipClaim: new CreateChipClaimUseCase(deps),
    openChipDispute: new OpenChipDisputeUseCase(deps),
    consumeChipMultipart: new ConsumeChipMultipartUseCase(deps),
    listMyChipRequests: new ListMyChipRequestsUseCase(deps),
    /** Saneo profundo y antimalware de la evidencia (REQ-CHP12-008); un archivo por encima del tope de 004 es 413 (problema genérico de 004), no 422. */
    prepareDisputeEvidence: async (files: readonly RawEvidenceFile[]) => {
      const maxBytes = deps.media?.limits.maxBytes;
      if (maxBytes !== undefined && files.some((file) => file.bytes.length > maxBytes)) throw new DomainErrorV31('ERR-MEDIA-TOO-LARGE');
      return prepareDisputeEvidence(deps, files);
    },
    adminListDisputes: new ListChipDisputesUseCase(deps),
    adminGetDispute: new GetChipDisputeUseCase(deps),
    adminExtendDisputeFreeze: new ExtendChipDisputeFreezeUseCase(deps),
    adminResolveDispute: new ResolveChipDisputeUseCase(deps),
    adminConfirmDispute: new ConfirmChipDisputeDecisionUseCase(deps),
    adminCancelDisputeExecution: new CancelChipDisputeExecutionUseCase(deps),
    adminCloseDisputeMoot: new CloseChipDisputeMootUseCase(deps),
    adminReadDisputeEvidence: new ReadDisputeEvidenceUseCase(deps),
    /** `person_id` opaco del administrador (`null` = sin asignar: el control dual falla cerrado). */
    adminPersonId: (adminId: string): Promise<string | null> => deps.uow.runInTransaction(async (r) => (await r.adminIdentities.findPersonId(adminId)) ?? (await r.adminCredentials.findPersonId(adminId))),
    /** Comprobación previa de un step-up: rol, existencia y recusación dentro de una transacción; se audita la emisión. */
    adminAuthorizeStepUp: async (actor: ArbiterActor, disputeId: string): Promise<void> => {
      await deps.uow.runInTransaction(async (repositories) => {
        const { now } = await loadForArbitration(deps, repositories, actor, disputeId);
        await auditArbiter(deps, repositories, actor, 'DISPUTE_STEPUP_ISSUED', disputeId, now);
      });
    },
    adminDisputeFile: (viewer: ArbiterActor, row: OwnerRequestRecord) => disputeFileView(deps, viewer, row),
    nowIso: (): string => deps.clock.nowIsoTimestamp(),
    newId: (): string => deps.ids.nextId(),
    listNotifications: new ListNotificationsUseCase(deps),
    getNotificationSummary: new GetNotificationSummaryUseCase(deps),
    markNotificationRead: new MarkNotificationReadUseCase(deps),
    markAllNotificationsRead: new MarkAllNotificationsReadUseCase(deps),
    getNotificationPreferences: new GetNotificationPreferencesUseCase(deps),
    putNotificationPreferences: new PutNotificationPreferencesUseCase(deps),
    // 023 F R3 (T3752): preferencias del canal de correo de las notificaciones.
    getNotificationEmailPreferences: new GetNotificationEmailPreferencesUseCase(deps),
    putNotificationEmailPreferences: new PutNotificationEmailPreferencesUseCase(deps),
    exportBackup: new ExportBackupUseCase(deps),
    previewBackupImport: new PreviewBackupImportUseCase(deps),
    importBackup: new ImportBackupUseCase(deps),
    uploadMedia: new UploadMediaUseCase(deps),
    listMedia: new ListMediaUseCase(deps),
    albumLimits: new GetAlbumLimitsUseCase(deps),
    mediaAccess: new GetMediaAccessUseCase(deps),
    deleteMedia: new DeleteMediaUseCase(deps),
    putAvatar: new PutAvatarUseCase(deps),
    getAvatar: new GetAvatarUseCase(deps),
    deleteAvatar: new DeleteAvatarUseCase(deps),
    patchAvatarFocus: new PatchAvatarFocusUseCase(deps), // 021 Bloque N
    patchUserAvatarFocus: new PatchUserAvatarFocusUseCase(deps),
    putUserAvatar: new PutUserAvatarUseCase(deps),
    // 023 Bloque I (T3694, [GH:#112]): foto opcional del cuidador como evidencia (cuenta); detras del interruptor `deps.carePhotoEnabled` (habilitado por defecto; solo ARGOS_CARE_PHOTO_ENABLED=false lo apaga).
    attachCareActionPhoto: new AttachCareActionPhotoUseCase(deps),
    getCareActionPhoto: new GetCareActionPhotoUseCase(deps),
    listCareActionPhotos: new ListCareActionPhotosUseCase(deps),
    getUserAvatar: new GetUserAvatarUseCase(deps),
    getUserAvatarMeta: new GetUserAvatarMetaUseCase(deps),
    deleteUserAvatar: new DeleteUserAvatarUseCase(deps),
    createShareLink: new CreateShareLinkUseCase(deps),
    listShareLinks: new ListShareLinksUseCase(deps),
    revokeShareLink: new RevokeShareLinkUseCase(deps),
    createPetsShareLink: new CreatePetsShareLinkUseCase(deps),
    listHouseholdPetsShareLinks: new ListHouseholdPetsShareLinksUseCase(deps),
    listPetPetsShareLinks: new ListPetPetsShareLinksUseCase(deps),
    withdrawPetFromShareLink: new WithdrawPetFromShareLinkUseCase(deps),
    previewPetsClinicalSummary: new PreviewPetsClinicalSummaryUseCase(deps),
    previewSummary: new PreviewClinicalSummaryUseCase(deps),
    sharedSummary: new GetSharedSummaryUseCase(deps),
    sharedFile: new GetSharedFileUseCase(deps),
    sharedAvatar: new GetSharedPetAvatarUseCase(deps),
    getScene: new GetSceneUseCase(deps),
    getSceneAllowances: new GetSceneAllowancesUseCase(deps),
    requestScene: new RequestSceneGenerationUseCase(deps),
    getSceneImage: new GetSceneImageUseCase(deps),
    putHouseholdPhoto: new PutHouseholdPhotoUseCase(deps),
    getHouseholdPhoto: new GetHouseholdPhotoUseCase(deps),
    deleteHouseholdPhoto: new DeleteHouseholdPhotoUseCase(deps),
    sceneNotice: new GetSceneNoticeUseCase(deps),
    grantSceneConsent: new GrantSceneConsentUseCase(deps),
    revokeSceneConsent: new RevokeSceneConsentUseCase(deps),
    // Asistente de IA del dueno (022, T3269).
    askPetAssistant: new AskPetAssistantUseCase(deps),
    listAdminSuggestionOperators: new ListAdminSuggestionOperatorsUseCase(deps),
    createAdminSuggestionOperator: new CreateAdminSuggestionOperatorUseCase(deps),
    updateAdminSuggestionOperator: new UpdateAdminSuggestionOperatorUseCase(deps),
    deleteAdminSuggestionOperator: new DeleteAdminSuggestionOperatorUseCase(deps),
    putAdminSuggestionOperatorPhoto: new PutAdminSuggestionOperatorPhotoUseCase(deps),
    getAdminSuggestionsHeader: new GetAdminSuggestionsHeaderUseCase(deps),
    putAdminSuggestionsHeaderPhoto: new PutAdminSuggestionsHeaderPhotoUseCase(deps),
    listAdminSuggestionGroups: new ListAdminSuggestionGroupsUseCase(deps),
    getAdminSuggestionGroup: new GetAdminSuggestionGroupUseCase(deps),
    updateAdminSuggestionGroup: new UpdateAdminSuggestionGroupUseCase(deps),
    mergeAdminSuggestionGroup: new MergeAdminSuggestionGroupUseCase(deps),
    moveAdminSuggestion: new MoveAdminSuggestionUseCase(deps),
    askSharedAssistant: new AskSharedAssistantUseCase(deps),
    getSharedAssistantStatus: new GetSharedAssistantStatusUseCase(deps),
    cleanupAdminSuggestions: new CleanupAdminSuggestionsUseCase(deps),
    getSuggestionsConfig: new GetSuggestionsConfigUseCase(deps),
    listMySuggestions: new ListMySuggestionsUseCase(deps),
    getSuggestionsConsent: new GetSuggestionsConsentUseCase(deps),
    grantSuggestionsConsent: new GrantSuggestionsConsentUseCase(deps),
    withdrawSuggestionsConsent: new WithdrawSuggestionsConsentUseCase(deps),
    createSuggestion: new CreateSuggestionUseCase(deps),
    getSuggestionsRoadmap: new GetSuggestionsRoadmapUseCase(deps),
    getAssistantStatus: new GetAssistantStatusUseCase(deps),
    getAssistantConsent: new GetAssistantConsentUseCase(deps),
    grantAssistantConsent: new GrantAssistantConsentUseCase(deps),
    withdrawAssistantConsent: new WithdrawAssistantConsentUseCase(deps),
    getAssistantHistory: new GetAssistantHistoryUseCase(deps),
    clearAssistantHistory: new ClearAssistantHistoryUseCase(deps),
    getAiConsent: new GetAiConsentUseCase(deps),
    grantAiConsent: new GrantAiConsentUseCase(deps),
    withdrawAiConsent: new WithdrawAiConsentUseCase(deps),
    deleteMySuggestion: new DeleteMySuggestionUseCase(deps),
  };
}

export type UseCases = ReturnType<typeof createUseCases>;

export interface RouteContext {
  readonly useCases: UseCases;
  readonly cookieSecure: boolean;
  /** Base pública de los enlaces, solo de configuración (REQ-TIP10-004, EDGE-010-012); nunca de la petición. */
  readonly publicBaseUrl: string;
}
