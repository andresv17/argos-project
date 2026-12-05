/**
 * Foto de referencia del hogar y nota de la foto de referencia de la mascota (feature 006, T878; REQ-ESC6-001, REQ-ESC6-002, D6-07 = A). La foto del hogar se sube
 * (reexportada por `canvas`, sin EXIF ni GPS), se reemplaza y se quita con confirmación; se muestra por la ruta propia del servidor (302 firmada), sin URL firmadas
 * en el DOM. La foto de referencia de cada mascota es su avatar: aquí solo se explica, no hay otro selector. `HouseholdPhotoView` es presentacional;
 * `HouseholdPhoto` es el contenedor.
 *
 * Feature 011 (T1539, D11-10 = C): la carga inicial solo muestra el indicador «Ya hay una foto del hogar guardada» y «Ver foto» (la presencia se comprueba sin
 * descargar el objeto); «Ver foto» carga bajo demanda una miniatura de máx. `THUMBNAIL_MAX_PX` generada con canvas; «Ampliar» abre la foto completa en el `ImageLightbox` único (017, T2352), por la ruta propia.
 *
 * 021 (ajuste de Neo 2026-12-05): en desarrollo (almacén en memoria) la foto puede haber desaparecido tras reiniciar; entonces no se muestra «Ya hay una foto guardada» ni «Ver foto» sino «Aún no hay foto cargada». La lectura real fallida conserva su mensaje claro.
 *
 * @implements REQ-ESC6-001, REQ-ESC6-002, REQ-HOG11-003, EDGE-ESC6-012, EDGE-ESC6-013, SC-ESC6-002, SC-ESC6-004, SC-ESC6-019, SC-011-041, SC-011-042, SC-011-043, SC-011-044
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { createSceneApi, SceneApiError } from '../scene-api.ts';
import { PHOTO_ACCEPT } from '../media-view.ts';
import { browserPhotoPort, PhotoReexportError, reexportPhoto } from '../photo-reexport.ts';
import { THUMBNAIL_MAX_PX } from '../photo-thumbnail.ts';
import { householdThumbFailureMessage, householdThumbSrc, isDevEnvironment, probeHouseholdPhoto } from '../household-photo-thumb.ts';
import { sceneProblemMessage } from '../scene-view.ts';
import { shouldFocusAfterThumbLoad, useDialogFocus } from '../dialog-focus.ts';
import { lightboxAlt, lightboxTriggerLabel } from '../image-lightbox.ts';
import { Button } from './Field.tsx';
import { ImageLightbox } from './ImageLightbox.tsx';
import { StatusBubble } from './StatusBubble.tsx';

export interface HouseholdPhotoViewProps {
  readonly idPrefix: string;
  /** `CHECKING`: aún no se sabe si hay foto (se comprueba por la API sin descargar el objeto). `LOST` (solo desarrollo, almacén en memoria): la API dice que hay foto pero el objeto ya no existe tras reiniciar; se trata como «aún no hay foto cargada». */
  readonly photoState: 'CHECKING' | 'PRESENT' | 'ABSENT' | 'LOST';
  /** Ruta propia de la foto completa: solo la usa el `ImageLightbox` al ampliar. */
  readonly photoSrc: string;
  readonly thumbState: 'IDLE' | 'LOADING' | 'READY';
  /** Miniatura (`data:` URI local) o, si el navegador no pudo generarla, la ruta propia acotada por CSS al tope. */
  readonly thumbSrc: string | null;
  /** @deprecated 017 (T2352): «Ampliar» abre el `ImageLightbox`; ya no hay imagen en línea ni estado ampliado. Se ignora (se conserva opcional para no romper pruebas de fixtures previas). */
  readonly enlarged?: boolean;
  readonly canUpload: boolean;
  readonly chosenName: string | null;
  readonly uploading: boolean;
  readonly confirmDelete: boolean;
  readonly error: string | null;
  /** @deprecated 017 (T2352): la carga fallida de la foto completa la resuelve el `ImageLightbox` (reintento y mensaje). Se ignora. */
  readonly onPhotoError?: () => void;
  readonly onShowPhoto: () => void;
  /** 020 (T2714): la miniatura es un `<img>` por la ruta propia; si no carga, la vista lo notifica. */
  readonly onThumbError?: () => void;
  /** @deprecated 017 (T2352): se ignora; ver `enlarged`. */
  readonly onToggleEnlarge?: () => void;
  readonly onChoose: (file: File | null) => void;
  readonly onUpload: () => void;
  readonly onAskDelete: () => void;
  readonly onConfirmDelete: () => void;
  readonly onCancelDelete: () => void;
  /** 3 bajo el h2 de «Mis mascotas», 5 dentro de la tarjeta del hogar (h3) (H-S1). */
  readonly headingLevel?: 3 | 5;
}

const FIELD = 'min-h-12 w-full min-w-0 rounded-xl border border-border-strong bg-white px-3 py-2 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';

export function HouseholdPhotoView({ idPrefix, photoState, photoSrc, thumbState, thumbSrc, canUpload, chosenName, uploading, confirmDelete, error, onShowPhoto, onThumbError, onChoose, onUpload, onAskDelete, onConfirmDelete, onCancelDelete, headingLevel = 3 }: HouseholdPhotoViewProps): JSX.Element {
  const titleId = `${idPrefix}-photo-title`;
  const fileId = `${idPrefix}-photo-file`;
  const dialogId = `${idPrefix}-photo-delete`;
  const present = photoState === 'PRESENT';
  const Title = `h${headingLevel}` as 'h3' | 'h5';
  const { dialogRef, triggerRef, fallbackRef } = useDialogFocus(confirmDelete);
  const thumbActionsRef = useRef<HTMLDivElement>(null);
  const prevThumb = useRef(thumbState);
  useEffect(() => {
    if (shouldFocusAfterThumbLoad(prevThumb.current, thumbState)) thumbActionsRef.current?.querySelector('button')?.focus();
    prevThumb.current = thumbState;
  }, [thumbState]);
  return (
    <section aria-labelledby={titleId} className="grid min-w-0 max-w-full gap-3 rounded-2xl border border-slate-300 bg-white p-4">
      <Title id={titleId} ref={fallbackRef} tabIndex={-1} className="text-base font-semibold text-slate-900">
        Foto del Hogar
      </Title>
      <p className="max-w-prose text-sm text-slate-900">Es opcional: sirve de referencia para dibujar la escena. No subas fotos donde aparezca alguien, en especial menores.</p>
      {error === null ? null : (
        <StatusBubble variant="error">
          {error}
        </StatusBubble>
      )}
      {present ? (
        <div className="grid min-w-0 gap-2">
          <p className="text-sm font-semibold text-slate-900">Ya hay una foto guardada</p>
          {thumbState === 'READY' && thumbSrc !== null ? (
            <img src={thumbSrc} alt="Miniatura de la foto del hogar" decoding="async" onError={onThumbError} style={{ maxWidth: `${THUMBNAIL_MAX_PX}px`, maxHeight: `${THUMBNAIL_MAX_PX}px` }} className="h-auto w-auto rounded-xl border border-slate-200 object-contain" />
          ) : null}
          <p role="status" className="sr-only">
            {thumbState === 'READY' ? 'Miniatura cargada' : ''}
          </p>
          <div ref={thumbActionsRef} className="flex flex-wrap gap-2">
            {thumbState === 'IDLE' ? <Button variant="secondary" onClick={onShowPhoto}>Ver foto</Button> : null}
            {thumbState === 'LOADING' ? <Button variant="secondary" disabled>Cargando…</Button> : null}
            {thumbState === 'READY' ? (
              <ImageLightbox
                idPrefix={`${idPrefix}-photo-lightbox`}
                title={lightboxAlt('HOUSEHOLD', {})}
                alt={lightboxAlt('HOUSEHOLD', {})}
                src={photoSrc}
                fallbackRef={fallbackRef}
                renderTrigger={({ ref, open }) => (
                  <Button ref={ref} variant="secondary" onClick={open}>
                    {lightboxTriggerLabel('HOUSEHOLD', {})}
                  </Button>
                )}
              />
            ) : null}
          </div>
        </div>
      ) : photoState === 'ABSENT' ? (
        <p className="text-sm font-semibold text-slate-900">Aún no hay foto.</p>
      ) : photoState === 'LOST' ? (
        <div className="grid gap-1">
          <p className="text-sm font-semibold text-slate-900">Aún no hay foto cargada.</p>
          <p className="text-sm text-slate-800">La que subiste antes ya no está en el almacenamiento de desarrollo. Sube una nueva.</p>
        </div>
      ) : null}
      {!canUpload ? (
        <p className="text-sm text-slate-800">Solo el propietario o un administrador puede cambiar la foto.</p>
      ) : confirmDelete ? (
        <div ref={dialogRef} tabIndex={-1} role="alertdialog" aria-labelledby={dialogId} className="rounded-2xl border-2 border-danger bg-red-50 p-4">
          <p id={dialogId} className="text-sm text-red-900">
            ¿Quitar la foto? Se borra de inmediato y la imagen de la escena queda desactualizada, con 1 cambio pendiente.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="danger" disabled={uploading} onClick={onConfirmDelete}>
              Sí, quitar
            </Button>
            <Button variant="secondary" onClick={onCancelDelete}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <div ref={triggerRef} className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <label htmlFor={fileId} className="text-sm font-medium text-slate-800">
              Elegir foto
            </label>
            <input id={fileId} type="file" accept={PHOTO_ACCEPT} disabled={uploading} onChange={(e) => onChoose(e.target.files?.[0] ?? null)} className={FIELD} />
          </div>
          <Button disabled={uploading || chosenName === null} onClick={onUpload}>
            {uploading ? 'Subiendo…' : present ? 'Reemplazar foto' : 'Subir foto'}
          </Button>
          {present ? (
            <Button variant="secondary" disabled={uploading} onClick={onAskDelete}>
              Quitar foto
            </Button>
          ) : null}
        </div>
      )}
    </section>
  );
}

/** Contenedor: sube (reexportada por canvas), reemplaza y quita la foto del hogar y relee la escena (el cambio deja la imagen desactualizada). */
export function HouseholdPhoto({ householdId, idPrefix, canUpload, reload, headingLevel }: { readonly householdId: string; readonly idPrefix: string; readonly canUpload: boolean; readonly reload: () => Promise<void>; readonly headingLevel?: 3 | 5 }): JSX.Element {
  const api = useMemo(() => createSceneApi(), []);
  const [photoState, setPhotoState] = useState<'CHECKING' | 'PRESENT' | 'ABSENT' | 'LOST'>('CHECKING');
  const [tag, setTag] = useState<string | null>(null);
  const [thumbState, setThumbState] = useState<'IDLE' | 'LOADING' | 'READY'>('IDLE');
  const [thumbSrc, setThumbSrc] = useState<string | null>(null);
  const [chosen, setChosen] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fail = (e: unknown): void => setError(e instanceof PhotoReexportError ? e.message : sceneProblemMessage(e instanceof SceneApiError ? e.code : 'ERR-INTERNAL-UNEXPECTED', e instanceof SceneApiError ? e.retryAfterSeconds : undefined));

  const dropThumb = (): void => {
    setThumbSrc(null);
    setThumbState('IDLE');
  };
  useEffect(() => {
    let live = true;
    api.householdPhotoExists(householdId).then(
      async (exists) => {
        if (!live) return;
        setPhotoState(exists ? 'PRESENT' : 'ABSENT');
        // 021 (ajuste de Neo 2026-12-05): solo en desarrollo el almacén de medios es en memoria y se vacía al reiniciar; si el objeto ya no existe no se ofrece «Ver foto» como si estuviera.
        if (exists && isDevEnvironment() && (await probeHouseholdPhoto(householdThumbSrc(householdId, null))) === 'GONE' && live) setPhotoState('LOST');
      },
      (e: unknown) => {
        if (!live) return;
        setPhotoState('ABSENT');
        fail(e);
      },
    );
    return () => {
      live = false;
    };
  }, [api, householdId]);
  const showPhoto = (): void => {
    // 020 (T2714, REQ-UXM20-003): sin `fetch` del objeto (la CSP de producción bloquea el salto a `<bucket>.storage.googleapis.com` en `connect-src`); la miniatura es un `<img>` por la ruta propia.
    setError(null);
    setThumbSrc(householdThumbSrc(householdId, tag));
    setThumbState('READY');
  };
  const thumbFailed = (): void => {
    dropThumb();
    const devMessage = householdThumbFailureMessage(isDevEnvironment());
    if (devMessage !== null) {
      setError(devMessage);
      setPhotoState('LOST');
    } else fail(new SceneApiError('ERR-INTERNAL-UNEXPECTED', 0));
  };

  const upload = async (): Promise<void> => {
    if (chosen === null || uploading) return;
    setUploading(true);
    setError(null);
    try {
      const payload = await reexportPhoto(chosen, browserPhotoPort());
      const saved = await api.putHouseholdPhoto(householdId, payload.blob);
      dropThumb();
      setTag(saved.tag);
      setPhotoState('PRESENT');
      setChosen(null);
      await reload();
    } catch (e) {
      fail(e);
    } finally {
      setUploading(false);
    }
  };
  const remove = async (): Promise<void> => {
    setConfirmDelete(false);
    setUploading(true);
    setError(null);
    try {
      await api.deleteHouseholdPhoto(householdId);
      dropThumb();
      setTag(null);
      setPhotoState('ABSENT');
      await reload();
    } catch (e) {
      fail(e);
    } finally {
      setUploading(false);
    }
  };
  return (
    <HouseholdPhotoView
      idPrefix={idPrefix}
      photoState={photoState}
      photoSrc={householdThumbSrc(householdId, tag)}
      thumbState={thumbState}
      thumbSrc={thumbSrc}
      canUpload={canUpload}
      chosenName={chosen === null ? null : chosen.name}
      uploading={uploading}
      confirmDelete={confirmDelete}
      error={error}
      onShowPhoto={showPhoto}
      onThumbError={thumbFailed}
      onChoose={setChosen}
      onUpload={() => void upload()}
      onAskDelete={() => setConfirmDelete(true)}
      onConfirmDelete={() => void remove()}
      onCancelDelete={() => setConfirmDelete(false)}
      {...(headingLevel === undefined ? {} : { headingLevel })}
    />
  );
}

/** Nota bajo el editor del avatar: la foto de referencia de la mascota en la escena es su avatar (D6-07 = A); sin avatar se dibuja por especie, raza y sexo (REQ-ESC6-009). */
export function PetReferenceNote({ hasAvatar }: { readonly hasAvatar: boolean }): JSX.Element {
  return (
    <p className="rounded-xl border border-slate-300 bg-meadow px-3 py-2 text-sm text-slate-900">
      {hasAvatar
        ? 'Este avatar es la foto de referencia de tu mascota en la escena, solo si consientes el envío de fotos. Cámbialo o quítalo aquí arriba.'
        : 'Esta mascota no tiene avatar: en la escena se dibuja por especie, raza y sexo. Si añades un avatar, será su foto de referencia.'}
    </p>
  );
}
