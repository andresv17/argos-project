/**
 * Términos de uso públicos (`/terminos`). Solo compone: el texto vive en `content/legal/terms-content.ts` y los metadatos y la versión en `src/domain/legal/legal-documents.ts`
 * (Feature 013, D13-01). Sin props, sin sesión, sin API.
 *
 * @implements REQ-LEG10-001, REQ-LEG10-003, REQ-LEG10-005, INV-LEG10-001, EDGE-010-004, SC-010-011, REQ-LEG13-001, REQ-LEG13-003, SC-013-002
 */
import { LEGAL_DOCUMENTS } from '../../../domain/legal/legal-documents.ts';
import { LegalContent } from '../components/LegalContent.tsx';
import { TERMS_CONTENT } from '../content/legal/terms-content.ts';

export function TermsPage(): JSX.Element {
  return <LegalContent content={TERMS_CONTENT} meta={LEGAL_DOCUMENTS.terms} />;
}
