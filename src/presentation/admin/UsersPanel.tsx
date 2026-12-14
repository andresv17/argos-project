/**
 * Gestión de usuarios de /admin (023, Bloque C, T3580, [GH:#164]; prototipo `claude/prototipos-023-usuarios/usuarios.html` firmado por Neo en T3571). Búsqueda por nombre, filtro Activos / Inactivos / Todos (sin «Pendiente»), lista paginada por
 * cursor con el conteo al final y detalle con fechas (aceptación «Anterior al flujo de aprobación» cuando no hay aprobación registrada), cuotas y, SOLO para el superadministrador, las acciones: reiniciar cuota, clave temporal (se muestra una vez),
 * revocar sesiones, desbloquear (acciones distintas) y baja con reverificación (step-up de 5 minutos y un solo uso), motivo codificado y nombre de usuario reescrito. Nunca correo, fecha de nacimiento ni edad (D23-23). El servidor autoriza cada
 * operación; ocultar acciones por rol es comodidad.
 *
 * 024 (Bloque B, #179; prototipo `claude/prototipos-024-bloque-b/` aprobado por Neo): lista acumulativa «Cargar más» (20 por pulsación, solo el último cursor, «Mostrando N de TOTAL»), columna «Última vez activo» solo para
 * SUPER_ADMIN y OPERATOR («Sin dato» si nula), historial de reinicios de cuota en el detalle con «Cargar más» y copy real de «Revocar sesiones».
 *
 * @implements REQ-USR24-001, REQ-USR24-002, REQ-USR24-004, REQ-USR24-007, REQ-USR24-009, REQ-USR23-001, REQ-USR23-002, REQ-USR23-003, REQ-USR23-007, REQ-USR23-008, REQ-USR23-009, REQ-USR23-010, REQ-USR23-011, NFR-023-004
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SelfView } from './administrators-view.ts';
import { StatusBubble } from './StatusBubble.tsx';
import {
  deactivateUser,
  fetchQuotaResets,
  fetchUser,
  fetchUsers,
  issueTemporaryPassword,
  requestDeactivationGrant,
  resetQuota,
  revokeSessions,
  unlockAccount,
  type DeactivationReason,
  type QuotaFeature,
  type QuotaResetItem,
  type StatusFilter,
  type UserItem,
  type UsersOutcome,
} from './users-api.ts';
import {
  ACCOUNT_GONE,
  ACTION_FAILED,
  BAJA_TRANSFER,
  HISTORY_EMPTY,
  HISTORY_FAILED,
  HISTORY_HELP,
  HISTORY_INACTIVE,
  HISTORY_TITLE,
  LAST_ACTIVE_LABEL,
  LAST_SUPER_ADMIN,
  REVOKE_CONFIRM_BODY,
  REVOKE_HELP,
  CHANNEL_LABEL,
  FEATURE_LABEL,
  FILTER_OPTIONS,
  GOOGLE_ONLY,
  INACTIVE_NOTICE,
  LIST_EMPTY,
  LOAD_FAILED,
  NOT_LOCKED,
  RATE_LIMITED,
  READ_ONLY_NOTICE,
  REASON_OPTIONS,
  STATUS_LABEL,
  STEP_UP_FAILED,
  USERNAME_MISMATCH,
  acceptedText,
  countText,
  deactivatedDone,
  deletionReasonText,
  formatInstant,
  formatDay,
  historyCountText,
  lastActiveText,
  mergeUnique,
  quotaResetDone,
  quotaText,
  sessionsRevokedDone,
  summaryLine,
  unlockedDone,
} from './users-view.ts';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const BUTTON = `inline-flex min-h-12 w-full items-center justify-center rounded-full border px-5 text-sm font-semibold sm:w-auto ${FOCUS_RING}`;
const PRIMARY = `${BUTTON} border-midnight bg-midnight text-cream shadow-sm hover:bg-forest`;
const OUTLINE = `${BUTTON} border-midnight bg-white text-midnight hover:bg-admin-meadow`;
const DANGER = `${BUTTON} border-danger bg-danger text-white hover:bg-red-800`;
const DANGER_OUTLINE = `${BUTTON} border-danger bg-white text-danger hover:bg-slate-50`;
const FIELD = `mt-1 min-h-12 w-full rounded-xl border border-slate-400 bg-white px-3 text-base ${FOCUS_RING}`;

type ListState = 'loading' | 'ready' | 'error';
type Panel = null | `q-${QuotaFeature}` | 'pw' | 'rev' | 'unl' | 'baja';

interface Notice {
  readonly kind: 'ok' | 'error';
  readonly text: string;
}

export function UsersPanel({ self, onSessionLost: onSessionLostProp }: { readonly self: SelfView | null; readonly onSessionLost: () => void }): JSX.Element {
  const lostRef = useRef(onSessionLostProp);
  lostRef.current = onSessionLostProp;
  const onSessionLost = useCallback((): void => lostRef.current(), []);
  const canAct = self !== null && self.role === 'SUPER_ADMIN';
  const canSeeActivity = self !== null && (self.role === 'SUPER_ADMIN' || self.role === 'OPERATOR');
  const [query, setQuery] = useState('');
  const [applied, setApplied] = useState('');
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [items, setItems] = useState<readonly UserItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [listState, setListState] = useState<ListState>('loading');
  const [moreBusy, setMoreBusy] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const generation = useRef(0);

  // Búsqueda con pausa breve: una consulta por pausa, la más reciente gana.
  useEffect(() => {
    const timer = setTimeout(() => setApplied(query), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const loadFirstPage = useCallback(async (): Promise<void> => {
    const mine = (generation.current += 1);
    setListState('loading');
    const result = await fetchUsers({ q: applied, status, cursor: null });
    if (mine !== generation.current) return;
    if (result.kind === 'OK') {
      setItems(result.value.items);
      setNextCursor(result.value.nextCursor);
      setTotal(result.value.total);
      setListState('ready');
    } else if (result.kind === 'SESSION_LOST') onSessionLost();
    else setListState('error');
  }, [applied, status, onSessionLost]);

  useEffect(() => {
    void loadFirstPage();
  }, [loadFirstPage]);

  const loadMore = async (): Promise<void> => {
    if (moreBusy || nextCursor === null) return;
    setMoreBusy(true);
    setMoreError(false);
    const result = await fetchUsers({ q: applied, status, cursor: nextCursor });
    setMoreBusy(false);
    if (result.kind === 'OK') {
      setItems((current) => mergeUnique(current, result.value.items, (item) => item.userRef));
      setNextCursor(result.value.nextCursor);
      setTotal(result.value.total);
    } else if (result.kind === 'SESSION_LOST') onSessionLost();
    else setMoreError(true);
  };

  const current = items.find((item) => item.userRef === selected) ?? null;
  const replace = (next: UserItem): void => setItems((list) => list.map((item) => (item.userRef === next.userRef ? next : item)));

  return (
    <section aria-labelledby="users-heading" className="mt-6 max-w-3xl lg:max-w-none rounded-3xl border border-hairline bg-white p-6 shadow-sm md:p-8">
      <h2 id="users-heading" tabIndex={-1} className="break-words font-display text-3xl text-midnight focus:outline-none">
        Gestión de usuarios
      </h2>
      <div className="mt-4 grid min-w-0 gap-6 lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] lg:items-start">
        <div className="min-w-0 rounded-2xl border border-slate-100 bg-slate-50 p-4">
          <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
            <div className="min-w-0">
              <label htmlFor="users-q" className="block text-base font-semibold text-text-primary">
                Buscar por nombre de usuario
              </label>
              <input id="users-q" type="search" autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} className={FIELD} />
            </div>
            <div className="min-w-0">
              <label htmlFor="users-status" className="block text-base font-semibold text-text-primary">
                Estado
              </label>
              <select id="users-status" value={status} onChange={(event) => setStatus(event.target.value as StatusFilter)} className={FIELD}>
                {FILTER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-3" aria-busy={listState === 'loading' ? 'true' : undefined}>
            {listState === 'loading' ? <p className="text-base text-text-primary">Cargando usuarios…</p> : null}
            {listState === 'error' ? (
              <div className="grid gap-3">
                <StatusBubble variant="error">{LOAD_FAILED}</StatusBubble>
                <button type="button" className={OUTLINE} onClick={() => void loadFirstPage()}>
                  Reintentar
                </button>
              </div>
            ) : null}
            {listState === 'ready' && items.length === 0 ? <StatusBubble variant="guide">{LIST_EMPTY}</StatusBubble> : null}
            {listState === 'ready' && items.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-0 border-collapse text-left" aria-label={`Usuarios, ${items.length} de ${total} cargados`}>
                  <thead>
                    <tr className="text-sm text-text-muted">
                      <th scope="col" className="py-2 pr-3 font-semibold">Usuario</th>
                      <th scope="col" className="py-2 pr-3 font-semibold">Estado</th>
                      {canSeeActivity ? (
                        <th scope="col" className="py-2 pr-3 font-semibold">
                          {LAST_ACTIVE_LABEL}
                        </th>
                      ) : null}
                      <th scope="col" className="py-2 font-semibold">
                        <span className="sr-only">Acción</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item.userRef} className="border-t border-hairline align-top">
                        <td className="min-w-0 py-3 pr-3">
                          <p className="break-words text-lg font-semibold text-midnight">{item.username}</p>
                          <p className="mt-1 text-sm text-text-muted">{summaryLine(item)}</p>
                          {item.status === 'INACTIVE' && item.deletedAt !== null && item.deletionChannel !== null ? (
                            <p className="mt-1 text-sm text-text-muted">
                              Eliminado el <time dateTime={item.deletedAt}>{formatDay(item.deletedAt)}</time> · {CHANNEL_LABEL[item.deletionChannel]}
                            </p>
                          ) : null}
                        </td>
                        <td className="py-3 pr-3">
                          <span className={`inline-flex min-h-8 items-center rounded-full px-3 text-sm font-semibold ${item.status === 'ACTIVE' ? 'bg-pastel-mint text-primary' : 'bg-slate-200 text-slate-800'}`}>{STATUS_LABEL[item.status]}</span>
                        </td>
                        {canSeeActivity ? (
                          <td className="py-3 pr-3 text-sm text-text-primary tabular-nums" data-testid="last-active-cell">
                            {lastActiveText(item.lastActiveAt)}
                          </td>
                        ) : null}
                        <td className="py-3">
                          <button
                            type="button"
                            aria-label={`Ver detalle de ${item.username}`}
                            aria-current={item.userRef === selected ? 'true' : undefined}
                            className={item.userRef === selected ? PRIMARY : OUTLINE}
                            onClick={() => {
                              setSelected(item.userRef);
                              setTimeout(() => detailRef.current?.focus(), 0);
                            }}
                          >
                            Ver detalle
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {listState === 'ready' && nextCursor !== null ? (
              <div className="mt-3 grid gap-2">
                <button type="button" aria-disabled={moreBusy ? 'true' : undefined} className={OUTLINE} onClick={() => void loadMore()}>
                  {moreBusy ? 'Cargando…' : `Cargar más usuarios (${Math.min(20, Math.max(0, total - items.length))})`}
                </button>
                {moreError ? <StatusBubble variant="error">{LOAD_FAILED}</StatusBubble> : null}
              </div>
            ) : null}
            {listState === 'ready' ? (
              <p aria-live="polite" data-testid="users-count" className="mt-3 border-t border-hairline pt-3 text-sm font-semibold text-text-primary">
                {countText(total, items.length)}
              </p>
            ) : null}
          </div>
        </div>
        <div ref={detailRef} tabIndex={-1} className="min-w-0 focus:outline-none" data-testid="user-detail">
          {current === null ? (
            <p className="rounded-2xl border border-dashed border-slate-400 p-4 text-sm text-text-muted">Elige un usuario de la lista para ver su detalle.</p>
          ) : (
            <UserDetail key={current.userRef} item={current} canAct={canAct} canSeeActivity={canSeeActivity} onSessionLost={onSessionLost} onChanged={replace} onRemoved={() => void loadFirstPage()} />
          )}
        </div>
      </div>
    </section>
  );
}

export function UserDetail({ item, canAct, canSeeActivity = false, onSessionLost, onChanged, onRemoved }: { readonly item: UserItem; readonly canAct: boolean; readonly canSeeActivity?: boolean; readonly onSessionLost: () => void; readonly onChanged: (next: UserItem) => void; readonly onRemoved: () => void }): JSX.Element {
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [temporaryPassword, setTemporaryPassword] = useState<string | null>(null);
  const [grantId, setGrantId] = useState<string | null>(null);
  const [reason, setReason] = useState<DeactivationReason | ''>('');
  const [typed, setTyped] = useState('');
  const [ack, setAck] = useState(false);
  const [errors, setErrors] = useState<{ readonly reason?: string; readonly typed?: string; readonly ack?: string }>({});
  const [blocked, setBlocked] = useState<string | null>(null);
  const [historyKey, setHistoryKey] = useState(0);
  const noticeRef = useRef<HTMLDivElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const keyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (notice !== null) noticeRef.current?.focus();
  }, [notice]);
  useEffect(() => {
    if (temporaryPassword !== null) keyRef.current?.focus();
  }, [temporaryPassword]);

  const reset = (): void => {
    setPanel(null);
    setGrantId(null);
    setReason('');
    setTyped('');
    setAck(false);
    setErrors({});
    setBlocked(null);
  };
  /** Traduce un resultado común; devuelve `true` si ya se resolvió (sesión perdida, cuenta inexistente, fallo genérico). */
  const settle = <T,>(result: UsersOutcome<T>): boolean => {
    if (result.kind === 'SESSION_LOST') {
      onSessionLost();
      return true;
    }
    if (result.kind === 'NOT_FOUND') {
      reset();
      setNotice({ kind: 'error', text: ACCOUNT_GONE });
      onRemoved();
      return true;
    }
    if (result.kind === 'FORBIDDEN' || result.kind === 'FAILED' || result.kind === 'INVALID' || result.kind === 'RATE_LIMITED') {
      setNotice({ kind: 'error', text: result.kind === 'RATE_LIMITED' ? RATE_LIMITED : ACTION_FAILED });
      return true;
    }
    return false;
  };
  const refresh = async (): Promise<void> => {
    const fresh = await fetchUser(item.userRef);
    if (fresh.kind === 'OK') onChanged(fresh.value);
  };

  const run = async (work: () => Promise<void>): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    await work();
    setBusy(false);
  };

  const doReset = (feature: QuotaFeature): Promise<void> =>
    run(async () => {
      const result = await resetQuota(item.userRef, feature);
      if (settle(result)) return;
      reset();
      setNotice({ kind: 'ok', text: quotaResetDone(feature, item.username) });
      setHistoryKey((key) => key + 1);
      await refresh();
    });
  const doPassword = (): Promise<void> =>
    run(async () => {
      const result = await issueTemporaryPassword(item.userRef);
      if (result.kind === 'CONFLICT') {
        reset();
        setNotice({ kind: 'error', text: GOOGLE_ONLY });
        return;
      }
      if (settle(result)) return;
      reset();
      if (result.kind === 'OK') setTemporaryPassword(result.value);
    });
  const doRevoke = (): Promise<void> =>
    run(async () => {
      const result = await revokeSessions(item.userRef);
      if (settle(result)) return;
      reset();
      setNotice({ kind: 'ok', text: sessionsRevokedDone(item.username) });
    });
  const doUnlock = (): Promise<void> =>
    run(async () => {
      const result = await unlockAccount(item.userRef);
      if (result.kind === 'CONFLICT') {
        reset();
        setNotice({ kind: 'error', text: NOT_LOCKED });
        return;
      }
      if (settle(result)) return;
      reset();
      onChanged({ ...item, locked: false });
      setNotice({ kind: 'ok', text: unlockedDone(item.username) });
    });
  const doVerify = (): Promise<void> =>
    run(async () => {
      const result = await requestDeactivationGrant(item.userRef);
      if (result.kind === 'FORBIDDEN') {
        setNotice({ kind: 'error', text: STEP_UP_FAILED });
        return;
      }
      if (settle(result)) return;
      if (result.kind === 'OK') setGrantId(result.value);
    });
  const doDeactivate = (): Promise<void> => {
    const next: { reason?: string; typed?: string; ack?: string } = {};
    if (reason === '') next.reason = 'Elige un motivo de la lista.';
    if (typed !== item.username) next.typed = USERNAME_MISMATCH;
    if (!ack) next.ack = 'Marca la casilla para confirmar que entiendes que no se puede deshacer.';
    setErrors(next);
    if (Object.keys(next).length > 0) setTimeout(() => summaryRef.current?.focus(), 0);
    if (Object.keys(next).length > 0 || grantId === null || reason === '') return Promise.resolve();
    return run(async () => {
      const result = await deactivateUser(item.userRef, { stepUpGrantId: grantId, confirmUsername: typed, reason });
      if (result.kind === 'CONFLICT') {
        setGrantId(null);
        setBlocked(result.code === 'ERR-USR24-LAST-SUPER-ADMIN' ? LAST_SUPER_ADMIN : ACTION_FAILED);
        return;
      }
      if (result.kind === 'FORBIDDEN') {
        setGrantId(null);
        setNotice({ kind: 'error', text: STEP_UP_FAILED });
        return;
      }
      if (result.kind === 'INVALID') {
        setErrors({ typed: USERNAME_MISMATCH });
        return;
      }
      if (settle(result)) return;
      reset();
      setNotice({ kind: 'ok', text: deactivatedDone(item.username) });
      onRemoved();
    });
  };

  const confirmBox = (id: string, title: string, body: string, okLabel: string, onOk: () => Promise<void>): JSX.Element => (
    <div role="group" aria-labelledby={`${id}-t`} className="mt-3 min-w-0 rounded-2xl border border-slate-300 bg-cream p-4">
      <p id={`${id}-t`} className="break-words text-base font-semibold text-text-primary">
        {title}
      </p>
      <p className="mt-1 text-sm text-text-primary">{body}</p>
      <div className="mt-3 grid gap-2 sm:flex sm:flex-wrap">
        <button type="button" aria-disabled={busy ? 'true' : undefined} className={PRIMARY} onClick={() => void onOk()}>
          {busy ? 'Guardando…' : okLabel}
        </button>
        <button type="button" className={OUTLINE} onClick={reset}>
          Cancelar
        </button>
      </div>
    </div>
  );

  return (
    <article aria-labelledby="user-detail-title" className="min-w-0 rounded-2xl border border-slate-100 bg-slate-50 p-4">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <h3 id="user-detail-title" className="min-w-0 break-words text-xl font-semibold text-midnight">
          {item.username}
        </h3>
        <span className={`inline-flex min-h-8 items-center rounded-full px-3 text-sm font-semibold ${item.status === 'ACTIVE' ? 'bg-pastel-mint text-primary' : 'bg-slate-200 text-slate-800'}`}>{STATUS_LABEL[item.status]}</span>
      </div>
      <dl className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="text-sm text-text-muted">Solicitud</dt>
          <dd className="text-base font-semibold text-text-primary tabular-nums">{formatInstant(item.requestedAt)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-sm text-text-muted">Aceptación</dt>
          <dd className="text-base font-semibold text-text-primary">{acceptedText(item.acceptedAt)}</dd>
        </div>
        {canSeeActivity && item.status === 'ACTIVE' ? (
          <div className="min-w-0">
            <dt className="text-sm text-text-muted">{LAST_ACTIVE_LABEL}</dt>
            <dd className="text-base font-semibold text-text-primary tabular-nums">{lastActiveText(item.lastActiveAt)}</dd>
          </div>
        ) : null}
        {item.status === 'INACTIVE' && item.deletedAt !== null ? (
          <div className="min-w-0">
            <dt className="text-sm text-text-muted">Eliminado el</dt>
            <dd className="text-base font-semibold text-text-primary tabular-nums">{formatInstant(item.deletedAt)}</dd>
          </div>
        ) : null}
        {item.status === 'INACTIVE' && item.deletionChannel !== null ? (
          <div className="min-w-0">
            <dt className="text-sm text-text-muted">Canal</dt>
            <dd className="text-base font-semibold text-text-primary">{CHANNEL_LABEL[item.deletionChannel]}</dd>
          </div>
        ) : null}
        {item.status === 'INACTIVE' ? (
          <div className="min-w-0">
            <dt className="text-sm text-text-muted">Motivo de la baja</dt>
            <dd className="text-base font-semibold text-text-primary">{deletionReasonText(item.deletionReason, item.deletionChannel)}</dd>
          </div>
        ) : null}
      </dl>
      {notice !== null ? (
        <div ref={noticeRef} tabIndex={-1} className="mt-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
          <StatusBubble variant={notice.kind === 'error' ? 'error' : 'success'}>{notice.text}</StatusBubble>
        </div>
      ) : null}
      {item.status === 'INACTIVE' ? <p className="mt-4 rounded-xl border border-dashed border-slate-400 p-3 text-sm text-text-muted">{INACTIVE_NOTICE}</p> : null}
      {item.status === 'ACTIVE' && item.quota !== null ? (
        <div role="group" aria-labelledby="user-quota-title" className="mt-5 min-w-0">
          <h4 id="user-quota-title" className="text-lg font-semibold text-midnight">
            Consumo de cuotas
          </h4>
          <ul className="mt-1 list-none p-0">
            {(Object.keys(FEATURE_LABEL) as QuotaFeature[]).map((feature) => (
              <li key={feature} className="min-w-0 border-t border-hairline py-3 first:border-t-0">
                <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                  <div className="min-w-0">
                    <p className="text-base font-semibold text-text-primary">{FEATURE_LABEL[feature]}</p>
                    <p className="text-sm text-text-muted tabular-nums">{quotaText(item.quota![feature].used, item.quota![feature].limit)}</p>
                  </div>
                  {canAct ? (
                    <button type="button" aria-label={`Reiniciar cuota de ${FEATURE_LABEL[feature]} de ${item.username}`} className={OUTLINE} onClick={() => { setNotice(null); setPanel(`q-${feature}`); }}>
                      Reiniciar
                    </button>
                  ) : null}
                </div>
                {panel === `q-${feature}`
                  ? confirmBox(`q-${feature}`, `¿Reiniciar la cuota de ${FEATURE_LABEL[feature]} de ${item.username}?`, 'El contador vuelve a 0. Queda registrado en la auditoría.', 'Sí, reiniciar', () => doReset(feature))
                  : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {canSeeActivity ? <QuotaHistory userRef={item.userRef} status={item.status} username={item.username} refreshKey={historyKey} onSessionLost={onSessionLost} /> : null}
      {item.status === 'ACTIVE' && !canAct ? <p className="mt-5 rounded-xl border border-dashed border-slate-400 p-3 text-sm text-text-muted">{READ_ONLY_NOTICE}</p> : null}
      {item.status === 'ACTIVE' && canAct ? (
        <>
          <div role="group" aria-labelledby="user-access-title" className="mt-5 min-w-0">
            <h4 id="user-access-title" className="text-lg font-semibold text-midnight">
              Acceso a la cuenta
            </h4>
            <p className="mt-1 text-sm text-text-muted">Revocar sesiones y desbloquear son acciones distintas: una no hace la otra.</p>
            <p id="user-revoke-help" className="mt-1 text-sm text-text-muted">
              {REVOKE_HELP}
            </p>
            <div className="mt-3 grid min-w-0 gap-2 sm:flex sm:flex-wrap">
              <button type="button" className={OUTLINE} onClick={() => { setNotice(null); setTemporaryPassword(null); setPanel('pw'); }}>
                Emitir clave temporal
              </button>
              <button type="button" aria-describedby="user-revoke-help" className={OUTLINE} onClick={() => { setNotice(null); setPanel('rev'); }}>
                Revocar sesiones
              </button>
              {item.locked ? (
                <button type="button" className={OUTLINE} onClick={() => { setNotice(null); setPanel('unl'); }}>
                  Desbloquear cuenta
                </button>
              ) : null}
            </div>
            {panel === 'pw' ? confirmBox('pw', `¿Emitir una clave temporal para ${item.username}?`, 'Se muestra una sola vez, aquí. Se cierran sus sesiones activas y la clave anterior deja de servir. Tú se la entregas; no se envía por correo.', 'Sí, emitir clave', doPassword) : null}
            {temporaryPassword !== null ? (
              <div ref={keyRef} tabIndex={-1} aria-labelledby="user-key-title" className="mt-3 min-w-0 rounded-2xl border-2 border-midnight bg-white p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
                <p id="user-key-title" className="text-base font-semibold text-text-primary">Clave temporal de {item.username} (se muestra una sola vez)</p>
                <p className="mt-2 break-all rounded-xl bg-cream p-3 font-mono text-lg font-semibold text-text-primary" data-testid="temporary-password">
                  {temporaryPassword}
                </p>
                <div className="mt-3 grid gap-2 sm:flex sm:flex-wrap">
                  <button type="button" className={OUTLINE} onClick={() => void navigator.clipboard?.writeText(temporaryPassword).then(() => setNotice({ kind: 'ok', text: 'Clave copiada.' }), () => setNotice({ kind: 'error', text: 'No se pudo copiar. Cópiala a mano.' }))}>
                    Copiar clave
                  </button>
                  <button type="button" className={PRIMARY} onClick={() => { setTemporaryPassword(null); setNotice({ kind: 'ok', text: 'Clave oculta. Ya no se puede volver a ver.' }); }}>
                    Ocultar clave
                  </button>
                </div>
              </div>
            ) : null}
            {panel === 'rev' ? confirmBox('rev', `¿Revocar las sesiones de ${item.username}?`, REVOKE_CONFIRM_BODY, 'Sí, revocar sesiones', doRevoke) : null}
            {panel === 'unl' ? confirmBox('unl', `¿Desbloquear la cuenta de ${item.username}?`, 'Se borran los intentos fallidos y la persona puede volver a entrar. No cierra sesiones. Queda en la auditoría.', 'Sí, desbloquear', doUnlock) : null}
          </div>
          <div role="group" aria-labelledby="user-risk-title" className="mt-5 min-w-0 rounded-2xl border-2 border-danger p-3">
            <h4 id="user-risk-title" className="text-lg font-semibold text-danger">
              Zona de riesgo: dar de baja
            </h4>
            <p className="mt-1 text-sm text-text-muted">Elimina la cuenta con sus datos. {BAJA_TRANSFER} Queda un registro mínimo 36 meses y el nombre de usuario reservado 30 días. No se puede deshacer.</p>
            {panel !== 'baja' ? (
              <div className="mt-3">
                <button type="button" className={DANGER_OUTLINE} onClick={() => { setNotice(null); setPanel('baja'); }}>
                  Dar de baja
                </button>
              </div>
            ) : (
              <div role="group" aria-labelledby="baja-title" className="mt-3 min-w-0">
                <h5 id="baja-title" className="text-base font-semibold text-text-primary">
                  Confirmar la baja de {item.username}
                </h5>
                {blocked !== null ? (
                  <div className="mt-3">
                    <StatusBubble variant="error">
                      No se pudo dar de baja a {item.username}. {blocked}
                    </StatusBubble>
                  </div>
                ) : null}
                {grantId === null ? (
                  <div className="mt-3 rounded-xl bg-cream p-3">
                    <p className="text-base font-semibold text-text-primary">Paso 1 de 2: reverifica tu identidad</p>
                    <p className="mt-1 text-sm text-text-muted">Solo el superadministrador puede dar de baja. La verificación vale 5 minutos y una sola baja.</p>
                    <div className="mt-3 grid gap-2 sm:flex">
                      <button type="button" aria-disabled={busy ? 'true' : undefined} className={PRIMARY} onClick={() => void doVerify()}>
                        {busy ? 'Verificando…' : 'Reverificar mi identidad'}
                      </button>
                      <button type="button" className={OUTLINE} onClick={reset}>
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3">
                    <p className="rounded-xl bg-pastel-mint p-3 text-sm font-semibold text-primary">Identidad verificada. Vale 5 minutos y una sola baja.</p>
                    <p className="mt-3 text-base font-semibold text-text-primary">Paso 2 de 2: confirma la baja</p>
                    {Object.keys(errors).length > 0 ? (
                      <div ref={summaryRef} tabIndex={-1} className="mt-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
                        <StatusBubble variant="error">
                          Revisa {Object.keys(errors).length} {Object.keys(errors).length > 1 ? 'campos' : 'campo'} antes de continuar.
                        </StatusBubble>
                      </div>
                    ) : null}
                    <div className="mt-3 min-w-0">
                      <label htmlFor="baja-reason" className="block text-base font-semibold text-text-primary">
                        Motivo de la baja
                      </label>
                      <p className="text-sm text-text-muted">Elige uno. No se escribe texto libre.</p>
                      <select id="baja-reason" value={reason} aria-invalid={errors.reason !== undefined ? 'true' : undefined} aria-describedby={errors.reason !== undefined ? 'baja-reason-e' : undefined} onChange={(event) => setReason(event.target.value as DeactivationReason | '')} className={FIELD}>
                        <option value="">Elige un motivo</option>
                        {REASON_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      {errors.reason !== undefined ? (
                        <p id="baja-reason-e" className="mt-1 text-sm font-semibold text-danger">
                          {errors.reason}
                        </p>
                      ) : null}
                    </div>
                    <div className="mt-3 min-w-0">
                      <label htmlFor="baja-typed" className="block text-base font-semibold text-text-primary">
                        Escribe el nombre de usuario para confirmar
                      </label>
                      <p className="text-sm text-text-muted">
                        Debe ser exactamente: <span className="font-semibold text-text-primary">{item.username}</span>
                      </p>
                      <input id="baja-typed" type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} value={typed} aria-invalid={errors.typed !== undefined ? 'true' : undefined} aria-describedby={errors.typed !== undefined ? 'baja-typed-e' : undefined} onChange={(event) => setTyped(event.target.value)} className={FIELD} />
                      {errors.typed !== undefined ? (
                        <p id="baja-typed-e" className="mt-1 text-sm font-semibold text-danger">
                          {errors.typed}
                        </p>
                      ) : null}
                    </div>
                    <div className="mt-3 min-w-0">
                      <label className="flex min-h-12 min-w-0 items-start gap-3 text-base text-text-primary">
                        <input type="checkbox" checked={ack} aria-invalid={errors.ack !== undefined ? 'true' : undefined} aria-describedby={errors.ack !== undefined ? 'baja-ack-e' : undefined} onChange={(event) => setAck(event.target.checked)} className="mt-1 h-6 w-6 shrink-0" />
                        <span>Entiendo que la cuenta se elimina, que la propiedad de lo compartido pasa a otros miembros y que no se puede deshacer.</span>
                      </label>
                      {errors.ack !== undefined ? (
                        <p id="baja-ack-e" className="mt-1 text-sm font-semibold text-danger">
                          {errors.ack}
                        </p>
                      ) : null}
                    </div>
                    <div className="mt-3 grid min-w-0 gap-2 sm:flex">
                      <button type="button" aria-disabled={busy ? 'true' : undefined} className={DANGER} onClick={() => void doDeactivate()}>
                        {busy ? 'Guardando…' : 'Dar de baja definitivamente'}
                      </button>
                      <button type="button" className={OUTLINE} onClick={reset}>
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      ) : null}
    </article>
  );
}

/**
 * Historial de reinicios de cuota de la cuenta (REQ-USR24-004, admin-users 0.2.0): del más reciente al más antiguo, acumulativo con «Cargar más» (solo el último cursor), solo para SUPER_ADMIN y OPERATOR.
 * Una cuenta dada de baja no tiene historial: se separó de la persona al eliminarla.
 */
export function QuotaHistory({ userRef, status, username, refreshKey, onSessionLost }: { readonly userRef: string; readonly status: 'ACTIVE' | 'INACTIVE'; readonly username: string; readonly refreshKey: number; readonly onSessionLost: () => void }): JSX.Element {
  const [rows, setRows] = useState<readonly QuotaResetItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [moreBusy, setMoreBusy] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const generation = useRef(0);
  const sessionLost = useRef(onSessionLost);
  sessionLost.current = onSessionLost;

  const load = useCallback(async (): Promise<void> => {
    const mine = (generation.current += 1);
    setState('loading');
    const result = await fetchQuotaResets(userRef, null);
    if (mine !== generation.current) return;
    if (result.kind === 'OK') {
      setRows(result.value.items);
      setCursor(result.value.nextCursor);
      setState('ready');
    } else if (result.kind === 'SESSION_LOST') sessionLost.current();
    else setState('error');
  }, [userRef]);

  useEffect(() => {
    if (status === 'ACTIVE') void load();
  }, [load, status, refreshKey]);

  const more = async (): Promise<void> => {
    if (moreBusy || cursor === null) return;
    setMoreBusy(true);
    setMoreError(false);
    const result = await fetchQuotaResets(userRef, cursor);
    setMoreBusy(false);
    if (result.kind === 'OK') {
      setRows((current) => mergeUnique(current, result.value.items, (row) => row.id));
      setCursor(result.value.nextCursor);
    } else if (result.kind === 'SESSION_LOST') sessionLost.current();
    else setMoreError(true);
  };

  return (
    <div role="group" aria-labelledby="user-history-title" className="mt-5 min-w-0" data-testid="quota-history">
      <h4 id="user-history-title" className="text-lg font-semibold text-midnight">
        {HISTORY_TITLE}
      </h4>
      <p className="mt-1 text-sm text-text-muted">{HISTORY_HELP}</p>
      {status === 'INACTIVE' ? (
        <p className="mt-3 rounded-xl border border-dashed border-slate-400 p-3 text-sm text-text-muted">{HISTORY_INACTIVE}</p>
      ) : state === 'loading' ? (
        <p aria-live="polite" className="mt-3 text-base text-text-primary">
          Cargando historial…
        </p>
      ) : state === 'error' ? (
        <div className="mt-3 grid gap-3">
          <StatusBubble variant="error">{HISTORY_FAILED}</StatusBubble>
          <button type="button" className={OUTLINE} onClick={() => void load()}>
            Reintentar
          </button>
        </div>
      ) : rows.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-slate-400 p-3 text-sm text-text-muted">{HISTORY_EMPTY.replace('esta persona', username)}</p>
      ) : (
        <>
          <ul className="mt-2 list-none p-0" aria-labelledby="user-history-title">
            {rows.map((row) => (
              <li key={row.id} className="min-w-0 border-t border-hairline py-3 first:border-t-0">
                <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-2">
                  <span className="text-base font-semibold text-text-primary">{FEATURE_LABEL[row.feature]}</span>
                  <time dateTime={row.resetAt} className="text-sm text-text-muted tabular-nums">
                    {formatInstant(row.resetAt)}
                  </time>
                </div>
                <p className="mt-1 text-sm text-text-muted tabular-nums">
                  Uso antes: {row.valueBefore} · Uso después: {row.valueAfter}
                </p>
                <p className="text-sm text-text-muted">
                  Reiniciada por el administrador <span className="tabular-nums">{row.actorRef.slice(0, 8)}</span>
                </p>
              </li>
            ))}
          </ul>
          <p aria-live="polite" data-testid="history-count" className="mt-2 text-sm text-text-muted tabular-nums">
            {historyCountText(rows.length, cursor === null ? rows.length : null)}
          </p>
          {cursor !== null ? (
            <div className="mt-2 grid gap-2">
              <button type="button" aria-disabled={moreBusy ? 'true' : undefined} className={OUTLINE} onClick={() => void more()}>
                {moreBusy ? 'Cargando…' : 'Cargar más reinicios'}
              </button>
              {moreError ? <StatusBubble variant="error">{HISTORY_FAILED}</StatusBubble> : null}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
