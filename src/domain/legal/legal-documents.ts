/**
 * Metadatos y versión de los documentos legales públicos (`/terminos`, `/privacidad`). ÚNICA fuente de verdad de la versión legal (Feature 013, D13-01, Q13-01 = B).
 * Módulo puro, sin imports. El texto de las cláusulas vive en `src/presentation/web/content/legal/`; aquí solo versión y metadatos.
 * Valores iniciales idénticos a los vigentes antes de la migración (Q13-03: se conservo `0.1.0` y los placeholders literales hasta 024, que fija la jurisdiccion en `República de Colombia`; texto sujeto a revisión legal, T1803).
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
    // 024 (Bloque B, T3940): el paquete legal es uno solo (021, REQ-REG21-003): `terms` sube a 0.3.0 con `privacy` (jurisdiccion fijada en ambos). Antes, 023 (D23-06 A, T3519): 0.2.0 menciona que la fecha de nacimiento se pide solo para confirmar la edad. Un solo paquete legal (021): `privacy` sube a 0.2.0 solo por el numero; su TEXTO no cambia (lo fija t3519).
    version: '0.3.0',
    updatedAt: '[FECHA DE ÚLTIMA ACTUALIZACIÓN]',
    owner: '[NOMBRE DEL RESPONSABLE O PROYECTO]',
    jurisdiction: 'República de Colombia',
    contact: 'contacto@tipi.pet',
    validationStatus: 'PENDING_LEGAL_VALIDATION',
  },
  privacy: {
    // 024 (Bloque B, T3940, D24-15, MINOR): finalidad generica de datos tecnicos y medicion agregada, cookie tecnica del estado de la solicitud (D24-09) y jurisdiccion fijada; `terms` conserva 0.2.0 (su texto no cambia).
    version: '0.3.0',
    updatedAt: '[FECHA DE ÚLTIMA ACTUALIZACIÓN]',
    owner: '[NOMBRE DEL RESPONSABLE O PROYECTO]',
    jurisdiction: 'República de Colombia',
    contact: 'contacto@tipi.pet',
    validationStatus: 'PENDING_LEGAL_VALIDATION',
  },
} as const satisfies Readonly<Record<'terms' | 'privacy', LegalDocumentMeta>>;
