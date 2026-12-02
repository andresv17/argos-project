/**
 * Keymaker 018 H-018-B6-03 (resolución Neo iter 133: sin cupo por usuario): cuerpos detenidos se liberan por INACTIVIDAD (`bodyIdleMs`), no por cupo de usuario.
 * Cuatro sockets TCP reales con cuerpo detenido (tope global 4): mientras duran, cualquier subida (incluida la de otro usuario) recibe 429 con `connection: close`;
 * al vencer `bodyIdleMs` el socket se destruye, el cupo se libera y las subidas vuelven a 201. Residual aceptado: un usuario puede ocupar hasta `max` cupos durante <= bodyIdleMs (EDGE-018-003).
 * Solo local (127.0.0.1, SQLite en memoria).
 *
 * @implements REQ-SEC18-006, EDGE-018-011
 */
import { connect, type Socket } from 'node:net';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { FixedClockAdapter } from '../../src/infrastructure/adapters/fixed-clock.adapter.ts';
import { buildApp } from '../../src/infrastructure/http/app.ts';
import { IN_MEMORY_DATABASE, openSqliteDatabase, type SqliteDatabase } from '../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { SqliteUnitOfWork } from '../../src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts';
import { PASSWORDS, TEST_RATE_LIMITS, canonicalState, createDeps } from '../fixtures/application-harness.ts';
import { ControlledStorage, DEFAULT_LIMITS, PNG } from '../fixtures/media-harness.ts';
import { seedSqlite } from '../fixtures/sqlite-harness.ts';
import { SpyPasswordHasher } from '../fixtures/test-doubles.ts';
import { NEW_PET } from '../integration/api/api-fixtures.ts';

const NOW = new Date('2026-11-05T12:00:00.000Z');
const HOST = '127.0.0.1';
const IDLE_MS = 600;
let app: FastifyInstance | undefined;
let db: SqliteDatabase | undefined;
const sockets: Socket[] = [];

afterEach(async () => {
  for (const s of sockets.splice(0)) s.destroy();
  await app?.close();
  db?.close();
  app = undefined;
  db = undefined;
});

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const JSON_HEADERS = { 'content-type': 'application/json', 'x-argos-request': '1' };

async function login(a: FastifyInstance, username: string): Promise<string> {
  const r = await a.inject({ method: 'POST', url: '/api/auth/login', headers: JSON_HEADERS, payload: JSON.stringify({ username, password: PASSWORDS[username] }) });
  if (r.statusCode !== 200) throw new Error(`login ${username}: ${r.statusCode} ${r.body}`);
  return String(r.headers['set-cookie']).split(';')[0]!;
}

function stalled(port: number, head: string): Promise<number> {
  const socket = connect({ host: HOST, port });
  sockets.push(socket);
  const started = Date.now();
  socket.on('error', () => undefined);
  socket.on('data', () => undefined);
  socket.write(head);
  return new Promise((resolve) => socket.once('close', () => resolve(Date.now() - started)));
}

describe('H-018-B6-03 liberación del cupo por inactividad del cuerpo (EDGE-018-003, EDGE-018-011)', () => {
  it('con 4 cuerpos detenidos (tope global 4) toda subida da 429 con connection: close y el cupo se libera al vencer bodyIdleMs, sin cupo por usuario', async () => {
    db = openSqliteDatabase(IN_MEMORY_DATABASE);
    const uow = new SqliteUnitOfWork(db);
    await seedSqlite(uow, canonicalState());
    const base = createDeps(uow, new FixedClockAdapter(), new SpyPasswordHasher(), TEST_RATE_LIMITS);
    const deps: ApplicationDeps = { ...base, media: { storage: new ControlledStorage(() => NOW), limits: { ...DEFAULT_LIMITS, maxConcurrentUploads: 4 } } };
    app = await buildApp({ deps, cookieSecure: false, uploadBodyIdleMs: IDLE_MS });
    await app.listen({ host: HOST, port: 0 });
    const address = app.server.address();
    if (address === null || typeof address === 'string') throw new Error('sin puerto');
    const a = app;

    const andres = await login(a, 'andres');
    const maria = await login(a, 'maria.v');
    const petOf = async (cookie: string, name: string) => ((await a.inject({ method: 'POST', url: '/api/pets', headers: { ...JSON_HEADERS, cookie }, payload: JSON.stringify({ ...NEW_PET, name }) })).json() as { id: string }).id;
    const andresPet = await petOf(andres, 'Detenida A');
    const mariaPet = await petOf(maria, 'Legitima M');
    const head = `POST /api/pets/${andresPet}/media?kind=PHOTO HTTP/1.1\r\nHost: ${HOST}\r\nCookie: ${andres}\r\nX-Argos-Request: 1\r\nContent-Type: image/png\r\nContent-Length: 5000\r\n\r\n\x89P`;
    const closes = [0, 1, 2, 3].map(() => stalled(address.port, head));
    await sleep(150);

    const upload = (cookie: string, petId: string) => a.inject({ method: 'POST', url: `/api/pets/${petId}/media?kind=PHOTO`, headers: { cookie, 'x-argos-request': '1', 'content-type': 'image/png' }, payload: Buffer.from(PNG(64)) });
    const mariaDuring = await upload(maria, mariaPet);
    const andresDuring = await upload(andres, andresPet);
    const elapsed = await Promise.all(closes);
    let andresAfter = andresDuring;
    for (let i = 0; i < 40 && andresAfter.statusCode === 429; i += 1) {
      await sleep(50);
      andresAfter = await upload(andres, andresPet);
    }
    const mariaAfter = await upload(maria, mariaPet);
    expect({
      mariaDuring: mariaDuring.statusCode,
      mariaConnection: mariaDuring.headers.connection,
      andresDuring: andresDuring.statusCode,
      stalledClosedByIdle: elapsed.every((ms) => ms >= IDLE_MS - 100 && ms < 5000),
      andresAfter: andresAfter.statusCode,
      mariaAfter: mariaAfter.statusCode,
    }).toEqual({
      mariaDuring: 429,
      mariaConnection: 'close',
      andresDuring: 429,
      stalledClosedByIdle: true,
      andresAfter: 201,
      mariaAfter: 201,
    });
  });
});
