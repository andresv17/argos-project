/**
 * Errores `problem+json` (RFC 9457) del acceso con contraseña y del perfil propio del administrador (feature 021, Bloques O e I-bis). El compilador de contratos aún no emite el contrato
 * `admin-credentials` (T3111, pendiente de Neo) ni la parte editable de `admin-profile`, así que los códigos se declaran aquí con la misma forma que `AvatarProblemError` y la capa HTTP los
 * traduce. `ERR-ADM21-PASSWORD-CHANGE-REQUIRED` es el código del anexo (§4); `ERR-ADM21-PRECONDITION-REQUIRED` (428, EDGE-021-032: `PUT` sin `If-Match`) es el código del contrato `admin-profile`
 * (`errors/admin-profile.error-catalog.json`, T3131).
 *
 * @implements REQ-ADM21-012, REQ-ADM21-005, INV-021-011, EDGE-021-032
 */

export type AdminProblemCode = 'ERR-ADM21-PASSWORD-CHANGE-REQUIRED' | 'ERR-ADM21-PRECONDITION-REQUIRED';

const ENTRIES: Readonly<Record<AdminProblemCode, { readonly status: 403 | 428; readonly title: string; readonly detail: string; readonly invariantRef: string }>> = {
  'ERR-ADM21-PASSWORD-CHANGE-REQUIRED': {
    status: 403,
    title: 'Cambio de contraseña obligatorio',
    detail: 'Debes cambiar la contraseña temporal antes de usar el portal de administración.',
    invariantRef: 'INV-021-011',
  },
  'ERR-ADM21-PRECONDITION-REQUIRED': {
    status: 428,
    title: 'Precondición requerida',
    detail: 'La petición debe incluir If-Match con la versión vigente.',
    invariantRef: 'EDGE-021-032',
  },
};

export interface AdminProblemDetails {
  readonly type: string;
  readonly code: AdminProblemCode;
  readonly title: string;
  readonly status: 403 | 428;
  readonly detail: string;
  readonly invariantRef: string;
  readonly field: string | null;
  readonly instance: string | null;
}

/** Cuerpo fijo del catálogo; nunca refleja datos de la petición. */
export class AdminProblemError extends Error {
  public readonly status: 403 | 428;
  public readonly title: string;
  public readonly detail: string;
  public readonly invariantRef: string;
  public readonly field: string | null;
  public readonly finalState = null;

  constructor(public readonly code: AdminProblemCode) {
    const entry = ENTRIES[code];
    super(`[${code}] ${entry.detail}`);
    this.name = 'AdminProblemError';
    this.status = entry.status;
    this.title = entry.title;
    this.detail = entry.detail;
    this.invariantRef = entry.invariantRef;
    this.field = null;
  }

  public toProblemDetails(instance: string | null = null): AdminProblemDetails {
    return { type: `urn:argos:error:${this.code}`, code: this.code, title: this.title, status: this.status, detail: this.detail, invariantRef: this.invariantRef, field: this.field, instance };
  }
}
