/**
 * T3042 [TEST] (GH:#139; REQ-ADM21-003, INV-021-005, EDGE-021-018; DD-21-09): centro de notificaciones de /admin. El contador y los eventos se DERIVAN de las lecturas existentes
 * `GET /api/admin/registrations` y `GET /api/admin/disputes` (sin endpoint, tabla ni contrato nuevo), solo con la sesión `argos_admin_session`, sin datos personales en los textos,
 * con carga al entrar y al abrir la campana y sin sondeo periódico. El portal web no consume endpoints de admin y /admin no importa de web/ (guarda T1235).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NOTIF_EMPTY_TEXT, deriveAdminNotifications, notificationTotal, type NotificationInput } from '../../../src/presentation/admin/admin-notifications.ts';
import { AdminNotificationPanel, NotificationBell, bellLabel } from '../../../src/presentation/admin/NotificationBell.tsx';

const read = (p: string): string => readFileSync(p, 'utf8');
const reg = (n: number): NonNullable<NotificationInput['registrations']> => ({
  items: Array.from({ length: n }, (_, i) => ({ registrationId: `00000000-0000-4000-8000-00000000000${i}`, username: `ana-${i}`, requestedAt: '2026-12-01T10:00:00Z', method: 'PASSWORD' as const })),
  nextCursor: null,
});
const queue = (n: number, overdue = 0): NotificationInput['disputes'] =>
  Array.from({ length: n }, (_, i) => ({ disputeId: `d-${i}`, kind: 'CHIP_APPROPRIATION' as const, chipLast4: '4321', createdAt: '2026-12-01T10:00:00Z', slaDueAt: '2026-12-05T10:00:00Z', slaOverdue: i < overdue, decisionPhase: 'NONE' as const }));

describe('t3042 eventos derivados de lecturas existentes [REQ-ADM21-003][DD-21-09]', () => {
  it('solicitudes pendientes: conteo de la primera página y singular/plural', () => {
    const [one] = deriveAdminNotifications({ registrations: reg(1), disputes: null });
    const [many] = deriveAdminNotifications({ registrations: reg(3), disputes: null });
    expect([one?.text, many?.text]).toEqual(['1 solicitud de registro pendiente', '3 solicitudes de registro pendientes']);
    expect([one?.section, many?.count]).toEqual(['solicitudes', 3]);
  });
  it('con más páginas el conteo es un mínimo («N+») y no se inventa el total', () => {
    const [n] = deriveAdminNotifications({ registrations: { ...reg(2), nextCursor: 'abc' }, disputes: null });
    expect(n?.text).toBe('2+ solicitudes de registro pendientes');
  });
  it('disputas: cola y, si el campo slaOverdue lo marca, las de plazo vencido (sin inventar «nuevas» ni «no leídas»)', () => {
    const list = deriveAdminNotifications({ registrations: null, disputes: queue(3, 1) });
    expect(list.map((n) => n.text)).toEqual(['3 disputas en la cola']);
    expect(list[0]?.detail).toBe('1 con plazo vencido');
    expect(deriveAdminNotifications({ registrations: null, disputes: queue(1) })[0]?.text).toBe('1 disputa en la cola');
  });
  it('cero pendientes no genera filas; el total suma solicitudes y disputas', () => {
    expect(deriveAdminNotifications({ registrations: reg(0), disputes: [] })).toEqual([]);
    expect(notificationTotal(deriveAdminNotifications({ registrations: reg(2), disputes: queue(3) }))).toBe(5);
  });
  it('sin datos personales: ni usuario, ni id, ni últimos dígitos del chip llegan a los textos', () => {
    const all = JSON.stringify(deriveAdminNotifications({ registrations: reg(2), disputes: queue(2, 1) }));
    for (const secret of ['ana-', '00000000-0000', 'd-0', '4321', '@']) expect(all, secret).not.toContain(secret);
  });
});

describe('t3042 campana y panel [REQ-ADM21-003]', () => {
  it('nombre accesible de la campana: sin pendientes solo «Notificaciones»; con ellos «Notificaciones, N pendientes»', () => {
    expect([bellLabel(0), bellLabel(1), bellLabel(7)]).toEqual(['Notificaciones', 'Notificaciones, 1 pendiente', 'Notificaciones, 7 pendientes']);
  });
  it('NotificationBell cerrada: botón de 48 px con aria-haspopup, aria-expanded="false" y sin panel', () => {
    const html = renderToStaticMarkup(h(NotificationBell, { canSeeDisputes: true, onNavigate: () => undefined, onSessionLost: () => undefined }));
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('h-12 w-12');
    expect(html).not.toContain('role="dialog"');
  });
  it('panel con eventos: una fila-botón por evento con su texto', () => {
    const html = renderToStaticMarkup(h(AdminNotificationPanel, { state: { kind: 'ready', items: deriveAdminNotifications({ registrations: reg(2), disputes: queue(1) }) }, onOpen: () => undefined, onRetry: () => undefined }));
    expect(html).toContain('role="dialog"');
    expect(html.match(/<button/g)?.length).toBe(2);
    expect(html).toContain('2 solicitudes de registro pendientes');
    expect(html).toContain('1 disputa en la cola');
  });
  it('estados: vacío (Guía), carga (aria-busy), error (alert + Reintentar) y sesión vencida (status)', () => {
    const panel = (state: Parameters<typeof AdminNotificationPanel>[0]['state']): string => renderToStaticMarkup(h(AdminNotificationPanel, { state, onOpen: () => undefined, onRetry: () => undefined }));
    expect(panel({ kind: 'ready', items: [] })).toContain(NOTIF_EMPTY_TEXT);
    expect(panel({ kind: 'loading' })).toContain('aria-busy="true"');
    const error = panel({ kind: 'error' });
    expect(error).toContain('role="alert"');
    expect(error).toContain('Reintentar');
    const expired = panel({ kind: 'expired' });
    expect(expired).toContain('role="status"');
    expect(expired).toMatch(/sesión de administración venció/i);
  });
});

describe('t3042 aislamiento de sesión y sin sondeo [INV-021-005][EDGE-021-018]', () => {
  const files = ['src/presentation/admin/admin-notifications.ts', 'src/presentation/admin/NotificationBell.tsx'];
  const code = (f: string): string => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  it('solo habla con /api/admin/* por los clientes admin ya existentes: sin fetch propio, sin web/, sin /auth ni /api/notifications', () => {
    for (const f of files) {
      const src = code(f);
      expect(src, f).not.toMatch(/\bfetch\(|XMLHttpRequest|from '\.\.\/web|\/auth\/|\/api\/notifications|argos_session\b/);
    }
    const bell = code(files[1]!);
    expect(bell).toMatch(/fetchRegistrations/);
    expect(bell).toMatch(/fetchQueue/);
  });
  it('carga al entrar y al abrir la campana, sin temporizadores ni sondeo, sin almacenamiento del navegador', () => {
    for (const f of files) expect(code(f), f).not.toMatch(/setInterval|setTimeout|requestAnimationFrame|localStorage|sessionStorage|indexedDB|visibilitychange/);
  });
  it('el portal web no consume endpoints de admin ni importa del portal admin', () => {
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const f = join(dir, n); return statSync(f).isDirectory() ? walk(f) : [f]; });
    const offenders = walk('src/presentation/web').filter((f) => !f.endsWith('swr-cache.ts') && /\/api\/admin|presentation\/admin|\.\.\/admin\//.test(read(f)));
    expect(offenders).toEqual([]);
  });
  it('AdminPortal monta la campana en la cabecera con el permiso de disputas y la navegación existente', () => {
    const portal = read('src/presentation/admin/AdminPortal.tsx');
    expect(portal).toMatch(/<NotificationBell\b[^>]*canSeeDisputes/);
    expect(portal).toMatch(/onNavigate=\{goTo\}/);
  });
});
