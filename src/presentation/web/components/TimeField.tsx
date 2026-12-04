/**
 * Campo de hora del síntoma (feature 017, `[GH:#126]`, REQ-PAR17-004; acta /sati T2340 §3): `fieldset` con leyenda «Hora (opcional)» y dos segmentos de texto numérico «Hora» y
 * «Minuto» (24 h, sin `<input type="time">`: la presentación 12/24 h dependería del dispositivo y el contrato exige `HH:mm`). Mismo caparazón visual que `DateField`; sin popup que
 * gestionar. El valor que sale al formulario es `HH:mm` o cadena vacía; el error de incompleto (un segmento) se muestra al enviar y al salir del campo, nunca mientras se escribe, y
 * ningún mensaje refleja lo tecleado (R7).
 *
 * @implements REQ-PAR17-004, EDGE-017-004, NFR-017-004
 */
import { useEffect, useRef, useState, type ChangeEvent, type ClipboardEvent, type FocusEvent, type KeyboardEvent } from 'react';
import { composeTime, isIncompleteTime, parsePastedTime, parseTime, timeDigits, TIME_SEGMENT_LENGTH, type TimeSegments } from '../time-segments.ts';
import { browserTimeZone, timeFieldHelp } from '../time-zone.ts';
import type { FieldErrors } from '../validation.ts';

export const TIME_INCOMPLETE_MESSAGE = 'Completa la hora y los minutos, o deja ambos vacíos.';
export const TIME_INVALID_MESSAGE = 'Escribe una hora válida, de 00:00 a 23:59.';

type SegmentName = 'hour' | 'minute';
const LABEL: Readonly<Record<SegmentName, string>> = { hour: 'Hora', minute: 'Minuto' };
const PLACEHOLDER: Readonly<Record<SegmentName, string>> = { hour: 'HH', minute: 'MM' };

export function TimeField({ id, name, value, onChange, errors, timeZone }: {
  readonly id: string;
  readonly name: string;
  /** `HH:mm` o cadena vacía. */
  readonly value: string;
  readonly onChange: (name: string, value: string) => void;
  readonly errors: FieldErrors;
  /** 020 (T2793): zona en que se anota la hora; por defecto, la del navegador (respaldo America/Bogota). */
  readonly timeZone?: string;
}): JSX.Element {
  const [segments, setSegments] = useState<TimeSegments>(() => parseTime(value));
  const [leftIncomplete, setLeftIncomplete] = useState(false);
  const refs = useRef<Record<SegmentName, HTMLInputElement | null>>({ hour: null, minute: null });
  const lastValue = useRef(value);
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;

  useEffect(() => {
    if (value === lastValue.current) return;
    lastValue.current = value;
    setSegments(parseTime(value));
  }, [value]);

  const commit = (next: TimeSegments, focus: SegmentName | null, caretAtEnd = false): void => {
    setSegments(next);
    setLeftIncomplete(false);
    const composed = composeTime(next);
    if (composed !== lastValue.current) {
      lastValue.current = composed;
      onChange(name, composed);
    }
    const target = focus === null ? null : refs.current[focus];
    if (target != null) {
      target.focus();
      if (caretAtEnd) target.setSelectionRange(target.value.length, target.value.length);
    }
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>, segment: SegmentName): void => {
    const digits = timeDigits(event.target.value);
    const inputType = (event.nativeEvent as { inputType?: string }).inputType ?? '';
    const deleting = inputType.startsWith('delete');
    commit({ ...segments, [segment]: digits }, segment === 'hour' && !deleting && digits.length === TIME_SEGMENT_LENGTH ? 'minute' : null);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>, segment: SegmentName): void => {
    if (event.key !== 'Backspace' || segment !== 'minute' || segments.minute !== '') return;
    event.preventDefault();
    commit({ ...segments, hour: segments.hour.slice(0, -1) }, 'hour', true);
  };

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>): void => {
    const pasted = parsePastedTime(event.clipboardData.getData('text'));
    if (pasted === null) return;
    event.preventDefault();
    commit(pasted, 'minute');
  };

  /** Al salir del grupo con un segmento a medias se muestra el error de incompleto (nunca mientras se escribe). */
  const handleBlur = (event: FocusEvent<HTMLFieldSetElement>): void => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    if (isIncompleteTime(segments)) setLeftIncomplete(true);
  };

  const incomplete = isIncompleteTime(segments);
  const shown = errors[name] !== undefined ? (incomplete ? TIME_INCOMPLETE_MESSAGE : errors[name]) : leftIncomplete && incomplete ? TIME_INCOMPLETE_MESSAGE : undefined;
  const invalidSegment = (segment: SegmentName): boolean => shown !== undefined && (!incomplete || segments[segment].length < TIME_SEGMENT_LENGTH);
  const describedBy = shown === undefined ? helpId : `${helpId} ${errorId}`;

  return (
    <fieldset id={id} onBlur={handleBlur} className="flex min-w-0 flex-col gap-1 border-0 p-0">
      <legend className="mb-1 p-0 text-sm font-medium text-slate-800">Hora (opcional)</legend>
      <div
        className={`flex min-h-12 w-fit min-w-0 items-center rounded-xl border bg-white px-3 focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2 ${shown === undefined ? 'border-border-strong' : 'border-danger'}`}
      >
        {(['hour', 'minute'] as const).map((segment, index) => (
          <span key={segment} className="flex items-center">
            {index === 0 ? null : (
              <span aria-hidden="true" className="px-0.5 text-text-muted">
                :
              </span>
            )}
            <input
              ref={(el) => {
                refs.current[segment] = el;
              }}
              name={`${name}-${segment}`}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={TIME_SEGMENT_LENGTH}
              placeholder={PLACEHOLDER[segment]}
              aria-label={LABEL[segment]}
              aria-invalid={invalidSegment(segment) ? true : undefined}
              aria-describedby={describedBy}
              value={segments[segment]}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => handleChange(e, segment)}
              onKeyDown={(e) => handleKeyDown(e, segment)}
              onPaste={handlePaste}
              className="min-h-12 w-10 min-w-0 border-0 bg-transparent px-1 py-3 text-center tabular-nums text-text-primary placeholder:text-slate-500 focus-visible:outline-none"
            />
          </span>
        ))}
      </div>
      <p id={helpId} className="text-sm text-text-muted">{timeFieldHelp(timeZone === undefined ? browserTimeZone() : { zone: timeZone, isFallback: false })}</p>
      {shown === undefined ? null : (
        <p id={errorId} className="text-sm text-red-800">
          {shown}
        </p>
      )}
    </fieldset>
  );
}
