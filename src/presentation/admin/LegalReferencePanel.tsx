/**
 * Sección «Términos y privacidad» (Feature 013, Bloque D): referencia de solo lectura de la versión vigente de los documentos públicos.
 * Lee únicamente los metadatos de `LEGAL_DOCUMENTS` (única fuente de verdad); no duplica cláusulas ni usa red.
 *
 * @implements REQ-ADM13-002, INV-ADM13-001
 */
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
    <section aria-labelledby="legal-reference-heading" className="mt-6 max-w-3xl rounded-2xl border border-slate-300 bg-white p-5 sm:p-6">
      <h2 id="legal-reference-heading" tabIndex={-1} className="break-words text-lg font-semibold text-text-primary focus:outline-none">
        Términos y privacidad
      </h2>
      <p className="mt-2 text-base text-text-primary">Versión vigente de los documentos públicos. Aquí solo se consultan; no se editan desde este portal.</p>
      {DOCS.map((doc) => {
        const meta = LEGAL_DOCUMENTS[doc.key];
        return (
          <div key={doc.key} className="mt-5">
            <h3 className="break-words text-base font-semibold text-text-primary">{doc.title}</h3>
            <dl className="mt-2 grid gap-1 text-sm text-text-primary">
              <div>
                <dt className="inline font-medium">Versión: </dt>
                <dd className="inline break-words">{meta.version}</dd>
              </div>
              <div>
                <dt className="inline font-medium">Última actualización: </dt>
                <dd className="inline break-words">{meta.updatedAt}</dd>
              </div>
              <div>
                <dt className="inline font-medium">Estado: </dt>
                <dd className="inline break-words">{STATUS_TEXT[meta.validationStatus]}</dd>
              </div>
            </dl>
            <a href={doc.href} target="_blank" rel="noopener noreferrer" className={LINK}>
              {doc.cta}
              <span className="sr-only"> (se abre en una pestaña nueva)</span>
            </a>
          </div>
        );
      })}
    </section>
  );
}
