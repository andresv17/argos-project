import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { deleteOwnAvatar, getOwnProfile, ownAvatarUrl, revokeOtherSessions, saveOwnProfile, uploadOwnAvatar } from '../../../src/presentation/admin/profile-api.ts';
import { parseOwnProfile, profileChanges, validateDisplayName, validateTimeZone, type OwnProfile } from '../../../src/presentation/admin/profile-view.ts';

/**
 * T3140/T3141 (021, I-bis, [GH:#139]; DD-21-15; REQ-ADM21-008): `admin/avatar-crop.ts` es COPIA con cuerpo identico al de web (solo cambia la cabecera) y se conserva la guarda T1235 (ningun archivo de
 * `admin/` importa de `web/`, `react-router`, `session.tsx` ni `App.tsx`; el identificador de administrador solo en `AdminPortal.tsx`); `profile-view.ts` valida como el servidor y `profile-api.ts`
 * habla solo con `/api/admin/*` con `X-Argos-Request`, sin identificador de administrador.
 *
 * @implements REQ-ADM21-008, INV-021-012
 */
const read = (path: string): string => readFileSync(path, 'utf8');
const bodyOf = (source: string): string => source.slice(source.indexOf('*/') + 2);

describe('T3140 paridad de avatar-crop y guarda T1235', () => {
  it('[DD-21-15] el cuerpo de admin/avatar-crop.ts es identico al de web/avatar-crop.ts (solo cambia la cabecera)', () => {
    expect(bodyOf(read('src/presentation/admin/avatar-crop.ts'))).toBe(bodyOf(read('src/presentation/web/avatar-crop.ts')));
    expect(read('src/presentation/admin/avatar-crop.ts').slice(0, 400)).toContain('COPIA');
  });

  it('[T1235] ningun archivo de admin/ importa de web/, react-router, session.tsx ni App.tsx; `adminId` solo aparece en AdminPortal.tsx', () => {
    const files = readdirSync('src/presentation/admin').filter((n) => /\.(ts|tsx)$/.test(n));
    expect(files).toEqual(expect.arrayContaining(['avatar-crop.ts', 'profile-api.ts', 'profile-view.ts']));
    for (const name of files) {
      const text = read(`src/presentation/admin/${name}`);
      expect(text, name).not.toMatch(/from\s+['"][^'"]*(?:\/web\/|react-router|session\.tsx|App\.tsx)/);
      if (name !== 'AdminPortal.tsx') expect(text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, ''), name).not.toMatch(/adminId/);
    }
  });
});

describe('T3141 profile-view (reglas del servidor)', () => {
  it('nombre: vacio = sin nombre, recorte, 60 caracteres Unicode, sin < > ni control', () => {
    expect(validateDisplayName('   ')).toEqual({ ok: true, value: null });
    expect(validateDisplayName('  Laura Gómez ')).toEqual({ ok: true, value: 'Laura Gómez' });
    expect(validateDisplayName('á'.repeat(60))).toEqual({ ok: true, value: 'á'.repeat(60) });
    expect(validateDisplayName('á'.repeat(61))).toEqual({ ok: false, reason: 'LONG' });
    expect(validateDisplayName('<b>x</b>')).toEqual({ ok: false, reason: 'CHARS' });
    expect(validateDisplayName('a\u0007b')).toEqual({ ok: false, reason: 'CHARS' });
  });

  it('zona horaria: vacia = navegador; IANA conocida pasa; desconocida o mal formada se rechaza', () => {
    expect(validateTimeZone('')).toEqual({ ok: true, value: null });
    expect(validateTimeZone(' America/Bogota ')).toEqual({ ok: true, value: 'America/Bogota' });
    expect(validateTimeZone('Mars/Olympus')).toEqual({ ok: false });
    expect(validateTimeZone('no es zona')).toEqual({ ok: false });
  });

  const profile: OwnProfile = {
    displayName: 'Laura',
    email: 'laura@example.test',
    role: 'OPERATOR',
    isRoot: false,
    avatarVersion: 2,
    preferences: { language: 'es', timeZone: null, notifyPendingRegistrations: true, notifyOpenDisputes: true },
    authMethods: { google: true, password: false },
  };
  const wire = { displayName: 'Laura', email: 'laura@example.test', role: 'OPERATOR', isRoot: false, avatarVersion: 2, preferences: profile.preferences, authMethods: { google: true, password: false } };

  it('lee la respuesta con rigor: forma exacta o null; el correo es opcional (cuenta solo con contrasena)', () => {
    expect(parseOwnProfile(wire)).toEqual(profile);
    const { email: _email, ...noEmail } = wire;
    expect(parseOwnProfile(noEmail)).toEqual({ ...profile, email: null });
    for (const bad of [null, [], { ...wire, role: 'ROOT' }, { ...wire, avatarVersion: 0 }, { ...wire, displayName: '' }, { ...wire, preferences: { ...wire.preferences, language: 'en' } }, { ...wire, authMethods: { google: true } }, { ...wire, isRoot: 'si' }]) expect(parseOwnProfile(bad)).toBeNull();
  });

  it('el PUT lleva solo lo que cambio y nada si no hay cambios', () => {
    expect(profileChanges(profile, { displayName: 'Laura', preferences: profile.preferences })).toBeNull();
    expect(profileChanges(profile, { displayName: null, preferences: profile.preferences })).toEqual({ displayName: null });
    const prefs = { ...profile.preferences, notifyOpenDisputes: false };
    expect(profileChanges(profile, { displayName: 'Laura', preferences: prefs })).toEqual({ preferences: prefs });
  });
});

describe('T3141 profile-api (solo /api/admin/*, X-Argos-Request, sin identificador de administrador)', () => {
  afterEach(() => vi.unstubAllGlobals());
  const ok = (body: unknown, headers: Record<string, string> = {}, status = 200): Response => new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
  const stub = (response: Response | Error) => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      if (response instanceof Error) throw response;
      return response.clone();
    });
    return calls;
  };
  const wire = { displayName: null, role: 'SUPPORT', isRoot: false, avatarVersion: null, preferences: { language: 'es', timeZone: null, notifyPendingRegistrations: true, notifyOpenDisputes: true }, authMethods: { google: true, password: false } };
  const ETAG = '"abcdefgh12345678abcdefgh12345678"';

  it('GET/PUT del perfil: misma origen, If-Match en el PUT, ETag exigido en la respuesta', async () => {
    const calls = stub(ok(wire, { etag: ETAG }));
    const got = await getOwnProfile();
    expect(got).toMatchObject({ kind: 'OK', value: { etag: ETAG } });
    const saved = await saveOwnProfile(ETAG, { displayName: 'Ana' });
    expect(saved.kind).toBe('OK');
    expect(calls.map((c) => [c.url, c.init.method, c.init.credentials])).toEqual([['/api/admin/profile', 'GET', 'same-origin'], ['/api/admin/profile', 'PUT', 'same-origin']]);
    expect((calls[1]!.init.headers as Record<string, string>)['If-Match']).toBe(ETAG);
    expect((calls[1]!.init.headers as Record<string, string>)['X-Argos-Request']).toBe('1');
    expect((calls[0]!.init.headers as Record<string, string>)['X-Argos-Request']).toBeUndefined();
    expect(String(calls[1]!.init.body)).not.toMatch(/adminId/);
    stub(ok(wire)); // sin ETag: no es una respuesta valida
    expect(await getOwnProfile()).toMatchObject({ kind: 'FAILED', cause: 'ETAG_INVALID' }); // 022 T3212: FAILED conserva status y causa
  });

  it('traduce 401/404 plano, 403 (con y sin cambio obligatorio), 412, 413, 415, 422, 428, 429 y fallo de red', async () => {
    const problem = (status: number, code?: string): Response => new Response(JSON.stringify({ code }), { status, headers: { 'content-type': 'application/problem+json' } });
    const cases: ReadonlyArray<readonly [Response | Error, string]> = [
      [new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain' } }), 'SESSION_LOST'],
      [new Response(null, { status: 401 }), 'SESSION_LOST'],
      [problem(403, 'ERR-ADM21-PASSWORD-CHANGE-REQUIRED'), 'PASSWORD_CHANGE_REQUIRED'],
      [problem(403, 'ERR-ADM11-ROLE-NOT-AUTHORIZED'), 'FORBIDDEN'],
      [problem(412), 'STALE'],
      [problem(413), 'TOO_LARGE'],
      [problem(415), 'WRONG_TYPE'],
      [problem(422), 'INVALID'],
      [problem(428), 'PRECONDITION_REQUIRED'],
      [problem(429), 'RATE_LIMITED'],
      [problem(500), 'FAILED'],
      [new Error('red'), 'FAILED'],
    ];
    for (const [response, kind] of cases) {
      stub(response);
      expect((await getOwnProfile()).kind, kind).toBe(kind);
    }
  });

  it('foto: PUT con el tipo del Blob, DELETE, revoke-others con conteo y la URL lleva solo la version', async () => {
    const calls = stub(ok({ avatarVersion: 3 }));
    expect(await uploadOwnAvatar(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' }))).toEqual({ kind: 'OK', value: 3 });
    expect([calls[0]!.url, calls[0]!.init.method, (calls[0]!.init.headers as Record<string, string>)['Content-Type']]).toEqual(['/api/admin/profile/avatar', 'PUT', 'image/webp']);
    const del = stub(new Response(null, { status: 204 }));
    expect(await deleteOwnAvatar()).toEqual({ kind: 'OK', value: true });
    expect(del[0]).toMatchObject({ url: '/api/admin/profile/avatar' });
    const rev = stub(ok({ revoked: 2 }));
    expect(await revokeOtherSessions()).toEqual({ kind: 'OK', value: 2 });
    expect(rev[0]).toMatchObject({ url: '/api/admin/session/revoke-others' });
    expect(ownAvatarUrl(4)).toBe('/api/admin/profile/avatar?v=4');
  });
});
