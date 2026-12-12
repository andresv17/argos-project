/**
 * Bloque «Escena del hogar» (feature 006, T875/T876; D6-04 = A, D6-05 = A): en el encabezado de la vista «Hogar» y, para el propietario sin hogar, en «Mis mascotas».
 * Imagen con texto alternativo, estado anunciado en una región `aria-live`, aviso neutral de cambios pendientes con «Generaciones restantes: R», «Se muestran N de M mascotas», aviso
 * «desactualizada» y un botón único de generación (D6-21, T937): «Crear imagen del hogar», «Regenerar imagen del hogar» o «Reintentar», que siempre pide `action = REGENERATE`
 * (generación limpia desde cero) y, deshabilitado, muestra su motivo visible. La imagen
 * se pide a la ruta propia del ámbito (302 firmada por el servidor): el DOM no guarda URL firmadas (NFR-ESC6-003). `SceneBlockView` es presentacional; `SceneBlock`
 * es el contenedor (lectura, sondeo cada 3 s mientras `generating`, `Idempotency-Key` nueva por clic).
 *
 * Con `view.disabled` (feature 009, T1266, REQ-CFG9-003) muestra la caja gris «Función deshabilitada» sin revelar la causa, conserva la imagen vigente y deshabilita el botón.
 *
 * @implements REQ-IA11-001, REQ-IA11-002, INV-IA11-001, REQ-ESC6-039, REQ-CFG9-003, EDGE-009-019, REQ-UX8-002, EDGE-008-021, REQ-ESC6-005, REQ-ESC6-007, REQ-ESC6-019, SC-ESC6-131, SC-ESC6-132, SC-ESC6-133, REQ-ESC6-021, NFR-ESC6-003, NFR-ESC6-004, SC-ESC6-014, SC-ESC6-015, SC-ESC6-029, SC-ESC6-030, SC-ESC6-108, SC-ESC6-109, REQ-UXP23-004
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { browserRenewal, browserScheduler } from '../browser-scheduler.ts';
import { isSceneBlockCode, sceneBlockMessage } from '../scene-allowances-view.ts';
import { createSceneApi, SceneApiError, type SceneAction, type SceneAllowances, type SceneScope, type SceneViewData } from '../scene-api.ts';
import {
  createScenePoller,
  isOwnerSceneEmpty,
  SCENE_STALE_TEXT,
  sceneFailureText,
  sceneAltText,
  sceneDownloadFilename,
  sceneImageDownloadPath,
  sceneImagePath,
  scenePendingMessage,
  sceneQuotaLine,
  scenePetsShownText,
  sceneProblemMessage,
  sceneRetryAfter,
  sceneStatusText,
  sceneGenerateState,
  sceneRefreshingState,
  startCooldownCountdown,
  SCENE_AI_LABEL,
  SCENE_INTRO,
  SCENE_INTRO_NO_QUOTA,
  SCENE_PETS_SUGGESTION,
  SCENE_PURPOSE_TITLE,
  SCENE_THIRD_PARTY_SENTENCE,
} from '../scene-view.ts';
import { lightboxAlt, lightboxTriggerLabel } from '../image-lightbox.ts';
import { Button } from './Field.tsx';
import { ImageLightbox } from './ImageLightbox.tsx';
import { SceneAllowancesPanel } from './SceneAllowancesPanel.tsx';
import { SectionPurpose } from './SectionPurpose.tsx';
import { StatusBubble } from './StatusBubble.tsx';
import { HOUSEHOLD_PHRASE as HP } from '../terms.ts';

export interface SceneBlockViewProps {
  /** Prefijo de los ids: evita ids repetidos si hay varios bloques en la página (WCAG 4.1.1). */
  readonly idPrefix: string;
  readonly scope: SceneScope;
  readonly view: SceneViewData | null;
  readonly status: 'LOADING' | 'READY' | 'ERROR';
  readonly error: string | null;
  readonly busy: boolean;
  readonly onRegenerate: () => void;
  /** Se ejecuta si la imagen no carga (p. ej. 404 tras un retiro): el contenedor vuelve a leer el estado. */
  readonly onImageError?: () => void;
  /** Paneles de consentimiento, foto del hogar y retiro (T877, T878). */
  readonly children?: ReactNode;
  /** Nivel del título: 2 en «Mis mascotas»; 4 dentro de la tarjeta del hogar, que ya tiene su h3 (H-S1). */
  readonly headingLevel?: 2 | 4;
  /** Segundos de espera restantes de la cuenta atrás en vivo (SC-ESC6-115); sustituye a `actions.retryAfterSeconds` mientras sea mayor que 0. */
  readonly waitSeconds?: number | null;
  /** `true` mientras se relee la escena al vencer la espera: el botón muestra «Actualizando…» y no se lee el `retryAfterSeconds` antiguo (defecto de contador, 2026-11-24). */
  readonly refreshing?: boolean;
  /** Remanentes propios (017, `getSceneAllowances`); `null` sin dato. `allowancesFailed` muestra el texto estatico de fallo (§2.3). */
  readonly allowances?: SceneAllowances | null;
  readonly allowancesFailed?: boolean;
}

/** Estado vacío ilustrativo de la escena (T3555, REQ-UXP23-004): tipi con huellas en colores de marca, del mismo tamaño cuadrado que la imagen real; sustituye al cuadro con «?». */
export const SCENE_EMPTY_TITLE = 'Tu escena aparecerá aquí';
export const SCENE_EMPTY_BODY = 'Cuando la generes, verás a tu tipi en una sola imagen.';
export function SceneEmptyState(): JSX.Element {
  return (
    <div data-testid="scene-empty-state" className="flex aspect-square w-full max-w-md flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-forest/35 bg-meadow p-6 text-center">
      <svg viewBox="0 0 200 160" role="img" aria-label="Ilustración de un tipi con huellas: aún no hay escena" className="h-auto w-[70%] max-w-[12rem]">
        <ellipse aria-hidden="true" cx="100" cy="142" rx="78" ry="9" className="fill-forest opacity-[.12]" />
        <path d="M100 22 38 140h124z" className="fill-accent-soft stroke-forest" strokeWidth="4" strokeLinejoin="round" />
        <path d="M100 22 82 140h36z" className="fill-forest" />
        <path d="M100 22V8m0 14L84 6m16 16 16-16" className="stroke-forest" strokeWidth="4" strokeLinecap="round" fill="none" />
        <circle cx="52" cy="124" r="5" className="fill-terracota" />
        <circle cx="62" cy="116" r="3" className="fill-terracota" />
        <circle cx="148" cy="124" r="5" className="fill-terracota" />
        <circle cx="138" cy="116" r="3" className="fill-terracota" />
      </svg>
      <p className="max-w-[18rem] text-sm text-slate-900">
        <b className="block text-base font-semibold text-midnight">{SCENE_EMPTY_TITLE}</b>
        {SCENE_EMPTY_BODY}
      </p>
    </div>
  );
}

export function SceneBlockView({ idPrefix, scope, view, status, error, busy, onRegenerate, onImageError, children, headingLevel = 2, waitSeconds = null, refreshing = false, allowances = null, allowancesFailed = false }: SceneBlockViewProps): JSX.Element {
  const titleId = `${idPrefix}-title`;
  const titleRef = useRef<HTMLHeadingElement>(null);
  const Title = `h${headingLevel}` as 'h2' | 'h4';
  const statusId = `${idPrefix}-status`;
  const aiLabelId = `${idPrefix}-ia`;
  const reasonId = `${idPrefix}-reason`;
  const disabledId = `${idPrefix}-disabled`;
  const src = view === null ? null : sceneImagePath(scope, view.imageTag);
  // Si la imagen no carga (onError) se muestra el estado vacío en su lugar; el error se reinicia al cambiar `src`.
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [src]);
  const showImage = view !== null && src !== null && !imgFailed;
  const handleImageError = (): void => {
    setImgFailed(true);
    onImageError?.();
  };
  const downloadHref = view === null ? null : sceneImageDownloadPath(scope, view.imageTag);
  const downloadName = view === null ? null : sceneDownloadFilename(view.updatedAt);
  const generate = view === null ? null : refreshing ? sceneRefreshingState(view) : sceneGenerateState(waitSeconds !== null && waitSeconds > 0 ? { ...view, actions: { ...view.actions, retryAfterSeconds: waitSeconds } } : view);
  const generating = view?.status === 'generating';
  const petsShown = view === null ? null : scenePetsShownText(view.pets);
  const pendingMessage = view === null ? null : scenePendingMessage(view);
  const quotaLine = view === null ? null : sceneQuotaLine(view);
  return (
    <div className="grid min-w-0 max-w-full gap-4">
    <SectionPurpose idPrefix={idPrefix} title={SCENE_PURPOSE_TITLE} body={quotaLine === null ? SCENE_INTRO_NO_QUOTA : SCENE_INTRO} sentence={SCENE_THIRD_PARTY_SENTENCE}>
      <p>{SCENE_PETS_SUGGESTION}</p>
    </SectionPurpose>
    <section aria-labelledby={titleId} className="grid min-w-0 max-w-full gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <Title id={titleId} ref={titleRef} tabIndex={-1} className="text-lg font-semibold text-slate-900 focus:outline-none">
        Mi {HP.s}
      </Title>
      <div className={`grid min-w-0 gap-3 lg:items-start ${view === null ? '' : 'lg:grid-cols-[28rem_minmax(0,1fr)]'}`}>
        {view === null ? null : !showImage ? (
          <SceneEmptyState />
        ) : (
          <figure className="m-0 grid min-w-0 max-w-full gap-1">
            <ImageLightbox
              idPrefix={`${idPrefix}-lightbox`}
              title={lightboxAlt('SCENE', { shown: view.pets.shown })}
              alt={lightboxAlt('SCENE', { shown: view.pets.shown })}
              src={src}
              caption={SCENE_AI_LABEL}
              pixelated
              fallbackRef={titleRef}
              renderTrigger={({ ref, open }) => (
                <button type="button" ref={ref} disabled={generating} aria-label={lightboxTriggerLabel('SCENE', {})} onClick={open} className="block min-h-12 min-w-12 max-w-full rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 disabled:cursor-not-allowed">
                  <img src={src} alt={sceneAltText(view.pets.shown)} aria-describedby={aiLabelId} width={512} height={512} decoding="async" {...(generating ? { 'aria-busy': true } : {})} onError={handleImageError} className={`aspect-square h-auto w-full max-w-full rounded-2xl border border-slate-200 bg-meadow object-contain sm:max-w-md ${generating ? 'opacity-70' : ''}`} style={{ imageRendering: 'pixelated' }} />
                </button>
              )}
            />
            <figcaption id={aiLabelId} className="text-sm text-slate-900">{SCENE_AI_LABEL}</figcaption>
          </figure>
        )}
        <div className="grid min-w-0 gap-3">
          <div id={statusId} role="status" aria-live="polite" aria-atomic="true" className="text-sm text-slate-900">
            {view === null ? (status === 'LOADING' ? 'Cargando la escena…' : null) : sceneStatusText(view)}
          </div>
          {view?.disabled === true ? (
            // Caja gris sin causa ni configuracion (REQ-CFG9-003, EDGE-009-019): la imagen vigente sigue visible y no hay accion de generar.
            <div id={disabledId} className="grid gap-1 rounded-2xl border border-slate-400 bg-slate-100 px-4 py-3 text-slate-900">
              <p className="text-sm font-semibold">Función deshabilitada</p>
              <p className="text-sm">La creación de imágenes no está disponible por ahora. Tu imagen actual sigue disponible.</p>
            </div>
          ) : null}
          {error === null ? null : (
            <StatusBubble variant="error">
              {error}
            </StatusBubble>
          )}
          {view?.status === 'failed' ? (
            <StatusBubble variant="error">
              {sceneFailureText(view.lastError)}
            </StatusBubble>
          ) : null}
          {view === null ? null : (
            <>
              {view.stale ? (
                <StatusBubble variant="warning">{SCENE_STALE_TEXT}</StatusBubble>
              ) : null}
              {pendingMessage === null ? null : (
                <div role="group" aria-label={pendingMessage.ariaLabel} className="grid gap-1">
                  <p className="text-sm font-semibold text-slate-900">{pendingMessage.changes}</p>
                  {quotaLine === null ? null : <p className="text-sm text-slate-900">{pendingMessage.remaining}</p>}
                </div>
              )}
              {pendingMessage === null && quotaLine !== null ? <p className="text-sm text-slate-900">{quotaLine}</p> : null}
              {petsShown === null ? null : <p className="text-sm text-slate-900">{petsShown}</p>}
              {view.actions.blockedReason === 'ROLE' ? null : <SceneAllowancesPanel idPrefix={idPrefix} allowances={allowances} failed={allowancesFailed} headingLevel={headingLevel === 2 ? 3 : 5} />}
              <div className="flex min-w-0 max-w-full flex-col items-start gap-3 sm:flex-row sm:flex-wrap">
                <div className="grid min-w-0 max-w-full gap-1">
                  <Button disabled={busy || generate?.disabled === true || view.disabled === true} {...(view.disabled === true ? { describedBy: generate?.reason == null ? disabledId : `${disabledId} ${reasonId}` } : generate?.reason == null ? {} : { describedBy: reasonId })} onClick={onRegenerate}>
                    {generate?.label ?? ''}
                  </Button>
                </div>
                {downloadHref === null || !showImage ? null : (
                  <a
                    href={downloadHref}
                    {...(downloadName === null ? {} : { download: downloadName })}
                    aria-label="Descargar imagen"
                    className="inline-flex min-h-12 min-w-11 items-center justify-center rounded-full border border-primary bg-white px-5 text-sm font-semibold text-primary hover:bg-meadow focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
                  >
                    Descargar imagen
                  </a>
                )}
              </div>
              {generate?.reason == null ? null : (
                <p id={reasonId} className="min-w-0 max-w-full text-sm text-slate-800">
                  {generate.reason}
                </p>
              )}
            </>
          )}
        </div>
      </div>
      {children}
    </section>
    </div>
  );
}

/** Clave de idempotencia nueva por clic (UUID v4, EDGE-ESC6-016). */
// nosemgrep: tests.security.sast-rules.argos-no-entropy-outside-adapters — la SPA genera Idempotency-Key de cliente en el navegador (INV-ARCH-004 prohíbe importar infrastructure/ en web/).
const newKey = (): string => crypto.randomUUID();

/** Contenedor: lee la escena, sondea cada 3 s mientras `generating` y ejecuta el botón único (siempre `REGENERATE`) con una clave nueva por clic. */
export function SceneBlock({ scope, idPrefix, headingLevel, reloadToken, children }: { readonly scope: SceneScope; readonly idPrefix: string; readonly headingLevel?: 2 | 4; /** Al cambiar (p. ej. alta o asignación de una mascota) la escena se vuelve a leer una vez; el valor inicial no recarga (SC-ESC6-109). */ readonly reloadToken?: number; readonly children?: (view: SceneViewData | null, reload: () => Promise<void>) => ReactNode }): JSX.Element {
  const api = useMemo(() => createSceneApi(), []);
  const [view, setView] = useState<SceneViewData | null>(null);
  const [status, setStatus] = useState<'LOADING' | 'READY' | 'ERROR'>('LOADING');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [allowances, setAllowances] = useState<SceneAllowances | null>(null);
  const [allowancesFailed, setAllowancesFailed] = useState(false);
  const scopeKey = scope.kind === 'HOUSEHOLD' ? scope.householdId : 'OWNER';
  const stable = useMemo<SceneScope>(() => (scopeKey === 'OWNER' ? { kind: 'OWNER' } : { kind: 'HOUSEHOLD', householdId: scopeKey }), [scopeKey]);
  const pollerRef = useRef<ReturnType<typeof createScenePoller> | null>(null);

  // Remanentes propios (017, T2416): se leen con la escena y de nuevo tras cada accion (la lectura pasiva no cuenta como actividad); un fallo deja el texto estatico y no bloquea la escena.
  const readAllowances = useCallback(
    async (sceneId: string | undefined): Promise<SceneAllowances | null> => {
      try {
        const next = await api.allowances(sceneId);
        setAllowances(next);
        setAllowancesFailed(false);
        return next;
      } catch {
        setAllowancesFailed(true);
        return null;
      }
    },
    [api],
  );

  const sceneRef = useRef<string | undefined>(undefined);
  const fail = useCallback(
    (e: unknown): void => {
      if (!(e instanceof SceneApiError)) {
        setError(sceneProblemMessage('ERR-INTERNAL-UNEXPECTED'));
        return;
      }
      // Bloqueo por causa (AD-17-28): el texto propio con la fecha o ventana de `getSceneAllowances`; sin ellos queda el respaldo del codigo. Nunca el `detail` del servidor.
      // AD-17-33: se anuncia UNA sola vez (sin texto provisional que luego se reemplace); si la lectura falla, `sceneBlockMessage` devuelve el respaldo del codigo.
      if (isSceneBlockCode(e.code)) {
        const code = e.code;
        setError(null);
        void readAllowances(sceneRef.current).then((next) => setError(sceneBlockMessage(code, next, e.retryAfterSeconds, browserRenewal.now())));
        return;
      }
      setError(sceneProblemMessage(e.code, e.retryAfterSeconds));
    },
    [readAllowances],
  );

  useEffect(() => {
    const poller = createScenePoller({
      fetchScene: () => api.get(stable, { passive: true }),
      onView: (next) => {
        setView(next);
        setStatus('READY');
      },
      onError: (e) => {
        fail(e);
        setStatus((s) => (s === 'LOADING' ? 'ERROR' : s));
      },
      scheduler: browserScheduler,
    });
    pollerRef.current = poller;
    poller.start();
    return () => {
      poller.stop();
      pollerRef.current = null;
    };
  }, [api, stable, fail]);

  const reload = useCallback(async (): Promise<void> => {
    try {
      const next = await api.get(stable);
      setView(next);
      setStatus('READY');
      setError(null);
      if (next.status === 'generating') pollerRef.current?.start();
    } catch (e) {
      fail(e);
    }
  }, [api, stable, fail]);

  // Espera de intentos (REQ-ESC6-034, SC-ESC6-115): cuenta atrás en vivo cada segundo y una relectura al llegar a 0; el temporizador se cancela al desmontar o al llegar otra espera.
  const [wait, setWait] = useState<{ readonly seconds: number } | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    const seconds = view === null || view.actions.blockedReason === 'ROLE' || view.actions.blockedReason === 'GLOBAL_QUOTA_EXHAUSTED' ? null : sceneRetryAfter(view);
    setWait(seconds === null ? null : { seconds });
  }, [view]);
  useEffect(() => {
    setRemaining(wait === null ? null : wait.seconds);
    if (wait === null) return undefined;
    return startCooldownCountdown({ seconds: wait.seconds, scheduler: browserScheduler, now: browserRenewal.now, onTick: setRemaining, onExpire: () => { setRemaining(null); setRefreshing(true); void reload().finally(() => setRefreshing(false)); } });
  }, [wait, reload]);

  const sceneIdOfView = view?.sceneId;
  sceneRef.current = sceneIdOfView;
  const updatedAtOfView = view?.updatedAt;
  useEffect(() => {
    if (sceneIdOfView === undefined) return;
    void readAllowances(sceneIdOfView);
  }, [sceneIdOfView, updatedAtOfView, readAllowances]);

  const lastToken = useRef(reloadToken);
  useEffect(() => {
    if (lastToken.current === reloadToken) return;
    lastToken.current = reloadToken;
    void reload();
  }, [reloadToken, reload]);

  const run = async (action: SceneAction): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const next = await api.generate(stable, action, newKey());
      setView(next);
      if (next.status === 'generating') pollerRef.current?.start();
    } catch (e) {
      if (e instanceof SceneApiError && (e.code === 'ERR-RATE-LIMITED' || isSceneBlockCode(e.code)) && e.retryAfterSeconds !== undefined) setWait({ seconds: e.retryAfterSeconds });
      // La relectura limpia el error de una lectura correcta: el mensaje del bloqueo se fija DESPUES para que no se pierda (017, AD-17-28).
      await reload();
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  // `OWNER` sin mascotas, imagen ni consentimiento: no se pinta nada (ni mientras carga); el contenedor sigue montado para releer al cambiar la lista (SC-ESC6-109).
  if (stable.kind === 'OWNER' && (view === null ? status === 'LOADING' : isOwnerSceneEmpty(stable, view))) return <></>;
  return (
    <SceneBlockView idPrefix={idPrefix} scope={stable} view={view} status={status} error={error} busy={busy} onRegenerate={() => void run('REGENERATE')} onImageError={() => void reload()} waitSeconds={remaining} refreshing={refreshing} allowances={allowances} allowancesFailed={allowancesFailed} {...(headingLevel === undefined ? {} : { headingLevel })}>
      {children?.(view, reload)}
    </SceneBlockView>
  );
}
