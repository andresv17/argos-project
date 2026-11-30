/**
 * T2012-F1 (015, Bloque A, `[GH:#110]`, ADR-015-15, H-O2): `refresh()` con sesión AUTHENTICATED conserva la sesión ante red, 5xx o cuerpo inválido;
 * solo un 401 es evidencia de sesión inválida. El E4 queda para el arranque sin sesión conocida y su `retry()`.
 *
 * @implements REQ-SES15-001, REQ-SES15-002, REQ-SES15-004, INV-SES15-001, INV-SES15-002, EDGE-015-043
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWebApi } from '../../../src/presentation/web/api.ts';
import { createSessionCore } from '../../../src/presentation/web/session-core.ts';

const USER = { id: '11111111-1111-4111-8111-111111111111', username: 'andres', displayName: 'Andrés' };
const session = (): object => ({ user: USER, idleExpiresAt: '2026-11-29T13:00:00.000Z', lastActivityAt: '2026-11-29T12:30:00.000Z' });
const ok = (body: object): Response => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
const unauthenticated = (): Response => new Response(JSON.stringify({ code: 'ERR-AUTH-UNAUTHENTICATED', title: 't', status: 401, detail: 'd', type: 'urn:argos:error:ERR-AUTH-UNAUTHENTICATED', invariantRef: 'INV-AUTH-001' }), { status: 401, headers: { 'content-type': 'application/problem+json' } });
const unavailable = (): Response => new Response('{}', { status: 503, headers: { 'content-type': 'application/problem+json' } });
const invalidBody = (): Response => new Response('no es json', { status: 200, headers: { 'content-type': 'application/json' } });

type Step = Response | Error;
function script(steps: Step[]): void {
  vi.stubGlobal('fetch', async () => {
    const step = steps.shift();
    if (step === undefined) throw new Error('petición no prevista');
    if (step instanceof Error) throw step;
    return step;
  });
}
const newCore = (): ReturnType<typeof createSessionCore> => createSessionCore(createWebApi('http://argos.test/api'));

afterEach(() => vi.unstubAllGlobals());

describe('T2012-F1 (ADR-015-15): refresh() con sesión AUTHENTICATED', () => {
  it.each([
    ['fallo de red', new TypeError('network')],
    ['5xx', unavailable()],
    ['cuerpo inválido', invalidBody()],
  ] as const)('%s conserva user, status y generation y no muestra E4', async (_name, failure) => {
    script([ok(session()), failure]);
    const core = newCore();
    await core.start();
    const before = core.getState();
    expect(before.status).toBe('AUTHENTICATED');
    const result = await core.refresh();
    const after = core.getState();
    expect([after.status, after.user, after.generation, after.notice]).toEqual(['AUTHENTICATED', before.user, before.generation, before.notice]);
    expect(result).toEqual({ ok: false });
    expect(core.consumeNavigation()).toBeNull();
  });

  it('refresh con 200 devuelve { ok: true } y conserva la generación', async () => {
    script([ok(session()), ok(session())]);
    const core = newCore();
    await core.start();
    const generation = core.getState().generation;
    expect(await core.refresh()).toEqual({ ok: true });
    expect([core.getState().status, core.getState().generation]).toEqual(['AUTHENTICATED', generation]);
  });

  it('401 en refresh sigue a ANONYMOUS con aviso «expired»', async () => {
    script([ok(session()), unauthenticated()]);
    const core = newCore();
    await core.start();
    await core.refresh();
    expect([core.getState().status, core.getState().user]).toEqual(['ANONYMOUS', null]);
  });
});

describe('T2012-F1 (ADR-015-15): arranque y retry sin sesión conocida', () => {
  it('arranque con fallo de red sigue a UNVERIFIED (E4)', async () => {
    script([new TypeError('network')]);
    const core = newCore();
    await core.start();
    expect([core.getState().status, core.getState().user]).toEqual(['UNVERIFIED', null]);
  });

  it('arranque con 5xx sigue a UNVERIFIED y retry() con 200 llega a AUTHENTICATED', async () => {
    script([unavailable(), ok(session())]);
    const core = newCore();
    await core.start();
    expect(core.getState().status).toBe('UNVERIFIED');
    await core.retry();
    expect(core.getState().status).toBe('AUTHENTICATED');
  });
});
