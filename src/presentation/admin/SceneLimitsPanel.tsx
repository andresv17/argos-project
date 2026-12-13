/**
 * Piezas de «Límites de escena» que usa la tarjeta «Escena» de /admin → Parámetros (feature 017, Bloque A2; 023, T3618): la fila plana `SceneLimitRow` por clave del catálogo cerrado (14 claves, admin 1.15.1),
 * `useSceneLimits` (carga la lista y su ETag y la relee tras cada guardado) y la confirmación en línea al superar 5,00 USD (`CapConfirmation`, AD-17-39). El servidor es la autoridad (regla, rango, If-Match).
 * Los bloques antiguos (`LimitCard`, `LimitBlock`, `SceneLimitsPanel`, `SceneLimitsSection`) se retiraron en 023 (T3618): ya no tenían consumidores.
 *
 * @implements REQ-BUG17-007, REQ-BUG17-009, SC-017-012, SC-017-015
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { StatusBubble } from './StatusBubble.tsx';
import { PromoFieldView } from './PromoParameterEditors.tsx';
import { resetText } from './param-ui.tsx';
import { fetchSceneLimits, previewSceneLimit, updateSceneLimit, type LimitsLoaded } from './scene-limits-api.ts';
import {
  COST_KEYS,
  LIMIT_NAME,
  LIMIT_ROW_TITLE,
  LIMIT_ROW_UNIT,
  LIMIT_UNIT,
  limitPlainValue,
  LIM_CAP_CONFIRM_CANCEL,
  LIM_PREVIEW_FAIL,
  LIM_PREVIEW_LOADING,
  LIM_SAVING,
  LIM_USE_FITS,
  PERIODS,
  RULE_KEYS,
  capConfirmBody,
  capConfirmTitle,
  capConfirmYes,
  capConfirmYesLabel,
  costBelowText,
  draftToValue,
  limErr412,
  limErrCap,
  limErrCapNoPreview,
  limErrSave,
  limHintRange,
  limSaved,
  microToUsdField,
  periodLabel,
  previewText,
  requiresCapConfirmation,
  usdAmount,
  type LimitItemView,
  type LimitPreview,
} from './scene-limits-view.ts';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const PRIMARY = `inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-midnight bg-midnight px-5 text-sm font-semibold text-cream shadow-sm hover:bg-forest sm:w-auto ${FOCUS_RING}`;
const OUTLINE = `inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-midnight bg-white px-5 text-sm font-semibold text-midnight hover:bg-admin-meadow sm:w-auto ${FOCUS_RING}`;
const PREVIEW_DELAY_MS = 500;

const idOf = (key: string): string => `lim-${key.replace(/[^a-z0-9]+/gi, '-')}`;
const initialDraft = (item: LimitItemView): string => (LIMIT_UNIT[item.key] === 'MICRO_USD' ? microToUsdField(Number(item.value)) : String(item.value));

type PreviewState = { readonly kind: 'idle' } | { readonly kind: 'loading' } | { readonly kind: 'ready'; readonly preview: LimitPreview } | { readonly kind: 'failed' };

export interface CapConfirmationProps {
  /** Techo propuesto en micro-USD (se muestra con `usdAmount`; nunca en pesos). */
  readonly valueMicro: number;
  readonly busy: boolean;
  readonly groupRef: RefObject<HTMLDivElement>;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/**
 * Confirmacion en linea al superar 5,00 USD (AD-17-39, acta `/sati` T2440 §2.3): grupo (no modal) con titulo, aviso y dos botones de 48 px. SIN hooks: el foco al aparecer y su retorno al campo son del
 * `LimitCard` (`groupRef`). Esc cancela; el doble clic mientras se guarda se ignora.
 */
export function CapConfirmation({ valueMicro, busy, groupRef, onConfirm, onCancel }: CapConfirmationProps): JSX.Element {
  const v = usdAmount(valueMicro);
  return (
    <div
      ref={groupRef}
      role="group"
      tabIndex={-1}
      aria-labelledby="lim-cap-confirm-title"
      className={`grid gap-2 rounded-lg border border-slate-400 bg-cream p-3 ${FOCUS_RING}`}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onCancel();
        }
      }}
    >
      <h5 id="lim-cap-confirm-title" className="break-words text-base font-semibold text-text-primary">{capConfirmTitle(v)}</h5>
      <p className="break-words text-sm text-text-primary">{capConfirmBody(v)}</p>
      <div className="grid gap-2 sm:flex">
        <button
          type="button"
          aria-label={capConfirmYesLabel(v)}
          aria-disabled={busy ? 'true' : undefined}
          className={`${PRIMARY} ${busy ? 'opacity-70' : ''}`}
          onClick={() => {
            if (!busy) onConfirm();
          }}
        >
          {busy ? LIM_SAVING : capConfirmYes(v)}
        </button>
        <button type="button" className={OUTLINE} onClick={onCancel}>
          {LIM_CAP_CONFIRM_CANCEL}
        </button>
      </div>
    </div>
  );
}

/** Carga la lista de límites (y su ETag) y la relee tras cada guardado; la usa la tarjeta «Escena» para pintar cada límite como fila plana (T3618). */
export function useSceneLimits(onSessionLost: () => void, preload?: LimitsLoaded): { readonly state: 'loading' | 'ready' | 'error'; readonly loaded: LimitsLoaded | null; readonly reload: () => void } {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>(preload === undefined ? 'loading' : 'ready');
  const [loaded, setLoaded] = useState<LimitsLoaded | null>(preload ?? null);
  const lost = useRef(onSessionLost);
  lost.current = onSessionLost;
  const load = useCallback(async (): Promise<void> => {
    const result = await fetchSceneLimits();
    if (result.kind === 'OK') {
      setLoaded(result.value);
      setState('ready');
    } else if (result.kind === 'SESSION_LOST') lost.current();
    else setState((s) => (s === 'ready' ? s : 'error'));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { state, loaded, reload: () => void load() };
}

/**
 * Un límite de escena como fila plana del prototipo T3614 (título, «Valor vigente / Por defecto», «Nuevo valor» con unidad, Guardar y «Restablecer al valor por defecto»). Misma lógica que `LimitCard`:
 * vista previa «caben N imágenes» en las claves de la regla de guardado, confirmación en línea al superar 5,00 USD (AD-17-39), mensajes de rechazo del servidor y `If-Match` de la lista.
 */
export function SceneLimitRow({ item, etag, onChanged, onSessionLost }: { readonly item: LimitItemView; readonly etag: string; readonly onChanged: () => void; readonly onSessionLost: () => void }): JSX.Element {
  const key = item.key;
  const id = idOf(key);
  const unit = LIMIT_UNIT[key];
  const [draft, setDraft] = useState(initialDraft(item));
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<PreviewState>({ kind: 'idle' });
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ readonly kind: 'ok' | 'error'; readonly text: string } | null>(null);
  const [pendingCap, setPendingCap] = useState<number | null>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);
  useEffect(() => {
    setDraft(initialDraft(item));
    setPreview({ kind: 'idle' });
  }, [item.value]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current);
  }, []);
  useEffect(() => {
    if (error !== null) fieldRef.current?.focus();
  }, [error]);
  useEffect(() => {
    if (pendingCap !== null) confirmRef.current?.focus();
  }, [pendingCap]);

  const runPreview = useCallback(
    async (text: string): Promise<LimitPreview | null> => {
      const parsed = draftToValue(key, text, item);
      if ('error' in parsed) {
        setPreview({ kind: 'idle' });
        return null;
      }
      const mine = (seq.current += 1);
      setPreview({ kind: 'loading' });
      const result = await previewSceneLimit(key, parsed.value);
      if (mine !== seq.current) return null;
      if (result.kind === 'OK') {
        setPreview({ kind: 'ready', preview: result.value });
        return result.value;
      }
      if (result.kind === 'SESSION_LOST') onSessionLost();
      setPreview({ kind: 'failed' });
      return null;
    },
    [key, item, onSessionLost],
  );
  const onType = (text: string): void => {
    setDraft(text);
    setError(null);
    setMessage(null);
    setPendingCap(null);
    if (timer.current !== null) clearTimeout(timer.current);
    if (RULE_KEYS.has(key)) timer.current = setTimeout(() => void runPreview(text), PREVIEW_DELAY_MS);
  };
  const submit = async (confirmed = false): Promise<void> => {
    if (busy) return;
    setMessage(null);
    const parsed = draftToValue(key, draft, item);
    if ('error' in parsed) {
      setError(parsed.error);
      return;
    }
    if (typeof parsed.value === 'number' && requiresCapConfirmation(key, parsed.value) && !(confirmed && pendingCap === parsed.value)) {
      setError(null);
      setPendingCap(parsed.value);
      return;
    }
    setPendingCap(null);
    setBusy(true);
    setError(null);
    const result = await updateSceneLimit(key, parsed.value, etag);
    setBusy(false);
    if (result.kind === 'OK') {
      setMessage({ kind: 'ok', text: limSaved(key) });
      onChanged();
    } else if (result.kind === 'SESSION_LOST') onSessionLost();
    else if (result.kind === 'PRECONDITION') {
      setError(limErr412(key));
      onChanged();
    } else if (result.kind === 'COST_CAP') {
      const p = await runPreview(draft);
      setError(p === null ? limErrCapNoPreview(key) : limErrCap(key, p));
    } else if (result.kind === 'INVALID') setError(`No se guardó ${LIMIT_NAME[key]}. El servidor no aceptó ese valor. ${limHintRange(key, item.min, item.max)}`);
    else setError(limErrSave(key));
  };
  const reference = typeof item.defaultValue === 'number' ? item.defaultValue : 0;
  const draftMicro = unit === 'MICRO_USD' ? draftToValue(key, draft, item) : null;
  const below = COST_KEYS.has(key) && draftMicro !== null && 'value' in draftMicro && Number(draftMicro.value) < reference;
  const fits = preview.kind === 'ready' && !preview.preview.accepted ? preview.preview.fits : null;
  const defaultDraft = unit === 'MICRO_USD' ? microToUsdField(Number(item.defaultValue)) : String(item.defaultValue);
  const rowUnit = LIMIT_ROW_UNIT[key];
  return (
    <PromoFieldView
      testId={`param-${key}`}
      idPrefix={id}
      heading={LIMIT_ROW_TITLE[key]}
      current={limitPlainValue(key, item.value)}
      fallback={limitPlainValue(key, item.defaultValue)}
      draft={draft}
      busy={busy}
      fieldError={error}
      message={message}
      inputMode={unit === 'MICRO_USD' ? 'decimal' : 'numeric'}
      {...(unit === 'PERIOD' ? { options: PERIODS, optionLabels: { DAY: 'Día', WEEK: 'Semana', MONTH: 'Mes' } } : {})}
      {...(rowUnit === undefined ? {} : { unit: rowUnit })}
      onReset={() => {
        onType(defaultDraft);
        setMessage({ kind: 'ok', text: resetText(unit === 'PERIOD' ? periodLabel(defaultDraft) : defaultDraft) });
      }}
      onDraft={onType}
      onSubmit={() => void submit()}
      inputRef={fieldRef}
    >
      {RULE_KEYS.has(key) ? (
        <div id={`${id}-preview`} data-accepted={preview.kind === 'ready' ? String(preview.preview.accepted) : undefined} className="grid gap-2 empty:hidden">
          {preview.kind === 'loading' ? <StatusBubble variant="guide">{LIM_PREVIEW_LOADING}</StatusBubble> : null}
          {preview.kind === 'failed' ? <StatusBubble variant="warning">{LIM_PREVIEW_FAIL}</StatusBubble> : null}
          {preview.kind === 'ready' ? <StatusBubble variant={preview.preview.accepted ? 'guide' : 'warning'}>{previewText(preview.preview)}</StatusBubble> : null}
          {below ? <StatusBubble variant="warning">{costBelowText(reference)}</StatusBubble> : null}
        </div>
      ) : null}
      {fits !== null && key === 'scene.global_quota_max' ? (
        <div>
          <button
            type="button"
            className={OUTLINE}
            onClick={() => {
              onType(String(fits));
              fieldRef.current?.focus();
              void runPreview(String(fits));
            }}
          >
            {LIM_USE_FITS(fits)}
          </button>
        </div>
      ) : null}
      {pendingCap !== null ? <CapConfirmation valueMicro={pendingCap} busy={busy} groupRef={confirmRef} onConfirm={() => void submit(true)} onCancel={() => {
        setPendingCap(null);
        fieldRef.current?.focus();
      }} /> : null}
    </PromoFieldView>
  );
}
