/**
 * Encuadrador de la foto de perfil SIN recorte, de la mascota y de la cuenta (feature 021, Bloque N, `[GH:#148]`; REQ-PRF21-007, REQ-PRF21-008, REQ-PRF21-009, NFR-021-007): sustituye al recortador
 * (`AvatarCropper.tsx`, que queda sin uso en el flujo de avatar). La persona elige una foto, ve la imagen COMPLETA con un marco que indica el área visible, mueve el punto de encuadre (arrastre sobre la
 * vista previa circular, flechas de 5 % o dos deslizadores para quien no puede arrastrar) y confirma. El cliente reduce sin ampliar a <= 2048 px, reencoda y sube la imagen COMPLETA con su foco; una foto ya subida
 * se reencuadra con `PATCH .../focus` sin volver a subirla. Sin zoom ni recorte. Las vistas previas se dibujan en `canvas` (sin `blob:`, CSP de producción). Región `role="status"` siempre montada, objetivos de 44 px.
 *
 * @implements REQ-PRF21-007, REQ-PRF21-008, REQ-PRF21-009, NFR-021-007
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Button } from './Field.tsx';
import { RemoveConfirm } from './AvatarCropper.tsx';
import { REMOVE_AVATAR_COPY } from '../avatar-remove.ts';
import {
  AvatarExportError,
  AvatarTooHeavyError,
  CENTER_FOCUS,
  coverSource,
  exportFullImage,
  focusFromDrag,
  focusFromKey,
  isLargeEnough,
  overflowAxes,
  type AvatarFocusValue,
  type FullImageCanvasPort,
  type ImageSize,
} from '../avatar-framing.ts';
import { avatarImagePath } from '../view-model.ts';
import { createMediaApi, fetchImageBlob, MediaApiError } from '../media-api.ts';
import { avatarProblemMessage, PHOTO_ACCEPT } from '../media-view.ts';
import { userAvatarProblemMessage, UserAvatarApiError, type UserAvatarApi } from '../user-avatar-api.ts';
import { StatusBubble } from './StatusBubble.tsx';
import { useDebouncedValue } from '../use-debounced-value.ts';

const PREVIEW_SIZE = 256;
/** Retardo del anuncio del encuadre para no saturar al lector de pantalla. */
const ANNOUNCE_DEBOUNCE_MS = 400;
const FULL_MAX_WIDTH = 256;
const FULL_MAX_HEIGHT = 192;

/** Tamaño del lienzo de la imagen completa: cabe en 256 x 192 conservando la proporción. */
function fullCanvasSize(size: ImageSize): ImageSize {
  const scale = Math.min(FULL_MAX_WIDTH / size.width, FULL_MAX_HEIGHT / size.height, 1);
  return { width: Math.max(1, Math.round(size.width * scale)), height: Math.max(1, Math.round(size.height * scale)) };
}

export interface AvatarFramerViewProps {
  readonly hasAvatar: boolean;
  /** Hay una imagen en la sesión de encuadre (recién elegida o la actual para reencuadrar). */
  readonly hasImage: boolean;
  /** `reframe`: la imagen ya está subida; confirmar solo guarda el foco. */
  readonly mode: 'upload' | 'reframe';
  readonly busy: boolean;
  readonly error: string | null;
  readonly status?: string;
  readonly focus: AvatarFocusValue;
  readonly imageSize: ImageSize | null;
  readonly canReframe: boolean;
  readonly onChoose: (file: File | null) => void;
  readonly onFocusChange: (focus: AvatarFocusValue) => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  readonly onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  readonly onPointerMove: (event: PointerEvent<HTMLElement>) => void;
  readonly onPointerUp: (event: PointerEvent<HTMLElement>) => void;
  readonly onPointerCancel: (event: PointerEvent<HTMLElement>) => void;
  readonly onLostPointerCapture: (event: PointerEvent<HTMLElement>) => void;
  readonly onReframe: () => void;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
  readonly onRemove: () => void;
  readonly removeLabel?: string;
  readonly confirmingRemove?: boolean;
  readonly onConfirmRemove?: () => void;
  readonly onCancelRemove?: () => void;
  readonly previewCanvasRef: (element: HTMLCanvasElement | null) => void;
  readonly fullCanvasRef: (element: HTMLCanvasElement | null) => void;
}

const SLIDER_CLASS = 'h-11 w-full min-w-0 cursor-pointer accent-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60';

export function AvatarFramerView(props: AvatarFramerViewProps): JSX.Element {
  const { hasAvatar, hasImage, busy, error, imageSize, focus } = props;
  const axes = imageSize === null ? { x: false, y: false } : overflowAxes(imageSize);
  const fullSize = imageSize === null ? null : fullCanvasSize(imageSize);
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
      <p role="status" className="sr-only">
        {props.status ?? ''}
      </p>
      {error === null ? null : <StatusBubble variant="error">{error}</StatusBubble>}
      <div className="flex flex-col gap-1">
        <label htmlFor="avatar-file" className="text-sm font-medium text-slate-800">
          Elegir una foto (JPEG, PNG o WebP)
        </label>
        <input
          id="avatar-file"
          type="file"
          accept={PHOTO_ACCEPT}
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            // Limpia el valor para que volver a elegir el mismo archivo (p. ej. tras Cancelar) dispare `change` de nuevo.
            e.target.value = '';
            props.onChoose(file);
          }}
          className="w-full min-w-0 text-sm text-slate-800 file:mr-3 file:min-h-12 file:cursor-pointer file:rounded-full file:border-0 file:bg-midnight file:px-6 file:font-semibold file:text-white hover:file:bg-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
        />
      </div>
      {hasImage && imageSize !== null && fullSize !== null ? (
        <>
          <div className="grid min-w-0 gap-3 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start">
            <div
              role="group"
              aria-roledescription="selector de encuadre"
              aria-label="Vista previa circular de la foto de perfil con el encuadre elegido"
              tabIndex={0}
              aria-describedby="avatar-framing-help"
              data-testid="avatar-framing-preview"
              onKeyDown={props.onKeyDown}
              onPointerDown={props.onPointerDown}
              onPointerMove={props.onPointerMove}
              onPointerUp={props.onPointerUp}
              onPointerCancel={props.onPointerCancel}
              onLostPointerCapture={props.onLostPointerCapture}
              style={{ width: PREVIEW_SIZE, maxWidth: '100%', aspectRatio: '1 / 1', touchAction: 'none' }}
              className="overflow-hidden rounded-full border border-slate-200 bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
            >
              <canvas ref={props.previewCanvasRef} width={PREVIEW_SIZE} height={PREVIEW_SIZE} style={{ width: '100%', height: '100%' }} />
            </div>
            <div className="grid min-w-0 gap-1">
              <p className="text-sm font-medium text-slate-800">Foto completa</p>
              <canvas
                ref={props.fullCanvasRef}
                width={fullSize.width}
                height={fullSize.height}
                aria-hidden="true"
                data-testid="avatar-framing-full"
                style={{ width: fullSize.width, maxWidth: '100%', height: 'auto' }}
                className="rounded-lg border border-slate-200 bg-slate-100"
              />
              <p className="text-sm text-text-muted">El marco blanco marca la parte que se verá en el círculo.</p>
            </div>
          </div>
          <p id="avatar-framing-help" className="text-sm text-text-muted">
            {axes.x || axes.y
              ? 'Arrastra el círculo, usa las flechas o los deslizadores para elegir la parte que se verá en el círculo. Al pulsar la foto se verá completa.'
              : 'La foto es cuadrada: se verá completa en el círculo y no hace falta encuadrar.'}
          </p>
          <div className="grid min-w-0 gap-2">
            <label className="grid min-w-0 gap-1 text-sm font-medium text-slate-800">
              Mover a la izquierda o a la derecha
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={focus.x}
                disabled={busy || !axes.x}
                aria-valuetext={`${focus.x} por ciento`}
                onChange={(e) => props.onFocusChange({ x: Number(e.target.value), y: focus.y })}
                className={SLIDER_CLASS}
              />
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-medium text-slate-800">
              Mover hacia arriba o hacia abajo
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={focus.y}
                disabled={busy || !axes.y}
                aria-valuetext={`${focus.y} por ciento`}
                onChange={(e) => props.onFocusChange({ x: focus.x, y: Number(e.target.value) })}
                className={SLIDER_CLASS}
              />
            </label>
            {axes.x && !axes.y ? <p className="text-sm text-text-muted">La foto no se desplaza en vertical.</p> : null}
            {axes.y && !axes.x ? <p className="text-sm text-text-muted">La foto no se desplaza en horizontal.</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={props.onConfirm}>
              {busy ? 'Guardando…' : props.mode === 'reframe' ? 'Guardar encuadre' : 'Usar esta foto'}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={props.onCancel}>
              Cancelar
            </Button>
          </div>
        </>
      ) : null}
      {hasAvatar && !hasImage && props.canReframe ? (
        <div>
          <Button variant="secondary" disabled={busy} onClick={props.onReframe}>
            Cambiar encuadre
          </Button>
        </div>
      ) : null}
      {hasAvatar && props.confirmingRemove === true && props.onConfirmRemove !== undefined && props.onCancelRemove !== undefined ? (
        <RemoveConfirm busy={busy} onConfirm={props.onConfirmRemove} onCancel={props.onCancelRemove} />
      ) : hasAvatar ? (
        <div>
          <Button variant="secondary" disabled={busy} onClick={props.onRemove}>
            {props.removeLabel ?? 'Quitar foto'}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** Lienzo de salida fuera de pantalla: dibuja la imagen COMPLETA escalada (sin recorte). */
function outputPort(bitmap: ImageBitmap): FullImageCanvasPort {
  const canvas = document.createElement('canvas');
  return {
    drawScaled(width, height) {
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d')?.drawImage(bitmap, 0, 0, bitmap.width, bitmap.height, 0, 0, width, height);
    },
    toBlob: (type, quality) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality)),
  };
}

export interface AvatarEditorCoreProps {
  readonly avatarVersion: number | null;
  /** Foco guardado (`null` = centrado): punto de partida del reencuadre. */
  readonly avatarFocus: AvatarFocusValue | null;
  /** Sube la imagen COMPLETA reducida y reencodificada con su foco; rechaza con el error de su API. */
  readonly upload: (blob: Blob, focus: AvatarFocusValue) => Promise<unknown>;
  /** Guarda solo el foco de la foto ya subida (`PATCH .../focus`). */
  readonly reframe: (focus: AvatarFocusValue) => Promise<unknown>;
  /** Bytes de la foto vigente para reencuadrar (`GET` del proxy); `null` si no se pudo leer. */
  readonly loadCurrent: () => Promise<Blob | null>;
  readonly remove: () => Promise<void>;
  readonly onChanged: () => Promise<void>;
  readonly messageOf: (error: unknown) => string;
  readonly confirmRemove?: boolean;
}

type Session = { readonly bitmap: ImageBitmap; readonly mode: 'upload' | 'reframe' };

/** Contenedor: sesión de encuadre (imagen decodificada y foco), exportación y subida, reencuadre o retirada, inyectadas por quien lo usa. */
export function AvatarEditorCore({ avatarVersion, avatarFocus, upload, reframe, loadCurrent, remove: removeAvatar, onChanged, messageOf, confirmRemove = false }: AvatarEditorCoreProps): JSX.Element {
  const [confirming, setConfirming] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [focus, setFocus] = useState<AvatarFocusValue>(CENTER_FOCUS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [restoreFocus, setRestoreFocus] = useState(false);
  const preview = useRef<HTMLCanvasElement | null>(null);
  const full = useRef<HTMLCanvasElement | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  /** Verdadero solo tras mover el encuadre a mano: el anuncio no sale al cargar, reiniciar ni cancelar. */
  const pendingAnnounce = useRef(false);
  const settledFocus = useDebouncedValue(focus, ANNOUNCE_DEBOUNCE_MS);
  const bitmap = session?.bitmap ?? null;
  const size: ImageSize | null = bitmap === null ? null : { width: bitmap.width, height: bitmap.height };

  useEffect(() => {
    if (bitmap === null || size === null) return;
    const square = coverSource(size, focus);
    const context = preview.current?.getContext('2d');
    if (context !== null && context !== undefined) {
      context.clearRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
      context.drawImage(bitmap, square.sx, square.sy, square.side, square.side, 0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
    }
    const fullContext = full.current?.getContext('2d');
    if (fullContext !== null && fullContext !== undefined && full.current !== null) {
      const { width, height } = full.current;
      const k = width / size.width;
      fullContext.clearRect(0, 0, width, height);
      fullContext.drawImage(bitmap, 0, 0, size.width, size.height, 0, 0, width, height);
      // Marco del área visible: trazo oscuro bajo uno blanco para que se vea sobre cualquier foto (contraste 3:1).
      fullContext.lineWidth = 4;
      fullContext.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      fullContext.strokeRect(square.sx * k + 2, square.sy * k + 2, Math.max(0, square.side * k - 4), Math.max(0, square.side * k - 4));
      fullContext.lineWidth = 2;
      fullContext.strokeStyle = '#ffffff';
      fullContext.strokeRect(square.sx * k + 2, square.sy * k + 2, Math.max(0, square.side * k - 4), Math.max(0, square.side * k - 4));
    }
  });
  useEffect(() => () => bitmap?.close(), [bitmap]);
  // Anuncia el encuadre en la región viva cuando se asienta (debounce corto del módulo permitido, sin temporizadores propios).
  useEffect(() => {
    if (!pendingAnnounce.current || settledFocus !== focus) return;
    pendingAnnounce.current = false;
    setStatus(`Encuadre: ${Math.round(settledFocus.x)}% horizontal, ${Math.round(settledFocus.y)}% vertical`);
  }, [settledFocus, focus]);
  // 2.4.3: al cerrar el editor o quitar la foto los botones se desmontan; el foco vuelve al selector de archivo (o al título del panel, con tabindex -1).
  useEffect(() => {
    if (!restoreFocus || busy) return;
    const target = document.getElementById('avatar-file') ?? document.getElementById('avatar-title');
    if (target !== null && target.tabIndex < 0 && target.getAttribute('tabindex') === null) target.setAttribute('tabindex', '-1');
    target?.focus();
    setRestoreFocus(false);
  }, [restoreFocus, busy]);

  const moveFocus = (next: AvatarFocusValue): void => {
    pendingAnnounce.current = true;
    setFocus(next);
  };

  const reset = (): void => {
    pendingAnnounce.current = false;
    setSession(null);
    setFocus(CENTER_FOCUS);
  };
  const cancel = (): void => {
    const input = document.getElementById('avatar-file');
    if (input instanceof HTMLInputElement) input.value = '';
    reset();
    setStatus('');
    setRestoreFocus(true);
  };

  const decode = async (source: Blob): Promise<ImageBitmap | null> => {
    try {
      const decoded = await createImageBitmap(source, { imageOrientation: 'from-image' });
      if (!isLargeEnough({ width: decoded.width, height: decoded.height })) {
        decoded.close();
        setError('La foto es demasiado pequeña: usa una de al menos 64 × 64 píxeles.');
        return null;
      }
      return decoded;
    } catch {
      setError('No se pudo leer la imagen. Prueba con otra foto.');
      return null;
    }
  };

  const choose = async (file: File | null): Promise<void> => {
    setError(null);
    if (file === null) return reset();
    const decoded = await decode(file);
    if (decoded === null) return reset();
    setSession({ bitmap: decoded, mode: 'upload' });
    setFocus(CENTER_FOCUS);
  };

  const startReframe = async (): Promise<void> => {
    setError(null);
    setBusy(true);
    setStatus('Cargando la foto…');
    try {
      const blob = await loadCurrent();
      const decoded = blob === null ? null : await decode(blob);
      if (decoded === null) {
        setError((current) => current ?? 'No se pudo cargar la foto actual. Intenta de nuevo.');
        return;
      }
      setSession({ bitmap: decoded, mode: 'reframe' });
      setFocus(avatarFocus ?? CENTER_FOCUS);
    } finally {
      setStatus('');
      setBusy(false);
    }
  };

  const confirm = async (): Promise<void> => {
    if (session === null || size === null || busy) return;
    setBusy(true);
    setError(null);
    setStatus('Guardando…');
    try {
      if (session.mode === 'reframe') await reframe(focus);
      else await upload((await exportFullImage(outputPort(session.bitmap), size)).blob, focus);
      reset();
      await onChanged();
      setStatus(session.mode === 'reframe' ? 'Encuadre guardado' : 'Foto actualizada');
      setRestoreFocus(true);
    } catch (e) {
      setStatus('');
      setError(e instanceof AvatarExportError || e instanceof AvatarTooHeavyError ? e.message : messageOf(e));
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
      await removeAvatar();
      await onChanged();
      setStatus(confirmRemove ? REMOVE_AVATAR_COPY.done : 'Foto quitada');
      setRestoreFocus(true);
    } catch (e) {
      setStatus('');
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AvatarFramerView
      hasAvatar={avatarVersion !== null}
      hasImage={session !== null}
      mode={session?.mode ?? 'upload'}
      busy={busy}
      error={error}
      status={status}
      focus={focus}
      imageSize={size}
      canReframe
      onChoose={(file) => void choose(file)}
      onFocusChange={moveFocus}
      onKeyDown={(event) => {
        const next = focusFromKey(focus, event.key);
        if (next !== focus) {
          event.preventDefault();
          moveFocus(next);
        }
      }}
      onPointerDown={(event) => {
        drag.current = { x: event.clientX, y: event.clientY };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const last = drag.current;
        if (last === null || size === null) return;
        moveFocus(focusFromDrag(size, focus, event.clientX - last.x, event.clientY - last.y, event.currentTarget.getBoundingClientRect().width || PREVIEW_SIZE));
        drag.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onReframe={() => void startReframe()}
      onConfirm={() => void confirm()}
      onCancel={cancel}
      onRemove={() => (confirmRemove ? setConfirming(true) : void remove())}
      {...(confirmRemove ? { removeLabel: REMOVE_AVATAR_COPY.button, confirmingRemove: confirming, onConfirmRemove: () => void remove(), onCancelRemove: () => setConfirming(false) } : {})}
      previewCanvasRef={(element) => {
        preview.current = element;
      }}
      fullCanvasRef={(element) => {
        full.current = element;
      }}
    />
  );
}

/** Avatar de la mascota (`PUT/PATCH/DELETE /pets/{petId}/avatar`, imagen completa y foco). */
export function AvatarEditor({ petId, petName, avatarVersion, avatarFocus = null, onChanged }: {
  readonly petId: string;
  readonly petName: string;
  readonly avatarVersion: number | null;
  readonly avatarFocus?: AvatarFocusValue | null;
  readonly onChanged: () => Promise<void>;
}): JSX.Element {
  const api = useMemo(() => createMediaApi(), []);
  const path = avatarImagePath(petId, avatarVersion);
  return (
    <section aria-label={`Foto de perfil de ${petName}`} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="text-base font-semibold text-slate-900">Foto de perfil</h3>
      <AvatarEditorCore
        avatarVersion={avatarVersion}
        avatarFocus={avatarFocus}
        upload={(blob, focus) => api.putAvatar(petId, blob, focus)}
        reframe={(focus) => api.patchAvatarFocus(petId, focus)}
        loadCurrent={() => (path === null ? Promise.resolve(null) : fetchImageBlob(path))}
        remove={() => api.deleteAvatar(petId)}
        onChanged={onChanged}
        messageOf={(e) => avatarProblemMessage(e instanceof MediaApiError ? e.code : undefined)}
      />
    </section>
  );
}

/** Foto de perfil de la PROPIA cuenta (`PUT/PATCH/DELETE /account/avatar`, 011 + 021 N): sin id de usuario; el marco y el título los pone la página. */
export function UserAvatarEditor({ api, avatarVersion, avatarFocus = null, onChanged }: {
  readonly api: UserAvatarApi;
  readonly avatarVersion: number | null;
  readonly avatarFocus?: AvatarFocusValue | null;
  readonly onChanged: (version: number | null, focus: AvatarFocusValue | null) => Promise<void> | void;
}): JSX.Element {
  const latest = useRef<{ version: number | null; focus: AvatarFocusValue | null }>({ version: avatarVersion, focus: avatarFocus });
  const path = avatarVersion === null ? null : `/api/account/avatar?v=${avatarVersion}`;
  return (
    <AvatarEditorCore
      avatarVersion={avatarVersion}
      avatarFocus={avatarFocus}
      upload={async (blob, focus) => {
        const result = await api.put(blob, focus);
        latest.current = { version: result.avatarVersion, focus: result.avatarFocus ?? focus };
      }}
      reframe={async (focus) => {
        const result = await api.patchFocus(focus);
        latest.current = { version: result.avatarVersion, focus: result.avatarFocus ?? focus };
      }}
      loadCurrent={() => (path === null ? Promise.resolve(null) : fetchImageBlob(path))}
      remove={async () => {
        await api.remove();
        latest.current = { version: null, focus: null };
      }}
      onChanged={async () => {
        await onChanged(latest.current.version, latest.current.focus);
      }}
      messageOf={(e) => userAvatarProblemMessage(e instanceof UserAvatarApiError ? e.code : undefined)}
      confirmRemove
    />
  );
}
