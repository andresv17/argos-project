/**
 * Sección «Términos y privacidad» (Feature 013, Bloque D): referencia de solo lectura de la versión vigente de los documentos públicos.
 * Lee únicamente los metadatos de `LEGAL_DOCUMENTS` (única fuente de verdad); no duplica cláusulas ni usa red.
 *
 * @implements REQ-ADM13-002, INV-ADM13-001
 */
import { AdminIcon } from './admin-icons.tsx';
import { LEGAL_DOCUMENTS, type LegalValidationStatus } from '../../domain/legal/legal-documents.ts';

const STATUS_TEXT: Readonly<Record<LegalValidationStatus, string>> = {
  PENDING_LEGAL_VALIDATION: 'Pendiente de validación legal',
  VALIDATED: 'Validado',
};

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const LINK = `inline-flex min-h-12 items-center text-sm font-semibold text-primary underline underline-offset-4 ${FOCUS_RING}`;

const DOCS = [
  { key: 'terms', title: 'Términos de uso', cta: 'Abrir Términos de uso', href: '/terminos' },
  { key: 'privacy', title: 'Política de privacidad', cta: 'Abrir Política de privacidad', href: '/privacidad' },
] as const;

export function LegalReferencePanel(): JSX.Element {
  return (
    <section aria-labelledby="legal-reference-heading" className="mt-6 max-w-3xl rounded-3xl border border-hairline bg-white p-6 shadow-sm md:p-8 lg:max-w-none">
      <h2 id="legal-reference-heading" tabIndex={-1} className="break-words font-display text-2xl text-midnight focus:outline-none">
        Términos y privacidad
      </h2>
      <p className="mt-2 text-base text-text-primary">Versión vigente de los documentos públicos. Aquí solo se consultan; no se editan desde este portal.</p>
      {DOCS.map((doc) => {
        const meta = LEGAL_DOCUMENTS[doc.key];
        return (
          <div key={doc.key} className="mt-5 min-w-0 rounded-2xl border border-slate-100 bg-slate-50/50 p-5">
            <h3 className="break-words font-display text-lg text-midnight">{doc.title}</h3>
            <dl className="mt-3 grid gap-1 text-sm text-text-primary">
              <div className="flex flex-wrap justify-between gap-x-3">
                <dt className="text-text-muted">Versión: </dt>
                <dd className="break-words font-semibold">{meta.version}</dd>
              </div>
              <div className="flex flex-wrap justify-between gap-x-3">
                <dt className="text-text-muted">Última actualización: </dt>
                <dd className="break-words font-semibold">{meta.updatedAt}</dd>
              </div>
              <div className="flex flex-wrap justify-between gap-x-3">
                <dt className="text-text-muted">Estado: </dt>
                <dd className="break-words font-semibold">{STATUS_TEXT[meta.validationStatus]}</dd>
              </div>
            </dl>
            <a href={doc.href} target="_blank" rel="noopener noreferrer" className={LINK}>
              {doc.cta}
              <AdminIcon name="external" className="ml-1.5 h-4 w-4" />
              <span className="sr-only"> (se abre en una pestaña nueva)</span>
            </a>
          </div>
        );
      })}
    </section>
  );
}
