/**
 * Chat del asistente de IA del dueño (022, Bloque E, #27): UN componente para la ficha de la mascota (T3270, pestaña «Asistente» junto a «Historial / archivos») y la vista de Manada (T3279, junto a
 * «Escena»). `AssistantChatView` es presentacional (prototipos T3260/T3278 firmados por Neo); `AssistantChat` es el contenedor: lee el estado (`GET /api/assistant/status`), pide el aviso `assistant-1`
 * (consentimiento ÚNICO de IA `ai-1`; sin él no hay llamada al proveedor y la pantalla solo explica que falta activar la IA y abre el aviso único; NO tiene aviso ni retiro propios), pregunta sobre UNA mascota (`POST /api/pets/{petId}/assistant`) y
 * muestra el historial GUARDADO EN EL SERVIDOR de la mascota elegida (`GET`/`DELETE …/assistant/history`; «Borrar mi historial»). Sin texto en el almacenamiento del navegador: el historial vive en el servidor; el texto de la respuesta se pinta únicamente como texto; nada va a ningún almacén del navegador. Interruptor apagado = estado en gris igual que «Escena».
 *
 * @implements REQ-IAD22-001, REQ-IAD22-004, REQ-IAD22-005, REQ-IAD22-006, REQ-IAD22-012, REQ-IAD22-013, REQ-IAD22-014, INV-022-007, REQ-UXP23-003
 */
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createAssistantApi, type AssistantApi, type AssistantStatusData } from '../assistant-api.ts';
import { AiConsentApiError, createAiConsentApi, type AiConsentApi } from '../ai-consent-api.ts';
import { AI_ACTIVATE, AI_PROFILE_FAILED, setAiNoticeLimits } from '../ai-consent-view.ts';
import {
  ASSISTANT_DISCLAIMER,
  ASSISTANT_LOG_LABEL,
  ASSISTANT_NAME_LABEL,
  ASSISTANT_AI_REQUIRED,
  ASSISTANT_NOTICE_VERSION,
  ASSISTANT_RETRY,
  ASSISTANT_SEND,
  CONSENT_REASON,
  EMPTY_BEFORE_CONSENT,
  HERD_TEXT,
  HISTORY_CLEAR,
  HISTORY_CLEARED,
  HISTORY_CLEAR_FAILED,
  LOAD_FAILED_TEXT,
  TYPING_TEXT,
  YOU_LABEL,
  AVAILABILITY_TITLE,
  globalCapNoticeFor,
  periodResetLabel,
  type QuotaPeriod,
  availabilityRows,
  disabledTexts,
  panelHeading,
  placeholderQuestion,
  questionHint,
  questionLabel,
  quotaExhaustedTexts,
  monthResetLabel,
  monthlyExhaustedTexts,
  refusalTexts,
  type AskErrorView,
  type AssistantScope,
  type QuotaView,
  type Turn,
} from '../assistant-view.ts';
import { askOnce, conversationFor, emptyConversation, refreshStatus, type Conversation } from '../assistant-session.ts';
import { AiNoticePanel } from './AiNoticePanel.tsx';
import { Button } from './Field.tsx';
import { StatusBubble } from './StatusBubble.tsx';

export type AssistantPhase = 'LOADING' | 'LOAD_ERROR' | 'DISABLED' | 'NOTICE' | 'CHAT';
const RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';

/** Selector de la Manada: solo las mascotas con lectura clínica; `goneName` anuncia que la elegida dejó de ser accesible (EDGE-022-017). */
export interface HerdSelectorProps {
  readonly pets: ReadonlyArray<{ readonly id: string; readonly name: string }>;
  readonly selectedId: string;
  readonly onSelect: (id: string) => void;
  readonly goneName: string | null;
}

export interface AssistantChatViewProps {
  readonly idPrefix: string;
  readonly scope: AssistantScope;
  readonly headingLevel: 3 | 4;
  /** Nombre de la mascota de la conversación; `null` = Manada sin mascota elegida. */
  readonly petName: string | null;
  readonly phase: AssistantPhase;
  readonly noticeOutdated: boolean;
  readonly quota: QuotaView;
  /** Estado D: el tope diario de la plataforma ya se alcanzo (`status.globalCapReached`). */
  readonly globalCapReached?: boolean;
  /** Ventana del tope global que bloquea (`status.globalCapWindow`, ai-assistant 0.5.3); ausente = periodo de la cuota. */
  readonly globalCapWindow?: QuotaPeriod | null;
  readonly turns: readonly Turn[];
  readonly draft: string;
  readonly pending: boolean;
  readonly failure: AskErrorView | null;
  readonly fieldError: string | null;
  readonly consentBusy: boolean;
  /** Aviso único abierto desde «Activar funciones de IA» (sin consentimiento). */
  readonly showNotice: boolean;
  readonly noticeError: string | null;
  /** Estado de «Borrar mi historial»: mensaje de resultado (aria-live) o error. */
  readonly historyMessage: string | null;
  readonly historyError: string | null;
  /** N y D vigentes leídos del servidor (`history`); sin ellos el aviso usa los últimos conocidos o los defectos. */
  readonly noticeLimits?: { readonly turns: number; readonly days: number };
  /** Texto de la primera línea del registro cuando aún no hay turnos (saludo, cambio de mascota o «elige una mascota»). */
  readonly emptyLog: string | null;
  /** `false`: no se puede escribir todavía (Manada sin mascota elegida o sin mascotas elegibles). */
  readonly canWrite: boolean;
  /** Manada (T3279): selector NATIVO de UNA mascota bajo el aviso fijo; `undefined` en la ficha. */
  readonly herd?: HerdSelectorProps;
  /** Manada sin mascotas elegibles: bloque con la explicación en gris y selector, campo y «Enviar» inactivos. */
  readonly noEligible?: boolean;
  readonly textareaRef: RefObject<HTMLTextAreaElement>;
  readonly onDraft: (value: string) => void;
  readonly onSubmit: () => void;
  readonly onRetry: () => void;
  readonly onAccept: () => void;
  readonly onShowNotice: () => void;
  readonly onCloseNotice: () => void;
  readonly onClearHistory: () => void;
  readonly onReload: () => void;
  readonly onReloadStatus: () => void;
}

function Heading({ level, id, children }: { readonly level: 3 | 4; readonly id: string; readonly children: ReactNode }): JSX.Element {
  const className = 'text-base font-semibold text-primary';
  return level === 3 ? (
    <h3 id={id} className={className}>
      {children}
    </h3>
  ) : (
    <h4 id={id} className={className}>
      {children}
    </h4>
  );
}

function InfoIcon(): JSX.Element {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </svg>
  );
}

function TurnView({ turn, petName, period }: { readonly turn: Turn; readonly petName: string | null; readonly period: 'DAY' | 'WEEK' | 'MONTH' }): JSX.Element {
  const refusal = turn.refused ? refusalTexts(petName ?? 'tu mascota', period) : null;
  return (
    <>
      <div className="ml-auto grid max-w-[85%] gap-1">
        <span className="text-xs font-semibold text-text-muted">{YOU_LABEL}</span>
        <p className="whitespace-pre-wrap rounded-block rounded-tr-md bg-midnight px-4 py-3 text-sm text-white [overflow-wrap:anywhere]">{turn.question}</p>
      </div>
      <div className="mr-auto grid max-w-[90%] gap-1">
        <span className="text-xs font-semibold text-text-muted">{ASSISTANT_NAME_LABEL}</span>
        <div className="rounded-block rounded-tl-md border border-hairline bg-white px-4 py-3 text-sm text-text-primary shadow-sm">
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{refusal === null ? turn.answer : refusal.answer}</p>
          {refusal === null ? null : <p className="mt-2 text-xs text-text-muted">{refusal.note}</p>}
        </div>
      </div>
    </>
  );
}

export function AssistantChatView(props: AssistantChatViewProps): JSX.Element {
  const { idPrefix: id, scope, headingLevel, petName, phase, quota, turns, draft, pending, failure, fieldError, canWrite } = props;
  const headingId = `${id}-heading`;
  const hintId = `${id}-hint`;
  const quotaId = `${id}-quota`;
  const questionId = `${id}-question`;
  const heading = <Heading level={headingLevel} id={headingId}>{panelHeading(scope, petName)}</Heading>;

  if (phase === 'LOADING') {
    return (
      <section aria-labelledby={headingId} className="grid min-w-0 gap-3" aria-busy="true">
        {heading}
        <p className="text-sm text-text-muted">Cargando…</p>
      </section>
    );
  }
  if (phase === 'LOAD_ERROR') {
    return (
      <section aria-labelledby={headingId} className="grid min-w-0 gap-3">
        {heading}
        <StatusBubble variant="error">{LOAD_FAILED_TEXT}</StatusBubble>
        <div>
          <Button variant="secondary" onClick={props.onReloadStatus}>
            {ASSISTANT_RETRY}
          </Button>
        </div>
      </section>
    );
  }
  if (phase === 'DISABLED') {
    const d = disabledTexts(scope, petName);
    return (
      <section aria-labelledby={headingId} className="grid min-w-0 gap-3">
        {heading}
        <div id={`${id}-off`} className="flex gap-3 rounded-block border border-slate-300 bg-slate-100 p-4 text-sm text-slate-800">
          <InfoIcon />
          <div className="grid gap-1">
            <p className="font-semibold">{d.title}</p>
            <p>{d.body}</p>
            <Button disabled describedBy={`${id}-off`}>
              {d.action}
            </Button>
          </div>
        </div>
      </section>
    );
  }

  const monthExhausted = failure?.kind === 'MONTHLY_QUOTA' || quota.monthlyRemaining === 0;
  const exhausted = failure?.kind === 'QUOTA' || monthExhausted || quota.remaining === 0;
  // El mensual manda sobre el diario (prototipo T3531, caso C).
  const exhaustedTexts = monthExhausted ? monthlyExhaustedTexts(scope, petName, quota.monthlyLimit, quota.monthResetsLabel) : quotaExhaustedTexts(scope, petName, quota.dailyLimit, quota.period ?? 'DAY', quota.periodResetsLabel);
  const noticePhase = phase === 'NOTICE';
  const fieldDisabled = noticePhase || pending || !canWrite || exhausted;
  const hint = noticePhase ? CONSENT_REASON : exhausted ? exhaustedTexts.hint : !canWrite ? (props.noEligible === true ? HERD_TEXT.noEligibleQuestionHint : questionHint(null)) : questionHint(petName);
  const logLine = props.noEligible === true ? null : noticePhase ? EMPTY_BEFORE_CONSENT : turns.length === 0 ? props.emptyLog : null;

  return (
    <section aria-labelledby={headingId} className="grid min-w-0 gap-4">
      {heading}
      <p className="flex gap-2 text-sm text-slate-800">
        <InfoIcon />
        <span>{ASSISTANT_DISCLAIMER}</span>
      </p>

      {props.herd === undefined ? null : (
        <div className="grid gap-1">
          <label htmlFor={`${id}-select`} className="text-sm font-semibold text-slate-800">
            {HERD_TEXT.selectLabel}
          </label>
          <select
            id={`${id}-select`}
            value={props.herd.selectedId}
            disabled={props.noEligible === true || exhausted}
            aria-describedby={`${id}-select-hint`}
            onChange={(event) => props.herd?.onSelect(event.target.value)}
            className={`min-h-[48px] w-full rounded-block border border-border-strong bg-white px-4 py-3 text-sm text-slate-800 disabled:cursor-not-allowed disabled:bg-slate-100 ${RING}`}
          >
            <option value="">{HERD_TEXT.selectPlaceholder}</option>
            {props.herd.pets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <p id={`${id}-select-hint`} className="text-xs text-text-muted">
            {props.noEligible === true ? HERD_TEXT.noEligibleSelectHint : HERD_TEXT.selectHint}
          </p>
        </div>
      )}
      {props.herd?.goneName === null || props.herd === undefined ? null : (
        <StatusBubble variant="error">
          <span className="block font-semibold">{HERD_TEXT.goneTitle(props.herd.goneName)}</span>
          <span className="block">{HERD_TEXT.goneBody}</span>
        </StatusBubble>
      )}

      {props.noEligible === true ? (
        <div id={`${id}-none`} className="flex gap-3 rounded-block border border-slate-300 bg-slate-100 p-4 text-sm text-slate-800">
          <InfoIcon />
          <div className="grid gap-1">
            <p className="font-semibold">{HERD_TEXT.noEligibleTitle}</p>
            <p>{HERD_TEXT.noEligibleBody}</p>
          </div>
        </div>
      ) : null}

      {noticePhase && props.noEligible !== true ? (
        <div className="grid gap-3 rounded-block border border-hairline bg-white p-4">
          {props.noticeOutdated ? (
            <>
              <StatusBubble variant="warning">El aviso cambió mientras lo leías. Recarga la página para leer la versión vigente.</StatusBubble>
              <div>
                <Button variant="secondary" onClick={props.onReload}>
                  Recargar la página
                </Button>
              </div>
            </>
          ) : null}
          <p className="text-sm text-slate-800">{ASSISTANT_AI_REQUIRED}</p>
          {props.showNotice ? (
            <AiNoticePanel idPrefix={id} busy={props.consentBusy || props.noticeOutdated} error={props.noticeError} onAccept={props.onAccept} onClose={props.onCloseNotice} {...(props.noticeLimits === undefined ? {} : props.noticeLimits)} />
          ) : (
            <div>
              <Button onClick={props.onShowNotice}>{AI_ACTIVATE}</Button>
            </div>
          )}
        </div>
      ) : null}

      {/* Orden de Neo (2026-12-08): la conversacion (burbujas, estados y caja de pregunta) vive en su propia tarjeta, aislada de avisos y encabezados. */}
      <div data-testid="assistant-chat-card" className="grid min-w-0 gap-3 rounded-block border border-hairline bg-slate-50 p-3 sm:p-4">
        <div id={`${id}-log`} role="log" aria-live="polite" aria-relevant="additions" aria-label={ASSISTANT_LOG_LABEL} className="grid min-h-[3rem] gap-3">
          {logLine === null ? null : <p className="text-sm text-slate-800">{logLine}</p>}
          {turns.map((turn, index) => (
            <TurnView key={index} turn={turn} petName={petName} period={quota.period ?? 'DAY'} />
          ))}
        </div>

        {pending ? <StatusBubble variant="guide">{TYPING_TEXT}</StatusBubble> : null}

        {failure === null || failure.kind === 'QUOTA' || failure.kind === 'MONTHLY_QUOTA' || failure.kind === 'QUESTION' ? null : (
          <StatusBubble variant={failure.kind === 'UNAVAILABLE' ? 'error' : 'warning'}>
            <span className="block font-semibold">{failure.title}</span>
            <span className="block">{failure.body}</span>
          </StatusBubble>
        )}
        {failure?.kind === 'QUOTA' || failure?.kind === 'MONTHLY_QUOTA' || (failure === null && exhausted && !noticePhase) ? (
          <StatusBubble variant="warning">
            <span className="block font-semibold">{exhaustedTexts.title}</span>
            <span className="block">{exhaustedTexts.body}</span>
          </StatusBubble>
        ) : null}

        <form
          className="grid gap-3"
          aria-label={`Hacer una pregunta${petName === null ? '' : ` sobre ${petName}`}`}
          onSubmit={(event) => {
            event.preventDefault();
            if (!fieldDisabled) props.onSubmit();
          }}
        >
          <div className="grid gap-1">
            <label htmlFor={questionId} className="text-sm font-semibold text-slate-800">
              {questionLabel(petName)}
            </label>
            <textarea
              id={questionId}
              ref={props.textareaRef}
              rows={3}
              maxLength={500}
              value={draft}
              disabled={fieldDisabled}
              aria-describedby={props.noEligible === true ? hintId : `${hintId} ${quotaId}`}
              {...(fieldError === null ? {} : { 'aria-invalid': true })}
              placeholder={placeholderQuestion()}
              onChange={(event) => props.onDraft(event.target.value)}
              className={`min-h-[96px] w-full rounded-block border border-border-strong bg-white px-4 py-3 text-sm text-slate-800 placeholder:text-text-muted disabled:cursor-not-allowed disabled:bg-slate-100 ${RING}`}
            />
            <p id={hintId} className="text-xs text-text-muted">
              {hint}
            </p>
            {fieldError === null ? null : <StatusBubble variant="error">{fieldError}</StatusBubble>}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={fieldDisabled}>
              {ASSISTANT_SEND}
            </Button>
            {failure?.retry === true ? (
              <Button variant="secondary" onClick={props.onRetry} disabled={pending}>
                {ASSISTANT_RETRY}
              </Button>
            ) : null}
          </div>
          {noticePhase || props.noEligible === true ? null : (
            <div id={quotaId} role="group" aria-labelledby={`${quotaId}-title`} className="grid gap-1 text-sm text-text-muted">
              <p id={`${quotaId}-title`} className="font-semibold text-slate-800">
                {AVAILABILITY_TITLE}
              </p>
              {availabilityRows(quota).map((row) => (
                <p key={row.label}>
                  <span className="font-semibold text-slate-800">{row.label}</span> {row.text}
                </p>
              ))}
              {props.globalCapReached === true ? <p>{globalCapNoticeFor(props.globalCapWindow, quota)}</p> : null}
            </div>
          )}
        </form>
      </div>

      {noticePhase || props.noEligible === true || !canWrite ? null : (
        <div className="grid gap-2">
          <div>
            <Button variant="secondary" disabled={props.consentBusy || pending || turns.length === 0} onClick={props.onClearHistory}>
              {HISTORY_CLEAR}
            </Button>
          </div>
          {props.historyMessage === null ? null : (
            <p aria-live="polite" className="text-sm text-text-muted">
              {props.historyMessage}
            </p>
          )}
          {props.historyError === null ? null : <StatusBubble variant="error">{props.historyError}</StatusBubble>}
        </div>
      )}
    </section>
  );
}

export interface AssistantChatProps {
  readonly idPrefix: string;
  readonly scope: AssistantScope;
  readonly headingLevel?: 3 | 4;
  /** Mascota de la conversación (`null` = Manada sin elegir); cambiar de mascota descarta los turnos (REQ-IAD22-014). */
  readonly pet: { readonly id: string; readonly name: string } | null;
  readonly herd?: HerdSelectorProps;
  readonly noEligible?: boolean;
  /** Texto de la primera línea del registro al elegir/cambiar de mascota (Manada). */
  readonly emptyLog?: string | null;
  /** La mascota dejó de ser accesible (404 uniforme): la Manada la quita del selector y pide elegir otra. */
  readonly onPetGone?: (petId: string) => void;
  readonly api?: AssistantApi;
  /** Consentimiento único (cliente inyectable en pruebas). */
  readonly consentApi?: AiConsentApi;
}

/** Contenedor: estado del servidor + historial del servidor de la mascota elegida (en memoria solo para pintar). La conversación se deriva por `petId`: con otra mascota se ve vacía aunque el estado aún guarde la anterior. */
export function AssistantChat({ idPrefix, scope, headingLevel = 3, pet, herd, noEligible, emptyLog, onPetGone, api: injected, consentApi: injectedConsent }: AssistantChatProps): JSX.Element {
  const api = useMemo(() => injected ?? createAssistantApi(), [injected]);
  const consentApi = useMemo(() => injectedConsent ?? createAiConsentApi(), [injectedConsent]);
  const [phase, setPhase] = useState<AssistantPhase>('LOADING');
  const [status, setStatus] = useState<AssistantStatusData | null>(null);
  const [noticeOutdated, setNoticeOutdated] = useState(false);
  const [conv, setConv] = useState<Conversation>(emptyConversation(pet?.id ?? null));
  const [pending, setPending] = useState(false);
  const [consentBusy, setConsentBusy] = useState(false);
  const [showNotice, setShowNotice] = useState(false);
  const [noticeError, setNoticeError] = useState<string | null>(null);
  const [historyMessage, setHistoryMessage] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [noticeLimits, setNoticeLimits] = useState<{ readonly turns: number; readonly days: number } | undefined>(undefined);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const currentPet = useRef(pet?.id ?? null);
  currentPet.current = pet?.id ?? null;
  const focusField = useRef(false);

  const applyStatus = (s: AssistantStatusData): void => {
    setStatus(s);
    setNoticeOutdated(s.noticeVersion !== ASSISTANT_NOTICE_VERSION);
    setPhase(!s.enabled ? 'DISABLED' : s.consentRequired || s.noticeVersion !== ASSISTANT_NOTICE_VERSION ? 'NOTICE' : 'CHAT');
  };
  const load = async (): Promise<void> => {
    setPhase('LOADING');
    try {
      applyStatus(await api.status());
    } catch {
      setPhase('LOAD_ERROR');
    }
  };
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);
  // Historial GUARDADO EN EL SERVIDOR de la mascota elegida (E1): se carga al entrar al chat y al cambiar de mascota; nunca del navegador.
  const petId = pet?.id ?? null;
  useEffect(() => {
    if ((phase !== 'CHAT' && phase !== 'NOTICE') || petId === null) return;
    let alive = true;
    api
      .history(petId)
      .then((h) => {
        // N y D vigentes del servidor (cambian en el panel de administración): los usa el aviso. Con el aviso abierto (sin consentimiento) solo se aprenden los límites; los turnos llegan vacíos.
        if (alive) {
          const limits = { turns: h.maxTurns, days: h.retentionDays };
          setAiNoticeLimits(limits);
          setNoticeLimits(limits);
        }
        if (alive && phase === 'CHAT' && currentPet.current === petId) setConv({ petId, turns: h.turns.map((t) => ({ question: t.question, answer: t.answer, refused: t.refused })), draft: '', failure: null, fieldError: null });
      })
      .catch(() => undefined); // sin historial se muestra la conversación vacía; el chat sigue funcionando
    setHistoryMessage(null);
    setHistoryError(null);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, phase, petId]);
  useEffect(() => {
    if (focusField.current && phase === 'CHAT') {
      focusField.current = false;
      textareaRef.current?.focus();
    }
  });

  const mine = conversationFor(conv, pet?.id ?? null);
  const quota: QuotaView = status === null
    ? { dailyLimit: 0, remaining: 0, monthlyLimit: 0, monthlyRemaining: 0, monthResetsLabel: monthResetLabel('') }
    : { dailyLimit: status.quota.dailyLimit, remaining: status.quota.remaining, monthlyLimit: status.monthlyQuota, monthlyRemaining: status.monthlyRemaining, monthResetsLabel: monthResetLabel(status.monthlyResetsAt ?? status.quota.resetsAt), period: status.quota.period ?? 'DAY', periodResetsLabel: periodResetLabel(status.quota.period ?? 'DAY', status.quota.resetsAt) };

  const submit = async (): Promise<void> => {
    if (pet === null || pending) return;
    setConv({ ...mine, failure: null, fieldError: null });
    setPending(true);
    try {
      const out = await askOnce(api, { pet, scope, conv: { ...mine, failure: null, fieldError: null }, dailyLimit: quota.dailyLimit, monthly: { limit: quota.monthlyLimit, resetsLabel: quota.monthResetsLabel }, window: { period: quota.period ?? 'DAY', resetsLabel: quota.periodResetsLabel ?? periodResetLabel(quota.period ?? 'DAY') }, currentPetId: () => currentPet.current });
      if (out.kind === 'STALE') return; // se cambió de mascota mientras respondía: nada cruza (REQ-IAD22-014)
      setConv(out.conv);
      if (out.kind === 'ANSWERED') {
        setStatus((s) => (s === null ? s : { ...s, quota: { ...s.quota, remaining: out.remaining } }));
        focusField.current = true;
        // El cupo mensual lo calcula el servidor (rechazos no lo gastan): se relee; si falla, queda el ultimo estado conocido.
        const fresh = await refreshStatus(api);
        if (fresh !== null) setStatus(fresh);
        return;
      }
      if (out.kind === 'INVALID') return;
      const kind = out.failure.kind;
      if (kind === 'PET_GONE') onPetGone?.(pet.id);
      else if (kind === 'DISABLED') setPhase('DISABLED');
      else if (kind === 'CONSENT') setPhase('NOTICE');
      else if (kind === 'NOTICE_OUTDATED') setNoticeOutdated(true);
      else if (kind === 'QUOTA') setStatus((s) => (s === null ? s : { ...s, quota: { ...s.quota, remaining: 0 } }));
      else if (kind === 'MONTHLY_QUOTA') setStatus((s) => (s === null ? s : { ...s, monthlyRemaining: 0 }));
      focusField.current = out.failure.retry;
    } finally {
      setPending(false);
    }
  };

  const accept = async (): Promise<void> => {
    if (consentBusy || status === null) return;
    setConsentBusy(true);
    setNoticeError(null);
    try {
      await consentApi.grant();
      focusField.current = true;
      setShowNotice(false);
      applyStatus(await api.status());
    } catch (error) {
      if (error instanceof AiConsentApiError && error.code === 'ERR-AI-NOTICE-OUTDATED') setNoticeOutdated(true);
      else setNoticeError(AI_PROFILE_FAILED);
    } finally {
      setConsentBusy(false);
    }
  };

  const clearHistory = async (): Promise<void> => {
    if (petId === null || consentBusy) return;
    setConsentBusy(true);
    setHistoryMessage(null);
    setHistoryError(null);
    try {
      await api.clearHistory(petId);
      setConv(emptyConversation(petId));
      setHistoryMessage(HISTORY_CLEARED);
    } catch {
      setHistoryError(HISTORY_CLEAR_FAILED);
    } finally {
      setConsentBusy(false);
    }
  };

  const greeting = pet === null ? HERD_TEXT.noneChosenLog : emptyLog ?? `Hola, soy el asistente de Tipi. Pregúntame lo que quieras saber de ${pet.name}.`;
  return (
    <AssistantChatView
      idPrefix={idPrefix}
      scope={scope}
      headingLevel={headingLevel}
      petName={pet?.name ?? null}
      phase={phase}
      noticeOutdated={noticeOutdated}
      quota={quota}
      globalCapReached={status?.globalCapReached === true}
      globalCapWindow={status?.globalCapWindow ?? null}
      turns={mine.turns}
      draft={mine.draft}
      pending={pending}
      failure={mine.failure}
      fieldError={mine.fieldError}
      consentBusy={consentBusy}
      showNotice={showNotice}
      noticeError={noticeError}
      historyMessage={historyMessage}
      historyError={historyError}
      {...(noticeLimits === undefined ? {} : { noticeLimits })}
      emptyLog={greeting}
      canWrite={pet !== null && noEligible !== true}
      {...(herd === undefined ? {} : { herd })}
      {...(noEligible === undefined ? {} : { noEligible })}
      textareaRef={textareaRef}
      onDraft={(draft) => setConv({ ...mine, draft, fieldError: null })}
      onSubmit={() => void submit()}
      onRetry={() => void submit()}
      onAccept={() => void accept()}
      onShowNotice={() => setShowNotice(true)}
      onCloseNotice={() => setShowNotice(false)}
      onClearHistory={() => void clearHistory()}
      onReload={() => window.location.reload()}
      onReloadStatus={() => void load()}
    />
  );
}
