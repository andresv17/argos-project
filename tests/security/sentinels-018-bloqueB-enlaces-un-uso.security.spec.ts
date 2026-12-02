import { afterEach, describe, expect, it } from 'vitest';
import { hashCareLinkToken } from '../../src/application/use-cases/care-link-support.ts';
import { ARGOS, HOUSEHOLD } from '../fixtures/application-harness.ts';
import { createShareApi, type ShareApi, type ShareApiResponse } from '../fixtures/share-api-harness.ts';
import { KEY } from '../fixtures/share-harness.ts';
import { createApi, problemOf, type Api, type ApiResponse } from '../integration/api/api-harness.ts';

/**
 * T2544 (Feature 018, Bloque B, #30; `/sentinels`): un solo uso, expiración, revocación, 404 uniforme y hash en servidor
 * de los enlaces de REQ-SEC18-003. Arnés in-process (`inject`) sobre SQLite en memoria; sin red.
 *
 * Criterio por tipo (fijado por la spec 015 y el código, no por suposición):
 * - Enlace de cuidador (`/api/care-links/**`, REQ-ENL15-001..005): REUTILIZABLE dentro de su vigencia por diseño
 *   (registra varias tomas). Se prueban revocación, expiración, 404 uniforme y almacenamiento del hash. «Un solo uso»
 *   NO aplica a este tipo y no se exige.
 * - Enlace compartido (`/api/shared/{token}`): revocación, expiración y 404 uniforme.
 * - Invitación de hogar (`/api/invitations/:householdId/accept`): la segunda aceptación debe fallar.
 * - Recuperación de contraseña: no hay ruta de recuperación en `src/infrastructure/http` (búsqueda sin resultados);
 *   no se prueba aquí y se reporta como no ejecutado.
 *
 * Cada 404 se compara por forma observable (estado, código y cuerpo) con el de un token inexistente.
 *
 * @implements REQ-SEC18-003, REQ-ENL15-002, REQ-ENL15-005, REQ-ENL15-008
 */

const NC = { contract: false } as const;
const NOW = '2026-12-02T15:00:00.000Z';
const PET = ARGOS.id;
const HID = HOUSEHOLD.id;
const NONEXISTENT_TOKEN = 'token-inexistente-sentinels-018-0000000000000000';

let api: Api | undefined;
let share: ShareApi | undefined;
afterEach(async () => {
  await api?.close();
  await share?.close();
  api = undefined;
  share = undefined;
});

async function setupCare(): Promise<Api> {
  api = await createApi();
  api.clock.setClock(NOW.slice(0, 10), NOW);
  return api;
}

async function setupShare(): Promise<ShareApi> {
  share = await createShareApi();
  share.clock.setClock(NOW.slice(0, 10), NOW);
  return share;
}

/** Token del enlace compartido: va en `url` tras `/shared/` (mismo criterio que t1533). */
function tokenFromUrl(json: unknown): string {
  return String((json as { url: string }).url).split('/shared/')[1]!;
}

/** Avanza el reloj de un arnés `hours` horas. */
function advance(clock: { setClock(date: string, iso: string): void }, hours: number): void {
  const later = new Date(Date.parse(NOW) + hours * 3_600_000).toISOString();
  clock.setClock(later.slice(0, 10), later);
}

/** Forma observable de un 404 uniforme: estado, código y cuerpo textual. */
function uniformShape(response: ApiResponse | ShareApiResponse): { status: number; code: string | undefined; text: string } {
  return { status: response.status, code: problemOf(response as ApiResponse)?.code, text: response.text };
}

describe('T2544 enlace de cuidador (REQ-ENL15-002/005, reutilizable en vigencia)', () => {
  it('[REQ-ENL15-005] control: el enlace vigente abre con 200', async () => {
    const a = await setupCare();
    const owner = await a.login('andres');
    const created = await a.call('POST', `/api/pets/${PET}/care-links`, { cookie: owner, body: { label: 'Cuidadora prueba', ttlHours: 24 }, ...NC });
    expect(created.status).toBe(201);
    const { token } = created.json as { token: string };
    const opened = await a.call('POST', '/api/care-links/open', { body: { token }, ...NC });
    expect(opened.status).toBe(200);
  });

  it('[REQ-ENL15-005] revocado: 404 ERR-ENL15-LINK-NOT-FOUND idéntico al de un token inexistente', async () => {
    const a = await setupCare();
    const owner = await a.login('andres');
    const created = await a.call('POST', `/api/pets/${PET}/care-links`, { cookie: owner, body: { label: 'Cuidadora revocar', ttlHours: 24 }, ...NC });
    const { token, link } = created.json as { token: string; link: { id: string } };
    const revoke = await a.call('DELETE', `/api/pets/${PET}/care-links/${link.id}`, { cookie: owner, ...NC });
    expect(revoke.status).toBe(204);
    const afterRevoke = await a.call('POST', '/api/care-links/open', { body: { token }, ...NC });
    const unknown = await a.call('POST', '/api/care-links/open', { body: { token: NONEXISTENT_TOKEN }, ...NC });
    expect(uniformShape(afterRevoke)).toEqual(uniformShape(unknown));
    expect(problemOf(afterRevoke)?.code).toBe('ERR-ENL15-LINK-NOT-FOUND');
  });

  it('[REQ-ENL15-005] vencido por tiempo (24 h): 404 uniforme idéntico al token inexistente', async () => {
    const a = await setupCare();
    const owner = await a.login('andres');
    const created = await a.call('POST', `/api/pets/${PET}/care-links`, { cookie: owner, body: { label: 'Cuidadora vencida', ttlHours: 24 }, ...NC });
    const { token } = created.json as { token: string };
    advance(a.clock, 25);
    const expired = await a.call('POST', '/api/care-links/open', { body: { token }, ...NC });
    const unknown = await a.call('POST', '/api/care-links/open', { body: { token: NONEXISTENT_TOKEN }, ...NC });
    expect(uniformShape(expired)).toEqual(uniformShape(unknown));
  });

  it('[REQ-ENL15-005] un enlace revocado no permite registrar tomas', async () => {
    const a = await setupCare();
    const owner = await a.login('andres');
    const created = await a.call('POST', `/api/pets/${PET}/care-links`, { cookie: owner, body: { label: 'Cuidadora escritura', ttlHours: 24 }, ...NC });
    const { token, link } = created.json as { token: string; link: { id: string } };
    await a.call('DELETE', `/api/pets/${PET}/care-links/${link.id}`, { cookie: owner, ...NC });
    const write = await a.call('POST', '/api/care-links/log', { body: { token, routineId: 'rutina-inexistente', date: '2026-12-02', time: '10:00' }, ...NC });
    expect(write.status).toBe(404);
  });

  it('[REQ-ENL15-008] el token no se guarda en claro: ninguna fila de care_links lo contiene', async () => {
    const a = await setupCare();
    const owner = await a.login('andres');
    const created = await a.call('POST', `/api/pets/${PET}/care-links`, { cookie: owner, body: { label: 'Cuidadora hash', ttlHours: 24 }, ...NC });
    const { token } = created.json as { token: string };
    const dump = JSON.stringify(a.db.prepare('SELECT * FROM care_links').all());
    expect(dump).not.toContain(token);
    expect(hashCareLinkToken(token)).toMatch(/^[0-9a-f]+$/);
  });
});

describe('T2544 enlace compartido (REQ-SEC18-003)', () => {
  it('[REQ-SEC18-003] control: el enlace vigente sirve el resumen con 200', async () => {
    const s = await setupShare();
    const owner = await s.login('andres');
    const created = await s.call('POST', `/api/pets/${PET}/share-links`, { cookie: owner, body: { expiresInDays: 1 }, headers: { 'idempotency-key': KEY(801) } });
    expect(created.status).toBe(201);
    const token = tokenFromUrl(created.json);
    expect((await s.publicGet(`/api/shared/${token}/summary`)).status).toBe(200);
  });

  it('[REQ-SEC18-003] revocado: 404 uniforme idéntico al token inexistente', async () => {
    const s = await setupShare();
    const owner = await s.login('andres');
    const created = await s.call('POST', `/api/pets/${PET}/share-links`, { cookie: owner, body: { expiresInDays: 1 }, headers: { 'idempotency-key': KEY(802) } });
    const { link } = created.json as { link: { id: string } };
    const token = tokenFromUrl(created.json);
    const revoke = await s.call('DELETE', `/api/share-links/${link.id}`, { cookie: owner });
    expect([200, 204]).toContain(revoke.status);
    const afterRevoke = await s.publicGet(`/api/shared/${token}/summary`);
    const unknown = await s.publicGet(`/api/shared/${NONEXISTENT_TOKEN}/summary`);
    expect(uniformShape(afterRevoke)).toEqual(uniformShape(unknown));
  });

  it('[REQ-SEC18-003] vencido por tiempo (1 día): 404 uniforme idéntico al token inexistente', async () => {
    const s = await setupShare();
    const owner = await s.login('andres');
    const created = await s.call('POST', `/api/pets/${PET}/share-links`, { cookie: owner, body: { expiresInDays: 1 }, headers: { 'idempotency-key': KEY(803) } });
    const token = tokenFromUrl(created.json);
    advance(s.clock, 25);
    const expired = await s.publicGet(`/api/shared/${token}/summary`);
    const unknown = await s.publicGet(`/api/shared/${NONEXISTENT_TOKEN}/summary`);
    expect(uniformShape(expired)).toEqual(uniformShape(unknown));
  });

  it('[REQ-SEC18-003] el token de compartir no se guarda en claro en share_links', async () => {
    const s = await setupShare();
    const owner = await s.login('andres');
    const created = await s.call('POST', `/api/pets/${PET}/share-links`, { cookie: owner, body: { expiresInDays: 1 }, headers: { 'idempotency-key': KEY(804) } });
    const token = tokenFromUrl(created.json);
    const dump = JSON.stringify(s.db.prepare('SELECT * FROM share_links').all());
    expect(dump).not.toContain(token);
  });
});

describe('T2544 invitación de hogar de un solo uso (REQ-SEC18-003)', () => {
  it('[REQ-SEC18-003] la segunda aceptación de la misma invitación falla', async () => {
    const a = await setupCare();
    const owner = await a.login('andres');
    const invite = await a.call('POST', `/api/households/${HID}/invitations`, { cookie: owner, body: { username: 'carlos_88', roleOnJoin: 'CAREGIVER' }, ...NC });
    expect([201, 202]).toContain(invite.status);
    const invitee = await a.login('carlos_88');
    const first = await a.call('POST', `/api/invitations/${HID}/accept`, { cookie: invitee, ...NC });
    expect(first.status).toBe(200);
    const second = await a.call('POST', `/api/invitations/${HID}/accept`, { cookie: invitee, ...NC });
    expect(second.status).toBeGreaterThanOrEqual(400);
  });
});
