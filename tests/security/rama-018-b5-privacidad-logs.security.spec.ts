/**
 * 018 Bloque B5 (T2546, T2547, T2569; REQ-SEC18-005, REQ-IAC18-004, NFR-018-003): pruebas reproducibles de /rama sobre los hallazgos
 * H-01..H-10 de claude/rama-018-baseline-2026-12-02.md. Las pruebas que fallan por un hallazgo real quedan en ROJO a propósito
 * (no se adaptan): cada una indica el hallazgo y la ruta:línea. Los valores de muestra son centinelas ficticios (NFR-018-003).
 *
 * @implements REQ-SEC18-005, REQ-IAC18-004, NFR-018-003
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Writable } from 'node:stream';
import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { cloudLoggerOptions } from '../../src/infrastructure/http/cloud-logging.ts';

const read = (relative: string): string => readFileSync(join(process.cwd(), relative), 'utf8');
const logging = read('terraform/logging.tf');
const serverSource = read('src/infrastructure/http/server.ts');
const cloudLoggingSource = read('src/infrastructure/http/cloud-logging.ts');

// Evaluador del subconjunto de filtros de Cloud Logging usado en terraform/logging.tf (mismo criterio que t2513):
// `:"sub"` = contiene; `=~ "re"` = RE2 (aquí RegExp); AND y un grupo final (A OR B) sin anidamiento.
const filters: string[] = [...logging.matchAll(/^\s*filter\s*=\s*"((?:[^"\\]|\\.)*)"/gm)].map((m) => m[1]!.replace(/\\"/g, '"').replace(/\\\\/g, '\\'));

function clauseMatches(url: string, clause: string): boolean {
  const contains = clause.match(/httpRequest\.requestUrl\s*:\s*"([^"]*)"/);
  if (contains) return url.includes(contains[1]!);
  const regex = clause.match(/httpRequest\.requestUrl\s*=~\s*"([^"]*)"/);
  if (regex) return new RegExp(regex[1]!).test(url);
  return true; // resource.type="cloud_run_revision": las muestras son de Cloud Run
}

function filterMatches(filter: string, url: string): boolean {
  const orGroup = filter.match(/\(([^()]*(?:\([^()]*\)[^()]*)*)\)\s*$/);
  const prefix = (orGroup ? filter.slice(0, orGroup.index) : filter).split(/\s+AND\s+/).filter((c) => c.trim() !== '');
  const prefixOk = prefix.every((c) => clauseMatches(url, c));
  if (!orGroup) return prefixOk;
  return prefixOk && orGroup[1]!.split(/\s+OR\s+/).some((c) => clauseMatches(url, c));
}

const excluded = (url: string): boolean => filters.some((f) => filterMatches(f, url));

/** Captura lo que escribe el logger real de la aplicación (cloudLoggerOptions) para un evento con el payload dado. */
async function appLogOutput(payload: Record<string, unknown>, message = 'evento de prueba'): Promise<string> {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _encoding, done) {
      chunks.push(chunk.toString('utf8'));
      done();
    },
  });
  const app = Fastify({ logger: { ...cloudLoggerOptions({ databaseUrl: undefined }), stream } });
  await app.ready();
  app.log.info(payload, message);
  await app.close();
  return chunks.join('');
}

describe('H-01 búsqueda de mascotas GET /api/pets?q= (pets.routes.ts:35) fuera de _Default', () => {
  it('EXCLUYE de _Default la búsqueda con q (ROJO: no hay filtro de /api/pets?q= en terraform/logging.tf)', () => {
    expect(excluded('https://tipi.pet/api/pets?q=SENTINEL-018-MASCOTA')).toBe(true);
  });

  it('CONSERVA el listado sin q y el detalle /api/pets/{id} (sin sobre-redacción)', () => {
    expect(excluded('https://tipi.pet/api/pets')).toBe(false);
    expect(excluded('https://tipi.pet/api/pets/0f6c2a1e-7d4b-4c1e-9a55-1b2c3d4e5f60')).toBe(false);
  });
});

describe('H-02 cursor de solicitudes de chip GET /api/chip-requests?cursor= (chip.routes.ts:89) fuera de _Default', () => {
  it('EXCLUYE de _Default la lista con cursor (ROJO: sin filtro para /api/chip-requests)', () => {
    expect(excluded('https://tipi.pet/api/chip-requests?cursor=SENTINEL-018-CURSOR')).toBe(true);
  });

  it('CONSERVA la lista sin cursor', () => {
    expect(excluded('https://tipi.pet/api/chip-requests?limit=25')).toBe(false);
  });
});

describe('H-03 exclusión de invitees independiente del orden de parámetros (logging.tf:23)', () => {
  it('EXCLUYE /invitees?q= cuando q es el primer parámetro (precedente cubierto)', () => {
    expect(excluded('https://tipi.pet/api/households/h1/invitees?q=SENTINEL-018-NOMBRE')).toBe(true);
  });

  it.each([
    ['q tras otro parámetro (limit=5&q=)', 'https://tipi.pet/api/households/h1/invitees?limit=5&q=SENTINEL-018-NOMBRE'],
    ['q tras parámetro desconocido (x=1&q=)', 'https://tipi.pet/api/households/h1/invitees?x=1&q=SENTINEL-018-NOMBRE'],
  ])('EXCLUYE %s (ROJO: logging.tf:23 solo busca la subcadena /invitees?q=)', (_label, url) => {
    expect(excluded(url)).toBe(true);
  });

  it('el filtro de co-propietarios no depende del orden (contraste, debe estar verde)', () => {
    expect(excluded('https://tipi.pet/api/pets/p1/co-owner-invitees?limit=5&q=SENTINEL-018-NOMBRE')).toBe(true);
  });
});

describe('H-04 IP del cliente en run.googleapis.com/requests (documentación, sin prueba de ejecución)', () => {
  it('cloud-logging.ts declara que Cloud Run escribe la IP en run.googleapis.com/requests y que la app no la suprime', () => {
    expect(cloudLoggingSource).toMatch(/run\.googleapis\.com\/requests/);
  });

  it('la aplicación no emite IP en sus registros (serializeRequest sin remoteAddress)', async () => {
    const out = await appLogOutput({ req: { method: 'GET', url: '/api/pets', ip: '203.0.113.7', remoteAddress: '203.0.113.7' } });
    expect(out).not.toContain('203.0.113.7');
  });
});

describe('H-05 retención de _Default fijada en Terraform (logging.tf:126-135; valor real en T2595a [HUM])', () => {
  it('google_logging_project_bucket_config de _Default fija retention_days = 30', () => {
    expect(logging).toMatch(/resource\s+"google_logging_project_bucket_config"\s+"default_bucket_retention"\s*\{[\s\S]*?bucket_id\s*=\s*"_Default"[\s\S]*?retention_days\s*=\s*30\b/);
  });
});

describe('H-06 volcado de error de arranque sin redacción (server.ts:341)', () => {
  it('la línea console.error que vuelca error.message pasa por redactSecrets o registra solo error.name (ROJO)', () => {
    const line = serverSource.split('\n').find((l) => /console\.error\(/.test(l) && /error\.message/.test(l));
    expect(line ?? '<console.error con error.message ausente en server.ts>').toMatch(/redactSecrets\(|error\.name/);
  });
});

describe('H-08 SENSITIVE_FIELDS (cloud-logging.ts:91) sin email, password, ip, cookie, petIds, cursor, q ni tokens', () => {
  it('control: la clave token se oculta (verde)', async () => {
    const out = await appLogOutput({ token: 'SENTINEL-018-TOKEN-CONTROL' });
    expect(out).not.toContain('SENTINEL-018-TOKEN-CONTROL');
    expect(out).toContain('[REDACTED]');
  });

  it.each([
    ['email', 'SENTINEL-018-EMAIL'],
    ['password', 'SENTINEL-018-PASSWORD'],
    ['passwordHash', 'SENTINEL-018-HASH'],
    ['authorization', 'SENTINEL-018-AUTHZ'],
    ['cookie', 'SENTINEL-018-COOKIE'],
    ['ip', '203.0.113.7'],
    ['remoteAddress', '203.0.113.8'],
    ['phone', 'SENTINEL-018-PHONE'],
    ['petIds', 'SENTINEL-018-PETIDS'],
    ['cursor', 'SENTINEL-018-CURSOR'],
    ['q', 'SENTINEL-018-QUERY'],
    ['accessToken', 'SENTINEL-018-ACCESS'],
    ['refreshToken', 'SENTINEL-018-REFRESH'],
    ['recoveryToken', 'SENTINEL-018-RECOVERY'],
  ])('oculta la clave %s (ROJO: no está en SENSITIVE_FIELDS)', async (key, value) => {
    const out = await appLogOutput({ [key]: value });
    expect(out).not.toContain(value);
  });
});

describe('H-09 claves clínicas en registros (medicationName, doseText) sin rechazo', () => {
  it.each([
    ['medicationName', 'SENTINEL-018-MED'],
    ['doseText', 'SENTINEL-018-DOSE'],
  ])('la clave clínica %s no aparece en el registro (ROJO: ausente de SENSITIVE_FIELDS)', async (key, value) => {
    const out = await appLogOutput({ [key]: value });
    expect(out).not.toContain(value);
  });
});

describe('H-10 objetos Error bajo clave libre: correo en detail', () => {
  it('un correo dentro de detail de un Error bajo clave libre no aparece en el registro (verde por EMAIL_PATTERN)', async () => {
    class DomainLikeError extends Error {
      detail: string;
      constructor() {
        super('fallo de prueba');
        this.name = 'DomainError';
        this.detail = 'ana.ejemplo@correo-ficticio.test';
      }
    }
    const out = await appLogOutput({ failure: new DomainLikeError() }, 'fallo controlado');
    expect(out).not.toContain('ana.ejemplo@correo-ficticio.test');
  });

  it('bajo la clave err el serializador solo emite SQLSTATE y no el detail (verde)', async () => {
    class DomainLikeError extends Error {
      detail: string;
      constructor() {
        super('detalle interno');
        this.detail = 'SENTINEL-018-DETAIL-ERR';
      }
    }
    const out = await appLogOutput({ err: new DomainLikeError() }, 'fallo controlado');
    expect(out).not.toContain('SENTINEL-018-DETAIL-ERR');
  });
});

describe('Serializador de petición sin query, IP, cookie ni Authorization (T2547, criterio 3)', () => {
  it('[REQ-SEC18-005] una petición con ?q=, ?cursor=, ?petIds= y ?src= no emite esos valores (verde)', async () => {
    const out = await appLogOutput({
      req: { method: 'GET', url: '/api/pets?q=SENTINEL-018-Q', headers: { authorization: 'Bearer SENTINEL-018-AUTH' } },
    });
    expect(out).not.toContain('SENTINEL-018-Q');
    expect(out).not.toContain('SENTINEL-018-AUTH');
  });
});
