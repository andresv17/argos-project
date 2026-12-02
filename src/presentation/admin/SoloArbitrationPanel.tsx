/**
 * Panel «Arbitraje por administrador único» dentro del expediente de una disputa `CHIP_APPROPRIATION` en `#solicitudes` (feature 015, Bloque F, T2078; acta de diseño
 * `claude/sati-015-blocF-2026-11-29.md` §2, D1..D9 = A). Solo lo monta la persona administradora raíz: al resto no se le muestra nada (INV-ADM15-002). El servidor decide el estado
 * (STATE-ADMSOLO15-001); la interfaz solo lo traduce. Habilitar sella el desenlace (sin valor por defecto) y pide un step-up de un solo uso en el mismo clic; cancelar es de un clic,
 * sin step-up ni confirmación; ejecutar pide confirmación en línea con foco inicial en «Volver» y un segundo step-up. La cuenta atrás es texto estático con fecha absoluta, sin región
 * viva, con un único anuncio al terminar la ventana.
 *
 * @implements REQ-ADM15-003, REQ-ADM15-004, INV-ADM15-003, INV-ADM15-004, INV-ADM15-005, INV-ADM15-006
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackButton } from './BackButton.tsx';
import { systemClock, type Clock } from './admin-clock.ts';
import { cancelSoloArbitration, enableSoloArbitration, executeSoloArbitration, getSoloArbitration, type GovOutcome, type PersonView, type SoloArbitrationView, type SoloOutcome } from './governance-api.ts';
import {
  INDICATOR_SINGLE,
  REASON_MAX,
  SOLO_ASSIGN_LINK,
  SOLO_BADGE,
  SOLO_BODY,
  SOLO_CANCEL_DONE,
  SOLO_CANCEL_HELP,
  SOLO_ENABLE_HELP,
  SOLO_ENABLE_NOTE,
  SOLO_FORM_AGAIN,
  SOLO_FORM_TITLE,
  SOLO_GLYPH,
  SOLO_LOADING,
  SOLO_LOAD_FAILED,
  SOLO_LOAD_RATE_LIMITED,
  SOLO_NOT_FOUND,
  SOLO_OUTCOMES,
  SOLO_OUTCOME_HELP,
  SOLO_OUTCOME_LABEL,
  SOLO_OUTCOME_LEGEND,
  SOLO_PANEL_TITLE,
  SOLO_REASON_LABEL,
  SOLO_REASON_PRIVACY,
  SOLO_SUPPORT_TEXT,
  SOLO_WINDOW_ENDED,
  canOfferEnable,
  canSubmitEnable,
  countdownText,
  forcedByConflict,
  hasReachedExecutesAfter,
  indicatorFor,
  soloEnabledSuccess,
  soloEnabledText,
  soloExecutedText,
  soloFailureText,
  soloKind,
  type SoloKind,
} from './governance-view.ts';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const BUTTON = `inline-flex min-h-12 min-w-12 w-full items-center justify-center rounded-full border px-5 text-sm font-semibold sm:w-auto ${FOCUS_RING}`;
const PRIMARY = `${BUTTON} border-midnight bg-midnight text-cream shadow-sm hover:bg-forest`;
const OUTLINE = `${BUTTON} border-midnight bg-white text-midnight hover:bg-admin-meadow`;
const FIELD = `w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-base text-text-primary ${FOCUS_RING}`;
const BUSY_TEXT = { enable: 'Habilitando…', execute: 'Ejecutando…', cancel: 'Cancelando…' } as const;

export type SoloBusy = keyof typeof BUSY_TEXT | null;
export type SoloLoad = 'loading' | 'ready' | 'error' | 'ratelimited' | 'notfound';
export interface SoloMessage {
  readonly kind: 'ok' | 'error';
  readonly text: string;
}

/** Insignia de estado: símbolo decorativo + texto, nunca solo color (WCAG 1.4.1). */
export function SoloBadge({ kind }: { readonly kind: SoloKind }): JSX.Element {
  return (
    <span data-testid="solo-badge" className="inline-flex min-h-8 items-center gap-2 rounded-full border border-slate-500 bg-white px-3 py-1 text-sm font-semibold text-text-primary">
      <span aria-hidden="true">{SOLO_GLYPH[kind]}</span>
      {SOLO_BADGE[kind]}
    </span>
  );
}

/** Una línea (no banner, no alerta) en la cabecera de la lista de disputas; solo raíz y sin nombres (derivada del conteo de `listAdministratorPersons`). */
export function SoloIndicator({ persons }: { readonly persons: readonly PersonView[] }): JSX.Element {
  const { label, text } = indicatorFor(persons);
  return (
    <p data-testid="solo-indicator" className="mt-2 flex flex-wrap items-center gap-2 text-sm text-text-primary">
      <span className="inline-flex min-h-8 items-center gap-2 rounded-full border border-slate-500 bg-white px-3 py-1 font-semibold">
        <span aria-hidden="true">{label === INDICATOR_SINGLE ? '○' : '◆'}</span>
        {label}
      </span>
      <span>{text}</span>
    </p>
  );
}

export interface SoloViewProps {
  readonly load: SoloLoad;
  readonly view: SoloArbitrationView | null;
  readonly kind: SoloKind | null;
  readonly nowMs: number;
  readonly outcomeDraft: SoloOutcome | null;
  readonly reason: string;
  readonly formOpen: boolean;
  readonly confirming: boolean;
  readonly busy: SoloBusy;
  readonly message: SoloMessage | null;
  readonly announce: string;
  readonly onOutcome: (outcome: SoloOutcome) => void;
  readonly onReason: (reason: string) => void;
  readonly onFormToggle: (open: boolean) => void;
  readonly onEnable: () => void;
  readonly onCancel: () => void;
  readonly onAskExecute: () => void;
  readonly onExecute: () => void;
  readonly onBack: () => void;
  readonly onRetry: () => void;
  readonly headingRef?: React.RefObject<HTMLHeadingElement>;
  readonly messageRef?: React.RefObject<HTMLParagraphElement>;
  readonly backRef?: React.RefObject<HTMLButtonElement>;
  readonly executeRef?: React.RefObject<HTMLButtonElement>;
}

function EnableForm(props: SoloViewProps & { readonly again: boolean }): JSX.Element {
  const { outcomeDraft, reason, busy, onOutcome, onReason, onEnable } = props;
  const ready = canSubmitEnable(outcomeDraft, reason);
  const disabled = busy !== null || !ready;
  return (
    <div className="mt-3">
      {props.again ? <h5 className="mb-2 text-sm font-semibold text-text-primary">{SOLO_FORM_AGAIN}</h5> : null}
      <details open={props.formOpen} onToggle={(event) => props.onFormToggle((event.currentTarget as HTMLDetailsElement).open)} className="rounded-xl border border-slate-300 bg-white">
        <summary className={`flex min-h-12 cursor-pointer items-center px-4 text-sm font-semibold text-text-primary ${FOCUS_RING}`}>{SOLO_FORM_TITLE}</summary>
        <div className="grid gap-4 border-t border-slate-300 p-4">
          <fieldset aria-describedby="solo-outcome-help" className="grid gap-1">
            <legend className="text-sm font-semibold text-text-primary">{SOLO_OUTCOME_LEGEND}</legend>
            {SOLO_OUTCOMES.map((outcome) => (
              <label key={outcome} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-slate-300 bg-white px-3 text-sm text-text-primary">
                <input type="radio" name="solo-outcome" value={outcome} checked={outcomeDraft === outcome} onChange={() => onOutcome(outcome)} className={`h-5 w-5 ${FOCUS_RING}`} />
                {SOLO_OUTCOME_LABEL[outcome]}
              </label>
            ))}
            <p id="solo-outcome-help" className="text-sm text-text-muted">
              {SOLO_OUTCOME_HELP}
            </p>
          </fieldset>
          <div className="grid gap-1">
            <label htmlFor="solo-reason" className="text-sm font-semibold text-text-primary">
              {SOLO_REASON_LABEL}
            </label>
            <textarea id="solo-reason" value={reason} maxLength={REASON_MAX} rows={4} aria-describedby="solo-reason-privacy" onChange={(event) => onReason(event.target.value)} className={`min-h-24 ${FIELD}`} />
            <p id="solo-reason-privacy" className="text-sm text-text-muted">
              {SOLO_REASON_PRIVACY}
            </p>
            <p data-testid="solo-reason-count" className="text-sm text-text-muted">{`${reason.length} / ${REASON_MAX}`}</p>
          </div>
          <p className="rounded-lg border border-amber-500 bg-amber-50 px-3 py-2 text-sm text-text-primary">
            <span aria-hidden="true">! </span>
            {SOLO_ENABLE_NOTE}
          </p>
          <div className="grid gap-2">
            <button type="button" disabled={disabled} aria-describedby="solo-enable-help" className={`${PRIMARY} disabled:cursor-not-allowed disabled:opacity-60`} onClick={onEnable}>
              Habilitar y sellar decisión
            </button>
            <p id="solo-enable-help" className="text-sm text-text-muted">
              {ready ? 'Listo para habilitar.' : SOLO_ENABLE_HELP}
            </p>
          </div>
        </div>
      </details>
    </div>
  );
}

/** Vista pura (sin efectos): recibe todo por props, de modo que se renderiza de forma estática en las pruebas. */
export function SoloArbitrationView(props: SoloViewProps): JSX.Element {
  const { load, view, kind, nowMs, busy, message, announce, confirming } = props;
  const status = busy !== null ? BUSY_TEXT[busy] : message !== null && message.kind === 'ok' ? message.text : announce;
  const loadFailure = load === 'error' ? SOLO_LOAD_FAILED : load === 'ratelimited' ? SOLO_LOAD_RATE_LIMITED : load === 'notfound' ? SOLO_NOT_FOUND : null;
  return (
    <section aria-labelledby="solo-title" data-testid="solo-panel" className="mt-4 scroll-mt-24 rounded-2xl border border-slate-300 bg-cream p-5">
      <h4 id="solo-title" ref={props.headingRef} tabIndex={-1} className="break-words text-base font-semibold text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
        {SOLO_PANEL_TITLE}
      </h4>
      <div role="status" className="mt-2 text-sm font-medium text-text-primary">
        {load === 'loading' ? SOLO_LOADING : status}
      </div>
      {message !== null && message.kind === 'error' ? (
        <p role="alert" ref={props.messageRef} tabIndex={-1} className="mt-2 rounded-lg border-2 border-danger bg-white px-3 py-2 text-sm font-semibold text-danger focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
          {message.text}
        </p>
      ) : null}
      {loadFailure !== null ? (
        <div role="alert" className="mt-2 grid gap-3">
          <p className="text-sm font-semibold text-danger">{loadFailure}</p>
          {load !== 'notfound' ? (
            <div>
              <button type="button" className={OUTLINE} onClick={props.onRetry}>
                Reintentar
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      {load === 'ready' && view !== null && kind !== null ? (
        <>
          <dl className="mt-3 grid gap-2 text-sm text-text-primary lg:grid-cols-2">
            <div>
              <dt className="font-semibold">Estado</dt>
              <dd className="mt-1">
                <SoloBadge kind={kind} />
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Administradores activos con identificador de persona</dt>
              <dd className="mt-1">{view.activeAdminsWithPersonId}</dd>
            </div>
            {view.enableCount > 0 ? (
              <div>
                <dt className="font-semibold">Habilitaciones usadas</dt>
                <dd className="mt-1">{`${view.enableCount} de 2`}</dd>
              </div>
            ) : null}
          </dl>
          <p className="mt-3 text-sm text-text-primary">{SOLO_SUPPORT_TEXT}</p>
          <div className="mt-3 grid gap-3 text-sm text-text-primary">
            {kind === 'ENABLED' || kind === 'EXECUTABLE' ? (
              <p>
                {kind === 'ENABLED' ? soloEnabledText(view) : `La ventana de aviso terminó. Decisión sellada: ${view.outcome === null ? '' : SOLO_OUTCOME_LABEL[view.outcome]}.`}
                {kind === 'ENABLED' && view.executesAfter !== null ? (
                  <>
                    {' '}
                    <time dateTime={view.executesAfter} data-testid="solo-countdown" className="font-semibold">
                      {countdownText(nowMs, view.executesAfter)}
                    </time>
                    {'. Mientras tanto la persona afectada ve «Revisión en curso». Puedes cancelar cuando quieras.'}
                  </>
                ) : null}
              </p>
            ) : kind === 'EXECUTED' ? (
              <p>{soloExecutedText(view.outcome)}</p>
            ) : (
              <p>{SOLO_BODY[kind]}</p>
            )}
            {kind === 'MISSING_ID' ? (
              <p>
                <a href="#perfiles" className={`inline-flex min-h-12 items-center font-semibold text-primary underline ${FOCUS_RING}`}>
                  {SOLO_ASSIGN_LINK}
                </a>
              </p>
            ) : null}
          </div>
          {canOfferEnable(kind, view) ? <EnableForm {...props} again={kind === 'CANCELLED'} /> : null}
          {kind === 'ENABLED' || kind === 'EXECUTABLE' ? (
            <div className="mt-3 grid gap-3">
              {confirming ? null : (
                <>
                  <p className="text-sm text-text-muted">{SOLO_CANCEL_HELP}</p>
                  <div className="grid gap-2 sm:flex sm:flex-wrap">
                    {kind === 'EXECUTABLE' ? (
                      <button type="button" ref={props.executeRef} aria-disabled={busy !== null ? 'true' : undefined} className={`${PRIMARY} ${busy !== null ? 'opacity-70' : ''}`} onClick={props.onAskExecute}>
                        Ejecutar decisión
                      </button>
                    ) : null}
                    <button type="button" aria-disabled={busy !== null ? 'true' : undefined} className={`${OUTLINE} ${busy !== null ? 'opacity-70' : ''}`} onClick={props.onCancel}>
                      <span aria-hidden="true">✕&nbsp;</span>
                      Cancelar habilitación
                    </button>
                  </div>
                </>
              )}
              {confirming ? (
                <div
                  role="group"
                  tabIndex={-1}
                  aria-labelledby="solo-confirm-text"
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') props.onBack();
                  }}
                  className={`rounded-lg border border-slate-300 bg-white p-3 ${FOCUS_RING}`}
                >
                  <div className="mb-3">
                    <BackButton buttonRef={props.backRef} busy={busy !== null} onClick={props.onBack}>
                      Volver
                    </BackButton>
                  </div>
                  <p id="solo-confirm-text" className="text-base font-semibold text-text-primary">
                    {`Vas a ejecutar: ${view.outcome === null ? '' : SOLO_OUTCOME_LABEL[view.outcome]}. Esta acción es definitiva y queda en la auditoría.`}
                  </p>
                  <div className="mt-3 grid gap-2 sm:flex sm:flex-wrap">
                    <button type="button" aria-disabled={busy !== null ? 'true' : undefined} className={`${PRIMARY} ${busy !== null ? 'opacity-70' : ''}`} onClick={props.onExecute}>
                      Ejecutar decisión
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

export function SoloArbitrationPanel({
  disputeId,
  onSessionLost,
  onView,
  clock = systemClock,
}: {
  readonly disputeId: string;
  readonly onSessionLost: () => void;
  /** Cada estado que el servidor confirma (carga, habilitar, cancelar, ejecutar): alimenta la insignia por fila de la lista (D2 = A). */
  readonly onView?: (view: SoloArbitrationView) => void;
  readonly clock?: Clock;
}): JSX.Element | null {
  const lostRef = useRef(onSessionLost);
  lostRef.current = onSessionLost;
  const viewCbRef = useRef(onView);
  viewCbRef.current = onView;
  const [load, setLoad] = useState<SoloLoad | 'forbidden'>('loading');
  const [view, setView] = useState<SoloArbitrationView | null>(null);
  const [forced, setForced] = useState<'LIMIT' | 'DUAL' | 'SUPERSEDED' | null>(null);
  const [nowMs, setNowMs] = useState(() => clock());
  const [outcomeDraft, setOutcomeDraft] = useState<SoloOutcome | null>(null);
  const [reason, setReason] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState<SoloBusy>(null);
  const [message, setMessage] = useState<SoloMessage | null>(null);
  const [announce, setAnnounce] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const messageRef = useRef<HTMLParagraphElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const executeRef = useRef<HTMLButtonElement>(null);
  const previousKind = useRef<SoloKind | null>(null);
  const restoreExecute = useRef(false);
  const kind = view === null ? null : soloKind(view, forced);

  const apply = useCallback((next: SoloArbitrationView): void => {
    const nextKind = soloKind(next, null);
    if (previousKind.current === 'ENABLED' && nextKind === 'EXECUTABLE') setAnnounce(SOLO_WINDOW_ENDED);
    previousKind.current = nextKind;
    setView(next);
    setForced(null);
    setNowMs(clock());
    setLoad('ready');
    viewCbRef.current?.(next);
  }, [clock]);

  const reload = useCallback(
    async (quiet: boolean): Promise<void> => {
      const result = await getSoloArbitration(disputeId);
      if (result.kind === 'OK') return apply(result.value);
      if (result.kind === 'SESSION_LOST') return lostRef.current();
      if (result.kind === 'FORBIDDEN') return setLoad('forbidden');
      if (quiet) return;
      setLoad(result.kind === 'NOT_FOUND' ? 'notfound' : result.kind === 'RATE_LIMITED' ? 'ratelimited' : 'error');
    },
    [disputeId, apply],
  );

  useEffect(() => {
    void reload(false);
  }, [reload]);

  const executesAfter = view?.executesAfter ?? null;
  useEffect(() => {
    if (kind !== 'ENABLED') return undefined;
    const tick = (): void => {
      const now = clock();
      setNowMs(now);
      if (hasReachedExecutesAfter(now, executesAfter)) void reload(true);
    };
    const timer = window.setInterval(tick, 60_000);
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [kind, executesAfter, clock, reload]);

  useEffect(() => {
    if (confirming) backRef.current?.focus();
    else if (restoreExecute.current) {
      restoreExecute.current = false;
      executeRef.current?.focus();
    }
  }, [confirming]);

  const focusLater = (target: React.RefObject<HTMLElement>): void => {
    setTimeout(() => target.current?.focus(), 0);
  };

  /** Fallo de una acción: la sesión perdida sale; un 409 de catálogo fija el estado local; el resto se muestra y, si el estado pudo cambiar, se vuelve a leer. */
  const fail = (result: GovOutcome<unknown>, verb: 'enable' | 'execute' | 'cancel'): void => {
    if (result.kind === 'SESSION_LOST') return lostRef.current();
    const imposed = verb === 'cancel' ? null : forcedByConflict(result, verb);
    if (imposed !== null) setForced(imposed);
    setMessage({ kind: 'error', text: soloFailureText(result, verb) });
    if (result.kind === 'STALE' || (result.kind === 'CONFLICT' && imposed === null)) void reload(true);
    focusLater(messageRef);
  };

  const enable = async (): Promise<void> => {
    if (busy !== null || view === null || outcomeDraft === null || !canSubmitEnable(outcomeDraft, reason)) return;
    setBusy('enable');
    setMessage(null);
    const result = await enableSoloArbitration(disputeId, { outcome: outcomeDraft, reason: reason.trim(), expectedVersion: view.version });
    setBusy(null);
    if (result.kind !== 'OK') return fail(result, 'enable');
    apply(result.value);
    setOutcomeDraft(null);
    setReason('');
    setFormOpen(false);
    setMessage({ kind: 'ok', text: soloEnabledSuccess(result.value) });
    focusLater(headingRef);
  };

  const cancel = async (): Promise<void> => {
    if (busy !== null) return;
    setBusy('cancel');
    setMessage(null);
    const result = await cancelSoloArbitration(disputeId);
    setBusy(null);
    if (result.kind !== 'OK') return fail(result, 'cancel');
    await reload(true);
    setMessage({ kind: 'ok', text: SOLO_CANCEL_DONE });
    focusLater(headingRef);
  };

  const execute = async (): Promise<void> => {
    if (busy !== null || view === null) return;
    setBusy('execute');
    setMessage(null);
    const result = await executeSoloArbitration(disputeId, view.version);
    setBusy(null);
    setConfirming(false);
    if (result.kind !== 'OK') return fail(result, 'execute');
    apply(result.value);
    setMessage({ kind: 'ok', text: soloExecutedText(result.value.outcome ?? view.outcome) });
    focusLater(headingRef);
  };

  if (load === 'forbidden') return null; // el panel no se monta para quien no es raíz: no revela que la vía existe (INV-ADM15-002)
  return (
    <SoloArbitrationView
      load={load}
      view={view}
      kind={kind}
      nowMs={nowMs}
      outcomeDraft={outcomeDraft}
      reason={reason}
      formOpen={formOpen}
      confirming={confirming}
      busy={busy}
      message={message}
      announce={announce}
      onOutcome={setOutcomeDraft}
      onReason={setReason}
      onFormToggle={setFormOpen}
      onEnable={() => void enable()}
      onCancel={() => void cancel()}
      onAskExecute={() => setConfirming(true)}
      onExecute={() => void execute()}
      onBack={() => {
        restoreExecute.current = true;
        setConfirming(false);
      }}
      onRetry={() => {
        setLoad('loading');
        void reload(false);
      }}
      headingRef={headingRef}
      messageRef={messageRef}
      backRef={backRef}
      executeRef={executeRef}
    />
  );
}
