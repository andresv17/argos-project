/**
 * T2012-F2 (015, Bloque A, `[GH:#110]`, ADR-015-15, H-O1): hook global `onSend` bajo `/api`. Toda respuesta de una petición que pasó por una puerta de
 * sesión (`request.userId` no vacío) lleva `Cache-Control: private, no-store` y `Vary: Cookie` si la ruta no fijó su propia política; las rutas públicas no.
 *
 * @implements INV-SES15-003, EDGE-015-044
 */
import { afterEach, describe, expect, it } from 'vitest';
import { ARGOS_ID, H1 } from './api-fixtures.ts';
import { ControlledStorage, DEFAULT_LIMITS } from '../../fixtures/media-harness.ts';
import { createApi, type Api } from './api-harness.ts';

let api: Api;
afterEach(async () => api?.close());

describe('INV-SES15-003 (global): no-store en respuestas autenticadas bajo /api', () => {
  it.each([
    ['hogares', `/api/households`],
    ['hogar', `/api/households/${H1}`],
    ['invitaciones recibidas', '/api/invitations'],
    ['registros de la mascota (panel)', `/api/pets/${ARGOS_ID}/dashboard`],
    ['propiedad de la mascota', `/api/pets/${ARGOS_ID}/ownership`],
    ['álbum (límites)', `/api/pets/${ARGOS_ID}/album/limits`],
    ['álbum (lista)', `/api/pets/${ARGOS_ID}/media`],
  ])('[INV-SES15-003] GET %s con sesión viva lleva «private, no-store» y «Vary: Cookie»', async (_name, url) => {
    api = await createApi(undefined, { media: { storage: new ControlledStorage(() => new Date('2026-11-05T12:00:00.000Z')), limits: DEFAULT_LIMITS } });
    const cookie = await api.login('andres');
    const response = await api.call('GET', url, { cookie, contract: false });
    expect(response.status).toBe(200);
    // Una ruta con política propia (p. ej. los límites del álbum, `no-store`) no se sobrescribe; el resto recibe la global.
    expect(String(response.headers['cache-control'])).toMatch(/no-store/);
    if (!url.endsWith('/album/limits')) expect(response.headers['cache-control']).toBe('private, no-store');
    expect(String(response.headers['vary'] ?? '')).toContain('Cookie');
  });

  it('una ruta pública no recibe la cabecera global', async () => {
    api = await createApi();
    const response = await api.call('GET', '/api/shared/token-inexistente', { contract: false });
    expect(response.headers['cache-control'] ?? '').not.toBe('private, no-store');
  });

  it('un 401 sin sesión no recibe la cabecera global (no hay datos que cachear)', async () => {
    api = await createApi();
    const response = await api.call('GET', '/api/households', { contract: false });
    expect(response.status).toBe(401);
    expect(response.headers['cache-control'] ?? '').not.toBe('private, no-store');
  });
});
