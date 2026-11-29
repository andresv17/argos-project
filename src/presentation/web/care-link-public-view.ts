/**
 * Textos y reglas de presentación de la pantalla PÚBLICA `/c/#token` (Feature 015, Bloque E, GH #90, T2058; acta /sati 3370ae2 §1 con D1A, D5A y D6A de Neo y MAG-E-03/MAG-E-09 de /maggie).
 * Presentación pura: lo que se puede marcar, deshacer o ver lo decide el servidor; aquí solo se redacta y se reutiliza la regla `markableFromLink` (T2057). Ningún texto distingue un enlace
 * caducado de uno revocado, de uno de una mascota fallecida o de uno inexistente (INV-ENL15-001, D1A).
 *
 * @implements REQ-ENL15-002, REQ-ENL15-003, REQ-ENL15-007, INV-ENL15-001, INV-ENL15-009, INV-ENL15-010, MAG-E-03, MAG-E-09, NFR-015-004
 */
import { BRAND_NAME } from './brand.ts';
import { bogotaDaysAhead, bogotaMoment, bogotaTimeOf, CARE_UNDO_MINUTES, doseText, KIND_LABEL, nextRoutineText } from './care-view.ts';
import { expiryText, markableFromLink } from './care-link-view.ts';
import type { CareLinkKind, CareLinkOccurrenceStatus, CareLinkPublicNext, CareLinkPublicView } from './care-link-public-api.ts';

export const PUBLIC_TITLE_INITIAL = 'Enlace de cuidado';
export const publicTitle = (petName: string): string => `Cuidado de ${petName}`;
export const PUBLIC_BRAND = BRAND_NAME;

/* ---- Pantallas de estado (acta §1.2) ---- */
export const PUBLIC_OPENING_TITLE = 'Abriendo el enlace…';
export const PUBLIC_OPENING_STATUS = 'Abriendo el enlace.';
export const PUBLIC_MISSING_TITLE = 'Falta el enlace';
export const PUBLIC_MISSING_BODY = 'Abre de nuevo el enlace que te compartieron. Si recargaste la página, hay que abrirlo otra vez desde el mensaje donde lo recibiste.';
/** Texto del catálogo `ERR-ENL15-LINK-NOT-FOUND` (INV-ENL15-001): UNA sola pantalla para caducado, revocado, fallecido, sin acceso e inexistente (D1A). */
export const PUBLIC_INACTIVE_TITLE = 'Este enlace ya no está activo';
export const PUBLIC_INACTIVE_BODY = 'Este enlace no existe, venció o fue revocado. Pide uno nuevo a la persona que cuida de la mascota.';
export const PUBLIC_LOST_WORK = 'Lo último que intentaste no se guardó.';
export const PUBLIC_RATE_TITLE = 'Demasiadas consultas';
export const PUBLIC_RATE_BODY = 'Hay muchas consultas en este momento. Espera unos segundos y vuelve a intentarlo.';
export const PUBLIC_NETWORK_ERROR = 'No pudimos conectar. Revisa tu conexión y vuelve a intentarlo.';
export const PUBLIC_RETRY = 'Reintentar';

/* ---- Vista válida (acta §1.1) ---- */
export const publicContextLine = (label: string, expiresAt: string): string => `Enlace de ${label}. ${expiryText(expiresAt)}`;
/** Alcance (D6A): sin alergias ni historial. */
export const PUBLIC_SCOPE = 'Aquí ves las rutinas de hoy y puedes marcarlas como hechas. No muestra alergias ni historial médico.';
export const PUBLIC_FOOTER_RELOAD = 'Si recargas esta página, vuelve a abrir el enlace que te compartieron.';
/** Nota de pie (D6A): no revela cuáles rutinas ni por qué. */
export const PUBLIC_FOOTER_HIDDEN = 'Algunas rutinas pueden no aparecer en este enlace. Si falta algo, pregunta a quien te lo compartió.';
export const PUBLIC_NO_ROUTINES = 'Esta mascota no tiene rutinas de cuidado para mostrar en este enlace.';
export const PUBLIC_NOTHING_TODAY = 'No hay rutinas para hoy.';
export function publicTodayHeading(nowMs: number): string {
  const m = bogotaMoment(nowMs);
  return m === null ? 'Hoy' : `Hoy, ${m.day} ${m.month}`;
}
/** «Próxima: {título} · hoy/mañana/lunes 1 dic, a las HH:MM (hora de Bogotá)»: mismo formateador que el Bloque D; días civiles de Bogotá. */
export function publicNextText(next: CareLinkPublicNext, nowMs: number): string {
  return nextRoutineText({ title: next.title, date: next.date, time: next.time, daysAhead: bogotaDaysAhead(next.date, nowMs) });
}

/* ---- Tarjeta de ocurrencia (acta §1.3) ---- */
export const PUBLIC_BADGE: Readonly<Record<CareLinkOccurrenceStatus, string>> = { PENDING: 'Pendiente', OVERDUE: 'Atrasada', DONE: 'Hecha' };
export const PUBLIC_MARK = 'Marcar como hecha';
export const PUBLIC_UNDO = 'Deshacer';
export const PUBLIC_MED_OVERDUE = 'Consulta al titular antes de dar esta toma';
/** Advertencia de doble toma (REQ-CAR12-003), literal del acta. */
export const PUBLIC_DOUBLE_DOSE = 'Registrar la toma no la impide: verifica en el registro antes de darla.';
export const markLabel = (title: string, time: string): string => `${PUBLIC_MARK}: ${title}, ${time}`;
export const undoLabel = (title: string, time: string): string => `${PUBLIC_UNDO}: ${title}, ${time}`;

export interface PublicCard {
  readonly key: string;
  readonly routineId: string;
  readonly date: string;
  readonly time: string;
  readonly title: string;
  readonly kind: CareLinkKind;
  readonly dose: string | null;
  readonly instructions: string | null;
  readonly status: CareLinkOccurrenceStatus;
  readonly loggedBy: string | null;
  readonly loggedAt: string | null;
  readonly entryId: string | null;
  readonly canRevert: boolean;
}
export const cardKey = (routineId: string, date: string, time: string): string => `${routineId}|${date}|${time}`;

/** Une las ocurrencias de hoy con su rutina (título, clase, dosis) y las ordena por hora. Una ocurrencia sin rutina en la respuesta no se muestra: no se puede saber si es medicación. */
export function publicCards(view: CareLinkPublicView): readonly PublicCard[] {
  const cards: PublicCard[] = [];
  for (const occ of view.today) {
    const routine = view.routines.find((r) => r.routineId === occ.routineId);
    if (routine === undefined) continue;
    cards.push({
      key: cardKey(occ.routineId, occ.date, occ.time),
      routineId: occ.routineId,
      date: occ.date,
      time: occ.time,
      title: routine.title,
      kind: routine.kind,
      dose: doseText(routine.dose, routine.unit),
      instructions: routine.instructions === null || routine.instructions === '' ? null : routine.instructions,
      status: occ.status,
      loggedBy: occ.loggedBy,
      loggedAt: occ.loggedAt,
      entryId: occ.entryId,
      canRevert: occ.canRevert,
    });
  }
  return cards.sort((a, b) => (a.time === b.time ? a.title.localeCompare(b.title) : a.time < b.time ? -1 : 1));
}
export const kindLabel = (kind: CareLinkKind): string => KIND_LABEL[kind];

/** «Marcar como hecha» según la regla compartida con T2057 (D5A: `OVERDUE` conserva el botón salvo en medicación, MAG-E-09). */
export const cardCanMark = (card: PublicCard): boolean => card.status !== 'DONE' && markableFromLink(card.kind, card.status);
/** Texto fijo de MAG-E-09: `OVERDUE` de medicación, sin botón. */
export const cardShowsMedOverdue = (card: PublicCard): boolean => card.kind === 'MEDICATION' && card.status === 'OVERDUE';
/** La toma ya registrada por ESTE enlace lleva su propia etiqueta; cualquier otra autoría llega genérica (INV-ENL15-009). */
export const cardIsOwn = (card: PublicCard, label: string): boolean => card.status === 'DONE' && card.loggedBy === label;
export function cardDoneText(card: PublicCard, label: string): string {
  const at = card.loggedAt === null ? '' : ` a las ${bogotaTimeOf(card.loggedAt)}`;
  return cardIsOwn(card, label) ? `Hecha por ${label}${at}` : `Marcada por otra persona del hogar${at}`;
}

/* ---- Mensajes de acción ---- */
export const markedNotice = (title: string, loggedAt: string, undoUntil: string): string => `${title} marcada como hecha a las ${bogotaTimeOf(loggedAt)}. Puedes deshacerla hasta las ${bogotaTimeOf(undoUntil)}.`;
export const revertedNotice = (title: string): string => `Registro deshecho. ${title} vuelve a estar pendiente.`;
export const ACTION_RATE_LIMITED = 'Hiciste muchos cambios seguidos. Espera un momento y vuelve a intentarlo.';
export const conflictNotice = (at: string | null): string => (at === null ? 'Otra persona del hogar ya marcó esta toma. Revisa antes de darla.' : `Otra persona del hogar ya marcó esta toma a las ${bogotaTimeOf(at)}. Revisa antes de darla.`);
export const ROUTINE_STALE = 'Esta rutina cambió y ya no se puede marcar desde este enlace. Actualizamos la lista.';
export const OUT_OF_WINDOW_MARK = 'No se puede marcar esta toma desde el enlace. Consulta al titular.';
/** La ventana sale de `CARE_UNDO_MINUTES` (espejo de `CARE_LOG_UNDO_MINUTES`), no de un número suelto. */
export const OUT_OF_WINDOW_UNDO = `Ya pasaron ${CARE_UNDO_MINUTES} minutos, así que no se puede deshacer desde aquí. Avisa a quien te dio el enlace.`;

/* ---- Deshacer una toma de medicación (MAG-E-03) ---- */
export const UNDO_DIALOG_TITLE = '¿Seguro que NO diste esta toma?';
export const UNDO_DIALOG_BODY = 'Si la toma ya se dio y la deshaces, otra persona podría darla de nuevo. Quien administra la mascota verá la hora del registro y la hora en que la deshiciste.';
export const UNDO_CONFIRM_CHECK = 'Confirmo que NO di esta toma';
export const UNDO_CHECK_ERROR = 'Marca la casilla para continuar.';
export const UNDO_CONFIRM = 'Deshacer registro';
export const UNDO_CANCEL = 'Cancelar';
