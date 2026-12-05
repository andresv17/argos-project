/**
 * Visor de la foto propia de /admin (021, ajuste de Neo 2026-12-05; REQ-ADM21-008, NFR-021-007): amplía la foto completa (no el círculo) en un `<dialog>` nativo abierto con `showModal()` (fondo inerte por el
 * navegador, sin trampa de foco propia), como el visor del portal web pero más sencillo (la guarda T1235 prohíbe importar de `web/`). «Cerrar» es el primer control (48 px), `Esc` y el clic fuera cierran,
 * el foco entra al diálogo y vuelve al disparador; acercar y alejar con botones (pasos 1× a 4×) y desplazamiento por teclado o toque en la zona de la foto. Un fallo de carga muestra un `StatusBubble` de error
 * con «Reintentar». Sin `blob:`, sin temporizadores, sin almacenamiento del navegador. `AdminImageViewerView` es presentacional; `AdminImageViewer` envuelve a un disparador.
 *
 * @implements REQ-ADM21-008, NFR-021-007
 */
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { MAX_SCALE, zoomIn, zoomOut } from './image-viewer-view.ts';
import { BUTTON_BASE, FOCUS_RING, OUTLINE_BUTTON } from './PasswordField.tsx';
import { StatusBubble } from './StatusBubble.tsx';

export type ViewerStatus = 'LOADING' | 'READY' | 'ERROR';

export interface AdminImageViewerViewProps {
  readonly idPrefix: string;
  /** Leyenda visible y nombre del diálogo. */
  readonly title: string;
  /** Texto alternativo de la foto; nunca vacío. */
  readonly alt: string;
  readonly src: string;
  readonly status: ViewerStatus;
  readonly scale: number;
  /** Número del intento (cambia la clave de la imagen para pedirla de nuevo). */
  readonly attempt?: number;
  readonly onClose: () => void;
  readonly onRetry: () => void;
  readonly onLoad: () => void;
  readonly onError: () => void;
  readonly onZoom: (scale: number) => void;
}

const CLOSE_BUTTON = `${BUTTON_BASE} fixed right-[max(12px,env(safe-area-inset-right))] top-[max(12px,env(safe-area-inset-top))] z-10 gap-2 border-slate-300 bg-white text-slate-900`;
const TOOL_BUTTON = `${BUTTON_BASE} border-slate-300 bg-white text-slate-900 disabled:opacity-50`;

export function AdminImageViewerView({ idPrefix, title, alt, src, status, scale, attempt = 0, onClose, onRetry, onLoad, onError, onZoom }: AdminImageViewerViewProps): JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const downOnStage = useRef(false);
  const titleId = `${idPrefix}-title`;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return undefined;
    if (!dialog.open) dialog.showModal();
    // Esc: el estado de React manda, no se deja que el navegador cierre por su cuenta.
    const onCancel = (event: Event): void => {
      event.preventDefault();
      closeRef.current();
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

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} className="m-0 h-dvh max-h-none w-dvw max-w-none overflow-hidden border-0 bg-transparent p-0 backdrop:bg-black/80">
      <div
        onPointerDown={(event) => {
          downOnStage.current = event.target === event.currentTarget;
        }}
        onClick={(event) => {
          const close = downOnStage.current && event.target === event.currentTarget;
          downOnStage.current = false;
          if (close) onClose();
        }}
        className="flex h-full w-full min-w-0 flex-col items-center justify-center gap-3 overflow-y-auto px-4 pb-6 pt-20"
      >
        <button type="button" onClick={onClose} className={CLOSE_BUTTON}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
          Cerrar
        </button>
        <figure className="m-0 grid min-w-0 max-w-full justify-items-center gap-2">
          {status === 'ERROR' ? null : (
            <div tabIndex={0} aria-label="Foto ampliada: desplázate con las flechas si está acercada" className={`max-h-[calc(100dvh-9rem)] max-w-full overflow-auto rounded-2xl ${FOCUS_RING}`}>
              <img
                key={attempt}
                src={src}
                alt={alt}
                decoding="async"
                draggable={false}
                onLoad={onLoad}
                onError={onError}
                style={scale === 1 ? undefined : { width: `${scale * 100}%`, maxWidth: 'none' }}
                className={scale === 1 ? 'h-auto max-h-[calc(100dvh-9rem)] w-auto max-w-full object-contain' : 'h-auto'}
              />
            </div>
          )}
          <p aria-live="polite" className="text-sm text-white">
            {status === 'LOADING' ? 'Cargando la foto…' : ''}
          </p>
          <figcaption id={titleId} className="max-w-full break-words text-center text-sm text-white">
            {title}
          </figcaption>
        </figure>
        {status === 'READY' ? (
          <div role="toolbar" aria-label="Herramientas de la foto" className="flex max-w-full flex-wrap items-center justify-center gap-2">
            <button type="button" aria-label="Alejar" disabled={scale <= 1} onClick={() => onZoom(zoomOut(scale))} className={TOOL_BUTTON}>
              −
            </button>
            <span aria-live="polite" className="min-w-12 text-center text-sm text-white">{`${scale}×`}</span>
            <button type="button" aria-label="Acercar" disabled={scale >= MAX_SCALE} onClick={() => onZoom(zoomIn(scale))} className={TOOL_BUTTON}>
              +
            </button>
          </div>
        ) : null}
        {status === 'ERROR' ? (
          <div className="grid max-w-md min-w-0 justify-items-center gap-3">
            <StatusBubble variant="error">No se pudo cargar tu foto. Inténtalo de nuevo.</StatusBubble>
            <button type="button" onClick={onRetry} className={OUTLINE_BUTTON}>
              Reintentar
            </button>
          </div>
        ) : null}
      </div>
    </dialog>
  );
}

export interface AdminImageViewerProps {
  readonly idPrefix: string;
  readonly title: string;
  readonly alt: string;
  readonly src: string;
  /** Pinta el disparador: `ref` va en el botón y `open` abre el visor. */
  readonly renderTrigger: (trigger: { readonly ref: Ref<HTMLButtonElement>; readonly open: () => void }) => ReactNode;
}

export function AdminImageViewer({ idPrefix, title, alt, src, renderTrigger }: AdminImageViewerProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<ViewerStatus>('LOADING');
  const [scale, setScale] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  // Devolución del foco al cerrar: al disparador si sigue conectado.
  useEffect(() => {
    if (wasOpen.current && !open) triggerRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  return (
    <>
      {renderTrigger({
        ref: triggerRef,
        open: () => {
          setStatus('LOADING');
          setScale(1);
          setAttempt((n) => n + 1);
          setOpen(true);
        },
      })}
      {open ? (
        <AdminImageViewerView
          idPrefix={idPrefix}
          title={title}
          alt={alt}
          src={src}
          status={status}
          scale={scale}
          attempt={attempt}
          onClose={() => setOpen(false)}
          onRetry={() => {
            setStatus('LOADING');
            setAttempt((n) => n + 1);
          }}
          onLoad={() => setStatus('READY')}
          onError={() => setStatus('ERROR')}
          onZoom={setScale}
        />
      ) : null}
    </>
  );
}
