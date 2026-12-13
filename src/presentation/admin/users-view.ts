/**
 * Textos y formato de la Gestión de usuarios de /admin (023, Bloque C, T3580; prototipo `claude/prototipos-023-usuarios/usuarios.html` firmado por Neo en T3571). Sin edad, correo ni fecha de nacimiento (D23-23).
 *
 * @implements REQ-USR23-001, REQ-USR23-002, REQ-USR23-003, REQ-USR23-006, REQ-USR23-008, D23-05
 */
import type { DeactivationReason, DeletionChannel, QuotaFeature, StatusFilter, UserItem, UserStatus } from './users-api.ts';

const DATE_TIME = new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' });
const DATE_ONLY = new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'America/Bogota' });
export const formatInstant = (iso: string): string => DATE_TIME.format(new Date(iso));
export const formatDay = (iso: string): string => DATE_ONLY.format(new Date(iso));

/** Cuentas aceptadas antes de la migración 0020 no tienen aprobación registrada: no se inventa una fecha (x-sdd-derived e). */
export const NO_APPROVAL_FLOW = 'Anterior al flujo de aprobación';
export const acceptedText = (acceptedAt: string | null): string => (acceptedAt === null ? NO_APPROVAL_FLOW : formatInstant(acceptedAt));

export const STATUS_LABEL: Readonly<Record<UserStatus, string>> = { ACTIVE: 'Activo', INACTIVE: 'Inactivo' };
export const FILTER_OPTIONS: ReadonlyArray<{ readonly value: StatusFilter; readonly label: string }> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'ACTIVE', label: 'Activos' },
  { value: 'INACTIVE', label: 'Inactivos' },
];
export const CHANNEL_LABEL: Readonly<Record<DeletionChannel, string>> = { ADMIN_BAJA: 'Dado de baja', SELF_PORTAL: 'Eliminación voluntaria por portal web' };
export const FEATURE_LABEL: Readonly<Record<QuotaFeature, string>> = { SCENES: 'Escenas', ASSISTANT: 'Asistente IA', SUGGESTIONS: 'Sugerencias' };
export const REASON_OPTIONS: ReadonlyArray<{ readonly value: DeactivationReason; readonly label: string }> = [
  { value: 'ABUSE', label: 'Abuso de la plataforma' },
  { value: 'DUPLICATE_ACCOUNT', label: 'Cuenta duplicada' },
  { value: 'OWNER_REQUEST', label: 'Solicitud de la persona titular' },
  { value: 'LEGAL_REQUEST', label: 'Requerimiento legal' },
  { value: 'TEST_ACCOUNT', label: 'Usuario de prueba' },
  { value: 'OTHER', label: 'Otro motivo' },
];

/** Motivo de la baja que se muestra SIEMPRE en el detalle de un usuario dado de baja (admin-users 0.1.3): el código traducido, o la razón por la que no hay código. */
export function deletionReasonText(reason: DeactivationReason | null, channel: DeletionChannel | null): string {
  if (reason !== null) return REASON_OPTIONS.find((option) => option.value === reason)?.label ?? 'Sin motivo registrado';
  return channel === 'SELF_PORTAL' ? 'No aplica: eliminación voluntaria' : 'Sin motivo registrado';
}

/** Conteo al final de la lista (REQ-USR23-001): `total` cuenta las coincidencias de todas las páginas. */
export function countText(total: number, shown: number): string {
  return `${total} ${total === 1 ? 'usuario coincide' : 'usuarios coinciden'}. Mostrando ${shown}.`;
}
export const quotaText = (used: number, limit: number): string => `${used} de ${limit} usados`;

export const LIST_EMPTY = 'Ningún usuario coincide con la búsqueda.';
export const LOAD_FAILED = 'No se pudieron cargar los usuarios.';
export const ACTION_FAILED = 'No se pudo completar la acción. Inténtalo de nuevo.';
export const ACCOUNT_GONE = 'La cuenta ya no existe. Se actualizó la lista.';
export const READ_ONLY_NOTICE = 'Con tu rol solo puedes consultar. Reiniciar cuotas, emitir clave temporal, revocar sesiones, desbloquear y dar de baja corresponde al superadministrador.';
export const INACTIVE_NOTICE = 'La cuenta ya no existe. Solo se conserva este registro mínimo (usuario, fechas y canal) hasta 36 meses después de la baja. No hay correo, fecha de nacimiento ni mascotas.';
export const NOT_LOCKED = 'La cuenta no está bloqueada: no hay nada que desbloquear.';
export const GOOGLE_ONLY = 'Esta cuenta entra con Google y no tiene contraseña local: no se puede emitir una clave temporal.';
export const STEP_UP_FAILED = 'No se pudo verificar tu identidad (puede haber vencido o no tener permiso). Vuelve a empezar.';
export const RATE_LIMITED = 'Demasiados intentos. Espera unos minutos antes de volver a intentarlo.';
export const BLOCKED_HOUSEHOLD = 'La cuenta es propietaria de un hogar compartido con otras personas. No se cascadea ni se transfiere: la baja queda bloqueada.';
export const BLOCKED_PETS = 'La cuenta tiene mascotas asignadas a hogares compartidos con otras personas. No se cascadea ni se transfiere: la baja queda bloqueada.';
export const USERNAME_MISMATCH = 'Escribe exactamente el nombre de usuario de la cuenta, respetando mayúsculas y minúsculas.';

export const quotaResetDone = (feature: QuotaFeature, username: string): string => `Cuota de ${FEATURE_LABEL[feature]} reiniciada para ${username}.`;
export const sessionsRevokedDone = (username: string): string => `Sesiones de ${username} revocadas. La cuenta sigue como estaba (bloqueo sin cambios).`;
export const unlockedDone = (username: string): string => `Cuenta de ${username} desbloqueada. Sus sesiones no se tocaron.`;
export const deactivatedDone = (username: string): string => `Baja registrada: ${username} ya no existe. Canal: Dado de baja. Su nombre queda reservado 36 meses.`;

/** Fila de la lista: resumen en una línea con las fechas que existen. */
export function summaryLine(item: UserItem): string {
  const requested = `Solicitud: ${formatDay(item.requestedAt)}`;
  const accepted = item.acceptedAt === null ? NO_APPROVAL_FLOW : `Aceptación: ${formatDay(item.acceptedAt)}`;
  return `${requested} · ${accepted}`;
}
