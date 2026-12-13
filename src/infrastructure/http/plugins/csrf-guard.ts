/**
 * Defensa CSRF: toda petición que modifica estado debe traer
 * `X-Argos-Request: 1`; si no, ERR-AUTH-CSRF-REJECTED (403). Se comprueba en `onRequest`, antes que la sesión, el
 * cuerpo y el esquema, y también en las rutas públicas (registro, login, logout).
 *
 * @implements REQ-SEC18-007, INV-AUTH-007, ERR-AUTH-CSRF-REJECTED
 */

import type { FastifyInstance } from 'fastify';
import { DomainError } from '../../../generated/index.ts';

export const CSRF_HEADER = 'x-argos-request';
/** 018 (H-S2-01): lista de verbos SEGUROS; todo otro verbo (incluido QUERY u otro registrado con `route`) se trata como mutante. */
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** @implements INV-AUTH-007, ERR-AUTH-CSRF-REJECTED */
/** Rutas internas autenticadas con Bearer OIDC, sin cookies; excluidas de CSRF (H-MERO-017): el Planificador y la cola de la escena (006, REQ-ESC6-033). */
const CSRF_EXEMPT_PATHS: ReadonlySet<string> = new Set([
  '/internal/maintenance',
  '/internal/scene-worker',
  // 023 R4 (T3761, email-subscriptions 0.1.0): la baja RFC 8058 la hace el CLIENTE DE CORREO (Gmail, Apple Mail), que no puede enviar `X-Argos-Request`; no usa sesion ni cookie: la autoriza el token firmado del URL (nada que falsificar entre sitios).
  '/api/email/unsubscribe',
]);
/** El webhook del proveedor de correo (023 R4, T3763) lo llama el proveedor, sin sesion ni cabecera de la SPA: lo autentica la firma Svix sobre el cuerpo crudo; todo fallo es el mismo 401. */
const PUBLIC_EMAIL_WEBHOOK_PREFIX = '/api/email/webhooks/';
/** La superficie pública del enlace veterinario no tiene sesión ni CSRF: todo verbo que no sea GET responde allí el mismo 404 uniforme sin resolver el token (REQ-VET-006). */
const PUBLIC_SHARED_PREFIX = '/api/shared';
/** La ficha QR pública (012, #32; `/api/emergency/…` y el shell `/e/…`) tampoco tiene sesión ni CSRF: todo verbo que no sea GET recibe el MISMO 404 uniforme del prefijo, no un 403 distinguible (INV-QR12-002, SC-012-126). */
const PUBLIC_EMERGENCY_PREFIXES = ['/api/emergency', '/e'] as const;

export function registerCsrfGuard(app: FastifyInstance): void {
  app.addHook('onRequest', async (request) => {
    const path = request.url.split('?')[0] ?? '';
    if (path.startsWith(PUBLIC_EMAIL_WEBHOOK_PREFIX)) return;
    if (path === PUBLIC_SHARED_PREFIX || path.startsWith(`${PUBLIC_SHARED_PREFIX}/`)) return;
    if (PUBLIC_EMERGENCY_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) return;
    if (!SAFE_METHODS.has(request.method) && !CSRF_EXEMPT_PATHS.has(path) && request.headers[CSRF_HEADER] !== '1') {
      throw new DomainError('ERR-AUTH-CSRF-REJECTED', undefined, 'X-Argos-Request');
    }
  });
}
