/**
 * Política de privacidad pública (`/privacidad`). Solo compone: el texto vive en `content/legal/privacy-content.ts` y los metadatos y la versión en
 * `src/domain/legal/legal-documents.ts` (Feature 013, D13-01). Sin props, sin sesión, sin API.
 *
 * @implements REQ-LEG10-001, REQ-LEG10-003, REQ-LEG10-005, INV-LEG10-001, EDGE-010-004, SC-010-011, REQ-LEG13-001, REQ-LEG13-003, SC-013-002
 */
import { LEGAL_DOCUMENTS } from '../../../domain/legal/legal-documents.ts';
import { LegalContent } from '../components/LegalContent.tsx';
import { PRIVACY_CONTENT } from '../content/legal/privacy-content.ts';

export function PrivacyPolicyPage(): JSX.Element {
  return <LegalContent content={PRIVACY_CONTENT} meta={LEGAL_DOCUMENTS.privacy} />;
}
