/**
 * Sentinels 018 Bloque B, segunda pasada (T2549, Agente /sentinels): límite de generación de escenas por API (`GENERATE`,
 * 6 por hora y por usuario, `src/infrastructure/http/scene-rate-limit.ts:19`) y resto de la superficie de escenas que no
 * cubría `t874-escena.security.spec.ts` (tope de fallos) ni `t871`/`t1262` (consentimiento y reinicio de cuota).
 * Vectores sobre HTTP real (Fastify inject, generador fake, almacenamiento controlado):
 *   - el séptimo intento por hogar o por `/me` responde 429 `ERR-RATE-LIMITED` con `Retry-After`, sin llamar al generador;
 *   - el presupuesto es COMPARTIDO entre el hogar y `/me` del mismo usuario (clave por usuario, no por ruta);
 *   - un nuevo inicio de sesión, cabeceras `X-Forwarded-For` rotadas y otro hogar NO reinician el contador;
 *   - el presupuesto es por usuario: el de otro usuario sigue disponible;
 *   - doce peticiones simultáneas dejan pasar exactamente 6 (sin carrera en el contador);
 *   - una petición sin sesión (401) no consume presupuesto.
 * Controles positivos: los primeros 6 intentos no son 429. Un fallo es un HALLAZGO con evidencia: no se corrige src/.
 *
 * @implements REQ-ESC6-034, REQ-SEC18-006, EDGE-018-005, EDGE-018-006, INV-ESC6-007
 */
import { afterEach, describe, expect, it } from 'vitest';
import { HOUSEHOLD, canonicalState } from '../fixtures/application-harness.ts';
import { ControlledStorage, DEFAULT_LIMITS } from '../fixtures/media-harness.ts';
import { sceneFixture, type SceneFixture } from '../fixtures/scene-services-fixtures.ts';
import { createApi, problemOf, type Api, type ApiResponse } from '../integration/api/api-harness.ts';
import { SCENE_RATE_LIMITS } from '../../src/infrastructure/http/scene-rate-limit.ts';

const H1 = HOUSEHOLD.id;
const NOW_ISO = '2026-11-05T12:00:00.000Z';
const GENERATE_MAX = SCENE_RATE_LIMITS.GENERATE.max;
const KEY = (n: number): string => `c0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const BODY = { action: 'UPDATE' };

let api: Api | undefined;
let fixture: SceneFixture | undefined;
afterEach(async () => {
  await api?.close();
  api = undefined;
  fixture = undefined;
});

async function setup(): Promise<void> {
  fixture = sceneFixture({ mode: 'ok' });
  api = await createApi(canonicalState(), { scene: fixture.services, media: { storage: new ControlledStorage(() => new Date(NOW_ISO)), limits: { ...DEFAULT_LIMITS, maxBytes: 2_000_000 } } });
}

/** Un intento de generación por hogar (`base` = /api/households/H1 o /api/me) con clave de idempotencia única. */
const attempt = (cookie: string, base: string, n: number, headers: Record<string, string> = {}): Promise<ApiResponse> =>
  api!.call('POST', `${base}/scene/generate`, { cookie, body: BODY, headers: { 'idempotency-key': KEY(n), ...headers }, contract: false });

const HOUSEHOLD_BASE = `/api/households/${H1}`;
const ME_BASE = '/api/me';

describe('B6 límite de generación de escenas (T2549): GENERATE por usuario, no por ruta ni por sesión', () => {
  it(`control positivo y corte: los ${GENERATE_MAX} primeros intentos pasan el límite y el ${GENERATE_MAX + 1}.º responde 429 ERR-RATE-LIMITED con Retry-After`, async () => {
    await setup();
    const andres = await api!.login('andres');
    const statuses: number[] = [];
    for (let i = 1; i <= GENERATE_MAX + 1; i += 1) statuses.push((await attempt(andres, HOUSEHOLD_BASE, i)).status);
    console.info('[sentinels-018 T2549 GENERATE] estados:', statuses.join(','));
    expect(statuses.slice(0, GENERATE_MAX).every((s) => s !== 429), 'los primeros intentos deben pasar el límite').toBe(true);
    const last = await attempt(andres, HOUSEHOLD_BASE, GENERATE_MAX + 2);
    expect(last.status).toBe(429);
    expect(problemOf(last)?.code).toBe('ERR-RATE-LIMITED');
    expect(Number(last.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('el presupuesto es compartido entre el hogar y /api/me del mismo usuario', async () => {
    await setup();
    const andres = await api!.login('andres');
    for (let i = 1; i <= GENERATE_MAX; i += 1) await attempt(andres, i % 2 === 0 ? ME_BASE : HOUSEHOLD_BASE, i);
    const viaMe = await attempt(andres, ME_BASE, 100);
    const viaHousehold = await attempt(andres, HOUSEHOLD_BASE, 101);
    expect([viaMe.status, viaHousehold.status]).toEqual([429, 429]);
  });

  it('un nuevo inicio de sesión, X-Forwarded-For rotado y otro hogar no reinician el contador', async () => {
    await setup();
    const andres = await api!.login('andres');
    for (let i = 1; i <= GENERATE_MAX; i += 1) await attempt(andres, HOUSEHOLD_BASE, i);
    const relogin = await api!.login('andres');
    const rotated = await attempt(relogin, HOUSEHOLD_BASE, 200, { 'x-forwarded-for': '203.0.113.77' });
    const otherHousehold = await attempt(relogin, `/api/households/99999999-9999-4999-8999-999999999955`, 201, { 'x-forwarded-for': '203.0.113.78' });
    console.info('[sentinels-018 T2549 reinicio] re-login:', rotated.status, '| XFF rotado:', rotated.status, '| otro hogar:', otherHousehold.status);
    expect(rotated.status, 'nueva sesión y XFF no deben reiniciar el límite').toBe(429);
    expect(otherHousehold.status, 'otro hogar no debe reiniciar el límite').toBe(429);
  });

  it('el presupuesto es por usuario: agotado en andres, lucia.r conserva el suyo', async () => {
    await setup();
    const andres = await api!.login('andres');
    const lucia = await api!.login('lucia.r');
    for (let i = 1; i <= GENERATE_MAX; i += 1) await attempt(andres, HOUSEHOLD_BASE, i);
    const blocked = await attempt(andres, HOUSEHOLD_BASE, 300);
    const other = await attempt(lucia, `/api/me`, 301);
    expect(blocked.status, 'andres agotado').toBe(429);
    expect(other.status, 'el presupuesto de otro usuario no debe estar agotado').not.toBe(429);
  });

  it(`doce peticiones simultáneas dejan pasar exactamente ${GENERATE_MAX} (sin carrera en el contador)`, async () => {
    await setup();
    const maria = await api!.login('maria.v');
    const responses = await Promise.all(Array.from({ length: 12 }, (_, i) => attempt(maria, HOUSEHOLD_BASE, 400 + i)));
    const passed = responses.filter((r) => r.status !== 429).length;
    const limited = responses.filter((r) => r.status === 429).length;
    console.info('[sentinels-018 T2549 concurrencia] pasan:', passed, '| 429:', limited);
    expect([passed, limited]).toEqual([GENERATE_MAX, 12 - GENERATE_MAX]);
  });

  it('una petición sin sesión (401) no consume presupuesto del usuario legítimo', async () => {
    await setup();
    const andres = await api!.login('andres');
    for (let i = 1; i <= 10; i += 1) {
      const anon = await api!.call('POST', `${HOUSEHOLD_BASE}/scene/generate`, { body: BODY, headers: { 'idempotency-key': KEY(500 + i) }, contract: false });
      expect(anon.status).toBe(401);
    }
    const statuses: number[] = [];
    for (let i = 1; i <= GENERATE_MAX; i += 1) statuses.push((await attempt(andres, HOUSEHOLD_BASE, 600 + i)).status);
    expect(statuses.every((s) => s !== 429), 'la flota sin sesión no debe agotar el cupo de andres').toBe(true);
  });
});
