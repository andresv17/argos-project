/**
 * Sentinels 018 Bloque B (T2549, T2564; Agente /sentinels): fuerza bruta, credential stuffing, límites por IP y
 * confianza en `X-Forwarded-For`. SOLO local: instancias en memoria/sandbox temporal, sin red externa.
 * Un fallo es un HALLAZGO con evidencia (esta suite no corrige src/). Los controles positivos prueban que el
 * vector es real antes de dar por ausente una defensa.
 *
 * Hallazgos esperados a verificar: H-018-B6-01 (login sin límite por IP: el bloqueo INV-AUTH-005 es por usuario,
 * EDGE-018-014 / T2567) y H-018-B6-02 (XFF con `trustProxyHops = 1` en entrada directa: el registro por IP se
 * puede eludir rotando la cabecera; mitigación prevista = `X-Origin-Verify` fail-closed, T2515).
 *
 * @implements REQ-SEC18-006, EDGE-018-005, EDGE-018-009, EDGE-018-014, INV-AUTH-005, REQ-EDG10-002
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { loadAppConfig, type AppConfig } from '../../src/infrastructure/config/app-config.ts';
import { createProductionApp } from '../../src/infrastructure/http/server.ts';
import { PASSWORDS } from '../fixtures/application-harness.ts';
import { createApi, problemOf, type Api } from './exploits/security-harness.ts';

const ATTACKER_IP = '198.51.100.66';
const LOCKOUT_CODE = 'ERR-AUTH-TOO-MANY-ATTEMPTS';
const REGISTRATION_CODE = 'ERR-ACCOUNT-REGISTRATION-RATE-LIMITED';
const RATE_LIMIT_STATUS = 429;

let api: Api | undefined;
let sandbox: string | undefined;
const apps: FastifyInstance[] = [];
afterEach(async () => {
  await api?.close();
  api = undefined;
  await Promise.all(apps.splice(0).map((app) => app.close()));
  if (sandbox !== undefined) rmSync(sandbox, { recursive: true, force: true });
  sandbox = undefined;
});

const registration = (username: string) => ({ birthDate: '1990-05-20', email: `${username}@ejemplo.test`, adultDeclaration: true, termsAccepted: true, username, password: 'Clave2026segura!', confirmPassword: 'Clave2026segura!', displayName: 'Sentinel 018' });

describe('B6 fuerza bruta: bloqueo por usuario (INV-AUTH-005)', () => {
  it('control positivo: 5 fallos contra una cuenta real bloquean también la contraseña correcta', async () => {
    api = await createApi();
    const statuses: string[] = [];
    for (let i = 0; i < 8; i++) {
      const r = await api.call('POST', '/api/auth/login', { body: { username: 'andres', password: `intento-${i}-incorrecto` }, contract: false, ip: ATTACKER_IP });
      statuses.push(`${r.status}/${problemOf(r)?.code ?? '-'}`);
    }
    const correct = await api.call('POST', '/api/auth/login', { body: { username: 'andres', password: PASSWORDS['andres']! }, contract: false, ip: ATTACKER_IP });
    console.info('[sentinels-018 T2549 login usuario] intentos:', statuses.join(' | '), '| correcta tras bloqueo:', correct.status, problemOf(correct)?.code ?? '-');
    expect(statuses.some((s) => s.endsWith(LOCKOUT_CODE)), 'debe activarse el bloqueo por usuario').toBe(true);
    expect(problemOf(correct)?.code).toBe(LOCKOUT_CODE);
  });
});

describe('B6 credential stuffing: límite por IP en login (EDGE-018-014 / T2567)', () => {
  it('[REQ-SEC18-006] 60 usuarios distintos con contraseña errónea desde una misma IP: debe aparecer 429 en algún punto', async () => {
    api = await createApi();
    const outcomes: Record<string, number> = {};
    for (let i = 0; i < 60; i++) {
      const r = await api.call('POST', '/api/auth/login', { body: { username: `victima.${i}`, password: 'Contrasena-Filtrada-2026!' }, contract: false, ip: ATTACKER_IP });
      const key = `${r.status}/${problemOf(r)?.code ?? '-'}`;
      outcomes[key] = (outcomes[key] ?? 0) + 1;
    }
    console.info('[sentinels-018 T2549 stuffing] distribución de respuestas:', JSON.stringify(outcomes));
    expect(Object.keys(outcomes).some((k) => k.startsWith(`${RATE_LIMIT_STATUS}/`)), 'sin límite por IP en /api/auth/login: 60 intentos sin 429').toBe(true);
  });
});

describe('B6 límite por IP de registro (EDGE-009-040, control)', () => {
  it('la sexta cuenta nueva desde la misma IP recibe 429 ERR-ACCOUNT-REGISTRATION-RATE-LIMITED', async () => {
    api = await createApi();
    const outcomes: string[] = [];
    for (let i = 0; i < 7; i++) {
      const r = await api.call('POST', '/api/auth/register', { body: registration(`sen018.${i}`), contract: false, ip: ATTACKER_IP });
      outcomes.push(`${r.status}/${problemOf(r)?.code ?? '-'}`);
    }
    console.info('[sentinels-018 T2549 registro IP] respuestas:', outcomes.join(' | '));
    expect(outcomes.slice(0, 5).every((s) => s.startsWith('201'))).toBe(true);
    expect(outcomes[5]).toBe(`${RATE_LIMIT_STATUS}/${REGISTRATION_CODE}`);
  });
});

describe('T2564 X-Forwarded-For con trustProxyHops = 1 en entrada directa (EDGE-018-009)', () => {
  async function productionInstance(extraEnv: Record<string, string> = {}): Promise<FastifyInstance> {
    sandbox = mkdtempSync(join(tmpdir(), 'argos-sen-018-b6-'));
    const base: AppConfig = loadAppConfig({ NODE_ENV: 'test', DATABASE_PATH: join(sandbox, 'argos.sqlite'), ...extraEnv });
    // `originVerifySecret` es una propiedad NO enumerable (app-config.ts:636): un spread la perdería y el guard no se activaría.
    const overridden = Object.defineProperty({ ...base, host: '0.0.0.0', trustProxyHops: 1 }, 'originVerifySecret', { value: base.originVerifySecret, enumerable: false });
    const app = await createProductionApp(overridden as AppConfig, false, { staticRoot: sandbox });
    apps.push(app);
    return app;
  }

  it('rotar X-Forwarded-For desde el mismo socket esquiva el límite de registro por IP (hallazgo H-018-B6-02)', async () => {
    const app = await productionInstance();
    const results: string[] = [];
    for (let i = 0; i < 7; i++) {
      const r = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        remoteAddress: ATTACKER_IP,
        headers: { 'content-type': 'application/json', 'x-argos-request': '1', 'x-forwarded-for': `203.0.113.${10 + i}` },
        payload: JSON.stringify(registration(`xff.${i}`)),
      });
      results.push(String(r.statusCode));
    }
    console.info('[sentinels-018 T2564 XFF sin origin-verify] estados:', results.join(' | '));
    // Esperado si la defensa existe: la sexta petición queda limitada aunque cambie el XFF (la IP efectiva es el socket).
    expect(results).toContain(String(RATE_LIMIT_STATUS));
  });

  it('[EDGE-018-009] con ARGOS_ORIGIN_VERIFY_SECRET, una entrada sin cabecera X-Origin-Verify responde 403 antes de cualquier límite', async () => {
    const secret = 'sentinel-018-secreto-de-prueba-0123456789abcdef';
    const app = await productionInstance({ ARGOS_ORIGIN_VERIFY_SECRET: secret });
    const results: string[] = [];
    for (let i = 0; i < 7; i++) {
      const r = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        remoteAddress: ATTACKER_IP,
        headers: { 'content-type': 'application/json', 'x-argos-request': '1', 'x-forwarded-for': `203.0.113.${40 + i}` },
        payload: JSON.stringify(registration(`ov.${i}`)),
      });
      results.push(String(r.statusCode));
    }
    console.info('[sentinels-018 T2564 XFF con origin-verify, sin cabecera] estados:', results.join(' | '));
    expect(results.every((s) => s === '403')).toBe(true);
  });
});
