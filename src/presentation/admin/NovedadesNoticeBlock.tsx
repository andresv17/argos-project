/**
 * Aviso de Novedades por correo en `/admin → Parámetros → Correo de Tipi` (023, Bloque J, B-3, [GH:#113]; contrato `admin-novedades-notice` 0.1.0 APPROVED). Solo `SUPER_ADMIN` (lo decide `ParametersPanel`; el servidor autoriza igual).
 * Interfaz mínima: se elige una versión del contenido de la página (`content/novedades.json`), se ve su titular (el mismo que recibe el servidor, B-2), se marca la confirmación y se envía. Repetir la misma versión continúa con los que faltan.
 * No muestra correos ni nombres: solo los cuatro conteos de la respuesta.
 *
 * @implements REQ-INV23-028
 */
import { useState } from 'react';
import { NOVEDADES } from '../../domain/novedades/novedades-content.ts';
import type { NovedadEntry } from '../../domain/novedades/novedades.ts';
import { FIELD_LABEL, OUTLINE, PRIMARY, SELECT_FIELD } from './param-ui.tsx';
import { sendNovedadesNotice, type NoticeOutcome } from './novedades-notice-api.ts';
import { StatusBubble } from './StatusBubble.tsx';

export const NOTICE_TEXT = {
  title: 'Avisar de una versión por correo',
  hint: 'Envía un correo a quienes activaron «Novedades de Tipi». Solo sale una versión publicada en la página y con su titular. Repetir el envío continúa con quienes faltan y no duplica a nadie.',
  version: 'Versión',
  headline: 'Titular que recibirán',
  confirm: 'Entiendo que se enviará un correo a las personas suscritas.',
  send: 'Enviar aviso',
  sending: 'Enviando…',
  empty: 'Todavía no hay versiones publicadas.',
  paused: 'El envío de correos está en pausa o sin conectar. No se envió nada. Revisa el modo de envío arriba.',
  forbidden: 'Tu rol no puede enviar este aviso.',
  notPublished: 'Esa versión no está publicada en la página de Novedades. No se envió nada.',
  failed: 'No pudimos enviar el aviso. Inténtalo de nuevo en un momento.',
} as const;

/** Mensaje de resultado (puro): solo conteos, nunca direcciones. */
export function noticeMessage(outcome: NoticeOutcome): { readonly variant: 'success' | 'warning' | 'error'; readonly text: string } {
  switch (outcome.kind) {
    case 'OK': {
      const { sent, failed, capReached } = outcome.value;
      const base = `Aviso enviado a ${sent} ${sent === 1 ? 'persona' : 'personas'}${failed > 0 ? `; ${failed} ${failed === 1 ? 'no se pudo enviar' : 'no se pudieron enviar'}` : ''}.`;
      return capReached ? { variant: 'warning', text: `${base} Se llegó al tope por envío: repite el aviso para continuar con quienes faltan.` } : { variant: failed > 0 ? 'warning' : 'success', text: base };
    }
    case 'PAUSED':
      return { variant: 'warning', text: NOTICE_TEXT.paused };
    case 'FORBIDDEN':
      return { variant: 'error', text: NOTICE_TEXT.forbidden };
    case 'NOT_PUBLISHED':
      return { variant: 'error', text: NOTICE_TEXT.notPublished };
    default:
      return { variant: 'error', text: NOTICE_TEXT.failed };
  }
}

export function NovedadesNoticeView({ entries, version, confirmed, busy, message, onVersion, onConfirmed, onSend }: {
  readonly entries: readonly NovedadEntry[];
  readonly version: string;
  readonly confirmed: boolean;
  readonly busy: boolean;
  readonly message: ReturnType<typeof noticeMessage> | null;
  readonly onVersion: (version: string) => void;
  readonly onConfirmed: (value: boolean) => void;
  readonly onSend: () => void;
}): JSX.Element {
  const selected = entries.find((entry) => entry.version === version) ?? entries[0];
  return (
    <section aria-labelledby="novedades-notice-title" data-testid="novedades-notice" className="grid min-w-0 gap-3 border-t border-slate-200 pt-5">
      <h3 id="novedades-notice-title" className="text-base font-semibold text-midnight">
        {NOTICE_TEXT.title}
      </h3>
      <p className="text-sm text-text-muted">{NOTICE_TEXT.hint}</p>
      {selected === undefined ? (
        <p className="text-sm text-text-muted">{NOTICE_TEXT.empty}</p>
      ) : (
        <>
          <div className="grid gap-1">
            <label htmlFor="novedades-notice-version" className={FIELD_LABEL}>
              {NOTICE_TEXT.version}
            </label>
            <select id="novedades-notice-version" value={selected.version} onChange={(event) => onVersion(event.target.value)} className={SELECT_FIELD}>
              {entries.map((entry) => (
                <option key={entry.version} value={entry.version}>
                  {entry.version}
                </option>
              ))}
            </select>
          </div>
          <p className="text-sm text-text-primary">
            <span className="font-semibold text-midnight">{NOTICE_TEXT.headline}: </span>
            <span data-testid="novedades-notice-headline">{selected.headline}</span>
          </p>
          <label className="flex min-h-12 items-start gap-3 text-sm text-text-primary">
            <input type="checkbox" checked={confirmed} onChange={(event) => onConfirmed(event.target.checked)} className="mt-1 h-5 w-5 shrink-0" />
            <span>{NOTICE_TEXT.confirm}</span>
          </label>
          <div>
            <button type="button" onClick={onSend} disabled={!confirmed || busy} aria-disabled={!confirmed || busy} className={`${confirmed && !busy ? PRIMARY : OUTLINE} disabled:cursor-not-allowed disabled:opacity-60`}>
              {busy ? NOTICE_TEXT.sending : NOTICE_TEXT.send}
            </button>
          </div>
        </>
      )}
      {message === null ? null : <StatusBubble variant={message.variant}>{message.text}</StatusBubble>}
    </section>
  );
}

export function NovedadesNoticeBlock({ onSessionLost, entries = NOVEDADES }: { readonly onSessionLost: () => void; readonly entries?: readonly NovedadEntry[] }): JSX.Element {
  const [version, setVersion] = useState(entries[0]?.version ?? '');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<ReturnType<typeof noticeMessage> | null>(null);
  const send = async (): Promise<void> => {
    const selected = entries.find((entry) => entry.version === version) ?? entries[0];
    if (selected === undefined || !confirmed || busy) return;
    setBusy(true);
    setMessage(null);
    const outcome = await sendNovedadesNotice({ version: selected.version, headline: selected.headline });
    setBusy(false);
    if (outcome.kind === 'SESSION_LOST') return onSessionLost();
    setConfirmed(false); // cada envío pide su propia confirmación
    setMessage(noticeMessage(outcome));
  };
  return <NovedadesNoticeView entries={entries} version={version} confirmed={confirmed} busy={busy} message={message} onVersion={setVersion} onConfirmed={setConfirmed} onSend={() => void send()} />;
}
