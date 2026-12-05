/**
 * T3160 [TEST] (GH:#139; REQ-ADM21-015, INV-021-014, EDGE-021-033, EDGE-021-034, EDGE-021-035; DD-21-29): la campana de /admin carga el estado leído persistido al abrir
 * (`GET /api/admin/notifications/read-state`), marca con `PUT /api/admin/notifications/read` (cabecera `X-Argos-Request`, cookie de mismo origen, sin `adminId`), parte «Marcar todo» en lotes
 * de <= 200 sin revertir los anteriores si uno falla, y ante un fallo conserva la marca en memoria y avisa con `StatusBubble` (el siguiente intento reenvía lo pendiente).
 * Sin `localStorage`/cookies, sin importar de `web/` (guarda T1235). Pruebas puras y de renderizado estático (sin DOM, como t3042).
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  NOTIF_PERSIST_ERROR_TEXT,
  NOTIF_PAGE_SIZE,
  READ_BATCH_SIZE,
  deriveAdminNotifications,
  persistReadEvents,
  toReadEvents,
  type ReadEvent,
} from '../../../src/presentation/admin/admin-notifications.ts';
import { fetchReadState, markEventsRead, parseMarked, parseReadState } from '../../../src/presentation/admin/notifications-api.ts';
import { AdminNotificationPanel } from '../../../src/presentation/admin/NotificationBell.tsx';

const read = (p: string): string => readFileSync(p, 'utf8');
const code = (f: string): string => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const ev = (n: number): ReadEvent[] => Array.from({ length: n }, (_, i) => ({ key: `REGISTRATION:r-${i}`, createdAt: '2026-12-01T10:00:00Z' }));
const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('t3160 cliente notifications-api [REQ-ADM21-015][INV-021-014]', () => {
  it('GET read-state: mismo origen, sin cuerpo ni adminId, devuelve las claves', async () => {
    const spy = vi.fn(async () => json(200, { readKeys: ['REGISTRATION:a', 'DISPUTE:b'] }));
    vi.stubGlobal('fetch', spy);
    const out = await fetchReadState();
    expect(out).toEqual({ kind: 'OK', value: ['REGISTRATION:a', 'DISPUTE:b'] });
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/admin/notifications/read-state');
    expect(init.method).toBe('GET');
    expect(init.credentials).toBe('same-origin');
    expect(init.body).toBeUndefined();
    expect(url).not.toMatch(/adminId|\?/);
  });
  it('PUT read: X-Argos-Request, mismo origen y cuerpo {events} sin adminId', async () => {
    const spy = vi.fn(async () => json(200, { marked: 2 }));
    vi.stubGlobal('fetch', spy);
    const out = await markEventsRead(ev(2));
    expect(out).toEqual({ kind: 'OK', value: 2 });
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/admin/notifications/read');
    expect(init.method).toBe('PUT');
    expect(init.credentials).toBe('same-origin');
    const headers = init.headers as Record<string, string>;
    expect(headers['X-Argos-Request']).toBe('1');
    expect(headers['Content-Type']).toBe('application/json');
    const body = JSON.parse(String(init.body)) as { events: unknown[] };
    expect(Object.keys(body)).toEqual(['events']);
    expect(body.events).toHaveLength(2);
    expect(String(init.body)).not.toMatch(/adminId|admin_id/);
  });
  it('404 uniforme = SESSION_LOST; 403, 422, 500, red caída o forma inválida = FAILED', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain' } })));
    expect(await fetchReadState()).toEqual({ kind: 'SESSION_LOST' });
    expect(await markEventsRead(ev(1))).toEqual({ kind: 'SESSION_LOST' });
    for (const status of [403, 422, 500]) {
      vi.stubGlobal('fetch', vi.fn(async () => json(status, { type: 'x' })));
      expect(await markEventsRead(ev(1)), String(status)).toEqual({ kind: 'FAILED' });
    }
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('red'); }));
    expect(await fetchReadState()).toEqual({ kind: 'FAILED' });
    vi.stubGlobal('fetch', vi.fn(async () => json(200, { readKeys: 'no' })));
    expect(await fetchReadState()).toEqual({ kind: 'FAILED' });
  });
  it('parseReadState/parseMarked validan la forma y descartan claves fuera del patrón', () => {
    expect(parseReadState({ readKeys: ['REGISTRATION:a'] })).toEqual(['REGISTRATION:a']);
    expect(parseReadState({ readKeys: [] })).toEqual([]);
    expect(parseReadState({ readKeys: ['OTRO:a'] })).toBeNull();
    expect(parseReadState({ readKeys: [1] })).toBeNull();
    expect(parseReadState(null)).toBeNull();
    expect(parseMarked({ marked: 0 })).toBe(0);
    expect(parseMarked({ marked: -1 })).toBeNull();
    expect(parseMarked({})).toBeNull();
  });
});

describe('t3160 claves y lotes [EDGE-021-035]', () => {
  it('los eventos derivados llevan la clave del contrato REGISTRATION:<id> / DISPUTE:<id>', () => {
    const list = deriveAdminNotifications({
      registrations: { items: [{ registrationId: '00000000-0000-4000-8000-000000000001', username: 'ana', requestedAt: '2026-12-01T10:00:00Z', method: 'PASSWORD' }], nextCursor: null },
      disputes: [{ disputeId: 'd-1', kind: 'CHIP_APPROPRIATION', chipLast4: '4321', createdAt: '2026-12-02T10:00:00Z', slaDueAt: '2026-12-05T10:00:00Z', slaOverdue: false, decisionPhase: 'OPEN' as never }],
    });
    expect(list.map((n) => n.id)).toEqual(['DISPUTE:d-1', 'REGISTRATION:00000000-0000-4000-8000-000000000001']);
    expect(toReadEvents(list, new Set(['DISPUTE:d-1']))).toEqual([{ key: 'REGISTRATION:00000000-0000-4000-8000-000000000001', createdAt: '2026-12-01T10:00:00Z' }]);
  });
  it('toReadEvents omite las claves que el contrato rechazaría (más de 80 caracteres o caracteres no permitidos)', () => {
    const bad = { id: `DISPUTE:${'x'.repeat(80)}`, kind: 'DISPUTE', text: 't', createdAt: '2026-12-01T10:00:00Z', section: 'solicitudes' } as const;
    const odd = { ...bad, id: 'DISPUTE:a b' };
    expect(toReadEvents([bad, odd], new Set())).toEqual([]);
  });
  it('el lote máximo es 200 y «Marcar todo» con 450 eventos envía 3 lotes de 200, 200 y 50', async () => {
    expect(READ_BATCH_SIZE).toBe(200);
    const sizes: number[] = [];
    const out = await persistReadEvents(ev(450), async (batch) => { sizes.push(batch.length); return { kind: 'OK', value: batch.length }; });
    expect(sizes).toEqual([200, 200, 50]);
    expect(out).toEqual({ synced: ev(450).map((e) => e.key), failed: [], sessionLost: false });
  });
  it('un lote fallido no revierte los anteriores: sus claves quedan en `failed` y las demás en `synced`', async () => {
    let call = 0;
    const out = await persistReadEvents(ev(450), async (batch) => (++call === 2 ? { kind: 'FAILED' } : { kind: 'OK', value: batch.length }));
    expect(out.synced).toHaveLength(250);
    expect(out.failed).toEqual(ev(450).slice(200, 400).map((e) => e.key));
    expect(out.sessionLost).toBe(false);
  });
  it('sesión perdida corta el envío y se informa', async () => {
    let call = 0;
    const out = await persistReadEvents(ev(450), async (batch) => (++call === 2 ? { kind: 'SESSION_LOST' } : { kind: 'OK', value: batch.length }));
    expect(call).toBe(2);
    expect(out.sessionLost).toBe(true);
    expect(out.synced).toHaveLength(200);
    expect(out.failed).toHaveLength(250);
  });
  it('sin eventos no hay petición', async () => {
    const send = vi.fn();
    expect(await persistReadEvents([], send)).toEqual({ synced: [], failed: [], sessionLost: false });
    expect(send).not.toHaveBeenCalled();
  });
});

describe('t3160 aviso de fallo y cableado de la campana [EDGE-021-033][DD-21-29]', () => {
  const items = deriveAdminNotifications({ registrations: { items: [{ registrationId: '00000000-0000-4000-8000-000000000001', username: 'ana', requestedAt: '2026-12-01T10:00:00Z', method: 'PASSWORD' }], nextCursor: null }, disputes: null });
  const panel = (notice?: string): string =>
    renderToStaticMarkup(h(AdminNotificationPanel, { state: { kind: 'ready', items }, readIds: new Set<string>(), visible: NOTIF_PAGE_SIZE, onOpen: () => undefined, onMarkAll: () => undefined, onMore: () => undefined, onRetry: () => undefined, ...(notice === undefined ? {} : { notice }) }));
  it('con aviso, el panel muestra un StatusBubble de advertencia (role=status) con el texto; sin aviso, no', () => {
    const html = panel(NOTIF_PERSIST_ERROR_TEXT);
    expect(html).toContain(NOTIF_PERSIST_ERROR_TEXT);
    expect(html).toContain('role="status"');
    expect(panel()).not.toContain(NOTIF_PERSIST_ERROR_TEXT);
    expect(NOTIF_PERSIST_ERROR_TEXT).toMatch(/no se pudo guardar|no pudimos guardar/i);
  });
  it('la campana usa el cliente persistente y el orquestador; sin almacenamiento ni sondeo ni web/', () => {
    const bell = code('src/presentation/admin/NotificationBell.tsx');
    expect(bell).toMatch(/from '\.\/notifications-api\.ts'/);
    expect(bell).toMatch(/fetchReadState/);
    expect(bell).toMatch(/persistReadEvents/);
    expect(bell).not.toMatch(/\bfetch\(|localStorage|sessionStorage|indexedDB|document\.cookie|setInterval|setTimeout|from '\.\.\/web|adminId/);
    const api = code('src/presentation/admin/notifications-api.ts');
    expect(api).not.toMatch(/localStorage|sessionStorage|document\.cookie|from '\.\.\/web|adminId|admin_id/);
    expect(api).toMatch(/X-Argos-Request/);
    expect(api).toMatch(/same-origin/);
  });
});
