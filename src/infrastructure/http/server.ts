/**
 * Arranque de la API local: lee la configuración (INV-ARCH-006), abre SQLite con sus migraciones,
 * compone los adaptadores de producción y escucha solo en 127.0.0.1. Los registros de Fastify ocultan cookies y salen
 * como JSON con `severity` (Cloud Logging); `SIGTERM` cierra el servidor en <= 7 s (REQ-CLD-006, REQ-CLD-008).
 *
 * @implements INV-ARCH-004, INV-ARCH-006, INV-AUTH-003, INV-AUTH-006
 */

import { withNotificationEmail } from '../../application/use-cases/notification-email-dispatch.ts';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { createCachedPlatformParameterPort } from '../../application/platform-parameters/cached-platform-parameter.ts';
import type { PlatformParameterRepositoryPort } from '../../application/ports/platform-parameter.port.ts';
import type { UnitOfWorkPort } from '../../application/ports/unit-of-work.port.ts';
import { NOTIFICATION_BESTEFFORT_TIMEOUT_MS } from '../../domain/platform/feature-016-limits.ts';
import { RunSceneGenerationUseCase } from '../../application/use-cases/scene-run-use-case.ts';
import { SceneLifecycleHooks } from '../../application/use-cases/scene-lifecycle-hooks.ts';
import { EmergencyCardLifecycleHook } from '../../application/use-cases/emergency-support.ts';
import type { ApplicationDeps } from '../../application/use-cases/use-case-support.ts';
import { CryptoSecureTokenAdapter } from '../adapters/crypto-secure-token.adapter.ts';
import { DeterministicMalwareScannerAdapter } from '../adapters/deterministic-malware-scanner.adapter.ts';
import { CryptoOneTimeTokenEntropyAdapter } from '../adapters/crypto-one-time-token-entropy.adapter.ts';
import { CryptoUuidAdapter } from '../adapters/crypto-uuid.adapter.ts';
import { HmacAuditPseudonymAdapter } from '../adapters/hmac-audit-pseudonym.adapter.ts';
import { HmacSceneQuotaKeyAdapter } from '../adapters/hmac-scene-quota-key.adapter.ts';
import { RepositoryAuditLogAdapter } from '../adapters/repository-audit-log.adapter.ts';
import { Sha256BackupTokenAdapter } from '../adapters/sha256-backup-token.adapter.ts';
import { SlidingWindowRateLimiterAdapter, rateLimitsFrom } from '../adapters/sliding-window-rate-limiter.adapter.ts';
import { ScryptPasswordHasherAdapter } from '../adapters/scrypt-password-hasher.adapter.ts';
import { SystemClockAdapter } from '../adapters/system-clock.adapter.ts';
import { UsageCountingEmailSender } from '../adapters/usage-counting-email-sender.adapter.ts';
import { ADMIN_GOOGLE_CALLBACK_PATH, DEVELOPMENT_AUDIT_HMAC_SECRET, TEST_SCENE_QUOTA_HMAC_SECRET, loadAppConfig, type AppConfig } from '../config/app-config.ts';
import { DEVELOPMENT_SHARE_IP_HMAC_SECRET, loadShareConfig } from '../config/share-config.ts';
import { loadEmergencyServicesFromProcess } from '../config/emergency-config.ts';
import { CryptoTokenGenerator } from '../adapters/crypto-token-generator.adapter.ts';
import { SharedAccessLimiter } from '../../application/sharing/shared-access-limiter.ts';
import type { MediaStoragePort } from '../../application/ports/media-storage.port.ts';
import { runMaintenance, type MediaQueueResult } from '../../application/use-cases/maintenance-use-cases.ts';
import { buildApp } from './app.ts';
import { mediaBucketHost } from './plugins/security-headers.ts';
import { cloudLoggerOptions, redactSecrets } from './cloud-logging.ts';
import { installShutdownHandlers } from './graceful-shutdown.ts';
import { createGoogleOidcPort } from './google-oidc-verify.ts';
import { createRouteOidcVerifier, type OidcVerifierOptions } from './oidc-verify.ts';
import { composeSceneServices, type SceneCompositionOptions } from './scene-composition.ts';
import { createSceneGlobalQuotaMaxReader, createSceneGlobalPeriodQuotaMaxReader, createSceneProviderParametersReader, createScenePromptBlocksReader, loadSceneProviderParameters } from '../config/scene-provider-parameters.ts';
import type { SceneGlobalQuotaPort } from '../../application/ports/scene-global-quota.port.ts';
import type { SqlSceneGlobalQuotaDeps } from '../persistence/scene-global-quota.ts';
import { registerMaintenanceRoute } from './routes/maintenance-routes.ts';
import { registerSceneWorkerRoute } from './routes/scene-worker.routes.ts';
import { loadAiConfig, loadLocalAiAccessToken } from '../config/ai-config.ts';
import { loadEmailConfig } from '../config/email-config.ts';
import { loadEmailListsConfig } from '../config/email-lists-config.ts';
import { HmacUnsubscribeLinks, RepositoryEmailSuppression } from '../../application/use-cases/email-lists.ts';
import { ResendWebhookVerifier } from '../adapters/resend-webhook-verifier.adapter.ts';
import { assertLegacySecretsPresent, derivedKeyring, loadMasterKeyConfig } from '../config/master-key.ts';
import { loadInviteHmacConfig } from '../config/invite-hmac-config.ts';
import { loadInviteEmailEncConfig } from '../config/invite-email-enc-config.ts';
import { AesGcmInviteEmailCipher } from '../adapters/aes-gcm-invite-email-cipher.adapter.ts';
import { ResendEmailSender } from '../adapters/resend-email-sender.adapter.ts';
import { composeAiServices } from './ai-composition.ts';
import { NOVEDADES } from '../../domain/novedades/novedades-content.ts';

/**
 * Opciones del logger de producción: `cookie` de la petición y `set-cookie` de la respuesta se ocultan (INV-AUTH-003).
 * Se exportan para que `tests/security/` las ejerza con una salida capturada (H-113-5).
 * @implements INV-AUTH-003
 */
export const PRODUCTION_LOGGER_OPTIONS = cloudLoggerOptions();

/**
 * Persistencia por `config.dbDriver` (REQ-PG-010, SC-CLD-011): carga dinámica, de modo que con postgres solo se cargan
 * postgres-* y `pg`, y con sqlite solo sqlite-* y better-sqlite3. `memory` sigue el camino de sqlite (sin cambios).
 * Un 55P03 (lock_timeout) no se traduce: se propaga y `registerProblemDetails` responde 500 ERR-INTERNAL-UNEXPECTED
 * (el catálogo v2.1.1 no tiene 503; un código nuevo es cambio de contrato Nivel 3). No se registra `config` ni la URL.
 */
interface ComposedPersistence {
  readonly uow: UnitOfWorkPort;
  readonly parameters: PlatformParameterRepositoryPort;
  /** Contador global mensual de la escena sobre `platform_parameters` (T948); solo se usa con el driver `real`. */
  readonly sceneGlobalQuota: (deps: SqlSceneGlobalQuotaDeps) => SceneGlobalQuotaPort;
  readonly close: () => Promise<void>;
  readonly checkReady: () => Promise<void>;
}

async function composePersistence(config: AppConfig): Promise<ComposedPersistence> {
  if (config.dbDriver === 'postgres') {
    if (config.databaseUrl === null) throw new Error('DATABASE_URL ausente con ARGOS_DB_DRIVER=postgres');
    const { createPostgresPool, closePool } = await import('../persistence/postgres/postgres-database.ts');
    const { PostgresUnitOfWork } = await import('../persistence/postgres/postgres-unit-of-work.ts');
    const { createPostgresRepositories } = await import('../persistence/postgres/postgres-repositories.ts');
    const { SqlPlatformParameterRepository } = await import('../persistence/platform-parameter-repository.ts');
    const { SqlSceneGlobalQuota } = await import('../persistence/scene-global-quota.ts');
    const pool = createPostgresPool({ connectionString: config.databaseUrl, pgPoolMax: config.pgPoolMax });
    // Hasta T464: solo SELECT 1 (REQ-PG-013: nunca consulta schema_migrations en /healthz ni al arrancar).
    return {
      uow: new PostgresUnitOfWork(pool, createPostgresRepositories),
      parameters: SqlPlatformParameterRepository.forPostgres(pool),
      sceneGlobalQuota: (deps) => SqlSceneGlobalQuota.forPostgres(pool, deps),
      close: () => closePool(pool),
      checkReady: async () => void (await pool.query('SELECT 1')),
    };
  }
  const { openSqliteDatabase, assertSchemaReady } = await import('../persistence/sqlite/sqlite-database.ts');
  const { SqliteUnitOfWork } = await import('../persistence/sqlite/sqlite-unit-of-work.ts');
  const { SqlPlatformParameterRepository } = await import('../persistence/platform-parameter-repository.ts');
  const { SqlSceneGlobalQuota } = await import('../persistence/scene-global-quota.ts');
  const db = openSqliteDatabase(config.databasePath);
  return {
    uow: new SqliteUnitOfWork(db),
    parameters: SqlPlatformParameterRepository.forSqlite(db),
    sceneGlobalQuota: (deps) => SqlSceneGlobalQuota.forSqlite(db, deps),
    close: async () => void db.close(),
    checkReady: async () => assertSchemaReady(db),
  };
}

/**
 * Almacenamiento de objetos por `config.mediaDriver` (REQ-GCS-003). Con `gcs` se construye `GcsMediaStorageAdapter` con el bucket de
 * `app-config.ts` (único lector del entorno; las credenciales vienen de la cuenta de ejecución, sin llaves) y con `memory` el
 * adaptador de memoria (desarrollo y pruebas). Ambos se cargan por importación dinámica: el SDK solo se evalúa con `gcs`.
 * El bundle de producción incluye `@google-cloud/storage`; REQ-SEC-005 se precisó en `build-server.spec.ts` (opción a, aprobada por Neo).
 */
async function composeMediaStorage(config: AppConfig, now: () => Date): Promise<MediaStoragePort | null> {
  if (config.mediaDriver === 'gcs') {
    if (config.mediaBucket === null) throw new Error('ARGOS_MEDIA_BUCKET es obligatoria con ARGOS_MEDIA_DRIVER=gcs');
    const { GcsMediaStorageAdapter, createGcsStorage } = await import('../adapters/gcs-media-storage.adapter.ts');
    return new GcsMediaStorageAdapter({ storage: createGcsStorage(), bucket: config.mediaBucket, now });
  }
  const { MemoryMediaStorageAdapter } = await import('../adapters/memory-media-storage.adapter.ts');
  return new MemoryMediaStorageAdapter({ now });
}

/**
 * Compone la aplicación con los adaptadores de producción sobre la persistencia de `config.dbDriver`.
 * @implements INV-AUTH-003, INV-AUTH-006
 */
export interface ProductionAppOptions {
  /** Carpeta de estáticos; por defecto `<cwd>/dist` (WORKDIR /app en la imagen). */
  readonly staticRoot?: string;
  /** Sustituye la sonda de /readyz (solo pruebas); por defecto la de la persistencia activa. */
  readonly checkReady?: () => Promise<void>;
  /**
   * Clave HMAC dedicada de la IP del enlace veterinario (`ARGOS_SHARE_IP_HMAC_SECRET`, feature 005). Ausente: en local (host 127.0.0.1) rige la clave fija de
   * desarrollo; en producción (host 0.0.0.0) el enlace queda DESACTIVADO (sin `deps.sharing`: la creación falla cerrada y la ruta pública responde el 404 uniforme).
   */
  readonly shareIpHmacSecret?: string | null;
  /** JWKS inyectado para verificar los tokens OIDC de las rutas internas (solo pruebas); por defecto el JWKS público de Google. */
  readonly oidcJwks?: NonNullable<OidcVerifierOptions['jwks']>;
  /** `fetch` de Cloud Tasks y de Vertex AI con el driver `real` (solo pruebas); por defecto el global. */
  readonly sceneFetch?: typeof fetch;
  /** `fetch` del canje en el token endpoint de Google y JWKS del `id_token` (solo pruebas); por defecto el global y el JWKS público de Google. */
  readonly googleFetch?: typeof fetch;
  readonly googleJwks?: NonNullable<Parameters<typeof createGoogleOidcPort>[0]['jwks']>;
}

export async function createProductionApp(config: AppConfig, logger: boolean = true, options: ProductionAppOptions = {}): Promise<FastifyInstance> {
  const staticRoot = options.staticRoot ?? resolve(process.cwd(), 'dist');
  const serveStatic = options.staticRoot !== undefined || existsSync(resolve(staticRoot, 'index.html'));
  // En producción (host 0.0.0.0) sin dist/index.html o sin dist/admin.html (dist viejo: el portal no puede caer en la app de usuarios, INV-ADM9-002) falla cerrado; en desarrollo se omiten los estáticos.
  if (!serveStatic && config.host === '0.0.0.0') throw new Error('Falta dist/index.html: ejecute el build del frontend');
  if (options.staticRoot === undefined && serveStatic && config.host === '0.0.0.0' && !existsSync(resolve(staticRoot, 'admin.html'))) throw new Error('Falta dist/admin.html: ejecute el build del frontend');
  const persistence = await composePersistence(config);
  const hasher = new ScryptPasswordHasherAdapter();
  const ids = new CryptoUuidAdapter();
  const tokens = new CryptoSecureTokenAdapter();
  const clock = new SystemClockAdapter(config.appTimezone);
  const mediaStorage = await composeMediaStorage(config, () => new Date(clock.nowIsoTimestamp()));
  // Parámetros de plataforma con caché de <= 60 s por instancia (REQ-PRM-002, D5-07); el aviso lleva clave y motivo, nunca el valor (EDGE-005-03).
  const logging: { app: FastifyInstance | null } = { app: null };
  const platformParameters = createCachedPlatformParameterPort({
    repository: persistence.parameters,
    clock,
    warn: (warning) => logging.app?.log.warn({ platformParameter: warning }, 'parámetro de plataforma ausente o inválido: se usa el valor por defecto del código'),
  });
  // 006 (Fase 14, T948/T952): con el driver real, modelo, región y tope global salen de `platform_parameters` (respaldo en el entorno de `config.scene`); una fila inválida
  // rechaza el arranque (nombra la clave, no el valor). El contador global descuenta con una sola sentencia atómica y falla cerrado.
  const sceneProvider: Pick<SceneCompositionOptions, 'providerParameters' | 'readProviderParameters' | 'globalQuota' | 'fetch'> = {};
  if (config.scene.driver === 'gemini-api' && mediaStorage !== null) {
    // T1314 (D9-30 (7)): en local con `gemini-api` rige tambien el contador `scene.global_quota_max` (excepcion 006-bis); sin Vertex no hay lector de region.
    const providerParameters = await loadSceneProviderParameters(persistence.parameters, config.scene);
    const readMax = createSceneGlobalQuotaMaxReader(persistence.parameters, providerParameters.globalQuotaMax);
    const readPeriodMax = createSceneGlobalPeriodQuotaMaxReader(persistence.parameters);
    Object.assign(sceneProvider, { providerParameters, globalQuota: persistence.sceneGlobalQuota({ readMax, readPeriodMax, now: () => clock.nowIsoTimestamp() }), ...(options.sceneFetch === undefined ? {} : { fetch: options.sceneFetch }) });
  }
  if (config.scene.driver === 'real' && mediaStorage !== null) {
    const providerParameters = await loadSceneProviderParameters(persistence.parameters, config.scene);
    const readMax = createSceneGlobalQuotaMaxReader(persistence.parameters, providerParameters.globalQuotaMax);
    const readPeriodMax = createSceneGlobalPeriodQuotaMaxReader(persistence.parameters);
    Object.assign(sceneProvider, {
      providerParameters,
      readProviderParameters: createSceneProviderParametersReader({ repository: persistence.parameters, env: config.scene, now: () => Date.parse(clock.nowIsoTimestamp()) }),
      globalQuota: persistence.sceneGlobalQuota({ readMax, readPeriodMax, now: () => clock.nowIsoTimestamp() }),
      ...(options.sceneFetch === undefined ? {} : { fetch: options.sceneFetch }),
    });
  }
  // 006 (T873): generador simulado y despachador en proceso en desarrollo y CI; el worker se resuelve perezosamente porque necesita las `deps` que contienen la escena.
  const sceneRunner: { current: RunSceneGenerationUseCase | null } = { current: null };
  const runScene = (job: { sceneId: string; attemptId: string }, signal: AbortSignal) => sceneRunner.current!.execute(job, signal);
  const shareSecret = options.shareIpHmacSecret ?? (config.host === '0.0.0.0' ? null : DEVELOPMENT_SHARE_IP_HMAC_SECRET);
  // 012 (Bloque D, #32): sin `PHONE_HMAC_KEY` la ficha no se compone (null); con ella se validan la clave y `ARGOS_PUBLIC_BASE_URL` y un valor inválido detiene el arranque (EmergencyConfigError).
  // 022/006 (orden de Neo 2026-12-09): respaldo de DESARROLLO del token de Vertex, universal (Asistente y Escenas); `null` con NODE_ENV=production o sin variable (entonces rige el metadata server).
  const localAccessToken = loadLocalAiAccessToken();
  // 023 (Bloque F, T3625): correo real por Resend (fetch directo). Sin `EMAIL_DRIVER` el correo queda DESCONECTADO y se avisa aqui, en voz alta (no hay adaptador nulo en runtime); `resend` sin clave o remitente no arranca.
  const emailConfig = loadEmailConfig();
  if (emailConfig === null) console.warn('[email] EMAIL_DRIVER no definido: el correo esta DESCONECTADO; las invitaciones por correo responden 503 hasta configurar EMAIL_DRIVER=resend, RESEND_API_KEY y EMAIL_FROM.');
  // 024 (T4173, DEUDA-024-CONSOLIDAR-SECRETS-GCP): clave maestra HKDF; en produccion o con correo conectado, sin maestra valida la aplicacion NO arranca y no cae a secretos legados (INV-024-006).
  const master = loadMasterKeyConfig({ emailConnected: emailConfig !== null });
  // 024 (MEDIA-1, orden de Neo): ventana de migracion abierta = en produccion se exigen tambien las variables legadas (_PREV de la doble verificacion); sin ellas no arranca y se registra el motivo (solo nombres).
  assertLegacySecretsPresent();
  const emergency = loadEmergencyServicesFromProcess(config.publicBaseUrl, master);
  if (master.source === 'development') console.warn('[secrets] ARGOS_MASTER_KEY no definida: rige la clave maestra CONSTANTE de desarrollo (nunca en produccion ni con correo conectado).');
  const auditHmacSecret = config.auditHmacSecret ?? DEVELOPMENT_AUDIT_HMAC_SECRET;
  // 023 F (C-4): clave dedicada del correo de invitaciones; obligatoria con Resend, distinta de la de auditoria.
  const inviteHmac = loadInviteHmacConfig({ emailConnected: emailConfig !== null, auditSecret: auditHmacSecret, master });
  // 023 F R4 (T3761/T3763): claves PROPIAS de la baja en un clic y de la supresion (distintas entre si, de invitaciones y de auditoria) y secreto del webhook de Resend; solo por entorno.
  const emailLists = loadEmailListsConfig({ emailConnected: emailConfig !== null, auditSecret: auditHmacSecret, inviteSecret: inviteHmac.secret, master });
  // 023 F (email-invitations 0.2.0, D23-27): clave de CIFRADO del correo de las invitaciones pendientes; secreto NUEVO, distinto de todas las claves HMAC. Obligatoria con Resend y en produccion (arranque cerrado); sin ella en desarrollo la creacion falla cerrado.
  const inviteEmailEnc = loadInviteEmailEncConfig({
    emailConnected: emailConfig !== null,
    master,
    forbiddenSecrets: [auditHmacSecret, inviteHmac.secret, emailLists.unsubscribeKey.secret, emailLists.suppressionKey.secret, emailLists.previousUnsubscribeKey?.secret ?? '', emailLists.previousSuppressionKey?.secret ?? ''],
  });
  if (inviteEmailEnc === null) console.warn('[email] ARGOS_INVITE_EMAIL_ENC_KEY no definida: crear invitaciones por correo falla y la lista de pendientes no se muestra hasta definirla (openssl rand -hex 32).');
  const publicBaseUrl = config.publicBaseUrl ?? `http://127.0.0.1:${config.port}`;
  // B-R4-03: con Resend, una base no https hace que el correo de notificacion y de lista no salga (falla cerrado: sin List-Unsubscribe https); se avisa en voz alta, sin imprimir la URL.
  if (emailConfig !== null && !publicBaseUrl.startsWith('https://')) console.warn('[email] ARGOS_PUBLIC_BASE_URL no es https: los correos de notificacion y de lista (List-Unsubscribe https obligatorio) NO se enviaran hasta usar una base https.');
  const deps: ApplicationDeps = {
    // 023 F R3 (T3753): el despachador del correo de notificaciones se suscribe a la UoW (entrega tras el commit, fuera de la ruta crítica); sin `deps.email` no entrega nada.
    uow: withNotificationEmail(persistence.uow, () => deps),
    clock,
    ids,
    tokens,
    hasher,
    dummyPasswordHash: await hasher.createDummyHash(),
    rateLimiter: new SlidingWindowRateLimiterAdapter(ids, rateLimitsFrom(config)),
    backupTokens: new Sha256BackupTokenAdapter(tokens),
    auditLog: new RepositoryAuditLogAdapter(),
    auditPseudonym: new HmacAuditPseudonymAdapter(),
    auditHmacSecret,
    inviteHmac,
    registrationTicketKey: derivedKeyring(master, 'registration-ticket').current.bytes,
    ...(inviteEmailEnc === null ? {} : { inviteEmailCipher: new AesGcmInviteEmailCipher(inviteEmailEnc.current, inviteEmailEnc.previous) }),
    emailLists: { unsubscribeKey: emailLists.unsubscribeKey, suppressionKey: emailLists.suppressionKey, previousUnsubscribeKey: emailLists.previousUnsubscribeKey, previousSuppressionKey: emailLists.previousSuppressionKey, webhook: new ResendWebhookVerifier(emailLists.webhookSecret) },
    // 017 (AD-17-30): clave de la cuota por correo con el secreto DEDICADO (arranque cerrado fuera de test; solo con NODE_ENV=test cae a la clave fija de pruebas).
    sceneQuotaKey: new HmacSceneQuotaKeyAdapter(config.scene.quotaHmacSecret ?? TEST_SCENE_QUOTA_HMAC_SECRET),
    auditIds: ids,
    // 016 (T2232, REQ-EMI16-009): la emisión best-effort corre DESPUÉS de la respuesta (siguiente turno del bucle de eventos) con el plazo firmado de 2 s; vencido, se abandona y se registra sin identificadores.
    emitAfterResponse: (task) => {
      setImmediate(() => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const deadline = new Promise<'TIMEOUT'>((resolve) => {
          timer = setTimeout(() => resolve('TIMEOUT'), NOTIFICATION_BESTEFFORT_TIMEOUT_MS);
        });
        void Promise.race([task(), deadline])
          .then((outcome) => {
            if (outcome === 'TIMEOUT') console.error('[notifications] emisión best-effort abandonada por plazo');
          })
          .finally(() => clearTimeout(timer));
      });
    },
    platformParameters,
    // 008 (T1121, REQ-SSO8-007): acceso con Google solo con las tres variables GOOGLE_OAUTH_*; sin ellas las operaciones de Google fallan cerrado.
    ...(config.google === undefined
      ? {}
      : {
          google: {
            oidc: createGoogleOidcPort({ clientId: config.google.clientId, clientSecret: config.google.clientSecret, redirectUri: config.google.redirectUri, ...(options.googleFetch === undefined ? {} : { fetch: options.googleFetch }), ...(options.googleJwks === undefined ? {} : { jwks: options.googleJwks }) }),
            entropy: new CryptoOneTimeTokenEntropyAdapter(),
          },
        }),
    // 009 (Fase 3, #19; Enmienda 009-A): portal de administración con el MISMO cliente de Google pero la URI de redirección PROPIA, fija por entorno (origen de `GOOGLE_OAUTH_REDIRECT_URI`
    // más la ruta fija de administración; nunca derivada de `Host`). Lista cerrada de correos solo desde `app-config.ts` (INV-ARCH-006); vacía = nadie entra (falla cerrado).
    ...(config.google === undefined
      ? {}
      : {
          admin: {
            oidc: createGoogleOidcPort({ clientId: config.google.clientId, clientSecret: config.google.clientSecret, redirectUri: new URL(ADMIN_GOOGLE_CALLBACK_PATH, config.google.redirectUri).toString(), ...(options.googleFetch === undefined ? {} : { fetch: options.googleFetch }), ...(options.googleJwks === undefined ? {} : { jwks: options.googleJwks }) }),
            entropy: new CryptoOneTimeTokenEntropyAdapter(),
            allowedEmails: config.adminEmails,
          },
        }),
    // 012 (T1636, REQ-CHP12-008): antimalware de la evidencia de disputa. En desarrollo y CI (driver de medios en memoria) el adaptador determinista; en producción el puerto queda SIN adaptador
    // hasta aprovisionar ClamAV (condición bloqueante de release) y la apertura de disputas falla cerrado con 503 (ERR-OWN12-RETRYABLE).
    ...(config.mediaDriver === 'memory' ? { malwareScanner: new DeterministicMalwareScannerAdapter() } : {}),
    ...(emergency === null ? {} : { emergency, emergencyLifecycle: new EmergencyCardLifecycleHook(() => deps) }),
    // 006 (T862..T868): ganchos de privacidad de la escena en la transacción de la causa; sin escena no hay efecto (INV-ESC6-019).
    sceneHooks: new SceneLifecycleHooks(),
    // 022 (T3269): asistente de IA del dueno; `fake` por defecto y apagado (`ai.owner.enabled=false`) hasta que Neo lo encienda; el driver real no arranca sin el acta de T3275.
    ...(emailConfig === null ? {} : { email: { sender: new UsageCountingEmailSender(new ResendEmailSender({ apiKey: emailConfig.apiKey, from: emailConfig.from }), persistence.uow, () => clock.nowIsoTimestamp()), publicBaseUrl, adminNoticeRecipients: config.adminEmails, suppression: new RepositoryEmailSuppression(persistence.uow, () => emailLists.suppressionKey, () => emailLists.previousSuppressionKey), unsubscribe: new HmacUnsubscribeLinks(publicBaseUrl, () => emailLists.unsubscribeKey), requireUnsubscribe: true } }),
    novedadesCatalog: NOVEDADES, // 023 Bloque J (B-1/B-2): el aviso de Novedades solo envia versiones del contenido y con su titular
    carePhotoEnabled: config.carePhotoEnabled, // 023 Bloque I: foto opcional del cuidador; defecto ON (orden de Neo); solo ARGOS_CARE_PHOTO_ENABLED=false la apaga
    ai: composeAiServices(loadAiConfig(), persistence.parameters, () => Date.parse(clock.nowIsoTimestamp()), localAccessToken),
    ...(mediaStorage === null ? {} : { scene: composeSceneServices(config, { run: runScene, ...(localAccessToken === null ? {} : { getAccessToken: async (): Promise<string> => localAccessToken, localInProcessDispatch: true }), readPromptBlocks: createScenePromptBlocksReader({ repository: persistence.parameters, now: () => Date.parse(clock.nowIsoTimestamp()) }), ...sceneProvider, selectionSource: { repository: persistence.parameters, now: () => Date.parse(clock.nowIsoTimestamp()) } }) }),
    ...(shareSecret === null ? {} : { sharing: { tokens: new CryptoTokenGenerator(), ipHmacSecret: shareSecret, limiter: new SharedAccessLimiter(), petsCreateEnabled: config.sharePetsCreateEnabled } }),
    ...(mediaStorage === null
      ? {}
      : {
          media: {
            storage: mediaStorage,
            limits: {
              maxBytes: config.mediaMaxBytes,
              maxBytesPerOwner: config.mediaMaxBytesPerOwner,
              maxConcurrentUploads: config.mediaMaxConcurrentUploads,
              signedUrlTtlSeconds: config.mediaSignedUrlTtlSeconds,
            },
          },
        }),
  };
  sceneRunner.current = new RunSceneGenerationUseCase(deps);
  const app = await buildApp({
    deps,
    cookieSecure: config.cookieSecure,
    publicBaseUrl: config.publicBaseUrl ?? `http://127.0.0.1:${config.port}`,
    logger: logger && PRODUCTION_LOGGER_OPTIONS,
    // Un solo salto de confianza detrás de Cloud Run (REQ-CLD-003); `true` permitiría falsificar X-Forwarded-For.
    // T1417 (D10-03): saltos de confianza por config (semántica `hop < N` de app.ts); en desarrollo local (host 127.0.0.1) no se confía en XFF (H-04). Nunca `true`.
    // 018 (B9, H-018-B6-02, EDGE-018-009): `X-Forwarded-For` solo es fiable si la petición pasó por el borde (Cloudflare/Cloud Run); sin `ARGOS_ORIGIN_VERIFY_SECRET` (solo development/test: en production/staging es obligatorio, T2515)
    // no se confía en ningún salto y `request.ip` es el socket, de modo que rotar la cabecera no resetea los límites por IP. El valor de ARGOS_TRUST_PROXY_HOPS en producción lo decide Neo y no cambia aquí.
    trustProxy: config.host === '0.0.0.0' && config.originVerifySecret !== null ? config.trustProxyHops : false,
    checkReady: options.checkReady ?? persistence.checkReady,
    ...(serveStatic ? { staticRoot } : {}),
    // CSP con el host del bucket de medios solo con el driver gcs (T564, E3-03, SC-ALM-012).
    ...(config.mediaDriver === 'gcs' && config.mediaBucket !== null ? { mediaHost: mediaBucketHost(config.mediaBucket) } : {}),
    // Ruta de desarrollo `/__dev/media/…` solo con el adaptador de memoria; la configuración ya impide ese driver con NODE_ENV=production (T566).
    ...(config.mediaDriver === 'memory' && mediaStorage !== null ? { devMedia: { storage: mediaStorage } } : {}),
    // Bloqueo de acceso directo a *.run.app cuando el secreto compartido con Cloudflare está configurado.
    ...(config.originVerifySecret === null ? {} : { originVerifySecret: config.originVerifySecret }),
  });
  logging.app = app;
  app.addHook('onClose', () => persistence.close());
  // Solo con postgres (REQ-SEC-007): sin identidad configurada no hay ruta (404). El token OIDC del Scheduler se verifica con jose (createRouteOidcVerifier, T486): firma, issuer, audiencia y correo.
  if (config.dbDriver === 'postgres' && config.schedulerEmail !== null && config.oidcAudience !== null) {
    registerMaintenanceRoute(app, {
      verifyOidc: createRouteOidcVerifier('/internal/maintenance', { audience: config.oidcAudience, ...(options.oidcJwks === undefined ? {} : { jwks: options.oidcJwks }) }),
      runMaintenance: () => runMaintenance(deps, (queue) => logMediaQueue(app, queue)),
      schedulerEmail: config.schedulerEmail,
    });
  }
  // 006 (REQ-ESC6-033): la ruta del worker solo existe con la cuenta de la cola y la URL del worker configuradas; audiencia = ARGOS_SCENE_WORKER_URL, correo exacto de la cuenta.
  if (deps.scene !== undefined && config.scene.tasksServiceAccountEmail !== null && config.scene.workerUrl !== null) {
    registerSceneWorkerRoute(app, {
      verifyOidc: createRouteOidcVerifier('/internal/scene-worker', { audience: config.scene.workerUrl, ...(options.oidcJwks === undefined ? {} : { jwks: options.oidcJwks }) }),
      expectedEmail: config.scene.tasksServiceAccountEmail,
      run: runScene,
      genTimeoutSeconds: config.scene.genTimeoutSeconds,
    });
  }
  maintenanceDeps.set(app, deps);
  return app;
}

/** Resultado de la cola de borrado de medios: solo conteos (E3-04); con filas de más de 48 h es una alerta para Neo (REQ-GCS-004). */
function logMediaQueue(app: FastifyInstance, queue: MediaQueueResult): void {
  if (queue.overdue > 0) app.log.warn({ mediaQueue: queue }, 'cola de borrado de medios con filas de más de 48 h');
  else app.log.info({ mediaQueue: queue }, 'cola de borrado de medios');
}

/** Dependencias de cada app de producción, para que `startServer` programe el mantenimiento sin tocar las pruebas. */
const maintenanceDeps = new WeakMap<FastifyInstance, ApplicationDeps>();
const MAINTENANCE_INTERVAL_MS = 24 * 60 * 60 * 1000;

/**
 * ADR-002-14: una pasada al arrancar y otra cada 24 h. Solo se registran conteos (nunca ids ni hashes) y un fallo no
 * detiene el servidor.
 * @implements REQ-AUD-001, INV-AUD-001
 */
function scheduleMaintenance(app: FastifyInstance, deps: ApplicationDeps): void {
  const pass = () =>
    runMaintenance(deps, (queue) => logMediaQueue(app, queue)).then(
      (counts) => app.log.info({ maintenance: counts }, 'mantenimiento ADR-002-14'),
      () => app.log.warn('mantenimiento ADR-002-14 falló; se reintenta en la siguiente pasada'),
    );
  void pass();
  const timer = setInterval(() => void pass(), MAINTENANCE_INTERVAL_MS);
  timer.unref();
  app.addHook('onClose', async () => clearInterval(timer));
}

/** @implements INV-ARCH-006 */
export async function startServer(config: AppConfig = loadAppConfig()): Promise<FastifyInstance> {
  const app = await createProductionApp(config, true, { shareIpHmacSecret: loadShareConfig().ipHmacSecret });
  if (config.dbDriver === 'sqlite') scheduleMaintenance(app, maintenanceDeps.get(app)!);
  await app.listen({ host: config.host, port: config.port });
  return app;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer().then(
    (app) => installShutdownHandlers({ target: process, closeServer: () => app.close(), exit: (code) => process.exit(code), log: app.log }),
    (error: unknown) => {
      // 018 (B9, H-06 de /rama): el volcado de arranque pasa por `redactSecrets` (URL de BD, tokens, correos); un valor no-Error no se imprime.
      console.error(error instanceof Error ? redactSecrets(error.message, undefined) : 'error de arranque no tipado');
      process.exit(1);
    },
  );
}
