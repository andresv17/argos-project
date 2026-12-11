/**
 * Sección «Solicitudes» (`/solicitudes`, 016 Bloque A, T2212; REQ-SOL16-001, REQ-SOL16-002, REQ-SOL16-003, NFR-016-001): un solo lugar para lo que espera una respuesta de la persona, en cuatro grupos con ancla
 * (`#aprobaciones`, `#co-propiedad`, `#tipi`, `#disputas`). Reutiliza los mismos endpoints y reglas de 012/008 (sin endpoint de resumen nuevo); las tarjetas viven en `SolicitudCards.tsx`.
 * Diseño: `.specify/memory/audits/sati-016-bloqueA-2026-11-30.md`. El conteo de la insignia sale de `countPendingRequests` (única fuente) y se refresca tras cada acción con `refresh()` del marco.
 *
 * Foco (WCAG 2.4.3): con un hash válido el foco va al encabezado del grupo; tras la carga se repite UNA vez el desplazamiento si el foco sigue ahí; tras actuar pasa al encabezado del mismo grupo. Se lee
 * `document.activeElement`; no hay listeners de `focus`/`visibilitychange`/`pageshow` (INV-AUTH2-002).
 *
 * @implements REQ-SOL16-001, REQ-SOL16-002, REQ-SOL16-003, INV-NOT16-001, INV-AUTH2-002, NFR-016-001, SC-016-001, SC-016-002, EDGE-011-016
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '../components/Field.tsx';
import { BackLink } from '../components/BackNav.tsx';
import { InfoTip } from '../components/InfoTip.tsx';
import { Icon, type IconName } from '../components/icons.tsx';
import { ChipRequestRows, CoOwnerInvitationRow, OwnerRequestRow, TipiInvitationRows } from '../components/SolicitudCards.tsx';
import { createChipApi, type ChipApi, type ChipRequestView } from '../chip-api.ts';
import {
  CoOwnershipApiError,
  createCoOwnershipApi,
  ownershipProblemMessage,
  type CoOwnerInvitationView,
  type CoOwnershipApi,
  type OwnerRequestItem,
} from '../co-ownership-api.ts';
import { ApiProblem, CSRF_PARAMS, catalogProblem, problemMessage, unwrap } from '../api.ts';
import { householdLimitReached } from '../household-limit.ts';
import { useSession } from '../session.tsx';
import { countPendingRequests, OPEN_OWNER_REQUEST_STATUSES, type Schemas } from '../view-model.ts';
import { usePendingRequests } from './AppShell.tsx';
import { HERO_BUBBLE, HERO_TITLE, PortalHero } from '../components/PortalHero.tsx';
import { StatusBubble } from '../components/StatusBubble.tsx';
import { HOUSEHOLD_PHRASE as HP } from '../terms.ts';

type InvitationView = Schemas['InvitationView'];

const SOLICITUD_GROUP_IDS = ['aprobaciones', 'co-propiedad', 'tipi', 'disputas'] as const;
export type SolicitudGroupId = (typeof SOLICITUD_GROUP_IDS)[number];

/** Estado de carga independiente de cada grupo: la página no se tumba por una lista que falla. */
export type GroupState<T> = { readonly kind: 'loading' } | { readonly kind: 'error' } | { readonly kind: 'ready'; readonly items: readonly T[] };

const GROUP_TITLE: Readonly<Record<SolicitudGroupId, string>> = {
  aprobaciones: 'Aprobaciones y solicitudes de propiedad',
  'co-propiedad': 'Invitaciones de co-propiedad recibidas',
  tipi: `Invitaciones de ${HP.s} recibidas`,
  disputas: 'Reclamaciones y disputas',
};
const GROUP_SUBTITLE: Readonly<Record<SolicitudGroupId, string>> = {
  aprobaciones: 'Solicitudes para transferir o asignar propietarios',
  'co-propiedad': 'Invitaciones para compartir el cuidado',
  tipi: `Invitaciones para unirte a ${HP.una} de otra persona`,
  disputas: 'Casos abiertos de microchips o propiedad',
};
const GROUP_ICON: Readonly<Record<SolicitudGroupId, { readonly icon: IconName; readonly tone: string }>> = {
  aprobaciones: { icon: 'key', tone: 'bg-orange-100 text-orange-900' },
  'co-propiedad': { icon: 'users', tone: 'bg-blue-100 text-blue-900' },
  tipi: { icon: 'tent', tone: 'bg-emerald-100 text-emerald-900' },
  disputas: { icon: 'alert-triangle', tone: 'bg-red-100 text-red-900' },
};
const GROUP_NOUN: Readonly<Record<SolicitudGroupId, string>> = {
  aprobaciones: 'las aprobaciones',
  'co-propiedad': 'las invitaciones de co-propiedad',
  tipi: `las invitaciones de ${HP.s}`,
  disputas: 'las reclamaciones y disputas',
};
const GROUP_EMPTY: Readonly<Record<SolicitudGroupId, string>> = {
  aprobaciones: 'No tienes aprobaciones ni solicitudes de propiedad pendientes.',
  'co-propiedad': 'No tienes invitaciones de co-propiedad pendientes.',
  tipi: `No tienes invitaciones de ${HP.s} pendientes.`,
  disputas: 'No tienes reclamaciones ni disputas de microchip.',
};

/**
 * 020 (T2792, REQ-LOC20-001): explicación breve de cada tipo de solicitud (un `InfoTip` por grupo). Textos redactados por `/keymaker` a partir del inbox y de los textos de cada tarjeta; Neo/`/sati` pueden ajustarlos
 * (viven solo aquí).
 */
export const GROUP_TIP: Readonly<Record<SolicitudGroupId, string>> = {
  aprobaciones: 'Pedidos para cambiar el propietario de una mascota. Nada cambia hasta que quien debe responder lo aprueba; si se rechaza o se cancela, la mascota queda como estaba.',
  'co-propiedad': 'Alguien te invita a ser también propietario de una mascota. Si aceptas, comparten su cuidado y las decisiones sobre ella; si rechazas, no cambia nada.',
  tipi: `${HP.Una} es un hogar compartido donde varias personas cuidan las mismas mascotas. Aquí ves las invitaciones para unirte a una; al aceptar, verás las mascotas que te asignen según tu rol.`,
  disputas: 'Casos que se abren cuando dos personas reclaman el mismo microchip o la propiedad de una mascota. Aquí ves el estado de cada caso y, si te lo piden, respondes.',
};

const LINK_CLASS = 'inline-flex min-h-12 items-center text-sm font-semibold text-primary underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';

function EmptyLink({ id }: { readonly id: SolicitudGroupId }): JSX.Element | null {
  if (id === 'disputas') return null;
  return id === 'tipi' ? (
    <Link to="/households" className={LINK_CLASS}>
      Ver mis {HP.p}
    </Link>
  ) : (
    <Link to="/" className={LINK_CLASS}>
      Ver mis mascotas
    </Link>
  );
}

function Group<T>({ id, state, actionError, onRetry, children }: {
  readonly id: SolicitudGroupId;
  readonly state: GroupState<T>;
  readonly actionError: string | null;
  readonly onRetry: (group: SolicitudGroupId) => void;
  readonly children: (items: readonly T[]) => ReactNode;
}): JSX.Element {
  const loading = state.kind === 'loading';
  return (
    <section id={id} aria-labelledby={`${id}-title`} {...(loading ? { 'aria-busy': true } : {})} className="grid min-w-0 scroll-mt-6 content-start gap-6 rounded-[2rem] border border-black/5 bg-white p-6 sm:p-8">
      <div className="flex min-w-0 items-center gap-4">
        <span aria-hidden="true" className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${GROUP_ICON[id].tone}`}>
          <Icon name={GROUP_ICON[id].icon} className="h-6 w-6" />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 id={`${id}-title`} tabIndex={-1} className="min-w-0 scroll-mt-6 break-words font-display text-xl text-midnight focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
              {GROUP_TITLE[id]}
            </h2>
            <InfoTip id={`solicitudes-tip-${id}`} label={GROUP_TITLE[id]}>
              {GROUP_TIP[id]}
            </InfoTip>
          </div>
          <p className="text-sm text-midnight/70">{GROUP_SUBTITLE[id]}</p>
        </div>
      </div>
      {actionError === null ? null : (
        <StatusBubble variant="error">
          {actionError}
        </StatusBubble>
      )}
      {state.kind === 'loading' ? <p className="text-sm text-slate-700">Cargando…</p> : null}
      {state.kind === 'error' ? (
        <>
          <StatusBubble variant="error">
            {`No pudimos cargar ${GROUP_NOUN[id]}. Tus datos siguen intactos.`}
          </StatusBubble>
          <div>
            <Button variant="secondary" onClick={() => onRetry(id)}>
              Reintentar
            </Button>
          </div>
        </>
      ) : null}
      {state.kind === 'ready' && state.items.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-black/10 bg-clay/50 px-6 py-8 text-center">
          <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-emerald-700">
            <Icon name="check-circle" className="h-6 w-6" />
          </span>
          <p className="max-w-xs text-sm text-midnight/70">{GROUP_EMPTY[id]}</p>
          <EmptyLink id={id} />
        </div>
      ) : null}
      {state.kind === 'ready' && state.items.length > 0 ? children(state.items) : null}
    </section>
  );
}

export interface SolicitudesViewProps {
  readonly aprobaciones: GroupState<OwnerRequestItem>;
  readonly coPropiedad: GroupState<CoOwnerInvitationView>;
  readonly tipi: GroupState<InvitationView>;
  readonly disputas: GroupState<ChipRequestView>;
  /** El usuario ya alcanzó el tope de Tipis: «Aceptar» de Tipi se deshabilita con aviso (REQ-HOG11-004). */
  readonly atLimit: boolean;
  /** Pendientes de la persona según `countPendingRequests` (la misma función de la insignia del marco); solo elige el texto guía. */
  readonly pendingCount: number;
  readonly busy: boolean;
  /** Resultado de la última acción, para la única región `role="status"` de la página. */
  readonly notice: string | null;
  readonly actionError: { readonly group: SolicitudGroupId; readonly message: string } | null;
  readonly limitNoticeRef?: RefObject<HTMLParagraphElement>;
  readonly onApprove: (requestId: string) => void;
  readonly onReject: (requestId: string) => void;
  readonly onCancelRequest: (requestId: string) => void;
  readonly onCoAccept: (coOwnerId: string) => void;
  readonly onCoDecline: (coOwnerId: string) => void;
  readonly onTipiAccept: (householdId: string) => void;
  readonly onTipiDecline: (householdId: string) => void;
  readonly onRetry: (group: SolicitudGroupId) => void;
}

/** Presentación pura de los cuatro grupos (render estático en las pruebas); los datos y acciones llegan por props. */
export function SolicitudesView(props: SolicitudesViewProps): JSX.Element {
  const { aprobaciones, coPropiedad, tipi, disputas } = props;
  const allEmpty = [aprobaciones, coPropiedad, tipi, disputas].every((g) => g.kind === 'ready' && g.items.length === 0);
  const heroDescription = allEmpty
    ? 'No tienes solicitudes pendientes. Cuando alguien te invite o necesite tu aprobación, lo verás aquí.'
    : props.pendingCount > 0
      ? 'Invitaciones y aprobaciones que esperan tu respuesta.'
      : 'No tienes nada pendiente de tu respuesta. Abajo puedes seguir el estado de tus solicitudes.';
  const errorOf = (id: SolicitudGroupId): string | null => (props.actionError?.group === id ? props.actionError.message : null);
  return (
    <div className="grid min-w-0 gap-6">
      <BackLink to="/">Volver a Mascotas</BackLink>
      <PortalHero
        heading={<h1 className={HERO_TITLE}>Solicitudes</h1>}
        bubble={
          <>
            <span className={HERO_BUBBLE}>Bandeja</span>
            <small className="text-sm text-white/70">Lo que espera tu respuesta</small>
          </>
        }
        description={heroDescription}
      />
      {allEmpty ? (
        <div>
          <Link to="/" className={LINK_CLASS}>
            Ver mis mascotas
          </Link>
        </div>
      ) : null}
      <div role="status" className="sr-only">
        {props.notice}
      </div>
      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-2">
        <Group id="aprobaciones" state={aprobaciones} actionError={errorOf('aprobaciones')} onRetry={props.onRetry}>
          {(items) => (
            <ul className="grid min-w-0 gap-2" aria-label="Solicitudes de propiedad">
              {items.map((item) => (
                <OwnerRequestRow key={item.id} item={item} busy={props.busy} onApprove={() => props.onApprove(item.id)} onReject={() => props.onReject(item.id)} onCancel={() => props.onCancelRequest(item.id)} />
              ))}
            </ul>
          )}
        </Group>
        <Group id="co-propiedad" state={coPropiedad} actionError={errorOf('co-propiedad')} onRetry={props.onRetry}>
          {(items) => (
            <ul className="grid min-w-0 gap-2" aria-label="Invitaciones de co-propiedad recibidas">
              {items.map((inv) => (
                <CoOwnerInvitationRow key={inv.coOwnerId} invitation={inv} busy={props.busy} onAccept={() => props.onCoAccept(inv.coOwnerId)} onDecline={() => props.onCoDecline(inv.coOwnerId)} />
              ))}
            </ul>
          )}
        </Group>
        <Group id="tipi" state={tipi} actionError={errorOf('tipi')} onRetry={props.onRetry}>
          {(items) => (
            <TipiInvitationRows invitations={items} atLimit={props.atLimit} busy={props.busy} {...(props.limitNoticeRef === undefined ? {} : { noticeRef: props.limitNoticeRef })} onAccept={props.onTipiAccept} onDecline={props.onTipiDecline} />
          )}
        </Group>
        <Group id="disputas" state={disputas} actionError={errorOf('disputas')} onRetry={props.onRetry}>
          {(items) => <ChipRequestRows items={items} />}
        </Group>
      </div>
    </div>
  );
}

const ownershipMessageOf = (error: unknown): string => ownershipProblemMessage(error instanceof CoOwnershipApiError ? error.code : 'ERR-INTERNAL-UNEXPECTED');
const tipiMessageOf = (error: unknown): string => problemMessage(error instanceof ApiProblem ? error.problem : catalogProblem('ERR-INTERNAL-UNEXPECTED'));

const hashGroup = (hash: string): SolicitudGroupId | null => SOLICITUD_GROUP_IDS.find((id) => id === hash.slice(1)) ?? null;
const titleOf = (id: SolicitudGroupId): HTMLElement | null => (typeof document === 'undefined' ? null : document.getElementById(`${id}-title`));

/** `/solicitudes`: carga las cuatro listas por separado y resuelve cada acción con el cliente de 012/008. @implements REQ-SOL16-001, REQ-SOL16-002 */
export function SolicitudesPage({ coApi: coApiProp, chipApi: chipApiProp }: { readonly coApi?: CoOwnershipApi; readonly chipApi?: ChipApi }): JSX.Element {
  const { api } = useSession();
  const pending = usePendingRequests();
  const location = useLocation();
  // Clientes memoizados (lección PR #101): nunca `create*Api()` como valor por defecto de props.
  const coApi = useMemo(() => coApiProp ?? createCoOwnershipApi(), [coApiProp]);
  const chipApi = useMemo(() => chipApiProp ?? createChipApi(), [chipApiProp]);
  const [aprobaciones, setAprobaciones] = useState<GroupState<OwnerRequestItem>>({ kind: 'loading' });
  const [coPropiedad, setCoPropiedad] = useState<GroupState<CoOwnerInvitationView>>({ kind: 'loading' });
  const [tipi, setTipi] = useState<GroupState<InvitationView>>({ kind: 'loading' });
  const [disputas, setDisputas] = useState<GroupState<ChipRequestView>>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{ readonly group: SolicitudGroupId; readonly message: string } | null>(null);
  const limitNoticeRef = useRef<HTMLParagraphElement>(null);
  const reanchored = useRef(false);

  // Un fallo al recargar conserva los datos ya mostrados; solo la primera carga fallida muestra el error del grupo.
  const settle = <T,>(set: (updater: (prev: GroupState<T>) => GroupState<T>) => void, load: () => Promise<readonly T[]>): Promise<void> =>
    load().then(
      (items) => set(() => ({ kind: 'ready', items })),
      () => set((prev) => (prev.kind === 'ready' ? prev : { kind: 'error' })),
    );
  const loadGroup = useCallback(
    (id: SolicitudGroupId): Promise<void> => {
      switch (id) {
        case 'aprobaciones':
          return settle(setAprobaciones, async () => (await coApi.listRequests()).filter((r) => OPEN_OWNER_REQUEST_STATUSES.includes(r.status)));
        case 'co-propiedad':
          return settle(setCoPropiedad, () => coApi.listInvitations());
        case 'tipi':
          return settle(setTipi, () => unwrap(api.GET('/invitations')));
        case 'disputas':
          return settle(setDisputas, () => chipApi.listMine());
      }
    },
    [api, coApi, chipApi],
  );
  useEffect(() => {
    for (const id of SOLICITUD_GROUP_IDS) void loadGroup(id);
  }, [loadGroup]);

  // Foco programático al grupo del hash (el BrowserRouter no enfoca anclas). `location.key` cambia en cada navegación, también con el mismo hash (activar un aviso desde el centro de notificaciones, acta §3.3).
  const hash = location.hash;
  useEffect(() => {
    const id = hashGroup(hash);
    if (id === null) return;
    const title = titleOf(id);
    title?.focus();
    title?.scrollIntoView({ block: 'start' });
  }, [hash, location.key]);
  // Reenfoque único tras la carga: las listas empujan el contenido; si la persona ya movió el foco, no se le roba.
  const settled = [aprobaciones, coPropiedad, tipi, disputas].every((g) => g.kind !== 'loading');
  useEffect(() => {
    if (!settled || reanchored.current) return;
    reanchored.current = true;
    const id = hashGroup(hash);
    if (id === null) return;
    const title = titleOf(id);
    const active = document.activeElement;
    if (title !== null && (active === title || active === document.body || active === null)) title.scrollIntoView({ block: 'start' });
  }, [settled, hash]);

  // Una acción: la fila desaparece con su botón, el foco pasa al encabezado del mismo grupo y la región status anuncia el resultado; si falla, el foco se queda en el botón.
  const act = async (group: SolicitudGroupId, work: () => Promise<unknown>, done: string, messageOf: (e: unknown) => string): Promise<void> => {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await work();
      await Promise.all(SOLICITUD_GROUP_IDS.map((id) => loadGroup(id)));
      pending.refresh();
      titleOf(group)?.focus();
      setNotice(done);
    } catch (e) {
      setActionError({ group, message: messageOf(e) });
    } finally {
      setBusy(false);
    }
  };
  const tipiPost = (path: '/invitations/{householdId}/accept' | '/invitations/{householdId}/decline', householdId: string): Promise<unknown> =>
    unwrap(api.POST(path, { params: { ...CSRF_PARAMS, path: { householdId } } }));

  // La insignia del marco y esta página comparten la misma función: lo que aquí se ve pendiente suma lo mismo que la insignia.
  const pendingCount = countPendingRequests({
    tipiInvitations: tipi.kind === 'ready' ? tipi.items : [],
    coOwnerInvitations: coPropiedad.kind === 'ready' ? coPropiedad.items : [],
    ownerRequests: aprobaciones.kind === 'ready' ? aprobaciones.items : [],
  });

  return (
    <SolicitudesView
      aprobaciones={aprobaciones}
      coPropiedad={coPropiedad}
      tipi={tipi}
      disputas={disputas}
      atLimit={householdLimitReached(pending.householdCount)}
      pendingCount={pendingCount}
      busy={busy}
      notice={notice}
      actionError={actionError}
      limitNoticeRef={limitNoticeRef}
      onApprove={(id) => void act('aprobaciones', () => coApi.approve(id), 'Solicitud aprobada.', ownershipMessageOf)}
      onReject={(id) => void act('aprobaciones', () => coApi.reject(id), 'Solicitud rechazada.', ownershipMessageOf)}
      onCancelRequest={(id) => void act('aprobaciones', () => coApi.cancelRequest(id), 'Solicitud cancelada.', ownershipMessageOf)}
      onCoAccept={(id) => void act('co-propiedad', () => coApi.acceptInvitation(id), 'Invitación aceptada.', ownershipMessageOf)}
      onCoDecline={(id) => void act('co-propiedad', () => coApi.declineInvitation(id), 'Invitación rechazada.', ownershipMessageOf)}
      onTipiAccept={(id) => void act('tipi', () => tipiPost('/invitations/{householdId}/accept', id), 'Invitación aceptada.', tipiMessageOf)}
      onTipiDecline={(id) => void act('tipi', () => tipiPost('/invitations/{householdId}/decline', id), 'Invitación rechazada.', tipiMessageOf)}
      onRetry={(id) => void loadGroup(id)}
    />
  );
}
