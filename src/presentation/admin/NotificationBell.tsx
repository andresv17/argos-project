/**
 * Campana del centro de notificaciones de /admin (021, T3043; GH:#139; REQ-ADM21-003, INV-021-005, EDGE-021-018, DD-21-09; ampliado por la directiva de Neo 2026-12-04). Copia la PRESENTACIÓN del
 * centro de Tipi (`NotificationCenter` del portal web): campana con insignia, panel «Pendientes de acción» con una fila por evento, punto y «No leída» en lo no leído, «Marcar todo como leído»
 * y «Ver más pendientes». NO reutiliza su motor de datos (cruzaría la sesión `argos_session` de usuario y su tabla de avisos): los eventos salen SOLO de los clientes admin ya existentes
 * (`fetchRegistrations`, `fetchQueue`: `/api/admin/*` con la cookie `argos_admin_session`) y no se importa de `web/` (guarda T1235). Se cargan al entrar y al abrir la campana, sin sondeo ni
 * temporizadores ni almacenamiento. El estado leído se persiste por administrador (T3161, REQ-ADM21-015): se lee al cargar (`GET read-state`), se marca de forma optimista y se guarda con `PUT read` (lotes de
 * <= 200); si el guardado o la lectura fallan, la memoria queda como respaldo y un `StatusBubble` avisa (EDGE-021-033, DD-21-29); lo no guardado se reenvía en el siguiente intento. Sin
 * «Actividad reciente»: /admin no tiene una fuente de eventos resueltos. `Esc` cierra y devuelve el foco a la campana; un clic fuera también cierra.
 *
 * @implements REQ-ADM21-003, REQ-ADM21-015, INV-021-005, INV-021-014, EDGE-021-018, EDGE-021-033, EDGE-021-035
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AdminSectionId } from './admin-sections.ts';
import {
  NOTIF_EMPTY_TEXT,
  NOTIF_ERROR_TEXT,
  NOTIF_EXPIRED_TEXT,
  NOTIF_PAGE_SIZE,
  NOTIF_PERSIST_ERROR_TEXT,
  NOTIF_READSTATE_ERROR_TEXT,
  deriveAdminNotifications,
  hasMoreRegistrations,
  markAllRead,
  markRead,
  notificationTimeLabel,
  persistReadEvents,
  toReadEvents,
  unreadCount,
  type AdminNotification,
  type ReadEvent,
} from './admin-notifications.ts';
import { fetchQueue, type QueueItem } from './disputes-api.ts';
import { fetchReadState, markEventsRead } from './notifications-api.ts';
import { fetchRegistrations, type RegistrationPage } from './registrations-api.ts';
import { StatusBubble } from './StatusBubble.tsx';

export type NotificationState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly items: readonly AdminNotification[]; readonly more?: boolean }
  | { readonly kind: 'error' }
  | { readonly kind: 'expired' };

export function bellLabel(total: number): string {
  return total <= 0 ? 'Notificaciones' : `Notificaciones, ${total} sin leer`;
}

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 focus-visible:ring-offset-white';
const ACTION_BUTTON = `inline-flex min-h-12 items-center justify-center rounded-full border border-primary bg-white px-4 text-sm font-semibold text-primary hover:bg-accent-soft ${FOCUS_RING}`;
const TONE: Readonly<Record<AdminNotification['kind'], string>> = { REGISTRATION: 'bg-orange-100 text-orange-900', DISPUTE: 'bg-rose-100 text-rose-900' };

function ItemRow({ item, unread, nowMs, onOpen }: { readonly item: AdminNotification; readonly unread: boolean; readonly nowMs: number | undefined; readonly onOpen: (item: AdminNotification) => void }): JSX.Element {
  return (
    <li className="mt-2 first:mt-0">
      <button type="button" onClick={() => onOpen(item)} className={`flex min-h-12 w-full items-center gap-3 rounded-2xl border border-black/[0.03] bg-clay/50 p-3 text-left text-sm text-text-primary hover:bg-accent-soft hover:underline ${FOCUS_RING}`}>
        <span aria-hidden="true" className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${TONE[item.kind]}`}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
            {item.kind === 'REGISTRATION' ? <path d="M4 6h16v12H4zM4 7l8 6 8-6" /> : <path d="M12 3l10 18H2zM12 10v5M12 17.5v.5" />}
          </svg>
        </span>
        <span className="min-w-0 flex-1 break-words">
          {unread ? <span className="sr-only">{'No leída. '}</span> : null}
          <span className={unread ? 'font-semibold' : 'font-normal'}>{item.text}</span>
          {item.detail === undefined ? null : <span className="block text-xs text-text-muted">{item.detail}</span>}
          <time dateTime={item.createdAt} className="block text-xs tabular-nums text-text-muted">
            {notificationTimeLabel(item.createdAt, nowMs)}
          </time>
        </span>
        <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${unread ? 'bg-primary' : ''}`} />
      </button>
    </li>
  );
}

export interface AdminNotificationPanelProps {
  readonly state: NotificationState;
  /** Claves de eventos ya leídos (persistidas más las pendientes de guardar, en memoria). */
  readonly readIds: ReadonlySet<string>;
  /** Momento actual en ms para la hora relativa; sin él, fecha corta. */
  readonly nowMs?: number;
  /** Filas visibles de «Pendientes de acción». */
  readonly visible: number;
  readonly onOpen: (item: AdminNotification) => void;
  readonly onMarkAll: () => void;
  readonly onMore: () => void;
  readonly onRetry: () => void;
  /** Aviso de advertencia si no se pudo leer o guardar el estado leído (EDGE-021-033). */
  readonly notice?: string | undefined;
}

export function AdminNotificationPanel({ state, readIds, nowMs, visible, onOpen, onMarkAll, onMore, onRetry, notice }: AdminNotificationPanelProps): JSX.Element {
  const items = state.kind === 'ready' ? state.items : [];
  const unread = unreadCount(items, readIds);
  return (
    <div
      role="dialog"
      aria-label="Notificaciones de administración"
      className="absolute right-0 top-14 z-40 max-h-[min(32rem,80vh)] w-[min(384px,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-[2rem] border border-border-strong bg-white p-3 text-text-primary shadow-glass sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-primary">Notificaciones</h2>
        {unread > 0 ? (
          <button type="button" onClick={onMarkAll} className={ACTION_BUTTON}>
            Marcar todo como leído
          </button>
        ) : null}
      </div>
      {notice === undefined ? null : (
        <div className="mt-3">
          <StatusBubble variant="warning">{notice}</StatusBubble>
        </div>
      )}
      {state.kind === 'loading' ? (
        <div aria-busy="true" className="mt-3 grid gap-2">
          <span className="sr-only">Cargando notificaciones</span>
          <div aria-hidden="true" className="h-14 rounded-2xl bg-slate-300/70 motion-safe:animate-pulse" />
          <div aria-hidden="true" className="h-14 rounded-2xl bg-slate-300/70 motion-safe:animate-pulse" />
        </div>
      ) : null}
      {state.kind === 'error' ? (
        <div className="mt-3 grid gap-2">
          <StatusBubble variant="error">{NOTIF_ERROR_TEXT}</StatusBubble>
          <button type="button" onClick={onRetry} className={ACTION_BUTTON}>
            Reintentar
          </button>
        </div>
      ) : null}
      {state.kind === 'expired' ? (
        <div className="mt-3">
          <StatusBubble variant="guide">{NOTIF_EXPIRED_TEXT}</StatusBubble>
        </div>
      ) : null}
      {state.kind === 'ready' && items.length === 0 ? (
        <div className="mt-3">
          <p className="text-sm font-semibold text-primary">Estás al día.</p>
          <StatusBubble variant="guide">{NOTIF_EMPTY_TEXT}</StatusBubble>
        </div>
      ) : null}
      {state.kind === 'ready' && items.length > 0 ? (
        <section className="mt-3">
          <h3 className="text-sm font-bold text-primary">Pendientes de acción</h3>
          <p className="text-xs text-text-muted">Se quitan cuando se resuelven.</p>
          <ul className="mt-1">
            {items.slice(0, visible).map((item) => (
              <ItemRow key={item.id} item={item} unread={!readIds.has(item.id)} nowMs={nowMs} onOpen={onOpen} />
            ))}
          </ul>
          {items.length > visible ? (
            <button type="button" onClick={onMore} className={`mt-1 w-full ${ACTION_BUTTON}`}>
              Ver más pendientes
            </button>
          ) : null}
          {state.more === true ? <p className="mt-2 text-xs text-text-muted">Hay más solicitudes pendientes; las ves todas en Solicitudes.</p> : null}
        </section>
      ) : null}
    </div>
  );
}

export function NotificationBell({ canSeeDisputes, onNavigate, onSessionLost }: { readonly canSeeDisputes: boolean; readonly onNavigate: (section: AdminSectionId) => void; readonly onSessionLost: () => void }): JSX.Element {
  const [state, setState] = useState<NotificationState>({ kind: 'loading' });
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set());
  const [visible, setVisible] = useState(NOTIF_PAGE_SIZE);
  const [nowMs, setNowMs] = useState<number | undefined>(undefined);
  const wrapper = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const lost = useRef(onSessionLost);
  lost.current = onSessionLost;
  const request = useRef(0);
  const pending = useRef(new Map<string, ReadEvent>()); // marcados que el servidor aún no confirmó
  const [unsaved, setUnsaved] = useState(false);
  const [readStateFailed, setReadStateFailed] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    const ticket = ++request.current;
    const [registrations, disputes, readState] = await Promise.all([fetchRegistrations(null), canSeeDisputes ? fetchQueue() : Promise.resolve(null), fetchReadState()]);
    if (ticket !== request.current) return;
    if (registrations.kind === 'SESSION_LOST' || disputes?.kind === 'SESSION_LOST' || readState.kind === 'SESSION_LOST') {
      setState({ kind: 'expired' });
      lost.current();
      return;
    }
    // Una fuente sin acceso (403) se omite; si fallan todas las que se pidieron, es un error recuperable.
    const regPage: RegistrationPage | null = registrations.kind === 'OK' ? registrations.value : null;
    const queue: readonly QueueItem[] | null = disputes !== null && disputes.kind === 'OK' ? disputes.value.items : null;
    const asked = canSeeDisputes ? 2 : 1;
    const failed = (registrations.kind === 'FAILED' ? 1 : 0) + (disputes !== null && (disputes.kind === 'FAILED' || disputes.kind === 'INVALID') ? 1 : 0);
    // Lo leído del servidor se une a la memoria (nunca la pisa); si la lectura falla, se avisa y se sigue con la memoria.
    setReadStateFailed(readState.kind !== 'OK');
    if (readState.kind === 'OK') setReadIds((current) => new Set([...current, ...readState.value]));
    if (failed === asked) setState({ kind: 'error' });
    else {
      const input = { registrations: regPage, disputes: queue };
      // nosemgrep: tests.security.sast-rules.argos-no-entropy-outside-adapters — reloj del navegador solo para la antigüedad mostrada de los avisos (sin entropía; mismo criterio que SessionExpiryNotice)
      setNowMs(Date.now());
      setState({ kind: 'ready', items: deriveAdminNotifications(input), more: hasMoreRegistrations(input) });
    }
  }, [canSeeDisputes]);

  // Al entrar (y cuando cambia el permiso de disputas): una sola lectura; sin sondeo.
  useEffect(() => {
    void load();
  }, [load]);

  // Marca de forma optimista (la memoria ya la tiene) y guarda; lo que falle queda pendiente, sigue leído en memoria y se avisa.
  const persist = useCallback(async (events: readonly ReadEvent[]): Promise<void> => {
    for (const event of events) pending.current.set(event.key, event);
    const result = await persistReadEvents([...pending.current.values()], markEventsRead);
    for (const key of result.synced) pending.current.delete(key);
    setUnsaved(pending.current.size > 0);
    if (result.sessionLost) {
      setState({ kind: 'expired' });
      lost.current();
    }
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
      button.current?.focus();
    };
    const onPointer = (event: Event): void => {
      if (wrapper.current !== null && !wrapper.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onPointer, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPointer, true);
    };
  }, [open]);

  const total = state.kind === 'ready' ? unreadCount(state.items, readIds) : 0;
  const toggle = (): void => {
    const next = !open;
    setOpen(next);
    if (next) {
      setVisible(NOTIF_PAGE_SIZE);
      void load(); // al abrir la campana se relee
    }
  };
  return (
    <span ref={wrapper} className="relative inline-flex shrink-0">
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="admin-notifications-panel"
        aria-label={bellLabel(total)}
        onClick={toggle}
        className="relative inline-flex h-12 w-12 items-center justify-center rounded-full border-2 border-white/30 bg-white/10 text-white hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-midnight"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
          <path d="M6 17h12l-1.5-2V11a4.5 4.5 0 10-9 0v4L6 17zM10 20h4" />
        </svg>
        {total > 0 ? (
          <span aria-hidden="true" className="absolute -right-2 -top-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-amber-700 bg-amber-300 px-1 text-xs font-bold leading-none tabular-nums text-slate-900">
            {total > 99 ? '99+' : total}
          </span>
        ) : null}
      </button>
      {open ? (
        <div id="admin-notifications-panel">
          <AdminNotificationPanel
            state={state}
            readIds={readIds}
            {...(nowMs === undefined ? {} : { nowMs })}
            visible={visible}
            notice={unsaved ? NOTIF_PERSIST_ERROR_TEXT : readStateFailed ? NOTIF_READSTATE_ERROR_TEXT : undefined}
            onOpen={(item) => {
              void persist(toReadEvents([item], readIds));
              setReadIds((current) => markRead(current, item.id));
              setOpen(false);
              onNavigate(item.section);
            }}
            onMarkAll={() => {
              if (state.kind !== 'ready') return;
              void persist(toReadEvents(state.items, readIds));
              setReadIds((current) => markAllRead(current, state.items));
            }}
            onMore={() => setVisible((current) => current + NOTIF_PAGE_SIZE)}
            onRetry={() => void load()}
          />
        </div>
      ) : null}
    </span>
  );
}
