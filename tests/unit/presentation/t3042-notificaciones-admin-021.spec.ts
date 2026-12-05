/**
 * T3042 [TEST] (GH:#139; REQ-ADM21-003, INV-021-005, EDGE-021-018; DD-21-09; ampliado por la directiva de Neo 2026-12-04): centro de notificaciones de /admin con la presentación del de Tipi
 * (campana con insignia, panel «Pendientes de acción», una fila por evento con punto de no leída, «Marcar todo como leído», «Ver más»). Los EVENTOS se DERIVAN de las lecturas existentes
 * `GET /api/admin/registrations` y `GET /api/admin/disputes` (sin endpoint, tabla ni contrato nuevo), solo con la sesión `argos_admin_session`, sin datos personales en los textos, con carga al
 * entrar y al abrir la campana y sin sondeo ni almacenamiento: el estado leído vive solo en memoria mientras el portal está abierto. El portal web no consume endpoints de admin y /admin no importa de web/.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  NOTIF_EMPTY_TEXT,
  NOTIF_PAGE_SIZE,
  deriveAdminNotifications,
  hasMoreRegistrations,
  markAllRead,
  markRead,
  notificationTimeLabel,
  unreadCount,
  type NotificationInput,
} from '../../../src/presentation/admin/admin-notifications.ts';
import { AdminNotificationPanel, NotificationBell, bellLabel } from '../../../src/presentation/admin/NotificationBell.tsx';

const read = (p: string): string => readFileSync(p, 'utf8');
const reg = (n: number): NonNullable<NotificationInput['registrations']> => ({
  items: Array.from({ length: n }, (_, i) => ({ registrationId: `00000000-0000-4000-8000-00000000000${i}`, username: `ana-${i}`, requestedAt: `2026-12-01T1${i}:00:00Z`, method: 'PASSWORD' as const })),
  nextCursor: null,
});
const queue = (n: number, overdue = 0): NotificationInput['disputes'] =>
  Array.from({ length: n }, (_, i) => ({ disputeId: `d-${i}`, kind: 'CHIP_APPROPRIATION' as const, chipLast4: '4321', createdAt: `2026-12-02T1${i}:00:00Z`, slaDueAt: '2026-12-05T10:00:00Z', slaOverdue: i < overdue, decisionPhase: 'OPEN' as never }));
const NOW = Date.parse('2026-12-03T00:00:00Z');

describe('t3042 eventos derivados de lecturas existentes [REQ-ADM21-003][DD-21-09]', () => {
  it('una fila por solicitud pendiente y una por disputa, con su hora, de la más reciente a la más antigua', () => {
    const list = deriveAdminNotifications({ registrations: reg(2), disputes: queue(1) });
    expect(list.map((n) => n.kind)).toEqual(['DISPUTE', 'REGISTRATION', 'REGISTRATION']);
    expect(list.map((n) => n.text)).toEqual(['Disputa en la cola', 'Solicitud de registro pendiente', 'Solicitud de registro pendiente']);
    expect(list.map((n) => n.createdAt)).toEqual(['2026-12-02T10:00:00Z', '2026-12-01T11:00:00Z', '2026-12-01T10:00:00Z']);
    expect(new Set(list.map((n) => n.id)).size).toBe(3);
    expect(list.every((n) => n.section === 'solicitudes')).toBe(true);
  });
  it('una disputa con el plazo vencido lo dice en el detalle; sin inventar «nuevas»', () => {
    const all = deriveAdminNotifications({ registrations: null, disputes: queue(2, 1) });
    expect(all.filter((n) => n.detail === 'Plazo vencido')).toHaveLength(1);
  });
  it('con más páginas de solicitudes se avisa que hay más sin inventar el total', () => {
    const list = deriveAdminNotifications({ registrations: { ...reg(2), nextCursor: 'abc' }, disputes: null });
    expect(list).toHaveLength(2);
    expect(list.every((n) => n.kind === 'REGISTRATION')).toBe(true);
    expect(hasMoreRegistrations({ registrations: { ...reg(2), nextCursor: 'abc' }, disputes: null })).toBe(true);
    expect(hasMoreRegistrations({ registrations: reg(2), disputes: null })).toBe(false);
  });
  it('cero pendientes no genera filas', () => {
    expect(deriveAdminNotifications({ registrations: reg(0), disputes: [] })).toEqual([]);
  });
  it('sin datos personales: ni usuario, ni id, ni últimos dígitos del chip llegan a los textos ni a los detalles', () => {
    const shown = JSON.stringify(deriveAdminNotifications({ registrations: reg(2), disputes: queue(2, 1) }).map((n) => [n.text, n.detail ?? '']));
    for (const secret of ['ana-', '00000000-0000', 'd-0', '4321', '@']) expect(shown, secret).not.toContain(secret);
  });
});

describe('t3042 estado leído solo en memoria [REQ-ADM21-003]', () => {
  const items = deriveAdminNotifications({ registrations: reg(3), disputes: queue(1) });
  it('marcar uno baja el conteo de no leídas en uno; marcar todo lo deja en cero; reducen sin mutar', () => {
    const none = new Set<string>();
    expect(unreadCount(items, none)).toBe(4);
    const one = markRead(none, items[0]!.id);
    expect([unreadCount(items, one), none.size]).toEqual([3, 0]);
    expect(unreadCount(items, markAllRead(one, items))).toBe(0);
  });
  it('lo leído que ya no está en la lista no cuenta', () => {
    expect(unreadCount(items.slice(0, 1), new Set(['otro-id']))).toBe(1);
  });
  it('hora relativa como la de Tipi', () => {
    expect(notificationTimeLabel('2026-12-02T23:59:30Z', NOW)).toBe('ahora');
    expect(notificationTimeLabel('2026-12-02T23:30:00Z', NOW)).toBe('hace 30 min');
    expect(notificationTimeLabel('2026-12-02T20:00:00Z', NOW)).toBe('hace 4 h');
    expect(notificationTimeLabel('2026-12-02T00:00:00Z', NOW)).toBe('ayer');
    expect(notificationTimeLabel('no-es-fecha', NOW)).toBe('');
  });
});

describe('t3042 campana y panel [REQ-ADM21-003]', () => {
  it('nombre accesible de la campana: sin novedades solo «Notificaciones»; con ellas «Notificaciones, N sin leer»', () => {
    expect([bellLabel(0), bellLabel(1), bellLabel(7)]).toEqual(['Notificaciones', 'Notificaciones, 1 sin leer', 'Notificaciones, 7 sin leer']);
  });
  it('NotificationBell cerrada: botón de 48 px con aria-haspopup, aria-expanded="false" y sin panel', () => {
    const html = renderToStaticMarkup(h(NotificationBell, { canSeeDisputes: true, onNavigate: () => undefined, onSessionLost: () => undefined }));
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('h-12 w-12');
    expect(html).not.toContain('role="dialog"');
  });
  const panel = (state: Parameters<typeof AdminNotificationPanel>[0]['state'], over: Partial<Parameters<typeof AdminNotificationPanel>[0]> = {}): string =>
    renderToStaticMarkup(h(AdminNotificationPanel, { state, readIds: new Set<string>(), nowMs: NOW, onOpen: () => undefined, onMarkAll: () => undefined, onMore: () => undefined, onRetry: () => undefined, visible: NOTIF_PAGE_SIZE, ...over }));
  it('panel con eventos: sección «Pendientes de acción», una fila por evento con texto, hora y punto de no leída', () => {
    const items = deriveAdminNotifications({ registrations: reg(2), disputes: queue(1) });
    const html = panel({ kind: 'ready', items });
    expect(html).toContain('role="dialog"');
    expect(html).toContain('Pendientes de acción');
    expect(html.match(/<li/g)?.length).toBe(3);
    expect(html).toContain('Solicitud de registro pendiente');
    expect(html).toContain('Disputa en la cola');
    expect(html.match(/No leída\./g)?.length).toBe(3);
    expect(html).toContain('Marcar todo como leído');
    expect(html).toContain('<time');
  });
  it('lo leído pierde el punto y el «No leída»; sin no leídas no se ofrece «Marcar todo como leído»', () => {
    const items = deriveAdminNotifications({ registrations: reg(2), disputes: null });
    const mixed = panel({ kind: 'ready', items }, { readIds: new Set([items[0]!.id]) });
    expect(mixed.match(/No leída\./g)?.length).toBe(1);
    const allRead = panel({ kind: 'ready', items }, { readIds: new Set(items.map((i) => i.id)) });
    expect(allRead).not.toContain('Marcar todo como leído');
    expect(allRead).not.toContain('No leída.');
  });
  it('«Ver más pendientes» solo si hay más filas que las visibles', () => {
    const items = deriveAdminNotifications({ registrations: reg(3), disputes: null });
    expect(panel({ kind: 'ready', items }, { visible: 2 })).toContain('Ver más pendientes');
    expect(panel({ kind: 'ready', items }, { visible: 2 }).match(/<li/g)).toHaveLength(2);
    expect(panel({ kind: 'ready', items })).not.toContain('Ver más pendientes');
  });
  it('estados: vacío («Estás al día»), carga (aria-busy), error (alert + Reintentar) y sesión vencida (status)', () => {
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
