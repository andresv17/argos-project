/**
 * Correo ya en uso (Feature 023, Bloque A, enmienda E1, [GH:#169]; contrato `auth-registration` 0.2.0 y catalogo 0.2.0 APPROVED por Neo; REQ-AUT23-009, INV-023-010, EDGE-023-019, EDGE-023-020).
 * - Un correo normalizado tiene un solo titular entre `users.email` y `auth_identities.email`; quien lo pide estando en uso recibe 409 `ERR-AUTH23-EMAIL-IN-USE` con el mismo cuerpo siempre.
 * - El error se declara aqui con la forma de `DomainError` (code, status, title, detail, invariantRef, field, `toProblemDetails`) porque `src/generated/` aun no compila la 023 (el script `compile-contracts.sh`
 *   no tiene rama `--feature 023`); al compilarse el catalogo 023 este tipo se sustituye por el generado sin cambiar el contrato HTTP (mismo precedente que `TermsRequiredError`, 021).
 * - Sin revelar el titular: el mensaje es el del catalogo (detailTemplate) y el campo es `email`.
 *
 * @implements REQ-AUT23-009, INV-023-010, ERR-AUTH23-EMAIL-IN-USE
 */

/** Cuerpo `problem+json` (RFC 9457) de `ERR-AUTH23-EMAIL-IN-USE`. */
export interface EmailInUseProblemDetails {
  readonly type: string;
  readonly code: 'ERR-AUTH23-EMAIL-IN-USE';
  readonly title: string;
  readonly status: 409;
  readonly detail: string;
  readonly invariantRef: string;
  readonly field: string | null;
  readonly instance: string | null;
}

/** Texto visible exacto (aprobado por Neo): «El correo seleccionado ya está en uso». */
export const EMAIL_IN_USE_MESSAGE = 'El correo seleccionado ya está en uso.';

export class EmailInUseError extends Error {
  public readonly code = 'ERR-AUTH23-EMAIL-IN-USE' as const;
  public readonly title = 'Correo ya en uso';
  public readonly status = 409 as const;
  public readonly detail = EMAIL_IN_USE_MESSAGE;
  public readonly invariantRef = 'INV-023-010';
  public readonly field: string | null = 'email';
  public readonly finalState = null;

  constructor() {
    super(`[ERR-AUTH23-EMAIL-IN-USE] ${EMAIL_IN_USE_MESSAGE}`);
    this.name = 'EmailInUseError';
  }

  public toProblemDetails(instance: string | null = null): EmailInUseProblemDetails {
    return { type: `urn:argos:error:${this.code}`, code: this.code, title: this.title, status: this.status, detail: this.detail, invariantRef: this.invariantRef, field: this.field, instance };
  }
}

/** Fuente del correo principal (D23-20). */
export type PrimaryEmailSource = 'LOCAL' | 'GOOGLE';

export interface SelfEmails {
  readonly primarySource: PrimaryEmailSource;
  readonly local: { readonly address: string; readonly verified: boolean } | null;
  readonly google: { readonly address: string } | null;
  /** E3 (D23-24, contrato 0.4.0): `birth_date IS NOT NULL`. Es lo UNICO de la fecha que sale (INV-023-001): nunca la fecha, la edad ni un rango. */
  readonly birthDateSet: boolean;
}

/**
 * Correo principal efectivo (REQ-AUT23-012, funcion pura): el elegido si existe; si falta (p. ej. se desvinculo Google o la cuenta no tiene correo local), la otra fuente; sin ninguna, `null`.
 * @implements REQ-AUT23-012
 */
export function resolvePrimaryEmail(emails: Pick<SelfEmails, 'primarySource' | 'local' | 'google'>): { readonly source: PrimaryEmailSource; readonly address: string } | null {
  const local = emails.local === null ? null : { source: 'LOCAL' as const, address: emails.local.address };
  const google = emails.google === null ? null : { source: 'GOOGLE' as const, address: emails.google.address };
  const chosen = emails.primarySource === 'GOOGLE' ? google : local;
  return chosen ?? local ?? google;
}
