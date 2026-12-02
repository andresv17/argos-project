/**
 * T2514 (018, REQ-IAC18-007, EDGE-018-004, Q18-01 = A): pruebas ROJAS de `X-Origin-Verify` fail-closed en produccion.
 * Hoy el secreto es opcional y, ausente, el guard no se registra (fail-open). Esperado: en produccion el arranque falla sin secreto valido,
 * el guard nunca se registra con secreto vacio, las exenciones son EXACTAS (`/healthz`, `/readyz`, `/internal/maintenance`,
 * `/internal/scene-worker`; ninguna otra `/internal/*`), comparacion en tiempo constante y 403 con `Cache-Control: no-store`.
 *
 * @implements REQ-IAC18-007, EDGE-018-004
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { AppConfigError, loadAppConfig } from '../../src/infrastructure/config/app-config.ts';
import { ORIGIN_VERIFY_HEADER, registerOriginVerifyGuard } from '../../src/infrastructure/http/plugins/origin-verify.ts';
import { PROD_SCENE, loadAppConfigActivated } from '../fixtures/scene-config-fixtures.ts';

const SECRET = 'ab'.repeat(32);
const PROD_ENV = {
  NODE_ENV: 'production',
  COOKIE_SECURE: 'true',
  ARGOS_ADMIN_EMAILS: 'admin.raiz@example.test',
  ARGOS_AUDIT_HMAC_SECRET: '1f'.repeat(32),
  ARGOS_MEDIA_DRIVER: 'gcs',
  ARGOS_MEDIA_BUCKET: 'argos-test-media',
  ...PROD_SCENE,
} as const;

describe('T2514 arranque en produccion (fail-closed)', () => {
  it('control: produccion CON secreto de origen valido arranca', () => {
    const config = loadAppConfigActivated({ ...PROD_ENV, ARGOS_ORIGIN_VERIFY_SECRET: SECRET });
    expect(config.originVerifySecret).toBe(SECRET);
  });

  it('[EDGE-018-004][REQ-IAC18-007] produccion SIN ARGOS_ORIGIN_VERIFY_SECRET falla el arranque nombrando solo la variable', () => {
    let caught: unknown;
    try {
      loadAppConfigActivated({ ...PROD_ENV });
    } catch (e) {
      caught = e;
    }
    expect(caught, 'arranco en produccion sin secreto de origen (fail-open)').toBeInstanceOf(AppConfigError);
    expect((caught as AppConfigError).variables).toContain('ARGOS_ORIGIN_VERIFY_SECRET');
  });

  it('produccion con secreto VACIO falla el arranque', () => {
    expect(() => loadAppConfigActivated({ ...PROD_ENV, ARGOS_ORIGIN_VERIFY_SECRET: '' })).toThrowError(AppConfigError);
  });

  it('produccion con secreto invalido (corto) falla sin revelar el valor', () => {
    try {
      loadAppConfigActivated({ ...PROD_ENV, ARGOS_ORIGIN_VERIFY_SECRET: 'corto' });
      expect.unreachable('debio lanzar');
    } catch (e) {
      expect(e).toBeInstanceOf(AppConfigError);
      expect((e as Error).message).not.toContain('corto');
    }
  });

  it('fuera de produccion el secreto sigue siendo opcional (sin regresion de desarrollo/pruebas)', () => {
    expect(loadAppConfig({ NODE_ENV: 'test' }).originVerifySecret).toBeNull();
    const dev = { NODE_ENV: 'development', ARGOS_AUDIT_HMAC_SECRET: '1f'.repeat(32), ARGOS_SCENE_QUOTA_HMAC_SECRET: 'c3'.repeat(32) };
    expect(loadAppConfig(dev).originVerifySecret).toBeNull();
  });
});

async function buildGuarded(secret: string) {
  const app = Fastify();
  registerOriginVerifyGuard(app, secret);
  app.all('/*', async () => 'ok');
  await app.ready();
  return app;
}

describe('T2514 guard: nunca se registra con secreto vacio (fail-closed)', () => {
  it('registerOriginVerifyGuard con secreto vacio lanza (no admite cabecera vacia como valida)', () => {
    expect(() => registerOriginVerifyGuard(Fastify(), '')).toThrow(AppConfigError);
  });
});

describe('T2514 guard: exenciones EXACTAS', () => {
  it.each(['/healthz', '/readyz', '/internal/maintenance', '/internal/scene-worker', '/healthz?x=1', '/internal/scene-worker?a=b'])('%s pasa SIN cabecera', async (url) => {
    const app = await buildGuarded(SECRET);
    const res = await app.inject({ method: 'GET', url });
    expect(res.statusCode).not.toBe(403);
    await app.close();
  });

  it.each([
    '/internal/other',
    '/internal/',
    '/internal',
    '/internal/maintenance/extra',
    '/internal/scene-worker/x',
    '/internal/maintenance%2Fx',
    '/healthz/',
    '/healthz/extra',
    '/readyz/x',
    '/HEALTHZ',
    '/Internal/maintenance',
    '/api/pets',
    '/',
    '/e/token',
  ])('[EDGE-018-015] %s se rechaza con 403 sin cabecera', async (url) => {
    const app = await buildGuarded(SECRET);
    const res = await app.inject({ method: 'GET', url });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it('una exencion NO se obtiene colando la ruta exenta en el query ni con parametros de ruta', async () => {
    const app = await buildGuarded(SECRET);
    for (const url of ['/api/pets?x=/healthz', '/api/pets?/internal/maintenance', '/api/pets;/healthz', '/api/pets#/healthz']) {
      expect((await app.inject({ method: 'GET', url })).statusCode, url).toBe(403);
    }
    await app.close();
  });
});

describe('T2514 guard: respuesta y comparacion', () => {
  it('403 con Cache-Control: no-store, sin eco del secreto ni de la cabecera recibida', async () => {
    const app = await buildGuarded(SECRET);
    const res = await app.inject({ method: 'GET', url: '/api/pets', headers: { [ORIGIN_VERIFY_HEADER]: 'x'.repeat(64) } });
    expect(res.statusCode).toBe(403);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).not.toContain(SECRET);
    expect(res.body).not.toContain('x'.repeat(64));
    await app.close();
  });

  it('cabecera correcta pasa; incorrecta, vacia, ausente o con prefijo/sufijo del secreto se rechazan', async () => {
    const app = await buildGuarded(SECRET);
    const ok = await app.inject({ method: 'GET', url: '/api/pets', headers: { [ORIGIN_VERIFY_HEADER]: SECRET } });
    expect(ok.statusCode).toBe(200);
    for (const value of ['', SECRET.slice(0, -1), `${SECRET}x`, SECRET.toUpperCase().replace(/[A-F]/g, 'A')]) {
      const res = await app.inject({ method: 'GET', url: '/api/pets', headers: { [ORIGIN_VERIFY_HEADER]: value } });
      expect(res.statusCode, `valor ${value.length} chars`).toBe(403);
    }
    await app.close();
  });

  it('cabecera duplicada (arreglo) se rechaza', async () => {
    const app = await buildGuarded(SECRET);
    const res = await app.inject({ method: 'GET', url: '/api/pets', headers: { [ORIGIN_VERIFY_HEADER]: [SECRET, SECRET] as unknown as string } });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it('comparacion en tiempo constante: usa timingSafeEqual y no compara el secreto con ===/==', () => {
    const src = readFileSync(join(process.cwd(), 'src', 'infrastructure', 'http', 'plugins', 'origin-verify.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(src).toContain('timingSafeEqual');
    expect(src).not.toMatch(/header\s*[!=]==?\s*secret|secret\s*[!=]==?\s*header|\.equals\(/);
  });
});
