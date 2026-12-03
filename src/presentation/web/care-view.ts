/** @implements REQ-CUI15-001, REQ-CUI15-002, EDGE-015-013, EDGE-015-014, EDGE-015-015, REQ-CUI15-003, INV-CUI15-001, SC-015-013, SC-015-014, SC-015-015, SC-015-016, REQ-CLI20-006 */
/**
 * Textos y reglas de presentación del Modo cuidador (Feature 012, Bloque C, #26; T1656; REQ-CAR12-004, REQ-CAR12-005, REQ-CAR12-008, EDGE-012-049). Presentación pura, sin leer el servidor: la
 * pantalla solo ofrece lo que `access/me` dice que el servidor permite, y el servidor vuelve a comprobarlo en cada escritura.
 */
import { MAX_ROUTINES_PER_PET, MAX_ROUTINE_ROWS_PER_PET } from './care-limits.ts';
import { BRAND_NAME } from './brand.ts';
import type { CareKind, CareOccurrenceView, CareRoutineView, CaregiverLevel, ConflictInfo, DoseUnit, MyCareAccessView, OccurrenceState } from './care-api.ts';

/** Avisos de límites de producto (REQ-CAR12-008): sin consejo clínico (literal del contrato) y sin recordatorios. */
export const CARE_LIMITS_NOTICE = 'Las instrucciones las define el propietario; ante dudas consulta al veterinario';
/** Solo «Sin notificaciones» viene del contrato (REQ-CAR12-008); el resto de la frase es texto de producto. */
export const CARE_NO_REMINDERS_NOTICE = `${BRAND_NAME} no envía recordatorios ni notificaciones: revisa esta pantalla a la hora de cada tarea.`;
/** Advertencia de doble administración (maggie M-4, REQ-CAR12-003): literal del contrato. */
export const DOUBLE_DOSE_WARNING = 'Registrar la toma no la impide: verifica en el registro antes de darla';
/** Texto del editor de medicación (contrato `createCareRoutine`): literal. */
export const DOSE_DISCLAIMER = `${BRAND_NAME} registra la indicación que escribes; no calcula ni verifica dosis, ni interacciones. Sigue siempre la indicación de tu veterinario.`;
export const TIMEZONE_LABEL = 'Hora de Bogotá';
/** La misma etiqueta dentro de una frase («08:00 (hora de Bogotá)»): solo cambia la inicial; «Bogotá» conserva su mayúscula. */
export const TIMEZONE_INLINE = 'hora de Bogotá';
/** Ventana de deshacer del autor no titular (CARE_LOG_UNDO_MINUTES del dominio, espejo de presentación; el servidor decide). */
export const CARE_UNDO_MINUTES = 10;
/** 403 al deshacer: el motivo real es la ventana de 10 minutos o la autoría, no el nivel del cuidador. */
export const REVERT_FORBIDDEN_TEXT = `No puedes deshacer este registro. Quien lo hizo puede deshacerlo solo durante los primeros ${CARE_UNDO_MINUTES} minutos; pasado ese tiempo, solo un propietario puede hacerlo.`;

/** Ofrecer «Deshacer»: un titular siempre (pasados 10 minutos con motivo); el autor no titular solo dentro de la ventana, igual que el servidor (`assertCanRevert`). */
export function canOfferRevert(input: { readonly canLogCare: boolean; readonly canManageRoutines: boolean; readonly entry: { readonly performedByMe: boolean; readonly performedAt: string; readonly revertedAt: string | null } | null; readonly nowMs: number }): boolean {
  const { entry } = input;
  if (!input.canLogCare || entry === null || entry.revertedAt !== null) return false;
  if (input.canManageRoutines) return true;
  return entry.performedByMe && input.nowMs - Date.parse(entry.performedAt) <= CARE_UNDO_MINUTES * 60_000;
}

export const KIND_LABEL: Readonly<Record<CareKind, string>> = { MEDICATION: 'Medicina', MEAL: 'Comida', WALK: 'Paseo', OTHER: 'Otra tarea' };
export const UNIT_LABEL: Readonly<Record<DoseUnit, string>> = { MG: 'mg', MCG: 'mcg', ML: 'ml', TABLET: 'tableta(s)', DROP: 'gota(s)' };
export const STATE_LABEL: Readonly<Record<OccurrenceState, string>> = { PENDING: 'Pendiente', DONE: 'Hecho', SKIPPED: 'Omitido', OVERDUE: 'Atrasado' };
export const LEVEL_LABEL: Readonly<Record<CaregiverLevel, string>> = { VIEW_ONLY: 'Solo ver el cuidado', BASIC_LOG: 'Ver y registrar el cuidado' };
export const WEEKDAYS: ReadonlyArray<{ readonly n: number; readonly label: string }> = [
  { n: 1, label: 'Lunes' },
  { n: 2, label: 'Martes' },
  { n: 3, label: 'Miércoles' },
  { n: 4, label: 'Jueves' },
  { n: 5, label: 'Viernes' },
  { n: 6, label: 'Sábado' },
  { n: 7, label: 'Domingo' },
];

export const doseText = (amount: number | null, unit: DoseUnit | null): string | null => (amount === null || unit === null ? null : `${amount} ${UNIT_LABEL[unit]}`);

/** Hora de Bogotá `HH:MM` de un instante ISO (UTC-5 fijo, D12-12). */
export function bogotaTimeOf(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  const minutesOfDay = Math.floor((((ms - 5 * 3_600_000) % 86_400_000) + 86_400_000) % 86_400_000 / 60_000);
  return `${String(Math.floor(minutesOfDay / 60)).padStart(2, '0')}:${String(minutesOfDay % 60).padStart(2, '0')}`;
}

/** Texto visible del conflicto de doble registro (REQ-CAR12-003): quién, a qué hora y en qué estado. */
export function conflictText(info: ConflictInfo | null): string {
  if (info === null) return 'Esa ocurrencia ya fue registrada por otra persona.';
  const state = info.status === 'DONE' ? 'como hecha' : 'como omitida';
  return `Ya la registró ${info.performedByDisplayName} a las ${bogotaTimeOf(info.performedAt)} (hora de Bogotá) ${state}. Revisa el registro antes de darla de nuevo.`;
}

/* ---- Límites de rutinas por mascota (015, Bloque D, `[GH:#89]`; REQ-CUI15-001): topes del dominio de 012, sin duplicar literales ---- */
/** Aviso desde este número de activas (los dos últimos cupos). */
const ROUTINE_NEAR_LIMIT_FROM = MAX_ROUTINES_PER_PET - 2;
/** Aviso de historial desde este número de registros (filas). */
const ROUTINE_ROWS_WARN_FROM = MAX_ROUTINE_ROWS_PER_PET - 10;
export const ROUTINE_HISTORY_NOTE = `Cada cambio de dosis u horario guarda una versión; entre rutinas y versiones puede haber hasta ${MAX_ROUTINE_ROWS_PER_PET} registros.`;
export const ROUTINE_ACTIVE_LIMIT_TEXT = `Ya tienes ${MAX_ROUTINES_PER_PET} rutinas activas, el máximo. Desactiva una para crear otra.`;
export const ROUTINE_ROWS_LIMIT_TEXT = `Esta mascota llegó al máximo de ${MAX_ROUTINE_ROWS_PER_PET} registros entre rutinas y versiones guardadas. Desactiva rutinas que ya no uses; no se pueden crear más por ahora.`;

export interface RoutineQuota {
  readonly active: number;
  /** Total de registros (rutinas y versiones) de `GET routines?includeInactive=true`. */
  readonly rows: number;
  readonly canCreate: boolean;
  readonly text: string;
  readonly historyNote: string | null;
  readonly historyWarning: string | null;
}

/** Contador y avisos de límites: solo cuentan las vigentes y activas para «X de 20»; el total de 100 sale de `routines.length`. */
export function routineQuota(routines: readonly CareRoutineView[]): RoutineQuota {
  const active = routines.filter((r) => r.active && r.effectiveTo === null).length;
  const rows = routines.length;
  const left = MAX_ROUTINES_PER_PET - active;
  const base = `${active} de ${MAX_ROUTINES_PER_PET} rutinas activas`;
  const text = left <= 0 ? `${base}. Llegaste al máximo: desactiva una para crear otra.` : active >= ROUTINE_NEAR_LIMIT_FROM ? `${base}. ${left === 1 ? 'Te queda 1.' : `Te quedan ${left}.`}` : base;
  const historyWarning = rows >= ROUTINE_ROWS_WARN_FROM && rows < MAX_ROUTINE_ROWS_PER_PET ? `Quedan ${MAX_ROUTINE_ROWS_PER_PET - rows} versiones guardadas antes de llegar al máximo de ${MAX_ROUTINE_ROWS_PER_PET}.` : null;
  return { active, rows, canCreate: left > 0, text, historyNote: rows > 0 ? ROUTINE_HISTORY_NOTE : null, historyWarning };
}

/** `ERR-CAR12-ROUTINE-LIMIT`: con el tope de activas dice cuál es la causa; si no, es el tope de registros. */
export const routineLimitErrorText = (activeCount: number): string => (activeCount >= MAX_ROUTINES_PER_PET ? ROUTINE_ACTIVE_LIMIT_TEXT : ROUTINE_ROWS_LIMIT_TEXT);

/* ---- Copy del acceso del cuidador (015, REQ-CUI15-002): sin jerga ---- */
/** T2819 (REQ-CLI20-008): título de la tarjeta superior; «Qué puede hacer cada cuidador» pasa a subtítulo. */
export const CARE_ACCESS_TITLE = 'Cuidadores registrados en tu tipi';
export const CARE_ACCESS_SUBTITLE = 'Qué puede hacer cada cuidador';
/** Texto del InfoTip junto al aviso de acceso (aprobado por Neo en T2704). */
export const CARE_ACCESS_INFOTIP = 'El cuidador debe tener cuenta creada en la plataforma y haber sido agregado antes al Tipi con rol Cuidador.';
export const CARE_ACCESS_REQUIREMENT = 'Para dar acceso, el cuidador debe ser miembro activo de un Tipi con rol Cuidador y tener esta mascota asignada.';
export const CARE_LEVEL_LINES: readonly string[] = [
  'Ver: la persona ve las rutinas y lo ya registrado.',
  'Registrar: además puede marcar tomas y comidas como hechas.',
  'Sus permisos sobre pesos, vacunas, archivos y fotos no cambian.',
  'Mientras no elijas una opción, solo puede ver.',
];

/**
 * Descripción del nivel del cuidador (EDGE-012-049): `VIEW_ONLY` limita solo rutinas y registros de cuidado y NUNCA se presenta como «solo lectura» general, porque el rol
 * conserva sus permisos clínicos (pesos, medidas, eventos sanitarios, archivos y fotos).
 */
export function levelDescription(access: MyCareAccessView): string | null {
  if (!access.caregiver) return null;
  const clinical = access.clinicalPermissionsUnchanged ? ' Tus permisos sobre pesos, vacunas, archivos y fotos no cambian.' : '';
  if (access.canLogCare) return `Puedes ver las rutinas y marcar tomas y comidas como hechas.${clinical}`;
  const base = access.defaultedToViewOnly ? 'Aún no te han dado permiso para marcar tomas, así que por ahora solo puedes ver.' : 'Puedes ver las rutinas y lo ya registrado, pero no marcar nada.';
  return `${base}${clinical}`;
}

/** Agrupa las ocurrencias por hora (el servidor ya las ordena cronológicamente, INV-SORT-001). */
export function groupByTime(items: readonly CareOccurrenceView[]): ReadonlyArray<{ readonly time: string; readonly items: readonly CareOccurrenceView[] }> {
  const groups: Array<{ time: string; items: CareOccurrenceView[] }> = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last !== undefined && last.time === item.occurrenceTime) last.items.push(item);
    else groups.push({ time: item.occurrenceTime, items: [item] });
  }
  return groups;
}

/** Horas «08:00, 20:30» a lista; lo que no sea HH:MM se deja para que el servidor lo rechace con 422. */
export const parseTimes = (text: string): string[] => text.split(/[\s,;]+/).filter((t) => t !== '').map((t) => (/^\d:\d{2}$/.test(t) ? `0${t}` : t));

/* ---- Modo cuidador en el Tipi (014, Bloque C, `[GH:#93]`; copy final de /sati: neutral, sin criterio clínico) ---- */
/* ---- Finalidad del Modo cuidador (017, Bloque I, T2443; acta `/sati` T2440 §4.1): parrafo central IDENTICO en Tipis y ficha; frase final segun el rol ---- */
export const CARE_PURPOSE_TITLE = 'Para qué sirve el Modo cuidador';
export const CARE_PURPOSE_BODY =
  'El Modo cuidador sirve para cuidar juntos a una mascota. Aquí ves qué hay que hacer hoy (medicinas, comidas, paseos y otras tareas), marcas lo que ya se hizo y revisas lo que pasó antes. Así, cuando varias personas cuidan a la misma mascota, todas saben qué falta y qué ya está hecho.';
export const CARE_PURPOSE_TIPI =
  'Aquí ves las mascotas de este Tipi. Lo que puedes registrar depende del acceso que te dio su propietario: con «Ver» solo consultas y con «Registrar» también marcas lo que hiciste.';
export const CARE_PURPOSE_OWNER = 'Como propietario, creas las rutinas, decides qué puede hacer cada cuidador y puedes dar un enlace temporal a alguien sin cuenta.';
export const CARE_PURPOSE_CAREGIVER = 'Lo que puedes registrar depende del acceso que te dio su propietario: con «Ver» solo consultas y con «Registrar» también marcas lo que hiciste.';
export const HCARE_BLOCK_FILTER_LINE = 'Elige de qué mascotas quieres ver los pendientes y el historial.';
export const HCARE_BLOCK_TODAY_TITLE = 'Pendientes de hoy';
export const HCARE_BLOCK_TODAY_LINE = 'Lo que toca hoy, por mascota.';
/** Líneas de propósito de los bloques de la ficha (J5, REQ-CUI17-006; acta sati Bloque J §6.2). */
export const careBlockTodayLine = (petName: string): string => `Lo que toca hoy para ${petName}.`;
export const careBlockRoutinesLine = (petName: string): string => `Crea, cambia o desactiva las rutinas de ${petName}.`;
export const HCARE_TITLE = 'Modo cuidador';

/** Descripcion bajo el titulo de Modo cuidador del Tipi (T2363, REQ-UXC17-001; copy del acta sati T2360 §1; sin «solo lectura», EDGE-012-049). */
export const HCARE_INTRO = 'Revisa las rutinas de cuidado de hoy de las mascotas de este Tipi y marca las que ya hiciste. Lo que puedes registrar depende del acceso que te dio su propietario.';
export const HCARE_LOADING = 'Cargando pendientes…';
export const HCARE_NO_PETS = 'Este Tipi aún no tiene mascotas. Agrega una desde Mascotas.';
export const HCARE_NO_ROUTINES = 'Las mascotas de este Tipi aún no tienen rutinas de cuidado.';
export const HCARE_NO_ACCESS = 'No hay pendientes de cuidado para ti en este Tipi hoy. Si cuidas una mascota, su propietario puede darte acceso.';
export const HCARE_NONE_TODAY = 'Sin pendientes hoy.';
export const HCARE_ALL_DONE = 'Todo al día por hoy.';
export const HCARE_NO_NEXT = 'Sin rutinas programadas en los próximos 7 días.';
export const HCARE_REFRESHED = 'Pendientes actualizados.';
export const HCARE_REFRESH = 'Actualizar';
export const HCARE_REFRESH_LABEL = 'Actualizar pendientes de cuidado';
export const HCARE_RETRY = 'Reintentar';
export const HCARE_FILTER_LABEL = 'Mascota';
export const HCARE_FILTER_ALL = 'Todas';
/* ---- Filtro multiselección de mascotas (017, Bloque H, T2383, `[GH:#123]`; acta sati T2380 §2; REQ-CUI17-002) ---- */
export const HCARE_FILTER_LEGEND = 'Mascotas que ver';
export const HCARE_SEE_ALL = 'Ver todas';
export const HCARE_MIN_ONE = 'Debe haber al menos una mascota. Se muestran todas.';
export const HCARE_ALL_SHOWN = 'Mostrando todas las mascotas.';

/**
 * Alterna una mascota del filtro. Conserva el orden de la lista cerrada `allIds`. Desmarcar la última restablece todas y devuelve el aviso de mínimo una (nunca queda un estado vacío).
 */
export function togglePet(allIds: readonly string[], selected: readonly string[], id: string): { readonly selected: readonly string[]; readonly notice: string | null } {
  if (!allIds.includes(id)) return { selected, notice: null };
  const has = selected.includes(id);
  const next = allIds.filter((x) => (x === id ? !has : selected.includes(x)));
  if (next.length === 0) return { selected: [...allIds], notice: HCARE_MIN_ONE };
  return { selected: next, notice: null };
}

/** Anuncio educado del filtro: «Mostrando 2 de 4 mascotas: Luna y Max.» (con 3 o más: comas y «y» final). */
export function petFilterStatus(names: readonly string[], total: number): string {
  const list = names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
  return `Mostrando ${names.length} de ${total} mascotas: ${list}.`;
}

/* ---- Historial de rutinas (017, Bloque H, T2382, `[GH:#123]`; acta sati T2380 §3.5; REQ-CUI17-001): solo lectura ---- */
/** Retención de las tomas (espejo de presentación de `CARE_LOG_OTHER_RETENTION_DAYS` / `CARE_LOG_MEDICATION_RETENTION_DAYS`, `feature-012-limits.ts`; anclado por la prueba t2058). Solo se usa para el aviso. */
export const CARE_LOG_OTHER_RETENTION_DAYS = 365;
export const CARE_LOG_MEDICATION_RETENTION_DAYS = 1095;
const retentionYears = (days: number): string => (days === 365 ? '1 año' : `${Math.round(days / 365)} años`);
export const HCARE_HISTORY_TITLE = 'Historial de rutinas';
export const HCARE_HISTORY_INTRO = 'Aquí ves las rutinas que ya se desactivaron o terminaron y las tomas que se registraron.';
export const HCARE_HISTORY_RETENTION = `${BRAND_NAME} guarda las tomas ${retentionYears(CARE_LOG_OTHER_RETENTION_DAYS)}, y ${retentionYears(CARE_LOG_MEDICATION_RETENTION_DAYS)} las de medicación. Lo anterior ya no se conserva.`;
export const HCARE_HISTORY_EMPTY = 'Todavía no hay rutinas desactivadas ni terminadas. Cuando desactives una rutina o llegue su fecha final, aparecerá aquí.';
export const HCARE_HISTORY_NO_ENTRIES = `Sin tomas registradas en el periodo que ${BRAND_NAME} conserva.`;
export const HCARE_HISTORY_MORE_PENDING = 'Aún no se cargaron las tomas de esta rutina. Usa «Mostrar más tomas».';
export const HCARE_HISTORY_LOADING = 'Cargando historial…';
export const HCARE_HISTORY_MORE_ENTRIES = 'Mostrar más tomas';
export const HCARE_HISTORY_SHOW_ENTRIES = 'Ver tomas';
export const HCARE_HISTORY_HIDE_ENTRIES = 'Ocultar tomas';
export const hcareHistoryPetEmpty = (name: string): string => `${name} no tiene rutinas desactivadas ni terminadas.`;
export const hcareHistoryPetFailed = (name: string): string => `No pudimos cargar el historial de ${name}.`;
export const hcareHistoryMoreLoaded = (count: number): string => (count === 1 ? 'Se cargó 1 toma más.' : `Se cargaron ${count} tomas más.`);

/** Horizonte de la «próxima rutina» (Q14-07). */
export const HCARE_HORIZON_DAYS = 7;

export interface NextCareOccurrence {
  readonly title: string;
  /** Fecha civil de Bogotá `YYYY-MM-DD`. */
  readonly date: string;
  readonly time: string;
  /** 0 = hoy (hora aún por venir), 1 = mañana… */
  readonly daysAhead: number;
}

const DAY_MS = 86_400_000;
const WEEKDAY_ES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const;
const pad2 = (n: number): string => String(n).padStart(2, '0');
/** Días desde 1970-01-01 → fecha civil `[año, mes, día]` (algoritmo de Hinnant; aritmética entera, sin `Date`: la UI no mide tiempo, REQ-UI-002). */
function civilFromDays(days: number): [number, number, number] {
  const z = days + 719_468;
  const era = Math.floor(z / 146_097);
  const doe = z - era * 146_097;
  const yoe = Math.floor((doe - Math.floor(doe / 1_460) + Math.floor(doe / 36_524) - Math.floor(doe / 146_096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  return [yoe + era * 400 + (month <= 2 ? 1 : 0), month, day];
}
/** Fecha civil → días desde 1970-01-01 (inverso de `civilFromDays`). */
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month > 2 ? month - 3 : month + 9) + 2) / 5) + day - 1;
  return era * 146_097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy - 719_468;
}
/** Día de la semana ISO (1 = lunes … 7 = domingo) de un día contado desde 1970-01-01 (jueves). */
const isoWeekday = (days: number): number => (((days + 3) % 7) + 7) % 7 + 1;
const isoDay = (days: number): string => {
  const [y, m, d] = civilFromDays(days);
  return `${y}-${pad2(m)}-${pad2(d)}`;
};

/**
 * Próxima ocurrencia de las rutinas, en hora de Bogotá, dentro de `horizonDays` días (inclusive; Q14-07). Pura: solo mira rutinas `active`, vigentes (no sustituidas), dentro de
 * `startDate`/`endDate` (o `ongoing`) y con ese día en `daysOfWeek` (1 = lunes). Hoy solo cuenta una hora posterior a la actual. Devuelve la primera por fecha y hora, o `null`.
 */
export function nextCareOccurrence(routines: readonly CareRoutineView[], nowMs: number, horizonDays: number = HCARE_HORIZON_DAYS): NextCareOccurrence | null {
  const bogotaMs = nowMs - 5 * 3_600_000; // Bogotá es UTC-5 fijo (D12-12)
  const today = Math.floor(bogotaMs / DAY_MS);
  const minutes = Math.floor((((bogotaMs % DAY_MS) + DAY_MS) % DAY_MS) / 60_000);
  const nowTime = `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
  for (let ahead = 0; ahead <= horizonDays; ahead += 1) {
    const day = today + ahead;
    const date = isoDay(day);
    const weekday = isoWeekday(day);
    let best: { title: string; time: string } | null = null;
    for (const r of routines) {
      if (!r.active || r.effectiveTo !== null || !r.daysOfWeek.includes(weekday) || date < r.startDate || (!r.ongoing && r.endDate !== null && date > r.endDate)) continue;
      for (const time of r.timesOfDay) {
        if (ahead === 0 && time <= nowTime) continue;
        if (best === null || time < best.time) best = { title: r.title, time };
      }
    }
    if (best !== null) return { ...best, date, daysAhead: ahead };
  }
  return null;
}

/** Días civiles de Bogotá desde el día de `nowMs` hasta `date` (`YYYY-MM-DD`): 0 = hoy, 1 = mañana. Para la próxima ocurrencia que ya trae el servidor (enlace temporal, T2058). */
export function bogotaDaysAhead(date: string, nowMs: number): number {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return daysFromCivil(year, month, day) - Math.floor((nowMs - 5 * 3_600_000) / DAY_MS);
}

const MONTH_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] as const;

/** «Próxima: Paseo · lunes 30 nov, a las 17:30 (hora de Bogotá)»; hoy y mañana en lugar del día de la semana. Solo cita el título que escribió el propietario (sin dosis ni recomendación). */
export function nextRoutineText(next: NextCareOccurrence): string {
  const [year, month, day] = next.date.split('-').map(Number) as [number, number, number];
  const weekday = WEEKDAY_ES[isoWeekday(daysFromCivil(year, month, day)) % 7]!;
  const dayMonth = `${day} ${MONTH_ES[month - 1]}`;
  const label = next.daysAhead === 0 ? `hoy, ${dayMonth}` : next.daysAhead === 1 ? `mañana, ${dayMonth}` : `${weekday} ${dayMonth}`;
  return `Próxima: ${next.title} · ${label}, a las ${next.time} (${TIMEZONE_INLINE})`;
}

/** Instante en hora de Bogotá (UTC-5 fijo, D12-12) desglosado para frases como «lunes 2 dic a las 14:35»; aritmética entera, sin `Date` (REQ-UI-002). `null` si el instante no es válido. */
export interface BogotaMoment {
  readonly weekday: string;
  readonly day: number;
  readonly month: string;
  readonly time: string;
}
export function bogotaMoment(ms: number): BogotaMoment | null {
  if (!Number.isFinite(ms)) return null;
  const bogotaMs = ms - 5 * 3_600_000;
  const days = Math.floor(bogotaMs / DAY_MS);
  const minutes = Math.floor((((bogotaMs % DAY_MS) + DAY_MS) % DAY_MS) / 60_000);
  const [, month, day] = civilFromDays(days);
  return { weekday: WEEKDAY_ES[isoWeekday(days) % 7]!, day, month: MONTH_ES[month - 1]!, time: `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}` };
}

/** Ejecuta `work` sobre cada elemento con a lo sumo `limit` tareas a la vez y conserva el orden del resultado. */
export async function mapLimit<T, R>(items: readonly T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let cursor = 0;
  const worker = async (): Promise<void> => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      out[index] = await work(items[index]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
