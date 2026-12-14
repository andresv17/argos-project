/**
 * Condición de habilitación del botón «Eliminar mi cuenta» (024, Bloque A, T3912): lógica pura y sin reloj propio (`now` entra por parámetro).
 * El botón solo se habilita con los tres requisitos a la vez: respaldo descargado con permiso vigente (10 min), contraseña no vacía y frase literal
 * exacta (sensible a mayúsculas y sin recortar, como el guarda del servidor). La pantalla dice CUÁL falta; las guardas del backend no cambian (INV-024-001).
 *
 * @implements REQ-CTA24-001, REQ-CTA24-002, INV-024-001
 */

/** Frase literal del contrato `DeleteAccountInput` (REQ-ACC-002 (3)); el servidor la vuelve a verificar. */
export const DELETION_PHRASE = 'ELIMINAR MI CUENTA';

/** Vigencia del permiso de respaldo en milisegundos (STATE-ACCOUNT-DELETE-001: 10 minutos; la SPA no importa `generated/`, regla de capas). */
export const BACKUP_PERMISSION_TTL_MS = 10 * 60_000;

export type DeletionRequirement = 'backup' | 'backup-expired' | 'password' | 'phrase';

export interface DeletionReadiness {
  readonly ready: boolean;
  /** Requisitos que faltan, en el orden de los pasos de la pantalla. */
  readonly missing: readonly DeletionRequirement[];
  /** Texto que explica el estado junto al botón (no depende del color). */
  readonly hint: string;
}

const HINTS: Readonly<Record<DeletionRequirement, string>> = {
  backup: 'Falta descargar el respaldo del paso 1.',
  'backup-expired': 'El permiso del respaldo venció (dura 10 minutos). Descarga el respaldo de nuevo en el paso 1.',
  password: 'Falta escribir tu contraseña actual.',
  phrase: 'Falta escribir la frase exacta ELIMINAR MI CUENTA, en mayúsculas y sin espacios de más.',
};

export const DELETION_READY_HINT = 'Todo listo: la eliminación es definitiva.';

/** Fin de vigencia del permiso (ms desde época) o `null` si no hay respaldo descargado. */
export function backupExpiresAt(issuedAtMs: number | null): number | null {
  return issuedAtMs === null ? null : issuedAtMs + BACKUP_PERMISSION_TTL_MS;
}

export function deletionReadiness(input: { readonly phrase: string; readonly password: string; readonly backupIssuedAtMs: number | null; readonly now: number }): DeletionReadiness {
  const missing: DeletionRequirement[] = [];
  if (input.backupIssuedAtMs === null) missing.push('backup');
  else if (input.now >= input.backupIssuedAtMs + BACKUP_PERMISSION_TTL_MS) missing.push('backup-expired');
  if (input.password === '') missing.push('password');
  if (input.phrase !== DELETION_PHRASE) missing.push('phrase');
  if (missing.length === 0) return { ready: true, missing, hint: DELETION_READY_HINT };
  return { ready: false, missing, hint: missing.map((m) => HINTS[m]).join(' ') };
}
