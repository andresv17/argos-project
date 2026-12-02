/**
 * Sentinels 018 Bloque B (T2540, Agente /sentinels): superficie expuesta de la aplicación de producción en modo local.
 * Archivos y artefactos sensibles (.env, .git, bases de datos, backups, source maps, package.json, documentación de API),
 * errores sin trazas, y entradas con codificación porcentual malformada. Solo instancia local (inject, sin red).
 * El SPA devuelve index.html para rutas desconocidas; por eso se comprueba el CONTENIDO sensible, no solo el 200.
 *
 * @implements REQ-SEC18-002, REQ-SEC18-007, NFR-018-003
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { loadAppConfig, type AppConfig } from '../../src/infrastructure/config/app-config.ts';
import { createProductionApp } from '../../src/infrastructure/http/server.ts';

const SENSITIVE_PATHS = ['/.env', '/.env.local', '/.git/config', '/.git/HEAD', '/package.json', '/tsconfig.json', '/backup.zip', '/db.sqlite', '/dump.sql', '/assets/index.js.map', '/index.js.map', '/.DS_Store', '/server.js', '/src/infrastructure/config/app-config.ts', '/api/openapi.json', '/openapi.json', '/api/docs'];
/** Marcas de contenido que solo aparecerían si el archivo real se sirviera (no el index.html del SPA). */
const SECRET_MARKERS = ['DB_PASSWORD', 'ARGOS_AUDIT_HMAC_SECRET=', '[core]', 'ref: refs/', 'SQLite format 3', 'INSERT INTO', '"scripts"', 'sourcesContent', 'import { loadAppConfig'];

let app: FastifyInstance | undefined;
let sandbox: string | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
  if (sandbox !== undefined) rmSync(sandbox, { recursive: true, force: true });
  sandbox = undefined;
});

async function production(): Promise<FastifyInstance> {
  sandbox = mkdtempSync(join(tmpdir(), 'argos-sen-018-b3-'));
  // Un índice estático real (el SPA) con una marca; los archivos sensibles NO existen en el staticRoot.
  writeFileSync(join(sandbox, 'index.html'), '<!doctype html><html><body>argos</body></html>');
  const base: AppConfig = loadAppConfig({ NODE_ENV: 'test', DATABASE_PATH: join(sandbox, 'argos.sqlite') });
  app = await createProductionApp({ ...base, host: '127.0.0.1' } as AppConfig, false, { staticRoot: sandbox });
  return app;
}

describe('B3 archivos expuestos (T2540): ninguna ruta sirve contenido sensible', () => {
  it('[REQ-SEC18-002] ninguna ruta sensible devuelve contenido de secretos, código fuente, base de datos ni documentación interna', async () => {
    const server = await production();
    const leaks: string[] = [];
    for (const path of SENSITIVE_PATHS) {
      const r = await server.inject({ method: 'GET', url: path });
      for (const marker of SECRET_MARKERS) if (r.body.includes(marker)) leaks.push(`${path} -> ${r.statusCode} contiene "${marker}"`);
      if (r.statusCode === 200 && r.headers['content-type']?.toString().startsWith('application/json')) leaks.push(`${path} -> 200 JSON inesperado`);
    }
    expect(leaks).toEqual([]);
  });
});

describe('B3 errores sin trazas ni versiones (T2540)', () => {
  it('[REQ-SEC18-002] 404 de API y error de cuerpo no revelan pila, rutas de disco ni nombre de librería', async () => {
    const server = await production();
    const samples = [
      await server.inject({ method: 'GET', url: '/api/no-existe' }),
      await server.inject({ method: 'POST', url: '/api/auth/login', headers: { 'content-type': 'application/json', 'x-argos-request': '1' }, payload: '{bad json' }),
      await server.inject({ method: 'POST', url: '/api/auth/login', headers: { 'content-type': 'application/json', 'x-argos-request': '1' }, payload: '[]' }),
    ];
    const leaks = samples.flatMap((r) => {
      const found: string[] = [];
      if (/\n\s+at |node:internal|\/Users\/|Proyecto Argos|\/src\/|\.ts:\d+/.test(r.body)) found.push(`${r.statusCode} pila o ruta: ${r.body.slice(0, 120)}`);
      if (/fastify|node_modules|pg@|better-sqlite3/i.test(r.body)) found.push(`${r.statusCode} librería: ${r.body.slice(0, 120)}`);
      return found;
    });
    expect(leaks).toEqual([]);
  });
});

describe('B3 codificación porcentual malformada (hallazgo BAJO H-018-B3-01, reproducido en vivo)', () => {
  it('rutas con %2e%2e o ..%2f no deben responder 500 ERR-INTERNAL-UNEXPECTED', async () => {
    const server = await production();
    const urls = ['/api/%2e%2e', '/api/emergency/%2e%2e', '/api/pets/..%2f..%2fpackage.json', '/%zz'];
    const statuses: string[] = [];
    for (const url of urls) {
      const r = await server.inject({ method: 'GET', url });
      statuses.push(`${url} -> ${r.statusCode}`);
    }
    console.info('[sentinels-018 T2540 %-encoding] ', statuses.join(' | '));
    expect(statuses.filter((s) => s.endsWith(' 500'))).toEqual([]);
  });
});
