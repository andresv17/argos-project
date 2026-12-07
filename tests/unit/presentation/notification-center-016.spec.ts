import { existsSync, readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { onActivity } from '../../../src/presentation/web/activity.ts';
import type * as ApiModule from '../../../src/presentation/web/notifications-api.ts';
import type * as ComponentModule from '../../../src/presentation/web/components/NotificationCenter.tsx';
import type * as LogicModule from '../../../src/presentation/web/notification-center-logic.ts';
import type * as PollerModule from '../../../src/presentation/web/notification-poller.ts';
import type * as RoutesModule from '../../../src/presentation/web/notification-routes.ts';

/**
 * T2272 (Feature 016, Bloque F, GH #87; PRUEBAS ROJAS hasta T2273-T2275; `/keymaker`): centro de notificaciones con icono Tipi según el acta `sati-016-bloqueF-2026-11-30.md` (§2 a §4.1, §5, §11), SIN jsdom
 * (patrón del repo: vista pura con `renderToStaticMarkup`, decisiones puras, planificador/reloj/`fetch` inyectados y escaneo de fuentes para lo que no es observable sin DOM).
 *
 * Contrato que T2273-T2275 deben cumplir (módulos NUEVOS salvo el cliente, que se EXTIENDE):
 *  - `src/presentation/web/notifications-api.ts`: `createNotificationsApi(fetchImpl?)` -> `{ summary({renewal?}), list({section, limit?, cursor?}), markRead(id): 'READ'|'PURGED', markAllRead(): {marked} }`.
 *  - `src/presentation/web/notification-center-logic.ts` (puro): `notificationButtonName`, `notificationBadgeText`, `notificationIconSrc`, `nextAnnouncement`, `markAllMessage`, `decideEscape`,
 *    `shouldCloseOnPointerDown`, `NOTIFICATION_PANEL_INITIAL_FOCUS`, `NOTIFICATION_TITLE_ID`, `notificationText(type, params)`, reductores `markItemReadLocal`/`removeItemLocal`/`applyMarkAllReadLocal`,
 *    `activateNotification({api, item, navigate, showNeutral, close})`.
 *  - `src/presentation/web/notification-routes.ts` (T2275): `resolveNotificationTarget(target)` -> `{kind:'ROUTE', path}` | `{kind:'NEUTRAL'}` (tabla cerrada `kind -> ruta`, `encodeURIComponent`).
 *  - `src/presentation/web/notification-poller.ts`: `createSummaryPoller({api, scheduler, random, isHidden, onSummary, onStop, onError?, intervalMs?})` -> `{start, refresh, discardInFlight, stop}`.
 *  - `src/presentation/web/components/NotificationCenter.tsx`: `NotificationCenterView` (pura) y el contenedor `NotificationCenter` (`useMemo(() => apiProp ?? createNotificationsApi(), [apiProp])`).
 *
 * @implements REQ-NOT16-003, REQ-NOT16-004, REQ-NOT16-005, REQ-NOT16-006, REQ-NOT16-007, REQ-NOT16-008, REQ-NOT16-009, INV-NOT16-003, NFR-016-001, NFR-016-005, INV-AUTH2-002
 * Cubre SC-016-005, SC-016-006, SC-016-007, SC-016-024; EDGE-016-001, EDGE-016-011, EDGE-016-014, EDGE-016-022, EDGE-016-023, EDGE-016-026, EDGE-016-031, EDGE-016-037
 */
const settled = await Promise.allSettled([
  import('../../../src/presentation/web/notifications-api.ts'),
  import('../../../src/presentation/web/notification-center-logic.ts'),
  import('../../../src/presentation/web/notification-routes.ts'),
  import('../../../src/presentation/web/notification-poller.ts'),
  import('../../../src/presentation/web/components/NotificationCenter.tsx'),
]);
const FILES = ['notifications-api.ts', 'notification-center-logic.ts', 'notification-routes.ts', 'notification-poller.ts', 'components/NotificationCenter.tsx'] as const;
function need<T>(index: 0 | 1 | 2 | 3 | 4): T {
  const r = settled[index]!;
  if (r.status === 'rejected') throw new Error(`ROJO T2272: falta el módulo src/presentation/web/${FILES[index]} (${String((r.reason as Error).message).split('\n')[0]})`);
  return r.value as T;
}
/** Una exportación ausente falla con un mensaje explícito (no con un TypeError ruidoso). */
function exp<M, K extends keyof M>(mod: M, key: K, label: string): M[K] {
  if (mod[key] === undefined) throw new Error(`ROJO T2272: ${label} no exporta «${String(key)}»`);
  return mod[key];
}
const apiMod = (): typeof ApiModule => need<typeof ApiModule>(0);
const logic = (): typeof LogicModule => need<typeof LogicModule>(1);
const routes = (): typeof RoutesModule => need<typeof RoutesModule>(2);
const pollerMod = (): typeof PollerModule => need<typeof PollerModule>(3);
const comp = (): typeof ComponentModule => need<typeof ComponentModule>(4);
const L = <K extends keyof typeof LogicModule>(k: K): (typeof LogicModule)[K] => exp(logic(), k, 'notification-center-logic.ts');
const makeApi = (f: typeof fetch): ApiModule.NotificationsApi => exp(apiMod(), 'createNotificationsApi', 'notifications-api.ts')(f);

const PET = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const HOUSE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const NID = (n: number): string => `d0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const NOW = '2026-11-30T12:00:00.000Z';

type Item = LogicModule.NotificationItem;
const item = (n: number, over: Partial<Item> = {}): Item => ({
  id: NID(n),
  category: 'ACTIVITY',
  type: 'RECORD_CREATED',
  target: { kind: 'PET_RECORDS', ref: PET },
  params: { petName: 'Luna', actorLabel: 'ana' },
  createdAt: '2026-11-30T11:55:00.000Z',
  readAt: null,
  ...over,
});
const pendingItem = (n: number, over: Partial<Item> = {}): Item =>
  item(n, { category: 'ACTION_REQUIRED', type: 'OWNER_REQUEST_PENDING', target: { kind: 'SOLICITUDES', ref: 'aprobaciones' }, params: { petName: 'Luna', actorLabel: 'ana' }, ...over });

const read = (path: string): string => readFileSync(path, 'utf8');
const src = (file: string): string => {
  const path = `src/presentation/web/${file}`;
  if (!existsSync(path)) throw new Error(`ROJO T2272: falta el archivo ${path}`);
  return read(path);
};
/** Etiqueta de apertura del primer elemento que cumple `pattern` y sus atributos. */
function attrsOf(markup: string, pattern: RegExp): Record<string, string> {
  const tag = markup.match(pattern)?.[0];
  if (tag === undefined) throw new Error(`etiqueta ausente: ${String(pattern)}`);
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-zA-Z-]+)(?:="([^"]*)")?/g)) out[m[1]!] = m[2] ?? '';
  return out;
}
const noop = (): void => undefined;

type Panel = ComponentModule.NotificationCenterViewProps['panel'];
const READY: Panel = { status: 'READY', pending: [], recent: [], pendingNext: null, recentNext: null, pendingLoadingMore: false, recentLoadingMore: false, unread: 0, markAllError: false, loadMoreError: null };
type ViewProps = ComponentModule.NotificationCenterViewProps;
const view = (over: Partial<ViewProps> = {}): string =>
  renderToStaticMarkup(
    h(comp().NotificationCenterView, { attention: 0, open: false, iconFailed: false, liveMessage: '', panel: READY, onToggle: noop, onMarkAll: noop, onLoadMore: noop, onActivate: noop, onRetry: noop, onIconError: noop, ...over } as ViewProps),
  );
const openView = (panel: Partial<Panel>, over: Partial<ViewProps> = {}): string => view({ open: true, panel: { ...READY, ...panel }, ...over });
const buttonOf = (markup: string): Record<string, string> => attrsOf(markup, /<button[^>]*id="notif-button"[^>]*>/);

describe('T2272 (1) icono, insignia y nombre accesible (REQ-NOT16-007, REQ-NOT16-008; acta §2)', () => {
  it('[REQ-NOT16-007] nombre accesible exacto por attention: sin cargar, 0, 1, N, 99 y más de 99', () => {
    const name = L('notificationButtonName');
    expect([name(null), name(0), name(1), name(2), name(42), name(99), name(100), name(100000)]).toEqual([
      'Notificaciones',
      'Notificaciones, sin novedades',
      'Notificaciones, 1 novedad',
      'Notificaciones, 2 novedades',
      'Notificaciones, 42 novedades',
      'Notificaciones, 99 novedades',
      'Notificaciones, más de 99 novedades',
      'Notificaciones, más de 99 novedades',
    ]);
  });

  it('[REQ-NOT16-007] el icono alterna los dos estados por attention (0 o sin cargar = sin novedades; >= 1 = con novedades)', () => {
    const src_ = L('notificationIconSrc');
    expect([src_(null), src_(0), src_(1), src_(99), src_(500)]).toEqual([
      '/brand/tipi-notif-sin-novedades.svg',
      '/brand/tipi-notif-sin-novedades.svg',
      '/brand/tipi-notif-con-novedades.svg',
      '/brand/tipi-notif-con-novedades.svg',
      '/brand/tipi-notif-con-novedades.svg',
    ]);
  });

  it('[REQ-NOT16-007] insignia: nada con 0 o sin cargar; 1..99 el número; 99+ sobre NOTIFICATION_BADGE_CAP', () => {
    const badge = L('notificationBadgeText');
    expect([badge(null), badge(0), badge(1), badge(42), badge(99), badge(100), badge(100000)]).toEqual([null, null, '1', '42', '99', '99+', '99+']);
  });

  it('[REQ-NOT16-008] la vista pinta el <button> con aria-label exacto, el <img> con alt="" aria-hidden width/height 24 y la insignia aria-hidden con data-notification-badge', () => {
    const markup = view({ attention: 3 });
    const b = buttonOf(markup);
    expect(b['type']).toBe('button');
    expect(b['aria-label']).toBe('Notificaciones, 3 novedades');
    const img = attrsOf(markup, /<img[^>]*>/);
    expect([img['src'], 'alt' in img ? img['alt'] : '(sin alt)', img['aria-hidden'], img['width'], img['height']]).toEqual(['/brand/tipi-notif-con-novedades.svg', '', 'true', '24', '24']);
    expect((markup.match(/<img/g) ?? []).length).toBe(1);
    const badge = attrsOf(markup, /<span[^>]*data-notification-badge[^>]*>/);
    expect([badge['aria-hidden'], badge['data-notification-badge']]).toEqual(['true', '3']);
    expect(markup).toMatch(/<span[^>]*data-notification-badge[^>]*>3<\/span>/);
  });

  it('[EDGE-016-011][REQ-NOT16-007] con más de 99 la insignia dice 99+ y el nombre «más de 99 novedades»; con 0 no hay insignia y el icono es el de sin novedades', () => {
    const many = view({ attention: 250 });
    expect(many).toMatch(/<span[^>]*data-notification-badge[^>]*>99\+<\/span>/);
    expect(buttonOf(many)['aria-label']).toBe('Notificaciones, más de 99 novedades');
    const none = view({ attention: 0 });
    expect(none).not.toContain('data-notification-badge');
    expect(attrsOf(none, /<img[^>]*>/)['src']).toBe('/brand/tipi-notif-sin-novedades.svg');
    expect(buttonOf(none)['aria-label']).toBe('Notificaciones, sin novedades');
    expect(buttonOf(view({ attention: null }))['aria-label']).toBe('Notificaciones');
    expect(view({ attention: null })).not.toContain('data-notification-badge');
  });

  it('[H-16-07, H-16-02] botón de 48x48 con fondo blanco opaco y sin cambio de fondo en hover/foco/abierto (clases)', () => {
    for (const open of [false, true]) {
      const cls = buttonOf(view({ attention: 2, open }))['class'] ?? '';
      expect(cls, `open=${String(open)}`).toMatch(/\bh-12\b/);
      expect(cls).toMatch(/\bw-12\b/);
      expect(cls).toMatch(/\brounded-full\b/);
      expect(cls).toMatch(/(^|\s)bg-white(\s|$)/);
      expect(cls).not.toMatch(/(hover|focus|focus-visible|aria-expanded):bg-/);
      expect(cls).not.toMatch(/bg-white\//);
    }
  });

  it('[EDGE-016-022] SVG roto: el <img> se oculta, aparece el texto visible «Avisos» aria-hidden y el nombre accesible NO cambia', () => {
    const ok = view({ attention: 4 });
    const broken = view({ attention: 4, iconFailed: true });
    expect(broken).not.toContain('<img');
    expect(broken).toMatch(/<span[^>]*aria-hidden="true"[^>]*>Avisos<\/span>/);
    expect(buttonOf(broken)['aria-label']).toBe(buttonOf(ok)['aria-label']);
    expect(broken).toContain('data-notification-badge');
    expect(ok).not.toContain('Avisos');
  });
});

describe('T2272 (2) disclosure: aria-expanded, aria-controls, cierre y foco (REQ-NOT16-007; acta §3.3)', () => {
  it('[REQ-NOT16-007] el botón lleva aria-expanded y aria-controls="notif-panel", sin aria-haspopup; el panel solo existe abierto y no tiene role de menú', () => {
    const closed = view({ attention: 1 });
    const open = openView({}, { attention: 1 });
    expect(buttonOf(closed)['aria-expanded']).toBe('false');
    expect(buttonOf(open)['aria-expanded']).toBe('true');
    for (const markup of [closed, open]) {
      expect(buttonOf(markup)['aria-controls']).toBe('notif-panel');
      expect(buttonOf(markup)).not.toHaveProperty('aria-haspopup');
    }
    expect(closed).not.toContain('id="notif-panel"');
    const panel = attrsOf(open, /<div[^>]*id="notif-panel"[^>]*>/);
    expect(panel['id']).toBe('notif-panel');
    expect(panel).not.toHaveProperty('role');
    expect(open).not.toMatch(/role="(menu|menuitem|dialog|alertdialog)"/);
  });

  it('[EDGE-016-023][H-16-06] Escape: cierra y devuelve el foco solo si el foco estaba en el panel o en body; con el foco en otro control cierra SIN robarlo', () => {
    const esc = L('decideEscape');
    expect(esc({ defaultPrevented: false, fromOtherDialog: false, activeElement: 'PANEL' })).toEqual({ close: true, returnFocus: true });
    expect(esc({ defaultPrevented: false, fromOtherDialog: false, activeElement: 'BODY' })).toEqual({ close: true, returnFocus: true });
    expect(esc({ defaultPrevented: false, fromOtherDialog: false, activeElement: 'OTHER' })).toEqual({ close: true, returnFocus: false });
    expect(esc({ defaultPrevented: false, fromOtherDialog: false, activeElement: 'TRIGGER' }).close).toBe(true);
  });

  it('[H-16-06] Escape no cierra el panel si el evento ya fue manejado (defaultPrevented) o nace en un diálogo superior', () => {
    const esc = L('decideEscape');
    for (const activeElement of ['PANEL', 'BODY', 'OTHER', 'TRIGGER'] as const) {
      expect(esc({ defaultPrevented: true, fromOtherDialog: false, activeElement }), `prevented ${activeElement}`).toEqual({ close: false, returnFocus: false });
      expect(esc({ defaultPrevented: false, fromOtherDialog: true, activeElement }), `dialog ${activeElement}`).toEqual({ close: false, returnFocus: false });
    }
  });

  it('[H-16-06] pointerdown fuera del botón y del panel cierra; dentro no', () => {
    const close = L('shouldCloseOnPointerDown');
    expect([close({ insideCenter: false }), close({ insideCenter: true })]).toEqual([true, false]);
  });

  it('[H-16-06] foco inicial documentado: se queda en el botón (no se mueve al abrir) y ningún elemento del panel pide autofocus', () => {
    expect(L('NOTIFICATION_PANEL_INITIAL_FOCUS')).toBe('TRIGGER');
    const markup = openView({ pending: [pendingItem(1)], recent: [item(2)], unread: 2 }, { attention: 2 });
    expect(markup).not.toMatch(/autofocus|autoFocus/i);
  });

  it('[INV-AUTH2-002, H-16-06] sin focusout/blur/focus: el contenedor y la vista no cierran al perder el foco ni escuchan foco; solo keydown y pointerdown', () => {
    const files = ['components/NotificationCenter.tsx', 'notification-center-logic.ts', 'notification-poller.ts', 'notifications-api.ts'];
    for (const file of files) {
      const code = src(file);
      expect(code, file).not.toMatch(/focusout|onBlur|onFocus|\bblur\b|onFocusOut/i);
      expect(code, file).not.toMatch(/addEventListener\(\s*['"`](focus|focusin|focusout|blur|visibilitychange|pageshow|pagehide)['"`]/);
      expect(code, file).not.toMatch(/\.on(focus|blur|visibilitychange|pageshow)\s*=/i);
    }
    const container = src('components/NotificationCenter.tsx');
    expect(container).toMatch(/addEventListener\(\s*['"`]keydown['"`]/);
    expect(container).toMatch(/addEventListener\(\s*['"`]pointerdown['"`]/);
  });
});

describe('T2272 (3) secciones, «Ver más», «Marcar todo» y estados (REQ-NOT16-003; Q16-05 = C; acta §3.1, §3.4, §3.5, §4)', () => {
  it('[REQ-NOT16-003] Pendientes de acción (h3) va ANTES de Actividad reciente (h3); h2#notif-title tabindex=-1 «Notificaciones»; ítems = <a href> en listas ul/li', () => {
    const markup = openView({ pending: [pendingItem(1)], recent: [item(2)], unread: 2 }, { attention: 2 });
    const h2 = attrsOf(markup, /<h2[^>]*>/);
    expect([h2['id'], h2['tabindex']]).toEqual(['notif-title', '-1']);
    expect(markup).toMatch(/<h2[^>]*>Notificaciones<\/h2>/);
    const iPending = markup.indexOf('Pendientes de acción');
    const iRecent = markup.indexOf('Actividad reciente');
    expect(iPending).toBeGreaterThan(-1);
    expect(iRecent).toBeGreaterThan(iPending);
    expect(markup).toMatch(/<h3[^>]*>Pendientes de acción<\/h3>/);
    expect(markup).toMatch(/<h3[^>]*>Actividad reciente<\/h3>/);
    expect(markup).toContain('Se quitan cuando se resuelven.');
    expect((markup.match(/<ul/g) ?? []).length).toBe(2);
    expect(markup).toMatch(/<li[^>]*>\s*<a [^>]*href="[^"]+"/);
    expect(markup).not.toContain('role="menu"');
  });

  it('[REQ-NOT16-003] las secciones se pintan solo si tienen ítems; con ambas vacías «Estás al día» (EDGE-016-001)', () => {
    const onlyActivity = openView({ recent: [item(1)], unread: 1 }, { attention: 1 });
    expect(onlyActivity).toContain('Actividad reciente');
    expect(onlyActivity).not.toContain('Pendientes de acción');
    const empty = openView({}, { attention: 0 });
    expect(empty).toContain('Estás al día');
    expect(empty).toContain('No tienes avisos nuevos.');
    expect(empty).not.toContain('Pendientes de acción');
    expect(empty).not.toContain('Actividad reciente');
  });

  it('[Q16-05 = C, EDGE-016-026] una pendiente ya ABIERTA (readAt) sigue en Pendientes sin punto ni «No leída.»; una sin abrir lo lleva; no hay marca «Abierta»', () => {
    const markup = openView({ pending: [pendingItem(1, { readAt: '2026-11-30T11:58:00.000Z' }), pendingItem(2)], unread: 1 }, { attention: 2 });
    const pendingSection = markup.slice(markup.indexOf('Pendientes de acción'));
    expect(pendingSection.match(/No leída\./g) ?? []).toHaveLength(1);
    expect(pendingSection.match(/<li/g) ?? []).toHaveLength(2);
    expect(markup).not.toMatch(/Abierta/);
  });

  it('[Q16-05 = C, EDGE-016-026] el reductor local deja la pendiente abierta en SU sección con readAt; solo la ausencia en la lista del servidor (resolución) la saca', () => {
    const state = { pending: [pendingItem(1), pendingItem(2)], recent: [item(3)] };
    const next = L('markItemReadLocal')(state, NID(1), NOW);
    expect(next.pending.map((i) => [i.id, i.readAt])).toEqual([[NID(1), NOW], [NID(2), null]]);
    expect(next.recent).toEqual(state.recent);
    const inRecent = L('markItemReadLocal')(state, NID(3), NOW);
    expect(inRecent.recent.map((i) => [i.id, i.readAt])).toEqual([[NID(3), NOW]]);
    expect(inRecent.pending).toEqual(state.pending);
    expect(L('markItemReadLocal')(state, NID(99), NOW)).toEqual(state);
  });

  it('[REQ-NOT16-005, EDGE-016-037] el reductor de purga quita el ítem de la lista local (404 al marcar = éxito silencioso)', () => {
    const state = { pending: [pendingItem(1)], recent: [item(2), item(3)] };
    const next = L('removeItemLocal')(state, NID(2));
    expect([next.pending.map((i) => i.id), next.recent.map((i) => i.id)]).toEqual([[NID(1)], [NID(3)]]);
  });

  it('[Q16-05 = C] «Marcar todo» local lee la actividad y NO toca las pendientes abiertas (siguen sin leer si lo estaban)', () => {
    const state = { pending: [pendingItem(1), pendingItem(2, { readAt: '2026-11-30T11:00:00.000Z' })], recent: [item(3), item(4, { readAt: '2026-11-30T10:00:00.000Z' })] };
    const next = L('applyMarkAllReadLocal')(state, NOW);
    expect(next.pending).toEqual(state.pending);
    expect(next.recent.map((i) => [i.id, i.readAt])).toEqual([[NID(3), NOW], [NID(4), '2026-11-30T10:00:00.000Z']]);
  });

  it('[SC-016-006][REQ-NOT16-006] «Marcar todo como leído» solo si unread > 0 (botón nativo, sin aria-disabled muerto); con unread 0 no se pinta', () => {
    const withUnread = openView({ recent: [item(1)], unread: 3 }, { attention: 3 });
    expect(withUnread).toMatch(/<button[^>]*>Marcar todo como leído<\/button>/);
    const without = openView({ recent: [item(1, { readAt: NOW })], unread: 0 }, { attention: 0 });
    expect(without).not.toContain('Marcar todo como leído');
  });

  it('[acta §3.5] tras «Marcar todo» el foco pasa a h2#notif-title (id y destino exportados) y los mensajes son los de la acta', () => {
    expect(L('NOTIFICATION_TITLE_ID')).toBe('notif-title');
    const msg = L('markAllMessage');
    expect(msg(5)).toBe('Listo. Marcamos tus avisos como leídos.');
    expect(msg(0)).toBe('No había avisos nuevos para marcar.');
    expect(openView({ recent: [item(1)], unread: 1, markAllError: true }, { attention: 1 })).toContain('No pudimos marcar tus avisos. Inténtalo de nuevo.');
  });

  it('[Q16-04 = A] «Ver más pendientes» / «Ver más actividad» solo con nextCursor de SU sección; cargando = aria-disabled sin disabled y «Cargando…»', () => {
    const both = openView({ pending: [pendingItem(1)], recent: [item(2)], pendingNext: 'c1', recentNext: 'c2', unread: 1 }, { attention: 1 });
    expect(both).toMatch(/<button[^>]*>Ver más pendientes<\/button>/);
    expect(both).toMatch(/<button[^>]*>Ver más actividad<\/button>/);
    const onlyRecent = openView({ pending: [pendingItem(1)], recent: [item(2)], pendingNext: null, recentNext: 'c2' }, { attention: 1 });
    expect(onlyRecent).not.toContain('Ver más pendientes');
    expect(onlyRecent).toContain('Ver más actividad');
    const loading = openView({ pending: [pendingItem(1)], recent: [item(2)], recentNext: 'c2', recentLoadingMore: true }, { attention: 1 });
    const btn = attrsOf(loading, /<button[^>]*aria-disabled="true"[^>]*>/);
    expect(btn).not.toHaveProperty('disabled');
    expect(loading).toContain('Cargando…');
    expect(openView({ recent: [item(2)], recentNext: 'c2', loadMoreError: 'recent' }, { attention: 1 })).toContain('No pudimos cargar más avisos.');
  });

  it('[acta §4] cargando por primera vez: aria-busy="true" y «Cargando avisos…»; con datos en caché NO hay aria-busy; error de lista con «Reintentar» conservando lo previo', () => {
    const loading = openView({ status: 'LOADING' });
    expect(attrsOf(loading, /<div[^>]*id="notif-panel"[^>]*>/)['aria-busy']).toBe('true');
    expect(loading).toContain('Cargando avisos…');
    const cached = openView({ status: 'LOADING', recent: [item(1)] }, { attention: 1 });
    expect(attrsOf(cached, /<div[^>]*id="notif-panel"[^>]*>/)).not.toHaveProperty('aria-busy');
    const err = openView({ status: 'ERROR', recent: [item(1)] }, { attention: 1 });
    expect(err).toContain('No pudimos cargar tus avisos. Tus datos siguen intactos.');
    expect(err).toMatch(/<button[^>]*>Reintentar<\/button>/);
    expect(err).toContain('Actividad reciente');
  });

  it('[acta §3.4] ítem: enlace con min-h-12, punto + negrita + sr-only «No leída.» si no leída; leída sin ellos; <time dateTime>; sin truncado', () => {
    const unread = openView({ recent: [item(1)], unread: 1 }, { attention: 1 });
    const leida = openView({ recent: [item(1, { readAt: NOW })], unread: 0 }, { attention: 0 });
    expect(unread).toMatch(/<span class="sr-only">No leída\. <\/span>|<span class="sr-only">No leída\.<\/span>/);
    expect(unread).toMatch(/font-semibold/);
    expect(unread).toMatch(/<time[^>]*dateTime="2026-11-30T11:55:00.000Z"|<time[^>]*datetime="2026-11-30T11:55:00.000Z"/);
    expect(leida).not.toContain('No leída.');
    expect(attrsOf(unread, /<a [^>]*href=[^>]*>/)['class']).toMatch(/\bmin-h-12\b/);
    expect(unread).not.toMatch(/\btruncate\b|line-clamp/);
    expect(unread).toMatch(/break-words/);
  });

  it('[acta §3.2] el panel es opaco, con scroll interno y sin elementos sticky/fixed', () => {
    const panel = attrsOf(openView({ recent: [item(1)] }, { attention: 1 }), /<div[^>]*id="notif-panel"[^>]*>/);
    expect(panel['class']).toMatch(/(^|\s)bg-white(\s|$)/);
    expect(panel['class']).toMatch(/overflow-y-auto/);
    expect(panel['class']).toMatch(/max-h-\[min\(32rem,80vh\)\]/);
    expect(panel['class']).not.toMatch(/\b(sticky|fixed)\b/);
    expect(panel['class']).not.toMatch(/bg-white\//);
  });

  it('[acta §5] sin animación: ningún animate-* y ninguna transition-* que no sea motion-safe:', () => {
    const code = src('components/NotificationCenter.tsx');
    expect(code).not.toMatch(/(^|[\s"'`])animate-/);
    const bare = [...code.matchAll(/(?:^|[\s"'`])((?:[a-z-]+:)*)transition(?:-[a-z]+)?\b/g)].filter((m) => !m[1]!.includes('motion-safe:'));
    expect(bare.map((m) => m[0].trim())).toEqual([]);
    expect(view({ attention: 2 })).not.toMatch(/animate-/);
  });
});

describe('T2272 (3b) copy de los 24 tipos (acta §3.7; INV-NOT16-001, Q16-08 = B, Q16-10 = B)', () => {
  const m = { petName: 'Luna' };
  const q = { actorLabel: 'ana' };
  const exact: Array<[string, Record<string, string>, string]> = [
    ['CO_OWNER_INVITE_RECEIVED', {}, 'Te invitaron a ser co-propietario de una mascota.'],
    ['HOUSEHOLD_INVITE_RECEIVED', {}, 'Te invitaron a una Manada.'],
    ['OWNER_REQUEST_PENDING', { ...m, ...q }, 'ana pidió un cambio en Luna. Falta tu aprobación.'],
    ['OWNER_REQUEST_PENDING', m, 'Hay una solicitud sobre Luna que falta aprobar.'],
    ['OWNER_REQUEST_DECIDED', m, 'Se resolvió la solicitud sobre Luna.'],
    ['CHIP_CLAIM_RECEIVED', m, 'Hay una reclamación de microchip sobre Luna.'],
    ['DISPUTE_OPENED', m, 'Se abrió una disputa sobre Luna.'],
    ['DISPUTE_RESOLVED', m, 'Se cerró la disputa sobre Luna.'],
    ['ABSENCE_DISPUTE_AGAINST_ME', m, 'Hay una disputa de ausencia sobre Luna que necesita tu respuesta.'],
    ['PROMOTED_TO_PRINCIPAL', m, 'Ahora eres titular de Luna.'],
    ['CARE_DOSE_REVERTED', { ...m, ...q }, 'ana deshizo el registro de una dosis de Luna.'],
    ['CARE_ROUTINE_DONE', { ...m, ...q, routineName: 'Paseo' }, 'ana completó la rutina «Paseo» de Luna.'],
    ['CARE_ROUTINE_DONE', { ...m, ...q }, 'ana completó una rutina de Luna.'],
    ['CARE_LINK_FIRST_USE', { ...m, ...q }, 'ana abrió el enlace temporal de Luna.'],
    ['RECORD_CREATED', { ...m, ...q }, 'ana agregó un registro a Luna.'],
    ['ALBUM_PHOTO_ADDED', { ...m, ...q }, 'ana agregó una foto al álbum de Luna.'],
    ['SCENE_CHANGED', q, 'ana cambió la escena del hogar.'],
    ['INVITE_ACCEPTED', { ...m, ...q }, 'ana aceptó tu invitación a Luna.'],
    ['INVITE_ACCEPTED', q, 'ana aceptó tu invitación.'],
    ['MEMBER_LEFT', { ...m, ...q }, 'ana dejó Luna.'],
    ['MEMBER_LEFT', q, 'ana dejó la Manada.'],
  ];
  it.each(exact)('[%s] %j -> «%s»', (type, params, expected) => {
    expect(L('notificationText')(type, params)).toBe(expected);
  });

  const withDate: Array<[string, Record<string, string>, RegExp]> = [
    ['CARE_DOSE_LOGGED', { ...m, ...q, occurredAt: '2026-11-30T10:05:00.000Z' }, /^ana registró una dosis de Luna\. \S.*/],
    ['CARE_ROUTINE_OVERDUE', { ...m, occurredAt: '2026-11-30T10:05:00.000Z' }, /^Una rutina de Luna está vencida desde \S.*/],
    ['CARE_LINK_EXPIRING', { ...m, occurredAt: '2026-11-30T10:05:00.000Z' }, /^El enlace temporal de Luna vence \S.*/],
    ['VACCINE_DUE_SOON', { ...m, occurredAt: '2026-12-05T10:05:00.000Z' }, /^La vacuna de Luna vence \S.*/],
    ['DEWORMING_DUE_SOON', { ...m, occurredAt: '2026-12-05T10:05:00.000Z' }, /^La desparasitación de Luna vence \S.*/],
    ['QR_AUTO_DEACTIVATED', { ...m, occurredAt: '2026-11-30T10:05:00.000Z' }, /^El QR de Luna se desactivó solo \(\S.*\)\.$/],
    ['QR_SCANNED', { ...m, occurredAt: '2026-11-30T10:05:00.000Z' }, /^Escanearon el QR de Luna\. \S.*/],
  ];
  it.each(withDate)('[EDGE-016-019][%s] compone la fecha de occurredAt sin imprimir el ISO crudo', (type, params, pattern) => {
    const text = L('notificationText')(type, params);
    expect(text).toMatch(pattern);
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
  });

  it('[acta §3.7] un type desconocido se muestra como «Tienes un aviso nuevo.»; el texto nunca incluye HTML interpretado (React lo escapa) y los 24 types del contrato tienen copy propio', () => {
    expect(L('notificationText')('TYPE_FROM_THE_FUTURE', { petName: 'Luna' })).toBe('Tienes un aviso nuevo.');
    const schema = JSON.parse(read('specs/016-centro-notificaciones-tipi/contracts/schemas/notification.schema.json')) as { $defs: { NotificationType: { enum: string[] } } };
    const types = schema.$defs.NotificationType.enum;
    expect(types).toHaveLength(24);
    const generic = L('notificationText')('TYPE_FROM_THE_FUTURE', {});
    for (const type of types) {
      const text = L('notificationText')(type, { petName: 'Luna', actorLabel: 'ana', routineName: 'Paseo', occurredAt: '2026-11-30T10:05:00.000Z' });
      expect(text, type).not.toBe(generic);
      expect(text.length, type).toBeGreaterThan(10);
      expect(text, type).not.toMatch(/undefined|null|\{|\}/);
    }
    const markup = openView({ recent: [item(1, { params: { petName: '<img src=x onerror=alert(1)>', actorLabel: 'ana' } })] }, { attention: 1 });
    expect(markup).not.toContain('<img src=x');
    expect(markup).toContain('&lt;img src=x');
  });

  it('[INV-NOT16-001] el copy nunca menciona medicamento, dosis concreta, microchip numérico ni contraparte (solo la plantilla genérica)', () => {
    const text = L('notificationText')('CARE_ROUTINE_DONE', { petName: 'Luna', actorLabel: 'Cuidador temporal' });
    expect(text).toBe('Cuidador temporal completó una rutina de Luna.');
    expect(L('notificationText')('CHIP_CLAIM_RECEIVED', { petName: 'Luna' })).not.toMatch(/\d{5,}/);
  });
});

describe('T2272 (4) activar un ítem: marca leída y navega por la tabla cerrada kind -> ruta (REQ-NOT16-005, REQ-NOT16-009, INV-NOT16-003)', () => {
  const resolve = (target: unknown): RoutesModule.NotificationTargetResolution => exp(routes(), 'resolveNotificationTarget', 'notification-routes.ts')(target as never);

  it('[REQ-NOT16-009] SOLICITUDES: /solicitudes sin ancla y /solicitudes#<ancla> solo con las 4 anclas de la tabla; ancla desconocida = pantalla neutra', () => {
    expect(resolve({ kind: 'SOLICITUDES', ref: null })).toEqual({ kind: 'ROUTE', path: '/solicitudes' });
    for (const ancla of ['aprobaciones', 'co-propiedad', 'tipi', 'disputas']) expect(resolve({ kind: 'SOLICITUDES', ref: ancla }), ancla).toEqual({ kind: 'ROUTE', path: `/solicitudes#${ancla}` });
    expect(resolve({ kind: 'SOLICITUDES', ref: 'otra-ancla' })).toEqual({ kind: 'NEUTRAL' });
  });

  it('[REQ-NOT16-009] PET_ALBUM -> /mascotas/:petId/album; HOUSEHOLD -> /households; ACCOUNT_NOTIFICATIONS -> /cuenta#notificaciones', () => {
    expect(resolve({ kind: 'PET_ALBUM', ref: PET })).toEqual({ kind: 'ROUTE', path: `/mascotas/${encodeURIComponent(PET)}/album` });
    expect(resolve({ kind: 'HOUSEHOLD', ref: HOUSE })).toEqual({ kind: 'ROUTE', path: '/households' });
    expect(resolve({ kind: 'ACCOUNT_NOTIFICATIONS', ref: null })).toEqual({ kind: 'ROUTE', path: '/cuenta#notificaciones' });
  });

  it('[REQ-NOT16-009] PET, PET_CARE, PET_RECORDS y PET_QR abren la ficha desde la raíz «/» con el id codificado, nunca una URL absoluta ni protocolo-relativa', () => {
    for (const kind of ['PET', 'PET_CARE', 'PET_RECORDS', 'PET_QR']) {
      const r = resolve({ kind, ref: PET });
      expect(r.kind, kind).toBe('ROUTE');
      const path = (r as { path: string }).path;
      expect(path, kind).toMatch(/^\/(?!\/)/);
      expect(path, kind).toContain(encodeURIComponent(PET));
      expect(path, kind).not.toMatch(/^[a-z]+:/i);
    }
  });

  it('[INV-NOT16-003, EDGE-016-014] ref fuera de formato (//evil, ..%2f, javascript:, 37 caracteres, no UUID v4, no string) o kind desconocido = pantalla neutra, nunca una ruta', () => {
    const evil = ['//evil', '..%2f', '../x', 'javascript:alert(1)', `${PET}x`, 'zzzzzzzz-zzzz-4zzz-8zzz-zzzzzzzzzzzz', 'aaaaaaaa-aaaa-1aaa-8aaa-aaaaaaaaaaaa', '', 'https://evil.example'];
    for (const kind of ['PET', 'PET_CARE', 'PET_RECORDS', 'PET_ALBUM', 'PET_QR', 'HOUSEHOLD']) {
      for (const ref of evil) expect(resolve({ kind, ref }), `${kind} ${ref}`).toEqual({ kind: 'NEUTRAL' });
      expect(resolve({ kind, ref: null }), `${kind} null`).toEqual({ kind: 'NEUTRAL' });
      expect(resolve({ kind, ref: 42 }), `${kind} 42`).toEqual({ kind: 'NEUTRAL' });
    }
    expect(resolve({ kind: 'ACCOUNT_NOTIFICATIONS', ref: '//evil' })).toEqual({ kind: 'NEUTRAL' });
    expect(resolve({ kind: 'URL', ref: 'https://evil.example' })).toEqual({ kind: 'NEUTRAL' });
    expect(resolve({ kind: '__proto__', ref: PET })).toEqual({ kind: 'NEUTRAL' });
    expect(resolve(null)).toEqual({ kind: 'NEUTRAL' });
  });

  it('[REQ-NOT16-005] la vista pinta el href resuelto por la tabla (<a href>), y «Ya no tienes acceso» queda para la pantalla neutra, no para el panel', () => {
    const markup = openView({ recent: [item(1, { type: 'ALBUM_PHOTO_ADDED', target: { kind: 'PET_ALBUM', ref: PET } })], unread: 1 }, { attention: 1 });
    expect(attrsOf(markup, /<a [^>]*href=[^>]*>/)['href']).toBe(`/mascotas/${PET}/album`);
    const evil = openView({ recent: [item(1, { target: { kind: 'PET_ALBUM', ref: '//evil' } as never })], unread: 1 }, { attention: 1 });
    expect(evil).not.toContain('//evil');
  });

  function activation(markReadResult: 'READ' | 'PURGED' | 'FAIL') {
    const events: string[] = [];
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolveGate) => (release = resolveGate));
    const api = {
      async markRead(id: string) {
        events.push(`markRead:${id}`);
        await gate;
        if (markReadResult === 'FAIL') throw new Error('network');
        return markReadResult;
      },
    } as unknown as ApiModule.NotificationsApi;
    const args = { api, navigate: (p: string) => events.push(`navigate:${p}`), showNeutral: () => events.push('neutral'), close: () => events.push('close') };
    return { events, release: () => release?.(), args };
  }

  it('[SC-016-005][REQ-NOT16-005] activar marca leída SIN esperar la red: navega y cierra antes de que markRead responda', async () => {
    const a = activation('READ');
    const pending = L('activateNotification')({ ...a.args, item: item(1, { target: { kind: 'PET_ALBUM', ref: PET } }) });
    expect(a.events).toEqual([`markRead:${NID(1)}`, `navigate:/mascotas/${PET}/album`, 'close']);
    a.release();
    await pending;
  });

  it('[EDGE-016-037] 404 (purgado) al marcar = éxito silencioso: no lanza ni muestra error; otros fallos tampoco rompen la navegación', async () => {
    for (const result of ['PURGED', 'FAIL'] as const) {
      const a = activation(result);
      const pending = L('activateNotification')({ ...a.args, item: item(1) });
      a.release();
      await expect(pending, result).resolves.toBeUndefined();
      expect(a.events.filter((e) => e.startsWith('navigate:')), result).toHaveLength(1);
    }
  });

  it('[EDGE-016-014] un destino fuera de formato muestra la pantalla neutra (sin navegar a ninguna ruta) y aun así marca leída y cierra', async () => {
    const a = activation('READ');
    const pending = L('activateNotification')({ ...a.args, item: item(1, { target: { kind: 'PET_ALBUM', ref: '//evil' } as never }) });
    a.release();
    await pending;
    expect(a.events).toEqual([`markRead:${NID(1)}`, 'neutral', 'close']);
  });
});

describe('T2272 (5)(8b) cliente HTTP: cabeceras, parámetros y errores (REQ-NOT16-004, INV-AUTH-007, INV-AUTH2-002)', () => {
  interface Call { readonly url: string; readonly init: RequestInit }
  function fake(status: number, body: unknown, calls: Call[], headers: Record<string, string> = {}): typeof fetch {
    return (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(body), { status, headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json', ...headers } });
    }) as unknown as typeof fetch;
  }
  const hdr = (c: Call): Record<string, string> => (c.init.headers ?? {}) as Record<string, string>;
  let stop: (() => void) | undefined;
  afterEach(() => stop?.());

  it('[Q16-07 = A, INV-AUTH2-002] summary({renewal:true}) envía X-Argos-Renewal: 1 + X-Argos-Request y NO cuenta como actividad; summary() sin cabecera de renovación y SÍ cuenta', async () => {
    const calls: Call[] = [];
    let activity = 0;
    stop = onActivity(() => (activity += 1));
    const api = makeApi(fake(200, { unread: 1, pendingAction: 0, attention: 1 }, calls));
    await api.summary();
    expect([calls[0]!.url, hdr(calls[0]!), activity]).toEqual(['/api/notifications/summary', { 'X-Argos-Request': '1' }, 1]);
    expect(await api.summary({ renewal: true })).toEqual({ unread: 1, pendingAction: 0, attention: 1 });
    expect([hdr(calls[1]!)['X-Argos-Renewal'], hdr(calls[1]!)['X-Argos-Request'], activity]).toEqual(['1', '1', 1]);
  });

  it('[Q16-07 = A] list, markRead y markAllRead NUNCA envían X-Argos-Renewal (carga inicial, apertura y acciones) y sí notifican actividad', async () => {
    const calls: Call[] = [];
    let activity = 0;
    stop = onActivity(() => (activity += 1));
    const page = { items: [], nextCursor: null };
    const api = makeApi(((url: string, init: RequestInit) => fake(200, url.endsWith('read-all') ? { marked: 2 } : url.includes('/read') ? {} : page, calls)(url, init)) as unknown as typeof fetch);
    await api.list({ section: 'pending' });
    await api.markRead(NID(1));
    await api.markAllRead();
    for (const c of calls) expect(Object.keys(hdr(c)), c.url).not.toContain('X-Argos-Renewal');
    expect(calls.map((c) => hdr(c)['X-Argos-Request'])).toEqual(['1', '1', '1']);
    expect(activity).toBe(3);
  });

  it('[REQ-NOT16-003, Q16-04 = A] list pide section, limit y cursor como parámetros (cursor codificado) y devuelve la página tal cual', async () => {
    const calls: Call[] = [];
    const body = { items: [item(1)], nextCursor: 'abc_-' };
    const api = makeApi(fake(200, body, calls));
    expect(await api.list({ section: 'recent', limit: 10, cursor: 'a b/c=' })).toEqual(body);
    const url = new URL(calls[0]!.url, 'http://x');
    expect([url.pathname, url.searchParams.get('section'), url.searchParams.get('limit'), url.searchParams.get('cursor')]).toEqual(['/api/notifications', 'recent', '10', 'a b/c=']);
    expect(calls[0]!.init.method ?? 'GET').toBe('GET');
  });

  it('[REQ-NOT16-005, REQ-NOT16-006] markRead = POST /api/notifications/:id/read; markAllRead = POST /api/notifications/read-all -> {marked}', async () => {
    const calls: Call[] = [];
    const api = makeApi(((url: string, init: RequestInit) => fake(200, url.endsWith('read-all') ? { marked: 4 } : {}, calls)(url, init)) as unknown as typeof fetch);
    expect(await api.markRead(NID(7))).toBe('READ');
    expect(await api.markAllRead()).toEqual({ marked: 4 });
    expect(calls.map((c) => [c.init.method, c.url])).toEqual([['POST', `/api/notifications/${NID(7)}/read`], ['POST', '/api/notifications/read-all']]);
  });

  it('[EDGE-016-037] 404 ERR-NOT16-NOT-FOUND al marcar leída = «PURGED» sin lanzar; 500 y red caída sí lanzan NotificationApiError', async () => {
    const calls: Call[] = [];
    expect(await makeApi(fake(404, { code: 'ERR-NOT16-NOT-FOUND' }, calls)).markRead(NID(1))).toBe('PURGED');
    await expect(makeApi(fake(500, { code: 'ERR-INTERNAL-UNEXPECTED' }, calls)).markRead(NID(1))).rejects.toMatchObject({ name: 'NotificationApiError', status: 500 });
    const down = (async () => {
      throw new TypeError('network');
    }) as unknown as typeof fetch;
    await expect(makeApi(down).markRead(NID(1))).rejects.toMatchObject({ name: 'NotificationApiError', status: 0, code: 'ERR-INTERNAL-UNEXPECTED' });
  });

  it('[Q16-07 = A] 401 y 429 llegan como NotificationApiError con status y Retry-After en segundos', async () => {
    const calls: Call[] = [];
    await expect(makeApi(fake(401, { code: 'ERR-AUTH-UNAUTHENTICATED' }, calls)).summary({ renewal: true })).rejects.toMatchObject({ status: 401, code: 'ERR-AUTH-UNAUTHENTICATED' });
    await expect(makeApi(fake(429, { code: 'ERR-RATE-LIMITED' }, calls, { 'retry-after': '90' })).summary({ renewal: true })).rejects.toMatchObject({ status: 429, retryAfterSeconds: 90 });
  });
});

describe('T2272 (6) sondeo: temporizador fijo con jitter, 401, Retry-After, document.hidden y última petición (Q16-07 = A; EDGE-016-031)', () => {
  type Summary = { unread: number; pendingAction: number; attention: number };
  const sum = (attention: number): Summary => ({ unread: attention, pendingAction: 0, attention });

  function world(over: { random?: () => number; hidden?: () => boolean } = {}) {
    const scheduled: Array<{ ms: number; run: () => void; live: boolean }> = [];
    const requests: Array<{ renewal: boolean }> = [];
    const results: Array<(r: 'ok' | Error, value?: Summary) => void> = [];
    const applied: number[] = [];
    const events: string[] = [];
    const api = {
      summary(options?: { renewal?: boolean }): Promise<Summary> {
        requests.push({ renewal: options?.renewal === true });
        return new Promise<Summary>((resolve, reject) => {
          results.push((r, value) => (r === 'ok' ? resolve(value ?? sum(0)) : reject(r)));
        });
      },
    };
    const scheduler = {
      after(run: () => void, ms: number) {
        const entry = { ms, run, live: true };
        scheduled.push(entry);
        return () => void (entry.live = false);
      },
    };
    const poller = exp(pollerMod(), 'createSummaryPoller', 'notification-poller.ts')({
      api: api as never,
      scheduler,
      random: over.random ?? (() => 0.5),
      isHidden: over.hidden ?? (() => false),
      onSummary: (s: Summary) => applied.push(s.attention),
      onStop: () => events.push('stop'),
      onError: () => events.push('error'),
    } as never);
    const live = (): Array<{ ms: number; run: () => void; live: boolean }> => scheduled.filter((e) => e.live);
    const tick = async (): Promise<void> => {
      const next = live().at(-1);
      if (next === undefined) return;
      next.live = false;
      next.run();
      await new Promise((r) => setTimeout(r, 5));
    };
    return { poller, scheduled, requests, results, applied, events, live, tick };
  }
  const apiErr = (status: number, retryAfterSeconds: number | null = null): Error => Object.assign(new Error('x'), { name: 'NotificationApiError', code: 'ERR', status, retryAfterSeconds });

  it('[Q16-07 = A] start() solo PROGRAMA (no pide nada): el primer sondeo es a 60 s con jitter ±10 % (random 0 -> 54 s, 0.5 -> 60 s, 1 -> 66 s)', async () => {
    for (const [random, expected] of [[0, 54_000], [0.5, 60_000], [1, 66_000]] as const) {
      const w = world({ random: () => random });
      w.poller.start();
      expect(w.requests, `random ${random}`).toEqual([]);
      expect(w.live().map((e) => e.ms), `random ${random}`).toEqual([expected]);
      w.poller.stop();
    }
  });

  it('[INV-AUTH2-002] el sondeo temporizado pide summary con renewal:true; refresh() (carga inicial, apertura, tras acciones) lo pide con renewal:false', async () => {
    const w = world();
    w.poller.start();
    void w.poller.refresh();
    expect(w.requests).toEqual([{ renewal: false }]);
    w.results[0]!('ok', sum(2));
    await new Promise((r) => setTimeout(r, 5));
    await w.tick();
    expect(w.requests).toEqual([{ renewal: false }, { renewal: true }]);
    w.results[1]!('ok', sum(3));
    await new Promise((r) => setTimeout(r, 5));
    expect(w.applied).toEqual([2, 3]);
    w.poller.stop();
  });

  it('[Q16-07 = A] cada respuesta reprograma el siguiente sondeo a ~60 s (temporizador fijo, no encadenado a la actividad) con jitter nuevo', async () => {
    let n = 0;
    const randoms = [0.5, 0, 1];
    const w = world({ random: () => randoms[n++ % 3]! });
    w.poller.start();
    await w.tick();
    w.results[0]!('ok', sum(1));
    await new Promise((r) => setTimeout(r, 5));
    const delays = w.scheduled.map((e) => e.ms);
    expect(delays).toHaveLength(2);
    for (const ms of delays) expect(ms >= 54_000 && ms <= 66_000, String(ms)).toBe(true);
  });

  it('[Q16-07 = A] con document.hidden verdadero el tick NO pide nada (lectura, no listener) y reprograma; al volver visible sondea en el siguiente tick', async () => {
    let hidden = true;
    const w = world({ hidden: () => hidden });
    w.poller.start();
    await w.tick();
    expect(w.requests).toEqual([]);
    expect(w.live()).toHaveLength(1);
    hidden = false;
    await w.tick();
    expect(w.requests).toEqual([{ renewal: true }]);
    w.poller.stop();
  });

  it('[Q16-07 = A] 401 detiene el sondeo para siempre: se llama onStop, no queda temporizador vivo ni vuelve a pedir; igual si el 401 llega a un refresh()', async () => {
    const w = world();
    w.poller.start();
    await w.tick();
    w.results[0]!(apiErr(401));
    await new Promise((r) => setTimeout(r, 5));
    expect(w.events).toEqual(['stop']);
    expect(w.live()).toEqual([]);
    const w2 = world();
    w2.poller.start();
    const p = w2.poller.refresh();
    w2.results[0]!(apiErr(401));
    await p;
    expect([w2.events, w2.live()]).toEqual([['stop'], []]);
    void w2.poller.refresh();
    expect(w2.requests).toHaveLength(1);
  });

  it('[Q16-07 = A] 429 con Retry-After pausa: el siguiente sondeo se programa a no menos de Retry-After (sin reintento inmediato) y sin onStop', async () => {
    const w = world();
    w.poller.start();
    await w.tick();
    w.results[0]!(apiErr(429, 300));
    await new Promise((r) => setTimeout(r, 5));
    expect(w.requests).toHaveLength(1);
    expect(w.events).not.toContain('stop');
    const next = w.live();
    expect(next).toHaveLength(1);
    expect(next[0]!.ms).toBeGreaterThanOrEqual(300_000);
  });

  it('[acta §4] un error de red/500 del resumen no vacía ni anuncia: no llama a onSummary, informa onError y sigue sondeando', async () => {
    const w = world();
    w.poller.start();
    await w.tick();
    w.results[0]!(apiErr(500));
    await new Promise((r) => setTimeout(r, 5));
    expect([w.applied, w.events, w.live()].map((x) => x.length)).toEqual([0, 1, 1]);
    expect(w.events).toEqual(['error']);
  });

  it('[EDGE-016-031] solo se aplica la respuesta de la ÚLTIMA petición emitida: una respuesta lenta anterior que llega tarde se descarta', async () => {
    const w = world();
    void w.poller.refresh();
    void w.poller.refresh();
    w.results[1]!('ok', sum(2));
    await new Promise((r) => setTimeout(r, 5));
    w.results[0]!('ok', sum(9));
    await new Promise((r) => setTimeout(r, 5));
    expect(w.applied).toEqual([2]);
  });

  it('[EDGE-016-031] discardInFlight() (mutación de lectura) descarta las respuestas en vuelo anteriores; la petición emitida después sí se aplica', async () => {
    const w = world();
    void w.poller.refresh();
    w.poller.discardInFlight();
    void w.poller.refresh();
    w.results[0]!('ok', sum(7));
    await new Promise((r) => setTimeout(r, 5));
    w.results[1]!('ok', sum(1));
    await new Promise((r) => setTimeout(r, 5));
    expect(w.applied).toEqual([1]);
  });

  it('[Q16-07 = A] stop() cancela el temporizador y deja de aplicar respuestas', async () => {
    const w = world();
    w.poller.start();
    void w.poller.refresh();
    w.poller.stop();
    expect(w.live()).toEqual([]);
    w.results[0]!('ok', sum(5));
    await new Promise((r) => setTimeout(r, 5));
    expect(w.applied).toEqual([]);
  });

  it('[INV-AUTH2-002] cero listeners de focus/visibilitychange/pageshow en el sondeo: el módulo no registra eventos y solo LEE document.hidden', () => {
    const code = src('notification-poller.ts');
    expect(code).not.toMatch(/addEventListener|\.on(focus|visibilitychange|pageshow)\b/i);
    expect(code).not.toMatch(/visibilitychange|pageshow|\bfocus\b/);
    expect(code).not.toMatch(/new EventSource|setInterval/);
    const container = src('components/NotificationCenter.tsx');
    expect(container).toMatch(/document\.hidden/);
  });
});

describe('T2272 (7) región aria-live única y anuncios (REQ-NOT16-007; acta §4.1)', () => {
  it('[H-16-09] una sola región viva #notif-live (role=status, aria-live=polite, aria-atomic, sr-only) montada vacía, fuera del botón y del panel, con el panel cerrado y abierto', () => {
    for (const markup of [view({ attention: 2 }), openView({ recent: [item(1)], unread: 1 }, { attention: 2 })]) {
      const live = attrsOf(markup, /<div[^>]*id="notif-live"[^>]*>/);
      expect([live['role'], live['aria-live'], live['aria-atomic']]).toEqual(['status', 'polite', 'true']);
      expect(live['class']).toMatch(/\bsr-only\b/);
      expect((markup.match(/aria-live=/g) ?? []).length).toBe(1);
      expect((markup.match(/role="status"/g) ?? []).length).toBe(1);
      expect(markup).toMatch(/<div[^>]*id="notif-live"[^>]*><\/div>/);
      const button = markup.match(/<button[^>]*id="notif-button"[\s\S]*?<\/button>/)![0];
      expect(button).not.toContain('notif-live');
      expect(button).not.toMatch(/aria-live|role="status"/);
    }
    const panel = openView({ recent: [item(1)] }, { attention: 1 });
    const panelHtml = panel.slice(panel.indexOf('id="notif-panel"'));
    expect(panelHtml).not.toMatch(/aria-live|role="status"|role="alert"/);
  });

  it('[H-16-09] el mensaje del padre se pinta dentro de la región y en ningún otro sitio', () => {
    const markup = view({ attention: 3, liveMessage: 'Tienes 3 novedades en Notificaciones.' });
    expect(markup).toMatch(/<div[^>]*id="notif-live"[^>]*>Tienes 3 novedades en Notificaciones\.<\/div>/);
    expect((markup.match(/Tienes 3 novedades/g) ?? []).length).toBe(1);
  });

  it('[H-16-09] anuncia SOLO cuando attention sube sobre un valor ya cargado; la carga inicial, igual o menor vacían la región', () => {
    const next = L('nextAnnouncement');
    expect(next(null, 5)).toBe('');
    expect(next(0, 1)).toBe('Tienes 1 novedad en Notificaciones.');
    expect(next(1, 2)).toBe('Tienes 2 novedades en Notificaciones.');
    expect(next(2, 2)).toBe('');
    expect(next(5, 3)).toBe('');
    expect(next(3, 0)).toBe('');
    expect(next(98, 100)).toBe('Tienes más de 99 novedades en Notificaciones.');
  });

  it('[H-16-09] dos subidas iguales y separadas (3 -> 2 -> 3) vuelven a anunciarse porque entre medias la región se vació', () => {
    const next = L('nextAnnouncement');
    const sequence = [[null, 3], [3, 2], [2, 3]] as const;
    expect(sequence.map(([p, n]) => next(p, n))).toEqual(['', '', 'Tienes 3 novedades en Notificaciones.']);
  });

  it('[H-16-09] un error del resumen conserva insignia, icono y nombre del último valor y no anuncia (el contenedor no recibe el error en la vista)', () => {
    const before = view({ attention: 4, liveMessage: '' });
    const after = view({ attention: 4, liveMessage: '' });
    expect(after).toBe(before);
    expect(buttonOf(after)['aria-label']).toBe('Notificaciones, 4 novedades');
    expect(after).toContain('data-notification-badge="4"');
    expect(after).not.toMatch(/No pudimos/);
  });
});

describe('T2272 (8)(9) contenedor sin api por defecto y SAST de fuentes (NFR-016-005, INV-NOT16-003)', () => {
  it('[lección PR #101] NotificationCenter memoiza su cliente: useMemo(() => apiProp ?? createNotificationsApi(), [apiProp]) y ninguna prop con = create*Api()', () => {
    const code = src('components/NotificationCenter.tsx');
    expect(code).toMatch(/useMemo\(\s*\(\)\s*=>\s*\w+\s*\?\?\s*createNotificationsApi\(\)\s*,\s*\[\w+\]\s*\)/);
    expect(code).not.toMatch(/=\s*create[A-Za-z0-9]*Api\s*\(/);
  });

  it('[REQ-NOT16-007] el contenedor lee document.hidden en el sondeo y usa el sondeo con jitter (random inyectado), sin setInterval ni listeners de foco/visibilidad', () => {
    const code = src('components/NotificationCenter.tsx');
    expect(code).toMatch(/createSummaryPoller/);
    expect(code).not.toMatch(/setInterval/);
  });

  it('[SAST (9)] sin dangerouslySetInnerHTML/innerHTML/outerHTML/insertAdjacentHTML/eval en NotificationCenter* ni en la lógica del centro', () => {
    for (const file of ['components/NotificationCenter.tsx', 'notification-center-logic.ts', 'notification-routes.ts', 'notification-poller.ts']) {
      expect(src(file), file).not.toMatch(/dangerouslySetInnerHTML|innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function\(/);
    }
  });

  it('[SAST (9), INV-NOT16-003] ninguna ruta se construye fuera de la tabla kind -> ruta: la vista y el contenedor no concatenan target.ref ni navegan a URLs libres', () => {
    for (const file of ['components/NotificationCenter.tsx', 'notification-center-logic.ts', 'notifications-api.ts']) {
      const code = src(file);
      expect(code, file).not.toMatch(/(?:target|item|n)\.target\.ref\s*[`+]|[`'"]\s*\+\s*[\w.]*target\.ref|\$\{[\w.]*target\.ref\}/);
      expect(code, file).not.toMatch(/window\.location\s*=|location\.(href|assign|replace)\s*=|window\.open\(/);
    }
    const routesCode = src('notification-routes.ts');
    expect(routesCode).toMatch(/encodeURIComponent/);
    expect(routesCode).not.toMatch(/window\.location|location\.href/);
  });
});

/**
 * T2272 (2b) y (4) — Caso B Bloque F (2026-11-30; acta §3.3; spec REQ-NOT16-009 «Regla ?pet=»). Se AÑADEN; ninguna aserción anterior cambia.
 * Módulo nuevo `src/presentation/web/pet-deep-link.ts` (puro): `parsePetParam(value)` y `locatePetContext(petId, options, loadCards)`.
 */
type DeepLinkModule = typeof import('../../../src/presentation/web/pet-deep-link.ts');
const deepLink = async (): Promise<DeepLinkModule> => {
  try {
    return await import('../../../src/presentation/web/pet-deep-link.ts');
  } catch (e) {
    throw new Error(`ROJO T2272 (4): falta el módulo src/presentation/web/pet-deep-link.ts (${String((e as Error).message).split('\n')[0]})`);
  }
};

describe('T2272 (2b) foco tras activar un ítem con destino en la misma ruta (Caso B 2026-11-30; acta §3.3)', () => {
  it('[REQ-NOT16-009] isSameRouteTarget compara pathname y search (no el hash): /solicitudes#tipi estando en /solicitudes (con o sin el mismo hash) es la misma ruta', () => {
    const same = L('isSameRouteTarget');
    expect(same('/solicitudes#tipi', { pathname: '/solicitudes', search: '' })).toBe(true);
    expect(same('/solicitudes#tipi', { pathname: '/solicitudes', search: '' })).toBe(true);
    expect(same('/solicitudes', { pathname: '/solicitudes', search: '' })).toBe(true);
    expect(same('/solicitudes#aprobaciones', { pathname: '/solicitudes', search: '' })).toBe(true);
    expect(same('/', { pathname: '/', search: '' })).toBe(true);
    expect(same('/?pet=x', { pathname: '/', search: '?pet=x' })).toBe(true);
  });

  it('[REQ-NOT16-009] ruta distinta (otro pathname o distinto search) no es la misma ruta', () => {
    const same = L('isSameRouteTarget');
    expect(same('/solicitudes#tipi', { pathname: '/households', search: '' })).toBe(false);
    expect(same('/cuenta#notificaciones', { pathname: '/solicitudes', search: '' })).toBe(false);
    expect(same(`/?pet=${PET}`, { pathname: '/', search: '' })).toBe(false);
    expect(same('/', { pathname: '/solicitudes', search: '' })).toBe(false);
  });

  function run(path: string, current: { pathname: string; search: string } | undefined) {
    const events: string[] = [];
    const api = { markRead: async () => 'READ' as const } as unknown as ApiModule.NotificationsApi;
    const target = path === '/solicitudes#tipi' ? { kind: 'SOLICITUDES', ref: 'tipi' } : { kind: 'PET_ALBUM', ref: PET };
    const done = L('activateNotification')({
      api,
      item: item(1, { target: target as never }),
      navigate: (p: string, options?: { replace?: boolean }) => events.push(`navigate:${p}${options?.replace === true ? ':replace' : ''}`),
      showNeutral: () => events.push('neutral'),
      close: () => events.push('close'),
      ...(current === undefined ? {} : { current }),
    } as never);
    return { events, done };
  }

  it('[REQ-NOT16-009] misma ruta: navega al ancla con replace (nueva clave de ubicación, sin apilar entradas) y cierra el panel; el foco al h2 lo toma la página por location.key', async () => {
    const r = run('/solicitudes#tipi', { pathname: '/solicitudes', search: '' });
    await r.done;
    expect(r.events).toEqual(['navigate:/solicitudes#tipi:replace', 'close']);
  });

  it('[REQ-NOT16-009] ruta distinta: navegación por defecto (sin replace) y el panel cierra sin devolver el foco al botón', async () => {
    const r = run('/mascotas/x', { pathname: '/solicitudes', search: '' });
    await r.done;
    expect(r.events).toEqual([`navigate:/mascotas/${PET}/album`, 'close']);
  });

  it('[REQ-NOT16-009] sin ubicación actual (compatibilidad): navegación por defecto', async () => {
    const r = run('/solicitudes#tipi', undefined);
    await r.done;
    expect(r.events).toEqual(['navigate:/solicitudes#tipi', 'close']);
  });

  it('[acta §3.3] el contenedor pasa la ubicación actual (useLocation) a activateNotification y reenvía el replace a navigate', () => {
    const code = src('components/NotificationCenter.tsx');
    expect(code).toMatch(/useLocation\(\)/);
    expect(code).toMatch(/current:\s*\{[^}]*pathname[^}]*search[^}]*\}|current:\s*location/);
    expect(code).toMatch(/navigate\(\s*path\s*,\s*options\s*\)|navigate\(\s*path\s*,\s*\{[^}]*replace/);
  });

  it('[acta §3.3, location.key] el efecto de foco de SolicitudesPage depende de location.key además del hash: activar el MISMO hash vuelve a enfocar el h2 del grupo', () => {
    const code = read('src/presentation/web/pages/SolicitudesPage.tsx');
    const effect = code.match(/useEffect\(\(\)\s*=>\s*\{[^]*?title\?\.focus\(\);[^]*?\},\s*\[([^\]]*)\]\);/);
    if (effect === null) throw new Error('ROJO T2272 (2b): no se encontró el efecto de foco al grupo del hash en SolicitudesPage');
    expect(effect[1]).toContain('hash');
    expect(effect[1]).toContain('location.key');
  });
});

describe('T2272 (4) ?pet=<uuid>: PetsPage abre la ficha de esa mascota (REQ-NOT16-009 «Regla ?pet=», EDGE-016-014)', () => {
  const MINE_OPT = { id: 'mine', label: 'Mis mascotas', context: { kind: 'MINE' as const } };
  const hogar = (n: string) => ({ id: `h-${n}`, label: `Hogar ${n}`, context: { kind: 'HOUSEHOLD' as const, householdId: `h-${n}` } });
  const card = (id: string) => ({ profile: { id } });

  it('[REQ-NOT16-009] parsePetParam acepta solo UUID v4 en minúsculas', async () => {
    const { parsePetParam } = await deepLink();
    expect(parsePetParam(PET)).toBe(PET);
    expect(parsePetParam('d0000000-0000-4000-b000-000000000001')).toBe('d0000000-0000-4000-b000-000000000001');
  });

  it('[REQ-NOT16-009, INV-NOT16-003] parsePetParam descarta null, vacío, mayúsculas, versión distinta de 4, variante inválida, longitud y caracteres extra', async () => {
    const { parsePetParam } = await deepLink();
    const bad = [null, '', PET.toUpperCase(), 'aaaaaaaa-aaaa-1aaa-8aaa-aaaaaaaaaaaa', 'aaaaaaaa-aaaa-4aaa-caaa-aaaaaaaaaaaa', `${PET}x`, ` ${PET}`, `${PET}\n`, '//evil', '../x', 'zzzzzzzz-zzzz-4zzz-8zzz-zzzzzzzzzzzz', 'aaaaaaaaaaaa4aaa8aaaaaaaaaaaaaaa'];
    for (const value of bad) expect(parsePetParam(value), String(value)).toBeNull();
  });

  it('[REQ-NOT16-009] locatePetContext busca primero en MINE y no consulta hogares si la encuentra allí', async () => {
    const { locatePetContext } = await deepLink();
    const calls: string[] = [];
    const found = await locatePetContext(PET, [MINE_OPT, hogar('1'), hogar('2')], async (context) => {
      calls.push(context.kind === 'MINE' ? 'mine' : context.householdId);
      return [card('otra'), card(PET)];
    });
    expect(found).toBe('mine');
    expect(calls).toEqual(['mine']);
  });

  it('[REQ-NOT16-009] si no está en MINE la busca en cada hogar de options, en orden, y devuelve el id del primero que la contiene', async () => {
    const { locatePetContext } = await deepLink();
    const calls: string[] = [];
    const byContext: Record<string, string[]> = { mine: ['a'], 'h-1': ['b'], 'h-2': [PET], 'h-3': [PET] };
    const found = await locatePetContext(PET, [MINE_OPT, hogar('1'), hogar('2'), hogar('3')], async (context) => {
      const key = context.kind === 'MINE' ? 'mine' : context.householdId;
      calls.push(key);
      return (byContext[key] ?? []).map(card);
    });
    expect(found).toBe('h-2');
    // 021 (T3026, REQ-PER21-003): MINE primero; las manadas salen a la vez (se consultan todos), pero gana el primero en orden.
    expect(calls).toEqual(['mine', 'h-1', 'h-2', 'h-3']);
  });

  it('[EDGE-016-014] si no aparece en ningún contexto devuelve null (acceso perdido o mascota borrada, sin distinguir causa); un contexto que falla no impide buscar en los demás', async () => {
    const { locatePetContext } = await deepLink();
    const none = await locatePetContext(PET, [MINE_OPT, hogar('1')], async () => [card('otra')]);
    expect(none).toBeNull();
    const tolerant = await locatePetContext(PET, [MINE_OPT, hogar('1'), hogar('2')], async (context) => {
      if (context.kind === 'MINE') throw new Error('network');
      return context.householdId === 'h-2' ? [card(PET)] : [];
    });
    expect(tolerant).toBe('h-2');
  });

  it('[REQ-NOT16-009] PetsPage consume ?pet= con useSearchParams, valida con parsePetParam, busca con locatePetContext, fija contextId y activePetId y enfoca #pet-title', () => {
    const code = read('src/presentation/web/pages/PetsPage.tsx');
    expect(code).toMatch(/useSearchParams/);
    expect(code).toMatch(/parsePetParam\(/);
    expect(code).toMatch(/locatePetContext\(/);
    expect(code).toMatch(/setContextId\(/);
    expect(code).toMatch(/setActivePetId\(/);
    expect(code).toContain("getElementById('pet-title')");
  });

  it('[EDGE-016-014] sin acceso: muestra «Ya no tienes acceso» y deja la lista; el parámetro se retira con setSearchParams(..., { replace: true })', () => {
    const code = read('src/presentation/web/pages/PetsPage.tsx');
    expect(code).toContain('Ya no tienes acceso');
    expect(code).toMatch(/setSearchParams\([^)]*\{\s*replace:\s*true\s*\}\s*\)/);
  });
});
