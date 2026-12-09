/**
 * Aviso/enlace ÚNICO y no bloqueante para usuarios existentes sin consentimiento de IA (022, E1, T3441; EDGE-022-020, EDGE-022-021, SC-022-012; `ai-notice-unified.md` §2): abre el mismo aviso `ai-1` con «Acepto».
 * No aparece si el consentimiento ya está concedido ni si falla la lectura; descartable por sesión (sin almacenamiento del navegador: se pierde al recargar). Copia del banner PENDIENTE /sati.
 *
 * @implements REQ-IAD22-021, REQ-IAD22-022, EDGE-022-020, EDGE-022-021, SC-022-012
 */
import { useEffect, useMemo, useState } from 'react';
import { createAiConsentApi, type AiConsentApi } from '../ai-consent-api.ts';
import { AI_ACTIVATE, AI_BANNER_TEXT, AI_PROFILE_FAILED } from '../ai-consent-view.ts';
import { AiNoticePanel } from './AiNoticePanel.tsx';
import { Button } from './Field.tsx';

export function AiConsentBanner({ api: injected }: { readonly api?: AiConsentApi }): JSX.Element | null {
  const api = useMemo(() => injected ?? createAiConsentApi(), [injected]);
  const [granted, setGranted] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    api
      .get()
      .then((c) => alive && setGranted(c.granted))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [api]);
  if (granted !== false) return null;
  const accept = (): void => {
    if (busy) return;
    setBusy(true);
    setError(null);
    api
      .grant()
      .then((c) => setGranted(c.granted))
      .catch(() => setError(AI_PROFILE_FAILED))
      .finally(() => setBusy(false));
  };
  return (
    <aside aria-label="Funciones de inteligencia artificial" data-ai-consent-banner className="grid gap-3 rounded-block border border-hairline bg-accent-soft p-4">
      <p className="text-sm text-slate-800">{AI_BANNER_TEXT}</p>
      {open ? (
        <AiNoticePanel idPrefix="ai-banner" busy={busy} error={error} onAccept={accept} onClose={() => setOpen(false)} />
      ) : (
        <div>
          <Button variant="secondary" onClick={() => setOpen(true)}>
            {AI_ACTIVATE}
          </Button>
        </div>
      )}
    </aside>
  );
}
