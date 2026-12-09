/**
 * T3500 (022, orden de Neo 2026-12-08, punto 3): flujo HTTP REAL de `POST /api/suggestions` con el arranque de produccion (`createProductionApp`, SQLite en archivo, reloj del sistema, driver `fake`
 * por defecto): con consentimiento vigente la respuesta trae `analysis = 'ANALYZED'` y `category`; un segundo envio parecido tambien se clasifica. El estado de las sugerencias se reactiva
 * con los parametros del panel (`suggestions.enabled`) como lo deja Neo.
 *
 * @implements REQ-SUG22-004, REQ-SUG22-005, REQ-IAD22-008
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { loadAppConfig } from '../../../src/infrastructure/config/app-config.ts';
import { createProductionApp } from '../../../src/infrastructure/http/server.ts';

const dirs: string[] = [];
const apps: FastifyInstance[] = [];
afterEach(async () => {
  for (const app of apps.splice(0)) await app.close();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('T3500 clasificacion al enviar por el arranque real con driver fake', () => {
  it.each([[true], [false]])('con consentimiento=%s', async (withConsent) => {
    const dir = mkdtempSync(join(tmpdir(), 'argos-t3500-'));
    dirs.push(dir);
    const path = join(dir, 'argos.sqlite');
    const app = await createProductionApp(loadAppConfig({ NODE_ENV: 'test', DATABASE_PATH: path, COOKIE_SECURE: 'false' }), false);
    apps.push(app);
    const call = async (method: 'GET' | 'POST', url: string, body?: unknown, cookie?: string) => {
      const headers: Record<string, string> = { 'x-argos-request': '1' };
      if (cookie !== undefined) headers['cookie'] = cookie;
      if (body !== undefined) headers['content-type'] = 'application/json';
      const r = await app.inject({ method, url, headers, ...(body === undefined ? {} : { payload: JSON.stringify(body) }) });
      return { status: r.statusCode, json: r.body === '' ? {} : (JSON.parse(r.body) as Record<string, unknown>), cookie: ([] as string[]).concat(r.headers['set-cookie'] ?? [])[0]?.split(';')[0] ?? null };
    };
    const password = 'Clave-Segura-2026!x';
    const reg = await call('POST', '/api/auth/register', { adultDeclaration: true, termsAccepted: true, username: 'sofia', password, confirmPassword: password, displayName: 'Sofia' });
    expect(reg.status).toBe(201);
    const db = new Database(path);
    db.prepare("UPDATE users SET account_status = 'ACTIVE', decided_at = ? WHERE lower(username) = 'sofia'").run(new Date().toISOString());
    db.prepare("INSERT INTO platform_parameters (key, value, description, updated_at, updated_by_user_id) VALUES ('suggestions.enabled', 'true', 'prueba', ?, NULL) ON CONFLICT (key) DO UPDATE SET value = 'true'").run(new Date().toISOString());
    for (const [key, value] of [['suggestions.daily_limit', '20'], ['suggestions.pending_cap', '50'], ['ai.monthly_usd_cap', '5'], ['ai.owner.enabled', 'true']] as const) db.prepare('INSERT INTO platform_parameters (key, value, description, updated_at, updated_by_user_id) VALUES (?, ?, ?, ?, NULL) ON CONFLICT (key) DO UPDATE SET value = excluded.value').run(key, value, 'prueba', new Date().toISOString());
    db.prepare("INSERT INTO suggestion_operators (id, name, message, photo_object_id, position, active, created_at) VALUES ('11111111-1111-4111-8111-111111111111', 'Equipo', 'Gracias.', NULL, 1, 1, ?)").run(new Date().toISOString());
    db.close();
    const login = await call('POST', '/api/auth/login', { username: 'sofia', password });
    expect(login.status).toBe(200);
    const cookie = login.cookie!;
    if (!withConsent) {
      // D22-16: sin consentimiento SUGGESTIONS vigente (p. ej. solo se acepto el del asistente) la sugerencia se guarda, responde al instante y queda en «Otro», sin «Clasificado como».
      const none = await call('POST', '/api/suggestions', { text: 'Agrega una nueva funcion para exportar el historial' }, cookie);
      expect(none.status).toBe(201);
      expect(none.json).toMatchObject({ analysis: 'NOT_ANALYZED' });
      expect(none.json['category']).toBeUndefined();
      return;
    }
    expect((await call('POST', '/api/suggestions/consent', { noticeVersion: 'suggestions-2' }, cookie)).status).toBe(200);
    const r = await call('POST', '/api/suggestions', { text: 'Agrega una nueva funcion para exportar el historial' }, cookie);
    expect(r.status).toBe(201);
    expect(r.json).toMatchObject({ analysis: 'ANALYZED', category: 'Nueva funcionalidad' });
    // Con grupos abiertos ya con vector (candidatos): una parecida y otra distinta tambien se clasifican.
    const similar = await call('POST', '/api/suggestions', { text: 'Agrega una nueva funcion para exportar el historial completo' }, cookie);
    expect(similar.json).toMatchObject({ analysis: 'ANALYZED' });
    const real = await call('POST', '/api/suggestions', { text: 'Sería bueno reorganizar las opciones dentro del menú de mascotas ya que tiene muchas cosas y no se entiende bien\n' }, cookie);
    expect(real.json).toMatchObject({ analysis: 'ANALYZED' });
    const other = await call('POST', '/api/suggestions', { text: 'El boton de guardar tiene un color feo' }, cookie);
    expect(other.json).toMatchObject({ analysis: 'ANALYZED', category: 'Mejora UX/UI' });
  }, 30_000);
});
