/**
 * Pantalla intermedia «Continuando en Tipi» del callback de Google (usuario y /admin).
 * 024 Bloque E (#190, D24-10 = B): el spike T3992 (research.md §R-OAU24) demostro que un `302` directo NO conserva la cookie `argos_session` `SameSite=Strict`
 * en Firefox ni en Safari (y tampoco en Chromium cuando la navegacion nace de un clic en un sitio ajeno), asi que se mantiene la pagina con `meta refresh`:
 * la navegacion que sigue la inicia una pagina del propio sitio, de primer nivel, y la cookie viaja.
 * - Sin script en linea ni recurso externo; el CSS de marca es una hoja del mismo origen (`/oauth-continuando.css`, `public/`) y el logo es del mismo origen.
 * - CSP exacta de INV-024-008 (sin `'unsafe-inline'`), `no-referrer`, `no-store` y `nosniff`.
 * - El destino es SIEMPRE una constante cerrada del servidor: la funcion solo acepta los literales de `OAUTH_LANDING_DESTINATIONS`, nunca texto de la peticion (Trinity T24-08).
 * - Limite explicito (INV-024-008): la URL con `code` y `state` queda en el log de peticion de la plataforma (Cloud Run); la app no los registra.
 *
 * @implements REQ-OAU24-001, REQ-OAU24-002, REQ-OAU24-003, INV-024-008, ADR-008-03, EDGE-008-006, EDGE-024-011, REQ-OAU24-004, SC-024-005
 */

import type { FastifyReply } from 'fastify';

/** CSP exacta de la pantalla (INV-024-008): nada cargable salvo la hoja y el logo del mismo origen. */
export const OAUTH_LANDING_CONTENT_SECURITY_POLICY = "default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** Hoja de marca del mismo origen (archivo `public/oauth-continuando.css`). */
export const OAUTH_LANDING_STYLESHEET_PATH = '/oauth-continuando.css';
/** Logo del mismo origen (`public/brand`). */
export const OAUTH_LANDING_LOGO_PATH = '/brand/tipi-logo-vertical.svg';

/** Destinos permitidos: constantes del servidor. Cualquier otro valor no compila y, ademas, se rechaza en ejecucion. */
export const OAUTH_LANDING_DESTINATIONS = [
  '/',
  '/admin',
  '/elige-usuario',
  '/cuenta?tab=seguridad',
  '/cuenta?tab=seguridad&reauth=password',
  '/solicitud-en-revision',
  '/solicitud-no-aprobada',
] as const;
export type OauthLandingDestination = (typeof OAUTH_LANDING_DESTINATIONS)[number];

/** Cabeceras de la pantalla: se aplican en el `reply` antes de enviar el HTML. */
export function applyOauthLandingHeaders(reply: FastifyReply): FastifyReply {
  return reply
    .header('cache-control', 'no-store')
    .header('referrer-policy', 'no-referrer')
    .header('x-content-type-options', 'nosniff')
    .header('content-security-policy', OAUTH_LANDING_CONTENT_SECURITY_POLICY)
    .type('text/html; charset=utf-8');
}

/** HTML de la pantalla «Continuando en Tipi» hacia un destino constante. */
export function oauthLandingPage(destination: OauthLandingDestination): string {
  if (!OAUTH_LANDING_DESTINATIONS.includes(destination)) throw new Error('Destino de la pantalla intermedia no permitido.');
  const target = destination.replaceAll('&', '&amp;');
  return (
    '<!doctype html><html lang="es"><head><meta charset="utf-8">' +
    `<meta http-equiv="refresh" content="0;url=${target}">` +
    '<meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    `<title>Tipi</title><link rel="stylesheet" href="${OAUTH_LANDING_STYLESHEET_PATH}"></head>` +
    '<body><main class="landing"><div role="status" aria-live="polite">' +
    `<img class="landing-logo" src="${OAUTH_LANDING_LOGO_PATH}" alt="Tipi" referrerpolicy="no-referrer" width="160" height="160">` +
    '<h1>Continuando en Tipi...</h1>' +
    `<p>Si no avanza solo, <a href="${target}" referrerpolicy="no-referrer">continúa aquí</a>.</p>` +
    '</div></main></body></html>'
  );
}

/**
 * 024 Bloque E (#190, T3993, contrato google-callback-failure 0.1.0): estado de fallo c/d del callback.
 * Mismo 400 y mismo `ERR-AUTH-GOOGLE-FAILED`; solo cambia la representacion, negociada por `Accept`. Documento estatico e identico para toda causa:
 * no interpola `error`, `code`, `state` ni ningun valor de la peticion; el enlace va a la constante `/`.
 */
export function acceptsHtml(accept: unknown): boolean {
  return typeof accept === 'string' && accept.split(',').some((part) => part.split(';')[0]!.trim().toLowerCase() === 'text/html');
}

/** Cabeceras del 400 en ambas representaciones: `Vary: Accept` y `no-store` (el error handler global conserva lo ya puesto). */
export function applyOauthFailureCommonHeaders(reply: FastifyReply): FastifyReply {
  return reply.header('vary', 'Accept').header('cache-control', 'no-store').header('referrer-policy', 'no-referrer').header('x-content-type-options', 'nosniff');
}

/** Tarjeta Tipi unica del fallo (sin script, sin recurso externo, sin la marca anterior en el copy). */
export function oauthFailurePage(): string {
  return (
    '<!doctype html><html lang="es"><head><meta charset="utf-8">' +
    '<meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    `<title>Tipi</title><link rel="stylesheet" href="${OAUTH_LANDING_STYLESHEET_PATH}"></head>` +
    '<body><main class="landing"><div class="failure-card" role="alert">' +
    '<svg class="failure-icon" viewBox="0 0 24 24" width="48" height="48" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="16.5" r="1.2" fill="currentColor"/></svg>' +
    '<h1>No pudimos iniciar tu sesión</h1>' +
    '<p>Algo salió mal al continuar con Google. Inténtalo de nuevo.</p>' +
    '<a class="failure-button" href="/" referrerpolicy="no-referrer">Volver a iniciar sesión</a>' +
    '</div></main></body></html>'
  );
}
