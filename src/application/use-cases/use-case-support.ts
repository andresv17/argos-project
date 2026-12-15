/**
 * Dependencias y piezas comunes de los casos de uso.
 * - Todo caso de uso autenticado recibe el userId como primer argumento y aplica el rol efectivo y la matriz
 *   (REQ-RBAC-001, INV-ACC2-001, INV-ACC2-002) antes de leer o escribir: sin visibilidad, ERR-PET-NOT-FOUND (404);
 *   visible pero sin la acción, ERR-ACC-FORBIDDEN (403).
 * - Fechas e identificadores salen solo de ClockPort e IdGeneratorPort (INV-ARCH-001, INV-ARCH-002).
 *
 * @implements REQ-COV18-001, REQ-COV18-002, REQ-COV18-003, SC-018-006, INV-ACC-001, INV-ACC-002, INV-PET-003, INV-ARCH-001, INV-ARCH-002, INV-ARCH-004, ERR-PET-NOT-FOUND, ERR-ACC-FORBIDDEN, REQ-FAL7-004, REQ-FAL7-007, EDGE-007-019, REQ-INV23-001
 */

import type { AiAssistantPort } from '../ports/ai-assistant.port.ts';
import type { EmailListsServices } from './email-lists.ts';
import type { EmailSenderPort } from '../ports/email-sender.port.ts';
import type { EmailSuppressionPort, NotificationUnsubscribePort } from '../ports/notification-email.port.ts';
import type { EmbeddingPort } from '../ports/embedding.port.ts';
import type { AvatarFocus } from '../../domain/media/avatar-focus.ts';
import type { PromptBlocks } from '../../domain/scene/prompt-blocks.ts';
import type { SceneProviderDriver, SceneProviderSelection } from '../../domain/scene/provider-parameters.ts';
import { computedAgeOf, normalizePetProfile, type PetProfile } from '../../domain/pet/pet-invariants.ts';
import {
  DomainError,
  resolveFieldErrorCode,
  type components,
  type OwnerTag,
  type UserPublicProfile,
  type UserSelfProfile,
} from '../../generated/index.ts';
import { effectiveRole } from '../../domain/access/effective-role.ts';
import { isOwnerOfPet, isPrincipalOfPet } from '../../domain/access/pet-ownership.ts';
import { can, petPermissionsFor, type PetAction, type RbacRole } from '../../domain/access/rbac.ts';
import { toRoleMembership } from '../../domain/households/household-policies.ts';
// ERR-REC-CONFLICT es de la 3.1.0 (feature 004): el catálogo 002 que usa `DomainError` no lo trae; la clase de v31 lo construye con la entrada de su catálogo.
import { DomainError as DomainErrorV31 } from '../../generated/v31/index.ts';
import { evaluateDewormingAlerts, evaluateVaccinationAlerts, summarizeSanitaryAlerts } from '../../domain/alerts/sanitary-alert-evaluator.ts';
import type { PetRecordCollections } from '../../domain/pet/pet-invariants.ts';
import { computeWeightEvolutionSeries } from '../../domain/records/record-invariants.ts';
import type { MalwareScannerPort } from '../ports/malware-scanner.port.ts';
import type { MediaStoragePort } from '../ports/media-storage.port.ts';
import type { AuditLogPort } from '../ports/audit-log.port.ts';
import type { AuditPseudonymPort } from '../ports/audit-pseudonym.port.ts';
import type { BackupTokenPort } from '../ports/backup-token.port.ts';
import type { OneTimeTokenEntropyPort } from '../../domain/auth/one-time-token.ts';
import type { ClockPort } from '../ports/clock.port.ts';
import type { GoogleOidcPort } from '../ports/google-oidc.port.ts';
import type { IdGeneratorPort } from '../ports/id-generator.port.ts';
import type { PasswordHasherPort } from '../ports/password-hasher.port.ts';
import type { PlatformParameterPort } from '../ports/platform-parameter.port.ts';
import type { RateLimiterPort } from '../ports/rate-limiter.port.ts';
import type { RepositorySet, UserAccount } from '../ports/repositories.port.ts';
import type { SceneGlobalQuotaPort } from '../ports/scene-global-quota.port.ts';
import type { SceneQuotaKeyPort } from '../ports/scene-quota-key.port.ts';
import type { SceneImageGeneratorPort } from '../ports/scene-image-generator.port.ts';
import type { SceneJobDispatcherPort } from '../ports/scene-job-dispatcher.port.ts';
import type { InviteEmailCipherPort } from '../ports/invite-email-cipher.port.ts';
import type { ScenePrivacyHooksPort } from '../ports/scene-privacy-hooks.port.ts';
import type { SecureTokenPort } from '../ports/secure-token.port.ts';
import type { ShareTokenGeneratorPort } from '../ports/share-link.port.ts';
import type { SharedAccessLimiter } from '../sharing/shared-access-limiter.ts';
import type { UnitOfWorkPort } from '../ports/unit-of-work.port.ts';

/**
 * PetCardView del OpenAPI con `profile` tipado como PetProfile: el tipo generado de `profile`
 * ($ref al archivo pet.schema.json completo) incluye una propiedad `$defs` obligatoria (H-108-3).
 */
export type PetCardView = Omit<components['schemas']['PetCardView'], 'profile'> & { profile: PetProfileView };

/** Perfil de la API 3.1.0: el de dominio más `avatarVersion` (solo lectura; `avatar_version` si hay avatar y `null` si no, REQ-AVA-001). */
export type PetProfileView = PetProfile & { readonly avatarVersion: number | null; /** 021 Bloque N: punto de encuadre (solo lectura; `null` = centrado o sin avatar). */ readonly avatarFocus: AvatarFocus | null };

/** Topes de medios que entrega la composición desde `ARGOS_MEDIA_*` (REQ-ARC-001, REQ-ARC-003, REQ-ARC-005). */
export interface MediaLimits {
  /** Tamaño máximo de un archivo o foto en bytes (`ARGOS_MEDIA_MAX_BYTES`, <= 10 MiB). */
  readonly maxBytes: number;
  /** Cuota por propietario legal (`ARGOS_MEDIA_MAX_BYTES_PER_OWNER`, 1 GiB). */
  readonly maxBytesPerOwner: number;
  /** Subidas simultáneas por instancia (`ARGOS_MEDIA_MAX_CONCURRENT_UPLOADS`, 4); lo aplica la capa HTTP. */
  readonly maxConcurrentUploads: number;
  /** Caducidad de la URL firmada (`ARGOS_MEDIA_SIGNED_URL_TTL_SECONDS`, 30-900). */
  readonly signedUrlTtlSeconds: number;
}

/** Almacenamiento de objetos y topes; ausente cuando la composición no conecta medios (los casos de uso de medios fallan cerrado). */
export interface MediaServices {
  readonly storage: MediaStoragePort;
  readonly limits: MediaLimits;
}

/**
 * Enlace veterinario (feature 005, US4): generador del token (el hash vive en el dominio), clave HMAC DEDICADA de la IP (hexadecimal, >= 32 bytes; sin rotación
 * en 005, PN-06) y límite de tasa en memoria de la superficie pública. Opcional: sin él las rutas del enlace fallan cerrado.
 */
export interface SharingServices {
  readonly tokens: ShareTokenGeneratorPort;
  readonly ipHmacSecret: string;
  readonly limiter: SharedAccessLimiter;
  /** Bandera de creación de `PETS` ya parseada por `app-config` (ENM-005-E §8.2.2): solo `true` exacto es ON; ausente = OFF (fail-closed). Con OFF la creación y la vista previa de `PETS` dan el 404 del hogar. */
  readonly petsCreateEnabled?: boolean;
}

/**
 * Escena del hogar (feature 006, plan §1.3): configuración ya validada por `app-config` (INV-ARCH-006), identidad del aviso de consentimiento (constantes del código,
 * REQ-ESC6-026) y los puertos del generador y del despachador. Opcional: sin él los casos de uso de la escena fallan cerrado.
 */
/** Herramientas de imagen inyectadas (función, no puerto; `infrastructure/adapters/image-metadata-stripper.ts`): normalizan referencias y validan la salida por firma. */
export interface SceneImageTools {
  /** Reescribe el contenedor con lista blanca; `ok: false` = referencia ausente (REQ-ESC6-027). */
  readonly strip: (mime: string, bytes: Uint8Array) => { readonly ok: true; readonly mime: string; readonly bytes: Uint8Array } | { readonly ok: false };
  /** Mayor prefijo de referencias (por prioridad) que cabe en el tope agregado (EDGE-ESC6-028). */
  readonly fit: (sizes: readonly number[]) => { readonly kept: number; readonly degraded: boolean };
  /** Tope de ancho × alto (25 MP) y de lado (8192 px) en la subida de la foto del hogar (REQ-ESC6-027). */
  readonly withinLimits: (mime: string, bytes: Uint8Array) => boolean;
  /** Valida la imagen generada por firma (REQ-ESC6-035). */
  readonly validateOutput: (mime: string, bytes: Uint8Array) => { readonly ok: true; readonly mime: 'image/png' | 'image/webp' | 'image/jpeg'; readonly bytes: Uint8Array } | { readonly ok: false; readonly code: 'ERR-SCENE-INVALID-IMAGE' };
}

/**
 * Servicios del asistente de IA del dueno (022, Bloque E, T3269). Ausente: las rutas del asistente no existen (404 uniforme). `realDriver` solo es `true` con `ARGOS_AI_DRIVER=real` (inactivo hasta T3275):
 * con el real, un tope USD sin fijar corta las llamadas (falla cerrado); con el `fake` no hay gasto que cortar.
 * @implements REQ-IAD22-005, REQ-IAD22-008, REQ-IAD22-012
 */
export interface AiServices {
  readonly assistant: AiAssistantPort;
  /** Embeddings de Sugerencias (F2): solo existe el `fake`; sin puerto (driver real inactivo) el clasificador deja la sugerencia `UNCLASSIFIED`. */
  readonly embedding?: EmbeddingPort | undefined;
  /** `true` si el puerto de embeddings es local (sin red, p. ej. el simulado en driver real): no exige `ai.embedding_model`. */
  readonly embeddingLocal?: boolean | undefined;
  readonly realDriver: boolean;
  readonly noticeVersion: string;
  /** Plazo de la llamada al proveedor, en segundos. */
  readonly timeoutSeconds: number;
}

/**
 * Correo transaccional (023, Bloque F, T3625; REQ-INV23-001). Ausente: el correo esta desconectado (sin `EMAIL_DRIVER`) y el envio de invitaciones responde 503 `ERR-INV23-SENDING-PAUSED`.
 * En runtime el emisor es el adaptador HTTP de Resend; nulo y memoria son solo de vitest.
 */
export interface EmailServices {
  readonly sender: EmailSenderPort;
  /** Origen publico sin barra final para armar enlaces (`ARGOS_PUBLIC_BASE_URL`). */
  readonly publicBaseUrl: string;
  /** Destinatarios del aviso opcional de solicitudes pendientes (`ARGOS_ADMIN_EMAILS`, 023 R2 T3745). Ausente o vacio: no hay aviso. */
  readonly adminNoticeRecipients?: readonly string[];
  /** Direcciones suprimidas (rebote o queja); la tabla real llega en R4 (T3761). Ausente: ninguna suprimida (023 R3, T3753). */
  readonly suppression?: EmailSuppressionPort;
  /** Enlace de baja en un clic de los correos de notificacion (R4, T3761/T3774). Ausente: el pie remite a Mi cuenta (023 R3, T3753). */
  readonly unsubscribe?: NotificationUnsubscribePort;
  /** `true` en runtime (Resend): un correo de notificacion o de lista sin enlace de baja no sale (R4, D-R4-04). Ausente en pruebas: se mantiene el pie de R3. */
  readonly requireUnsubscribe?: boolean;
}

export interface SceneServices {
  /** T_GEN en segundos. */
  readonly genTimeoutSeconds: number;
  /** T_LEASE = T_GEN + 60 s, desde el claim. */
  readonly leaseSeconds: number;
  /** T_QUEUE: espera máxima en cola antes del claim. */
  readonly queueWaitSeconds: number;
  /** Plazo único (s) del intento sin marca de llamada antes de dejar de contar y cerrarse `CANCELLED` (feature 009, EDGE-009-041; valor en `app-config.ts`). */
  readonly unmarkedAttemptTtlSeconds: number;
  /** Tope diario de intentos cerrados sin llamada por escena (feature 009, EDGE-009-043, `D9-25`; valor en `app-config.ts`). */
  readonly maxClosedWithoutCallPerDay: number;
  /** `true` con `ARGOS_SCENE_DRIVER=real`: exige consentimiento vigente (INV-ESC6-014). */
  readonly realDriver: boolean;
  /** Desfase de `APP_TIMEZONE` respecto de UTC en minutos (p. ej. -300) para `quota.resetsAt`. */
  readonly utcOffsetMinutes: number;
  readonly noticeVersion: string;
  readonly providerId: string;
  readonly images: SceneImageTools;
  readonly generator: SceneImageGeneratorPort;
  readonly dispatcher: SceneJobDispatcherPort;
  /** Cuota GLOBAL mensual (Fase 14, T948, N2-02): solo con el driver real; sin puerto el worker no la exige (simulado). */
  readonly globalQuota?: SceneGlobalQuotaPort;
  /** Modelo y region VIGENTES de la llamada (T1298, D9-22 = A): los guarda `markProviderCall` por intento. Sin valor (driver simulado o gemini-api) el intento registra null (sin proveniencia inventada); la lectura en caliente es de T1254/T1267. */
  /** Bloques del prompt vigentes (T1306, REQ-CFG9-005): lectura en caliente de `scene.prompt.blocks` (cache <= 60 s). Sin lector o con fallo rige el prompt de codigo. */
  readonly promptBlocks?: () => Promise<PromptBlocks>;
  readonly providerCall?: SceneProviderCall | (() => Promise<SceneProviderCall>);
  /**
   * Enrutamiento por proveedor (T1314, D9-30): proveedores CON credenciales en el despliegue, defecto de la fila ausente y seleccion EFECTIVA en caliente (cache <= 60 s). Sin el, el proveedor es el de
   * `providerId`/`noticeVersion` (driver simulado). `resolve` nunca lanza hacia el llamador como exito: un fallo de lectura es `configured: false` (falla cerrado).
   */
  readonly providerRouting?: SceneProviderRouting;
  /**
   * Los 12 limites de escenas de A2 (017, T2414, AD-17-18), leidos POR SOLICITUD: un objeto (doble de pruebas) o una funcion; sin el, la generacion lee la fila de `platform_parameters`
   * por el repositorio de la transaccion. El campo `maxClosedWithoutCallPerDay` queda solo como compatibilidad de composicion: ya no gobierna (017, AD-17-31: `maxPets` y `quotaMax` se retiraron).
   */
  readonly limits?: SceneLimitsSource;
}

export type SceneLimitsSource = Readonly<Record<string, number | string>> | (() => Promise<Readonly<Record<string, number | string>>>);

export interface SceneProviderRouting {
  readonly available: readonly SceneProviderDriver[];
  readonly defaultDriver: SceneProviderDriver | null;
  readonly resolve: () => Promise<SceneProviderSelection>;
}

/** Par modelo x region de una llamada al proveedor (T1296 (h): puede ser una funcion async que lee el par EFECTIVO, el mismo que usa el adaptador). */
export interface SceneProviderCall {
  readonly model: string;
  /** `null` con `gemini-api` (sin region, D9-29/D9-30). */
  readonly location: string | null;
}

/**
 * Acceso con Google (feature 008, `#16`): el proveedor OIDC y la entropía del identificador opaco de `argos_oauth`. Opcional: sin él las operaciones de Google
 * fallan cerrado con `ERR-AUTH-GOOGLE-FAILED` (la composición lo conecta solo con las tres variables `GOOGLE_OAUTH_*`).
 */
export interface GoogleServices {
  readonly oidc: GoogleOidcPort;
  readonly entropy: OneTimeTokenEntropyPort;
}

/**
 * Portal de administración (feature 009, Fase 3, #19): el proveedor OIDC de Google con la URI de redirección PROPIA de administración, la entropía del identificador opaco de
 * `argos_admin_oauth` y de `argos_admin_session`, y la lista cerrada de correos de administración ya normalizados (minúsculas), leída solo de `app-config.ts` (INV-ARCH-006) y consultada en
 * CADA petición (EDGE-009-047). Opcional: sin él las rutas de `/api/admin/*` no existen (404).
 */
export interface AdminServices {
  readonly oidc: GoogleOidcPort;
  readonly entropy: OneTimeTokenEntropyPort;
  readonly allowedEmails: readonly string[];
}

/**
 * Ficha QR de emergencia (feature 012, Bloque D, #32, T1675): configuración ya validada por la composición (`emergency-config.ts`, INV-ARCH-006) y la entropía del token (puerto CSPRNG). `phoneHmacKey` es la
 * clave DEDICADA del teléfono (`PHONE_HMAC_KEY`); `publicBaseUrl` es la ÚNICA fuente de la URL del QR (`ARGOS_PUBLIC_BASE_URL`); la versión vigente del aviso y su entrada en vigor salen de `feature-012-limits.ts`.
 * Ausente: los casos de uso de la ficha fallan cerrados con un error interno.
 */
export interface EmergencyServices {
  readonly phoneHmacKey: string;
  /** 024 (T4174): clave LEGADA (`PHONE_HMAC_KEY`) cuando la vigente se deriva por HKDF; los `phone_hmac` ya guardados siguen validando con ella. `null`/ausente sin transicion. */
  readonly phoneHmacKeyPrevious?: string | null;
  readonly publicBaseUrl: string;
  readonly noticeVersion: string;
  readonly noticeEffectiveAt: string;
  /** 32 bytes de CSPRNG por llamada (`generateEmergencyToken`); la implementación real vive en infraestructura. */
  readonly entropy: { next32(): Uint8Array };
}

/**
 * Puerto mínimo del ciclo de vida de la ficha QR para el fallecimiento (feature 012, annex §10, `RAMA-T1683-02`). `onPetDeceased` corre DENTRO de la transacción que persiste `life_status = DECEASED`
 * (`tx`); si lanza, el fallecimiento revierte. `actorUserId` es quien marcó el fallecimiento (actor del evento `EMERGENCY_CARD_AUTO_DEACTIVATED`).
 */
export interface EmergencyCardLifecycle {
  onPetDeceased(petId: string, tx: RepositorySet, actorUserId: string): Promise<void>;
}

export interface ApplicationDeps {
  /**
   * Tope de hogares ACTIVOS por persona (feature 011, REQ-HOG11-004, INV-HOG11-001): lo inyecta la composición desde `MAX_HOUSEHOLDS_PER_USER` (`app-config.ts`, única fuente).
   * Lo leen crear hogar y aceptar invitación; ausente = la guarda no se evalúa (deps de pruebas ajenas a la feature).
   */
  readonly maxHouseholdsPerUser?: number;
  /**
   * Retención de delegados de `/admin` (feature 011, DEUDA-011-PURGA-DELEGADOS): la composición inyecta `ADMIN_DELEGATE_INVITATION_TTL_HOURS`, `ADMIN_DELEGATE_EXPIRED_INVITATION_RETENTION_DAYS` y
   * `ADMIN_DELEGATE_DISABLED_RETENTION_DAYS` de `app-config.ts` (única fuente, INV-ARCH-006). Ausente = el mantenimiento no purga delegados (falla cerrada).
   */
  readonly adminDelegateRetention?: { readonly invitationTtlHours: number; readonly expiredInvitationRetentionDays: number; readonly disabledRetentionDays: number };
  readonly uow: UnitOfWorkPort;
  readonly clock: ClockPort;
  readonly ids: IdGeneratorPort;
  readonly tokens: SecureTokenPort;
  readonly hasher: PasswordHasherPort;
  /** Hash ficticio con el coste de uno real; LoginUseCase lo verifica cuando el username no existe (INV-AUTH-006). */
  readonly dummyPasswordHash: string;
  /** Límite de frecuencia de invitaciones y exportaciones (ADR-002-12). */
  readonly rateLimiter: RateLimiterPort;
  /** Token efímero de confirmación de respaldo (REQ-ACC-002). */
  readonly backupTokens: BackupTokenPort;
  /** Auditoría de mutaciones (REQ-AUD-001): una fila por operación, en la transacción de la mutación (ADR-002-05). */
  readonly auditLog: AuditLogPort;
  /** Seudónimo HMAC del `entityId` de PET_ASSIGNMENT: `hmacUserId("<petId>:<householdId>", auditHmacSecret)`. */
  readonly auditPseudonym: AuditPseudonymPort;
  /** Clave hexadecimal (>= 32 bytes) de `ARGOS_AUDIT_HMAC_SECRET`; la entrega la composición, nunca el dominio (INV-ARCH-006). */
  readonly auditHmacSecret: string;
  /**
   * Clave seudonima de la cuota por correo (feature 017, AD-17-30): HMAC con el secreto DEDICADO `ARGOS_SCENE_QUOTA_HMAC_SECRET` (nunca el de auditoria). Lo conecta la composicion; sin el la generacion de
   * escenas falla cerrada.
   */
  readonly sceneQuotaKey?: SceneQuotaKeyPort;
  /** Identificadores de las filas de auditoría: generador aparte para no alterar la secuencia de ids de las entidades. */
  readonly auditIds: IdGeneratorPort;
  /** Medios (feature 004, REQ-GCS-003): almacenamiento de objetos y topes. Opcional hasta que la composición lo conecta. */
  readonly media?: MediaServices;
  /**
   * Parámetros de plataforma con caché (feature 005, REQ-PRM-002). Ausente en una composición sin ellos: rige el valor por defecto del código
   * (`PARAMETER_CATALOG`), nunca un valor cableado en el caso de uso.
   */
  readonly platformParameters?: PlatformParameterPort;
  /** Enlace veterinario (feature 005, US4): token, clave HMAC de IP y límite de tasa. Ausente: las rutas del enlace fallan cerrado. */
  readonly sharing?: SharingServices;
  /** Ganchos de privacidad de la escena (feature 006, T827, plan §1.2): los casos de uso de 002/004/005 los invocan en la transacción de la causa. Ausente: comportamiento actual de 001..005. */
  readonly sceneHooks?: ScenePrivacyHooksPort;
  /** Servicios de la escena (feature 006, T852). Ausente: los casos de uso de la escena fallan cerrado con un error interno. */
  readonly scene?: SceneServices;
  /** Asistente de IA del dueno (022, T3269). Ausente: sin rutas (404 uniforme). */
  readonly ai?: AiServices;
  /**
   * Foto opcional del cuidador (023, Bloque I, T3693, [GH:#112]): interruptor de disponibilidad, APAGADO por defecto (fail-closed). Solo `true` exacto activa los cuatro endpoints (`/care-actions/{id}/photo`, `/pets/{id}/care-photos`, `/care-links/photo`);
   * apagado, todos responden el 404 uniforme de su espacio. Lo fija la composicion desde `ARGOS_CARE_PHOTO_ENABLED` (decision de Neo, Nivel 2: activarlo en produccion exige antes la decision sobre la Politica de Privacidad, H-RAMA-FOT-03).
   */
  readonly carePhotoEnabled?: boolean;
  /**
   * Catalogo de Novedades publicadas (023, Bloque J, T3712, B-1/B-2; `content/novedades.json`): la composicion lo inyecta y el aviso por correo (`POST /api/admin/email/novedades-notice`) solo envia una version que EXISTE en el catalogo
   * y usa el titular de la pagina (no el tecleado). Obligatorio: la composicion de produccion no puede omitirlo (omitirlo no compila; nunca hay validacion silenciosa); `null` es la opcion EXPLICITA de las pruebas ajenas (sin validacion; el titular del cuerpo manda, como en 0.1.0).
   */
  readonly novedadesCatalog: ReadonlyArray<{ readonly version: string; readonly headline: string }> | null;
  /** Clave HMAC dedicada del correo de invitaciones y verificacion (023, Bloque F, C-4). Ausente (pruebas): cae a `auditHmacSecret`, version 1. */
  /** 024 (T4174): clave del proposito HKDF `registration-ticket` (32 bytes); firma los tickets nuevos y la legada (derivada de la auditoria) los verifica durante la transicion de 14 dias. */
  readonly registrationTicketKey?: Uint8Array;
  readonly inviteHmac?: { readonly secret: string; readonly version: number; readonly previous?: { readonly secret: string; readonly version: number } | null };
  /** Cifrado del correo de invitaciones PENDIENTES (023, Bloque F, D23-27; email-invitations 0.2.0). Ausente (sin `ARGOS_INVITE_EMAIL_ENC_KEY` en desarrollo): crear una invitacion falla cerrado y la lista responde un 5xx generico. */
  readonly inviteEmailCipher?: InviteEmailCipherPort;
  /** Claves de baja y supresion y verificador del webhook del proveedor (023, Bloque F, R4). Ausente (pruebas): claves fijas de desarrollo y webhook cerrado (401). */
  readonly emailLists?: EmailListsServices;
  /** Correo transaccional (023, Bloque F). Ausente: el envio de invitaciones por correo responde 503. */
  readonly email?: EmailServices;
  /** Acceso con Google (feature 008, T1121). Ausente: las operaciones de Google fallan cerrado. */
  readonly google?: GoogleServices;
  /** Portal de administración (feature 009, Fase 3). Ausente: no hay rutas de administración (404 uniforme). */
  readonly admin?: AdminServices;
  /** Log estructurado de servidor (feature 012, T1640): solo eventos operativos sin PII ni chip (p. ej. el aviso del 70 % del contador global). Ausente = sin aviso. */
  readonly structuredLog?: StructuredLogPort;
  /** Análisis antimalware de la evidencia de disputas (feature 012, T1641). Ausente: la subida de evidencia falla cerrada (503). */
  readonly malwareScanner?: MalwareScannerPort;
  /** Ficha QR de emergencia (feature 012, Bloque D, T1675). Ausente: los casos de uso de la ficha fallan cerrados. */
  readonly emergency?: EmergencyServices;
  /** Hook de fallecimiento de la ficha QR (feature 012, annex §10). Ausente: solo opera la reconciliación perezosa. */
  readonly emergencyLifecycle?: EmergencyCardLifecycle;
  /** Generador de ids de notificaciones (016, T2232). Ausente: el de auditoría (`auditIds`, CSPRNG en producción), para no alterar la secuencia de ids de las entidades. */
  readonly notificationIds?: IdGeneratorPort;
  /**
   * Planificador de la emisión best-effort posterior a la respuesta (016, `REQ-EMI16-009`): ejecuta la tarea fuera de la ruta crítica e impone `NOTIFICATION_BESTEFFORT_TIMEOUT_MS`; nunca propaga errores.
   * Ausente: una microtarea posterior a la respuesta (sin plazo).
   */
  readonly emitAfterResponse?: (task: () => Promise<void>) => void;
}

/** Puerto mínimo del log estructurado de servidor para eventos operativos. */
export interface StructuredLogPort {
  warn(event: string, fields: Readonly<Record<string, unknown>>): void;
}

interface ValidatorWithErrors {
  (data: unknown): boolean;
  errors?: ReadonlyArray<{ instancePath: string; message?: string; params: Record<string, unknown> }> | null;
}

/**
 * Regla 4 de la para las entradas que valida la capa de aplicación (LoginInput, InviteMemberInput), que no
 * tienen campos con x-sdd-error: todo fallo de esquema es ERR-SCHEMA-VALIDATION-FAILED con el campo afectado.
 * Ajv siempre llena `errors` cuando la validación falla.
 */
export function assertMatchesSchema<T>(schemaName: string, validator: unknown, value: unknown): T {
  const validate = validator as ValidatorWithErrors;
  if (validate(value)) return value as T;
  const error = validate.errors![0]!;
  const named = (error.params['missingProperty'] ?? error.params['additionalProperty']) as string | undefined;
  const field = named ?? error.instancePath.split('/')[1] ?? null;
  throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', `${schemaName}: ${field ?? '(raíz)'} ${String(error.message)}.`, field);
}

/**
 * Como `assertMatchesSchema`, pero un fallo sobre el valor de un campo con `x-sdd-error` (p. ej. `newPassword` de
 * ChangePasswordInput) lanza el código anotado en lugar de ERR-SCHEMA-VALIDATION-FAILED (regla 4).
 */
export function assertMatchesAnnotatedSchema<T>(schemaName: string, validator: unknown, value: unknown): T {
  const validate = validator as ValidatorWithErrors;
  if (validate(value)) return value as T;
  const error = validate.errors![0]!;
  const named = (error.params['missingProperty'] ?? error.params['additionalProperty']) as string | undefined;
  if (named === undefined) {
    const annotated = resolveFieldErrorCode(schemaName, error.instancePath);
    if (annotated !== undefined) throw new DomainError(annotated, undefined, error.instancePath.split('/')[1] ?? null);
  }
  const field = named ?? error.instancePath.split('/')[1] ?? null;
  throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', `${schemaName}: ${field ?? '(raíz)'} ${String(error.message)}.`, field);
}

export function toPublicProfile(account: UserAccount): UserPublicProfile {
  return { id: account.id, username: account.username, displayName: account.displayName, createdAt: account.createdAt };
}

/** Perfil propio (REQ-AUTH-004): añade correo, idioma y zona horaria; nunca el hash. Solo para el propio usuario. */
export function toSelfProfile(account: UserAccount): UserSelfProfile {
  return { ...toPublicProfile(account), email: account.email, preferredLanguage: account.preferredLanguage, timezone: account.timezone };
}

export async function publicProfilesById(repositories: RepositorySet, userIds: readonly string[]): Promise<Map<string, UserPublicProfile>> {
  const accounts = await repositories.users.listByIds([...new Set(userIds)]);
  return new Map(accounts.map((account) => [account.id, toPublicProfile(account)]));
}

export interface PetAccess {
  readonly pet: PetProfile;
  /** Rol efectivo del usuario sobre la mascota (REQ-RBAC-001); nunca nulo: sin rol la mascota no es visible. */
  readonly role: RbacRole;
}

/**
 * Rol efectivo del usuario sobre una mascota ya cargada: Propietario Legal, o el mayor rol de sus membresías ACTIVE en
 * los hogares donde la mascota está asignada (INV-ACC2-001). Null si no tiene acceso.
 */
export async function effectiveRoleOf(repositories: RepositorySet, userId: string, pet: PetProfile): Promise<RbacRole | null> {
  // 012 (REQ-OWN12-005, REQ-OWN12-010): el principal y todo co-propietario ACTIVE cuentan como Propietario Legal; se evalúa en CADA petición (sin caché de rol, EDGE-012-015).
  if (isOwnerOfPet(userId, { ownerUserId: pet.ownerUserId, coOwners: await repositories.coOwners.listByPet(pet.id) })) return 'OWNER';
  const assignments = await repositories.assignments.listByPet(pet.id);
  const memberships = (await repositories.households.listMembershipsOfUsers([userId])).map(toRoleMembership);
  return effectiveRole({ id: userId }, pet, memberships, assignments);
}

/** Mascota visible con el rol efectivo del usuario. */
export interface VisiblePet {
  readonly pet: PetProfile;
  readonly role: RbacRole;
}

/**
 * Mascotas visibles: las propias y las asignadas a hogares donde el usuario es miembro ACTIVE (REQ-PET2-002,
 * REQ-HOUSE2-004, INV-ACC2-001), cada una con su rol efectivo. Sin orden garantizado.
 * @implements REQ-PET2-002, REQ-HOUSE2-004, INV-ACC2-001
 */
export async function listVisiblePets(repositories: RepositorySet, userId: string): Promise<VisiblePet[]> {
  const pets = new Map<string, PetProfile>();
  for (const pet of await repositories.pets.listByOwners([userId])) pets.set(pet.id, pet);
  // 012: las mascotas donde el usuario es co-propietario ACTIVE (REQ-OWN12-005).
  const coOwned = (await repositories.coOwners.listByUser(userId)).filter((r) => r.status === 'ACTIVE');
  for (const row of coOwned) {
    if (pets.has(row.petId)) continue;
    const pet = await repositories.pets.findById(row.petId);
    if (pet !== null) pets.set(pet.id, pet);
  }
  const memberships = await repositories.households.listMembershipsOfUsers([userId]);
  for (const membership of memberships.filter((m) => m.status === 'ACTIVE')) {
    for (const assignment of await repositories.assignments.listByHousehold(membership.householdId)) {
      if (pets.has(assignment.petId)) continue;
      const pet = await repositories.pets.findById(assignment.petId);
      if (pet !== null) pets.set(pet.id, pet);
    }
  }
  const roleRows = memberships.map(toRoleMembership);
  const visible: VisiblePet[] = [];
  for (const pet of pets.values()) {
    const coOwners = coOwned.filter((row) => row.petId === pet.id);
    const role = isOwnerOfPet(userId, { ownerUserId: pet.ownerUserId, coOwners }) ? 'OWNER' : effectiveRole({ id: userId }, pet, roleRows, await repositories.assignments.listByPet(pet.id));
    if (role !== null) visible.push({ pet, role });
  }
  return visible;
}

/**
 * Candado de mascota (REQ-BOR-005, INV-REG-003, ADR-004-05): primera lectura de toda transacción que cree, edite, borre o supersede
 * registros, suba o borre medios o cambie el avatar. Si la mascota no existe no bloquea nada y el caso de uso responde ERR-PET-NOT-FOUND.
 * @implements REQ-BOR-005, INV-REG-003
 */
export async function lockPet(repositories: RepositorySet, petId: string): Promise<void> {
  await repositories.pets.findByIdForUpdate(petId);
}

/**
 * Candado de propietario y luego de mascota, en ESE orden (usuario → mascota, sin ciclos), para las transacciones que además validan la
 * cuota del propietario (REQ-BOR-005). El propietario se conoce leyendo la mascota; tras bloquearlo se vuelve a leer con el candado de la
 * mascota y, si el propietario cambió entre medias (traspaso), se repite con el nuevo (como máximo 3 intentos; después falla cerrado).
 * AD-17-07: la carrera agotada es previsible: 409 `ERR-REC-CONFLICT` (`DomainErrorV31`, texto accionable del catálogo 3.1.0), no el genérico.
 * @implements REQ-BOR-005, INV-REG-003, ERR-REC-CONFLICT
 */
export async function lockOwnerThenPet(repositories: RepositorySet, petId: string): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const unlocked = await repositories.pets.findById(petId);
    if (unlocked === null) return;
    await repositories.users.findByIdForUpdate(unlocked.ownerUserId);
    const locked = await repositories.pets.findByIdForUpdate(petId);
    if (locked === null || isPrincipalOfPet(unlocked.ownerUserId, locked)) return;
  }
  throw new DomainErrorV31('ERR-REC-CONFLICT');
}

/**
 * Mascota visible por el usuario (propietario o miembro ACTIVE de un hogar al que está asignada); si no existe o no es
 * visible, ERR-PET-NOT-FOUND (INV-PET-003, INV-ACC2-001).
 * @implements INV-ACC2-001, INV-PET-003, ERR-PET-NOT-FOUND
 */
export async function requireReadablePet(repositories: RepositorySet, userId: string, petId: string): Promise<PetAccess> {
  const pet = await repositories.pets.findById(petId);
  if (pet === null) throw new DomainError('ERR-PET-NOT-FOUND', undefined, 'petId');
  const role = await effectiveRoleOf(repositories, userId, pet);
  if (role === null) throw new DomainError('ERR-PET-NOT-FOUND', undefined, 'petId');
  return { pet, role };
}

/**
 * Mascota sobre la que el usuario puede ejecutar la acción de la matriz: no visible, ERR-PET-NOT-FOUND (404 antes
 * que 403); visible sin la acción, ERR-ACC-FORBIDDEN.
 * @implements REQ-RBAC-001, INV-ACC2-001, INV-ACC2-002, INV-PET-003, ERR-PET-NOT-FOUND, ERR-ACC-FORBIDDEN
 */
export async function requirePetAction(repositories: RepositorySet, userId: string, petId: string, action: PetAction): Promise<PetAccess> {
  const access = await requireReadablePet(repositories, userId, petId);
  if (!can(access.role, action)) throw new DomainError('ERR-ACC-FORBIDDEN', undefined, 'petId');
  return access;
}

/**
 * Tarjeta de mascota (PetCardView) con edad, resumen de alertas y último peso según INV-SORT-001.
 * @implements REQ-PET-002, REQ-PET-005
 */
/** Estado más grave entre vacunas y desparasitaciones; null si no hay registros evaluables (REQ-PET2-002). */
export function globalAlertStatusOf(summary: PetCardView['alertsSummary']): PetCardView['globalAlertStatus'] {
  if (summary.overdueCount > 0) return 'OVERDUE';
  if (summary.dueSoonCount > 0) return 'DUE_SOON';
  if (summary.upToDateCount > 0) return 'UP_TO_DATE';
  return null;
}

/**
 * REQ-FAL7-004: una mascota fallecida no genera alertas sanitarias nuevas; las entradas vigentes quedan sin alerta (`alert = null`) y las reemplazadas conservan la suya
 * (el historial de vacunas y desparasitaciones sigue visible, REQ-REC2-002). Vivas: sin cambios.
 * @implements REQ-FAL7-004, EDGE-007-019
 */
export function silenceAlertsOfDeceased<E extends { readonly alert: { readonly status: string } | null }>(deceased: boolean, entries: readonly E[]): E[] {
  return deceased ? entries.map((entry) => (entry.alert?.status === 'SUPERSEDED' ? entry : { ...entry, alert: null })) : [...entries];
}

/** La tarjeta del listado no lleva la biografía (REQ-BIO8-002); la escena tampoco la recibe (REQ-BIO8-003, INV-ESC6-010/017). */
const withoutBiography = (pet: PetProfile): PetProfile => {
  const { biography: _biography, ...rest } = pet;
  return rest;
};

/**
 * UNICO punto que evalua alertas sanitarias para una respuesta HTTP (AD-17-01, INV-BUG17-001/002, INV-SEC17-A2). Neutraliza ANTES de resumen, orden y conteos:
 * sin `READ_ALERTS` (solo `READER`) cada entrada lleva `alert: null` (tambien las reemplazadas) y el resumen es de ceros; el esquema no cambia.
 * El rol es el efectivo por mascota evaluado en la peticion.
 * @implements REQ-BUG17-002, INV-BUG17-001, INV-BUG17-002, AD-17-01, REQ-FAL7-004
 */
export function sanitaryAlertViewFor(role: RbacRole, deceased: boolean, records: Pick<PetRecordCollections, 'vaccinations' | 'dewormings'>, today: string) {
  const visible = can(role, 'READ_ALERTS');
  const hide = <E extends { readonly alert: { readonly status: string } | null }>(entries: readonly E[]): E[] => (visible ? [...entries] : entries.map((e) => ({ ...e, alert: null })));
  const evaluatedVaccinations = silenceAlertsOfDeceased(deceased, evaluateVaccinationAlerts(records.vaccinations, today));
  const evaluatedDewormings = silenceAlertsOfDeceased(deceased, evaluateDewormingAlerts(records.dewormings, today));
  // La particion vigentes/reemplazados se decide ANTES de ocultar: un READER ve el mismo historial que el OWNER, solo sin alertas (MEDIA-1 oracle T2313).
  const isSuperseded = (e: { readonly alert: { readonly status: string } | null }): boolean => e.alert?.status === 'SUPERSEDED';
  const vaccinations = hide(evaluatedVaccinations);
  const dewormings = hide(evaluatedDewormings);
  return {
    vaccinations,
    dewormings,
    currentVaccinations: hide(evaluatedVaccinations.filter((e) => !isSuperseded(e))),
    supersededVaccinations: hide(evaluatedVaccinations.filter(isSuperseded)),
    currentDewormings: hide(evaluatedDewormings.filter((e) => !isSuperseded(e))),
    supersededDewormings: hide(evaluatedDewormings.filter(isSuperseded)),
    alertsSummary: summarizeSanitaryAlerts(vaccinations, dewormings),
  };
}

export function buildPetCard(pet: PetProfile, owner: OwnerTag, role: RbacRole, records: PetRecordCollections, today: string, avatarVersion: number | null = null, avatarFocus: AvatarFocus | null = null): PetCardView {
  const weights = computeWeightEvolutionSeries(records.weights);
  const deceased = pet.lifeStatus === 'DECEASED';
  // REQ-FAL7-004: sin alertas ni conteo en `alertsSummary`/`globalAlertStatus` (valor neutro `null`: el cliente rotula «Sin alertas: mascota fallecida», EDGE-007-019).
  const { alertsSummary } = sanitaryAlertViewFor(role, deceased, records, today);
  return {
    profile: { ...normalizePetProfile(withoutBiography(pet)), avatarVersion, avatarFocus }, // REQ-BIO8-002: la biografía solo viaja en la ficha
    owner,
    myRole: role,
    permissions: petPermissionsFor(role),
    computedAge: computedAgeOf(pet, today), // REQ-FAL7-007
    alertsSummary,
    globalAlertStatus: globalAlertStatusOf(alertsSummary),
    latestWeightKg: weights[0]?.record.weightKg ?? null,
  };
}
