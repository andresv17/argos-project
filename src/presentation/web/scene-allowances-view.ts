/**
 * Vista de usuario de los remanentes de escenas y mensajes de bloqueo por causa (feature 017, Bloque A2, T2416; acta `/sati` T2402 §2, §3 y §5; REQ-BUG17-010, REQ-BUG17-011, INV-BUG17-007, AD-17-02, AD-17-24,
 * AD-17-28). Sin React ni red. La fecha o la ventana la compone la interfaz con `getSceneAllowances` (el `problem+json` no se amplia); el texto sale SIEMPRE de aqui, nunca de `detail` del servidor,
 * y la persona nunca ve «409», un codigo HTTP, USD, costos ni «presupuesto». `windowKey` es interno y no se muestra. Bloque I (T2443): la cuota propia se dice con una frase directa y la fecha de renovacion siempre que sea legible; el cupo global NO se renderiza ni aparece en ningun mensaje (REQ-ESC17-001, EDGE-017-025).
 *
 * @implements EDGE-017-025, EDGE-017-026, REQ-ESC17-001, REQ-ESC17-002, REQ-ESC17-003, SC-017-027, REQ-BUG17-010, REQ-BUG17-011, INV-BUG17-007, SC-017-013, SC-017-018
 */
import type { AllowanceWindow, SceneAllowances } from './scene-api.ts';

export type SceneBlockCode =
  | 'ERR-SCENE-SPEND-CAP-REACHED'
  | 'ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED'
  | 'ERR-SCENE-QUOTA-EXCEEDED'
  | 'ERR-SCENE-COOLDOWN-ACTIVE'
  | 'ERR-SCENE-FAILED-LIMIT'
  | 'ERR-SCENE-CLOSED-LIMIT'
  | 'ERR-SCENE-ACTOR-LIMIT';

/** Los 7 codigos de bloqueo por causa (REQ-BUG17-010). */
export const SCENE_BLOCK_CODES: readonly SceneBlockCode[] = ['ERR-SCENE-SPEND-CAP-REACHED', 'ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED', 'ERR-SCENE-QUOTA-EXCEEDED', 'ERR-SCENE-COOLDOWN-ACTIVE', 'ERR-SCENE-FAILED-LIMIT', 'ERR-SCENE-CLOSED-LIMIT', 'ERR-SCENE-ACTOR-LIMIT'];
export const isSceneBlockCode = (code: string): code is SceneBlockCode => (SCENE_BLOCK_CODES as readonly string[]).includes(code);

export const ALW_HEADING = 'Tu disponibilidad';
export const ALW_DETAILS_SUMMARY = 'Límites de uso';
export const ALW_DETAILS_SUMMARY_EXHAUSTED = 'Límites de uso: hay un límite agotado';
export const ALW_LOAD_FAIL = 'No pudimos cargar tus límites de uso. Puedes seguir usando la escena.';

const TIME_ZONE = 'America/Bogota';
const normalize = (text: string): string => text.replace(/[  ]/g, ' ');
const dayFormat = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', timeZone: TIME_ZONE });
const dayWeekFormat = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TIME_ZONE });
const timeFormat = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TIME_ZONE });
const isoDay = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: TIME_ZONE });
const yearOf = new Intl.DateTimeFormat('en-CA', { year: 'numeric', timeZone: TIME_ZONE });

const dayKey = (ms: number): string => isoDay.format(ms);

/** «el 1 de diciembre» (MONTH), «el lunes 7 de diciembre» (WEEK) o «mañana» (DAY) a partir del `resetsAt` de calendario; `null` si no es legible. */
export function calendarRenewalText(resetsAt: string | null, period: 'DAY' | 'WEEK' | 'MONTH', nowMs?: number): string | null {
  if (resetsAt === null) return null;
  const at = Date.parse(resetsAt);
  if (Number.isNaN(at)) return null;
  if (period === 'DAY') return 'mañana';
  // Sin reloj inyectado (la UI no lee `Date`, REQ-UI-002) no se compara el anio: se muestra solo cuando se conoce el actual.
  const sameYear = nowMs === undefined || yearOf.format(at) === yearOf.format(nowMs);
  const base = period === 'WEEK' ? normalize(dayWeekFormat.format(at)) : dayFormat.format(at);
  return `el ${base}${sameYear ? '' : ` de ${yearOf.format(at)}`}`;
}

/** «hoy a las 3:40 p. m.», «mañana a las 3:40 p. m.» o «el 2 de diciembre a las 3:40 p. m.» para la ventana movil de 24 h; `null` si no hay instante legible. */
export function rollingRenewalText(resetsAt: string | null, nowMs?: number): string | null {
  if (resetsAt === null) return null;
  const at = Date.parse(resetsAt);
  if (Number.isNaN(at)) return null;
  const time = normalize(timeFormat.format(at));
  if (nowMs !== undefined) {
    const day = dayKey(at);
    if (day === dayKey(nowMs)) return `hoy a las ${time}`;
    if (day === dayKey(nowMs + 86_400_000)) return `mañana a las ${time}`;
  }
  return `el ${dayFormat.format(at)} a las ${time}`;
}

/** Espera legible a partir de segundos (Retry-After): segundos, minutos o horas hacia arriba. */
export function waitSpan(seconds: number): string {
  if (seconds < 60) return `${seconds} ${seconds === 1 ? 'segundo' : 'segundos'}`;
  if (seconds < 3600) {
    const minutes = Math.ceil(seconds / 60);
    return `${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`;
  }
  const hours = Math.ceil(seconds / 3600);
  return `${hours} ${hours === 1 ? 'hora' : 'horas'}`;
}

const periodPer = (period: SceneAllowances['period']): string => (period === 'DAY' ? 'por día' : period === 'WEEK' ? 'por semana' : 'por mes');
const periodWord = (period: SceneAllowances['period']): string => (period === 'DAY' ? 'hoy' : period === 'WEEK' ? 'esta semana' : 'este mes');
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export interface AllowanceRow {
  readonly id: 'userQuota' | 'platformQuota' | 'attemptsPerDay' | 'failedForScene' | 'closedWithoutCallForScene' | 'cooldown';
  readonly label: string;
  readonly text: string;
  readonly exhausted: boolean;
}

/** Cuando se libera una ventana movil agotada: fecha con hora o, sin instante, una frase neutra. */
const rollingWhen = (window: AllowanceWindow, nowMs?: number): string => {
  const when = rollingRenewalText(window.resetsAt, nowMs);
  return when === null ? 'cuando termine la ventana de 24 horas' : when;
};

/**
 * Filas del portal (SC-017-018): cuota propia (frase directa), intentos del dia, fallos y cerrados de la escena (omitidos sin escena) y espera entre intentos (solo mientras hay segundos). Sin cupo de la plataforma,
 * USD, costos ni `windowKey`.
 */
export function sceneAllowanceRows(allowances: SceneAllowances, nowMs?: number): readonly AllowanceRow[] {
  const rows: AllowanceRow[] = [];
  const { userQuota, antiAbuse, period } = allowances;
  const userDate = calendarRenewalText(userQuota.resetsAt, period, nowMs);
  const userEnd = userDate === null ? '' : ` Se renueva ${userDate}.`;
  const generations = (n: number): string => (n === 1 ? '1 generación' : `${n} generaciones`);
  // Frase directa (REQ-ESC17-002): sin rotulo comparativo ni cupo global (REQ-ESC17-001); la fecha de renovacion se dice siempre que sea legible (H-17-I4).
  const userText =
    userQuota.remaining === 0
      ? `Llegaste a tu límite de ${generations(userQuota.max)} ${periodPer(period)}.${userEnd}`
      : `${userQuota.remaining === 1 ? 'Te queda' : 'Te quedan'} ${userQuota.remaining} de ${userQuota.max === 1 ? '1 generación' : `${userQuota.max} generaciones`} ${periodWord(period)}.${userEnd}`;
  rows.push({ id: 'userQuota', label: ALW_HEADING, exhausted: userQuota.remaining === 0, text: userText });
  const windowRow = (id: AllowanceRow['id'], label: string, window: AllowanceWindow, unit: string): AllowanceRow => ({
    id,
    label,
    exhausted: window.remaining === 0,
    text: `${window.remaining === 0 ? 'Agotado. ' : ''}Te quedan ${window.remaining} de ${window.max}${unit} en las últimas 24 horas.${window.remaining === 0 ? ` Podrás intentarlo de nuevo ${rollingWhen(window, nowMs)}.` : ''}`,
  });
  rows.push(windowRow('attemptsPerDay', 'Intentos de hoy', antiAbuse.attemptsPerDay, ' intentos'));
  if (antiAbuse.failedForScene !== null) rows.push(windowRow('failedForScene', 'Intentos con error en esta escena', antiAbuse.failedForScene, ''));
  if (antiAbuse.closedWithoutCallForScene !== null) rows.push(windowRow('closedWithoutCallForScene', 'Intentos cerrados sin imagen en esta escena', antiAbuse.closedWithoutCallForScene, ''));
  if (antiAbuse.cooldownSecondsRemaining > 0) rows.push({ id: 'cooldown', label: 'Espera entre intentos', exhausted: false, text: `Podrás intentarlo de nuevo en ${plural(antiAbuse.cooldownSecondsRemaining, 'segundo', 'segundos')}.` });
  return rows;
}

/** Titulo corto de cada bloqueo (§3). */
export const SCENE_BLOCK_TITLE: Readonly<Record<SceneBlockCode, string>> = {
  'ERR-SCENE-SPEND-CAP-REACHED': 'La plataforma llegó a su límite por ahora',
  'ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED': 'Por ahora no hay imágenes disponibles',
  'ERR-SCENE-QUOTA-EXCEEDED': 'Agotaste tus generaciones',
  'ERR-SCENE-FAILED-LIMIT': 'Demasiados intentos con error en esta escena',
  'ERR-SCENE-CLOSED-LIMIT': 'Demasiados intentos sin imagen en esta escena',
  'ERR-SCENE-ACTOR-LIMIT': 'Llegaste a tu límite de intentos',
  'ERR-SCENE-COOLDOWN-ACTIVE': 'Espera un momento',
};

/** Respaldos sin `getSceneAllowances` (§3.1): mismo codigo, sin cifras ni fecha. */
export const SCENE_BLOCK_FALLBACK: Readonly<Record<SceneBlockCode, string>> = {
  'ERR-SCENE-SPEND-CAP-REACHED': 'Por ahora ya no se pueden generar más imágenes. Podrás generar de nuevo cuando se renueve el período de la plataforma. Tu imagen actual sigue disponible.',
  'ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED': 'Por ahora no hay imágenes disponibles entre todos. Podrás generar de nuevo más adelante. Tu imagen actual sigue disponible.',
  'ERR-SCENE-QUOTA-EXCEEDED': 'Agotaste tus generaciones del período. Se renuevan cuando termine. Conservamos tu última imagen.',
  'ERR-SCENE-FAILED-LIMIT': 'Tuviste demasiados intentos con error en esta escena. Podrás intentarlo de nuevo cuando termine la ventana de 24 horas.',
  'ERR-SCENE-CLOSED-LIMIT': 'Tuviste demasiados intentos cerrados sin imagen en esta escena. Podrás intentarlo de nuevo cuando termine la ventana de 24 horas.',
  'ERR-SCENE-ACTOR-LIMIT': 'Llegaste a tu límite de intentos de las últimas 24 horas. Podrás intentarlo de nuevo cuando termine la ventana.',
  'ERR-SCENE-COOLDOWN-ACTIVE': 'Acabas de pedir una imagen de esta escena. Espera unos segundos antes de intentarlo de nuevo.',
};

/** Cuerpo de cada bloqueo compuesto con los remanentes (§3); sin ellos, el respaldo del codigo. Nunca «409», USD, costos ni mes fijo. */
export function sceneBlockBody(code: SceneBlockCode, allowances: SceneAllowances | null, retryAfterSeconds?: number, nowMs?: number): string {
  if (allowances === null) return SCENE_BLOCK_FALLBACK[code];
  const { userQuota, platformQuota, antiAbuse, period } = allowances;
  const whenAfter = (window: AllowanceWindow | null): string => {
    const when = window === null ? null : rollingRenewalText(window.resetsAt, nowMs);
    if (when !== null) return `Podrás intentarlo de nuevo ${when}.`;
    return retryAfterSeconds === undefined ? 'Podrás intentarlo de nuevo cuando termine la ventana de 24 horas.' : `Podrás intentarlo de nuevo en ${waitSpan(retryAfterSeconds)}.`;
  };
  switch (code) {
    case 'ERR-SCENE-SPEND-CAP-REACHED': {
      const date = platformQuota === null ? null : calendarRenewalText(platformQuota.resetsAt, 'MONTH', nowMs);
      return date === null ? SCENE_BLOCK_FALLBACK[code] : `Por ahora ya no se pueden generar más imágenes. Podrás generar de nuevo a partir ${date.startsWith('el ') ? `del ${date.slice(3)}` : `de ${date}`}. Tu imagen actual sigue disponible.`;
    }
    case 'ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED': {
      const date = platformQuota === null ? null : calendarRenewalText(platformQuota.resetsAt, 'MONTH', nowMs);
      if (platformQuota === null || date === null) return SCENE_BLOCK_FALLBACK[code];
      return `Las imágenes de este período ya se usaron entre todos. Podrás generar de nuevo ${date}. Tu imagen actual sigue disponible.`;
    }
    case 'ERR-SCENE-QUOTA-EXCEEDED': {
      const date = calendarRenewalText(userQuota.resetsAt, period, nowMs);
      return date === null ? SCENE_BLOCK_FALLBACK[code] : `Usaste ${userQuota.max === 1 ? 'tu única generación' : `tus ${userQuota.max} generaciones`} del período. Se renuevan ${date}. Conservamos tu última imagen.`;
    }
    case 'ERR-SCENE-FAILED-LIMIT':
      return `Tuviste ${antiAbuse.failedForScene === null ? 'demasiados intentos' : plural(antiAbuse.failedForScene.max, 'intento', 'intentos')} con error en esta escena en las últimas 24 horas. ${whenAfter(antiAbuse.failedForScene)}`;
    case 'ERR-SCENE-CLOSED-LIMIT':
      return `Tuviste ${antiAbuse.closedWithoutCallForScene === null ? 'demasiados intentos' : plural(antiAbuse.closedWithoutCallForScene.max, 'intento', 'intentos')} que se cerraron sin generar imagen en esta escena en las últimas 24 horas. ${whenAfter(antiAbuse.closedWithoutCallForScene)}`;
    case 'ERR-SCENE-ACTOR-LIMIT':
      return `Iniciaste ${plural(antiAbuse.attemptsPerDay.max, 'intento', 'intentos')} en las últimas 24 horas. ${whenAfter(antiAbuse.attemptsPerDay)}`;
    case 'ERR-SCENE-COOLDOWN-ACTIVE': {
      const seconds = retryAfterSeconds ?? (antiAbuse.cooldownSecondsRemaining > 0 ? antiAbuse.cooldownSecondsRemaining : undefined);
      return seconds === undefined ? SCENE_BLOCK_FALLBACK[code] : `Acabas de pedir una imagen de esta escena. Podrás pedir otra en ${waitSpan(seconds)}.`;
    }
  }
}

/** Mensaje completo de un bloqueo (titulo + cuerpo), texto propio por causa (SC-017-013). */
export function sceneBlockMessage(code: SceneBlockCode, allowances: SceneAllowances | null, retryAfterSeconds?: number, nowMs?: number): string {
  return `${SCENE_BLOCK_TITLE[code]}. ${sceneBlockBody(code, allowances, retryAfterSeconds, nowMs)}`;
}
