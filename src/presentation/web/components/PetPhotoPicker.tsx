/**
 * Selector opcional de foto al CREAR una mascota (022, T3223, [GH:#154]; REQ-FOT22-001, REQ-FOT22-002; diseno aprobado: claude/sati-022-T3221-selector.md). Reutiliza `AvatarEditorCore`
 * (recorte 512x512, validaciones y saneo del flujo de avatar) con un `upload` que RETIENE el blob en memoria: no se sube nada aqui; `PetsPage` lo envia tras crear (AD-22-02).
 * Estados: vacio (selector + recorte) -> seleccionada (resumen con «Cambiar foto» y «Quitar foto», sin confirmacion porque aun no hay nada guardado).
 *
 * @implements REQ-FOT22-001, REQ-FOT22-002
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AvatarEditorCore } from './AvatarCropper.tsx';
import { Button } from './Field.tsx';
import { formatBytes } from '../media-view.ts';
import { PHOTO_LIMITS_HELP } from '../pet-photo-create.ts';

export interface PetPhotoPickerViewProps {
  readonly idPrefix: string;
  readonly photo: { readonly name: string; readonly size: number } | null;
  readonly status?: string;
  readonly onChange: () => void;
  readonly onRemove: () => void;
  /** Vista previa de la foto retenida (lienzo; no se usan URL `blob:` por la CSP). */
  readonly previewRef?: (element: HTMLCanvasElement | null) => void;
  /** Selector y recorte (`AvatarEditorCore`), visibles mientras no hay foto retenida. */
  readonly children?: ReactNode;
}

export function PetPhotoPickerView({ idPrefix, photo, status = '', onChange, onRemove, previewRef, children }: PetPhotoPickerViewProps): JSX.Element {
  return (
    <fieldset className="grid min-w-0 gap-2">
      <legend className="mb-1 text-sm font-semibold text-slate-800">Foto de perfil (opcional)</legend>
      <p role="status" className="sr-only">
        {status}
      </p>
      {photo === null ? (
        <>
          <p id={`${idPrefix}-help`} className="text-sm text-text-muted">
            {PHOTO_LIMITS_HELP}
          </p>
          {children}
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-4">
          <div role="img" aria-label={`Vista previa de la foto elegida para la mascota: ${photo.name}`} className="h-24 w-24 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-slate-100">
            <canvas ref={previewRef} width={96} height={96} style={{ width: '100%', height: '100%' }} />
          </div>
          <div className="grid min-w-0 gap-2">
            <p className="text-sm font-semibold text-slate-800 [overflow-wrap:anywhere]">{`${photo.name} · ${formatBytes(photo.size)}`}</p>
            <p className="text-sm text-text-muted">Se guardará al crear la mascota.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={onChange}>
                Cambiar foto
              </Button>
              <Button variant="secondary" onClick={onRemove}>
                Quitar foto
              </Button>
            </div>
          </div>
        </div>
      )}
    </fieldset>
  );
}

interface Retained {
  readonly blob: Blob;
  readonly name: string;
}

/** Contenedor: retiene el blob recortado y lo entrega a quien monta el formulario con `onPhoto` (`null` al quitar o cambiar). */
export function PetPhotoPicker({ idPrefix, onPhoto }: { readonly idPrefix: string; readonly onPhoto: (photo: Blob | null) => void }): JSX.Element {
  const [photo, setPhoto] = useState<Retained | null>(null);
  const [status, setStatus] = useState('');
  const chosenName = useRef('foto');
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const retain = useCallback(
    async (blob: Blob): Promise<void> => {
      setPhoto({ blob, name: chosenName.current });
      setStatus(`Foto lista: ${chosenName.current}. Se guardará al crear la mascota.`);
      onPhoto(blob);
    },
    [onPhoto],
  );
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (photo === null || context === null || context === undefined || typeof createImageBitmap !== 'function') return;
    let cancelled = false;
    void createImageBitmap(photo.blob)
      .then((bitmap) => {
        if (!cancelled) context.drawImage(bitmap, 0, 0, 96, 96);
        bitmap.close();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [photo]);
  // 2.4.3: al quitar o cambiar, el resumen se desmonta y el foco vuelve al selector de archivo.
  const [refocus, setRefocus] = useState(false);
  useEffect(() => {
    if (!refocus || photo !== null) return;
    document.getElementById(`${idPrefix}-file`)?.focus();
    setRefocus(false);
  }, [refocus, photo, idPrefix]);
  const drop = (message: string): void => {
    setPhoto(null);
    setStatus(message);
    onPhoto(null);
    setRefocus(true);
  };
  return (
    <PetPhotoPickerView
      idPrefix={idPrefix}
      photo={photo === null ? null : { name: photo.name, size: photo.blob.size }}
      status={status}
      onChange={() => drop('')}
      onRemove={() => drop('Foto quitada')}
      previewRef={(element) => {
        canvas.current = element;
      }}
    >
      <AvatarEditorCore
        avatarVersion={null}
        upload={retain}
        remove={async () => undefined}
        onChanged={async () => undefined}
        messageOf={() => 'No se pudo preparar la foto. Prueba con otra.'}
        validateBeforeCrop
        idPrefix={idPrefix}
        onFileAccepted={(file) => {
          chosenName.current = file.name;
        }}
      />
    </PetPhotoPickerView>
  );
}
