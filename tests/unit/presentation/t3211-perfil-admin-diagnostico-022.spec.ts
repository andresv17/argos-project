import { afterEach, describe, expect, it, vi } from 'vitest';
import { getOwnProfile } from '../../../src/presentation/admin/profile-api.ts';

/**
 * T3211 (022, Bloque A, [GH:#157]; REQ-BUG22-001, REQ-BUG22-002): caracterizacion de `getOwnProfile()` en los casos que el cliente colapsa en `PROFILE_LOAD_FAILED`.
 * Parte 1 (verde hoy): fija que cada caso sigue siendo `FAILED` (o `SESSION_LOST` para 404 de texto plano). Parte 2 (ROJA hoy): el resultado `FAILED` debe conservar el status HTTP
 * (o `null` si no hubo respuesta) y un codigo de causa estable, SIN datos personales (ni cuerpo del servidor, ni correo, ni URL). La causa raiz de servidor no se reproduce en memory/SQLite (T3210).
 *
 * @implements REQ-BUG22-001, REQ-BUG22-002
 */
describe('T3211 getOwnProfile: casos que hoy se colapsan en FAILED', () => {
  afterEach(() => vi.unstubAllGlobals());
  const wire = { displayName: 'Ana Perez', email: 'ana.privada@example.test', role: 'SUPPORT', isRoot: false, avatarVersion: null, preferences: { language: 'es', timeZone: null, notifyPendingRegistrations: true, notifyOpenDisputes: true }, authMethods: { google: true, password: false } };
  const ETAG = '"abcdefgh12345678abcdefgh12345678"';
  const json = (body: unknown, status: number, headers: Record<string, string> = {}): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
  const stub = (response: Response | Error): void => {
    vi.stubGlobal('fetch', async () => {
      if (response instanceof Error) throw response;
      return response.clone();
    });
  };
  const cases: ReadonlyArray<readonly [string, () => Response | Error, number | null]> = [
    ['5xx', () => new Response('boom ana.privada@example.test', { status: 500, headers: { 'content-type': 'text/plain' } }), 500],
    ['503', () => new Response(null, { status: 503 }), 503],
    ['error de red', () => new TypeError('Failed to fetch'), null],
    ['404 con problem+json', () => new Response(JSON.stringify({ code: 'ERR-X', detail: 'ana.privada@example.test' }), { status: 404, headers: { 'content-type': 'application/problem+json' } }), 404],
    ['ETag debil W/"..."', () => json(wire, 200, { etag: `W/${ETAG}` }), 200],
    ['200 sin ETag', () => json(wire, 200), 200],
    ['200 con cuerpo invalido', () => json({ ...wire, role: 'ROOT' }, 200, { etag: ETAG }), 200],
    ['200 con cuerpo no JSON', () => new Response('<html>', { status: 200, headers: { 'content-type': 'text/html', etag: ETAG } }), 200],
  ];

  describe('parte 1 (verde hoy): sigue siendo FAILED', () => {
    for (const [name, make] of cases) {
      it(name, async () => {
        stub(make());
        expect((await getOwnProfile()).kind).toBe('FAILED');
      });
    }
    it('404 de texto plano sigue siendo SESSION_LOST y el 200 valido sigue siendo OK', async () => {
      stub(new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain' } }));
      expect((await getOwnProfile()).kind).toBe('SESSION_LOST');
      stub(json(wire, 200, { etag: ETAG }));
      expect((await getOwnProfile()).kind).toBe('OK');
    });
  });

  describe('parte 2 (ROJA hoy): FAILED conserva status y causa, sin datos personales', () => {
    for (const [name, make, status] of cases) {
      it(`${name}: status=${String(status)} y causa estable`, async () => {
        stub(make());
        const out = (await getOwnProfile()) as { kind: string; status?: number | null; cause?: string };
        expect(out.kind).toBe('FAILED');
        expect(out.status).toBe(status);
        expect(out.cause).toMatch(/^[A-Z][A-Z0-9_]{2,40}$/);
        expect(JSON.stringify(out)).not.toMatch(/ana\.privada|Ana Perez|example\.test|boom|<html>/);
      });
    }
    it('[REQ-BUG22-001] las causas distinguen red, 5xx, 404 con problema, ETag invalido y cuerpo invalido', async () => {
      const causes: string[] = [];
      for (const idx of [0, 2, 3, 4, 6]) {
        stub(cases[idx]![1]());
        causes.push(String(((await getOwnProfile()) as { cause?: string }).cause));
      }
      expect(new Set(causes).size).toBe(5);
      expect(causes).not.toContain('undefined');
    });
  });
});
