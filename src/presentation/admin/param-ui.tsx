/**
 * Piezas planas compartidas de `/admin → Parámetros` (023, T3618; prototipo `claude/prototipos-023-parametros/` aprobado por Neo, ADN Superdesign de 019): fila de parámetro (título, «Valor vigente / Por defecto»,
 * «Nuevo valor», Guardar y «Restablecer al valor por defecto»), bloque «Interruptor» y subbloque colapsable (`Disclosure`). Sin acordeón por parámetro: solo los subbloques que el prototipo declara colapsan.
 * Sin regiones vivas propias: las pinta quien usa cada pieza (ver T3014).
 *
 * @implements REQ-ADM23-009
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StatusBubble } from './StatusBubble.tsx';

export const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const BUTTON = `inline-flex min-h-12 min-w-12 w-full items-center justify-center rounded-xl border px-5 text-sm font-semibold sm:w-auto ${FOCUS_RING}`;
export const PRIMARY = `${BUTTON} border-midnight bg-midnight text-cream shadow-sm hover:bg-forest`;
export const OUTLINE = `${BUTTON} border-midnight bg-white text-midnight hover:bg-admin-meadow`;
export const DANGER_OUTLINE = `${BUTTON} border-danger bg-white text-danger hover:border-red-800 hover:text-red-800`;
export const DANGER = `${BUTTON} border-danger bg-danger text-white hover:bg-red-800`;
/** Campo del ADN: 48 px, borde slate-500, rounded-xl, texto base. */
export const FIELD = `min-h-12 w-full rounded-xl border border-slate-500 bg-white px-3 text-base text-text-primary ${FOCUS_RING}`;
export const SELECT_FIELD = `${FIELD} h-12`;
/** Fila plana: separada por línea slate-200 (la primera de la tarjeta no lleva línea). */
export const ROW = 'grid min-w-0 gap-3 border-t border-slate-200 py-5 first:border-t-0 first:pt-0 [overflow-wrap:anywhere]';
export const ROW_TITLE = 'break-words text-base leading-snug text-midnight';
export const FIELD_LABEL = 'block text-sm font-semibold text-midnight';
const CHIP = 'inline-flex min-h-8 items-center rounded-2xl border border-slate-200 bg-slate-50 px-3 py-1 text-sm text-text-muted';

export const resetText = (shown: string): string => `Restablecido al valor por defecto: ${shown}. Falta guardar.`;

/** «Valor vigente X» y «Por defecto Y» en mosaicos pequeños (una sola línea cuando caben). */
export function Chips({ title, current, fallback }: { readonly title: string; readonly current: string; readonly fallback: string }): JSX.Element {
  return (
    <div role="group" aria-label={`Valores de ${title}`} className="flex flex-wrap gap-3">
      <span className={CHIP}>
        Valor vigente<b className="ml-1 font-semibold tabular-nums text-text-primary">{current}</b>
      </span>
      <span className={CHIP}>
        Por defecto<b className="ml-1 font-semibold tabular-nums text-text-primary">{fallback}</b>
      </span>
    </div>
  );
}

const CHEVRON = (open: boolean): JSX.Element => (
  <svg aria-hidden="true" focusable="false" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" className={`h-5 w-5 shrink-0 text-text-muted transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}>
    <path d="M5 8l5 5 5-5" />
  </svg>
);

/** Subbloque colapsable del prototipo (botón de ancho completo con chevrón); el panel queda montado (los borradores sobreviven al plegar). */
export function Disclosure({ idBase, title, testId, defaultOpen = false, children }: { readonly idBase: string; readonly title: string; readonly testId?: string; readonly defaultOpen?: boolean; readonly children?: ReactNode }): JSX.Element {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div data-testid={testId} className={ROW}>
      <button type="button" id={`${idBase}-btn`} aria-expanded={open ? 'true' : 'false'} aria-controls={`${idBase}-panel`} onClick={() => setOpen((v) => !v)} className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left font-semibold text-text-primary hover:bg-slate-50 ${FOCUS_RING}`}>
        <span>{title}</span>
        {CHEVRON(open)}
      </button>
      <div id={`${idBase}-panel`} hidden={!open} className={`${open ? 'grid' : 'hidden'} min-w-0 gap-3`}>
        {children}
      </div>
    </div>
  );
}

export interface SwitchConfirm {
  readonly title: string;
  readonly hint: string;
  readonly yes: string;
  readonly danger: boolean;
  readonly busy: boolean;
  readonly onYes: () => void;
  readonly onNo: () => void;
}

/**
 * Bloque «Interruptor» del prototipo: botón «Apagar» / «Encender», «Valor vigente» y «Por defecto» («Activado» / «Apagado»). Pulsar abre la confirmación en línea (sin ventana modal; INV-022-005 y D9);
 * el foco pasa al grupo y vuelve al botón al cerrar.
 */
export function SwitchBlock({ idBase, testId, enabled, fallbackEnabled, confirm, message, onAsk }: { readonly idBase: string; readonly testId: string; readonly enabled: boolean; readonly fallbackEnabled: boolean; readonly confirm: SwitchConfirm | null; readonly message: { readonly kind: 'ok' | 'error'; readonly text: string } | null; readonly onAsk: () => void }): JSX.Element {
  const confirmRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const was = useRef(false);
  const open = confirm !== null;
  useEffect(() => {
    if (open) confirmRef.current?.focus();
    else if (was.current) buttonRef.current?.focus();
    was.current = open;
  }, [open]);
  const word = (on: boolean): string => (on ? 'Activado' : 'Apagado');
  return (
    <div data-testid={testId} className={ROW}>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <h5 id={`${idBase}-title`} className={ROW_TITLE}>
          Interruptor
        </h5>
        <button ref={buttonRef} type="button" aria-pressed={enabled ? 'true' : 'false'} aria-describedby={`${idBase}-title`} disabled={open} className={`${enabled ? OUTLINE : PRIMARY} disabled:cursor-not-allowed disabled:opacity-60`} onClick={onAsk}>
          {enabled ? 'Apagar' : 'Encender'}
        </button>
      </div>
      <Chips title="Interruptor" current={word(enabled)} fallback={word(fallbackEnabled)} />
      {confirm === null ? null : (
        <div ref={confirmRef} role="group" tabIndex={-1} aria-labelledby={`${idBase}-confirm`} className={`grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-5 ${FOCUS_RING}`}>
          <h5 id={`${idBase}-confirm`} className="break-words text-base text-midnight">
            {confirm.title}
          </h5>
          <p className="text-sm text-text-primary">{confirm.hint}</p>
          <div className="grid gap-2 sm:flex sm:flex-wrap">
            <button type="button" aria-disabled={confirm.busy ? 'true' : undefined} className={`${confirm.danger ? DANGER : PRIMARY} ${confirm.busy ? 'opacity-70' : ''}`} onClick={() => !confirm.busy && confirm.onYes()}>
              {confirm.busy ? 'Guardando…' : confirm.yes}
            </button>
            <button type="button" aria-disabled={confirm.busy ? 'true' : undefined} className={OUTLINE} onClick={() => !confirm.busy && confirm.onNo()}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      {message === null ? null : <StatusBubble variant={message.kind === 'ok' ? 'success' : 'error'}>{message.text}</StatusBubble>}
    </div>
  );
}
