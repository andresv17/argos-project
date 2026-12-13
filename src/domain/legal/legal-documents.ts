/**
 * Metadatos y versión de los documentos legales públicos (`/terminos`, `/privacidad`). ÚNICA fuente de verdad de la versión legal (Feature 013, D13-01, Q13-01 = B).
 * Módulo puro, sin imports. El texto de las cláusulas vive en `src/presentation/web/content/legal/`; aquí solo versión y metadatos.
 * Valores iniciales idénticos a los vigentes antes de la migración (Q13-03: se conserva `0.1.0` y los placeholders literales; texto sujeto a revisión legal, T1803).
 *
 * @implements REQ-LEG13-001, REQ-LEG13-002, INV-LEG13-001, SC-013-001
 */

/** Estado de validación jurídica del documento (solo informativo; lo cambia Neo, T1803). */
export type LegalValidationStatus = 'PENDING_LEGAL_VALIDATION' | 'VALIDATED';

export interface LegalDocumentMeta {
  /** SemVer del texto. */
  readonly version: string;
  readonly updatedAt: string;
  readonly owner: string;
  readonly jurisdiction: string;
  readonly contact: string;
  readonly validationStatus: LegalValidationStatus;
}

export const LEGAL_DOCUMENTS = {
  terms: {
    // 023 (D23-06 A, T3519): 0.2.0 menciona que la fecha de nacimiento se pide solo para confirmar la edad. Un solo paquete legal (021): `privacy` sube a 0.2.0 solo por el numero; su TEXTO no cambia (lo fija t3519).
    version: '0.2.0',
    updatedAt: '[FECHA DE ÚLTIMA ACTUALIZACIÓN]',
    owner: '[NOMBRE DEL RESPONSABLE O PROYECTO]',
    jurisdiction: '[PAÍS / JURISDICCIÓN]',
    contact: 'contacto@tipi.pet',
    validationStatus: 'PENDING_LEGAL_VALIDATION',
  },
  privacy: {
    version: '0.2.0',
    updatedAt: '[FECHA DE ÚLTIMA ACTUALIZACIÓN]',
    owner: '[NOMBRE DEL RESPONSABLE O PROYECTO]',
    jurisdiction: '[PAÍS / JURISDICCIÓN]',
    contact: 'contacto@tipi.pet',
    validationStatus: 'PENDING_LEGAL_VALIDATION',
  },
} as const satisfies Readonly<Record<'terms' | 'privacy', LegalDocumentMeta>>;
