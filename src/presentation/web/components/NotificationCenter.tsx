/**
 * Centro de notificaciones del encabezado (Feature 016, Bloque F, T2273 + T2274, GH #87; acta `sati-016-bloqueF-2026-11-30.md`): botón de 48 px con el icono Tipi (`<img alt="" aria-hidden width=24 height=24>`) y la
 * insignia numérica, y un panel *disclosure* (sin `role` de menú) con «Pendientes de acción» y «Actividad reciente», «Ver más» por sección y «Marcar todo como leído» (Q16-05 = C: no toca las pendientes abiertas).
 *
 * La vista (`NotificationCenterView`) es PURA; el contenedor (`NotificationCenter`) orquesta el cliente, el sondeo de 60 s (Q16-07 = A: `createSummaryPoller`, jitter inyectado, lectura de `document.hidden`, sin
 * listeners de ventana ni de documento salvo `keydown` y `pointerdown` mientras el panel está abierto) y el cierre (`Escape`, `pointerdown` fuera o activar un ítem). El foco NO se mueve al abrir. UNA sola región
 * `aria-live` (`#notif-live`), fuera del botón y del panel. Los textos de los avisos son nodos de texto de React (nunca HTML). Sin animaciones.
 *
 * @implements REQ-NOT16-003, REQ-NOT16-004, REQ-NOT16-005, REQ-NOT16-006, REQ-NOT16-007, REQ-NOT16-008, REQ-NOT16-009, NFR-016-001, INV-NOT16-003, INV-AUTH2-002, EDGE-016-001, EDGE-016-011, EDGE-016-022, EDGE-016-023, EDGE-016-031, EDGE-016-035, SC-016-005, SC-016-006, SC-016-007, SC-016-024
 */
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type Ref } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Icon, type IconName } from './icons.tsx';
import { browserEntropy, browserRenewal, browserScheduler } from '../browser-scheduler.ts';
import {
  NOTIFICATION_TITLE_ID,
  activateNotification,
  applyMarkAllReadLocal,
  decideEscape,
  markAllMessage,
  markItemReadLocal,
  nextAnnouncement,
  notificationBadgeText,
  notificationButtonName,
  notificationIconSrc,
  notificationText,
  notificationTimeLabel,
  removeItemLocal,
  shouldCloseOnPointerDown,
  type EscapeActive,
  type NotificationItem,
} from '../notification-center-logic.ts';
import { createSummaryPoller, type SummaryPoller } from '../notification-poller.ts';
import { resolveNotificationTarget } from '../notification-routes.ts';
import { createNotificationsApi, type NotificationSection, type NotificationSummary, type NotificationsApi } from '../notifications-api.ts';

const PAGE_SIZE = 10;
const PANEL_ID = 'notif-panel';
const BUTTON_ID = 'notif-button';
const LIVE_ID = 'notif-live';
const ITEM_ID_PREFIX = 'notif-item-';
const MARK_ALL_FAILED = 'No pudimos marcar tus avisos. Inténtalo de nuevo.';

/** Estado de las dos listas y de sus acciones, tal como lo pinta la vista. */
export interface NotificationPanelState {
  readonly status: 'LOADING' | 'READY' | 'ERROR';
  readonly pending: readonly NotificationItem[];
  readonly recent: readonly NotificationItem[];
  readonly pendingNext: string | null;
  readonly recentNext: string | null;
  readonly pendingLoadingMore: boolean;
  readonly recentLoadingMore: boolean;
  /** Total no leídas del resumen: decide si «Marcar todo como leído» se pinta. */
  readonly unread: number;
  readonly markAllError: boolean;
  readonly loadMoreError: NotificationSection | null;
}

export interface NotificationCenterViewProps {
  /** `attention` del resumen; `null` = aún sin cargar. */
  readonly attention: number | null;
  readonly open: boolean;
  /** El SVG no cargó: se oculta el `<img>` y se muestra el texto «Avisos» (EDGE-016-022). */
  readonly iconFailed: boolean;
  /** Mensaje de la región viva única. */
  readonly liveMessage: string;
  readonly panel: NotificationPanelState;
  /** Momento actual en ms para la hora relativa de los ítems; sin él, fecha corta. */
  readonly nowMs?: number;
  /** Pantalla neutra «Ya no tienes acceso» (destino fuera de formato o sin acceso). */
  readonly neutral?: boolean;
  readonly buttonRef?: Ref<HTMLButtonElement>;
  readonly wrapperRef?: Ref<HTMLDivElement>;
  readonly onToggle: () => void;
  readonly onMarkAll: () => void;
  readonly onLoadMore: (section: NotificationSection) => void;
  readonly onActivate: (item: NotificationItem) => void;
  readonly onRetry: () => void;
  readonly onIconError: () => void;
  readonly onDismissNeutral?: () => void;
}

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 focus-visible:ring-offset-white';
const ACTION_BUTTON = `inline-flex min-h-12 items-center justify-center rounded-full border border-primary bg-white px-4 text-sm font-semibold text-primary hover:bg-accent-soft ${FOCUS_RING}`;

/** Icono y tono del aviso según el grupo de `/solicitudes` al que apunta (mismos colores que los grupos de la página, draft 8); el resto, neutro. */
function itemTone(target: unknown): { readonly icon: IconName; readonly tone: string } {
  const t = (typeof target === 'object' && target !== null ? target : {}) as { kind?: unknown; ref?: unknown };
  if (t.kind === 'SOLICITUDES') {
    if (t.ref === 'aprobaciones') return { icon: 'key', tone: 'bg-orange-100 text-orange-900' };
    if (t.ref === 'co-propiedad') return { icon: 'users', tone: 'bg-blue-100 text-blue-900' };
    if (t.ref === 'tipi') return { icon: 'tent', tone: 'bg-emerald-100 text-emerald-900' };
    if (t.ref === 'disputas') return { icon: 'alert-triangle', tone: 'bg-red-100 text-red-900' };
  }
  return { icon: 'info', tone: 'bg-clay text-midnight' };
}

function ItemRow({ item, nowMs, onActivate }: { readonly item: NotificationItem; readonly nowMs: number | undefined; readonly onActivate: (item: NotificationItem) => void }): JSX.Element {
  const resolution = resolveNotificationTarget(item.target);
  const unread = item.readAt === null;
  const onClick = (event: MouseEvent<HTMLAnchorElement>): void => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onActivate(item);
  };
  return (
    <li className="mt-2 first:mt-0">
      <a
        id={`${ITEM_ID_PREFIX}${item.id}`}
        href={resolution.kind === 'ROUTE' ? resolution.path : '/'}
        onClick={onClick}
        className={`flex min-h-12 w-full items-center gap-3 rounded-2xl border border-black/[0.03] bg-clay/50 p-3 text-sm text-text-primary hover:bg-accent-soft hover:underline ${FOCUS_RING}`}
      >
        <span aria-hidden="true" className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${itemTone(item.target).tone}`}>
          <Icon name={itemTone(item.target).icon} className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1 break-words">
          {unread ? <span className="sr-only">{'No leída. '}</span> : null}
          <span className={unread ? 'font-semibold' : 'font-normal'}>{notificationText(item.type, item.params as Readonly<Record<string, string | undefined>>)}</span>
          <time dateTime={item.createdAt} className="block text-xs tabular-nums text-text-muted">
            {notificationTimeLabel(item.createdAt, nowMs)}
          </time>
        </span>
        <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${unread ? 'bg-primary' : ''}`} />
      </a>
    </li>
  );
}

function Section({ title, note, items, next, loadingMore, loadMoreLabel, failed, nowMs, onLoadMore, onActivate }: {
  readonly title: string;
  readonly note?: string;
  readonly items: readonly NotificationItem[];
  readonly next: string | null;
  readonly loadingMore: boolean;
  readonly loadMoreLabel: string;
  readonly failed: boolean;
  readonly nowMs: number | undefined;
  readonly onLoadMore: () => void;
  readonly onActivate: (item: NotificationItem) => void;
}): JSX.Element {
  return (
    <section className="mt-3">
      <h3 className="text-sm font-bold text-primary">{title}</h3>
      {note === undefined ? null : <p className="text-xs text-text-muted">{note}</p>}
      <ul className="mt-1">
        {items.map((item) => (
          <ItemRow key={item.id} item={item} nowMs={nowMs} onActivate={onActivate} />
        ))}
      </ul>
      {failed ? <p className="px-3 py-1 text-sm text-danger">No pudimos cargar más avisos.</p> : null}
      {next === null ? null : (
        <button type="button" aria-disabled={loadingMore ? 'true' : undefined} onClick={loadingMore ? undefined : onLoadMore} className={`mt-1 w-full ${ACTION_BUTTON}`}>
          {loadingMore ? 'Cargando…' : loadMoreLabel}
        </button>
      )}
    </section>
  );
}

/** Vista pura del centro: botón, región viva y panel. No hace peticiones ni lee el DOM. */
export function NotificationCenterView(props: NotificationCenterViewProps): JSX.Element {
  const { attention, open, iconFailed, liveMessage, panel, nowMs, neutral = false } = props;
  const badge = notificationBadgeText(attention);
  const hasItems = panel.pending.length + panel.recent.length > 0;
  const firstLoad = panel.status === 'LOADING' && !hasItems;
  const buttonClass = `relative inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white ${
    open ? 'border-2 border-primary' : 'border border-border-strong hover:border-primary'
  } ${FOCUS_RING}`;
  return (
    <div data-notification-center="" ref={props.wrapperRef}>
      <button type="button" id={BUTTON_ID} ref={props.buttonRef} aria-expanded={open} aria-controls={PANEL_ID} aria-label={notificationButtonName(attention)} onClick={props.onToggle} className={buttonClass}>
        {iconFailed ? (
          <span aria-hidden="true" className="text-xs font-semibold text-primary">
            Avisos
          </span>
        ) : (
          <img src={notificationIconSrc(attention)} alt="" aria-hidden="true" width={24} height={24} onError={props.onIconError} />
        )}
        {badge === null ? null : (
          <span
            aria-hidden="true"
            data-notification-badge={badge}
            className="absolute -right-2 -top-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-amber-700 bg-amber-300 px-1 text-xs font-bold leading-none tabular-nums text-slate-900"
          >
            {badge}
          </span>
        )}
      </button>
      <div id={LIVE_ID} role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {liveMessage}
      </div>
      {open ? (
        <div
          id={PANEL_ID}
          {...(firstLoad ? { 'aria-busy': 'true' as const } : {})}
          className="absolute inset-x-0 top-full z-20 max-h-[min(32rem,80vh)] overflow-y-auto overscroll-contain rounded-[2rem] border border-border-strong bg-white p-3 text-text-primary shadow-glass sm:inset-x-auto sm:right-0 sm:w-96 sm:max-w-[calc(100vw-2rem)] sm:p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id={NOTIFICATION_TITLE_ID} tabIndex={-1} className="text-base font-bold text-primary focus:outline-none">
              Notificaciones
            </h2>
            {panel.unread > 0 ? (
              <button type="button" onClick={props.onMarkAll} className={ACTION_BUTTON}>
                Marcar todo como leído
              </button>
            ) : null}
          </div>
          {panel.markAllError ? <p className="mt-2 text-sm text-danger">{MARK_ALL_FAILED}</p> : null}
          {panel.status === 'ERROR' ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <p className="min-w-0 flex-1 text-sm text-danger">No pudimos cargar tus avisos. Tus datos siguen intactos.</p>
              <button type="button" onClick={props.onRetry} className={ACTION_BUTTON}>
                Reintentar
              </button>
            </div>
          ) : null}
          {firstLoad ? <p className="mt-3 text-sm text-text-muted">Cargando avisos…</p> : null}
          {panel.pending.length > 0 ? (
            <Section
              title="Pendientes de acción"
              note="Se quitan cuando se resuelven."
              items={panel.pending}
              next={panel.pendingNext}
              loadingMore={panel.pendingLoadingMore}
              loadMoreLabel="Ver más pendientes"
              failed={panel.loadMoreError === 'pending'}
              nowMs={nowMs}
              onLoadMore={() => props.onLoadMore('pending')}
              onActivate={props.onActivate}
            />
          ) : null}
          {panel.recent.length > 0 ? (
            <Section
              title="Actividad reciente"
              items={panel.recent}
              next={panel.recentNext}
              loadingMore={panel.recentLoadingMore}
              loadMoreLabel="Ver más actividad"
              failed={panel.loadMoreError === 'recent'}
              nowMs={nowMs}
              onLoadMore={() => props.onLoadMore('recent')}
              onActivate={props.onActivate}
            />
          ) : null}
          {panel.status === 'READY' && !hasItems ? (
            <div className="mt-3">
              <p className="text-sm font-semibold text-primary">Estás al día.</p>
              <p className="text-sm text-text-muted">No tienes avisos nuevos.</p>
            </div>
          ) : null}
        </div>
      ) : null}
      {neutral ? (
        <div className="absolute inset-x-0 top-full z-20 rounded-2xl border border-border-strong bg-white p-4 text-text-primary shadow-glass sm:inset-x-auto sm:right-0 sm:w-96 sm:max-w-[calc(100vw-2rem)]">
          <p className="text-sm font-semibold text-primary">Ya no tienes acceso</p>
          <p className="mt-1 text-sm text-text-muted">Ese aviso apunta a algo que ya no puedes abrir.</p>
          <button type="button" onClick={props.onDismissNeutral} className={`mt-3 ${ACTION_BUTTON}`}>
            Entendido
          </button>
        </div>
      ) : null}
    </div>
  );
}

const INITIAL_PANEL: NotificationPanelState = {
  status: 'LOADING',
  pending: [],
  recent: [],
  pendingNext: null,
  recentNext: null,
  pendingLoadingMore: false,
  recentLoadingMore: false,
  unread: 0,
  markAllError: false,
  loadMoreError: null,
};

/** Contenedor del encabezado: resumen y sondeo, apertura, cierre, listas y acciones. `api` solo lo inyectan las pruebas. */
export function NotificationCenter({ api: apiProp }: { readonly api?: NotificationsApi }): JSX.Element {
  const api = useMemo(() => apiProp ?? createNotificationsApi(), [apiProp]);
  const navigate = useNavigate();
  const location = useLocation();
  const [attention, setAttention] = useState<number | null>(null);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);
  const [liveMessage, setLiveMessage] = useState('');
  const [panel, setPanel] = useState<NotificationPanelState>(INITIAL_PANEL);
  const [nowMs, setNowMs] = useState<number | undefined>(undefined);
  const [neutral, setNeutral] = useState(false);
  const [newItemId, setNewItemId] = useState<string | null>(null);
  const attentionRef = useRef<number | null>(null);
  const keepMessageRef = useRef(false);
  const listSequence = useRef(0);
  const pollerRef = useRef<SummaryPoller | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const applySummary = useCallback((summary: NotificationSummary): void => {
    const announcement = nextAnnouncement(attentionRef.current, summary.attention);
    attentionRef.current = summary.attention;
    setAttention(summary.attention);
    setUnread(summary.unread);
    // El resultado de «Marcar todo» sobrevive al primer resumen que llega después de la acción.
    if (announcement !== '' || !keepMessageRef.current) setLiveMessage(announcement);
    keepMessageRef.current = false;
  }, []);

  // Resumen inicial (sin cabecera de renovación) y sondeo de 60 s; se detiene al desmontar o ante un 401 (la sesión terminó).
  useEffect(() => {
    const poller = createSummaryPoller({
      api,
      scheduler: browserScheduler,
      random: browserEntropy.random,
      isHidden: () => document.hidden,
      onSummary: applySummary,
      onStop: () => undefined,
    });
    pollerRef.current = poller;
    poller.start();
    void poller.refresh();
    return () => {
      poller.stop();
      pollerRef.current = null;
    };
  }, [api, applySummary]);

  const loadLists = useCallback(async (): Promise<void> => {
    listSequence.current += 1;
    const mine = listSequence.current;
    setPanel((current) => ({ ...current, status: 'LOADING', markAllError: false, loadMoreError: null }));
    try {
      const [pendingPage, recentPage] = await Promise.all([api.list({ section: 'pending', limit: PAGE_SIZE }), api.list({ section: 'recent', limit: PAGE_SIZE })]);
      if (mine !== listSequence.current) return;
      setPanel((current) => ({ ...current, status: 'READY', pending: pendingPage.items, recent: recentPage.items, pendingNext: pendingPage.nextCursor, recentNext: recentPage.nextCursor }));
    } catch {
      if (mine === listSequence.current) setPanel((current) => ({ ...current, status: 'ERROR' }));
    }
  }, [api]);

  const toggle = (): void => {
    if (open) {
      setOpen(false);
      return;
    }
    setNeutral(false);
    setNowMs(browserRenewal.now());
    setOpen(true);
    void loadLists();
    void pollerRef.current?.refresh();
  };

  // Cierre: `Escape` (salvo evento ya manejado o de un diálogo superior) y `pointerdown` fuera; solo mientras el panel está abierto. Sin listeners de pérdida de foco (INV-AUTH2-002).
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      const wrapper = wrapperRef.current;
      const button = buttonRef.current;
      const active = document.activeElement;
      const dialog = event.target instanceof Element ? event.target.closest('[role="dialog"], dialog[open]') : null;
      let where: EscapeActive = 'OTHER';
      if (active === null || active === document.body) where = 'BODY';
      else if (active === button) where = 'TRIGGER';
      else if (wrapper?.contains(active) === true) where = 'PANEL';
      const decision = decideEscape({ defaultPrevented: event.defaultPrevented, fromOtherDialog: dialog !== null && wrapper?.contains(dialog) !== true, activeElement: where });
      if (!decision.close) return;
      setOpen(false);
      if (decision.returnFocus) button?.focus();
    };
    const onPointerDown = (event: PointerEvent): void => {
      const inside = event.target instanceof Node && wrapperRef.current?.contains(event.target) === true;
      if (shouldCloseOnPointerDown({ insideCenter: inside })) setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  // Tras «Ver más» el foco pasa al primer ítem nuevo.
  useEffect(() => {
    if (newItemId === null) return;
    document.getElementById(`${ITEM_ID_PREFIX}${newItemId}`)?.focus();
    setNewItemId(null);
  }, [newItemId]);

  const markAll = (): void => {
    setPanel((current) => ({ ...current, markAllError: false }));
    api
      .markAllRead()
      .then(({ marked }) => {
        pollerRef.current?.discardInFlight();
        keepMessageRef.current = true;
        setPanel((current) => applyMarkAllReadLocal(current, browserEntropy.nowIso()));
        setUnread(0);
        setLiveMessage(markAllMessage(marked));
        document.getElementById(NOTIFICATION_TITLE_ID)?.focus();
        void pollerRef.current?.refresh();
      })
      .catch(() => setPanel((current) => ({ ...current, markAllError: true })));
  };

  const loadMore = (section: NotificationSection): void => {
    const cursor = section === 'pending' ? panel.pendingNext : panel.recentNext;
    const loading = section === 'pending' ? panel.pendingLoadingMore : panel.recentLoadingMore;
    if (cursor === null || loading) return;
    const flag = section === 'pending' ? 'pendingLoadingMore' : 'recentLoadingMore';
    setPanel((current) => ({ ...current, [flag]: true, loadMoreError: null }));
    api
      .list({ section, limit: PAGE_SIZE, cursor })
      .then((page) => {
        setPanel((current) => {
          const known = new Set((section === 'pending' ? current.pending : current.recent).map((item) => item.id));
          const fresh = page.items.filter((item) => !known.has(item.id));
          return section === 'pending'
            ? { ...current, pending: [...current.pending, ...fresh], pendingNext: page.nextCursor, pendingLoadingMore: false }
            : { ...current, recent: [...current.recent, ...fresh], recentNext: page.nextCursor, recentLoadingMore: false };
        });
        setNewItemId(page.items[0]?.id ?? null);
      })
      .catch(() => setPanel((current) => ({ ...current, [flag]: false, loadMoreError: section })));
  };

  const activate = (item: NotificationItem): void => {
    pollerRef.current?.discardInFlight();
    if (item.readAt === null) setUnread((current) => Math.max(0, current - 1));
    setPanel((current) => markItemReadLocal(current, item.id, browserEntropy.nowIso()));
    void activateNotification({
      api,
      item,
      navigate: (path, options) => navigate(path, options),
      current: { pathname: location.pathname, search: location.search },
      showNeutral: () => setNeutral(true),
      close: () => setOpen(false),
      onSettled: (outcome) => {
        if (outcome === 'PURGED') setPanel((current) => removeItemLocal(current, item.id));
        void pollerRef.current?.refresh();
      },
    });
  };

  return (
    <NotificationCenterView
      attention={attention}
      open={open}
      iconFailed={iconFailed}
      liveMessage={liveMessage}
      panel={{ ...panel, unread }}
      {...(nowMs === undefined ? {} : { nowMs })}
      neutral={neutral}
      buttonRef={buttonRef}
      wrapperRef={wrapperRef}
      onToggle={toggle}
      onMarkAll={markAll}
      onLoadMore={loadMore}
      onActivate={activate}
      onRetry={() => void loadLists()}
      onIconError={() => setIconFailed(true)}
      onDismissNeutral={() => setNeutral(false)}
    />
  );
}
