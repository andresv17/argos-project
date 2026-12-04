/**
 * Textos y reglas de presentación del panel «Enlaces temporales» del titular (Feature 015, Bloque E, GH #90, T2057; acta /sati 3370ae2 §2, §3, §4 con las decisiones D1A..D6A de Neo). Presentación
 * pura: lo que decide la elegibilidad, el tope y la vigencia es el servidor; aquí solo se redacta. Los copys marcados «sobrio» no los fija el acta ni la spec: se eligió el texto más corto y neutro.
 *
 * @implements REQ-ENL15-001, REQ-ENL15-004, REQ-ENL15-005, REQ-ENL15-008, MAG-E-01, MAG-E-05, MAG-E-06, MAG-E-07, INV-ENL15-010, NFR-015-004, REQ-CLI20-008
 */
import { bogotaMoment, TIMEZONE_INLINE, doseText } from './care-view.ts';
import type { CareRoutineView, CareKind, OccurrenceState } from './care-api.ts';
import type { CareLinkState, CareLinkTtlHours, CareLinkView, OptInIneligibleReason } from './care-link-api.ts';

/** Espejo de presentación de `CARE_LINK_MAX_ACTIVE_PER_PET`, `CARE_LINK_LABEL_MAX_CHARS` y `CARE_LINK_AUDIT_VISIBLE_DAYS` (la presentación no importa el dominio; el servidor decide). */
export const CARE_LINK_MAX_ACTIVE = 3;
export const CARE_LINK_LABEL_MAX = 60;
export const CARE_LINK_AUDIT_VISIBLE_DAYS = 30;

export const CARE_LINKS_TITLE = 'Enlaces temporales para cuidadores no registrados'; // T2819 (REQ-CLI20-008)
export const careLinksIntro = (petName: string): string => `Da a una persona sin cuenta un enlace para ver las rutinas de hoy de ${petName} y marcarlas como hechas. Puedes revocarlo cuando quieras.`;
export const CARE_LINK_CREATE_BUTTON = 'Crear enlace temporal';
export const CARE_LINK_CREATE_SUBMIT = 'Crear enlace';
export const CARE_LINK_CREATING = 'Creando enlace…';
export const CARE_LINK_NAME_LABEL = 'Nombre de quien lo usará';
export const CARE_LINK_NAME_HELP = 'Lo verás en el historial como «Nombre (enlace temporal)». Ej.: María — fin de semana.';
export const CARE_LINK_NAME_ERROR = 'Escribe un nombre de 1 a 60 caracteres.';
export const CARE_LINK_TTL_LEGEND = '¿Cuánto tiempo estará activo?';
export const CARE_LINK_TTL_OPTIONS: ReadonlyArray<{ readonly hours: CareLinkTtlHours; readonly label: string }> = [
  { hours: 24, label: '24 horas' },
  { hours: 48, label: '48 horas' },
  { hours: 72, label: '72 horas (recomendado)' },
  { hours: 168, label: '7 días (máximo)' },
];
/** Vigencia por defecto de la creación (MAG-E-05, D1A del acta). */
export const CARE_LINK_DEFAULT_TTL: CareLinkTtlHours = 72;
export const CARE_LINK_BEFORE_TITLE = 'Antes de crearlo';
/** Avisos previos a la creación: advertencia, no validación; sin casilla de aceptación (MAG-E-06, MAG-E-07, D6A). */
export const careLinkBeforeLines = (petName: string): readonly string[] => [
  'Quien tenga el enlace verá el título y las instrucciones de las rutinas, incluido el nombre de los medicamentos.',
  'Revisa las instrucciones de tus rutinas: no incluyas diagnósticos ni datos clínicos.',
  `El enlace no muestra las alergias críticas de ${petName}. Si la persona debe conocerlas, díselas aparte.`,
  'Cualquiera que tenga el enlace puede usarlo hasta que venza o lo revoques. No lo publiques.',
];
export const careLinkCreatedTitle = (label: string): string => `Enlace creado para ${label}`;
export const CARE_LINK_ONCE_NOTICE = 'Este enlace se muestra una sola vez. Cópialo y compártelo ahora. Si lo pierdes, revoca este enlace y crea otro.';
export const CARE_LINK_URL_LABEL = 'Enlace';
export const CARE_LINK_COPY = 'Copiar enlace';
export const CARE_LINK_COPIED = 'Enlace copiado.';
export const CARE_LINK_COPY_FAILED = 'No pudimos copiar. Selecciona el texto y cópialo.';
export const careLinkCapability = (petName: string): string => `Quien lo abra podrá ver las rutinas de hoy de ${petName} y marcarlas como hechas.`;
export const CARE_LINK_DONE = 'Listo';
export const CARE_LINK_UNCOPIED_WARNING = 'Aún no copiaste el enlace y no se podrá volver a ver. ¿Cerrar de todos modos?';
export const CARE_LINK_CLOSE_ANYWAY = 'Cerrar sin copiar';
export const CARE_LINK_BACK = 'Volver';
export const CARE_LINK_CANCEL = 'Cancelar';
export const CARE_LINK_ACTIVE_HEADING = 'Activos';
export const CARE_LINK_HISTORY_HEADING = `Vencidos y revocados · últimos ${CARE_LINK_AUDIT_VISIBLE_DAYS} días`;
export const CARE_LINK_EMPTY = 'No hay enlaces temporales activos.';
export const CARE_LINK_LOAD_RETRY = 'Reintentar';
export const CARE_LINK_REVOKE = 'Revocar';
export const careLinkRevokeLabel = (label: string): string => `Revocar enlace de ${label}`;
export const careLinkRevoked = (label: string): string => `Enlace de ${label} revocado. Ya no funciona.`;
export const CARE_LINK_STATE_LABEL: Readonly<Record<CareLinkState, string>> = { ACTIVE: 'Activo', EXPIRED: 'Vencido', REVOKED: 'Revocado' };
/** Aviso de la advertencia de límite con el tope alcanzado. */
export const careLinkCounter = (active: number): string => (active >= CARE_LINK_MAX_ACTIVE ? `${active} de ${CARE_LINK_MAX_ACTIVE} enlaces activos. Revoca uno para crear otro.` : `${active} de ${CARE_LINK_MAX_ACTIVE} enlaces activos`);

/* ---- Opt-in de medicación (MAG-E-01; D2A, D3A) ---- */
export const OPTIN_LEGEND = 'Medicación visible en enlaces temporales';
export const OPTIN_INTRO = 'Por defecto, la medicación no aparece en los enlaces. Activa solo las rutinas que quieras que alguien pueda ver y marcar.';
export const OPTIN_WARNING = 'No actives insulina ni dosis que dependan de una medición, medicación controlada, ni tratamientos agudos o postoperatorios.';
export const OPTIN_NONE = 'No tienes rutinas de medicación activas.';
export const OPTIN_OFF = 'No visible en enlaces';
export const OPTIN_PERMIT = 'Permitir en enlaces';
export const optInOnSince = (since: string | null): string => {
  const moment = since === null ? null : bogotaMoment(Date.parse(since));
  return moment === null ? 'Visible en enlaces' : `Visible en enlaces desde el ${moment.day} ${moment.month}`;
};
/** Motivo visible de las rutinas no elegibles (el servidor calcula la elegibilidad: D3A). `NOT_OPTED_IN` no es una razón que mostrar: es el estado apagado por defecto. */
export function optInReasonText(reason: OptInIneligibleReason | null): string | null {
  switch (reason) {
    case 'RECENT_VERSION':
      return 'No disponible en enlaces: cambió hace menos de 14 días.';
    case 'FUTURE_EFFECTIVE':
      return 'No disponible en enlaces: empieza más adelante.';
    case 'DOSE_ABOVE_THRESHOLD':
      return 'No disponible en enlaces: la dosis supera el límite que permite un enlace.';
    case 'EXPIRED':
      return 'No disponible en enlaces: la rutina ya terminó.';
    default:
      return null;
  }
}
/** La casilla se bloquea solo para activar una rutina no elegible; una ya activa siempre se puede apagar (desactivar es inmediato). */
export const optInDisabled = (opt: { readonly enabled: boolean; readonly ineligibleReason: OptInIneligibleReason | null }): boolean => !opt.enabled && optInReasonText(opt.ineligibleReason) !== null;
export const optInConfirmTitle = (title: string): string => `Mostrar «${title}» en enlaces temporales`;
export const OPTIN_CONFIRM_BODY = 'Quien tenga un enlace verá el nombre del medicamento, la dosis y las instrucciones, y podrá marcar la toma como hecha.';
export const optInInstructions = (instructions: string): string => (instructions.trim() === '' ? 'Esta rutina no tiene instrucciones.' : `Instrucciones actuales: «${instructions}»`);
export const OPTIN_CONFIRM_REVIEW = 'Revisa que las instrucciones no incluyan diagnósticos ni datos clínicos.';
export const optInEnabledNotice = (title: string): string => `«${title}» ya se muestra en enlaces temporales.`;
export const optInDisabledNotice = (title: string): string => `«${title}» ya no se muestra en enlaces temporales.`;
export const OPTIN_FAILED = 'No pudimos cambiar esta rutina. Actualizamos la lista.';
export const optInBadge = (enabled: boolean): string => `En enlaces temporales: ${enabled ? 'Sí' : 'No'}`;
export const optInVersionedNotice = (title: string): string => `Cambiaste «${title}»: ya no se muestra en enlaces temporales. Vuelve a activarla en «Enlaces temporales» si la necesitas.`;

/** Rutinas de medicación vigentes y activas (las que el opt-in puede cubrir). */
export const optInRoutines = (routines: readonly CareRoutineView[]): readonly CareRoutineView[] => routines.filter((r) => r.kind === 'MEDICATION' && r.active && r.effectiveTo === null);

/** Etiqueta de una rutina en el fieldset: «{título} · {dosis} · {horarios}». */
export function optInRoutineLabel(r: CareRoutineView): string {
  const dose = doseText(r.doseAmount, r.doseUnit);
  return [r.title, ...(dose === null ? [] : [dose]), r.timesOfDay.join(', ')].join(' · ');
}

/* ---- Fechas en hora de Bogotá (NFR-015-004) ---- */
/** «lunes 2 dic a las 14:35» */
export function dayMomentText(ms: number): string {
  const m = bogotaMoment(ms);
  return m === null ? '' : `${m.weekday} ${m.day} ${m.month} a las ${m.time}`;
}
/** «2 dic a las 14:35» */
export function shortMomentText(iso: string): string {
  const m = bogotaMoment(Date.parse(iso));
  return m === null ? '' : `${m.day} ${m.month} a las ${m.time}`;
}
/** «Vence el lunes 2 dic a las 14:35 (hora de Bogotá).» para una vigencia en horas desde `nowMs` (MAG-E-05). */
export const expiryPreviewText = (nowMs: number, hours: number): string => `Vence el ${dayMomentText(nowMs + hours * 3_600_000)} (${TIMEZONE_INLINE}).`;
/** Mismo texto desde el vencimiento real que devolvió el servidor. */
export const expiryText = (iso: string): string => `Vence el ${dayMomentText(Date.parse(iso))} (${TIMEZONE_INLINE}).`;

export interface CareLinkRowText {
  readonly created: string;
  readonly end: string;
}
export function careLinkRowText(link: CareLinkView): CareLinkRowText {
  const created = `Creado el ${shortMomentText(link.createdAt)}`;
  if (link.state === 'ACTIVE') return { created, end: `Vence el ${dayMomentText(Date.parse(link.expiresAt))}` };
  if (link.state === 'REVOKED') return { created, end: `Revocado el ${shortMomentText(link.revokedAt ?? link.expiresAt)}` };
  return { created, end: `Venció el ${shortMomentText(link.expiresAt)}` };
}

/** Activos primero; los vencidos y revocados quedan en el grupo histórico (REQ-ENL15-008). */
export function groupCareLinks(links: readonly CareLinkView[]): { readonly active: readonly CareLinkView[]; readonly history: readonly CareLinkView[] } {
  return { active: links.filter((l) => l.state === 'ACTIVE'), history: links.filter((l) => l.state !== 'ACTIVE') };
}

/** El grupo histórico se pliega por defecto si pasa de 3 filas (acta §2.4). */
export const HISTORY_COLLAPSE_FROM = 3;

/* ---- Nombre ---- */
/** Quita caracteres de control, bidi y de ancho cero, normaliza NFC y recorta (acta §2.2); el servidor revalida. */
export function cleanLinkLabel(raw: string): string {
  // eslint-disable-next-line no-control-regex
  return raw.normalize('NFC').replace(/[\u0000-\u001F\u007F-\u009F​-‏‪-‮⁠⁦-⁩﻿]/g, '').trim();
}
export const isValidLinkLabel = (clean: string): boolean => clean.length > 0 && [...clean].length <= CARE_LINK_LABEL_MAX;

/** URL absoluta del enlace a compartir: origen del cliente + ruta con el token en el FRAGMENTO (D5). */
export const absoluteLinkUrl = (origin: string, path: string): string => `${origin}${path}`;

/** Al cerrar el resultado sin haber copiado se pide confirmación; copiado, cierra directo (acta §2.3). */
export const closeNeedsConfirmation = (copied: boolean): boolean => !copied;

/**
 * Regla compartida con la pantalla pública (T2058, D5A): «Marcar como hecha» en `PENDING` y en `OVERDUE` de comida, paseo u otra tarea; en `OVERDUE` de medicación NO se ofrece
 * (MAG-E-09: «Consulta al titular antes de dar esta toma»).
 */
export function markableFromLink(kind: CareKind, state: OccurrenceState | 'PENDING' | 'OVERDUE'): boolean {
  if (state === 'PENDING') return true;
  return state === 'OVERDUE' && kind !== 'MEDICATION';
}
