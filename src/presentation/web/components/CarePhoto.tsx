/**
 * Foto opcional del cuidador como evidencia de una accion de cuidado (023, Bloque I, T3696, [GH:#112]; contrato `care-action-photo` 0.1.0 APPROVED; prototipo T3691; B4 de Neo):
 * - `CarePhotoPicker`: selector OPCIONAL del cuidador (camara directa y galeria), vista previa pequena (data: URI; la CSP no admite `blob:`), «Quitar foto» y aviso de retencion visible junto a la foto.
 * - `CarePhotoFailure`: si el registro funciono y la foto fallo, ofrece «Reintentar», «Marcar sin foto» o «Cancelar» (revierte el registro dentro de su ventana). Nunca marca hecha en silencio.
 * - `CarePhotoThumb`: miniatura de 80 px del dueno en el historial, ampliable en el `ImageLightbox` unico, con aviso de retencion.
 * Sin foto el flujo de siempre no cambia (REQ-FOT23-005). Mensajes por `StatusBubble` (catalogo cerrado). No se monta nada si la funcionalidad esta apagada (`CARE_PHOTO_UI_ENABLED`).
 *
 * @implements REQ-FOT23-001, REQ-FOT23-002, REQ-FOT23-003, REQ-FOT23-005, NFR-023-004
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { createCarePhotoApi, type CarePhotoApi, type CarePhotoMeta } from '../care-api.ts';
import { prepareCarePhoto } from '../care-photo-reduce.ts';
import { CARE_PHOTO_ACCEPT, CARE_PHOTO_UI_ENABLED, CARE_PHOTO_OWNER_NOTICE, CARE_PHOTO_TEXTS, CARE_PHOTO_VISIBILITY, isAcceptedPhotoType, photoSizeText, purgeDateText } from '../care-photo-view.ts';
import { Button } from './Field.tsx';
import { ImageLightbox } from './ImageLightbox.tsx';
import { StatusBubble } from './StatusBubble.tsx';

/**
 * Cliente de fotos de la pantalla: el inyectado (pruebas) manda; sin el, solo si el interruptor de la interfaz esta encendido (APAGADO por defecto) se crea el real; si no, `null` = no se pinta nada de foto.
 * `useMemo` por referencia estable (leccion del PR #101: nada de `create*Api()` como valor por defecto de un parametro).
 */
export function useCarePhotoApi(injected?: CarePhotoApi | null): CarePhotoApi | null {
  return useMemo(() => (injected !== undefined ? injected : CARE_PHOTO_UI_ENABLED ? createCarePhotoApi(undefined, '/api', prepareCarePhoto) : null), [injected]);
}

const PICK_CLASS = 'inline-flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-full border border-primary bg-white px-5 text-sm font-semibold text-primary shadow-sm hover:bg-meadow focus-within:ring-2 focus-within:ring-terracota focus-within:ring-offset-2';

/** Lee un archivo como `data:` URI para la vista previa (la CSP solo admite `self` y `data:` en `img-src`). */
function useDataUrl(file: File | null): string | null {
  const [url, setUrl] = useState<{ readonly file: File; readonly value: string } | null>(null);
  useEffect(() => {
    if (file === null) return undefined;
    let live = true;
    const reader = new FileReader();
    reader.onload = () => {
      if (live && typeof reader.result === 'string') setUrl({ file, value: reader.result });
    };
    reader.readAsDataURL(file);
    return () => {
      live = false;
    };
  }, [file]);
  return file !== null && url !== null && url.file === file ? url.value : null;
}

/** Selector opcional de foto: camara directa y galeria; tipo comprobado al elegir (el peso lo resuelve la reduccion del cliente y, al final, el servidor). */
export function CarePhotoPicker({ idPrefix, file, onFile, retention, disabled = false }: {
  readonly idPrefix: string;
  readonly file: File | null;
  readonly onFile: (file: File | null) => void;
  /** Aviso de retencion visible junto a la foto (cuenta o enlace). */
  readonly retention: string;
  readonly disabled?: boolean;
}): JSX.Element {
  const [error, setError] = useState<string | null>(null);
  const preview = useDataUrl(file);
  const helpId = `${idPrefix}-photo-help`;
  const cameraRef = useRef<HTMLInputElement>(null);
  const choose = (picked: File | undefined): void => {
    if (picked === undefined) return;
    if (!isAcceptedPhotoType(picked.type)) {
      setError(CARE_PHOTO_TEXTS.unsupported);
      return;
    }
    setError(null);
    onFile(picked);
  };
  return (
    <fieldset className="grid min-w-0 gap-2 rounded-xl border border-border-strong p-3" disabled={disabled}>
      <legend className="px-1 text-sm font-semibold text-slate-900">
        {CARE_PHOTO_TEXTS.legend} <span className="font-normal text-slate-700">{CARE_PHOTO_TEXTS.optional}</span>
      </legend>
      {file === null ? (
        <>
          <p id={helpId} className="text-sm text-slate-800">{CARE_PHOTO_TEXTS.help}</p>
          <div className="grid gap-2 sm:flex">
            <label className={PICK_CLASS}>
              <span>{CARE_PHOTO_TEXTS.camera}</span>
              <input ref={cameraRef} id={`${idPrefix}-photo-camera`} type="file" accept={CARE_PHOTO_ACCEPT} capture="environment" aria-describedby={helpId} className="sr-only" onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            <label className={PICK_CLASS}>
              <span>{CARE_PHOTO_TEXTS.gallery}</span>
              <input id={`${idPrefix}-photo-gallery`} type="file" accept={CARE_PHOTO_ACCEPT} aria-describedby={helpId} className="sr-only" onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
          </div>
        </>
      ) : (
        <div className="grid gap-2">
          <div className="flex min-w-0 items-center gap-3">
            {preview === null ? null : <img src={preview} alt={CARE_PHOTO_TEXTS.previewAlt} width={80} height={80} className="h-20 w-20 shrink-0 rounded-xl border border-border-strong object-cover" />}
            <p className="min-w-0 break-words text-sm text-slate-900">{`${file.name} · ${photoSizeText(file.size)}`}</p>
          </div>
          <div>
            <Button variant="secondary" ariaLabel={`${CARE_PHOTO_TEXTS.remove} ${file.name}`} onClick={() => { setError(null); onFile(null); }}>{CARE_PHOTO_TEXTS.remove}</Button>
          </div>
          <p className="text-sm text-slate-800">{CARE_PHOTO_VISIBILITY} {retention}</p>
        </div>
      )}
      <StatusBubble variant="error">{error}</StatusBubble>
    </fieldset>
  );
}

/** La tarea ya esta registrada y la foto fallo: reintentar, marcar sin foto o cancelar (revierte el registro). */
export function CarePhotoFailure({ idPrefix, text, busy, canCancel, onRetry, onSkip, onCancel }: {
  readonly idPrefix: string;
  readonly text: string;
  readonly busy: boolean;
  readonly canCancel: boolean;
  readonly onRetry: () => void;
  readonly onSkip: () => void;
  readonly onCancel: () => void;
}): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus(); // WCAG 2.4.3: tras el error el foco va al aviso
  }, []);
  return (
    <div ref={ref} id={`${idPrefix}-photo-failure`} tabIndex={-1} className="grid gap-2 focus:outline-none">
      <StatusBubble variant="warning">
        <span className="block font-semibold">{CARE_PHOTO_TEXTS.failedTitle}</span>
        <span className="block">{text}</span>
      </StatusBubble>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} onClick={onRetry}>{CARE_PHOTO_TEXTS.retry}</Button>
        <Button variant="secondary" disabled={busy} onClick={onSkip}>{CARE_PHOTO_TEXTS.markWithoutPhoto}</Button>
        {canCancel ? <Button variant="secondary" disabled={busy} onClick={onCancel}>{CARE_PHOTO_TEXTS.cancelAction}</Button> : null}
      </div>
    </div>
  );
}

/** Miniatura de 80 px de la foto del cuidador en el historial del dueno; amplia en el `ImageLightbox` con URL firmada fresca. Aviso de retencion junto a la foto. */
export function CarePhotoThumb({ api, meta, title }: { readonly api: CarePhotoApi; readonly meta: CarePhotoMeta; readonly title: string }): JSX.Element {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    api.readUrl(meta.actionId).then(
      (value) => {
        if (live) setUrl(value);
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [api, meta.actionId]);
  const date = purgeDateText(meta.purgeAfter);
  return (
    <div className="flex min-w-0 items-start gap-3">
      {failed ? null : (
        <ImageLightbox
          idPrefix={`care-photo-${meta.actionId}`}
          title={`${CARE_PHOTO_TEXTS.ownerLightboxTitle}: ${title}`}
          alt={`${CARE_PHOTO_TEXTS.ownerAlt}: ${title}`}
          src={url}
          resolve={() => api.readUrl(meta.actionId)}
          caption={date === '' ? '' : CARE_PHOTO_OWNER_NOTICE(date)}
          renderTrigger={({ ref, open }) => (
            <button ref={ref} type="button" onClick={open} aria-label={`${CARE_PHOTO_TEXTS.ownerOpen}: ${title}`} className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-border-strong bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2">
              {url === null ? null : <img src={url} alt="" width={80} height={80} className="h-20 w-20 object-cover" />}
            </button>
          )}
        />
      )}
      {date === '' ? null : <p className="min-w-0 break-words text-sm text-slate-800">{CARE_PHOTO_OWNER_NOTICE(date)} {CARE_PHOTO_VISIBILITY}</p>}
    </div>
  );
}
