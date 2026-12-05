/**
 * Campana del centro de notificaciones de /admin (021, T3043; GH:#139; REQ-ADM21-003, INV-021-005, EDGE-021-018, DD-21-09). Reutiliza el patrón visual de `NotificationCenter` del portal web
 * (botón con contador, panel con filas de 56 px) sin importar de `web/` (guarda T1235). Los datos salen SOLO de los clientes admin ya existentes (`fetchRegistrations`, `fetchQueue`: `/api/admin/*`
 * con la cookie `argos_admin_session`); se cargan al entrar y al abrir la campana, sin sondeo ni temporizadores ni almacenamiento. El contador es de pendientes derivados, no de «no leídas».
 * `Esc` cierra y devuelve el foco a la campana; un clic fuera también cierra.
 *
 * @implements REQ-ADM21-003, INV-021-005, EDGE-021-018
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AdminSectionId } from './admin-sections.ts';
import { NOTIF_EMPTY_TEXT, NOTIF_ERROR_TEXT, NOTIF_EXPIRED_TEXT, deriveAdminNotifications, notificationTotal, type AdminNotification } from './admin-notifications.ts';
import { fetchQueue, type QueueItem } from './disputes-api.ts';
import { fetchRegistrations, type RegistrationPage } from './registrations-api.ts';
import { StatusBubble } from './StatusBubble.tsx';

export type NotificationState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly items: readonly AdminNotification[] }
  | { readonly kind: 'error' }
  | { readonly kind: 'expired' };

export function bellLabel(total: number): string {
  return total <= 0 ? 'Notificaciones' : `Notificaciones, ${total} ${total === 1 ? 'pendiente' : 'pendientes'}`;
}

export function AdminNotificationPanel({ state, onOpen, onRetry }: { readonly state: NotificationState; readonly onOpen: (section: AdminSectionId) => void; readonly onRetry: () => void }): JSX.Element {
  return (
    <div role="dialog" aria-label="Notificaciones de administración" className="absolute right-0 top-14 z-40 w-[min(380px,calc(100vw-3rem))] rounded-2xl border-2 border-forest bg-white p-3 text-text-primary shadow-2xl">
      <h2 className="mb-2 font-sans text-base font-semibold">Notificaciones</h2>
      {state.kind === 'loading' ? (
        <div aria-busy="true" className="grid gap-2">
          <span className="sr-only">Cargando notificaciones</span>
          <div aria-hidden="true" className="h-14 rounded-2xl bg-slate-300/70 motion-safe:animate-pulse" />
          <div aria-hidden="true" className="h-14 rounded-2xl bg-slate-300/70 motion-safe:animate-pulse" />
        </div>
      ) : null}
      {state.kind === 'error' ? (
        <div className="grid gap-2">
          <StatusBubble variant="error">{NOTIF_ERROR_TEXT}</StatusBubble>
          <button type="button" onClick={onRetry} className="inline-flex min-h-12 items-center justify-center rounded-full bg-midnight px-5 text-sm font-semibold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2">
            Reintentar
          </button>
        </div>
      ) : null}
      {state.kind === 'expired' ? <StatusBubble variant="guide">{NOTIF_EXPIRED_TEXT}</StatusBubble> : null}
      {state.kind === 'ready' && state.items.length === 0 ? <StatusBubble variant="guide">{NOTIF_EMPTY_TEXT}</StatusBubble> : null}
      {state.kind === 'ready' && state.items.length > 0 ? (
        <ul className="grid gap-2">
          {state.items.map((item) => (
            <li key={item.kind}>
              <button
                type="button"
                onClick={() => onOpen(item.section)}
                className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-clay p-3 text-left hover:bg-accent-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
              >
                <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-forest">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
                    {item.kind === 'REGISTRATIONS' ? <path d="M4 6h16v12H4zM4 7l8 6 8-6" /> : <path d="M12 3l10 18H2zM12 10v5M12 17.5v.5" />}
                  </svg>
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{item.text}</span>
                  <span className="block text-xs text-text-muted">{item.detail === undefined ? 'Solicitudes' : `Solicitudes · ${item.detail}`}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function NotificationBell({ canSeeDisputes, onNavigate, onSessionLost }: { readonly canSeeDisputes: boolean; readonly onNavigate: (section: AdminSectionId) => void; readonly onSessionLost: () => void }): JSX.Element {
  const [state, setState] = useState<NotificationState>({ kind: 'loading' });
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const lost = useRef(onSessionLost);
  lost.current = onSessionLost;
  const request = useRef(0);

  const load = useCallback(async (): Promise<void> => {
    const ticket = ++request.current;
    const [registrations, disputes] = await Promise.all([fetchRegistrations(null), canSeeDisputes ? fetchQueue() : Promise.resolve(null)]);
    if (ticket !== request.current) return;
    if (registrations.kind === 'SESSION_LOST' || disputes?.kind === 'SESSION_LOST') {
      setState({ kind: 'expired' });
      lost.current();
      return;
    }
    // Una fuente sin acceso (403) se omite; si fallan todas las que se pidieron, es un error recuperable.
    const regPage: RegistrationPage | null = registrations.kind === 'OK' ? registrations.value : null;
    const queue: readonly QueueItem[] | null = disputes !== null && disputes.kind === 'OK' ? disputes.value.items : null;
    const asked = canSeeDisputes ? 2 : 1;
    const failed = (registrations.kind === 'FAILED' ? 1 : 0) + (disputes !== null && (disputes.kind === 'FAILED' || disputes.kind === 'INVALID') ? 1 : 0);
    if (failed === asked) setState({ kind: 'error' });
    else setState({ kind: 'ready', items: deriveAdminNotifications({ registrations: regPage, disputes: queue }) });
  }, [canSeeDisputes]);

  // Al entrar (y cuando cambia el permiso de disputas): una sola lectura; sin sondeo.
  useEffect(() => {
    void load();
  }, [load]);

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

  const total = state.kind === 'ready' ? notificationTotal(state.items) : 0;
  const toggle = (): void => {
    const next = !open;
    setOpen(next);
    if (next) void load(); // al abrir la campana se relee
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
          <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-midnight bg-red-700 px-1.5 text-xs font-semibold tabular-nums text-white">
            {total > 99 ? '99+' : total}
          </span>
        ) : null}
      </button>
      {open ? (
        <div id="admin-notifications-panel">
          <AdminNotificationPanel
            state={state}
            onOpen={(section) => {
              setOpen(false);
              onNavigate(section);
            }}
            onRetry={() => void load()}
          />
        </div>
      ) : null}
    </span>
  );
}
