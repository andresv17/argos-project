/**
 * «Invitaciones enviadas» (feature 015, Bloque C, T2035, GH #88; REQ-INV15-001, REQ-INV15-002, REQ-INV15-005): lista de las invitaciones que el titular envió, en la pestaña Propietarios de la ficha y en el Tipi.
 * Cada fila muestra destinatario (`@username`), estado en texto (Pendiente, Vencida, Cancelada, Rechazada), fechas de envío y vencimiento, y un botón «Cancelar» solo si la fila es `INVITED` y el contrato dice
 * `canCancel`. Todas las filas se pintan igual: la vista solo conoce lo que entrega el contrato. El marcador «Invitación enviada por otro titular» sale de `ownerNotice` (el servidor ya enmascaró el username,
 * `C1`); la vista no compara cadenas ni deduce quién invitó. Sin sondeo: la lista se lee al montar, al cambiar `refreshKey` y tras cancelar.
 *
 * @implements REQ-INV15-001, REQ-INV15-002, REQ-INV15-005, INV-INV15-001, SC-015-008, SC-015-011
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { CoOwnershipApiError, ownershipProblemMessage, type CoOwnershipApi, type SentInvitationRow } from '../co-ownership-api.ts';
import { Button } from './Field.tsx';
import { petInitials } from '../view-model.ts';

export type SentInvitationItem = SentInvitationRow;

/** Copy de la SPA (no es dato del servidor): se pinta solo cuando `ownerNotice` no es nulo (C1). */
export const SENT_BY_OTHER_OWNER_TEXT = 'Invitación enviada por otro titular';
const STATUS_TEXT: Readonly<Record<SentInvitationItem['status'], string>> = { INVITED: 'Pendiente', EXPIRED: 'Vencida', CANCELLED: 'Cancelada', DECLINED: 'Rechazada' };
const dateOf = (iso: string): string => iso.slice(0, 10);

/** Vista presentacional de la lista (la ejercen las pruebas con `renderToStaticMarkup`). */
export function SentInvitationsView({ items, busy, onCancel, announce = '', variant = 'plain' }: {
  readonly items: readonly SentInvitationItem[];
  readonly busy: boolean;
  readonly onCancel: (item: SentInvitationItem) => void;
  /** Texto de la región live (WCAG 4.1.3); la región está montada desde el primer render. */
  readonly announce?: string;
  /** `card`: filas-mosaico (avatar, @usuario, estado como etiqueta) para la tarjeta «Invitaciones enviadas» de la ficha; `plain` es la lista del Tipi. */
  readonly variant?: 'plain' | 'card';
}): JSX.Element {
  const card = variant === 'card';
  return (
    <div className={`grid min-w-0 ${card ? 'gap-3' : 'gap-2'}`}>
      {items.length === 0 ? (
        <p className="text-sm text-slate-700">No hay invitaciones enviadas.</p>
      ) : (
        <ul className={`grid min-w-0 ${card ? 'gap-3' : 'gap-2'}`} aria-label="Invitaciones enviadas">
          {items.map((item) => card ? (
            <li key={item.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 rounded-2xl border border-white bg-white/60 p-4 shadow-sm transition hover:bg-admin-meadow sm:grid-cols-[minmax(12rem,1fr)_auto] sm:items-center sm:p-5">
              <span className="flex min-w-0 items-start gap-3">
                <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-forest text-sm font-semibold text-lime shadow-sm">
                  {item.username !== null ? petInitials(item.username.split(/[_.\-]+/).join(' ')) : '@'}
                </span>
                <span className="grid min-w-0 gap-1.5">
                  <span className="min-w-0 [overflow-wrap:anywhere] font-semibold">
                    {item.username !== null ? `@${item.username}` : null}
                    {item.ownerNotice !== null ? SENT_BY_OTHER_OWNER_TEXT : null}
                  </span>
                  <span className="flex flex-wrap gap-2">
                    <span className={item.status === 'INVITED' ? 'rounded-md border border-forest/20 bg-accent px-2 py-0.5 text-[10px] font-semibold tracking-widest text-forest' : 'rounded-md border border-slate-400 bg-white px-2 py-0.5 text-[10px] font-semibold tracking-widest text-slate-800'}>{STATUS_TEXT[item.status]}</span>
                  </span>
                  <span className="text-sm text-slate-700">{`Enviada ${dateOf(item.sentAt)} · vence ${dateOf(item.expiresAt)}`}</span>
                </span>
              </span>
              {item.status === 'INVITED' && item.canCancel ? (
                <div className="min-w-0">
                  <Button variant="secondary" size="sm" disabled={busy} ariaLabel={item.username !== null ? `Cancelar la invitación a @${item.username}` : 'Cancelar la invitación'} onClick={() => onCancel(item)}>
                    Cancelar
                  </Button>
                </div>
              ) : null}
            </li>
          ) : (
            <li key={item.id} className="grid min-w-0 gap-1 rounded-xl border border-border-strong p-3 text-sm text-slate-900">
              <p className="min-w-0 break-words">
                {item.username !== null ? <span className="font-semibold">@{item.username}</span> : null}
                {item.ownerNotice !== null ? <span className="font-semibold">{SENT_BY_OTHER_OWNER_TEXT}</span> : null}
                {' · '}
                {STATUS_TEXT[item.status]}
              </p>
              <p className="text-slate-700">{`Enviada ${dateOf(item.sentAt)} · vence ${dateOf(item.expiresAt)}`}</p>
              {item.status === 'INVITED' && item.canCancel ? (
                <div>
                  <Button variant="secondary" disabled={busy} ariaLabel={item.username !== null ? `Cancelar la invitación a @${item.username}` : 'Cancelar la invitación'} onClick={() => onCancel(item)}>
                    Cancelar
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <div role="status" aria-live="polite" className="sr-only">
        {announce}
      </div>
    </div>
  );
}

/** Fuente de la lista de un alcance (ficha de mascota o Tipi); debe venir memoizada (`useMemo`) para no relanzar la lectura en cada render. */
export interface SentInvitationsSource {
  readonly list: () => Promise<SentInvitationItem[]>;
  readonly cancel: (invitationId: string) => Promise<void>;
}

/** Fuente de la lista de co-propiedad de una mascota (lectura unificada y cancelación uniforme, `cancelSentCoOwnerInvitation`). */
export const sentPetInvitationsSource = (api: CoOwnershipApi, petId: string): SentInvitationsSource => ({
  list: () => api.listSentInvitations(petId),
  cancel: (invitationId) => api.cancelSentInvitation(petId, invitationId),
});

/** Fuente de la lista del Tipi (lectura derivada; cancelar reutiliza `DELETE /households/{id}/invitations/{invitationId}`). */
export const sentHouseholdInvitationsSource = (api: CoOwnershipApi, householdId: string): SentInvitationsSource => ({
  list: () => api.listSentHouseholdInvitations(householdId),
  cancel: (invitationId) => api.cancelHouseholdInvitation(householdId, invitationId),
});

/** Lista conectada a su fuente. `refreshKey` fuerza una lectura nueva (tras enviar una invitación); `onChanged` avisa tras cancelar (p. ej. para recontar plazas). */
export function SentInvitations({ id, title = 'Invitaciones enviadas', source, refreshKey = 0, onChanged, variant = 'plain' }: {
  readonly id: string;
  readonly variant?: 'plain' | 'card';
  readonly title?: string;
  readonly source: SentInvitationsSource;
  readonly refreshKey?: number;
  readonly onChanged?: () => void;
}): JSX.Element {
  const [items, setItems] = useState<SentInvitationItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const changedRef = useRef(onChanged);
  changedRef.current = onChanged;

  const load = useCallback(async (): Promise<void> => {
    try {
      setItems(await source.list());
      setError(null);
    } catch (failure) {
      setError(ownershipProblemMessage(failure instanceof CoOwnershipApiError ? failure.code : 'ERR-INTERNAL-UNEXPECTED'));
    }
  }, [source]);
  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const cancel = async (item: SentInvitationItem): Promise<void> => {
    setBusy(true);
    setError(null);
    setAnnounce('');
    try {
      await source.cancel(item.id);
      await load();
      // El botón pulsado desaparece con el cambio de estado: el foco pasa al encabezado estable (WCAG 2.4.3) y la región live lo anuncia (4.1.3).
      headingRef.current?.focus();
      setAnnounce('Invitación cancelada.');
      changedRef.current?.();
    } catch (failure) {
      setError(ownershipProblemMessage(failure instanceof CoOwnershipApiError ? failure.code : 'ERR-INTERNAL-UNEXPECTED'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby={`${id}-title`} className={variant === 'card' ? 'grid min-w-0 gap-4 rounded-block border border-white bg-white p-5 shadow-glass md:p-6' : 'grid min-w-0 gap-2'}>
      {variant === 'card' ? (
        <h3 id={`${id}-title`} ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
          {title}
        </h3>
      ) : (
        <h4 id={`${id}-title`} ref={headingRef} tabIndex={-1} className="text-sm font-semibold text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
          {title}
        </h4>
      )}
      <div role="alert">{error === null ? null : <p className="rounded-2xl border border-danger bg-red-50 px-4 py-3 text-sm text-red-900">{error}</p>}</div>
      {items === null ? <p className="text-sm text-slate-700">Cargando invitaciones…</p> : <SentInvitationsView items={items} busy={busy} onCancel={(item) => void cancel(item)} announce={announce} variant={variant} />}
    </section>
  );
}
