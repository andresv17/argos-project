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
import { AdminCard, CardLayoutContext } from './AdminCard.tsx';
import { AdministratorsQuotaReset } from './AdministratorsQuotaReset.tsx';
import { canSeeAdministrators, type SelfView } from './administrators-view.ts';
import { AbsenceParameterEditor } from './AbsenceParameterEditor.tsx';
import { AiParametersCard } from './AiParametersPanel.tsx';
import { isAiKey } from './ai-parameters-view.ts';
import { SuggestionsParametersCard } from './SuggestionsParametersPanel.tsx';
import { isSuggestionsKey } from './suggestions-parameters-view.ts';
import { isVetKey } from './vet-parameters-view.ts';
import { isPromptKey } from './prompt-parameters-view.ts';
import { isEmailOpsKey } from './email-parameters-view.ts';
import { EmailParametersCard } from './EmailParametersPanel.tsx';
import { CostEstimateCard } from './CostEstimateCard.tsx';
import { NovedadesNoticeBlock } from './NovedadesNoticeBlock.tsx';
import { VetParametersCard } from './VetParametersPanel.tsx';
import { SceneLimitRow, useSceneLimits } from './SceneLimitsPanel.tsx';
import { LIM_LOADING, LIM_LOAD_ERROR, type LimitKey } from './scene-limits-view.ts';
import { ParameterHelp, PromoFieldView, PromoSourcesEditor, StatsThresholdEditor } from './PromoParameterEditors.tsx';
import { BlocksEditor, DriverEditor, ModelEditor, type EditorMessage, type EditorScope } from './SceneParameterEditors.tsx';
import { Chips, Disclosure, ROW, ROW_TITLE, SwitchBlock, resetText } from './param-ui.tsx';
import type { LimitsLoaded } from './scene-limits-api.ts';
import { fetchParameterCatalog, resetAdministratorsQuota, resetSceneQuota, updateParameter, type ImagesFit, type ParamOutcome, type ParameterKey, type ParameterView } from './parameters-api.ts';
import { StatusBubble } from './StatusBubble.tsx';
import {
  BLOCKS_INTERNAL_NOTE,
  KEY_LABEL,
  LOAD_FAILED,
  PARAMETERS_TITLE,
  PHOTO_SAVED,
  PROPAGATION_NOTICE,
  SAVE_FAILED,
  SAVE_INVALID,
  SAVE_PRECONDITION,
  SCENE_TOGGLE_HINT_OFF,
  SCENE_TOGGLE_HINT_ON,
  validatePhotoCap,
} from './parameters-view.ts';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const BUTTON = `inline-flex min-h-12 w-full items-center justify-center rounded-full border px-5 text-sm font-semibold sm:w-auto ${FOCUS_RING}`;
const OUTLINE = `${BUTTON} border-midnight bg-white text-midnight hover:bg-admin-meadow`;

type LoadState = 'loading' | 'ready' | 'error';
type Confirming = 'toggle' | null;
type Scope = 'album' | 'toggle' | EditorScope;
const ALBUM: ParameterKey = 'album.max_photos_per_pet';
const ENABLED: ParameterKey = 'scene.enabled';
const ABSENCE: ParameterKey = 'care.absence_min_inactive_days';
const PROMO_EDITORS: readonly ParameterKey[] = ['public.stats_threshold', 'public.promo_sources'];
const EDITORS_5B: readonly ParameterKey[] = ['scene.provider_model', 'scene.provider_driver', 'scene.global_quota_max', 'scene.prompt.blocks'];

/** Catálogo ya cargado: solo para el render estático de las pruebas (sin jsdom ni red); en producción no se pasa. */
export interface ParametersPreload {
  readonly params: readonly ParameterView[];
  readonly imagesFit: readonly ImagesFit[];
  readonly limits: LimitsLoaded;
}

export function ParametersPanel({ viewerId, onSessionLost: onSessionLostProp, self = null, preload }: { readonly viewerId: string | null; readonly onSessionLost: () => void; readonly self?: SelfView | null; readonly preload?: ParametersPreload }): JSX.Element {
  const onSessionLostRef = useRef(onSessionLostProp);
  onSessionLostRef.current = onSessionLostProp;
  const onSessionLost = useCallback((): void => onSessionLostRef.current(), []);

  const [params, setParams] = useState<readonly ParameterView[]>(preload?.params ?? []);
  const [imagesFit, setImagesFit] = useState<readonly ImagesFit[]>(preload?.imagesFit ?? []);
  const [state, setState] = useState<LoadState>(preload === undefined ? 'loading' : 'ready');
  const [draft, setDraft] = useState(preload?.params.find((p) => p.key === ALBUM)?.value ?? '');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ readonly kind: 'ok' | 'error'; readonly scope: Scope; readonly text: string } | null>(null);
  // 023 (T3618, REQ-ADM23-009): las seis tarjetas son contraíbles y nacen CONTRAÍDAS (orden de Neo B.2); «Expandir todas» y «Contraer todas» las gobiernan a la vez.
  const [openCards, setOpenCards] = useState<ReadonlySet<string>>(new Set());
  const albumInputRef = useRef<HTMLInputElement>(null);
  const limits = useSceneLimits(onSessionLost, preload?.limits);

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

  const replace = (view: ParameterView): void => setParams((current) => current.map((p) => (p.key === view.key ? view : p)));

  const close = (): void => {
    if (busy || confirming === null) return;
    setConfirming(null);
  };

  const failWrite = (scope: Scope, kind: 'PRECONDITION' | 'INVALID' | 'COST_CAP' | 'FAILED' | 'CONFLICT' | 'SESSION_LOST' | 'OK'): void => {
    if (kind === 'SESSION_LOST') onSessionLost();
    else if (kind === 'PRECONDITION') {
      setMessage({ kind: 'error', scope, text: SAVE_PRECONDITION });
      if (confirming === 'toggle') setConfirming(null);
      void load(false);
    } else setMessage({ kind: 'error', scope, text: kind === 'INVALID' ? SAVE_INVALID : SAVE_FAILED });
  };

  const album = params.find((p) => p.key === ALBUM);
  const scene = params.find((p) => p.key === ENABLED);

  const saveAlbum = async (): Promise<void> => {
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
    setConfirming(null);
    setMessage({ kind: 'ok', scope: 'toggle', text: result.value.value === 'true' ? 'Escenas habilitadas.' : 'Escenas deshabilitadas.' });
  };

  /** Confirmación o error en línea, pegada a la fila que la originó (a 320 px el borde superior del panel queda fuera de vista). */
  const inline = (scope: Scope): JSX.Element | null => {
    if (message === null || message.scope !== scope) return null;
    return message.kind === 'error' ? (
      <StatusBubble variant="error" id={`msg-${scope}`}>
        {message.text}
      </StatusBubble>
    ) : (
      <p className="text-sm font-semibold text-text-primary">{message.text}</p>
    );
  };

  const enabled = scene?.value === 'true';
  // T1305: las claves de 5b con writable=true tienen su editor; si el servidor las marca de solo lectura se listan en «Parámetros generales» sin campos.
  const editable = (key: ParameterKey): ParameterView | undefined => params.find((p) => p.key === key && p.writable);
  // 023 (T3618, decisión 5 de admin 1.15.1): las claves `scene.*` viven solo en la tarjeta «Escena» (límites por su API) y las claves sin fila en el prototipo (p. ej. `suggestions.pending_cap`, `ai.owner.daily_quota`) no se muestran en ninguna parte; siguen en el catálogo.
  const others = params.filter((p) => !p.key.startsWith('scene.') && p.key !== ALBUM && p.key !== ENABLED && !(p.key === ABSENCE && p.writable) && !(EDITORS_5B.includes(p.key) && p.writable) && !(PROMO_EDITORS.includes(p.key) && p.writable) && !isAiKey(p.key) && !isSuggestionsKey(p.key) && !isVetKey(p.key) && !isPromptKey(p.key) && !isEmailOpsKey(p.key));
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

  const cards = ['scene-card-heading', 'ai-heading', 'suggestions-heading', 'vet-heading', 'accounts-card-heading', 'general-card-heading', 'cost-heading'];
  const layout = {
    isOpen: (id: string): boolean => openCards.has(id),
    toggle: (id: string): void =>
      setOpenCards((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      }),
  };
  const showAdminReset = canSeeAdministrators(self);
  const adminReset = (idBase: string, run: () => Promise<ParamOutcome<unknown>>): JSX.Element | null => (showAdminReset ? <AdministratorsQuotaReset idBase={idBase} run={run} onSessionLost={onSessionLost} /> : null);
  // Límites de escena (API propia, ETag de toda la lista): una fila plana por clave, en el orden del prototipo.
  const limitRow = (key: LimitKey): JSX.Element | null => {
    const item = limits.loaded?.list.items.find((i) => i.key === key);
    return item === undefined || !item.writable || limits.loaded === null ? null : <SceneLimitRow key={key} item={item} etag={limits.loaded.etag} onChanged={limits.reload} onSessionLost={onSessionLost} />;
  };
  const albumMessage = message !== null && message.scope === 'album' ? { kind: message.kind, text: message.text } : null;
  const toggleMessage = message !== null && message.scope === 'toggle' ? { kind: message.kind, text: message.text } : null;

  return (
    <section aria-labelledby="parameters-heading" className="mt-6 grid grid-cols-[minmax(0,1fr)] max-w-3xl lg:max-w-none gap-4 lg:gap-6">
      <div className="grid gap-1">
        <h2 id="parameters-heading" className="[overflow-wrap:anywhere] font-display text-4xl text-midnight focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2">
          {PARAMETERS_TITLE}
        </h2>
        <p className="text-sm text-text-muted">{PROPAGATION_NOTICE}.</p>
      </div>
      {state === 'ready' ? (
        <nav aria-label="Acciones de las tarjetas" className="flex flex-wrap items-center gap-2">
          <button type="button" className={OUTLINE} onClick={() => setOpenCards(new Set(cards))}>
            Expandir todas
          </button>
          <button type="button" className={OUTLINE} onClick={() => setOpenCards(new Set())}>
            Contraer todas
          </button>
        </nav>
      ) : null}

      <div role="status" className="sr-only">
        {message?.kind === 'ok' ? message.text : ''}
      </div>
      {state === 'loading' ? <p className="text-base text-text-primary">Cargando parámetros…</p> : null}
      {state === 'error' ? (
        <div role="alert" className="grid gap-3">
          <p className="text-sm font-semibold text-danger">{LOAD_FAILED}</p>
          <button type="button" className={OUTLINE} onClick={() => void load(true)}>
            Reintentar
          </button>
        </div>
      ) : null}

      {state === 'ready' ? (
        <CardLayoutContext.Provider value={layout}>
          {/* Seis tarjetas contraíbles, en pares (REQ-ADM23-009): Escena | Asistente IA usuario; Sugerencias | Asistente IA veterinario; Cuentas estadísticas y visitas | Parámetros generales. */}
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2 lg:gap-6" aria-busy={undefined}>
            <AdminCard titleId="scene-card-heading" title="Escena" testId="platform-parameters" onKeyDown={(e) => e.key === 'Escape' && close()}>
              {scene !== undefined ? (
                <SwitchBlock
                  idBase="scene-switch"
                  testId={`param-${ENABLED}`}
                  enabled={enabled}
                  fallbackEnabled={scene.default === 'true'}
                  message={toggleMessage}
                  onAsk={() => setConfirming('toggle')}
                  confirm={
                    confirming === 'toggle'
                      ? {
                          title: enabled ? '¿Deshabilitar la generación de escenas?' : '¿Habilitar la generación de escenas?',
                          hint: `${enabled ? SCENE_TOGGLE_HINT_OFF : SCENE_TOGGLE_HINT_ON} ${PROPAGATION_NOTICE}.`,
                          yes: enabled ? 'Confirmar deshabilitar' : 'Confirmar habilitar',
                          danger: enabled,
                          busy,
                          onYes: () => void toggleScene(),
                          onNo: close,
                        }
                      : null
                  }
                />
              ) : null}
              {limits.state === 'loading' ? <p aria-busy="true" className="py-5 text-sm text-text-muted">{LIM_LOADING}</p> : null}
              {limits.state === 'error' ? <StatusBubble variant="error">{LIM_LOAD_ERROR}</StatusBubble> : null}
              {limitRow('scene.global_quota_max')}
              {limitRow('scene.global_period_quota_max')}
              {limitRow('scene.user_monthly_quota_max')}
              {limitRow('scene.user_quota.max')}
              {limitRow('scene.user_quota.period')}
              {limitRow('scene.monthly_cap_micro_usd')}
              {limitRow('scene.usd_alert_threshold')}
              {blocks === undefined ? null : (
                <Disclosure idBase="scene-blocks" title="Texto base de la escena" testId="blocks-card">
                  <div data-testid="blocks-personal-data-warning">
                    <StatusBubble variant="warning">No escribas datos de personas ni de mascotas en este texto</StatusBubble>
                  </div>
                  <BlocksEditor {...editorProps(blocks, 'blocks')} />
                </Disclosure>
              )}
              {driver !== undefined ? <DriverEditor {...editorProps(driver, 'driver')} /> : null}
              {model !== undefined ? <ModelEditor {...editorProps(model, 'model')} imagesFit={imagesFit} driver={params.find((x) => x.key === 'scene.provider_driver')?.value} /> : null}
              {limitRow('scene.cost_micro_usd.gemini-2.5-flash-image')}
              {limitRow('scene.cost_micro_usd.gemini-3.1-flash-image')}
              {limitRow('scene.limit.failed_per_user_scene_day')}
              {limitRow('scene.limit.closed_without_call_per_user_scene_day')}
              {limitRow('scene.limit.attempts_per_user_day')}
              {limitRow('scene.limit.cooldown_seconds')}
              {limitRow('scene.limit.max_pets')}
              {adminReset('scene', resetSceneQuota)}
            </AdminCard>

            {/* 022 (T3271): «Asistente IA usuario»; solo si el servidor entrega las claves ai.* (contrato admin 1.8.0). */}
            {params.some((p) => isAiKey(p.key)) ? (
              <AiParametersCard params={params} viewerId={viewerId} onSaved={(view) => replace(view)} onPrecondition={() => void load(false)} onSessionLost={onSessionLost} footer={adminReset('ai', () => resetAdministratorsQuota('ASSISTANT'))} />
            ) : null}

            {/* 022 (T3312) y 023 (T3618): «Sugerencias» con cabecera y operadores, modelo y limpieza de bandeja. */}
            {params.some((p) => isSuggestionsKey(p.key)) ? (
              <SuggestionsParametersCard params={params} viewerId={viewerId} onSaved={(view) => replace(view)} onPrecondition={() => void load(false)} onSessionLost={onSessionLost} self={self} />
            ) : null}

            {/* 022 (Bloque G): «Asistente IA veterinario»; solo si el servidor entrega las claves ai.vet.* (admin 1.11.0 y 1.15.0). */}
            {params.some((p) => isVetKey(p.key)) ? (
              <VetParametersCard params={params} viewerId={viewerId} onSaved={(view) => replace(view)} onPrecondition={() => void load(false)} onSessionLost={onSessionLost} />
            ) : null}

            <AdminCard titleId="accounts-card-heading" title="Cuentas estadísticas y visitas" testId="accounts-parameters">
              {absence !== undefined ? <AbsenceParameterEditor param={absence} onSaved={(view) => replace(view)} onPrecondition={() => void load(false)} onSessionLost={onSessionLost} /> : null}
              {threshold !== undefined ? <StatsThresholdEditor param={threshold} onSaved={(view) => replace(view)} onPrecondition={() => void load(false)} onSessionLost={onSessionLost} /> : null}
              {sources !== undefined ? <PromoSourcesEditor param={sources} onSaved={(view) => replace(view)} onPrecondition={() => void load(false)} onSessionLost={onSessionLost} /> : null}
            </AdminCard>

            <AdminCard titleId="general-card-heading" title="Parámetros generales" testId="general-parameters">
              {album !== undefined ? (
                <PromoFieldView
                  testId={`param-${ALBUM}`}
                  idPrefix="album-cap"
                  heading="Máximo de fotos del album"
                  current={album.value}
                  fallback={album.default}
                  unit="fotos"
                  inputMode="numeric"
                  draft={draft}
                  busy={busy}
                  fieldError={fieldError}
                  message={albumMessage}
                  onReset={() => {
                    setDraft(album.default);
                    setFieldError(null);
                    setMessage({ kind: 'ok', scope: 'album', text: resetText(album.default) });
                  }}
                  onDraft={(value) => {
                    setDraft(value);
                    setFieldError(null);
                  }}
                  onSubmit={() => void saveAlbum()}
                  inputRef={albumInputRef}
                />
              ) : null}
              {/* 023 (T3772, admin 1.16.0): subbloque «Correo de Tipi» dentro de la tarjeta (el prototipo aprobado tiene seis tarjetas). */}
              {params.some((p) => isEmailOpsKey(p.key)) ? <EmailParametersCard params={params} onSaved={(view) => replace(view)} onPrecondition={() => void load(false)} onSessionLost={onSessionLost}>{canSeeAdministrators(self) ? <NovedadesNoticeBlock onSessionLost={onSessionLost} /> : null}</EmailParametersCard> : null}
              {others.map((param) => (
                <div key={param.key} data-testid={`param-${param.key}`} className={ROW}>
                  <h5 className={ROW_TITLE}>{KEY_LABEL[param.key]}</h5>
                  <ParameterHelp testId={`param-${param.key}`} />
                  {param.valueType === 'JSON_BLOCKS' ? <p className="text-sm text-text-muted">{BLOCKS_INTERNAL_NOTE}</p> : <Chips title={KEY_LABEL[param.key]} current={param.value} fallback={param.default} />}
                </div>
              ))}
            </AdminCard>

            {/* 024 (T4154, Bloque N, #182): costo mensual estimado por usuario, en USD, con vista previa sin guardar. */}
            <CostEstimateCard params={params} limits={limits.loaded?.list.items ?? []} />
          </div>
        </CardLayoutContext.Provider>
      ) : null}
    </section>
  );
}
