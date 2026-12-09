/**
 * Parámetros de la plataforma en /admin (T1269, `[GH:#20]`, subfase 5a). Lista las claves del catálogo con valor vigente, defecto, rango, fecha y autor (sin ids ni correo); solo son editables
 * el tope de fotos (con `If-Match`) y el interruptor de escenas (con confirmación en línea), más el reinicio de cuota (confirmación en línea). Las claves de la subfase 5b (`writable = false`)
 * se muestran de solo lectura y sin campo de edición. Mismo patrón WCAG que `RegistrationsPanel`: confirmación sin ventana modal, foco al bloque y de vuelta al botón de origen, Escape cancela.
 *
 * Feature 015 (T2095): `public.stats_threshold` y `public.promo_sources` tienen su editor (`PromoParameterEditors`); sin ellos se listan de solo lectura.
 * Feature 015 (T2078): `care.absence_min_inactive_days` tiene su editor (`AbsenceParameterEditor`) con rango 14 a 180 visible como ayuda previa y motivo al bajar el valor.
 *
 * @implements REQ-CFG9-001, REQ-CFG9-002, REQ-CFG9-003, REQ-CFG9-006, NFR-009-001, REQ-ADM15-001; SC-009-017..021, SC-009-026
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccordionBlock } from './AccordionBlock.tsx';
import { ADMIN_CARDS_GRID, AdminCard } from './AdminCard.tsx';
import { AbsenceParameterEditor } from './AbsenceParameterEditor.tsx';
import { AiParametersCard } from './AiParametersPanel.tsx';
import { AI_CARD_TITLE, isAiKey } from './ai-parameters-view.ts';
import { SuggestionsParametersCard } from './SuggestionsParametersPanel.tsx';
import { SUGGESTIONS_CARD_TITLE, isSuggestionsKey } from './suggestions-parameters-view.ts';
import { VET_CARD_TITLE, isVetKey } from './vet-parameters-view.ts';
import { isPromptKey } from './prompt-parameters-view.ts';
import { VetParametersCard } from './VetParametersPanel.tsx';
import { SceneLimitsSection } from './SceneLimitsPanel.tsx';
import { PromoSourcesEditor, StatsThresholdEditor } from './PromoParameterEditors.tsx';
import { BlocksEditor, DriverEditor, ModelEditor, type EditorMessage, type EditorScope } from './SceneParameterEditors.tsx';
import { fetchParameterCatalog, resetSceneQuota, updateParameter, type ImagesFit, type ParameterKey, type ParameterView } from './parameters-api.ts';
import { StatusBubble } from './StatusBubble.tsx';
import {
  ALBUM_HEADING,
  BLOCKS_INTERNAL_NOTE,
  KEY_LABEL,
  LOAD_FAILED,
  NEVER_EDITED,
  PARAMETERS_TITLE,
  PLATFORM_BLOCK_TITLE,
  PLATFORM_CARD_TITLE,
  PHOTO_LOWER_HINT,
  PHOTO_SAVED,
  PROPAGATION_NOTICE,
  READ_ONLY_NOTE,
  RESET_CONFLICT,
  RESET_DONE,
  RESET_FAILED,
  RESET_HINT,
  RESET_NONE,
  SAVE_FAILED,
  SAVE_INVALID,
  SAVE_PRECONDITION,
  SCENE_DISABLED_TEXT,
  SCENE_ENABLED_TEXT,
  SCENE_TOGGLE_HINT_OFF,
  SCENE_TOGGLE_HINT_ON,
  BLOCKS_HEADING,
  authorLabel,
  formatEditedAt,
  platformBlockSummary,
  rangeText,
  validatePhotoCap,
  type PlatformBlockId,
} from './parameters-view.ts';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const BUTTON = `inline-flex min-h-12 w-full items-center justify-center rounded-xl border px-5 text-sm font-semibold sm:w-auto ${FOCUS_RING}`;
const PRIMARY = `${BUTTON} border-midnight bg-midnight text-cream shadow-sm hover:bg-forest`;
const OUTLINE = `${BUTTON} border-midnight bg-white text-midnight hover:bg-admin-meadow`;
const DANGER_OUTLINE = `${BUTTON} border-danger bg-white text-danger hover:bg-red-50`;
const DANGER = `${BUTTON} border-danger bg-danger text-white hover:bg-red-800`;
const CARD = 'min-w-0 max-w-full rounded-2xl border border-slate-200 bg-slate-50 p-5 [overflow-wrap:anywhere]';

type LoadState = 'loading' | 'ready' | 'error';
type Confirming = 'toggle' | 'reset' | null;
type Scope = 'album' | 'toggle' | 'reset' | EditorScope;
const ALBUM: ParameterKey = 'album.max_photos_per_pet';
const ENABLED: ParameterKey = 'scene.enabled';
const ABSENCE: ParameterKey = 'care.absence_min_inactive_days';
const PROMO_EDITORS: readonly ParameterKey[] = ['public.stats_threshold', 'public.promo_sources'];
const EDITORS_5B: readonly ParameterKey[] = ['scene.provider_model', 'scene.provider_driver', 'scene.global_quota_max', 'scene.prompt.blocks'];

/** Tarjetas «Valor vigente» y «Por defecto» en dos columnas (draft 13); mismos textos y datos que antes. */
function ValueTiles({ value, fallback }: { readonly value: string; readonly fallback: string }): JSX.Element {
  return (
    <div className="mt-3 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
      <p className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-text-muted">
        Valor vigente:{' '}
        <span className="mt-1 block break-words text-2xl font-bold text-text-primary">{value}</span>
      </p>
      <p className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-text-muted">
        Valor por defecto:{' '}
        <span className="mt-1 block break-words text-2xl font-semibold text-text-muted">{fallback}</span>
      </p>
    </div>
  );
}

function Facts({ param, viewerId }: { readonly param: ParameterView; readonly viewerId: string | null }): JSX.Element {
  return (
    <dl className="mt-2 grid min-w-0 gap-1 break-words text-sm text-text-muted">
      <div>
        <dt className="inline">Rango: </dt>
        <dd className="inline">{rangeText(param.constraints)}</dd>
      </div>
      {param.lastEditedAt === null && param.lastEditedBy === null ? (
        <div>
          <dt className="inline">Última edición: </dt>
          <dd className="inline">{NEVER_EDITED}</dd>
        </div>
      ) : (
        <>
          <div>
            <dt className="inline">Última edición: </dt>
            <dd className="inline">{formatEditedAt(param.lastEditedAt)}</dd>
          </div>
          <div>
            <dt className="inline">Editado por: </dt>
            <dd className="inline">{authorLabel(param.lastEditedBy, viewerId)}</dd>
          </div>
        </>
      )}
    </dl>
  );
}

export function ParametersPanel({ viewerId, onSessionLost: onSessionLostProp }: { readonly viewerId: string | null; readonly onSessionLost: () => void }): JSX.Element {
  const onSessionLostRef = useRef(onSessionLostProp);
  onSessionLostRef.current = onSessionLostProp;
  const onSessionLost = useCallback((): void => onSessionLostRef.current(), []);

  const [params, setParams] = useState<readonly ParameterView[]>([]);
  const [imagesFit, setImagesFit] = useState<readonly ImagesFit[]>([]);
  const [state, setState] = useState<LoadState>('loading');
  const [draft, setDraft] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ readonly kind: 'ok' | 'error'; readonly scope: Scope; readonly text: string } | null>(null);
  const [openIds, setOpenIds] = useState<Readonly<Partial<Record<PlatformBlockId, boolean>>>>({});
  const confirmRef = useRef<HTMLDivElement>(null);
  const albumInputRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const resetRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef<'toggle' | 'reset' | null>(null);

  const load = useCallback(
    async (showLoading: boolean): Promise<void> => {
      if (showLoading) setState('loading');
      const result = await fetchParameterCatalog();
      if (result.kind === 'OK') {
        setParams(result.value.params);
        setImagesFit(result.value.imagesFit);
        setDraft(result.value.params.find((p) => p.key === ALBUM)?.value ?? '');
        setState('ready');
      } else if (result.kind === 'SESSION_LOST') onSessionLost();
      else setState('error');
    },
    [onSessionLost],
  );

  useEffect(() => {
    void load(true);
  }, [load]);

  useEffect(() => {
    if (confirming !== null) confirmRef.current?.focus();
    else if (restoreFocus.current !== null) {
      const target = restoreFocus.current === 'toggle' ? toggleRef.current : resetRef.current;
      restoreFocus.current = null;
      target?.focus();
    }
  }, [confirming]);

  const replace = (view: ParameterView): void => setParams((current) => current.map((p) => (p.key === view.key ? view : p)));

  const close = (): void => {
    if (busy || confirming === null) return;
    restoreFocus.current = confirming;
    setConfirming(null);
  };

  const failWrite = (scope: Scope, kind: 'PRECONDITION' | 'INVALID' | 'COST_CAP' | 'FAILED' | 'CONFLICT' | 'SESSION_LOST' | 'OK'): void => {
    if (kind === 'SESSION_LOST') onSessionLost();
    else if (kind === 'PRECONDITION') {
      setMessage({ kind: 'error', scope, text: SAVE_PRECONDITION });
      if (confirming === 'toggle') {
        restoreFocus.current = 'toggle';
        setConfirming(null);
      }
      void load(false);
    } else setMessage({ kind: 'error', scope, text: kind === 'INVALID' ? SAVE_INVALID : SAVE_FAILED });
  };

  const album = params.find((p) => p.key === ALBUM);
  const scene = params.find((p) => p.key === ENABLED);

  const saveAlbum = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    if (busy || album === undefined) return;
    const problem = validatePhotoCap(draft, album.constraints);
    setMessage(null);
    setFieldError(problem);
    if (problem !== null) {
      albumInputRef.current?.focus();
      return;
    }
    setBusy(true);
    const result = await updateParameter(ALBUM, draft, album.etag);
    setBusy(false);
    if (result.kind !== 'OK') {
      failWrite('album', result.kind);
      return;
    }
    replace(result.value);
    setDraft(result.value.value);
    setMessage({ kind: 'ok', scope: 'album', text: PHOTO_SAVED });
  };

  const toggleScene = async (): Promise<void> => {
    if (busy || scene === undefined) return;
    const next = scene.value === 'true' ? 'false' : 'true';
    setBusy(true);
    setMessage(null);
    const result = await updateParameter(ENABLED, next, scene.etag);
    setBusy(false);
    if (result.kind !== 'OK') {
      failWrite('toggle', result.kind);
      return;
    }
    replace(result.value);
    restoreFocus.current = 'toggle';
    setConfirming(null);
    setMessage({ kind: 'ok', scope: 'toggle', text: result.value.value === 'true' ? 'Escenas habilitadas.' : 'Escenas deshabilitadas.' });
  };

  const resetQuota = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    const result = await resetSceneQuota();
    setBusy(false);
    if (result.kind === 'SESSION_LOST') {
      onSessionLost();
      return;
    }
    if (result.kind !== 'OK') {
      setMessage({ kind: 'error', scope: 'reset', text: result.kind === 'CONFLICT' ? RESET_CONFLICT : RESET_FAILED });
      return;
    }
    restoreFocus.current = 'reset';
    setConfirming(null);
    setMessage({ kind: 'ok', scope: 'reset', text: result.value.accountsReset === 0 ? RESET_NONE : RESET_DONE });
  };

  /** Confirmación o error en línea, pegada a la tarjeta y al botón que la originó (a 320 px el borde superior del panel queda fuera de vista). */
  const inline = (scope: Scope): JSX.Element | null => {
    if (message === null || message.scope !== scope) return null;
    return message.kind === 'error' ? (
      <div className="mt-3">
        <StatusBubble variant="error" id={`msg-${scope}`}>
          {message.text}
        </StatusBubble>
      </div>
    ) : (
      <p className="mt-3 text-sm font-medium text-text-primary">{message.text}</p>
    );
  };

  const enabled = scene?.value === 'true';
  // T1305: las claves de 5b con writable=true tienen su editor; si el servidor las marca de solo lectura se listan en «Otros parámetros» sin campos.
  const editable = (key: ParameterKey): ParameterView | undefined => params.find((p) => p.key === key && p.writable);
  const others = params.filter((p) => p.key !== ALBUM && p.key !== ENABLED && !(p.key === ABSENCE && p.writable) && !(EDITORS_5B.includes(p.key) && p.writable) && !(PROMO_EDITORS.includes(p.key) && p.writable) && !isAiKey(p.key) && !isSuggestionsKey(p.key) && !isVetKey(p.key) && !isPromptKey(p.key));
  const absence = editable(ABSENCE);
  const threshold = editable('public.stats_threshold');
  const sources = editable('public.promo_sources');
  const editorProps = (param: ParameterView, scope: EditorScope) => ({
    param,
    viewerId,
    scope,
    feedback: inline(scope),
    feedbackId: message?.kind === 'error' && message.scope === scope ? `msg-${scope}` : null,
    notify: (target: EditorScope, next: EditorMessage | null): void => setMessage(next === null ? null : { ...next, scope: target }),
    // D9-29: selector unico; una clave, un etag.
    onSaved: (view: ParameterView): void => replace(view),
    onPrecondition: () => void load(false),
    onSessionLost,
  });
  const model = editable('scene.provider_model');
  const driver = editable('scene.provider_driver');
  const blocks = editable('scene.prompt.blocks');

  // Un bloque con un error de guardado propio del panel se abre solo (acta /sati J §2.2); el que tiene una confirmación en línea abierta no se pliega.
  const errorBlock: PlatformBlockId | null = message?.kind !== 'error' ? null : message.scope === 'album' ? 'album' : message.scope === 'blocks' ? null : 'scene';
  const isOpen = (id: PlatformBlockId): boolean => openIds[id] === true || errorBlock === id;
  const toggle = (id: PlatformBlockId) => (): void => setOpenIds((prev) => ({ ...prev, [id]: prev[id] !== true }));
  const jump = (id: string) => (event: React.MouseEvent): void => {
    event.preventDefault();
    const target = document.getElementById(id);
    target?.focus();
    target?.scrollIntoView?.({ block: 'start' });
  };
  const showAnchors = state === 'ready';
  const anchorClass = `inline-flex min-h-12 items-center rounded-full border border-hairline bg-white px-4 text-sm font-semibold text-midnight transition-all hover:border-terracota ${FOCUS_RING}`;
  const summary = (id: PlatformBlockId): string => platformBlockSummary(id, params, others.length);

  return (
    <section aria-labelledby="parameters-heading" className="mt-6 grid grid-cols-[minmax(0,1fr)] max-w-3xl lg:max-w-none gap-4 lg:gap-6">
      <div className="grid gap-1">
        <h2 id="parameters-heading" className="[overflow-wrap:anywhere] font-display text-4xl text-midnight focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2">
          {PARAMETERS_TITLE}
        </h2>
        <p className="text-sm text-text-muted">{PROPAGATION_NOTICE}.</p>
      </div>
      {showAnchors ? (
        <nav aria-label="En esta pantalla" className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-text-muted">En esta pantalla:</span>
          <a href="#platform-heading" className={anchorClass} onClick={jump('platform-heading')}>
            {PLATFORM_CARD_TITLE}
          </a>
          <a href="#limits-heading" className={anchorClass} onClick={jump('limits-heading')}>
            Límites de escenas
          </a>
          {params.some((p) => isAiKey(p.key)) ? (
            <a href="#ai-heading" className={anchorClass} onClick={jump('ai-heading')}>
              {AI_CARD_TITLE}
            </a>
          ) : null}
          {params.some((p) => isSuggestionsKey(p.key)) ? (
            <a href="#suggestions-heading" className={anchorClass} onClick={jump('suggestions-heading')}>
              {SUGGESTIONS_CARD_TITLE}
            </a>
          ) : null}
          {params.some((p) => isVetKey(p.key)) ? (
            <a href="#vet-heading" className={anchorClass} onClick={jump('vet-heading')}>
              {VET_CARD_TITLE}
            </a>
          ) : null}
          {blocks !== undefined ? (
            <a href="#blocks-heading" className={anchorClass} onClick={jump('blocks-heading')}>
              {BLOCKS_HEADING}
            </a>
          ) : null}
        </nav>
      ) : null}

      <div role="status" className="sr-only">
        {message?.kind === 'ok' ? message.text : ''}
      </div>
      <div className={ADMIN_CARDS_GRID} aria-busy={state === 'loading' ? 'true' : undefined}>
        <AdminCard titleId="platform-heading" icon="settings" title={PLATFORM_CARD_TITLE} testId="platform-parameters" onKeyDown={(e) => e.key === 'Escape' && close()}>
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
            {state === 'loading' ? <p className="text-base text-text-primary">Cargando parámetros…</p> : null}
            {state === 'error' ? (
              <div role="alert" className="grid gap-3">
                <p className="text-sm font-medium text-danger">{LOAD_FAILED}</p>
                <button type="button" className={OUTLINE} onClick={() => void load(true)}>
                  Reintentar
                </button>
              </div>
            ) : null}

            {state === 'ready' ? (
              <AccordionBlock idBase="par-block-album" title={PLATFORM_BLOCK_TITLE.album} summary={summary('album')} open={isOpen('album')} onToggle={toggle('album')}>
                {album !== undefined ? (
                  <div data-testid={`param-${ALBUM}`} className={CARD}>
                    <h5 className="break-words text-lg font-bold text-text-primary">{ALBUM_HEADING}</h5>
                    <ValueTiles value={album.value} fallback={album.default} />
                    <Facts param={album} viewerId={viewerId} />
                    <form className="mt-3 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2" onSubmit={(e) => void saveAlbum(e)} noValidate>
                      <label htmlFor="album-cap" className="text-sm font-semibold text-text-primary">
                        {KEY_LABEL[ALBUM]}
                      </label>
                      <input
                        id="album-cap"
                        ref={albumInputRef}
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        value={draft}
                        aria-invalid={fieldError !== null ? 'true' : undefined}
                        aria-describedby={fieldError !== null ? 'album-error album-hint' : 'album-hint'}
                        onChange={(e) => {
                          setDraft(e.target.value);
                          setFieldError(null);
                        }}
                        className={`min-h-12 w-full rounded-xl border border-slate-400 bg-white px-3 text-base text-text-primary sm:max-w-xs ${FOCUS_RING}`}
                      />
                      {fieldError !== null ? (
                        <p role="alert" id="album-error" className="text-sm font-medium text-danger">
                          {fieldError}
                        </p>
                      ) : null}
                      <p id="album-hint" className="text-sm text-text-muted">
                        {rangeText(album.constraints)}. {PHOTO_LOWER_HINT}
                      </p>
                      <div>
                        <button type="submit" aria-disabled={busy ? 'true' : undefined} className={`${PRIMARY} ${busy ? 'opacity-70' : ''}`}>
                          {busy ? 'Guardando…' : 'Guardar tope de fotos'}
                        </button>
                      </div>
                    </form>
                    {inline('album')}
                  </div>
                ) : null}
              </AccordionBlock>
            ) : null}

            {state === 'ready' ? (
              <AccordionBlock idBase="par-block-scene" title={PLATFORM_BLOCK_TITLE.scene} summary={summary('scene')} open={isOpen('scene')} onToggle={toggle('scene')} locked={confirming !== null}>
                {scene !== undefined ? (
                  <div data-testid={`param-${ENABLED}`} className={CARD}>
                    <h5 className="break-words text-base font-semibold text-text-primary">{KEY_LABEL[ENABLED]}</h5>
                    <p className="mt-1 text-base font-semibold text-text-primary">{enabled ? SCENE_ENABLED_TEXT : SCENE_DISABLED_TEXT}</p>
                    <p className="mt-1 text-sm text-text-primary">Valor por defecto: {scene.default === 'true' ? SCENE_ENABLED_TEXT : SCENE_DISABLED_TEXT}</p>
                    <Facts param={scene} viewerId={viewerId} />
                    {confirming !== 'toggle' ? (
                      <div className="mt-3">
                        <button
                          ref={toggleRef}
                          type="button"
                          disabled={confirming !== null}
                          className={`${enabled ? DANGER_OUTLINE : PRIMARY} disabled:cursor-not-allowed disabled:opacity-60`}
                          onClick={() => setConfirming('toggle')}
                        >
                          {enabled ? 'Deshabilitar escenas' : 'Habilitar escenas'}
                        </button>
                      </div>
                    ) : (
                      <div ref={confirmRef} role="group" tabIndex={-1} aria-labelledby="confirm-toggle" className="mt-3 rounded-lg border border-slate-300 bg-cream p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
                        <p id="confirm-toggle" className="break-words text-base font-semibold text-text-primary">
                          {enabled ? '¿Deshabilitar la generación de escenas?' : '¿Habilitar la generación de escenas?'}
                        </p>
                        <p className="mt-1 text-sm text-text-primary">
                          {enabled ? SCENE_TOGGLE_HINT_OFF : SCENE_TOGGLE_HINT_ON} {PROPAGATION_NOTICE}.
                        </p>
                        <div className="mt-3 grid gap-2 sm:flex sm:flex-wrap">
                          <button type="button" aria-disabled={busy ? 'true' : undefined} className={`${enabled ? DANGER : PRIMARY} ${busy ? 'opacity-70' : ''}`} onClick={() => void toggleScene()}>
                            {busy ? 'Guardando…' : enabled ? 'Confirmar deshabilitar' : 'Confirmar habilitar'}
                          </button>
                          <button type="button" aria-disabled={busy ? 'true' : undefined} className={OUTLINE} onClick={close}>
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}
                    {inline('toggle')}
                  </div>
                ) : null}

                <div data-testid="scene-quota-reset" className={CARD}>
                  <h5 className="break-words text-base font-semibold text-text-primary">Cuota de escenas</h5>
                  <p className="mt-1 text-sm text-text-muted">{RESET_HINT}</p>
                  {confirming !== 'reset' ? (
                    <div className="mt-3">
                      <button ref={resetRef} type="button" disabled={confirming !== null} className={`${OUTLINE} disabled:cursor-not-allowed disabled:opacity-60`} onClick={() => setConfirming('reset')}>
                        Reiniciar cuota de escenas
                      </button>
                    </div>
                  ) : (
                    <div ref={confirmRef} role="group" tabIndex={-1} aria-labelledby="confirm-reset" className="mt-3 rounded-lg border border-slate-300 bg-cream p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
                      <p id="confirm-reset" className="break-words text-base font-semibold text-text-primary">
                        ¿Reiniciar la cuota de escenas?
                      </p>
                      <p className="mt-1 text-sm text-text-primary">El contador de tus cuentas de administración vuelve a cero. No se puede deshacer.</p>
                      <div className="mt-3 grid gap-2 sm:flex sm:flex-wrap">
                        <button type="button" aria-disabled={busy ? 'true' : undefined} className={`${DANGER} ${busy ? 'opacity-70' : ''}`} onClick={() => void resetQuota()}>
                          {busy ? 'Reiniciando…' : 'Confirmar reinicio'}
                        </button>
                        <button type="button" aria-disabled={busy ? 'true' : undefined} className={OUTLINE} onClick={close}>
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}
                  {inline('reset')}
                </div>

                {driver !== undefined ? <DriverEditor {...editorProps(driver, 'driver')} /> : null}
                {model !== undefined ? <ModelEditor {...editorProps(model, 'model')} imagesFit={imagesFit} driver={params.find((x) => x.key === 'scene.provider_driver')?.value} /> : null}
              </AccordionBlock>
            ) : null}

            {state === 'ready' ? (
              <AccordionBlock idBase="par-block-accounts" title={PLATFORM_BLOCK_TITLE.accounts} summary={summary('accounts')} open={isOpen('accounts')} onToggle={toggle('accounts')}>
                {absence !== undefined ? <AbsenceParameterEditor param={absence} onSaved={(view) => replace(view)} onPrecondition={() => void load(false)} onSessionLost={onSessionLost} /> : null}
                {threshold !== undefined ? <StatsThresholdEditor param={threshold} onSaved={(view) => replace(view)} onPrecondition={() => void load(false)} onSessionLost={onSessionLost} /> : null}
                {sources !== undefined ? <PromoSourcesEditor param={sources} onSaved={(view) => replace(view)} onPrecondition={() => void load(false)} onSessionLost={onSessionLost} /> : null}
              </AccordionBlock>
            ) : null}

            {state === 'ready' && others.length > 0 ? (
              <AccordionBlock idBase="par-block-others" title={PLATFORM_BLOCK_TITLE.others} summary={summary('others')} open={isOpen('others')} onToggle={toggle('others')} description={READ_ONLY_NOTE}>
                <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
                  {others.map((param) => (
                    <div key={param.key} data-testid={`param-${param.key}`} className="rounded-lg border border-slate-200 p-3">
                      <h5 className="break-words text-sm font-semibold text-text-primary">{KEY_LABEL[param.key]}</h5>
                      {param.valueType === 'JSON_BLOCKS' ? (
                        <p className="mt-1 text-sm text-text-muted">{BLOCKS_INTERNAL_NOTE}</p>
                      ) : (
                        <>
                          <ValueTiles value={param.value} fallback={param.default} />
                          <Facts param={param} viewerId={viewerId} />
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </AccordionBlock>
            ) : null}
          </div>
        </AdminCard>

        {state === 'ready' ? <SceneLimitsSection viewerId={viewerId} onSessionLost={onSessionLost} /> : null}

        {/* 022 (T3271): panel «Asistente IA»; solo si el servidor entrega las claves ai.* (contrato admin 1.8.0). */}
        {state === 'ready' && params.some((p) => isAiKey(p.key)) ? (
          <AiParametersCard params={params} viewerId={viewerId} onSaved={(view) => replace(view)} onPrecondition={() => void load(false)} onSessionLost={onSessionLost} />
        ) : null}

        {/* 022 (T3312): tarjeta «Sugerencias»; solo si el servidor entrega las claves suggestions.* (contrato admin 1.10.0). */}
        {state === 'ready' && params.some((p) => isSuggestionsKey(p.key)) ? (
          <SuggestionsParametersCard params={params} viewerId={viewerId} onSaved={(view) => replace(view)} onPrecondition={() => void load(false)} onSessionLost={onSessionLost} />
        ) : null}

        {/* 022 (Bloque G): tarjeta «Asistente para veterinarios»; solo si el servidor entrega las claves ai.vet.* (admin 1.11.0). */}
        {state === 'ready' && params.some((p) => isVetKey(p.key)) ? (
          <VetParametersCard params={params} viewerId={viewerId} onSaved={(view) => replace(view)} onPrecondition={() => void load(false)} onSessionLost={onSessionLost} />
        ) : null}

        {state === 'ready' && blocks !== undefined ? (
          <AdminCard titleId="blocks-heading" icon="terminal" title={BLOCKS_HEADING} testId="blocks-card" tone="dark">
            <p data-testid="blocks-personal-data-warning" className="rounded-2xl border border-amber-400 bg-amber-50 p-4 text-sm font-medium text-text-primary">
              No escribas datos de personas ni de mascotas en este texto
            </p>
            <BlocksEditor {...editorProps(blocks, 'blocks')} />
          </AdminCard>
        ) : null}
      </div>
    </section>
  );
}
