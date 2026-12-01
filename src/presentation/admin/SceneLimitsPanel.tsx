/**
 * Seccion «Limites de escenas» de /admin (feature 017, Bloque A2, T2415; acta `/sati` T2402): los 11 limites del catalogo cerrado, cada uno en una tarjeta con valor vigente, valor por defecto,
 * alcance, descripcion y autor de la ultima edicion, y su propio formulario de edicion (campo, aviso de aplicacion en 1 minuto, vista previa «caben N imagenes» para las claves de la regla de
 * guardado y rechazo con el numero de imagenes que caben). `T_GEN` y `T_LEASE` no existen aqui (AD-17-19). El servidor es la autoridad (regla, rango, If-Match); la interfaz solo refleja.
 *
 * `SceneLimitsPanel` es presentacional (recibe la lista); `SceneLimitsSection` la carga y la recarga tras cada guardado (nuevo ETag de toda la lista).
 *
 * @implements REQ-BUG17-007, REQ-BUG17-009, SC-017-012, SC-017-015
 */
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { fetchSceneLimits, previewSceneLimit, updateSceneLimit, type LimitsLoaded } from './scene-limits-api.ts';
import {
  COST_KEYS,
  LIMIT_BLOCKS,
  LIMIT_DESCRIPTION,
  LIM_BLOCK_RULE,
  LIM_UNSAVED,
  SCOPE_ALL_USERS,
  blockSummary,
  userQuotaScope,
  type LimitBlockDef,
  type LimitBlockId,
  LIMIT_NAME,
  LIMIT_UNIT,
  LIM_ACTIVE_MARK,
  LIM_CAP_CONFIRM_CANCEL,
  LIM_DL_DEFAULT,
  LIM_DL_EDITED,
  LIM_DL_SCOPE,
  LIM_DL_VALUE,
  LIM_GROUP_SUMMARY,
  LIM_HEADING,
  LIM_LOADING,
  LIM_LOAD_ERROR,
  LIM_PERIOD_LEGEND,
  LIM_PREVIEW_FAIL,
  LIM_PREVIEW_LOADING,
  LIM_PROPAGATION,
  LIM_READONLY,
  LIM_FORM_LABEL,
  LIM_SAVE,
  LIM_SAVE_LABEL,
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
  formatLimitValue,
  lastEditedText,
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
  scopeText,
  summaryFits,
  summarySpend,
  type LimitItemView,
  type LimitKey,
  type LimitPreview,
  type SceneLimitsList,
} from './scene-limits-view.ts';
import { authorLabel, formatEditedAt } from './parameters-view.ts';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const PRIMARY = `inline-flex min-h-12 w-full items-center justify-center rounded-full border border-primary bg-primary px-5 text-sm font-semibold text-cream hover:bg-primary-hover sm:w-auto ${FOCUS_RING}`;
const OUTLINE = `inline-flex min-h-12 w-full items-center justify-center rounded-full border border-primary bg-white px-5 text-sm font-semibold text-primary hover:bg-meadow sm:w-auto ${FOCUS_RING}`;
const CONTROL = `min-h-12 w-full rounded-lg border border-slate-400 bg-white px-3 text-base text-text-primary ${FOCUS_RING}`;
const CARD = 'rounded-xl border border-slate-300 bg-white p-4';
const PREVIEW_DELAY_MS = 500;

export interface SceneLimitsPanelProps {
  readonly list: SceneLimitsList;
  readonly etag?: string;
  readonly viewerId?: string | null;
  /** Se invoca tras guardar o ante un 412 para releer la lista y su nuevo ETag. */
  readonly onChanged?: () => void;
  readonly onSessionLost?: (() => void) | undefined;
}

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

export interface LimitCardProps {
  readonly item: LimitItemView;
  readonly etag: string;
  readonly viewerId: string | null;
  /** Periodo del FORMULARIO (borrador elevado al panel, H-17-I7). */
  readonly period: string;
  /** Periodo vigente guardado. */
  readonly savedPeriod: string;
  readonly onPeriodDraft: (period: string) => void;
  readonly onDirty: (key: LimitKey, dirty: boolean) => void;
  readonly onChanged: () => void;
  readonly onSessionLost: () => void;
}

export function LimitCard({ item, etag, viewerId, period, savedPeriod, onPeriodDraft, onDirty, onChanged, onSessionLost }: LimitCardProps): JSX.Element {
  const key = item.key;
  const id = idOf(key);
  const unit = LIMIT_UNIT[key];
  const [draft, setDraft] = useState(initialDraft(item));
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<PreviewState>({ kind: 'idle' });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pendingCap, setPendingCap] = useState<number | null>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);

  // Tras releer la lista (guardado propio o ajeno) el borrador parte del valor vigente.
  useEffect(() => {
    setDraft(initialDraft(item));
    setPreview({ kind: 'idle' });
  }, [item.value]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current);
  }, []);
  useEffect(() => {
    if (error !== null) errorRef.current?.focus();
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
    if (unit === 'PERIOD') onPeriodDraft(text);
    setError(null);
    setSaved(null);
    setPendingCap(null);
    if (timer.current !== null) clearTimeout(timer.current);
    if (RULE_KEYS.has(key)) timer.current = setTimeout(() => void runPreview(text), PREVIEW_DELAY_MS);
  };

  const submit = async (confirmed = false): Promise<void> => {
    if (busy) return;
    setSaved(null);
    const parsed = draftToValue(key, draft, item);
    if ('error' in parsed) {
      setError(parsed.error);
      return;
    }
    if (typeof parsed.value === 'number' && requiresCapConfirmation(key, parsed.value) && !(confirmed && pendingCap === parsed.value)) {
      // Subir el techo por encima de 5,00 USD exige confirmar; nada se envia hasta confirmar (AD-17-39).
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
      setSaved(limSaved(key));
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

  const cancelCap = (): void => {
    setPendingCap(null);
    fieldRef.current?.focus();
  };
  const reference = typeof item.defaultValue === 'number' ? item.defaultValue : 0;
  const draftMicro = unit === 'MICRO_USD' ? draftToValue(key, draft, item) : null;
  const below = COST_KEYS.has(key) && draftMicro !== null && 'value' in draftMicro && Number(draftMicro.value) < reference;
  const hintId = `${id}-hint`;
  const previewId = `${id}-preview`;
  const errorId = `${id}-error`;
  const describedBy = [hintId, RULE_KEYS.has(key) ? previewId : null, error !== null ? errorId : null].filter((v): v is string => v !== null).join(' ');
  const fits = preview.kind === 'ready' && !preview.preview.accepted ? preview.preview.fits : null;
  const dirty = draft !== initialDraft(item);
  useEffect(() => {
    onDirty(key, dirty);
  }, [key, dirty, onDirty]);
  useEffect(() => () => onDirty(key, false), [key, onDirty]);
  const scope = key === 'scene.user_quota.period' ? SCOPE_ALL_USERS : key === 'scene.user_quota.max' ? userQuotaScope(period, savedPeriod) : scopeText(item.scope, null);

  return (
    <li data-limit-key={key} className={CARD}>
      <h5 id={`${id}-name`} className="break-words text-base font-semibold text-text-primary">
        {LIMIT_NAME[key]}
      </h5>
      <p className="mt-1 break-words text-sm text-text-muted">{LIMIT_DESCRIPTION[key]}</p>
      <dl className="mt-2 grid gap-1 text-sm text-text-primary">
        <div>
          <dt className="inline font-medium">{LIM_DL_VALUE}: </dt>
          <dd className="inline">{formatLimitValue(key, item.value)}</dd>
        </div>
        <div>
          <dt className="inline font-medium">{LIM_DL_DEFAULT}: </dt>
          <dd className="inline">{formatLimitValue(key, item.defaultValue)}</dd>
        </div>
        <div>
          <dt className="inline font-medium">{LIM_DL_SCOPE}: </dt>
          <dd className="inline">{scope}</dd>
        </div>
        <div>
          <dt className="inline font-medium">{LIM_DL_EDITED}: </dt>
          <dd className="inline break-words">{lastEditedText(item, (by) => authorLabel(by, viewerId), formatEditedAt)}</dd>
        </div>
      </dl>
      {item.writable ? (
        <form
          aria-label={LIM_FORM_LABEL(LIMIT_NAME[key])}
          className="mt-3 grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {unit === 'PERIOD' ? (
            <fieldset className="grid gap-1" aria-describedby={describedBy}>
              <legend className="text-sm font-medium text-text-primary">{LIM_PERIOD_LEGEND}</legend>
              {PERIODS.map((p) => (
                <label key={p} className="flex min-h-12 items-center gap-2 text-base text-text-primary">
                  <input type="radio" name={`${id}-period`} value={p} checked={draft === p} onChange={() => onType(p)} className="h-5 w-5" />
                  {periodLabel(p)}
                </label>
              ))}
            </fieldset>
          ) : (
            <div>
              <label htmlFor={`${id}-field`} className="block text-sm font-medium text-text-primary">
                {LIMIT_NAME[key]} ({unit === 'MICRO_USD' ? 'USD' : unit === 'IMAGES' ? 'imágenes' : unit === 'GENERATIONS' ? 'generaciones' : unit === 'ATTEMPTS' ? 'intentos' : unit === 'SECONDS' ? 'segundos' : 'mascotas'})
              </label>
              <input
                ref={fieldRef}
                id={`${id}-field`}
                type="text"
                inputMode={unit === 'MICRO_USD' ? 'decimal' : 'numeric'}
                autoComplete="off"
                value={draft}
                aria-invalid={error !== null ? 'true' : undefined}
                aria-describedby={describedBy}
                className={`mt-1 ${CONTROL}`}
                onChange={(e) => onType(e.target.value)}
                onBlur={() => {
                  if (RULE_KEYS.has(key) && dirty) void runPreview(draft);
                }}
              />
            </div>
          )}
          <p id={hintId} className="text-sm text-text-muted">
            {limHintRange(key, item.min, item.max)} {LIM_PROPAGATION}
          </p>
          {RULE_KEYS.has(key) ? (
            <div id={previewId} role="status" aria-atomic="true" data-accepted={preview.kind === 'ready' ? String(preview.preview.accepted) : undefined} className="text-sm text-text-primary">
              {preview.kind === 'loading' ? LIM_PREVIEW_LOADING : null}
              {preview.kind === 'failed' ? LIM_PREVIEW_FAIL : null}
              {preview.kind === 'ready' ? (
                <>
                  {!preview.preview.accepted ? <span aria-hidden="true">⚠ </span> : null}
                  {previewText(preview.preview)}
                </>
              ) : null}
              {below ? <span className="mt-1 block">{costBelowText(reference)}</span> : null}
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
          {error !== null ? (
            <div ref={errorRef} id={errorId} role="alert" tabIndex={-1} className="rounded-lg border border-danger bg-red-50 p-3 text-sm font-medium text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
              {error}
            </div>
          ) : null}
          {saved !== null ? (
            <p role="status" className="text-sm font-medium text-text-primary">
              {saved}
            </p>
          ) : null}
          {pendingCap !== null ? <CapConfirmation valueMicro={pendingCap} busy={busy} groupRef={confirmRef} onConfirm={() => void submit(true)} onCancel={cancelCap} /> : null}
          <div className="grid gap-2 sm:flex">
            <button type="submit" aria-label={LIM_SAVE_LABEL(LIMIT_NAME[key], busy)} aria-disabled={busy ? 'true' : undefined} className={`${PRIMARY} ${busy ? 'opacity-70' : ''}`}>
              {busy ? LIM_SAVING : LIM_SAVE}
            </button>
          </div>
        </form>
      ) : (
        <p className="mt-2 text-sm text-text-muted">{LIM_READONLY}</p>
      )}
    </li>
  );
}

export interface LimitBlockProps {
  readonly block: Pick<LimitBlockDef, 'id' | 'title' | 'description'>;
  readonly open: boolean;
  readonly unsaved: boolean;
  readonly summary: string;
  readonly onToggle: () => void;
  readonly children?: ReactNode;
}

/**
 * Bloque de acordeon (patron WAI-ARIA de boton de encabezado; acta `/sati` T2440 §1.2): el boton nombra el bloque, el resumen y «Cambios sin guardar» van por `aria-describedby`. El panel se monta siempre y se
 * oculta con `hidden` para conservar borradores, vista previa y foco logico al plegar.
 */
export function LimitBlock({ block, open, unsaved, summary, onToggle, children }: LimitBlockProps): JSX.Element {
  const base = `lim-block-${block.id}`;
  const described = unsaved ? `${base}-summary ${base}-unsaved` : `${base}-summary`;
  return (
    <section className="rounded-xl border border-slate-300 bg-white">
      <h4 className="m-0">
        <button
          type="button"
          id={`${base}-btn`}
          aria-expanded={open ? 'true' : 'false'}
          aria-controls={`${base}-panel`}
          aria-describedby={described}
          onClick={onToggle}
          className={`flex min-h-14 w-full items-start justify-between gap-3 rounded-xl p-4 text-left ${FOCUS_RING}`}
        >
          <span className="grid min-w-0 gap-1">
            <span id={`${base}-title`} className="break-words text-base font-semibold text-text-primary">{block.title}</span>
            <span id={`${base}-summary`} className="break-words text-sm font-normal text-text-primary">{summary}</span>
            {unsaved ? <span id={`${base}-unsaved`} className="break-words text-sm font-medium text-text-primary">{LIM_UNSAVED}</span> : null}
          </span>
          <span aria-hidden="true" className="shrink-0 text-xl leading-none text-text-primary">{open ? '▾' : '▸'}</span>
        </button>
      </h4>
      <div id={`${base}-panel`} role="region" aria-labelledby={`${base}-title`} hidden={!open} className={`${open ? 'grid' : 'hidden'} gap-3 px-4 pb-4`}>
        <p className="text-sm text-text-muted">{block.description}</p>
        {children}
      </div>
    </section>
  );
}

export function SceneLimitsPanel({ list, etag = '"static-render-etag"', viewerId = null, onChanged, onSessionLost }: SceneLimitsPanelProps): JSX.Element {
  const noop = (): void => undefined;
  const byKey = new Map(list.items.map((i) => [i.key, i] as const));
  const savedPeriod = String(byKey.get('scene.user_quota.period')?.value ?? 'MONTH');
  const [periodDraft, setPeriodDraft] = useState(savedPeriod);
  const [openBlocks, setOpenBlocks] = useState<Readonly<Partial<Record<LimitBlockId, boolean>>>>({});
  const [dirtyKeys, setDirtyKeys] = useState<ReadonlySet<string>>(new Set());
  // Tras releer la lista (guardado propio o ajeno) el borrador del periodo parte del valor vigente.
  useEffect(() => {
    setPeriodDraft(savedPeriod);
  }, [savedPeriod]);
  const onDirty = useCallback((key: LimitKey, dirty: boolean): void => {
    setDirtyKeys((prev) => {
      if (prev.has(key) === dirty) return prev;
      const next = new Set(prev);
      if (dirty) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);
  return (
    <section aria-labelledby="limits-heading" data-testid="scene-limits" className="grid gap-4">
      <h3 id="limits-heading" className="break-words text-lg font-semibold text-text-primary">
        {LIM_HEADING}
      </h3>
      <p className="text-sm text-text-muted">{LIM_PROPAGATION}</p>
      <div className={CARD}>
        <h4 className="text-base font-semibold text-text-primary">{LIM_GROUP_SUMMARY}</h4>
        <p className="mt-1 text-sm text-text-primary">{summarySpend(list)}</p>
        <ul className="mt-1 grid gap-1 text-sm text-text-primary">
          {list.imagesFit.map((f) => (
            <li key={f.model}>
              {summaryFits(f.model, f.fits)}
              {f.model === list.activeModel ? ` ${LIM_ACTIVE_MARK}` : ''}
            </li>
          ))}
        </ul>
      </div>
      {LIMIT_BLOCKS.map((block) => {
        const items = block.keys.map((k) => byKey.get(k)).filter((i): i is LimitItemView => i !== undefined);
        if (items.length === 0) return null;
        return (
          <LimitBlock
            key={block.id}
            block={block}
            open={openBlocks[block.id] === true}
            unsaved={block.keys.some((k) => dirtyKeys.has(k))}
            summary={blockSummary(block.id, list)}
            onToggle={() => setOpenBlocks((prev) => ({ ...prev, [block.id]: prev[block.id] !== true }))}
          >
            {block.id === 'budget' ? <p className="text-sm text-text-primary">{LIM_BLOCK_RULE}</p> : null}
            <ul className="grid list-none grid-cols-[minmax(0,1fr)] gap-3 p-0 lg:grid-cols-2">
              {items.map((item) => (
                <LimitCard key={item.key} item={item} etag={etag} viewerId={viewerId} period={periodDraft} savedPeriod={savedPeriod} onPeriodDraft={setPeriodDraft} onDirty={onDirty} onChanged={onChanged ?? noop} onSessionLost={onSessionLost ?? noop} />
              ))}
            </ul>
          </LimitBlock>
        );
      })}
    </section>
  );
}

/** Carga la lista (y su ETag), la relee tras cada guardado y la pinta; sin datos no inventa filas. */
export function SceneLimitsSection({ viewerId = null, onSessionLost }: { readonly viewerId?: string | null; readonly onSessionLost?: (() => void) | undefined }): JSX.Element {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loaded, setLoaded] = useState<LimitsLoaded | null>(null);
  const load = useCallback(async (): Promise<void> => {
    const result = await fetchSceneLimits();
    if (result.kind === 'OK') {
      setLoaded(result.value);
      setState('ready');
    } else if (result.kind === 'SESSION_LOST') onSessionLost?.();
    else setState((s) => (s === 'ready' ? s : 'error'));
  }, [onSessionLost]);
  useEffect(() => {
    void load();
  }, [load]);
  if (state === 'loading') return <p aria-busy="true" className="text-sm text-text-muted">{LIM_LOADING}</p>;
  if (state === 'error' || loaded === null) return <p role="alert" className="text-sm font-medium text-text-primary">{LIM_LOAD_ERROR}</p>;
  return <SceneLimitsPanel list={loaded.list} etag={loaded.etag} viewerId={viewerId} onChanged={() => void load()} onSessionLost={onSessionLost} />;
}
