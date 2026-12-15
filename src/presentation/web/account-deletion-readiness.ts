/**
 * Condición de habilitación del botón «Eliminar mi cuenta» (024, Bloque A, T3912): lógica pura y sin reloj propio (`now` entra por parámetro).
 * El botón solo se habilita con dos requisitos a la vez: contraseña no vacía y frase literal exacta (sensible a mayúsculas y sin recortar, como el guarda del servidor).
 * Orden de Neo (HUM 024): descargar el respaldo ya NO es requisito; la pantalla solo avisa que se perderá todo y sugiere descargarlo. La pantalla dice CUÁL falta;
 * las guardas del backend no cambian (INV-024-001): al enviar, la SPA obtiene el token efímero del servidor si la persona no descargó el respaldo.
 *
 * @implements REQ-CTA24-001, REQ-CTA24-002, INV-024-001
 */

/** Frase literal del contrato `DeleteAccountInput` (REQ-ACC-002 (3)); el servidor la vuelve a verificar. */
export const DELETION_PHRASE = 'ELIMINAR MI CUENTA';

/** Vigencia del permiso de respaldo en milisegundos (STATE-ACCOUNT-DELETE-001: 10 minutos; la SPA no importa `generated/`, regla de capas). */
/** (El permiso ya no habilita el botón; la SPA lo usa para renovar el token al enviar.) */
export const BACKUP_PERMISSION_TTL_MS = 10 * 60_000;

export type DeletionRequirement = 'password' | 'phrase';

export interface DeletionReadiness {
  readonly ready: boolean;
  /** Requisitos que faltan, en el orden de los pasos de la pantalla. */
  readonly missing: readonly DeletionRequirement[];
  /** Texto que explica el estado junto al botón (no depende del color). */
  readonly hint: string;
}

const HINTS: Readonly<Record<DeletionRequirement, string>> = {
  password: 'Falta escribir tu contraseña actual.',
  phrase: 'Falta escribir la frase exacta ELIMINAR MI CUENTA, en mayúsculas y sin espacios de más.',
};

export const DELETION_READY_HINT = 'Todo listo: la eliminación es definitiva y perderás todos tus datos.';

/** Fin de vigencia del permiso (ms desde época) o `null` si no hay respaldo descargado. */
export function backupExpiresAt(issuedAtMs: number | null): number | null {
  return issuedAtMs === null ? null : issuedAtMs + BACKUP_PERMISSION_TTL_MS;
}

export function deletionReadiness(input: { readonly phrase: string; readonly password: string }): DeletionReadiness {
  const missing: DeletionRequirement[] = [];
  if (input.password === '') missing.push('password');
  if (input.phrase !== DELETION_PHRASE) missing.push('phrase');
  if (missing.length === 0) return { ready: true, missing, hint: DELETION_READY_HINT };
  return { ready: false, missing, hint: missing.map((m) => HINTS[m]).join(' ') };
}
