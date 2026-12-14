/**
 * Rutas del acceso con Google (Feature 008, `#16`; contratos 004 3.4.0: `startGoogleLogin`, `completeGoogleLogin`, `chooseGoogleUsername`, `startGoogleLink`).
 * - `GET /api/auth/google/start`: 302 a Google sin cuerpo y `Cache-Control: no-store`; entrega la cookie `argos_oauth` (`HttpOnly`, `SameSite=Lax`,
 *   `Path=/api/auth/google`, `Max-Age` 900 s, `Secure` en Cloud) con SOLO un identificador opaco (ADR-008-03, Enmienda constitucional 3.8.0). `argos_session` sigue `Strict`.
 * - `GET /api/auth/google/callback`: responde `200` con una página mínima SIN script (meta refresh; la CSP global de la API ya prohíbe script en línea, H-8-03) y establece
 *   `argos_session` `Strict` en esa misma respuesta, no en un 302 cross-site (EDGE-008-006); la vinculación (intención LINK) NO emite `argos_session`: conserva la sesión de origen (REQ-VIN8-004). `argos_oauth` se retira siempre, salvo en el paso «Elige tu usuario», donde se
 *   renueva con el estado USERNAME. Cualquier fallo es el mismo 400 `ERR-AUTH-GOOGLE-FAILED`; ni `code`, ni `state`, ni `error` se reflejan.
 * - `POST /api/auth/google/username` (CSRF, sin sesión) y `POST /api/auth/google/link` (CSRF, con sesión).
 * - 009 (T1130, REQ-DEL9-001, INV-DEL9-001): `POST /api/account/deletion/reauth` (inicio de la reautenticación reciente, CSRF y sesión; límite por usuario del bucket `link`) y
 *   `POST /api/account/deletion/google` (borrado con la prueba de titularidad; 204 con `argos_session` expirada). El retorno de Google de la intención DELETE usa el mismo callback.
 * - Límite de tasa por IP efectiva (`start`, `callback`, `username`) y por usuario (`link`): `ERR-RATE-LIMITED` uniforme (SC-008-061).
 *
 * @implements REQ-OAU24-001, REQ-OAU24-003, INV-024-008, REQ-SSO8-001, REQ-SSO8-003, REQ-SSO8-004, REQ-SSO8-005, REQ-VIN8-002, REQ-VIN8-004, INV-VIN8-001, INV-VIN8-005, ADR-008-03, EDGE-008-006, INV-AUTH-003, REQ-DEL9-001, INV-DEL9-001, REQ-APR9-002, EDGE-009-040
 */

import { EmailInUseError } from '../../../domain/auth/email-in-use.ts';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { DomainError } from '../../../generated/index.ts';
import { ONE_TIME_TOKEN_TTL_SECONDS } from '../../../domain/auth/one-time-token.ts';
import type { GoogleRateLimiter } from '../google-rate-limit.ts';
import type { LoginIpRateLimiter } from '../login-rate-limit.ts';
import type { RegistrationRateLimiter } from '../registration-rate-limit.ts';
import { isAccountStatusResult } from '../../../application/use-cases/auth-use-cases.ts';
import { ipLimitKey } from '../../../domain/sharing/ip-limit-key.ts';
import { jsonBody } from '../request-input.ts';
import { clearSessionCookie, requireSession, sessionTokenOf, setSessionCookie } from '../plugins/session-auth.ts';
import { acceptsHtml, applyOauthFailureCommonHeaders, applyOauthLandingHeaders, oauthFailurePage, oauthLandingPage } from './oauth-landing.ts';
import type { RouteContext } from './use-cases.ts';

export const OAUTH_COOKIE = 'argos_oauth';
export const OAUTH_COOKIE_PATH = '/api/auth/google';
/** Ruta de la SPA del paso «Elige tu usuario» (T1122 construye la pantalla); el callback navega aquí cuando el `sub` no tiene cuenta. */
export const CHOOSE_USERNAME_PATH = '/elige-usuario';
/** 017 Bloque G (REQ-PRF17-003): la reautenticacion de borrado aterriza en el grupo Seguridad, donde vive DeleteGoogleSection. */
export const ACCOUNT_SECURITY_PATH = '/cuenta?tab=seguridad';
/** 024 (T3977): la re-autenticacion de «Crear contrasena» aterriza en Seguridad con la marca `reauth=password` (solo informa a la SPA que abra el paso 2; la prueba real vive en el servidor). */
export const ACCOUNT_CREATE_PASSWORD_PATH = '/cuenta?tab=seguridad&reauth=password';
/** Rutas de la SPA de las pantallas de estado de la solicitud (009, REQ-APR9-002; las construye T1249): el *callback* navega aquí cuando la cuenta del `sub` no está `ACTIVE`. */
export const PENDING_PATH = '/solicitud-en-revision';
export const REJECTED_PATH = '/solicitud-no-aprobada';

const MAX_CODE_LENGTH = 2048;
const MAX_STATE_LENGTH = 256;

function setOAuthCookie(reply: FastifyReply, token: string, secure: boolean): void {
  reply.setCookie(OAUTH_COOKIE, token, { httpOnly: true, sameSite: 'lax', path: OAUTH_COOKIE_PATH, maxAge: ONE_TIME_TOKEN_TTL_SECONDS, secure });
}

function clearOAuthCookie(reply: FastifyReply, secure: boolean): void {
  reply.clearCookie(OAUTH_COOKIE, { httpOnly: true, sameSite: 'lax', path: OAUTH_COOKIE_PATH, secure });
}

/** Sin cuerpo o con el objeto vacío (`maxProperties: 0` del contrato); cualquier otra cosa se rechaza. */
function isEmptyBody(body: unknown): boolean {
  const parsed = jsonBody(body);
  return parsed === undefined || (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) && Object.keys(parsed).length === 0);
}

const oauthTokenOf = (request: FastifyRequest): string | null => request.cookies[OAUTH_COOKIE] ?? null;

/** Valor de la consulta si es una cadena no vacía dentro del tope del contrato; si no, `undefined` (se trata como ausente, sin reflejarlo). */
const bounded = (value: unknown, max: number): string | undefined => (typeof value === 'string' && value.length > 0 && value.length <= max ? value : undefined);

/** @implements REQ-SSO8-001, REQ-SSO8-003, REQ-SSO8-004, REQ-SSO8-005, REQ-VIN8-002, ADR-008-03, EDGE-008-006 */
export function registerGoogleAuthRoutes(app: FastifyInstance, { useCases, cookieSecure }: RouteContext, limiter: GoogleRateLimiter, registrationLimiter: RegistrationRateLimiter, emailProbeLimiter: LoginIpRateLimiter): void {
  app.get('/api/auth/google/start', async (request, reply) => {
    limiter.consume('start', ipLimitKey(request.ip));
    const { authorizationUrl, oauthToken } = await useCases.googleStart.execute();
    setOAuthCookie(reply, oauthToken, cookieSecure);
    return reply.header('cache-control', 'no-store').redirect(authorizationUrl, 302);
  });

  // 023 F (4B, REQ-INV23-006): alta con Google desde una invitacion. POST con el token en el CUERPO (nunca en la URL); responde `{ authorizationUrl }` y la cookie `argos_oauth`, como `link`. 404 uniforme si el token no sirve.
  app.post('/api/auth/google/start-invite', async (request, reply) => {
    limiter.consume('start', ipLimitKey(request.ip));
    const { authorizationUrl, oauthToken } = await useCases.googleStartInvite.execute(jsonBody(request.body));
    setOAuthCookie(reply, oauthToken, cookieSecure);
    return reply.header('cache-control', 'no-store').status(200).send({ authorizationUrl });
  });

  app.get<{ Querystring: { code?: unknown; state?: unknown; error?: unknown } }>('/api/auth/google/callback', async (request, reply) => {
    limiter.consume('callback', ipLimitKey(request.ip));
    const { code, state, error } = request.query;
    try {
      const result = await useCases.googleComplete.execute({
        oauthToken: oauthTokenOf(request),
        code: bounded(code, MAX_CODE_LENGTH),
        state: bounded(state, MAX_STATE_LENGTH),
        error: error === undefined ? undefined : 'error',
      });
      applyOauthLandingHeaders(reply);
      if (result.kind === 'CHOOSE_USERNAME') {
        setOAuthCookie(reply, result.oauthToken, cookieSecure);
        return reply.status(200).send(oauthLandingPage(CHOOSE_USERNAME_PATH));
      }
      clearOAuthCookie(reply, cookieSecure);
      // REQ-DEL9-001: la reautenticación de borrado tampoco emite `argos_session`: solo registra la prueba y devuelve a la persona al perfil con su sesión de origen.
      if (result.kind === 'REAUTHENTICATED') return reply.status(200).send(oauthLandingPage(result.intent === 'CREATE_PASSWORD' ? ACCOUNT_CREATE_PASSWORD_PATH : ACCOUNT_SECURITY_PATH));
      // 009 (REQ-APR9-002, EDGE-009-005): una cuenta PENDING o REJECTED no recibe `argos_session`; la página lleva a la pantalla de estado (T1249 construye las pantallas).
      if (result.kind === 'ACCOUNT_STATUS') return reply.status(200).send(oauthLandingPage(result.accountStatus === 'REJECTED' ? REJECTED_PATH : PENDING_PATH));
      // REQ-VIN8-004: la vinculación NO emite `argos_session`: la cookie `Strict` de la sesión de origen sigue vigente al navegar a `/` (H-A21-2b).
      if (result.kind === 'SESSION') setSessionCookie(reply, result.sessionToken, cookieSecure);
      return reply.status(200).send(oauthLandingPage('/'));
    } catch (failure) {
      clearOAuthCookie(reply, cookieSecure);
      // 024 (T3993, google-callback-failure 0.1.0): el fallo uniforme se negocia por `Accept`; la navegacion recibe la tarjeta Tipi, el resto el problem+json de siempre.
      if ((failure as { code?: unknown } | null)?.code === 'ERR-AUTH-GOOGLE-FAILED') {
        applyOauthFailureCommonHeaders(reply);
        if (acceptsHtml(request.headers.accept)) return applyOauthLandingHeaders(reply).status(400).send(oauthFailurePage());
      }
      throw failure;
    }
  });

  app.post('/api/auth/google/username', async (request, reply) => {
    limiter.consume('username', ipLimitKey(request.ip));
    // EDGE-009-040: el primer acceso con Google (elegir username) comparte el tope de registros nuevos por IP efectiva; solo una cuenta NUEVA (PENDING) gasta cupo.
    registrationLimiter.assertAllowed(request.ip);
    // 023 (MEDIA-1 /trinity T3805, INV-023-010): mismo limitador de sondeos de correo en uso que el registro; solo el 409 ERR-AUTH23-EMAIL-IN-USE gasta cupo.
    emailProbeLimiter.assertAllowed(request.ip);
    let result;
    try {
      result = await useCases.googleChooseUsername.execute(oauthTokenOf(request), jsonBody(request.body));
    } catch (error) {
      if (error instanceof EmailInUseError) emailProbeLimiter.recordFailure(request.ip);
      throw error;
    }
    if (isAccountStatusResult(result)) registrationLimiter.recordCreated(request.ip);
    clearOAuthCookie(reply, cookieSecure);
    // 009 (EDGE-009-006): la cuenta nueva nace PENDING y no hay sesión; una cuenta existente ACTIVE (carrera perdida) conserva la sesión.
    if (isAccountStatusResult(result)) return reply.status(201).send(result);
    setSessionCookie(reply, result.sessionToken, cookieSecure);
    return reply.status(201).send(result.session);
  });

  app.post('/api/auth/google/link', { onRequest: requireSession(useCases.authenticate) }, async (request, reply) => {
    limiter.consume('link', request.userId);
    const { authorizationUrl, oauthToken } = await useCases.googleLink.execute(request.userId, sessionTokenOf(request)!, jsonBody(request.body));
    setOAuthCookie(reply, oauthToken, cookieSecure);
    return reply.header('cache-control', 'no-store').status(200).send({ authorizationUrl });
  });

  // 009 (T1130, REQ-DEL9-001, INV-DEL9-001; admin.openapi.yaml `startAccountDeletionReauth`): inicio de la reautenticación reciente. CSRF (global) y sesión antes de leer el cuerpo.
  app.post('/api/account/deletion/reauth', { onRequest: requireSession(useCases.authenticate) }, async (request, reply) => {
    limiter.consume('link', request.userId);
    if (!isEmptyBody(request.body)) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'La petición no admite cuerpo.');
    const { authorizationUrl, oauthToken } = await useCases.startAccountDeletionReauth.execute(request.userId, sessionTokenOf(request)!);
    setOAuthCookie(reply, oauthToken, cookieSecure);
    return reply.header('cache-control', 'no-store').status(200).send({ authorizationUrl });
  });

  // 024 (T3974, GH #180; `account-credentials` 0.1.0): inicio de la re-autenticacion reciente con intencion CREATE_PASSWORD (la prueba vive en el servidor; ninguna cabecera ni cuerpo la lleva). Sesion y CSRF antes de leer el cuerpo.
  app.post('/api/account/password/create/reauth', { onRequest: requireSession(useCases.authenticate) }, async (request, reply) => {
    limiter.consume('link', request.userId);
    if (!isEmptyBody(request.body)) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'La petición no admite cuerpo.');
    const { authorizationUrl, oauthToken } = await useCases.startCreatePasswordReauth.execute(request.userId, sessionTokenOf(request)!);
    setOAuthCookie(reply, oauthToken, cookieSecure);
    return reply.header('cache-control', 'no-store').status(200).send({ authorizationUrl });
  });

  // 024 (T3974; `createLocalPassword`): fija la primera contrasena local; 204 sin cache. Tope de cuerpo 1024 bytes (413), cubo `deleteAccount` por usuario.
  app.post('/api/account/password/create', { onRequest: requireSession(useCases.authenticate), bodyLimit: 1024 }, async (request, reply) => {
    limiter.consume('deleteAccount', request.userId); // mismo cubo por usuario que la baja con Google (tope de intentos sensibles)
    await useCases.createLocalPassword.execute(request.userId, sessionTokenOf(request), jsonBody(request.body));
    return reply.header('cache-control', 'no-store').status(204).send();
  });

  // 024 (T3975; `unlinkGoogle`): desvincula Google con la contrasena actual. El 429 por intentos fallidos lo decide el contador por usuario del caso de uso (compartido con changePassword y deleteAccount) ANTES del hash. 204 sin cache.
  app.delete('/api/account/google', { onRequest: requireSession(useCases.authenticate), bodyLimit: 1024 }, async (request, reply) => {
    await useCases.unlinkGoogle.execute(request.userId, sessionTokenOf(request), jsonBody(request.body));
    return reply.header('cache-control', 'no-store').status(204).send();
  });

  // 009 (T1130; `deleteAccountWithGoogleReauth`): elimina la cuenta con la prueba de titularidad de ESTA sesión. 204 con la cookie de sesión expirada.
  app.post('/api/account/deletion/google', { onRequest: requireSession(useCases.authenticate) }, async (request, reply) => {
    limiter.consume('deleteAccount', request.userId);
    await useCases.deleteAccountWithGoogle.execute(request.userId, sessionTokenOf(request), jsonBody(request.body));
    clearSessionCookie(reply, cookieSecure);
    return reply.status(204).send();
  });
}
