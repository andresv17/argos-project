/**
 * Historial de rutinas del Modo Cuidador (Feature 017, Bloque H, T2382, `[GH:#123]`; acta sati T2380 §1; `AD-17-37`; REQ-CUI17-001). Composición EN CLIENTE con lo que el servidor ya expone:
 * `listRoutines(petId, true)` + `listLog` (por cursor). Sin contrato ni lectura nueva de servidor. Solo lectura: nada de lo que se carga aquí escribe.
 * - Una tarjeta por SERIE (cada edición crea otra versión): datos de la última versión; entra si está desactivada o «finalizada» (activa, no continua, `endDate` vencida; estado derivado, no persistido).
 * - Las tomas son las que el servidor devuelve (ya depuradas por retención): lo ausente no se inventa; un horario sin registro NO se convierte en toma «omitida».
 * @implements REQ-CUI17-001, SC-017-009
 */
import type { CareApi, CareHistoryEntryView, CareKind, CareRoutineView, DoseUnit } from './care-api.ts';

export type HistoryStatus = 'DEACTIVATED' | 'ENDED';
export interface RoutineHistoryCard {
  readonly seriesId: string;
  readonly title: string;
  readonly kind: CareKind;
  readonly status: HistoryStatus;
  /** Fecha civil (Bogotá) de la desactivación o del fin. */
  readonly statusDate: string;
  readonly startDate: string;
  readonly endDate: string | null;
  readonly doseAmount: number | null;
  readonly doseUnit: DoseUnit | null;
  readonly timesOfDay: readonly string[];
  readonly daysOfWeek: readonly number[];
  readonly entries: readonly CareHistoryEntryView[];
}
export interface RoutineHistoryPage {
  readonly cards: RoutineHistoryCard[];
  readonly nextCursor: string | null;
}
/** Tomas por página del log (el servidor admite hasta 100). */
export const HISTORY_LOG_PAGE_SIZE = 50;

/** Fecha civil `YYYY-MM-DD` → `DD/MM/AAAA` (texto; sin `Date`). */
export const formatCivilDate = (date: string): string => {
  const [y, m, d] = date.split('-');
  return y === undefined || m === undefined || d === undefined ? date : `${d}/${m}/${y}`;
};

/** Días civiles desde 1970-01-01 (algoritmo de Hinnant; aritmética pura, sin `Date`). */
const daysFromCivil = (y: number, m: number, d: number): number => {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
};
const civilFromDays = (z0: number): string => {
  const z = z0 + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  const y = yoe + era * 400 + (m <= 2 ? 1 : 0);
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

/** Fecha civil `YYYY-MM-DD` en America/Bogota (UTC-5, sin horario de verano). Acepta fecha civil (se devuelve igual) o instante ISO con hora (`effectiveTo`). Sin `Date`: aritmética sobre componentes. */
export const toBogotaCivilDate = (value: string): string => {
  if (!value.includes('T')) return value;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/.exec(value);
  if (m === null) return value.slice(0, 10);
  const [, ys, ms, ds, hs, mins, tz] = m;
  let offsetMin = 0;
  if (tz !== undefined && tz !== 'Z') offsetMin = (tz.startsWith('-') ? -1 : 1) * (Number(tz.slice(1, 3)) * 60 + Number(tz.slice(4, 6)));
  const wallMin = Number(hs) * 60 + Number(mins);
  const bogotaMin = wallMin - offsetMin - 5 * 60;
  const dayShift = Math.floor(bogotaMin / 1440);
  return civilFromDays(daysFromCivil(Number(ys), Number(ms), Number(ds)) + dayShift);
};

/** Series inactivas o finalizadas con sus tomas, la más reciente primero. `today` = fecha civil de Bogotá. */
export function buildRoutineHistory(routines: readonly CareRoutineView[], entries: readonly CareHistoryEntryView[], today: string): RoutineHistoryCard[] {
  const bySeries = new Map<string, CareRoutineView[]>();
  for (const r of routines) bySeries.set(r.seriesId, [...(bySeries.get(r.seriesId) ?? []), r]);
  const cards: RoutineHistoryCard[] = [];
  for (const [seriesId, versions] of bySeries) {
    const latest = versions.reduce((a, b) => (b.version > a.version ? b : a));
    let status: HistoryStatus;
    let statusDate: string;
    if (!latest.active) {
      status = 'DEACTIVATED';
      statusDate = toBogotaCivilDate(latest.effectiveTo ?? latest.endDate ?? latest.startDate);
    } else if (!latest.ongoing && latest.endDate !== null && latest.endDate < today) {
      status = 'ENDED';
      statusDate = latest.endDate;
    } else {
      continue;
    }
    const ids = new Set(versions.map((v) => v.id));
    cards.push({
      seriesId,
      title: latest.title,
      kind: latest.kind,
      status,
      statusDate,
      startDate: latest.startDate,
      endDate: latest.endDate !== null && latest.endDate < statusDate ? latest.endDate : statusDate,
      doseAmount: latest.doseAmount,
      doseUnit: latest.doseUnit,
      timesOfDay: latest.timesOfDay,
      daysOfWeek: latest.daysOfWeek,
      entries: entries.filter((e) => ids.has(e.routineId)),
    });
  }
  return cards.sort((a, b) => (a.statusDate < b.statusDate ? 1 : a.statusDate > b.statusDate ? -1 : 0));
}

/** Una mascota: rutinas (con inactivas) + una página del log. Con `cursor` pide la página siguiente. */
export async function loadRoutineHistory(api: CareApi, petId: string, today: string, cursor?: string | null): Promise<RoutineHistoryPage> {
  const [routines, log] = await Promise.all([api.listRoutines(petId, true), api.listLog(petId, { limit: HISTORY_LOG_PAGE_SIZE, ...(cursor === undefined || cursor === null ? {} : { cursor }) })]);
  return { cards: buildRoutineHistory(routines, log.items, today), nextCursor: log.nextCursor };
}

/** Añade a las tarjetas ya mostradas las tomas de la página siguiente (por serie) y el nuevo cursor; series nuevas se agregan. */
export function mergeHistoryPage(prev: RoutineHistoryPage, next: RoutineHistoryPage): RoutineHistoryPage {
  const known = new Set(prev.cards.map((c) => c.seriesId));
  const cards = prev.cards.map((c) => {
    const more = next.cards.find((n) => n.seriesId === c.seriesId);
    return more === undefined ? c : { ...c, entries: [...c.entries, ...more.entries] };
  });
  return { cards: [...cards, ...next.cards.filter((n) => !known.has(n.seriesId))], nextCursor: next.nextCursor };
}
