/**
 * Segunda línea del aviso corto de IA (`ai-notice-retention.md` §6.1, aprobado por Neo): frase + enlaces a Términos y Condiciones y Política de Privacidad (rutas existentes, pestaña nueva
 * para no perder el consentimiento en curso).
 *
 * @implements REQ-IAD22-001, REQ-SUG22-005
 */
import { NOTICE_LEGAL_LINKS } from '../assistant-view.ts';

const LINK = 'font-semibold text-primary underline focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';

export function NoticeLegalLine({ lead }: { readonly lead: string }): JSX.Element {
  return (
    <p className="text-sm text-slate-800">
      {lead}{' '}
      <a href={NOTICE_LEGAL_LINKS.terms.to} target="_blank" rel="noopener" className={LINK}>
        {NOTICE_LEGAL_LINKS.terms.label}
      </a>{' '}
      y la{' '}
      <a href={NOTICE_LEGAL_LINKS.privacy.to} target="_blank" rel="noopener" className={LINK}>
        {NOTICE_LEGAL_LINKS.privacy.label}
      </a>
      .
    </p>
  );
}
