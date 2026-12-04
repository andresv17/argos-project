/** 020 T2776 (REQ-MED20-004): cliente y panel de «Acerca de» para eliminar la foto (la capa HTTP y de aplicación va en tests/integration/api/t2776-about-photo-delete.api.spec.ts). */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { deleteAboutPhoto } from '../../../src/presentation/admin/about-api.ts';
import { DELETE_PHOTO_COPY } from '../../../src/presentation/admin/AboutPanel.tsx';

const VIEW = { bodyMarkdown: 't', photoUrl: null, photoAlt: 'pie', updatedAt: null, version: 4, etag: '"4"' };
afterEach(() => vi.unstubAllGlobals());

describe('t2776 cliente deleteAboutPhoto', () => {
  it('DELETE /api/admin/about/photo con If-Match y X-Argos-Request; 200 valida la vista', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(VIEW), { status: 200 });
    });
    const r = await deleteAboutPhoto('"3"');
    expect(r).toEqual({ kind: 'OK', value: VIEW });
    expect(calls[0]?.url).toBe('/api/admin/about/photo');
    expect(calls[0]?.init.method).toBe('DELETE');
    expect(calls[0]?.init.headers).toMatchObject({ 'If-Match': '"3"', 'X-Argos-Request': '1' });
  });
  it.each([[404, 'SESSION_LOST'], [412, 'PRECONDITION'], [422, 'INVALID'], [502, 'STORAGE'], [500, 'FAILED']])('estado %i -> %s', async (status, kind) => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status }));
    expect(await deleteAboutPhoto('"3"')).toEqual({ kind });
  });
});

describe('t2776 panel', () => {
  it('el botón solo existe con foto y pide confirmación antes de borrar', () => {
    const src = readFileSync('src/presentation/admin/AboutPanel.tsx', 'utf8');
    expect(DELETE_PHOTO_COPY.button).toBe('Eliminar foto');
    expect(src).toMatch(/saved\.photoUrl !== null && !confirmingDelete[\s\S]*?DELETE_PHOTO_COPY\.button/);
    expect(src).toContain('role="alertdialog"');
    expect(src).toMatch(/onConfirm=\{\(\) => void onDeletePhoto\(\)\}/);
    expect(src).toMatch(/onClick=\{\(\) => setConfirmingDelete\(true\)\}/);
  });
});
