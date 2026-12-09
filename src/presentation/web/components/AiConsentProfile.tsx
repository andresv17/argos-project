/**
 * «Mi perfil › Inteligencia artificial» (022, E1, T3441; `ai-notice-unified.md` §2): estado (activas o desactivadas, con la fecha), «Activar», «Retirar mi consentimiento» con la confirmación de lo que se borra y el
 * enlace «Cuánto tiempo se conservan tus datos». ÚNICO lugar donde se retira el consentimiento (se quitaron los botones de Escenas, Asistente y Sugerencias). `AiConsentProfileView` es presentacional.
 *
 * @implements REQ-IAD22-020, REQ-IAD22-022, REQ-IAD22-023, INV-022-014, EDGE-022-020, SC-022-012
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AiConsentApiError, createAiConsentApi, type AiConsentApi } from '../ai-consent-api.ts';
import {
  AI_NOTICE_VERSION,
  AI_OUTDATED_TEXT,
  AI_PROFILE_ACTIVATE,
  AI_PROFILE_FAILED,
  AI_PROFILE_HEADING,
  AI_PROFILE_OFF,
  AI_PROFILE_ON,
  AI_PROFILE_RETENTION_LINK,
  AI_PROFILE_SINCE,
  AI_PROFILE_WITHDRAW,
  AI_RETENTION_LINK_TO,
  AI_WITHDRAW_BODY,
  AI_WITHDRAW_CANCEL,
  AI_WITHDRAW_TITLE,
  AI_WITHDRAW_YES,
  grantedDay,
  type AiConsentData,
} from '../ai-consent-view.ts';
import { useDialogFocus } from '../dialog-focus.ts';
import { AiNoticePanel } from './AiNoticePanel.tsx';
import { Button } from './Field.tsx';
import { StatusBubble } from './StatusBubble.tsx';

export interface AiConsentProfileViewProps {
  readonly consent: AiConsentData | null;
  readonly loadFailed: boolean;
  readonly showNotice: boolean;
  readonly confirmWithdraw: boolean;
  readonly busy: boolean;
  readonly error: string | null;
  readonly onShowNotice: () => void;
  readonly onCloseNotice: () => void;
  readonly onAccept: () => void;
  readonly onAskWithdraw: () => void;
  readonly onConfirmWithdraw: () => void;
  readonly onCancelWithdraw: () => void;
}

export function AiConsentProfileView(props: AiConsentProfileViewProps): JSX.Element {
  const { consent } = props;
  const { dialogRef, triggerRef } = useDialogFocus(props.confirmWithdraw);
  const since = grantedDay(consent?.grantedAt ?? null);
  return (
    <section aria-labelledby="ai-profile-title" data-ai-consent-profile className="grid gap-3 rounded-block border border-hairline bg-white p-4 sm:p-6">
      <h2 id="ai-profile-title" className="font-display text-2xl tracking-tight text-midnight">
        {AI_PROFILE_HEADING}
      </h2>
      {props.loadFailed ? <StatusBubble variant="error">{AI_PROFILE_FAILED}</StatusBubble> : null}
      {consent === null ? null : (
        <p aria-live="polite" className="text-sm text-slate-800">
          {consent.granted ? `${AI_PROFILE_ON}${since === null ? '' : ` ${AI_PROFILE_SINCE(since)}`}.` : `${AI_PROFILE_OFF}.`}
        </p>
      )}
      {props.error === null ? null : <StatusBubble variant="error">{props.error}</StatusBubble>}
      {consent === null ? null : consent.granted ? (
        props.confirmWithdraw ? (
          <div ref={dialogRef} tabIndex={-1} role="group" aria-labelledby="ai-withdraw-title" className="grid gap-2 rounded-block border-2 border-danger bg-white p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
            <p id="ai-withdraw-title" className="text-sm font-semibold text-slate-900">
              {AI_WITHDRAW_TITLE}
            </p>
            <p className="text-sm text-slate-800">{AI_WITHDRAW_BODY}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="danger" disabled={props.busy} onClick={props.onConfirmWithdraw}>
                {AI_WITHDRAW_YES}
              </Button>
              <Button variant="secondary" onClick={props.onCancelWithdraw}>
                {AI_WITHDRAW_CANCEL}
              </Button>
            </div>
          </div>
        ) : (
          <div ref={triggerRef}>
            <Button variant="secondary" disabled={props.busy} onClick={props.onAskWithdraw}>
              {AI_PROFILE_WITHDRAW}
            </Button>
          </div>
        )
      ) : props.showNotice ? (
        <AiNoticePanel idPrefix="ai-profile" busy={props.busy} error={null} onAccept={props.onAccept} onClose={props.onCloseNotice} />
      ) : (
        <div>
          <Button disabled={props.busy} onClick={props.onShowNotice}>
            {AI_PROFILE_ACTIVATE}
          </Button>
        </div>
      )}
      <p className="text-sm">
        <Link to={AI_RETENTION_LINK_TO} className="font-semibold text-primary underline">
          {AI_PROFILE_RETENTION_LINK}
        </Link>
      </p>
    </section>
  );
}

export function AiConsentProfile({ api: injected, onChanged }: { readonly api?: AiConsentApi; readonly onChanged?: () => void }): JSX.Element {
  const api = useMemo(() => injected ?? createAiConsentApi(), [injected]);
  const [consent, setConsent] = useState<AiConsentData | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [showNotice, setShowNotice] = useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    api
      .get()
      .then((c) => alive && setConsent(c))
      .catch(() => alive && setLoadFailed(true));
    return () => {
      alive = false;
    };
  }, [api]);
  const run = async (action: () => Promise<AiConsentData>): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      setConsent(await action());
      setShowNotice(false);
      setConfirmWithdraw(false);
      onChanged?.();
    } catch (e) {
      setError(e instanceof AiConsentApiError && e.code === 'ERR-AI-NOTICE-OUTDATED' ? AI_OUTDATED_TEXT : AI_PROFILE_FAILED);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AiConsentProfileView
      consent={consent}
      loadFailed={loadFailed}
      showNotice={showNotice}
      confirmWithdraw={confirmWithdraw}
      busy={busy}
      error={error}
      onShowNotice={() => setShowNotice(true)}
      onCloseNotice={() => setShowNotice(false)}
      onAccept={() => void run(() => api.grant())}
      onAskWithdraw={() => setConfirmWithdraw(true)}
      onConfirmWithdraw={() => void run(() => api.withdraw())}
      onCancelWithdraw={() => setConfirmWithdraw(false)}
    />
  );
}

export const AI_PROFILE_NOTICE_VERSION = AI_NOTICE_VERSION;
