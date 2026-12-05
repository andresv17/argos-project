/**
 * Reglas puras y textos literales de la gobernanza de /admin (feature 015, Bloque F, T2078; acta de diseño `claude/sati-015-blocF-2026-11-29.md`, D1..D9 = A aprobadas por Neo).
 * El estado del arbitraje lo decide el servidor: aquí solo se traduce a texto. El motivo de «Requiere control dual» no se explica (D3 = A: texto genérico del catálogo, sin causa) y
 * ningún texto nombra a otras personas administradoras, correos, `person_id` ajenos ni a las partes (INV-ADM15-006).
 *
 * @implements REQ-ADM15-001, REQ-ADM15-002, REQ-ADM15-003, REQ-ADM15-004, INV-ADM15-003, INV-ADM15-005, INV-ADM15-006
 */
import type { GovOutcome, PersonView, SoloArbitrationView, SoloOutcome } from './governance-api.ts';

export const REASON_MAX = 500;
export const SOLO_ENABLES_MAX = 2;

export const SOLO_OUTCOMES: readonly SoloOutcome[] = ['REJECT', 'ADD_CO_OWNER', 'REQUEST_CHANGE_PRINCIPAL'];
/** Etiquetas de 012 reutilizadas; `END_CO_OWNERSHIP` no se ofrece (fuera del subconjunto cerrado). */
export const SOLO_OUTCOME_LABEL: Readonly<Record<SoloOutcome, string>> = {
  REJECT: 'Rechazar (sin cambios)',
  ADD_CO_OWNER: 'Agregar al reclamante como copropietario',
  REQUEST_CHANGE_PRINCIPAL: 'Cambiar el propietario principal',
};

/** Estado de presentación: el de STATE-ADMSOLO15-001 más los tres casos de `BLOCKED` que distingue la vista. */
export type SoloKind = 'OPEN' | 'LIMIT' | 'DUAL' | 'MISSING_ID' | 'ENABLED' | 'EXECUTABLE' | 'EXECUTED' | 'CANCELLED' | 'SUPERSEDED' | 'MOOT';

/** `forced` lo fija el cliente solo tras un 409 de catálogo (carrera con un segundo administrador o tope alcanzado) hasta que se vuelva a leer el estado. */
export function soloKind(view: SoloArbitrationView, forced: 'LIMIT' | 'DUAL' | 'SUPERSEDED' | null = null): SoloKind {
  if (forced !== null) return forced;
  switch (view.state) {
    case 'SOLO_ENABLED':
      return 'ENABLED';
    case 'SOLO_EXECUTABLE':
      return 'EXECUTABLE';
    case 'EXECUTED':
      return 'EXECUTED';
    case 'SUPERSEDED_BY_DUAL':
      return 'SUPERSEDED';
    case 'MOOT':
      return 'MOOT';
    case 'CANCELLED':
      return 'CANCELLED';
    case 'BLOCKED':
      if (view.enableCount >= SOLO_ENABLES_MAX) return 'LIMIT';
      if (view.dualControlRequired) return 'DUAL';
      return view.activeAdminsWithPersonId === 0 ? 'MISSING_ID' : 'OPEN';
  }
}

export const SOLO_BADGE: Readonly<Record<SoloKind, string>> = {
  OPEN: 'Sin habilitar',
  LIMIT: 'Límite alcanzado',
  DUAL: 'Requiere control dual',
  MISSING_ID: 'Falta tu identificador',
  ENABLED: 'Aviso en curso',
  EXECUTABLE: 'Lista para ejecutar',
  EXECUTED: 'Ejecutada',
  CANCELLED: 'Cancelada',
  SUPERSEDED: 'Pasó a control dual',
  MOOT: 'Cerrada sin efecto',
};
/** Símbolo decorativo de la insignia (nunca el único portador del estado: va junto al texto). */
export const SOLO_GLYPH: Readonly<Record<SoloKind, string>> = { OPEN: '○', LIMIT: '■', DUAL: '◆', MISSING_ID: '!', ENABLED: '◔', EXECUTABLE: '▶', EXECUTED: '✓', CANCELLED: '✕', SUPERSEDED: '⇄', MOOT: '–' };

/** Cuerpo literal del estado (sin los dinámicos de `ENABLED`/`EXECUTABLE`/`EXECUTED`, que llevan desenlace y fecha). */
export const SOLO_BODY: Readonly<Record<'OPEN' | 'LIMIT' | 'DUAL' | 'MISSING_ID' | 'CANCELLED' | 'SUPERSEDED' | 'MOOT', string>> = {
  OPEN: 'Puedes resolver esta disputa tú solo. La decisión queda sellada y avisada durante 5 días antes de ejecutarse.',
  LIMIT: 'Esta disputa ya agotó las habilitaciones de arbitraje por administrador único.',
  DUAL: 'Esta disputa no puede resolverse con un solo administrador. Se requiere control dual.',
  MISSING_ID: 'Para usar esta vía necesitas un identificador de persona asignado a tu cuenta.',
  CANCELLED: 'Habilitación cancelada. La disputa volvió a estar sin resolver.',
  SUPERSEDED: 'Ya hay dos administradores con identificador de persona distinto. La habilitación quedó anulada y esta disputa sigue el flujo de control dual con aviso estándar.',
  MOOT: 'La disputa se cerró sin efecto. No hay nada que ejecutar.',
};
export const SOLO_SUPPORT_TEXT = 'Esta vía existe porque solo hay un administrador activo. Con dos administradores con identificador de persona distinto, la decisión pasa a control dual.';
export const SOLO_PANEL_TITLE = 'Arbitraje por administrador único';
export const SOLO_LOADING = 'Cargando el estado del arbitraje…';
export const SOLO_LOAD_FAILED = 'No pudimos cargar el estado del arbitraje. Vuelve a intentarlo.';
export const SOLO_LOAD_RATE_LIMITED = 'Hay muchas consultas. Espera un momento y vuelve a intentarlo.';
export const SOLO_NOT_FOUND = 'Esta disputa ya no existe.';
export const SOLO_WINDOW_ENDED = 'La ventana de aviso terminó. Ya puedes ejecutar la decisión.';
export const SOLO_NOT_YET = 'La decisión se podrá ejecutar cuando termine la ventana de aviso.';
export const SOLO_CANCEL_HELP = 'Cancelar no pide reverificación y no tiene efecto sobre la disputa.';
export const SOLO_CANCEL_DONE = 'Habilitación cancelada. La disputa volvió a estar sin resolver.';
export const SOLO_CANCEL_STALE = 'Esta habilitación ya no se puede cancelar. Actualizamos la pantalla.';
export const SOLO_FORM_TITLE = 'Habilitar arbitraje por administrador único';
export const SOLO_FORM_AGAIN = 'Habilitar de nuevo';
export const SOLO_OUTCOME_LEGEND = 'Decisión que quedará sellada';
export const SOLO_OUTCOME_HELP = 'No podrás cambiarla después. Para elegir otra, cancela y habilita de nuevo.';
export const SOLO_REASON_LABEL = 'Motivo (obligatorio, hasta 500 caracteres)';
export const SOLO_REASON_PRIVACY = 'No incluyas datos personales de terceros en el motivo.';
export const SOLO_ENABLE_NOTE = 'Al habilitar: la decisión se sella, se avisa 5 días y se guarda en la auditoría. Se te pedirá reverificar tu identidad y vale una sola vez.';
export const SOLO_ENABLE_HELP = 'Elige la decisión y escribe el motivo para habilitar el arbitraje.';
export const SOLO_ASSIGN_LINK = 'Asignar mi identificador';

export const VERIFY_FAILED = 'No se pudo verificar tu identidad. Vuelve a intentarlo.';
export const STALE_TEXT = 'El estado cambió mientras lo veías. Actualizamos la pantalla; revisa y vuelve a intentarlo.';
export const RATE_LIMITED_TEXT = 'Hiciste muchos intentos seguidos. Espera un momento y vuelve a intentarlo.';
export const SOLO_INVALID = 'Revisa el motivo (obligatorio, hasta 500 caracteres) y elige una decisión.';
export const SOLO_ENABLE_FAILED = 'No pudimos habilitar el arbitraje. Vuelve a intentarlo.';
export const SOLO_EXECUTE_FAILED = 'No pudimos ejecutar la decisión. Vuelve a intentarlo.';
export const SOLO_CANCEL_FAILED = 'No pudimos cancelar la habilitación. Vuelve a intentarlo.';

/** Mensaje de un fallo de habilitar, ejecutar o cancelar; el catálogo manda el literal cuando existe y nunca se muestra texto del servidor. */
export function soloFailureText(outcome: GovOutcome<unknown>, verb: 'enable' | 'execute' | 'cancel'): string {
  switch (outcome.kind) {
    case 'FORBIDDEN':
      return verb === 'cancel' ? SOLO_CANCEL_FAILED : VERIFY_FAILED;
    case 'STALE':
      return verb === 'cancel' ? SOLO_CANCEL_STALE : STALE_TEXT;
    case 'CONFLICT':
      if (outcome.code === 'ERR-ADM15-SOLO-NOT-AVAILABLE') return SOLO_BODY.DUAL;
      if (outcome.code === 'ERR-ADM15-SOLO-LIMIT') return SOLO_BODY.LIMIT;
      if (outcome.code === 'ERR-ADM15-SOLO-WINDOW-OPEN') return SOLO_NOT_YET;
      return verb === 'cancel' ? SOLO_CANCEL_STALE : STALE_TEXT;
    case 'INVALID':
      return SOLO_INVALID;
    case 'RATE_LIMITED':
      return RATE_LIMITED_TEXT;
    case 'NOT_FOUND':
      return SOLO_NOT_FOUND;
    default:
      return verb === 'enable' ? SOLO_ENABLE_FAILED : verb === 'execute' ? SOLO_EXECUTE_FAILED : SOLO_CANCEL_FAILED;
  }
}

/** Qué estado local impone un 409 de catálogo tras habilitar o ejecutar (la pantalla pasa de inmediato al estado que corresponde). */
export function forcedByConflict(outcome: GovOutcome<unknown>, verb: 'enable' | 'execute'): 'LIMIT' | 'DUAL' | 'SUPERSEDED' | null {
  if (outcome.kind !== 'CONFLICT') return null;
  if (outcome.code === 'ERR-ADM15-SOLO-LIMIT') return 'LIMIT';
  if (outcome.code === 'ERR-ADM15-SOLO-NOT-AVAILABLE') return verb === 'execute' ? 'SUPERSEDED' : 'DUAL';
  return null;
}

/** El formulario de habilitar se ofrece en `OPEN` y, tras cancelar, mientras queden habilitaciones y no se exija control dual. */
export const canOfferEnable = (kind: SoloKind, view: SoloArbitrationView): boolean => kind === 'OPEN' || (kind === 'CANCELLED' && view.enableCount < SOLO_ENABLES_MAX && !view.dualControlRequired);
export const canSubmitEnable = (outcome: SoloOutcome | null, reason: string): boolean => outcome !== null && reason.trim() !== '' && reason.length <= REASON_MAX;

const DATE_PARTS = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Bogota' });
/** «lunes 4 dic a las 14:35 (hora de Bogotá)»: fecha absoluta con día de la semana y hora de 24 h; es la referencia principal de la cuenta atrás (D6 = A). */
export function formatBogota(iso: string): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return iso;
  const parts = Object.fromEntries(DATE_PARTS.formatToParts(new Date(time)).map((p) => [p.type, p.value]));
  const month = (parts['month'] ?? '').replace(/\.$/, '');
  return `${parts['weekday']} ${parts['day']} ${month} a las ${parts['hour']}:${parts['minute']} (hora de Bogotá)`;
}

/** Texto estático de la cuenta atrás: se recalcula cada minuto solo en pantalla, sin región viva. El navegador no decide: al llegar a la hora se vuelve a pedir el estado. */
export function countdownText(nowMs: number, executesAfterIso: string): string {
  const target = Date.parse(executesAfterIso);
  const left = Number.isNaN(target) ? 0 : target - nowMs;
  if (left < 60_000) return 'Faltan menos de 1 minuto';
  const days = Math.floor(left / 86_400_000);
  const hours = Math.floor((left % 86_400_000) / 3_600_000);
  if (days >= 1) return `Faltan ${days} d ${hours} h`;
  return `Faltan ${hours} h ${Math.floor((left % 3_600_000) / 60_000)} min`;
}

export const hasReachedExecutesAfter = (nowMs: number, executesAfterIso: string | null): boolean => executesAfterIso !== null && Date.parse(executesAfterIso) <= nowMs;

export function soloEnabledText(view: SoloArbitrationView): string {
  const when = view.executesAfter === null ? '' : ` Se podrá ejecutar desde el ${formatBogota(view.executesAfter)}.`;
  return `Decisión sellada: ${view.outcome === null ? '' : SOLO_OUTCOME_LABEL[view.outcome]}.${when}`;
}
export const soloEnabledSuccess = (view: SoloArbitrationView): string =>
  `Arbitraje habilitado. La decisión «${view.outcome === null ? '' : SOLO_OUTCOME_LABEL[view.outcome]}» quedó sellada${view.executesAfter === null ? '.' : ` y se podrá ejecutar desde el ${formatBogota(view.executesAfter)}.`}`;
export const soloExecutedText = (outcome: SoloOutcome | null): string => `Decisión ejecutada: ${outcome === null ? '' : SOLO_OUTCOME_LABEL[outcome]}.`;

// ---------------------------------------------------------------------------------------------------------------------------------------------- Indicador y filas (D2 = A)
export const INDICATOR_SINGLE = 'Administrador único';
export const INDICATOR_DUAL = 'Control dual';
export const INDICATOR_SINGLE_TEXT = 'Hay un solo administrador activo con identificador de persona. Las disputas de apropiación de microchip pueden usar el arbitraje por administrador único.';
export const INDICATOR_DUAL_TEXT = 'Hay dos o más administradores con identificador de persona. Las disputas siguen el control dual.';
/** Conteo derivado en el cliente, sin nombres: administradores con identificador asignado (la distinción canónica y el estado «activo» los aplica el servidor en cada vista). */
export const personsWithId = (persons: readonly PersonView[]): number => persons.filter((p) => p.hasPersonId).length;
export const indicatorFor = (persons: readonly PersonView[]): { readonly label: string; readonly text: string } =>
  personsWithId(persons) < 2 ? { label: INDICATOR_SINGLE, text: INDICATOR_SINGLE_TEXT } : { label: INDICATOR_DUAL, text: INDICATOR_DUAL_TEXT };

export const DISPUTES_LOADING = 'Cargando disputas…';
export const DISPUTES_EMPTY = 'No hay disputas por apropiación de microchip en revisión.';
export const DISPUTES_LOAD_FAILED = 'No pudimos cargar las disputas. Vuelve a intentarlo.';

// ---------------------------------------------------------------------------------------------------------------------------------------------------- Identificador de persona
export const PERSON_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;
export const PERSON_ID_HEADING = 'Identificador de persona';
export const PERSON_ID_CONTEXT = 'El identificador representa a una persona verificada fuera del portal, no a una cuenta. Dos cuentas no pueden compartirlo.';
export const PERSON_ID_TIP = 'Código que impide que una misma persona apruebe sola un control dual con dos cuentas. Se crea solo; no tienes que inventarlo.';
export const PERSON_ID_AUTO_LABEL = 'Crear identificador automático';
export const PERSON_ID_MANUAL_LABEL = 'Escribirlo a mano';
export const PERSON_ID_HELP = 'De 8 a 64 caracteres: letras, números, guion y guion bajo.';
export const PERSON_ID_INVALID = 'El identificador debe tener de 8 a 64 caracteres: letras, números, guion y guion bajo.';
export const PERSON_ID_TAKEN = 'No se pudo asignar ese identificador de persona. Elige otro.';
export const PERSON_ID_GENERATED = 'Identificador generado. Revisa el valor y guarda.';
export const PERSON_ID_SAVED = 'Identificador asignado.';
export const PERSON_ID_ONCE = 'Se muestra una sola vez. Anótalo ahora: después solo verás una versión enmascarada.';
export const PERSON_ID_REASON_LABEL = 'Motivo del cambio (obligatorio)';
export const PERSON_ID_REASON_REQUIRED = 'Escribe el motivo del cambio (obligatorio, hasta 500 caracteres).';
export const PERSON_ID_FAILED = 'No pudimos guardar el identificador. Vuelve a intentarlo.';
export const PERSON_LIST_FAILED = 'No pudimos cargar los identificadores de persona. Vuelve a intentarlo.';

export const isValidPersonId = (value: string): boolean => PERSON_ID_PATTERN.test(value);
export const personStatusText = (person: PersonView | null): string => (person !== null && person.hasPersonId ? (person.personIdMasked === null ? 'Asignado' : `Asignado (${person.personIdMasked})`) : 'Sin asignar');
export const personActionLabel = (hasPersonId: boolean): string => (hasPersonId ? 'Cambiar identificador' : 'Asignar identificador');

export function personFailureText(outcome: GovOutcome<unknown>): string {
  switch (outcome.kind) {
    case 'CONFLICT':
      return outcome.code === 'ERR-ADM15-PERSON-ID-TAKEN' ? PERSON_ID_TAKEN : PERSON_ID_FAILED;
    case 'INVALID':
      return PERSON_ID_INVALID;
    case 'FORBIDDEN':
      return VERIFY_FAILED;
    case 'RATE_LIMITED':
      return RATE_LIMITED_TEXT;
    default:
      return PERSON_ID_FAILED;
  }
}

// ----------------------------------------------------------------------------------------------------------------------------------------------- Parámetro de ausencia (REQ-ADM15-001)
export const ABSENCE_HEADING = 'Días de inactividad para abrir una disputa por ausencia';
export const ABSENCE_LABEL = 'Días de inactividad mínimos';
export const ABSENCE_RANGE_FALLBACK = { min: 14, max: 180 } as const;
export const ABSENCE_NOTE = 'El cambio aplica a las disputas que se abran desde ahora. Las disputas ya abiertas conservan el valor con el que se abrieron.';
export const ABSENCE_REASON_LABEL = 'Motivo (obligatorio si reduces el valor)';
export const ABSENCE_OUT_OF_RANGE = 'El valor indicado no está dentro del rango permitido para este parámetro.';
export const ABSENCE_REASON_INVALID = 'Revisa el motivo: es obligatorio si reduces el valor y admite hasta 500 caracteres.';
export const ABSENCE_FORBIDDEN = 'No tienes permiso para cambiar este parámetro.';
export const ABSENCE_FAILED = 'No pudimos guardar el parámetro. Vuelve a intentarlo.';
export const absenceHelp = (current: string, min: number, max: number): string =>
  `Cuántos días sin actividad debe acumular alguien antes de que se pueda abrir una disputa por ausencia. Valor actual: ${current} días. Debe estar entre ${min} y ${max}.`;
export const absenceSaved = (days: number): string => `Parámetro guardado: ${days} días.`;
export const absenceFormatError = (min: number, max: number): string => `Escribe un número entero entre ${min} y ${max}, sin espacios.`;

/** Entero canónico sin signo ni ceros a la izquierda dentro del rango publicado por el servidor; devuelve el mensaje o `null` si es válido. */
export function validateAbsenceDays(raw: string, min: number, max: number): string | null {
  if (!/^[1-9]\d*$/.test(raw)) return absenceFormatError(min, max);
  const n = Number(raw);
  return n >= min && n <= max ? null : ABSENCE_OUT_OF_RANGE;
}
/** El motivo se pide solo si el valor nuevo baja respecto del vigente (RD-07). */
export const absenceNeedsReason = (draft: string, current: string): boolean => /^[1-9]\d*$/.test(draft) && /^[1-9]\d*$/.test(current) && Number(draft) < Number(current);
