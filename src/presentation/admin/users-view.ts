/**
 * Textos y formato de la Gestión de usuarios de /admin (023, Bloque C, T3580; prototipo `claude/prototipos-023-usuarios/usuarios.html` firmado por Neo en T3571). Sin edad, correo ni fecha de nacimiento (D23-23).
 *
 * 024 (Bloque B, #179; prototipo `claude/prototipos-024-bloque-b/` aprobado por Neo): «Mostrando N de TOTAL», «Última vez activo» (solo SUPER_ADMIN y OPERATOR), historial de reinicios de cuota y copy de «Cerrar sesión en todo dispositivo».
 *
 * @implements REQ-USR24-001, REQ-USR24-002, REQ-USR24-004, REQ-USR24-007, REQ-USR24-009, REQ-USR23-001, REQ-USR23-002, REQ-USR23-003, REQ-USR23-006, REQ-USR23-008, D23-05, EDGE-024-002, SC-024-002, REQ-USR24-006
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

/** Conteo de la lista acumulada (REQ-USR24-001): `total` es el del servidor (todas las paginas), `shown` lo cargado hasta ahora. */
export function countText(total: number, shown: number): string {
  return `Mostrando ${shown} de ${total} ${total === 1 ? 'usuario' : 'usuarios'}`;
}
export const quotaText = (used: number, limit: number): string => `${used} de ${limit} usados`;

export const LIST_EMPTY = 'Ningún usuario coincide con la búsqueda.';
export const LOAD_FAILED = 'No se pudieron cargar los usuarios.';
export const ACTION_FAILED = 'No se pudo completar la acción. Inténtalo de nuevo.';
export const ACCOUNT_GONE = 'La cuenta ya no existe. Se actualizó la lista.';
export const READ_ONLY_NOTICE = 'Con tu rol solo puedes consultar. Reiniciar cuotas, emitir clave temporal, cerrar sesión en todo dispositivo, desbloquear y dar de baja corresponde al superadministrador.';
export const INACTIVE_NOTICE = 'La cuenta ya no existe. Solo se conserva este registro mínimo (usuario, fechas y canal) hasta 36 meses después de la baja. No hay correo, fecha de nacimiento ni mascotas.';
export const NOT_LOCKED = 'La cuenta no está bloqueada: no hay nada que desbloquear.';
export const GOOGLE_ONLY = 'Esta cuenta entra con Google y no tiene contraseña local: no se puede emitir una clave temporal.';
export const STEP_UP_FAILED = 'No se pudo verificar tu identidad (puede haber vencido o no tener permiso). Vuelve a empezar.';
export const RATE_LIMITED = 'Demasiados intentos. Espera unos minutos antes de volver a intentarlo.';
/** EDGE-024-026 (`ERR-USR24-LAST-SUPER-ADMIN`, 409): la baja de la propia cuenta o de la ultima cuenta SUPER_ADMIN se rechaza sin efectos. */
export const LAST_SUPER_ADMIN = 'No puedes dar de baja tu propia cuenta ni la última cuenta de superadministrador. Debe quedar al menos un administrador. No se cambió nada.';
/** REQ-USR24-009: la baja administrativa ya no se bloquea por hogares compartidos; transfiere la propiedad. */
export const BAJA_TRANSFER = 'Si comparte un hogar con otras personas, la propiedad del hogar y de sus mascotas pasa al miembro activo más antiguo (con prioridad al administrador del hogar); sin miembros activos, se borran.';
/** REQ-USR24-002 (D24-01 = A, [ENMIENDA-NEO-2026-12-14]): el efecto real de `revokeUserSessions` (sesiones y enlaces de restablecimiento; ni contrasena ni bloqueo). */
export const REVOKE_CONFIRM_BODY = 'Se cierran todas sus sesiones, en todos los dispositivos, y se anulan los enlaces de restablecimiento de contraseña que tenga pendientes. Su contraseña no cambia y la cuenta no se bloquea: podrá volver a entrar con la clave de siempre. Queda en la auditoría.';
export const LAST_ACTIVE_LABEL = 'Última vez activo';
export const NO_DATA = 'Sin dato';
export const HISTORY_TITLE = 'Historial de reinicios de cuota';
export const HISTORY_HELP = 'Cada vez que un superadministrador reinicia una cuota queda aquí, del más reciente al más antiguo. Se conserva 36 meses. Solo lectura.';
export const HISTORY_EMPTY = 'Nunca se reinició una cuota. Cuando un superadministrador reinicie una cuota de esta persona, verás aquí qué función, cuándo y quién.';
export const HISTORY_FAILED = 'No pudimos cargar el historial. La cuota no cambió. Inténtalo de nuevo.';
export const HISTORY_INACTIVE = 'Esta cuenta ya fue dada de baja. Su historial de cuotas se separa de la persona al eliminarla, por eso no aparece.';
export const lastActiveText = (iso: string | null): string => (iso === null ? NO_DATA : formatInstant(iso));
export const historyCountText = (shown: number, total: number | null): string => (total === null ? `Mostrando ${shown} ${shown === 1 ? 'reinicio' : 'reinicios'}` : `Mostrando ${shown} de ${total} reinicios`);
export const USERNAME_MISMATCH = 'Escribe exactamente el nombre de usuario de la cuenta, respetando mayúsculas y minúsculas.';

export const quotaResetDone = (feature: QuotaFeature, username: string): string => `Cuota de ${FEATURE_LABEL[feature]} reiniciada para ${username}.`;
export const sessionsRevokedDone = (username: string): string => `Sesión de ${username} cerrada en todo dispositivo. Sus enlaces de restablecimiento quedaron anulados. Su contraseña y el estado de la cuenta no cambiaron.`;
/** Quién reinició la cuota (HUM 024): nombre visible o usuario del administrador, nunca el identificador opaco. */
export const resetActorLabel = (actorName: string | null): string => (actorName === null ? 'Reiniciada por un administrador' : `Reiniciada por el administrador ${actorName}`);
export const unlockedDone = (username: string): string => `Cuenta de ${username} desbloqueada. Sus sesiones no se tocaron.`;
export const deactivatedDone = (username: string): string => `Baja registrada: ${username} ya no existe. Canal: Dado de baja. Su nombre queda reservado 30 días.`;

/** Fila de la lista: resumen en una línea con las fechas que existen. */
export function summaryLine(item: UserItem): string {
  const requested = `Solicitud: ${formatDay(item.requestedAt)}`;
  const accepted = item.acceptedAt === null ? NO_APPROVAL_FLOW : `Aceptación: ${formatDay(item.acceptedAt)}`;
  return `${requested} · ${accepted}`;
}

/** «Cargar más» acumulativo (REQ-USR24-001, EDGE-024-002): agrega la pagina nueva sin duplicar lo ya cargado (una baja concurrente puede repetir un borde); conserva el orden y lo ya cargado. */
export function mergeUnique<T>(current: readonly T[], incoming: readonly T[], keyOf: (item: T) => string): readonly T[] {
  const seen = new Set(current.map(keyOf));
  return [...current, ...incoming.filter((item) => !seen.has(keyOf(item)))];
}
