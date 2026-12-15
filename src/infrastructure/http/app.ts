/**
 * Aplicación Fastify de la API. Orden de la frontera: CSRF (`onRequest` global) → sesión
 * (`onRequest` de la ruta) → cuerpo → esquema y dominio (casos de uso). Los cuerpos se leen como bytes, en cualquier
 * tipo de contenido, y se decodifican en UTF-8 estricto; los errores salen como `application/problem+json`.
 *
 * @implements EDGE-018-011, INV-ARCH-004, INV-AUTH-007, ERR-INTERNAL-UNEXPECTED
 */

import cookie from '@fastify/cookie';
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import type { ApplicationDeps } from '../../application/use-cases/use-case-support.ts';
import { registerAdminGate } from './admin-gate.ts';
import { registerCsrfGuard } from './plugins/csrf-guard.ts';
import { registerOriginVerifyGuard } from './plugins/origin-verify.ts';
import { registerProblemDetails } from './plugins/problem-details.ts';
import { registerDevMediaRoutes, type DevMediaOptions } from './routes/dev-media.routes.ts';
import { registerSecurityHeaders } from './plugins/security-headers.ts';
import { registerStaticAssets } from './plugins/static-assets.ts';
import { registerAccountRoutes } from './routes/account.routes.ts';
import { registerCountryHintRoutes } from './routes/country-hint.routes.ts';
import { registerAuthRoutes } from './routes/auth.routes.ts';
import { RegistrationTicketCodec } from './registration-ticket.ts';
import { registerGoogleAuthRoutes } from './routes/google-auth.routes.ts';
import { GoogleRateLimiter } from './google-rate-limit.ts';
import { AdminAccessLimiter } from './admin-rate-limit.ts';
import { EMAIL_PROBE_LIMIT, HTTP_REQUEST_TIMEOUT_MS, MEDIA_UPLOAD_BODY_IDLE_MS } from '../config/app-config.ts';
import { LoginIpRateLimiter } from './login-rate-limit.ts';
import { RegistrationRateLimiter } from './registration-rate-limit.ts';
import { registerAdminAboutRoutes, registerPublicAboutRoutes } from './routes/about.routes.ts';
import { registerVersionRoutes } from './routes/version.routes.ts';
import { registerAdminPromoRoutes, registerPublicMetricsRoutes } from './routes/public-metrics.routes.ts';
import { createPublicMetricsUseCases } from '../../application/use-cases/public-metrics-use-cases.ts';
import { PromoVisitRateLimiter } from './promo-visit-rate-limit.ts';
import { registerAdminCredentialRoutes } from './routes/admin-credential.routes.ts';
import { registerAdminProfileRoutes } from './routes/admin-profile.routes.ts';
import { registerAdminRoutes } from './routes/admin.routes.ts';
import { registerBackupRoutes } from './routes/backup.routes.ts';
import { registerAssignmentRoutes } from './routes/assignments.routes.ts';
import { registerOwnershipRoutes } from './routes/ownership.routes.ts';
import { registerCoOwnershipRoutes } from './routes/co-ownership.routes.ts';
import { registerEmailInvitationRoutes } from './routes/email-invitations.routes.ts';
import { registerEmailVerificationRoutes } from './routes/email-verification.routes.ts';
import { registerEmailListsRoutes } from './routes/email-lists.routes.ts';
import { registerPasswordResetRoutes } from './routes/password-reset.routes.ts';
import { registerEmailInvitationPublicRoutes } from './routes/email-invitations-public.routes.ts';
import { registerInvitationsSentRoutes } from './routes/invitations-sent.routes.ts';
import { emergencyFrameworkErrors, registerEmergencyRoutes } from './routes/emergency.routes.ts';
import { careLinkFrameworkErrors, registerCareLinkPublicHeaders, registerCareLinkPublicRoutes } from './routes/care-links.routes.ts';
import { registerCareLinkAdminRoutes } from './routes/care-links-admin.routes.ts';
import { CareLinkRateLimiter } from './care-link-rate-limit.ts';
import { NotificationRateLimiter } from './notification-rate-limit.ts';
import { notificationFrameworkErrors, registerNotificationRoutes } from './routes/notifications.routes.ts';
import { registerCareRoutes } from './routes/care.routes.ts';
import { registerCarePhotoRoutes } from './routes/care-photo.routes.ts';
import { CareRateLimiter } from './care-rate-limit.ts';
import { registerChipRoutes } from './routes/chip.routes.ts';
import { registerAdminDisputeRoutes } from './routes/admin-disputes.routes.ts';
import { registerAdminGovernanceNoStore, registerAdminGovernanceRoutes } from './routes/admin-governance.routes.ts';
import { AdminGovernanceRateLimiter } from './admin-governance-rate-limit.ts';
import { registerHouseholdRoutes } from './routes/households.routes.ts';
import { registerOpsRoutes } from './routes/ops-routes.ts';
import { registerPetRoutes } from './routes/pets.routes.ts';
import { registerMediaRoutes } from './routes/media.routes.ts';
import { registerUserAvatarRoutes } from './routes/user-avatar.routes.ts';
import { registerShareLinkRoutes } from './routes/share-links.routes.ts';
import { applySharedHeaders, createSharedFailure, isSharedPagePath, registerSharedRoutes, sharedFrameworkErrors } from './routes/shared.routes.ts';
import { registerHouseholdPhotoRoutes } from './routes/household-photo.routes.ts';
import { registerSceneConsentRoutes } from './routes/scene-consent.routes.ts';
import { registerAiAssistantRoutes } from './routes/ai-assistant.routes.ts';
import { registerAdminSuggestionsRoutes } from './routes/admin-suggestions.routes.ts';
import { registerAdminUsersRoutes } from './routes/admin-users.routes.ts';
import { registerSuggestionsRoutes } from './routes/suggestions.routes.ts';
import { registerSceneHeaders } from './routes/scene-headers.ts';
import { registerSceneAllowancesRoute, registerSceneRoutes } from './routes/scene.routes.ts';
import { SceneRateLimiter } from './scene-rate-limit.ts';
import { registerRecordEditRoutes } from './routes/records-edit.routes.ts';
import { createUseCases } from './routes/use-cases.ts';

export interface HttpAppOptions {
  readonly deps: ApplicationDeps;
  readonly cookieSecure: boolean;
  /** Base pública de los enlaces (config `ARGOS_PUBLIC_BASE_URL`); sin ella, `http://localhost` (solo pruebas y desarrollo). */
  readonly publicBaseUrl?: string | null;
  readonly logger?: FastifyServerOptions['logger'];
  /** Saltos de proxy de confianza (REQ-CLD-003). Por defecto `false`. */
  readonly trustProxy?: boolean | number;
  /** Si está presente se registran /healthz y /readyz (REQ-CLD-004). */
  readonly checkReady?: () => Promise<void>;
  /** Si está presente se sirven los estáticos de dist/ con fallback SPA (REQ-CLD-001), siempre al final. */
  readonly staticRoot?: string;
  /** Host `<bucket>.storage.googleapis.com` del bucket de medios para la CSP (T564); ausente con el driver memory. */
  readonly mediaHost?: string;
  /** Adaptador de memoria y entorno para la ruta de desarrollo `/__dev/media/…` (T571); ausente con el driver gcs. */
  readonly devMedia?: DevMediaOptions;
  /** Secreto compartido con Cloudflare (`ARGOS_ORIGIN_VERIFY_SECRET`): si está presente exige cabecera `X-Origin-Verify`. */
  readonly originVerifySecret?: string | null;
  /** 018 (H-018-B6-04): tiempo máximo para recibir la petición completa; por defecto `HTTP_REQUEST_TIMEOUT_MS`. Solo las pruebas lo acortan. */
  readonly requestTimeoutMs?: number;
  /** 018 (H-018-B6-03): inactividad máxima del cuerpo de una subida de medios antes de cortarla y liberar su cupo; por defecto `MEDIA_UPLOAD_BODY_IDLE_MS`. */
  readonly uploadBodyIdleMs?: number;
}

/** @implements INV-ARCH-004, INV-AUTH-007 */
export async function buildApp({ deps, cookieSecure, publicBaseUrl, logger = false, trustProxy = false, checkReady, staticRoot, mediaHost, devMedia, originVerifySecret, requestTimeoutMs = HTTP_REQUEST_TIMEOUT_MS, uploadBodyIdleMs = MEDIA_UPLOAD_BODY_IDLE_MS }: HttpAppOptions): Promise<FastifyInstance> {
  // `frameworkErrors` (EDGE-005-25): la URL mal codificada bajo `/api/shared/` responde el 404 uniforme del enlace veterinario, no el 400 de Fastify.
  const sharedFailure: { current: ReturnType<typeof createSharedFailure> | null } = { current: null };
  const app = Fastify({
    logger,
    // 018 (H-018-B6-04, EDGE-018-011): sin este valor Fastify no impone límite al tiempo de recepción (Slowloris / cuerpos detenidos).
    requestTimeout: requestTimeoutMs,
    // Verificado por socket real (Node 22): `requestTimeout` solo actúa si `headersTimeout` es MENOR (por defecto 60 s) y se evalúa cada `connectionsCheckingInterval` (30 s por defecto); se ajustan los dos
    // para que un cuerpo detenido cierre cerca del plazo (408 y cierre; desfase máximo 5 s).
    http: { headersTimeout: Math.max(100, Math.floor(requestTimeoutMs / 2)), connectionsCheckingInterval: Math.max(100, Math.min(5_000, Math.floor(requestTimeoutMs / 2))) },
    trustProxy: typeof trustProxy === 'number' ? (_address: string, hop: number) => hop < trustProxy : trustProxy,
    frameworkErrors: notificationFrameworkErrors(careLinkFrameworkErrors(emergencyFrameworkErrors(sharedFrameworkErrors(() => sharedFailure.current)))),
  });
  await app.register(cookie);
  app.decorateRequest('userId', '');
  app.removeAllContentTypeParsers();
  app.addContentTypeParser('*', { parseAs: 'buffer' }, (_request, body, done) => done(null, body));
  registerProblemDetails(app);
  registerSecurityHeaders(app, mediaHost === undefined ? {} : { mediaHost });
  if (originVerifySecret !== undefined && originVerifySecret !== null) {
    registerOriginVerifyGuard(app, originVerifySecret);
  }
  // La página HTML `/shared/{token}` (SPA sin datos) lleva las mismas cabeceras de REQ-VET-006 y su CSP propia, también en el fallback estático (REQ-VET-006, A-15).
  app.addHook('onRequest', async (request, reply) => {
    if (isSharedPagePath(request.url)) applySharedHeaders(reply, true);
  });
  app.addHook('onSend', async (request, reply, payload) => {
    if (isSharedPagePath(request.url)) applySharedHeaders(reply, true);
    return payload;
  });
  // INV-SES15-003 (ADR-015-15, H-O1): toda respuesta autenticada bajo /api (la petición pasó por una puerta de sesión: `userId` no vacío) es `private, no-store`
  // para que «Atrás» no restaure datos de una sesión cerrada. No sobrescribe la política propia de una ruta; las públicas y los 401 no establecen `userId`.
  app.addHook('onSend', async (request, reply, payload) => {
    if (request.url.startsWith('/api/') && request.userId !== '' && reply.getHeader('cache-control') === undefined) {
      reply.header('Cache-Control', 'private, no-store');
      const vary = reply.getHeader('vary');
      const current = Array.isArray(vary) ? vary.join(', ') : typeof vary === 'string' ? vary : '';
      if (!/(^|,\s*)cookie\s*(,|$)/i.test(current)) reply.header('Vary', current === '' ? 'Cookie' : `${current}, Cookie`);
    }
    return payload;
  });
  // Enlace temporal de cuidador (015, INV-ENL15-005): las tres cabeceras del espacio `/api/care-links/**` y del shell `/c/*` se fijan ANTES del guarda CSRF para que el 403 también las lleve.
  registerCareLinkPublicHeaders(app);
  registerCsrfGuard(app);
  const context = { useCases: createUseCases(deps), cookieSecure, publicBaseUrl: publicBaseUrl ?? 'http://localhost' };
  // Un solo límite de registros nuevos por IP efectiva (EDGE-009-040) compartido por el alta con contraseña y el primer acceso con Google.
  const registrationLimiter = new RegistrationRateLimiter(() => Date.parse(deps.clock.nowIsoTimestamp()));
  // 023 (MEDIA-1 /trinity T3805): un solo limitador de sondeos «correo en uso» por IP, compartido por el registro y el alta con Google.
  const emailProbeLimiter = new LoginIpRateLimiter(() => Date.parse(deps.clock.nowIsoTimestamp()), EMAIL_PROBE_LIMIT);
  registerAuthRoutes(app, context, new RegistrationTicketCodec(deps.auditHmacSecret, deps.registrationTicketKey === undefined ? null : Buffer.from(deps.registrationTicketKey)), () => Date.parse(deps.clock.nowIsoTimestamp()), registrationLimiter, new LoginIpRateLimiter(() => Date.parse(deps.clock.nowIsoTimestamp())), emailProbeLimiter);
  registerGoogleAuthRoutes(app, context, new GoogleRateLimiter(() => Date.parse(deps.clock.nowIsoTimestamp())), registrationLimiter, emailProbeLimiter);
  // Métricas públicas y visitas por fuente (015, Bloque G, T2094): casos de uso compartidos por la parte pública y la de /admin.
  const publicMetrics = createPublicMetricsUseCases(deps);
  // Portal de administración (feature 009, Fase 3): solo si la composición conectó Google de administración; sin él `/api/admin/*` no existe (404).
  const sceneLimiter = deps.scene !== undefined && deps.media !== undefined ? new SceneRateLimiter(() => Date.parse(deps.clock.nowIsoTimestamp())) : undefined;
  if (deps.admin !== undefined) {
    // Puerta unica por peticion de /api/admin/* (011, H-7): antes de montar cualquier ruta de administracion (un hook global solo alcanza a las rutas posteriores).
    registerAdminGovernanceNoStore(app); // 015 (T2075): no-store también en los rechazos de la puerta; antes de ella (los hooks globales corren en orden de registro).
    registerAdminGate(app, context.useCases);
    registerAdminRoutes(app, context, new AdminAccessLimiter(() => Date.parse(deps.clock.nowIsoTimestamp())), (userIds) => {
      for (const userId of userIds) sceneLimiter?.clearUser(userId);
    });
    // Acceso con usuario y contraseña (021, Bloque O) y perfil propio editable (021, I-bis): bajo la misma puerta única; el límite por IP del acceso es el MISMO del portal de usuarios (INV-021-010).
    registerAdminCredentialRoutes(app, context, new LoginIpRateLimiter(() => Date.parse(deps.clock.nowIsoTimestamp())));
    registerAdminProfileRoutes(app, context, new SceneRateLimiter(() => Date.parse(deps.clock.nowIsoTimestamp())));
    // «Acerca de» (feature 010, T1430): escritura solo con sesión de administración (404 uniforme sin ella).
    registerAdminAboutRoutes(app, context, deps.media);
    // Cola de disputas de chip y arbitraje (feature 012, T1636): bajo la misma puerta única de /api/admin/*.
    registerAdminDisputeRoutes(app, context);
    // Gobernanza de /admin (015, Bloque F, T2075): person_id y step-up de acciones propias (limitador y almacén de grants propios de la instancia).
    const adminGovernanceLimiter = new AdminGovernanceRateLimiter(() => Date.parse(deps.clock.nowIsoTimestamp()));
    registerAdminGovernanceRoutes(app, context, adminGovernanceLimiter, () => deps.tokens.nextConfirmationToken());
    // Visitas por fuente y QR promocionales (015, Bloque G, T2094): lectura para los tres roles bajo la misma puerta.
    registerAdminPromoRoutes(app, context, publicMetrics);
    // Gestion de sugerencias (022, T3313): bandeja, detalle, edicion, fusion y mover; mismos tres roles bajo la puerta unica.
    registerAdminSuggestionsRoutes(app, context);
    // Gestion de usuarios (023, Bloque C, #164): consulta, historial de aceptados, reinicio de cuota, clave temporal, sesiones y desbloqueo; la baja vive con el step-up en las rutas de gobernanza.
    registerAdminUsersRoutes(app, context, adminGovernanceLimiter);
  }
  // «Acerca de» público (010, D10-07): anónimo, fuera de toda sesión; la foto solo se sirve si hay medios conectados (sin ellos, 404).
  registerPublicAboutRoutes(app, context);
  // Versión del portal (015, Bloque G, T2092): pública y sin datos.
  registerVersionRoutes(app);
  registerPublicMetricsRoutes(app, publicMetrics, new PromoVisitRateLimiter({ secureTokens: deps.tokens, nowMs: () => Date.parse(deps.clock.nowIsoTimestamp()) }));
  registerAccountRoutes(app, context, emailProbeLimiter);
  // País de origen para ordenar el indicativo (020, T2795): propio limitador por usuario, sin medios ni almacenamiento.
  registerCountryHintRoutes(app, context, new SceneRateLimiter(() => Date.parse(deps.clock.nowIsoTimestamp())));
  registerPetRoutes(app, context);
  registerRecordEditRoutes(app, context);
  // Medios (feature 004): solo si la composición conectó el almacenamiento (REQ-GCS-003); sin él las rutas no existen (404).
  if (deps.media !== undefined) registerMediaRoutes(app, context, deps.media, uploadBodyIdleMs);
  // Foto de perfil de la cuenta (feature 011, #78): solo con medios conectados; su limitador (ámbito USER_AVATAR) es propio de la instancia.
  if (deps.media !== undefined) registerUserAvatarRoutes(app, context, deps.media, new SceneRateLimiter(() => Date.parse(deps.clock.nowIsoTimestamp())));
  // Remanentes propios de la escena (feature 017, T2416): solo lectura, no exige la composicion de la generacion.
  registerSceneAllowancesRoute(app, context);
  // Escena del hogar (feature 006): solo si la composición conectó la escena y los medios; sin ellos las rutas no existen (404).
  if (deps.scene !== undefined && deps.media !== undefined && sceneLimiter !== undefined) {
    const limiter = sceneLimiter;
    registerSceneHeaders(app);
    registerSceneRoutes(app, context, limiter);
    registerHouseholdPhotoRoutes(app, context, deps.media, limiter);
    registerSceneConsentRoutes(app, context, limiter);
  }
  // Asistente de IA del dueno (022, T3269): solo con `deps.ai`; sin el las rutas no existen (404 uniforme).
  if (deps.ai !== undefined) registerAiAssistantRoutes(app, context, new SceneRateLimiter(() => Date.parse(deps.clock.nowIsoTimestamp())));
  // Sugerencias de usuarios (022, T3312): siempre registradas; con `suggestions.enabled` apagado (defecto) responden el 404 uniforme.
  registerSuggestionsRoutes(app, context, new SceneRateLimiter(() => Date.parse(deps.clock.nowIsoTimestamp())));
  registerShareLinkRoutes(app, context);
  sharedFailure.current = createSharedFailure(context.useCases, deps);
  registerSharedRoutes(app, context, sharedFailure.current);
  registerHouseholdRoutes(app, context);
  registerAssignmentRoutes(app, context);
  registerOwnershipRoutes(app, context);
  registerCoOwnershipRoutes(app, context);
  registerInvitationsSentRoutes(app, context);
  // Invitaciones por correo (023, Bloque F, T3627): enviar, listar, reenviar, revocar y validar token.
  registerEmailInvitationRoutes(app, context);
  registerEmailInvitationPublicRoutes(app, context);
  registerEmailVerificationRoutes(app, context);
  registerPasswordResetRoutes(app, context);
  registerEmailListsRoutes(app, context); // 023 F R4: listas, baja en un clic y webhook del proveedor
  // Centro de Notificaciones Tipi (016, Bloque B, T2224): bandeja del destinatario; limitador por usuario en memoria, por instancia (NFR-016-005).
  registerNotificationRoutes(app, context, new NotificationRateLimiter(() => Date.parse(deps.clock.nowIsoTimestamp())));
  // Ficha QR de emergencia (feature 012, Bloque D, T1675): solo con `deps.emergency`; `/api/emergency/*` y `/e/*` van antes de los estáticos y comparten un 404 uniforme.
  await registerEmergencyRoutes(app, context, deps, staticRoot === undefined ? {} : { staticRoot });
  registerCareRoutes(app, context, new CareRateLimiter(() => Date.parse(deps.clock.nowIsoTimestamp())));
  registerCarePhotoRoutes(app, context); // 023 Bloque I (T3694): foto opcional del cuidador con cuenta; el interruptor lo aplican los casos de uso
  // Enlace temporal de cuidador (feature 015, Bloque E, T2056): rutas del titular (con sesión) y rutas públicas por capacidad (token en el cuerpo); límites propios por instancia.
  const careLinkLimiter = new CareLinkRateLimiter(() => Date.parse(deps.clock.nowIsoTimestamp()));
  registerCareLinkAdminRoutes(app, context, deps, careLinkLimiter);
  await registerCareLinkPublicRoutes(app, deps, {
    ipSecret: deps.sharing?.ipHmacSecret ?? deps.auditHmacSecret,
    clock: { now: () => new Date(Date.parse(deps.clock.nowIsoTimestamp())) },
    tokenLimiter: careLinkLimiter,
  });
  // Reclamación y disputa de microchip (feature 012, T1636): la IP efectiva de los contadores sale de los saltos de proxy de confianza.
  registerChipRoutes(app, context, { trustProxyHops: typeof trustProxy === 'number' ? trustProxy : 0 });
  registerBackupRoutes(app, context);
  if (devMedia !== undefined) registerDevMediaRoutes(app, context, devMedia);
  if (checkReady !== undefined) registerOpsRoutes(app, { checkReady });
  if (staticRoot !== undefined) await registerStaticAssets(app, { root: staticRoot });
  return app;
}
