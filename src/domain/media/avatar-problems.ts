/**
 * Errores 422 de la foto de perfil sin recorte (feature 021, Bloque N, `[GH:#148]`; catálogo `avatar-focus.error-catalog.json` 0.1.0; REQ-PRF21-007, REQ-PRF21-008, EDGE-021-022, EDGE-021-023).
 * El compilador de contratos aún no emite el catálogo de la 021, así que se declaran aquí con la misma forma que `TermsRequiredError` (cuerpo `problem+json`, RFC 9457) y la capa HTTP los traduce.
 *
 * @implements REQ-PRF21-007, REQ-PRF21-008, EDGE-021-022, EDGE-021-023, ERR-PRF21-AVATAR-FOCUS-INVALID, ERR-PRF21-AVATAR-IMAGE-INVALID
 */

export type AvatarProblemCode = 'ERR-PRF21-AVATAR-FOCUS-INVALID' | 'ERR-PRF21-AVATAR-IMAGE-INVALID';

export interface AvatarProblemDetails {
  readonly type: string;
  readonly code: AvatarProblemCode;
  readonly title: string;
  readonly status: 422;
  readonly detail: string;
  readonly invariantRef: string;
  readonly field: string | null;
  readonly instance: string | null;
}

const ENTRIES: Readonly<Record<AvatarProblemCode, { readonly title: string; readonly detail: string; readonly invariantRef: string; readonly field: string | null }>> = {
  'ERR-PRF21-AVATAR-FOCUS-INVALID': {
    title: 'Punto de encuadre no válido',
    detail: 'El punto de encuadre debe tener dos valores enteros entre 0 y 100.',
    invariantRef: 'REQ-PRF21-007',
    field: 'focus',
  },
  'ERR-PRF21-AVATAR-IMAGE-INVALID': {
    title: 'La foto no se puede usar',
    detail: 'La foto está dañada o es demasiado grande en píxeles. Prueba con otra imagen.',
    invariantRef: 'REQ-PRF21-008',
    field: null,
  },
};

/** 422 con el cuerpo fijo del catálogo; nunca refleja datos de la petición. */
export class AvatarProblemError extends Error {
  public readonly status = 422 as const;
  public readonly title: string;
  public readonly detail: string;
  public readonly invariantRef: string;
  public readonly field: string | null;
  public readonly finalState = null;

  constructor(public readonly code: AvatarProblemCode) {
    const entry = ENTRIES[code];
    super(`[${code}] ${entry.detail}`);
    this.name = 'AvatarProblemError';
    this.title = entry.title;
    this.detail = entry.detail;
    this.invariantRef = entry.invariantRef;
    this.field = entry.field;
  }

  public toProblemDetails(instance: string | null = null): AvatarProblemDetails {
    return { type: `urn:argos:error:${this.code}`, code: this.code, title: this.title, status: this.status, detail: this.detail, invariantRef: this.invariantRef, field: this.field, instance };
  }
}
