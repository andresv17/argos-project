/**
 * `ImageLightbox` único (Feature 017, T2352; REQ-MED17-001, EDGE-017-006, NFR-017-003, SC-017-007; diseño `claude/sati-017-T2350-2026-12-01.md` §2): amplía cualquier imagen de la SPA en un
 * `<dialog>` nativo abierto con `showModal()` (fondo inerte por el navegador, sin dependencia ni trampa de foco propia). «Cerrar» es el primer control (48 px), el foco entra al diálogo y vuelve al
 * disparador (o al encabezado de la superficie si ya no existe). Un fallo de carga reintenta UNA vez con acceso nuevo (URL firmada caducada) y, si falla otra vez, muestra «Reintentar».
 * Sin `blob:`, sin URLs públicas nuevas y sin temporizadores; respeta `prefers-reduced-motion` (el único movimiento, el pulso de carga, existe solo bajo `motion-safe:`).
 *
 * `ImageLightboxView` es presentacional (probable por SSR); `ImageLightbox` es el contenedor que envuelve a cada disparador.
 *
 * @implements REQ-MED17-001, EDGE-017-006, NFR-017-003, SC-017-007
 */
import { useEffect, useReducer, useRef, useState, type ReactNode, type Ref, type RefObject } from 'react';
import { decideBackdropClose, LIGHTBOX_CLOSED, LIGHTBOX_COPY, lightboxErrorKind, lightboxReducer, lightboxReturnTarget, type LightboxState } from '../image-lightbox.ts';

export interface ImageLightboxViewProps {
  readonly idPrefix: string;
  readonly state: LightboxState;
  /** Leyenda visible y nombre del diálogo. */
  readonly title: string;
  /** `alt` heredado de la superficie; nunca vacío. */
  readonly alt: string;
  /** `null` mientras se pide el acceso (álbum/archivos sin URL previa). */
  readonly src: string | null;
  readonly caption?: string;
  readonly pixelated?: boolean;
  readonly onClose: () => void;
  readonly onRetry: () => void;
  readonly onImageLoad: () => void;
  readonly onImageError: () => void;
}

const CLOSE_BUTTON =
  'fixed right-[max(12px,env(safe-area-inset-right))] top-[max(12px,env(safe-area-inset-top))] z-10 inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-full border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';

export function ImageLightboxView({ idPrefix, state, title, alt, src, caption, pixelated = false, onClose, onRetry, onImageLoad, onImageError }: ImageLightboxViewProps): JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const downOnStage = useRef(false);
  const handlers = useRef({ onClose });
  handlers.current = { onClose };
  const titleId = `${idPrefix}-title`;
  const captionId = `${idPrefix}-caption`;
  const stateId = `${idPrefix}-state`;
  const { status, error } = state;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return undefined;
    if (!dialog.open) dialog.showModal();
    // Escape: el estado de React manda, no se deja que el navegador cierre por su cuenta.
    const onCancel = (event: Event): void => {
      event.preventDefault();
      handlers.current.onClose();
    };
    dialog.addEventListener('cancel', onCancel);
    // Mientras está abierto el documento no se desplaza; se restaura el valor previo al cerrar y al desmontar.
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      dialog.removeEventListener('cancel', onCancel);
      root.style.overflow = previousOverflow;
      if (dialog.open) dialog.close();
    };
  }, []);

  const message = error === 'GONE' ? LIGHTBOX_COPY.errorGone : error === 'FORBIDDEN' ? LIGHTBOX_COPY.errorForbidden : LIGHTBOX_COPY.errorLoad;
  const stateText = status === 'LOADING' ? (state.autoRetried === 1 ? LIGHTBOX_COPY.refreshing : LIGHTBOX_COPY.loading) : '';
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...(caption === undefined ? {} : { 'aria-describedby': captionId })}
      className="m-0 h-dvh max-h-none w-dvw max-w-none overflow-hidden border-0 bg-transparent p-0 backdrop:bg-black/80"
      style={{ overscrollBehavior: 'contain' }}
    >
      <div
        data-lightbox-stage=""
        onPointerDown={(e) => {
          downOnStage.current = e.target === e.currentTarget;
        }}
        onClick={(e) => {
          const close = decideBackdropClose({ downOnStage: downOnStage.current, clickOnStage: e.target === e.currentTarget });
          downOnStage.current = false;
          if (close) onClose();
        }}
        className="flex h-full w-full min-w-0 flex-col items-center justify-center gap-3 overflow-y-auto px-4 pb-6 pt-20"
      >
        <button type="button" onClick={onClose} className={CLOSE_BUTTON}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
          {LIGHTBOX_COPY.close}
        </button>
        <figure className="m-0 grid min-w-0 max-w-full justify-items-center gap-2">
          {status === 'ERROR' || src === null ? null : (
            <img
              key={state.attempt}
              src={src}
              alt={alt}
              decoding="async"
              onLoad={onImageLoad}
              onError={onImageError}
              {...(pixelated ? { style: { imageRendering: 'pixelated' as const } } : {})}
              className={status === 'READY' ? (pixelated ? 'aspect-square h-auto w-[min(100%,768px)] max-w-full object-contain' : 'h-auto max-h-[calc(100dvh-9rem)] w-auto max-w-full object-contain') : 'pointer-events-none invisible absolute h-0 w-0'}
            />
          )}
          {status === 'LOADING' ? <div aria-hidden="true" className="aspect-square w-48 max-w-full rounded-2xl bg-white/20 motion-safe:animate-pulse" /> : null}
          <p id={stateId} role="status" className="text-sm text-white">
            {stateText}
          </p>
          <figcaption id={titleId} className="max-w-full break-words text-center text-sm text-white">
            {title}
          </figcaption>
          {caption === undefined ? null : (
            <p id={captionId} className="max-w-full break-words text-center text-sm text-white">
              {caption}
            </p>
          )}
        </figure>
        {status === 'ERROR' ? (
          <div role="alert" className="grid max-w-md min-w-0 justify-items-center gap-3 rounded-2xl border border-danger bg-red-50 px-4 py-3 text-center text-sm text-red-900">
            <p>{message}</p>
            {error === 'LOAD' ? (
              <button type="button" onClick={onRetry} className="min-h-12 min-w-12 rounded-full border border-primary bg-white px-5 text-sm font-semibold text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2">
                {LIGHTBOX_COPY.retry}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </dialog>
  );
}

export interface ImageLightboxProps {
  /** Prefijo de los ids internos (únicos por superficie). */
  readonly idPrefix: string;
  readonly title: string;
  readonly alt: string;
  /** Ruta propia o URL ya cargada. Sin ella (`null`) y con `resolve`, se pide el acceso al abrir. */
  readonly src: string | null;
  /** Pide un acceso nuevo (URL firmada fresca): reintento automático por caducidad y «Reintentar». Rechaza con `{ status?, code? }`. */
  readonly resolve?: () => Promise<string>;
  readonly caption?: string;
  readonly pixelated?: boolean;
  /** Encabezado de la superficie (`tabIndex={-1}`) que recibe el foco si el disparador ya no existe. */
  readonly fallbackRef?: RefObject<HTMLElement>;
  /** Pinta el disparador: `ref` va en el botón y `open` abre el lightbox. */
  readonly renderTrigger: (trigger: { readonly ref: Ref<HTMLButtonElement>; readonly open: () => void }) => ReactNode;
}

const errorInfo = (e: unknown): { readonly status?: number; readonly code?: string } => {
  const found = e as { readonly status?: unknown; readonly code?: unknown } | null;
  return {
    ...(typeof found?.status === 'number' ? { status: found.status } : {}),
    ...(typeof found?.code === 'string' ? { code: found.code } : {}),
  };
};

export function ImageLightbox({ idPrefix, title, alt, src, resolve, caption, pixelated, fallbackRef, renderTrigger }: ImageLightboxProps): JSX.Element {
  const [state, dispatch] = useReducer(lightboxReducer, LIGHTBOX_CLOSED);
  const [resolved, setResolved] = useState<{ readonly attempt: number; readonly url: string } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const openAttempt = useRef(0);
  const previous = useRef(state.status);

  // La primera carga usa la URL ya conocida; el reintento automático por caducidad y «Reintentar» piden un acceso nuevo (o, sin `resolve`, remontan la misma ruta propia).
  const refresh = resolve !== undefined && (src === null || state.attempt !== openAttempt.current);
  const shown = refresh ? (resolved !== null && resolved.attempt === state.attempt ? resolved.url : null) : src;

  useEffect(() => {
    if (state.status !== 'LOADING' || !refresh || resolve === undefined) return undefined;
    let live = true;
    const attempt = state.attempt;
    resolve().then(
      (url) => {
        if (live) setResolved({ attempt, url });
      },
      (e: unknown) => {
        if (live) dispatch({ type: 'FAILED', attempt, kind: lightboxErrorKind(errorInfo(e)) });
      },
    );
    return () => {
      live = false;
    };
    // `resolve` es el de la apertura: cambiarlo con el lightbox abierto no relanza la carga.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status, state.attempt, refresh]);

  // Devolución del foco al cerrar: al disparador si sigue conectado o, si no, al encabezado de la superficie (nunca `body`).
  useEffect(() => {
    if (previous.current !== 'CLOSED' && state.status === 'CLOSED') {
      const trigger = triggerRef.current;
      const target = lightboxReturnTarget({ triggerConnected: trigger !== null && trigger.isConnected });
      (target === 'TRIGGER' ? trigger : fallbackRef?.current ?? null)?.focus();
    }
    previous.current = state.status;
  }, [state.status, fallbackRef]);

  return (
    <>
      {renderTrigger({
        ref: triggerRef,
        open: () => {
          openAttempt.current = state.attempt + 1;
          dispatch({ type: 'OPEN' });
        },
      })}
      {state.status === 'CLOSED' ? null : (
        <ImageLightboxView
          idPrefix={idPrefix}
          state={state}
          title={title}
          alt={alt}
          src={shown}
          {...(caption === undefined ? {} : { caption })}
          {...(pixelated === undefined ? {} : { pixelated })}
          onClose={() => dispatch({ type: 'CLOSE' })}
          onRetry={() => dispatch({ type: 'RETRY' })}
          onImageLoad={() => dispatch({ type: 'LOADED', attempt: state.attempt })}
          onImageError={() => dispatch({ type: 'FAILED', attempt: state.attempt, kind: 'LOAD' })}
        />
      )}
    </>
  );
}
