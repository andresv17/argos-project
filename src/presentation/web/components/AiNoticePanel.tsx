/**
 * Aviso UNICO de IA `ai-1` (022, E1, T3441; `ai-notice-unified.md` §1): cuerpo del aviso y botón «Acepto». Lo usan el aviso para usuarios existentes (banner), «Activar funciones de IA» de Sugerencias y Asistente
 * y «Mi perfil › Inteligencia artificial». Texto siempre como texto; el detalle largo vive en Términos y Condiciones y en la Política de Privacidad. Pendiente de revisión jurídica (J1–J5, T3453).
 *
 * @implements REQ-IAD22-006, REQ-IAD22-012, REQ-IAD22-020, REQ-IAD22-022, EDGE-022-020, EDGE-022-021
 */
import { AI_CLOSE, AI_NOTICE_ACCEPT, AI_NOTICE_LEGAL_PENDING, AI_NOTICE_TITLE, aiNoticeParagraphs } from '../ai-consent-view.ts';
import { Button } from './Field.tsx';
import { NoticeLegalLine } from './NoticeLegalLine.tsx';
import { StatusBubble } from './StatusBubble.tsx';

export interface AiNoticePanelProps {
  readonly idPrefix: string;
  readonly busy: boolean;
  readonly error: string | null;
  readonly onAccept: () => void;
  readonly onClose?: () => void;
  /** Valores vigentes de N y D si se conocen (defecto 10 y 30). */
  readonly turns?: number;
  readonly days?: number;
}

/** Solo el cuerpo del aviso (alta: «Ver aviso»); el botón «Acepto» es de los avisos para usuarios existentes. */
export function AiNoticeText({ turns, days }: { readonly turns?: number; readonly days?: number }): JSX.Element {
  return (
    <div role="region" aria-label={AI_NOTICE_TITLE} className="grid gap-2 rounded-block border border-hairline bg-white p-3">
      <h4 className="text-sm font-semibold text-primary">{AI_NOTICE_TITLE}</h4>
      {aiNoticeParagraphs(turns, days).map((p, i) => (
        <p key={i} className="text-sm text-slate-800">
          {p.lead === null ? null : <strong>{p.lead} </strong>}
          {p.text}
        </p>
      ))}
      <NoticeLegalLine lead="El detalle de cada función está en los" />
      <p className="text-xs text-text-muted">{AI_NOTICE_LEGAL_PENDING}</p>
    </div>
  );
}

export function AiNoticePanel({ idPrefix, busy, error, onAccept, onClose, turns, days }: AiNoticePanelProps): JSX.Element {
  const titleId = `${idPrefix}-ai-notice-title`;
  return (
    <div role="group" aria-labelledby={titleId} className="grid gap-3 rounded-block border border-hairline bg-white p-4">
      <h4 id={titleId} className="text-sm font-semibold text-primary">
        {AI_NOTICE_TITLE}
      </h4>
      {aiNoticeParagraphs(turns, days).map((p, i) => (
        <p key={i} className="text-sm text-slate-800">
          {p.lead === null ? null : <strong>{p.lead} </strong>}
          {p.text}
        </p>
      ))}
      <NoticeLegalLine lead="El detalle de cada función está en los" />
      <p className="text-xs text-text-muted">{AI_NOTICE_LEGAL_PENDING}</p>
      {error === null ? null : <StatusBubble variant="error">{error}</StatusBubble>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} onClick={onAccept}>
          {AI_NOTICE_ACCEPT}
        </Button>
        {onClose === undefined ? null : (
          <Button variant="secondary" onClick={onClose}>
            {AI_CLOSE}
          </Button>
        )}
      </div>
    </div>
  );
}
