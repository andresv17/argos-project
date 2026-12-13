/**
 * Pantalla de Sugerencias del portal (022, Bloque F, #34, T3315; prototipo T3302 firmado por Neo el 2026-12-08): cabecera con el equipo (texto y foto parametrizables desde administración), formulario (caja,
 * contador, «Enviar»), confirmación con el personaje de presentación elegido por el SERVIDOR (foto, nombre y mensaje del inbox), mensajes de límite diario y de pendientes con la caja inactiva y su
 * razón en texto, aviso de proveedor `suggestions-2` con consentimiento por propósito `SUGGESTIONS` (rechazarlo NO impide enviar: la sugerencia solo no se analiza con IA; retiro en el propio panel),
 * «Tus sugerencias» (estado del grupo efectivo) y «En esto estamos trabajando» (zona pública; oculta si no hay nada). `SuggestionsView` es presentacional; `SuggestionsScreen` es el contenedor.
 *
 * Todo texto del usuario, del personaje y de los títulos públicos se pinta SOLO como texto (sin inyección de HTML; REQ-SUG22-013). Nada va a ningún almacén del navegador: ni el texto
 * escrito ni las URLs firmadas de las fotos (vencen). Foco: error de vacío -> caja; confirmación -> nombre del personaje; «Enviar otra» -> caja.
 *
 * @implements REQ-SUG22-001, REQ-SUG22-002, REQ-SUG22-003, REQ-SUG22-005, REQ-SUG22-007, REQ-SUG22-008, REQ-SUG22-010, REQ-SUG22-013, INV-022-003, INV-022-005, REQ-UXP23-007
 */
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type RefObject } from 'react';
import {
  SuggestionsApiError,
  SUGGESTIONS_DISABLED_CODE,
  createSuggestionsApi,
  type MySuggestionData,
  type RoadmapItemData,
  type SuggestionSentData,
  type SuggestionsApi,
  type SuggestionsConfigData,
} from '../suggestions-api.ts';
import {
  MY_SUGGESTIONS_TITLE,
  ROADMAP_STAGE,
  ROADMAP_TITLE,
  SUGGESTIONS_CONSENT_FAILED,
  SUGGESTIONS_NOTICE_LEGAL_LEAD,
  SUGGESTIONS_NOTICE_VERSION,
  SUGGESTIONS_TEAM_TITLE,
  SUGGESTIONS_TITLE,
  normalizeHeaderText,
  SUGGESTION_ALT_HEADER,
  DEFAULT_HEADER_PHOTO,
  defaultOperatorPhoto,
  photoSources,
  SUGGESTION_DELETE,
  SUGGESTION_DELETE_CONFIRM_BODY,
  SUGGESTION_DELETE_CONFIRM_TITLE,
  SUGGESTION_DELETE_CONFIRM_YES,
  SUGGESTION_DELETE_FAILED,
  SUGGESTION_CLASSIFIED_AS,
  SUGGESTION_HELP,
  SUGGESTION_LABEL,
  SUGGESTION_LOAD_FAILED,
  SUGGESTION_CONSENT_FIRST,
  SUGGESTION_NOTICE_OUTDATED_TEXT,
  SUGGESTION_RETRY,
  SUGGESTION_SEND,
  SUGGESTION_SEND_ANOTHER,
  SUGGESTION_SENT_SR,
  counterAnnouncement,
  counterSr,
  counterText,
  counterWarning,
  operatorAlt,
  quotaState,
  dailyQuotaNote,
  sendFailureView,
  statusLabel,
  validateBeforeSend,
  type QuotaState,
  type SendFailure,
} from '../suggestions-view.ts';
import { useSession } from '../session.tsx';
import { discardSuggestionsCache, loadSuggestionsScreen, readSuggestionsSnapshot, refreshMine } from '../suggestions-cache.ts';
import { sessionCache, type SwrCache } from '../swr-cache.ts';
import { AI_ACTIVATE, SUGGESTIONS_AI_REQUIRED_REASON } from '../ai-consent-view.ts';
import { AiNoticePanel } from './AiNoticePanel.tsx';
import { NoticeLegalLine } from './NoticeLegalLine.tsx';
import { Button } from './Field.tsx';
import { StatusBubble } from './StatusBubble.tsx';

export type SuggestionsPhase = 'LOADING' | 'LOAD_ERROR' | 'READY';
const RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const CARD = 'grid min-w-0 gap-4 rounded-hero border border-white/80 bg-white/70 p-5 shadow-xl sm:p-8';

export interface SuggestionsConsentProps {
  readonly granted: boolean;
  readonly busy: boolean;
  readonly error: string | null;
  readonly noticeOutdated: boolean;
  readonly onAccept: () => void;
}

export interface SuggestionsViewProps {
  readonly idPrefix: string;
  readonly phase: SuggestionsPhase;
  readonly config: SuggestionsConfigData | null;
  readonly text: string;
  readonly onText: (value: string) => void;
  readonly fieldError: string | null;
  readonly failure: SendFailure | null;
  readonly pending: boolean;
  readonly sent: SuggestionSentData | null;
  /** Estado de cupos vigente (la respuesta de un envío o un 429 lo actualizan sin recargar). */
  readonly quota: QuotaState;
  readonly consent: SuggestionsConsentProps | null;
  readonly mine: readonly MySuggestionData[];
  /** «Borrar» propio (C5.3): id en confirmación, ocupado y error. */
  readonly deleting?: { readonly confirmId: string | null; readonly busy: boolean; readonly error: string | null; readonly onAsk: (id: string) => void; readonly onCancel: () => void; readonly onConfirm: () => void };
  readonly roadmap: readonly RoadmapItemData[];
  readonly onSubmit: () => void;
  readonly onRetry: () => void;
  readonly onAnother: () => void;
  readonly onReload: () => void;
  readonly textareaRef?: RefObject<HTMLTextAreaElement>;
  readonly nameRef?: RefObject<HTMLHeadingElement>;
}

/** E1: sin consentimiento de IA la pantalla NO tiene aviso propio: explica que falta activar la IA (§3 de `ai-notice-unified.md`) y abre el aviso único. Con el consentimiento concedido no muestra nada (el retiro vive en «Mi perfil»). */
function ConsentBlock({ id, consent }: { readonly id: string; readonly consent: SuggestionsConsentProps }): JSX.Element | null {
  const [open, setOpen] = useState(false);
  if (consent.granted) return null;
  return (
    <section aria-labelledby={`${id}-privacy-title`} className="grid min-w-0 gap-3">
      <h2 id={`${id}-privacy-title`} className="font-display text-2xl tracking-tight text-midnight">
        Funciones de IA
      </h2>
      {consent.noticeOutdated ? <StatusBubble variant="warning">{SUGGESTION_NOTICE_OUTDATED_TEXT}</StatusBubble> : null}
      <p className="text-sm text-slate-800">{SUGGESTIONS_AI_REQUIRED_REASON}</p>
      <NoticeLegalLine lead={SUGGESTIONS_NOTICE_LEGAL_LEAD} />
      {open ? (
        <AiNoticePanel idPrefix={id} busy={consent.busy || consent.noticeOutdated} error={consent.error} onAccept={consent.onAccept} onClose={() => setOpen(false)} />
      ) : (
        <div>
          <Button variant="secondary" onClick={() => setOpen(true)}>
            {AI_ACTIVATE}
          </Button>
        </div>
      )}
    </section>
  );
}

/** Vista presentacional (sin red ni efectos): la reutilizan las pruebas de render estático. */
export function SuggestionsView(props: SuggestionsViewProps): JSX.Element {
  const { idPrefix: id, config, text, quota, failure, sent } = props;
  const [photoFails, setPhotoFails] = useState(0);
  const [operatorPhotoFails, setOperatorPhotoFails] = useState(0);
  const headerSrc = photoSources(config?.headerPhotoUrl ?? null, DEFAULT_HEADER_PHOTO)[photoFails] ?? null;
  const operatorSrc = sent === null ? null : (photoSources(sent.operator.photoUrl, defaultOperatorPhoto(sent.operator.name))[operatorPhotoFails] ?? null);
  if (props.phase === 'LOADING') {
    return (
      <section aria-labelledby={`${id}-title`} className={CARD} aria-busy="true">
        <h2 id={`${id}-title`} className="font-display text-2xl tracking-tight text-midnight">
          {SUGGESTIONS_TITLE}
        </h2>
        <StatusBubble variant="guide">Cargando…</StatusBubble>
      </section>
    );
  }
  if (props.phase === 'LOAD_ERROR' || config === null) {
    return (
      <section aria-labelledby={`${id}-title`} className={CARD}>
        <h2 id={`${id}-title`} className="font-display text-2xl tracking-tight text-midnight">
          {SUGGESTIONS_TITLE}
        </h2>
        <StatusBubble variant="error">{SUGGESTION_LOAD_FAILED}</StatusBubble>
        <div>
          <Button variant="secondary" onClick={props.onReload}>
            {SUGGESTION_RETRY}
          </Button>
        </div>
      </section>
    );
  }
  const max = config.textMaxChars;
  const count = text.length;
  const consentMissing = props.consent !== null && props.consent.granted === false;
  const blocked = quota.kind !== 'OPEN' || consentMissing;
  const warning = counterWarning(count, max);
  const announce = counterAnnouncement(count, max);
  const error = props.fieldError;
  const describedBy = [`${id}-help`, `${id}-count`, error === null ? null : `${id}-error`, blocked ? `${id}-reason` : null, consentMissing ? `${id}-consent-first` : null].filter((x): x is string => x !== null).join(' ');
  return (
    <div className="grid min-w-0 gap-6">
      <section aria-label={SUGGESTIONS_TITLE} className={CARD}>
        <div className="grid min-w-0 gap-2">
          {headerSrc === null ? null : (
            <h2 className="mx-auto w-full max-w-[512px] text-center font-display text-xl text-midnight sm:max-w-[640px] sm:text-2xl">{SUGGESTIONS_TEAM_TITLE}</h2>
          )}
          {headerSrc === null ? null : (
            <img key={headerSrc} src={headerSrc} alt={SUGGESTION_ALT_HEADER} width={1280} height={720} loading="lazy" referrerPolicy="no-referrer" onError={() => setPhotoFails((n) => n + 1)} className="mx-auto block aspect-video w-full max-w-[512px] rounded-block object-cover sm:max-w-[640px]" />
          )}
          <p data-testid="suggestions-header-text" className="text-center text-base text-midnight/80 [text-wrap:balance] [overflow-wrap:anywhere] [hyphens:none] [word-break:normal]">{normalizeHeaderText(config.headerText)}</p>
          <p data-testid="suggestions-daily-limit" className="text-center text-xs text-text-muted">{dailyQuotaNote(config.dailyLimit)}</p>
        </div>

        {sent === null ? (
          <form
            aria-label="Enviar una sugerencia"
            noValidate
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              props.onSubmit();
            }}
            className="grid min-w-0 gap-3"
          >
            {quota.kind !== 'OPEN' ? <StatusBubble variant="warning">{quota.text}</StatusBubble> : null}
            {consentMissing ? (
              <StatusBubble variant="guide" id={`${id}-consent-first`}>
                {SUGGESTION_CONSENT_FIRST}
              </StatusBubble>
            ) : null}
            <div className="grid gap-1">
              <label htmlFor={`${id}-text`} className="sr-only">
                {SUGGESTION_LABEL}
              </label>
              <p id={`${id}-help`} className="text-xs text-text-muted">
                {SUGGESTION_HELP(max)}
              </p>
              <textarea
                id={`${id}-text`}
                ref={props.textareaRef}
                name="texto"
                rows={3}
                maxLength={max}
                value={text}
                disabled={blocked || props.pending}
                aria-invalid={error === null ? undefined : true}
                aria-describedby={describedBy}
                onChange={(e) => props.onText(e.target.value)}
                className={`min-h-[96px] w-full rounded-block border border-border-strong bg-white px-4 py-3 text-sm text-slate-800 disabled:cursor-not-allowed disabled:bg-slate-100 ${RING}`}
              />
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                {error === null ? null : <StatusBubble variant="error" id={`${id}-error`}>{error}</StatusBubble>}
                <p id={`${id}-count`} className={`ml-auto text-xs tabular-nums ${warning === null ? 'text-text-muted' : 'font-semibold text-amber-900'}`}>
                  <span aria-hidden="true">{counterText(count, max)}</span>
                  <span className="sr-only">{counterSr(count, max)}</span>
                  {warning === null ? null : <span className="ml-2">{warning}</span>}
                </p>
              </div>
              {quota.kind !== 'OPEN' ? (
                <p id={`${id}-reason`} className="text-sm text-text-muted">
                  {quota.reason}
                </p>
              ) : null}
            </div>
            {failure === null || failure.kind === 'DISABLED' || failure.kind === 'QUOTA' ? null : <StatusBubble variant="error">{failure.text}</StatusBubble>}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={blocked || props.pending}>
                {SUGGESTION_SEND}
              </Button>
              {failure?.kind === 'GENERIC' ? (
                <Button variant="secondary" onClick={props.onRetry} disabled={props.pending}>
                  {SUGGESTION_RETRY}
                </Button>
              ) : null}
            </div>
            <p className="sr-only" aria-live="polite">
              {announce ?? ''}
            </p>
          </form>
        ) : (
          <div className="mt-6 grid min-w-0 gap-4 rounded-block border border-forest/20 bg-lime/30 p-4 sm:p-6" data-testid="operator-card">
            <div className={`grid min-w-0 gap-4 ${operatorSrc === null ? '' : 'sm:grid-cols-[10rem_1fr] sm:items-start'}`}>
              {operatorSrc === null ? null : (
                <img key={operatorSrc} src={operatorSrc} alt={operatorAlt(sent.operator.name)} width={320} height={400} loading="lazy" referrerPolicy="no-referrer" onError={() => setOperatorPhotoFails((n) => n + 1)} className="aspect-[4/5] w-40 max-w-full rounded-block object-cover" />
              )}
              <div className="grid min-w-0 gap-2">
                <h3 ref={props.nameRef} tabIndex={-1} className={`font-display text-2xl text-midnight ${RING}`}>
                  <span className="sr-only">{SUGGESTION_SENT_SR} </span>
                  {sent.operator.name}
                </h3>
                <p className="text-base text-midnight/80">{sent.operator.message}</p>
                {sent.analysis === 'ANALYZED' && typeof sent.category === 'string' && sent.category.length > 0 ? (
                  <p className="text-sm text-midnight/80" data-testid="classified-as">
                    {SUGGESTION_CLASSIFIED_AS} <span className="font-semibold">{sent.category}</span>
                  </p>
                ) : null}
              </div>
            </div>
            <div>
              <Button variant="secondary" onClick={props.onAnother}>
                {SUGGESTION_SEND_ANOTHER}
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* T3558 (REQ-UXP23-007): con el consentimiento concedido `ConsentBlock` no pinta nada; la tarjeta contenedora tampoco. */}
      {props.consent === null || props.consent.granted ? null : (
        <div className={CARD}>
          <ConsentBlock id={id} consent={props.consent} />
        </div>
      )}

      {props.mine.length === 0 ? null : (
        <section aria-labelledby={`${id}-mine-title`} className={CARD}>
          <h2 id={`${id}-mine-title`} className="font-display text-2xl tracking-tight text-midnight">
            {MY_SUGGESTIONS_TITLE}
          </h2>
          <ul className="grid gap-3">
            {props.mine.map((m) => (
              <li key={m.id} className="grid gap-1 rounded-block border border-hairline bg-white p-3">
                <p className="whitespace-pre-wrap break-words text-sm text-slate-800">{m.text}</p>
                <p className="text-xs text-text-muted">
                  <span className="font-semibold">{statusLabel(m.status)}</span>
                </p>
                {props.deleting === undefined ? null : props.deleting.confirmId === m.id ? (
                  <div role="group" aria-label={SUGGESTION_DELETE_CONFIRM_TITLE} className="grid gap-2 rounded-block border-2 border-danger bg-white p-3">
                    <p className="text-sm font-semibold text-slate-900">{SUGGESTION_DELETE_CONFIRM_TITLE}</p>
                    <p className="text-sm text-slate-800">{SUGGESTION_DELETE_CONFIRM_BODY}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="danger" disabled={props.deleting.busy} onClick={props.deleting.onConfirm}>
                        {SUGGESTION_DELETE_CONFIRM_YES}
                      </Button>
                      <Button variant="secondary" onClick={props.deleting.onCancel}>
                        Cancelar
                      </Button>
                    </div>
                    {props.deleting.error === null ? null : <StatusBubble variant="error">{props.deleting.error}</StatusBubble>}
                  </div>
                ) : (
                  <div>
                    <Button variant="secondary" disabled={props.deleting.busy} onClick={() => props.deleting?.onAsk(m.id)}>
                      {SUGGESTION_DELETE}
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {props.roadmap.length === 0 ? null : (
        <section aria-labelledby={`${id}-roadmap-title`} className={CARD}>
          <h2 id={`${id}-roadmap-title`} className="font-display text-2xl tracking-tight text-midnight">
            {ROADMAP_TITLE}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {props.roadmap.map((item) => (
              <li key={`${item.status}:${item.publicTitle}`} className="grid gap-2 rounded-block border border-hairline bg-white p-4">
                <p className="text-base font-semibold text-midnight">{item.publicTitle}</p>
                {item.publicDescription === undefined ? null : (
                  <p className="text-sm text-slate-800 [overflow-wrap:anywhere]" data-testid="roadmap-description">
                    {item.publicDescription}
                  </p>
                )}
                <p className="flex flex-wrap gap-2 text-xs font-semibold">
                  <span className="rounded-full border border-hairline bg-clay px-2 py-1 text-slate-800">{item.category}</span>
                  <span className="rounded-full border border-hairline bg-meadow px-2 py-1 text-forest">{ROADMAP_STAGE[item.status]}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export interface SuggestionsScreenProps {
  readonly idPrefix?: string;
  readonly api?: SuggestionsApi;
  /** La función está apagada (404 uniforme): quien monta la pantalla la oculta (redirige a Mascotas). */
  readonly onDisabled?: () => void;
  /** Caché de sesión (pruebas); por defecto la única de la SPA. */
  readonly cache?: SwrCache;
  /** Usuario de la clave de caché (pruebas); por defecto el de la sesión. */
  readonly userId?: string | null;
}

/**
 * Contenedor: carga la configuración (cupos y cabecera), el consentimiento, las propias y la zona pública; envía, concede y retira. Sin almacenamiento del navegador (INV-023-008).
 * 023 (T3732): al montar pinta al instante lo último conocido de la caché de sesión (`suggestions-cache.ts`) y refresca en segundo plano; un fallo del refresco no vacía lo pintado.
 */
export function SuggestionsScreen({ idPrefix, api: injected, onDisabled, cache: injectedCache, userId: injectedUserId }: SuggestionsScreenProps): JSX.Element {
  const reactId = useId();
  const id = idPrefix ?? `sug-${reactId.replace(/:/g, '')}`;
  const api = useMemo(() => injected ?? createSuggestionsApi(), [injected]);
  const session = useSession();
  const cache = injectedCache ?? sessionCache;
  const userId = injectedUserId !== undefined ? injectedUserId : (session.user?.id ?? null);
  // Último estado conocido de este usuario (vacío en la primera visita): se pinta ya en el primer render, sin «Cargando…».
  const [initial] = useState(() => readSuggestionsSnapshot(cache, userId));
  const [phase, setPhase] = useState<SuggestionsPhase>(initial.config === undefined ? 'LOADING' : 'READY');
  const [config, setConfig] = useState<SuggestionsConfigData | null>(initial.config ?? null);
  const [granted, setGranted] = useState(initial.granted ?? false);
  const [noticeOutdated, setNoticeOutdated] = useState(initial.config !== undefined && initial.config.noticeVersion !== SUGGESTIONS_NOTICE_VERSION);
  const [mine, setMine] = useState<readonly MySuggestionData[]>(initial.mine ?? []);
  const [roadmap, setRoadmap] = useState<readonly RoadmapItemData[]>(initial.roadmap ?? []);
  const [text, setText] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [failure, setFailure] = useState<SendFailure | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState<SuggestionSentData | null>(null);
  const [remaining, setRemaining] = useState<{ daily: number; pending: number } | null>(initial.config === undefined ? null : { daily: initial.config.dailyRemaining, pending: initial.config.pendingRemaining });
  const [consentBusy, setConsentBusy] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const nameRef = useRef<HTMLHeadingElement>(null);
  const focusField = useRef(false);

  const handleDisabled = (error: unknown): boolean => {
    if (error instanceof SuggestionsApiError && error.code === SUGGESTIONS_DISABLED_CODE) {
      discardSuggestionsCache(cache, userId); // función apagada: nada se pinta desde la caché (EDGE-023-013)
      onDisabled?.();
      return true;
    }
    return false;
  };

  const painted = useRef(initial.config !== undefined);
  useEffect(() => {
    let cancelled = false;
    // Recargar a mano (Reintentar) sin nada pintado vuelve a «Cargando…»; con algo pintado el refresco es silencioso.
    if (!painted.current) setPhase('LOADING');
    void loadSuggestionsScreen({
      api,
      cache,
      userId,
      isCancelled: () => cancelled,
      onConfig: (c) => {
        painted.current = true;
        setConfig(c);
        setRemaining({ daily: c.dailyRemaining, pending: c.pendingRemaining });
        setNoticeOutdated(c.noticeVersion !== SUGGESTIONS_NOTICE_VERSION);
        setPhase('READY');
      },
      onConsent: setGranted,
      onMine: setMine,
      onRoadmap: setRoadmap,
    }).then((result) => {
      if (cancelled || result.ok) return;
      if (handleDisabled(result.error)) return;
      // Un fallo del refresco no vacía ni oculta lo ya pintado (REQ-SUG23-002); solo sin nada pintado se muestra el error.
      if (!painted.current) setPhase('LOAD_ERROR');
    });
    return () => {
      cancelled = true;
    };
    // handleDisabled solo usa onDisabled; recargar = nueva lectura; cache y userId son estables por montaje.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, reloads]);

  useEffect(() => {
    if (focusField.current && textareaRef.current !== null && sent === null) {
      focusField.current = false;
      textareaRef.current.focus();
    }
  });
  useEffect(() => {
    if (sent !== null) nameRef.current?.focus();
  }, [sent]);

  const quota: QuotaState = config === null || remaining === null ? { kind: 'OPEN' } : quotaState({ dailyLimit: config.dailyLimit, dailyRemaining: remaining.daily, pendingCap: config.pendingCap, pendingRemaining: remaining.pending });

  const submit = async (): Promise<void> => {
    if (config === null || pending) return;
    const invalid = validateBeforeSend(text);
    if (invalid !== null) {
      setFieldError(invalid);
      setFailure(null);
      focusField.current = true;
      return;
    }
    setFieldError(null);
    setFailure(null);
    setPending(true);
    try {
      const result = await api.send(text);
      setSent(result);
      setRemaining({ daily: result.dailyRemaining, pending: result.pendingRemaining });
      setText('');
      // Lo guardado deja de ser válido (cupos y lista); la lista propia se refresca sin bloquear la confirmación.
      discardSuggestionsCache(cache, userId);
      void refreshMine({ api, cache, userId, onMine: setMine });
    } catch (error) {
      const view = sendFailureView(error, config);
      if (view.kind === 'CONSENT') {
        setGranted(false); // el servidor es la autoridad: vuelve a bloquear la caja y mostrar la razón
        setFailure(view);
      } else if (view.kind === 'DISABLED') {
        discardSuggestionsCache(cache, userId);
        onDisabled?.();
      } else if (view.kind === 'QUOTA') {
        setRemaining(view.state === 'DAILY' ? { daily: 0, pending: remaining?.pending ?? 0 } : { daily: remaining?.daily ?? 0, pending: 0 });
        setFailure(view);
      } else {
        setFailure(view);
      }
    } finally {
      setPending(false);
    }
  };

  const consent: SuggestionsConsentProps = {
    granted,
    busy: consentBusy,
    error: consentError,
    noticeOutdated,
    onAccept: () => {
      setConsentBusy(true);
      setConsentError(null);
      api
        .grantConsent(SUGGESTIONS_NOTICE_VERSION)
        .then((c) => {
          discardSuggestionsCache(cache, userId);
          setGranted(c.granted);
        })
        .catch((error: unknown) => {
          if (error instanceof SuggestionsApiError && error.code === 'ERR-SUG-NOTICE-OUTDATED') setNoticeOutdated(true);
          else if (!handleDisabled(error)) setConsentError(SUGGESTIONS_CONSENT_FAILED);
        })
        .finally(() => setConsentBusy(false));
    },
  };

  const deleting = {
    confirmId: deleteId,
    busy: deleteBusy,
    error: deleteError,
    onAsk: (target: string) => {
      setDeleteError(null);
      setDeleteId(target);
    },
    onCancel: () => setDeleteId(null),
    onConfirm: () => {
      if (deleteId === null || deleteBusy) return;
      setDeleteBusy(true);
      api
        .deleteMine(deleteId)
        .then(async () => {
          setDeleteId(null);
          discardSuggestionsCache(cache, userId);
          setMine(await api.mine().catch(() => mine.filter((m) => m.id !== deleteId)));
        })
        .catch((error: unknown) => {
          // 404 uniforme = ya no existe: se refresca la lista; otro fallo = mensaje.
          if (error instanceof SuggestionsApiError && error.status === 404) {
            setDeleteId(null);
            discardSuggestionsCache(cache, userId);
            void refreshMine({ api, cache, userId, onMine: setMine });
          } else setDeleteError(SUGGESTION_DELETE_FAILED);
        })
        .finally(() => setDeleteBusy(false));
    },
  };

  return (
    <SuggestionsView
      idPrefix={id}
      phase={phase}
      config={config}
      text={text}
      onText={(value) => {
        setText(value);
        if (fieldError !== null) setFieldError(null);
      }}
      fieldError={fieldError}
      failure={failure}
      pending={pending}
      sent={sent}
      quota={quota}
      consent={config === null ? null : consent}
      mine={mine}
      deleting={deleting}
      roadmap={roadmap}
      onSubmit={() => void submit()}
      onRetry={() => void submit()}
      onAnother={() => {
        setSent(null);
        setFailure(null);
        focusField.current = true;
      }}
      onReload={() => setReloads((n) => n + 1)}
      textareaRef={textareaRef}
      nameRef={nameRef}
    />
  );
}
