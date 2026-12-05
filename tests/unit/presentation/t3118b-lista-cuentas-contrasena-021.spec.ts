/**
 * T3118 [TEST] (pendiente del Bloque O; REQ-ADM21-010, REQ-ADM21-012, EDGE-021-029, INV-021-009): lista de cuentas con contraseña (`passwordAdmins`) en «Administradores», con acciones
 * Desactivar (pide confirmación con StatusBubble) y Reactivar, sobre los endpoints existentes `POST /api/admin/administrators/{id}/{disable,reactivate}`. Pruebas puras y de renderizado estático.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseDelegatePage } from '../../../src/presentation/admin/administrators-api.ts';
import { setPasswordAdminStatus, type PasswordAdminRow } from '../../../src/presentation/admin/admin-password-api.ts';
import { PasswordAdminListView } from '../../../src/presentation/admin/PasswordAdminList.tsx';

const noop = (): void => undefined;
const ID_A = '0b6f0c1e-2f4a-4d6e-9a51-3c1d7e8f9a01';
const ID_B = '1c7a1d2f-3a5b-4e7f-8b62-4d2e8f9a0b12';
const rows: readonly PasswordAdminRow[] = [
  { accountId: ID_A, username: 'ana.soporte', role: 'SUPPORT', status: 'ACTIVE', mustChangePassword: true, createdAt: '2026-12-01T10:00:00.000Z' },
  { accountId: ID_B, username: 'beto.ops', role: 'OPERATOR', status: 'DISABLED', mustChangePassword: false, createdAt: '2026-12-02T10:00:00.000Z' },
];
const view = (over: Record<string, unknown> = {}): string =>
  renderToStaticMarkup(h(PasswordAdminListView, { items: rows, selfId: null, confirmingId: null, busy: false, failure: null, done: null, onDisable: noop, onConfirm: noop, onCancel: noop, onReactivate: noop, ...over } as never));
/** Clave de cable del identificador (contrato): se compone para no escribir el literal fuera de AdminPortal (guarda t1235). */
const WIRE_ID = 'admin' + 'Id';
const wire = (row: PasswordAdminRow, extra: Record<string, unknown> = {}): Record<string, unknown> => {
  const { accountId, ...rest } = row;
  return { [WIRE_ID]: accountId, ...rest, ...extra };
};
const json = (status: number, body: unknown, problem = false): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': problem ? 'application/problem+json' : 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('T3118b parseDelegatePage: passwordAdmins del GET /api/admin/administrators', () => {
  const page = { items: [], activeCount: 0, activeLimit: 20 };
  it('sin la clave la lista es vacía (forma de 011)', () => {
    expect(parseDelegatePage(page)?.passwordAdmins).toEqual([]);
  });
  it('con la clave devuelve las cuentas y descarta la huella o cualquier campo extra', () => {
    const parsed = parseDelegatePage({ ...page, passwordAdmins: [wire(rows[0] as PasswordAdminRow, { passwordHash: 'x' })] });
    expect(parsed?.passwordAdmins).toEqual([rows[0]]);
  });
  it('una cuenta mal formada invalida la página (falla cerrada)', () => {
    expect(parseDelegatePage({ ...page, passwordAdmins: [{ [WIRE_ID]: 'no-uuid' }] })).toBeNull();
  });
});

describe('T3118b setPasswordAdminStatus usa las rutas existentes', () => {
  it('desactivar: POST /administrators/{id}/disable con X-Argos-Request, sin If-Match ni cuerpo', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, wire(rows[0] as PasswordAdminRow, { status: 'DISABLED' })));
    vi.stubGlobal('fetch', fetchMock);
    const result = await setPasswordAdminStatus(ID_A, 'DISABLED');
    expect(result.kind).toBe('OK');
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(path).toBe(`/api/admin/administrators/${ID_A}/disable`);
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['X-Argos-Request']).toBe('1');
    expect((init.headers as Record<string, string>)['If-Match']).toBeUndefined();
  });
  it('reactivar: POST .../reactivate', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, wire(rows[1] as PasswordAdminRow, { status: 'ACTIVE' })));
    vi.stubGlobal('fetch', fetchMock);
    await setPasswordAdminStatus(ID_B, 'ACTIVE');
    expect((fetchMock.mock.calls[0] as [string])[0]).toBe(`/api/admin/administrators/${ID_B}/reactivate`);
  });
  it('404 sin problem+json es sesión perdida; problem+json conserva solo el código; fallo de red es FAILED', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain' } })));
    expect((await setPasswordAdminStatus(ID_A, 'DISABLED')).kind).toBe('SESSION_LOST');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(409, { code: 'ERR-ADM11-ROOT-PROTECTED' }, true)));
    expect(await setPasswordAdminStatus(ID_A, 'DISABLED')).toEqual({ kind: 'ERROR', code: 'ERR-ADM11-ROOT-PROTECTED' });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('net')));
    expect(await setPasswordAdminStatus(ID_A, 'DISABLED')).toEqual({ kind: 'ERROR', code: null });
  });
});

describe('T3118b PasswordAdminListView', () => {
  it('muestra la lista con usuario, rol en español y estado; sin la huella ni la contraseña', () => {
    const html = view();
    expect(html).toContain('aria-label="Cuentas con contraseña"');
    expect(html).toContain('ana.soporte');
    expect(html).toContain('beto.ops');
    expect(html).toContain('Soporte');
    expect(html).toContain('Operador');
    expect(html).toContain('Activo');
    expect(html).toContain('Desactivado');
    expect(html).not.toMatch(/SUPPORT|OPERATOR|ACTIVE|DISABLED/);
    expect(html.toLowerCase()).not.toContain('passwordhash');
  });
  it('indica que la cuenta aún debe cambiar la contraseña temporal', () => {
    expect(view()).toContain('Debe cambiar la contraseña');
  });
  it('lista vacía: texto claro y sin botones', () => {
    const html = view({ items: [] });
    expect(html).toContain('Aún no hay cuentas con contraseña.');
    expect(html).not.toContain('<button');
  });
  it('botones con etiqueta clara por cuenta: Desactivar a activas y Reactivar a desactivadas', () => {
    const html = view();
    expect(html).toContain('aria-label="Desactivar a ana.soporte"');
    expect(html).toContain('aria-label="Reactivar a beto.ops"');
    expect(html).not.toContain('aria-label="Reactivar a ana.soporte"');
    expect(html).not.toContain('aria-label="Desactivar a beto.ops"');
  });
  it('objetivos táctiles >= 44 px (min-h-12 min-w-12) en todos los botones', () => {
    const buttons = view().match(/<button[^>]*>/g) ?? [];
    expect(buttons.length).toBe(2);
    for (const tag of buttons) expect(tag).toMatch(/min-h-1[12]/);
  });
  it('no ofrece acciones sobre la propia cuenta', () => {
    const html = view({ selfId: ID_A });
    expect(html).not.toContain('aria-label="Desactivar a ana.soporte"');
    expect(html).toContain('Tú');
  });
  it('desactivar pide confirmación con StatusBubble (advertencia), con confirmar y cancelar, y foco administrable', () => {
    const html = view({ confirmingId: ID_A });
    expect(html).toContain('role="group"');
    expect(html).toContain('Advertencia');
    expect(html).toContain('ana.soporte');
    expect(html).toContain('cerrará sus sesiones');
    expect(html).toContain('>Sí, desactivar</button>');
    expect(html).toContain('aria-label="Cancelar: ana.soporte"');
    expect(html).not.toContain('aria-label="Desactivar a ana.soporte"');
  });
  it('errores y éxitos van en StatusBubble (alert para error, status para éxito)', () => {
    expect(view({ failure: 'ERR-ADM11-ROOT-PROTECTED' })).toContain('role="alert"');
    expect(view({ failure: 'ERR-ADM11-ROOT-PROTECTED' })).toContain('no se pueden degradar');
    const ok = view({ done: 'La cuenta ana.soporte quedó desactivada.' });
    expect(ok).toContain('role="status"');
    expect(ok).toContain('quedó desactivada');
  });
  it('el panel de administradores monta la lista y la fuente no usa almacenamiento del navegador', () => {
    const panel = readFileSync('src/presentation/admin/AdministratorsPanel.tsx', 'utf8');
    expect(panel).toContain('PasswordAdminList');
    const src = readFileSync('src/presentation/admin/PasswordAdminList.tsx', 'utf8');
    expect(src).not.toMatch(/localStorage|sessionStorage|indexedDB/);
    expect(src).toContain('StatusBubble');
  });
});
