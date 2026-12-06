/**
 * Aceptacion de Terminos y Condiciones del registro (Feature 021, Bloque L, [GH:#149]; contrato `terms-acceptance`, REQ-REG21-001..003, INV-021-006, EDGE-021-015, EDGE-021-016).
 * - `TERMS_VERSION` es la ULTIMA y unica fuente de la version aceptada (un solo paquete para terminos y privacidad, decision de Neo): la fija el servidor y el cliente nunca la envia.
 *   Vale `0.1.0` mientras `legal-documents.ts` este provisional; no se inventa texto legal.
 * - `termsAccepted` se valida ANTES de consultar la existencia del usuario o del correo y, en Google, ANTES de consumir el estado OAuth: el 422 es el mismo exista o no el usuario.
 *   Orden fijo cuando faltan las dos casillas: primero 18+ (`requireAdultDeclaration`), despues Terminos (este modulo).
 * - Se guarda `terms_accepted_at` (reloj del servidor) y `terms_version`; sin IP ni agente de usuario.
 * - El error se declara aqui con la forma de `DomainError` (code, status, title, detail, invariantRef, field, `toProblemDetails`) porque `src/generated/` no se recompila hasta la
 *   autorizacion de Neo (T3071); al compilarse el catalogo 021 este tipo se sustituye por el generado sin cambiar el contrato HTTP.
 *
 * @implements REQ-REG21-001, REQ-REG21-002, REQ-REG21-003, INV-021-006, EDGE-021-015, EDGE-021-016, ERR-REG21-TERMS-REQUIRED
 */

import { LEGAL_DOCUMENTS } from '../legal/legal-documents.ts';

/** Version SemVer del paquete legal aceptado (terminos y privacidad comparten version). */
export const TERMS_VERSION = LEGAL_DOCUMENTS.terms.version;

/** Cuerpo `problem+json` (RFC 9457) de `ERR-REG21-TERMS-REQUIRED`. */
export interface TermsProblemDetails {
  readonly type: string;
  readonly code: 'ERR-REG21-TERMS-REQUIRED';
  readonly title: string;
  readonly status: 422;
  readonly detail: string;
  readonly invariantRef: string;
  readonly field: string | null;
  readonly instance: string | null;
}

/** 422 `ERR-REG21-TERMS-REQUIRED`: casilla ausente o distinta de `true`; mismo cuerpo siempre (sin revelar nada del usuario). */
export class TermsRequiredError extends Error {
  public readonly code = 'ERR-REG21-TERMS-REQUIRED' as const;
  public readonly title = 'Falta aceptar los Términos y Condiciones';
  public readonly status = 422 as const;
  public readonly detail = 'Para crear la cuenta debes aceptar los Términos y Condiciones.';
  public readonly invariantRef = 'REQ-REG21-002';
  public readonly field: string | null = 'termsAccepted';
  public readonly finalState = null;

  constructor() {
    super('[ERR-REG21-TERMS-REQUIRED] Para crear la cuenta debes aceptar los Términos y Condiciones.');
    this.name = 'TermsRequiredError';
  }

  public toProblemDetails(instance: string | null = null): TermsProblemDetails {
    return { type: `urn:argos:error:${this.code}`, code: this.code, title: this.title, status: this.status, detail: this.detail, invariantRef: this.invariantRef, field: this.field, instance };
  }
}

const isPlainObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Exige `termsAccepted === true` en el cuerpo y devuelve el cuerpo SIN ese campo (el resto lo valida el esquema cerrado vigente). Un cuerpo que no es un objeto no se toca: lo rechaza
 * el esquema siguiente con su error de siempre. Ausente, `false`, `null`, cadenas y numeros dan el MISMO 422.
 * @implements REQ-REG21-002, EDGE-021-015, ERR-REG21-TERMS-REQUIRED
 */
export function requireTermsAcceptance(input: unknown): unknown {
  if (!isPlainObject(input)) return input;
  const { termsAccepted, ...rest } = input;
  if (termsAccepted !== true) throw new TermsRequiredError();
  return rest;
}
