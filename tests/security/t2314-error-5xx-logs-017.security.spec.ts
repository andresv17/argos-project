import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Writable } from 'node:stream';
import cookie from '@fastify/cookie';
import Fastify, { type FastifyInstance } from 'fastify';
import { describe, expect, it } from 'vitest';
import { lockOwnerThenPet } from '../../src/application/use-cases/use-case-support.ts';
import { DomainError } from '../../src/generated/index.ts';
import { DomainError as DomainErrorV31, ERROR_CATALOG as ERROR_CATALOG_V31 } from '../../src/generated/v31/index.ts';
import { cloudLoggerOptions, redactSecrets } from '../../src/infrastructure/http/cloud-logging.ts';
import { NotificationRateLimiter } from '../../src/infrastructure/http/notification-rate-limit.ts';
import { registerProblemDetails } from '../../src/infrastructure/http/plugins/problem-details.ts';
import { registerNotificationRoutes } from '../../src/infrastructure/http/routes/notifications.routes.ts';
import type { UseCases } from '../../src/infrastructure/http/routes/use-cases.ts';

/**
 * T2314 (Feature 017, Bloque A, GH #119; PRUEBAS ROJAS hasta T2315; `/keymaker`): lado SERVIDOR del error generico (`REQ-BUG17-003`, `NFR-017-002`, `AD-17-03`, `SC-017-003`; trinity H-17-04/05).
 * (1) Todo `5xx` deja UNA linea de log con `code`, ruta con plantilla y `requestId`, sin correo, token, identidad de contraparte ni `message`, tambien el `DomainError('ERR-INTERNAL-UNEXPECTED')`
 * lanzado a proposito (hoy sin log) y por el manejador propio de notificaciones. (2) `redactSecrets` oculta un correo. (3) Los `DomainError` con texto propio no interpolan datos de usuario ni ids
 * internos (el `detail` viaja en la respuesta). (4) Auditoria enumerada de respuestas de error sin `code` del catalogo y de carreras que acaban en el generico.
 * Sin PII ni claves reales: correo y token sinteticos (`@example.test`).
 *
 * @implements REQ-BUG17-003, NFR-017-002, AD-17-03, SC-017-003
 */
const EMAIL = 'persona.t2314@example.test';
const TOKEN = 'T'.repeat(43);
const COUNTERPART = 'contraparte-disputa-t2314';
const FASTIFY_ID_FIELDS = ['requestId', 'reqId'] as const;

interface Logged {
  readonly status: number;
  readonly body: string;
  readonly lines: Record<string, unknown>[];
  readonly raw: string;
}

async function appWith(register: (app: FastifyInstance) => void | Promise<void>): Promise<{ app: FastifyInstance; lines: string[] }> {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _encoding, done) {
      lines.push(chunk.toString('utf8'));
      done();
    },
  });
  const app = Fastify({ logger: { ...cloudLoggerOptions(), stream } });
  registerProblemDetails(app);
  await register(app);
  return { app, lines };
}

async function hit(register: (app: FastifyInstance) => void | Promise<void>, url: string, headers: Record<string, string> = {}): Promise<Logged> {
  const { app, lines } = await appWith(register);
  const response = await app.inject({ method: 'GET', url, headers });
  await app.close();
  const parsed = lines.flatMap((line) => line.split('\n').filter((l) => l.trim() !== '').map((l) => JSON.parse(l) as Record<string, unknown>));
  return { status: response.statusCode, body: response.body, lines: parsed, raw: lines.join('') };
}

const idOf = (line: Record<string, unknown>): string | undefined => FASTIFY_ID_FIELDS.map((f) => line[f]).find((v): v is string => typeof v === 'string' && v !== '');
/** Lineas de error (severidad ERROR/CRITICAL) de la peticion. */
const errorLines = (logged: Logged) => logged.lines.filter((l) => l['severity'] === 'ERROR' || l['severity'] === 'CRITICAL');

const throwDomain = (app: FastifyInstance): void => {
  app.get('/api/pets/:petId/x', async () => {
    throw new DomainError('ERR-INTERNAL-UNEXPECTED', `Fallo con ${EMAIL} y ${COUNTERPART}`);
  });
};
const throwRaw = (app: FastifyInstance): void => {
  app.get('/api/pets/:petId/x', async () => {
    throw new Error(`boom ${EMAIL} token=${TOKEN} contraparte=${COUNTERPART}`);
  });
};

/** Comprueba la linea estructurada de un 5xx: code, ruta con plantilla, requestId, sin PII ni message. */
function expectStructured5xx(logged: Logged): void {
  expect(logged.status).toBe(500);
  const lines = errorLines(logged);
  expect(lines, 'un 5xx deja EXACTAMENTE una linea de error').toHaveLength(1);
  const line = lines[0]!;
  expect(JSON.stringify(line), 'code del problema en la linea').toContain('ERR-INTERNAL-UNEXPECTED');
  expect((line['req'] as { url?: string } | undefined)?.url ?? line['route'] ?? line['url'], 'ruta con plantilla, no la URL real').toBe('/api/pets/:petId/x');
  expect(idOf(line), 'requestId (reqId de Fastify) serializado').toMatch(/\S+/);
  for (const secret of [EMAIL, TOKEN, COUNTERPART, 'boom', 'Fallo con']) expect(logged.raw, `fuga en logs: ${secret.slice(0, 8)}…`).not.toContain(secret);
  // `requestId` solo en log (AD-17-03): el cuerpo problem+json de 001 LOCKED no gana campos.
  const body = JSON.parse(logged.body) as Record<string, unknown>;
  expect(Object.keys(body).sort()).not.toContain('requestId');
  expect(logged.body).not.toContain(EMAIL);
  expect(body['code']).toBe('ERR-INTERNAL-UNEXPECTED');
}

describe('[NFR-017-002, AD-17-03] logs de 5xx con code, ruta con plantilla y requestId, sin PII', () => {
  it('[NFR-017-002] DomainError(ERR-INTERNAL-UNEXPECTED) lanzado a proposito: deja una linea estructurada (hoy ninguna: H-17-04)', async () => {
    expectStructured5xx(await hit(throwDomain, `/api/pets/aaaaaaaa-0000-0000-0000-000000000001/x?email=${EMAIL}`));
  });

  it('excepcion cruda: una linea con code (ERR-INTERNAL-UNEXPECTED), ruta con plantilla y requestId, sin message', async () => {
    expectStructured5xx(await hit(throwRaw, `/api/pets/aaaaaaaa-0000-0000-0000-000000000001/x?token=${TOKEN}`));
  });

  it('el manejador propio de notificaciones registra el 5xx de un DomainError(ERR-INTERNAL-UNEXPECTED) con requestId (notifications.routes.ts:72)', async () => {
    const useCases = {
      authenticate: { execute: async () => 'user-t2314' },
      listNotifications: {
        execute: async () => {
          throw new DomainError('ERR-INTERNAL-UNEXPECTED', `Fallo con ${EMAIL}`);
        },
      },
    } as unknown as UseCases;
    const logged = await hit(
      async (app) => {
        await app.register(cookie);
        registerNotificationRoutes(app, { useCases, cookieSecure: true, publicBaseUrl: 'http://127.0.0.1:5173' }, new NotificationRateLimiter(() => Date.now()));
      },
      '/api/notifications',
      { cookie: `argos_session=${'S'.repeat(43)}` },
    );
    expect(logged.status).toBe(500);
    expect(JSON.parse(logged.body)['code']).toBe('ERR-INTERNAL-UNEXPECTED');
    const lines = errorLines(logged);
    expect(lines, 'una linea de error en el 5xx de notificaciones').toHaveLength(1);
    expect(JSON.stringify(lines[0]), 'code del problema en la linea').toContain('ERR-INTERNAL-UNEXPECTED');
    expect(idOf(lines[0]!)).toMatch(/\S+/);
    expect(logged.raw).not.toContain(EMAIL);
  });

  it('un 4xx de dominio NO genera linea de error (control verde: solo los 5xx se registran como error)', async () => {
    const logged = await hit(
      (app) => {
        app.get('/api/pets/:petId/x', async () => {
          throw new DomainError('ERR-PET-NOT-FOUND');
        });
      },
      '/api/pets/aaaaaaaa-0000-0000-0000-000000000001/x',
    );
    expect(logged.status).toBe(404);
    expect(errorLines(logged)).toHaveLength(0);
  });
});

describe('[NFR-017-002, H-17-05] redactSecrets y objetos con clase', () => {
  it('un correo en un string logueado se redacta (hoy redactSecrets no tiene patron de correo)', () => {
    const clean = redactSecrets(`fallo del usuario ${EMAIL} al guardar`, undefined);
    expect(clean).not.toContain(EMAIL);
    expect(clean).not.toContain('@example.test');
  });

  it('un correo dentro de un objeto con clase (DomainError) pasado como campo del log no llega a la salida', async () => {
    const { app, lines } = await appWith((a) => {
      a.get('/x', async (request) => {
        request.log.warn({ detalle: new DomainError('ERR-INTERNAL-UNEXPECTED', `con ${EMAIL}`) }, `mensaje ${EMAIL}`);
        return {};
      });
    });
    await app.inject({ method: 'GET', url: '/x' });
    await app.close();
    expect(lines.join('')).not.toContain(EMAIL);
  });
});

/** Fuentes de `src/` (sin `generated/`) en lineas, para los barridos. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return entry === 'generated' ? [] : sourceFiles(path);
    return path.endsWith('.ts') ? [path] : [];
  });
}

describe('[NFR-017-002, H-17-05] los DomainError con texto propio no interpolan datos de usuario ni ids internos', () => {
  /** Interpolaciones constantes o nombres de campo/esquema/limites del propio codigo (no datos de la persona). */
  const SAFE = /^(?:[A-Z][A-Z0-9_]+|PET_LIST_FILTERS\.join\(', '\)|field(?: \?\? '\(raíz\)')?|named|schemaName|schema\.name|String\(error\.message\)|rules\.eventDateField)$/;
  /** Excepciones revisadas a mano: motivo de Ajv ya saneado; ids de los registros de la propia persona (REQ-FAL7-005); arranque de la base (no es de peticion). */
  const REVIEWED = new Set(['pet-invariants.ts:reason', "pet-invariants.ts:conflicting.join(', ')", 'sqlite-database.ts:reason']);
  const CALL = /new DomainError[A-Za-z0-9]*\(/;

  it('ningun `new DomainError*(...)` de src/ interpola un valor no constante (correo, zona horaria, rol, ids, fechas del usuario)', () => {
    const offenders: string[] = [];
    for (const file of sourceFiles('src')) {
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, index) => {
          if (!CALL.test(line)) return;
          for (const match of line.matchAll(/\$\{([^}]+)\}/g)) {
            const expression = match[1]!.trim();
            if (!SAFE.test(expression) && !REVIEWED.has(`${file.split('/').pop()}:${expression}`)) offenders.push(`${file}:${index + 1} \${${expression}}`);
          }
        });
    }
    expect(offenders.length, `interpolaciones de datos en DomainError (${offenders.length}):\n${offenders.join('\n')}`).toBe(0);
  });
});

describe('[REQ-BUG17-003] auditoria enumerada de respuestas de error sin `code` del catalogo (servidor)', () => {
  /** Respuestas uniformes SIN code por diseno (anti-enumeracion de /admin, REQ-ADM15; sin cuerpo en el worker de Cloud Tasks; estaticos). */
  const INTENTIONAL = ['admin-governance.routes.ts', 'admin-disputes.routes.ts', 'scene-worker.routes.ts', 'dev-media.routes.ts', 'ops-routes.ts'];

  it('toda respuesta 4xx/5xx de rutas de usuario lleva un `code` del catalogo (no `about:blank` ni `{ error, code: FST_*, message }`)', () => {
    const offenders: string[] = [];
    for (const file of sourceFiles('src/infrastructure/http/routes')) {
      if (INTENTIONAL.some((name) => file.endsWith(name))) continue;
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, index) => {
        // AD-17-07: la excepcion es por LINEA/funcion, marcada en el sitio (`// INTENTIONAL-NO-CODE: <motivo>`, en la propia linea o en las dos anteriores).
        const marked = lines.slice(Math.max(0, index - 2), index + 1).some((l) => l.includes('INTENTIONAL-NO-CODE:'));
        if (!marked && /\.(?:status|code)\((?:4|5)\d\d\)/.test(line) && /about:blank|error: 'Bad Request'/.test(line)) offenders.push(`${file}:${index + 1}`);
      });
    }
    expect(offenders.length, `respuestas de error sin code del catalogo:\n${offenders.join('\n')}`).toBe(0);
  });

  it('el 400 de los errores de framework no devuelve `error.message` de Fastify en el cuerpo (puede llevar datos de la peticion)', () => {
    const source = readFileSync('src/infrastructure/http/routes/shared.routes.ts', 'utf8');
    expect(source).not.toMatch(/send\(\{[^}]*message: error\.message/);
  });
});

describe('[REQ-BUG17-003] carreras previsibles que acaban en el generico', () => {
  it('lockOwnerThenPet: si el propietario cambia en los 3 intentos (traspaso concurrente) NO responde ERR-INTERNAL-UNEXPECTED 500 sino un 409 accionable del catalogo', async () => {
    let flip = 0;
    const repositories = {
      pets: {
        findById: async () => ({ id: 'p1', ownerUserId: `owner-${(flip += 1)}`, coOwners: [] }),
        findByIdForUpdate: async () => ({ id: 'p1', ownerUserId: `owner-${(flip += 1)}`, coOwners: [] }),
      },
      users: { findByIdForUpdate: async () => null },
    } as unknown as Parameters<typeof lockOwnerThenPet>[0];
    const error = await lockOwnerThenPet(repositories, 'p1').then(
      () => null,
      (e: unknown) => e,
    );
    expect(error, 'la carrera agotada debe fallar con un error de dominio').toBeInstanceOf(DomainErrorV31);
    const problem = error as DomainErrorV31;
    expect(problem.code, 'la carrera es previsible: no es el generico').toBe('ERR-REC-CONFLICT');
    expect(problem.status).toBe(409);
    expect(problem.detail, 'el detalle sale del catalogo 3.1.0').toBe(ERROR_CATALOG_V31['ERR-REC-CONFLICT'].detailTemplate);
  });

  it('control verde: los 5xx reales de composicion ausente conservan ERR-INTERNAL-UNEXPECTED', () => {
    const source = readFileSync('src/application/use-cases/scene-use-cases.ts', 'utf8');
    expect(source).toContain("'ERR-INTERNAL-UNEXPECTED', 'La escena del hogar no está configurada.'");
  });
});
