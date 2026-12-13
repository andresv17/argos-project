/**
 * Vista del titular de los contactos que dejo el lector del QR (Feature 023, Bloque G, T3656, [GH:#141]; REQ-QRC23-002, REQ-QRC23-005; prototipo T3651 `dueno.html`; `emergency-finder-contact` 0.2.0 APPROVED).
 * Lista (mas recientes primero, texto plano sin enlaces), estado «leido» COMPARTIDO por los titulares, y borrado definitivo con confirmacion en la misma tarjeta (foco en «Cancelar»; Escape cancela). Un 403 muestra
 * «sin acceso»; un 404 al actuar significa que el contacto ya no existe (se quita de la lista). Borrar NO devuelve cupo del tope diario (lo decide el servidor).
 *
 * @implements REQ-QRC23-002, REQ-QRC23-005, INV-023-005
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { StatusBubble } from './StatusBubble.tsx';
import { createFinderContactsApi, FinderContactsApiError, type FinderContactItem, type FinderContactsApi } from '../finder-contact-api.ts';
import { FINDER_OWNER_TEXTS as T } from '../finder-contact-texts.ts';

const RETENTION_MS = 45 * 86_400_000;
const dateTime = (iso: string): string => new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(Date.parse(iso));
const dateOnly = (ms: number): string => new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', year: 'numeric' }).format(ms);

type Load = { readonly kind: 'LOADING' } | { readonly kind: 'READY'; readonly items: readonly FinderContactItem[] } | { readonly kind: 'FORBIDDEN' } | { readonly kind: 'ERROR' };

function ContactCard({ item, busy, confirming, onRead, onAskDelete, onCancel, onDelete }: {
  readonly item: FinderContactItem;
  readonly busy: boolean;
  readonly confirming: boolean;
  readonly onRead: () => void;
  readonly onAskDelete: () => void;
  readonly onCancel: () => void;
  readonly onDelete: () => void;
}): JSX.Element {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
  }, [confirming]);
  const isNew = item.readAt === null;
  const note = item.note === undefined || item.note === null || item.note === '' ? T.noNote : item.note;
  return (
    <li data-testid="finder-contact-item" className={`grid gap-2 rounded-2xl border p-4 ${isNew ? 'border-midnight bg-white' : 'border-slate-200 bg-slate-50'}`}>
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="min-w-0 break-words font-display text-base text-forest">{item.displayName}</h4>
        <span className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
          <span data-testid="finder-contact-badge" className={`rounded-full border px-3 py-0.5 font-semibold ${isNew ? 'border-midnight bg-midnight text-white' : 'border-slate-200 bg-accent-soft text-forest'}`}>
            {isNew ? T.badgeNew : T.badgeRead}
          </span>
          <time dateTime={item.createdAt}>{dateTime(item.createdAt)}</time>
        </span>
      </header>
      <dl className="grid gap-1 text-sm">
        <div>
          <dt className="font-semibold text-slate-700">{T.contact}</dt>
          <dd className="whitespace-pre-wrap break-words text-slate-900 [overflow-wrap:anywhere]">{item.contact}</dd>
        </div>
        <div>
          <dt className="font-semibold text-slate-700">{T.note}</dt>
          <dd className="whitespace-pre-wrap break-words text-slate-900 [overflow-wrap:anywhere]">{note}</dd>
        </div>
      </dl>
      <p className="text-xs text-slate-700">{T.purges(dateOnly(Date.parse(item.createdAt) + RETENTION_MS))}</p>
      {confirming ? (
        <div
          role="alertdialog"
          aria-labelledby={`fc-confirm-title-${item.id}`}
          aria-describedby={`fc-confirm-body-${item.id}`}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onCancel();
          }}
          className="grid gap-2 rounded-2xl border border-red-800 bg-white p-3 text-red-950"
        >
          <h4 id={`fc-confirm-title-${item.id}`} className="font-display text-base">
            {T.confirmTitle}
          </h4>
          <p id={`fc-confirm-body-${item.id}`} className="text-sm">
            {T.confirmBody}
          </p>
          <div className="flex flex-wrap gap-2">
            <button ref={cancelRef} type="button" onClick={onCancel} className="min-h-[44px] rounded-full border border-slate-500 bg-white px-4 text-sm font-semibold text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2">
              {T.confirmCancel}
            </button>
            <button type="button" disabled={busy} onClick={onDelete} className="min-h-[44px] rounded-full bg-red-800 px-4 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 disabled:opacity-60">
              {T.confirmYes}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {isNew ? (
            <button type="button" disabled={busy} onClick={onRead} className="min-h-[44px] rounded-full border border-slate-500 bg-white px-4 text-sm font-semibold text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 disabled:opacity-60">
              {T.markRead}
            </button>
          ) : null}
          <button type="button" disabled={busy} onClick={onAskDelete} className="min-h-[44px] rounded-full border border-red-800 bg-white px-4 text-sm font-semibold text-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 disabled:opacity-60">
            {T.remove}
          </button>
        </div>
      )}
    </li>
  );
}

export function FinderContactsPanel({ petId, petName, api, scrollSignal = null }: { readonly petId: string; readonly petName: string; readonly api?: FinderContactsApi; readonly scrollSignal?: string | null }): JSX.Element {
  const client = useRef<FinderContactsApi>(api ?? createFinderContactsApi());
  const sectionRef = useRef<HTMLElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const reanchored = useRef(false);
  const [load, setLoad] = useState<Load>({ kind: 'LOADING' });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setLoad({ kind: 'READY', items: await client.current.list(petId) });
    } catch (e) {
      setLoad(e instanceof FinderContactsApiError && e.status === 403 ? { kind: 'FORBIDDEN' } : { kind: 'ERROR' });
    }
  }, [petId]);
  useEffect(() => {
    setLoad({ kind: 'LOADING' });
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (scrollSignal === null) return;
    reanchored.current = false;
    titleRef.current?.focus({ preventScroll: true });
    sectionRef.current?.scrollIntoView?.({ block: 'start' });
  }, [scrollSignal]);

  useEffect(() => {
    if (scrollSignal === null || load.kind === 'LOADING' || reanchored.current) return;
    reanchored.current = true;
    titleRef.current?.focus({ preventScroll: true });
    sectionRef.current?.scrollIntoView?.({ block: 'start' });
  }, [scrollSignal, load.kind]);

  const act = async (id: string, run: () => Promise<void>): Promise<void> => {
    setBusyId(id);
    setError(null);
    try {
      await run();
    } catch (e) {
      if (e instanceof FinderContactsApiError && e.status === 404) {
        setError(T.gone);
        await refresh();
      } else setError(T.actionError);
    } finally {
      setBusyId(null);
      setConfirmId(null);
    }
  };

  const items = load.kind === 'READY' ? load.items : [];
  const unread = items.filter((i) => i.readAt === null).length;
  return (
    <section id="contactos-qr" ref={sectionRef} aria-labelledby="finder-contacts-title" data-testid="finder-contacts-panel" className="grid scroll-mt-6 gap-3 rounded-block border border-white bg-white p-5 shadow-glass lg:scroll-mt-24">
      <h3 id="finder-contacts-title" ref={titleRef} tabIndex={-1} className="font-display text-xl text-forest focus:outline-none">
        {T.title}
      </h3>
      {load.kind === 'LOADING' ? <p aria-live="polite">{T.loading}</p> : null}
      {load.kind === 'ERROR' ? <StatusBubble variant="error">{T.loadError}</StatusBubble> : null}
      {load.kind === 'FORBIDDEN' ? (
        <div className="grid gap-1 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <h4 className="font-display text-base">{T.forbiddenTitle}</h4>
          <p className="text-sm">{T.forbiddenBody}</p>
        </div>
      ) : null}
      {load.kind === 'READY' && items.length === 0 ? (
        <div className="grid gap-1 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <h4 className="font-display text-base">{T.emptyTitle}</h4>
          <p className="text-sm">{T.emptyBody(petName)}</p>
        </div>
      ) : null}
      {load.kind === 'READY' && items.length > 0 ? (
        <>
          <div aria-live="polite" className="rounded-2xl border border-slate-200 bg-accent-soft p-3">
            {unread > 0 ? <h4 className="font-display text-base text-forest">{T.newCount(unread)}</h4> : null}
            <p className="text-sm text-slate-800">{T.intro(petName)}</p>
          </div>
          <ul className="grid gap-3">
            {items.map((item) => (
              <ContactCard
                key={item.id}
                item={item}
                busy={busyId === item.id}
                confirming={confirmId === item.id}
                onRead={() =>
                  void act(item.id, async () => {
                    const done = await client.current.markRead(petId, item.id);
                    setLoad((prev) => (prev.kind === 'READY' ? { kind: 'READY', items: prev.items.map((i) => (i.id === item.id ? { ...i, readAt: done.readAt } : i)) } : prev));
                  })
                }
                onAskDelete={() => setConfirmId(item.id)}
                onCancel={() => setConfirmId(null)}
                onDelete={() =>
                  void act(item.id, async () => {
                    await client.current.remove(petId, item.id);
                    setLoad((prev) => (prev.kind === 'READY' ? { kind: 'READY', items: prev.items.filter((i) => i.id !== item.id) } : prev));
                  })
                }
              />
            ))}
          </ul>
        </>
      ) : null}
      {error === null ? null : <StatusBubble variant="error">{error}</StatusBubble>}
    </section>
  );
}
