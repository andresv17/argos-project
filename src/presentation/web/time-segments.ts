/**
 * Reglas puras del campo de hora del síntoma (REQ-PAR17-004, EDGE-017-004): dos segmentos numéricos «Hora» y «Minuto» en 24 h. No valida el rango (lo hace el esquema del
 * contrato `OccurredTime`, `^([01]\d|2[0-3]):[0-5]\d$`): solo reparte, compone y pega. El valor emitido al formulario es `HH:mm` o cadena vacía; un valor incompleto se emite como
 * texto que el esquema rechaza (nunca como una hora válida inventada).
 *
 * @implements REQ-PAR17-004, EDGE-017-004
 */
export interface TimeSegments {
  readonly hour: string;
  readonly minute: string;
}

export const EMPTY_TIME: TimeSegments = { hour: '', minute: '' };
export const TIME_SEGMENT_LENGTH = 2;

/** Solo dígitos, como máximo dos. */
export const timeDigits = (text: string): string => text.replace(/\D/g, '').slice(0, TIME_SEGMENT_LENGTH);

/** Segmentos de un valor `HH:mm` (o vacío); cualquier otro texto deja los segmentos vacíos. */
export function parseTime(value: string): TimeSegments {
  const found = /^(\d{2}):(\d{2})$/.exec(value.trim());
  return found === null ? EMPTY_TIME : { hour: found[1]!, minute: found[2]! };
}

/** Valor del formulario: vacío si ambos segmentos están vacíos; `HH:mm` si están completos; si no, el texto parcial (`9:`), que el esquema rechaza. */
export function composeTime(segments: TimeSegments): string {
  return segments.hour === '' && segments.minute === '' ? '' : `${segments.hour}:${segments.minute}`;
}

/** Incompleto: algún segmento con menos de dos dígitos y no ambos vacíos. */
export const isIncompleteTime = (segments: TimeSegments): boolean => !(segments.hour === '' && segments.minute === '') && (segments.hour.length < TIME_SEGMENT_LENGTH || segments.minute.length < TIME_SEGMENT_LENGTH);

/** Reparte un texto pegado: `HH:mm`, `H:mm`, `HHmm`; cualquier otro texto devuelve `null`. */
export function parsePastedTime(text: string): TimeSegments | null {
  const trimmed = text.trim();
  const colon = /^(\d{1,2})\s*:\s*(\d{1,2})$/.exec(trimmed);
  if (colon !== null) return { hour: colon[1]!.padStart(2, '0'), minute: colon[2]!.padStart(2, '0') };
  const compact = /^(\d{2})(\d{2})$/.exec(trimmed);
  return compact === null ? null : { hour: compact[1]!, minute: compact[2]! };
}
