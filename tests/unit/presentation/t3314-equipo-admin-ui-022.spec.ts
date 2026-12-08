/**
 * T3314 (022, Bloque F, #34), UI de /admin para personajes de presentación y foto de cabecera: cliente (rutas, cuerpos, 201/204, 403/404/413/422 -> resultados cerrados), validación espejo del servidor
 * (nombre 1..80, mensaje 1..600, orden 0..1000, sin control; foto JPEG/PNG/WebP <= 512 KiB), render inicial del panel y reglas de seguridad de la vista (texto como texto, sin almacenamiento).
 *
 * @implements REQ-SUG22-003, REQ-SUG22-011, REQ-SUG22-013, REQ-SUG22-014
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SuggestionsTeamPanel } from '../../../src/presentation/admin/SuggestionsTeamPanel.tsx';
import * as A from '../../../src/presentation/admin/suggestions-api.ts';
import * as V from '../../../src/presentation/admin/suggestions-view.ts';

const OP = { id: '11111111-1111-4111-8111-111111111111', name: 'Mara', message: 'Hola', photoUrl: 'https://media.example/suggestions/operators/m.jpg?sig=1', position: 1, active: true };
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const spyFetch = (response: Response): ReturnType<typeof vi.fn> => {
  const spy = vi.fn(async () => response.clone());
  vi.stubGlobal('fetch', spy);
  return spy;
};
afterEach(() => vi.unstubAllGlobals());
const init = (spy: ReturnType<typeof vi.fn>): { url: string; init: RequestInit } => {
  const [url, i] = spy.mock.calls[0] as [string, RequestInit];
  return { url, init: i };
};

describe('T3314 cliente de /admin', () => {
  it('lista, alta (201), edición, baja (204) y cabecera: rutas, métodos y X-Argos-Request en las mutantes', async () => {
    let spy = spyFetch(json({ items: [OP] }));
    expect(await A.fetchOperators()).toEqual({ kind: 'OK', value: [OP] });
    expect(init(spy)).toMatchObject({ url: '/api/admin/suggestions/operators', init: { method: 'GET', credentials: 'same-origin' } });
    spy = spyFetch(json(OP, 201));
    expect((await A.createOperator({ name: 'Mara', message: 'Hola', position: 1, active: true })).kind).toBe('OK');
    expect(init(spy).init).toMatchObject({ method: 'POST', body: JSON.stringify({ name: 'Mara', message: 'Hola', position: 1, active: true }) });
    expect((init(spy).init.headers as Record<string, string>)['X-Argos-Request']).toBe('1');
    spy = spyFetch(json(OP));
    await A.updateOperator(OP.id, { active: false });
    expect(init(spy)).toMatchObject({ url: `/api/admin/suggestions/operators/${OP.id}`, init: { method: 'PATCH' } });
    spy = spyFetch(new Response(null, { status: 204 }));
    expect((await A.deleteOperator(OP.id)).kind).toBe('OK');
    expect(init(spy).init).toMatchObject({ method: 'DELETE' });
    spy = spyFetch(json({ headerText: 'Hola', headerPhotoUrl: null }));
    expect(await A.fetchHeader()).toEqual({ kind: 'OK', value: { headerText: 'Hola', headerPhotoUrl: null } });
  });
  it('foto: PUT con el cuerpo crudo y su tipo; cabecera idem', async () => {
    const file = new File([new Uint8Array([1, 2, 3])], 'f.jpg', { type: 'image/jpeg' });
    let spy = spyFetch(json(OP));
    await A.putOperatorPhoto(OP.id, file);
    expect(init(spy)).toMatchObject({ url: `/api/admin/suggestions/operators/${OP.id}/photo`, init: { method: 'PUT', body: file } });
    expect((init(spy).init.headers as Record<string, string>)['Content-Type']).toBe('image/jpeg');
    spy = spyFetch(json({ headerText: '', headerPhotoUrl: null }));
    await A.putHeaderPhoto(file);
    expect(init(spy).url).toBe('/api/admin/suggestions/header/photo');
  });
  it('estados HTTP a resultados cerrados: 401 sesión, 403 rol, 404 uniforme, 413 y 422 inválido, resto fallo', async () => {
    const kinds: Record<number, string> = { 401: 'SESSION_LOST', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 413: 'INVALID', 422: 'INVALID', 500: 'FAILED', 429: 'FAILED' };
    for (const [status, kind] of Object.entries(kinds)) {
      spyFetch(new Response('x', { status: Number(status) }));
      expect((await A.fetchOperators()).kind, status).toBe(kind);
    }
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('net'))));
    expect((await A.fetchOperators()).kind).toBe('FAILED');
  });
  it('formas inesperadas = fallo cerrado (sin pintar datos del servidor)', async () => {
    for (const body of [{ items: [{ ...OP, name: 5 }] }, { items: 'x' }, { items: [{ ...OP, active: 'si' }] }, { items: [{ ...OP, photoUrl: 5 }] }]) {
      spyFetch(json(body));
      expect((await A.fetchOperators()).kind).toBe('FAILED');
    }
    spyFetch(json({ headerText: 5, headerPhotoUrl: null }));
    expect((await A.fetchHeader()).kind).toBe('FAILED');
  });
});

describe('T3314 validación espejo', () => {
  const ok = { name: 'Mara', message: 'Hola', position: '0' };
  it('acepta el caso normal y los límites', () => {
    expect(V.checkOperatorDraft(ok).ok).toBe(true);
    expect(V.checkOperatorDraft({ name: 'x'.repeat(80), message: 'y'.repeat(600), position: '1000' }).ok).toBe(true);
  });
  it('rechaza vacío, largo, control y orden fuera de rango o no entero', () => {
    for (const bad of [{ ...ok, name: '  ' }, { ...ok, name: 'x'.repeat(81) }, { ...ok, name: 'a\u0000b' }, { ...ok, message: '' }, { ...ok, message: 'y'.repeat(601) }, { ...ok, position: '1001' }, { ...ok, position: '-1' }, { ...ok, position: '1.5' }, { ...ok, position: '' }]) {
      expect(V.checkOperatorDraft(bad).ok, JSON.stringify(bad).slice(0, 40)).toBe(false);
    }
  });
  it('foto: solo JPEG, PNG o WebP y hasta 512 KiB', () => {
    expect(V.checkPhotoFile({ type: 'image/png', size: 512 * 1024 })).toBeNull();
    expect(V.checkPhotoFile({ type: 'image/webp', size: 1 })).toBeNull();
    expect(V.checkPhotoFile({ type: 'image/png', size: 512 * 1024 + 1 })).toBe(V.TEAM_PHOTO_TOO_BIG);
    for (const type of ['image/gif', 'application/pdf', 'image/svg+xml', '']) expect(V.checkPhotoFile({ type, size: 10 })).toBe(V.TEAM_PHOTO_TYPE);
  });
});

describe('T3314 panel', () => {
  it('render inicial: encabezado, propósito (sin identidad real) y estado de carga', () => {
    const html = renderToStaticMarkup(h(SuggestionsTeamPanel, { onSessionLost: () => undefined }));
    expect(html).toContain('Personajes y cabecera del botón de sugerencias');
    expect(html).toContain('no representan a nadie real');
    expect(html).toContain('Cargando personajes…');
    expect(html).not.toMatch(/correo|email|userId/i);
  });
  it('la vista no inyecta HTML ni usa almacenamiento; el texto de personajes y cabecera se pinta como texto', () => {
    const text = readFileSync(new URL('../../../src/presentation/admin/SuggestionsTeamPanel.tsx', import.meta.url), 'utf8');
    expect(text).not.toMatch(/dangerouslySetInnerHTML|innerHTML|localStorage|sessionStorage|indexedDB|document\.cookie/);
    expect(text).toContain('referrerPolicy="no-referrer"');
  });
});
