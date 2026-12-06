/**
 * Recortador de la foto propia de /admin (021, I-bis, T3144; DD-21-15; REQ-ADM21-008): la persona elige una foto (JPEG, PNG o WebP), la mueve y acerca (arrastre, flechas y +/-) dentro de una vista previa con
 * máscara circular y confirma; el cliente exporta un cuadrado de 512x512 (WebP, o JPEG 0,85) y lo entrega a `upload`. Copia adaptada de la de la app de usuarios (la guarda T1235 prohíbe importar de `web/`): la geometría
 * viene de `avatar-crop.ts` (copia literal). `Esc` cierra el recortador (o cancela la confirmación de quitar la foto) y el foco vuelve al selector de archivo. La vista previa se dibuja en un `canvas` (sin `blob:`).
 * Todo mensaje va en `StatusBubble`; objetivos táctiles >= 44 px. `upload` y `remove` devuelven el texto del error o `null` si salió bien (la red vive en `profile-api.ts`).
 *
 * @implements REQ-ADM21-008, NFR-021-007
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { applyCropKey, AvatarExportError, cropSquare, dragCrop, exportAvatar, initialCrop, type AvatarCanvasPort, type CropState, type ImageSize } from './avatar-crop.ts';
import { BUTTON_BASE, FOCUS_RING, OUTLINE_BUTTON, PRIMARY_BUTTON } from './PasswordField.tsx';
import { StatusBubble } from './StatusBubble.tsx';

const PREVIEW_SIZE = 256;
const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';
const DANGER_BUTTON = `${BUTTON_BASE} border-red-800 bg-red-800 text-white hover:bg-red-900`;
export const PHOTO_COPY = {
  question: '¿Quitar tu foto de perfil? Volverán a verse tus iniciales.',
  confirm: 'Sí, quitar mi foto',
  removed: 'Foto quitada.',
  updated: 'Foto actualizada.',
  unreadable: 'No se pudo leer la imagen. Prueba con otra foto.',
} as const;

export interface AvatarCropperViewProps {
  readonly hasAvatar: boolean;
  readonly hasImage: boolean;
  readonly busy: boolean;
  readonly error: string | null;
  readonly previewSize: number;
  /** Mensaje para lectores de pantalla (región `aria-live` montada siempre). */
  readonly status?: string;
  readonly confirmingRemove?: boolean;
  readonly onZoom?: (key: '+' | '-') => void;
  readonly onChoose: (file: File | null) => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
  readonly onRemove: () => void;
  readonly onConfirmRemove?: () => void;
  readonly onCancelRemove?: () => void;
  readonly onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  readonly onPointerMove: (event: PointerEvent<HTMLElement>) => void;
  readonly onPointerUp: (event: PointerEvent<HTMLElement>) => void;
  readonly canvasRef: (element: HTMLCanvasElement | null) => void;
}

/** Confirmación previa de quitar la foto: el foco entra al diálogo y, al cerrarse, vuelve al control que lo abrió. */
function RemoveConfirm({ busy, onConfirm, onCancel }: { readonly busy: boolean; readonly onConfirm: () => void; readonly onCancel: () => void }): JSX.Element {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    container.current?.focus();
    return () => {
      if (opener !== null && opener.isConnected) opener.focus();
    };
  }, []);
  return (
    <div ref={container} tabIndex={-1} role="alertdialog" aria-labelledby="avatar-remove-question" className="grid gap-3 rounded-2xl border-2 border-red-800 bg-white p-4 outline-none">
      <p id="avatar-remove-question" className="text-sm font-semibold text-red-900">
        {PHOTO_COPY.question}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} className={DANGER_BUTTON} onClick={onConfirm}>
          {PHOTO_COPY.confirm}
        </button>
        <button type="button" disabled={busy} className={OUTLINE_BUTTON} onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

export function AvatarCropperView(props: AvatarCropperViewProps): JSX.Element {
  const { hasAvatar, hasImage, busy, error, previewSize } = props;
  const confirming = props.confirmingRemove === true;
  return (
    <div
      className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        if (confirming) {
          event.stopPropagation();
          props.onCancelRemove?.();
        } else if (hasImage) {
          event.stopPropagation();
          props.onCancel();
        }
      }}
    >
      <p aria-live="polite" aria-atomic="true" className="sr-only">
        {props.status ?? ''}
      </p>
      {error === null ? null : <StatusBubble variant="error">{error}</StatusBubble>}
      <div className="flex flex-col gap-1">
        <label htmlFor="avatar-file" className="text-sm font-medium text-text-primary">
          Elegir una foto (JPEG, PNG o WebP)
        </label>
        <input
          id="avatar-file"
          type="file"
          accept={PHOTO_ACCEPT}
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0] ?? null;
            // Limpia el valor para que elegir de nuevo el mismo archivo (p. ej. tras Cancelar) dispare `change`.
            event.target.value = '';
            props.onChoose(file);
          }}
          className={`min-h-12 w-full min-w-0 text-sm text-text-primary file:mr-3 file:min-h-12 file:cursor-pointer file:rounded-full file:border-0 file:bg-midnight file:px-6 file:font-semibold file:text-white hover:file:bg-forest ${FOCUS_RING}`}
        />
      </div>
      {hasImage ? (
        <>
          <div
            role="img"
            aria-label="Vista previa circular del recorte de la foto de perfil"
            tabIndex={0}
            aria-describedby="avatar-crop-help"
            onKeyDown={props.onKeyDown}
            onPointerDown={props.onPointerDown}
            onPointerMove={props.onPointerMove}
            onPointerUp={props.onPointerUp}
            style={{ width: previewSize, maxWidth: '100%', aspectRatio: '1 / 1', touchAction: 'none' }}
            className={`overflow-hidden rounded-full border border-slate-300 bg-slate-100 ${FOCUS_RING}`}
          >
            <canvas ref={props.canvasRef} width={previewSize} height={previewSize} style={{ width: '100%', height: '100%' }} />
          </div>
          <p id="avatar-crop-help" className="text-sm text-text-muted">
            Flechas para mover, + y - para acercar o alejar; también puedes arrastrar la foto. Esc cancela.
          </p>
          <div className="flex flex-wrap gap-2">
            {props.onZoom === undefined ? null : (
              <>
                <button type="button" disabled={busy} className={OUTLINE_BUTTON} onClick={() => props.onZoom?.('+')}>
                  Acercar
                </button>
                <button type="button" disabled={busy} className={OUTLINE_BUTTON} onClick={() => props.onZoom?.('-')}>
                  Alejar
                </button>
              </>
            )}
            <button type="button" disabled={busy} className={PRIMARY_BUTTON} onClick={props.onConfirm}>
              {busy ? 'Guardando…' : 'Usar esta foto'}
            </button>
            <button type="button" disabled={busy} className={OUTLINE_BUTTON} onClick={props.onCancel}>
              Cancelar
            </button>
          </div>
        </>
      ) : null}
      {hasAvatar && confirming && props.onConfirmRemove !== undefined && props.onCancelRemove !== undefined ? (
        <RemoveConfirm busy={busy} onConfirm={props.onConfirmRemove} onCancel={props.onCancelRemove} />
      ) : hasAvatar ? (
        <div>
          <button type="button" disabled={busy} className={OUTLINE_BUTTON} onClick={props.onRemove}>
            Quitar foto
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Lienzo de salida de 512x512 sobre un `canvas` fuera de pantalla. */
function outputPort(bitmap: ImageBitmap): AvatarCanvasPort {
  const canvas = document.createElement('canvas');
  return {
    drawSquare(sx, sy, side, outputSize) {
      canvas.width = outputSize;
      canvas.height = outputSize;
      canvas.getContext('2d')?.drawImage(bitmap, sx, sy, side, side, 0, 0, outputSize, outputSize);
    },
    toBlob: (type, quality) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality)),
  };
}

export interface AdminAvatarEditorProps {
  readonly avatarVersion: number | null;
  /** Sube el recorte exportado; devuelve el texto del error o `null` si salió bien. */
  readonly upload: (blob: Blob) => Promise<string | null>;
  readonly remove: () => Promise<string | null>;
  /** Tras subir o quitar con éxito (relee el perfil y la cabecera). */
  readonly onChanged: () => Promise<void>;
}

/** Contenedor: sesión de recorte (imagen decodificada, zoom y centro), exportación 512x512 y subida o retirada inyectadas. */
export function AdminAvatarEditor({ avatarVersion, upload, remove: removeAvatar, onChanged }: AdminAvatarEditorProps): JSX.Element {
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [crop, setCrop] = useState<CropState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [restoreFocus, setRestoreFocus] = useState(false);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const size: ImageSize | null = bitmap === null ? null : { width: bitmap.width, height: bitmap.height };

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (bitmap === null || size === null || crop === null || context === null || context === undefined) return;
    const square = cropSquare(size, crop);
    context.clearRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
    context.drawImage(bitmap, square.sx, square.sy, square.side, square.side, 0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
  });
  useEffect(() => () => bitmap?.close(), [bitmap]);
  // 2.4.3: al cerrar el recortador los botones se desmontan; el foco vuelve al selector de archivo.
  useEffect(() => {
    if (!restoreFocus || busy) return;
    document.getElementById('avatar-file')?.focus();
    setRestoreFocus(false);
  }, [restoreFocus, busy]);

  const reset = useCallback((): void => {
    setBitmap(null);
    setCrop(null);
  }, []);
  const cancel = (): void => {
    reset();
    setStatus('Recorte cancelado.');
    setRestoreFocus(true);
  };
  const choose = async (file: File | null): Promise<void> => {
    setError(null);
    if (file === null) return reset();
    try {
      const decoded = await createImageBitmap(file, { imageOrientation: 'from-image' });
      setBitmap(decoded);
      setCrop(initialCrop({ width: decoded.width, height: decoded.height }));
    } catch {
      reset();
      setError(PHOTO_COPY.unreadable);
    }
  };
  const confirm = async (): Promise<void> => {
    if (bitmap === null || size === null || crop === null || busy) return;
    setBusy(true);
    setError(null);
    setStatus('Guardando…');
    try {
      const exported = await exportAvatar(outputPort(bitmap), cropSquare(size, crop));
      const failure = await upload(exported.blob);
      if (failure !== null) {
        setStatus('');
        setError(failure);
        return;
      }
      reset();
      await onChanged();
      setStatus(PHOTO_COPY.updated);
      setRestoreFocus(true);
    } catch (e) {
      setStatus('');
      setError(e instanceof AvatarExportError ? e.message : PHOTO_COPY.unreadable);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (): Promise<void> => {
    setConfirming(false);
    setBusy(true);
    setError(null);
    setStatus('Guardando…');
    try {
      const failure = await removeAvatar();
      if (failure !== null) {
        setStatus('');
        setError(failure);
        return;
      }
      await onChanged();
      setStatus(PHOTO_COPY.removed);
      setRestoreFocus(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AvatarCropperView
      hasAvatar={avatarVersion !== null}
      hasImage={bitmap !== null}
      busy={busy}
      error={error}
      previewSize={PREVIEW_SIZE}
      status={status}
      confirmingRemove={confirming}
      onZoom={(key) => {
        if (size === null || crop === null) return;
        setCrop(applyCropKey(size, crop, key));
      }}
      onChoose={(file) => void choose(file)}
      onKeyDown={(event) => {
        if (size === null || crop === null) return;
        const next = applyCropKey(size, crop, event.key);
        if (next !== crop) {
          event.preventDefault();
          setCrop(next);
        }
      }}
      onConfirm={() => void confirm()}
      onCancel={cancel}
      onRemove={() => setConfirming(true)}
      onConfirmRemove={() => void remove()}
      onCancelRemove={() => setConfirming(false)}
      onPointerDown={(event) => {
        drag.current = { x: event.clientX, y: event.clientY };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const last = drag.current;
        if (last === null || size === null || crop === null) return;
        setCrop(dragCrop(size, crop, event.clientX - last.x, event.clientY - last.y, event.currentTarget.getBoundingClientRect().width || PREVIEW_SIZE));
        drag.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      canvasRef={(element) => {
        canvas.current = element;
      }}
    />
  );
}
