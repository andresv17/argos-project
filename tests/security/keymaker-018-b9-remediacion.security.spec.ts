/**
 * Keymaker 018 B9 [GH:#30]: pruebas de las remediaciones que ningún spec previo cubre con socket real o con reloj inyectado.
 * - H-018-B6-04 (requestTimeout efectivo): un cuerpo que no termina cierra la conexión por socket TCP real, dentro del plazo configurado.
 * - H-018-B6-03 (cupo de subidas): cuerpos detenidos no agotan `ARGOS_MEDIA_MAX_CONCURRENT_UPLOADS`; el cupo vuelve a quedar libre y una subida legítima entra.
 * - EDGE-018-014 / H18-B-13 (límite de login por IP): ventana deslizante con reloj inyectado; un login correcto no gasta cupo.
 * - H-018-B5-ZAP-01 (parcial): `/api` a secas devuelve el 404 de API, no el HTML del SPA. CORP NO se aplica (ver acta: rompe los oráculos de respuesta uniforme V1/T1228).
 * Solo local: sockets a 127.0.0.1 en puerto efímero, SQLite en memoria, sin red externa.
 *
 * @implements REQ-SEC18-006, EDGE-018-011, EDGE-018-014, REQ-SEC18-002
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { connect, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { FixedClockAdapter } from '../../src/infrastructure/adapters/fixed-clock.adapter.ts';
import { buildApp } from '../../src/infrastructure/http/app.ts';
import { LoginIpRateLimiter } from '../../src/infrastructure/http/login-rate-limit.ts';
import { IN_MEMORY_DATABASE, openSqliteDatabase, type SqliteDatabase } from '../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { SqliteUnitOfWork } from '../../src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts';
import { PASSWORDS, TEST_RATE_LIMITS, canonicalState, createDeps } from '../fixtures/application-harness.ts';
import { ControlledStorage, DEFAULT_LIMITS, PNG } from '../fixtures/media-harness.ts';
import { seedSqlite } from '../fixtures/sqlite-harness.ts';
import { SpyPasswordHasher } from '../fixtures/test-doubles.ts';
import { NEW_PET } from '../integration/api/api-fixtures.ts';
import { createApi, type Api } from './exploits/security-harness.ts';

const NOW = new Date('2026-11-05T12:00:00.000Z');
const HOST = '127.0.0.1';
const apps: FastifyInstance[] = [];
const sockets: Socket[] = [];
const dbs: SqliteDatabase[] = [];
let api: Api | undefined;
let sandbox: string | undefined;

afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.destroy();
  await Promise.all(apps.splice(0).map((app) => app.close()));
  for (const db of dbs.splice(0)) db.close();
  await api?.close();
  api = undefined;
  if (sandbox !== undefined) rmSync(sandbox, { recursive: true, force: true });
  sandbox = undefined;
});

interface LiveApp {
  readonly app: FastifyInstance;
  readonly port: number;
}

/** App real escuchando en un puerto efímero de loopback, con temporizadores cortos para que la prueba sea rápida. */
async function liveApp(options: { readonly requestTimeoutMs?: number; readonly uploadBodyIdleMs?: number; readonly maxConcurrentUploads?: number }): Promise<LiveApp> {
  const db = openSqliteDatabase(IN_MEMORY_DATABASE);
  dbs.push(db);
  const uow = new SqliteUnitOfWork(db);
  await seedSqlite(uow, canonicalState());
  const base = createDeps(uow, new FixedClockAdapter(), new SpyPasswordHasher(), TEST_RATE_LIMITS);
  const deps: ApplicationDeps = { ...base, media: { storage: new ControlledStorage(() => NOW), limits: { ...DEFAULT_LIMITS, maxConcurrentUploads: options.maxConcurrentUploads ?? DEFAULT_LIMITS.maxConcurrentUploads } } };
  const app = await buildApp({
    deps,
    cookieSecure: false,
    ...(options.requestTimeoutMs === undefined ? {} : { requestTimeoutMs: options.requestTimeoutMs }),
    ...(options.uploadBodyIdleMs === undefined ? {} : { uploadBodyIdleMs: options.uploadBodyIdleMs }),
  });
  apps.push(app);
  await app.listen({ host: HOST, port: 0 });
  const address = app.server.address();
  if (address === null || typeof address === 'string') throw new Error('sin puerto');
  return { app, port: address.port };
}

/** Abre un socket, envía `head` (sin terminar el cuerpo) y resuelve cuando el servidor lo cierra, con lo recibido y el tiempo transcurrido. */
function stalledRequest(port: number, head: string): { readonly socket: Socket; readonly closed: Promise<{ readonly received: string; readonly elapsedMs: number }> } {
  const socket = connect({ host: HOST, port });
  sockets.push(socket);
  const started = Date.now();
  let received = '';
  socket.on('data', (chunk) => {
    received += chunk.toString('latin1');
  });
  socket.on('error', () => undefined);
  socket.write(head);
  const closed = new Promise<{ received: string; elapsedMs: number }>((resolve) => {
    socket.once('close', () => resolve({ received, elapsedMs: Date.now() - started }));
  });
  return { socket, closed };
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('H-018-B6-04 requestTimeout efectivo (EDGE-018-011), por socket TCP real', () => {
  it('[EDGE-018-011] un cuerpo con Content-Length 1000 del que solo llegan 2 bytes cierra la conexión en torno a requestTimeout (400 ms), no a los 70 s', async () => {
    const { port } = await liveApp({ requestTimeoutMs: 400 });
    const stalled = stalledRequest(port, `POST /api/auth/login HTTP/1.1\r\nHost: ${HOST}\r\nContent-Type: application/json\r\nX-Argos-Request: 1\r\nContent-Length: 1000\r\n\r\n{"`);
    const { received, elapsedMs } = await stalled.closed;
    expect({ closedBeforeFiveSeconds: elapsedMs < 5000, status: received.slice(0, 12) }).toEqual({ closedBeforeFiveSeconds: true, status: 'HTTP/1.1 408' });
  });

  it('control: sin requestTimeout acortado, una petición completa y rápida sigue respondiendo con normalidad', async () => {
    const { app } = await liveApp({});
    const response = await app.inject({ method: 'POST', url: '/api/auth/login', headers: { 'content-type': 'application/json', 'x-argos-request': '1' }, payload: JSON.stringify({ username: 'andres', password: PASSWORDS['andres'] }) });
    expect(response.statusCode).toBe(200);
  });
});

describe('H-018-B6-03 cuerpos detenidos no agotan el cupo de subidas (EDGE-018-011)', () => {
  it('2 subidas con cuerpo detenido ocupan el cupo de 2 mientras duran, se cortan a los 300 ms de inactividad y una subida legítima posterior entra con 201', async () => {
    const { app, port } = await liveApp({ uploadBodyIdleMs: 300, maxConcurrentUploads: 2 });
    const loginResponse = await app.inject({ method: 'POST', url: '/api/auth/login', headers: { 'content-type': 'application/json', 'x-argos-request': '1' }, payload: JSON.stringify({ username: 'andres', password: PASSWORDS['andres'] }) });
    const cookie = String(loginResponse.headers['set-cookie']).split(';')[0]!;
    const pet = await app.inject({ method: 'POST', url: '/api/pets', headers: { cookie, 'content-type': 'application/json', 'x-argos-request': '1' }, payload: JSON.stringify({ ...NEW_PET, name: 'Detenida 018' }) });
    const petId = (pet.json() as { id: string }).id;
    const head = `POST /api/pets/${petId}/media?kind=PHOTO HTTP/1.1\r\nHost: ${HOST}\r\nCookie: ${cookie}\r\nX-Argos-Request: 1\r\nContent-Type: image/png\r\nContent-Length: 5000\r\n\r\n\x89P`;
    const first = stalledRequest(port, head);
    const second = stalledRequest(port, head);
    await sleep(100);
    const duringStall = await app.inject({ method: 'POST', url: `/api/pets/${petId}/media?kind=PHOTO`, headers: { cookie, 'x-argos-request': '1', 'content-type': 'image/png' }, payload: Buffer.from(PNG(64)) });
    const [firstClosed, secondClosed] = await Promise.all([first.closed, second.closed]);
    // El cliente ve el cierre antes de que el servidor libere el cupo en su evento `close`: se reintenta durante un máximo de 2 s (el resultado final sigue siendo 201 o la prueba falla).
    let afterIdle = duringStall;
    for (let attempt = 0; attempt < 40 && afterIdle.statusCode === 429; attempt += 1) {
      await sleep(50);
      afterIdle = await app.inject({ method: 'POST', url: `/api/pets/${petId}/media?kind=PHOTO`, headers: { cookie, 'x-argos-request': '1', 'content-type': 'image/png' }, payload: Buffer.from(PNG(64)) });
    }
    expect({
      duringStall: duringStall.statusCode,
      stalledClosedFast: firstClosed.elapsedMs < 5000 && secondClosed.elapsedMs < 5000,
      afterIdle: afterIdle.statusCode,
    }).toEqual({ duringStall: 429, stalledClosedFast: true, afterIdle: 201 });
  });
});

describe('EDGE-018-014 límite de fallos de login por IP efectiva (H18-B-13)', () => {
  it('[EDGE-018-014] con tope 3 y ventana de 1 min: 3 fallos bloquean a la IP con 429 y Retry-After, otra IP no se ve afectada y la ventana vuelve a abrirse', () => {
    let now = Date.parse('2026-11-05T12:00:00.000Z');
    const limiter = new LoginIpRateLimiter(() => now, { maxFailures: 3, windowMinutes: 1 });
    for (let i = 0; i < 3; i += 1) {
      limiter.assertAllowed('203.0.113.1');
      limiter.recordFailure('203.0.113.1');
    }
    const blocked = (() => {
      try {
        limiter.assertAllowed('203.0.113.1');
        return 'PERMITIDA';
      } catch (error) {
        const typed = error as { code?: string; retryAfterSeconds?: number };
        return `${typed.code}/${typed.retryAfterSeconds}`;
      }
    })();
    limiter.assertAllowed('203.0.113.2');
    now += 61_000;
    limiter.assertAllowed('203.0.113.1');
    expect(blocked).toBe('ERR-RATE-LIMITED/60');
  });

  it('35 inicios de sesión CORRECTOS desde la misma IP no gastan cupo (solo los fallos de credenciales cuentan); el tope de 30 fallos no se alcanza', async () => {
    api = await createApi(canonicalState());
    const statuses = new Set<number>();
    for (let i = 0; i < 35; i += 1) {
      const response = await api.call('POST', '/api/auth/login', { body: { username: 'andres', password: PASSWORDS['andres'] }, contract: false, ip: '203.0.113.50' });
      statuses.add(response.status);
    }
    expect([...statuses]).toEqual([200]);
  });
});

describe('H-018-B5-ZAP-01 404 de API', () => {
  it('/api a secas responde 404 text/plain, no el HTML del SPA, y / sigue sirviendo el SPA', async () => {
    sandbox = mkdtempSync(join(tmpdir(), 'argos-b9-static-'));
    writeFileSync(join(sandbox, 'index.html'), '<!doctype html><html><body>argos</body></html>');
    const app = await buildApp({ deps: createDeps(new SqliteUnitOfWork(openSqliteDatabase(IN_MEMORY_DATABASE)), new FixedClockAdapter(), new SpyPasswordHasher(), TEST_RATE_LIMITS), cookieSecure: false, staticRoot: sandbox });
    apps.push(app);
    const bare = await app.inject({ method: 'GET', url: '/api' });
    const spa = await app.inject({ method: 'GET', url: '/' });
    expect({
      bare: [bare.statusCode, String(bare.headers['content-type']).startsWith('text/plain')],
      spa: spa.statusCode,
    }).toEqual({ bare: [404, true], spa: 200 });
  });
});
