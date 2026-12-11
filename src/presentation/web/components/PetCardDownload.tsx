/**
 * Carné digital descargable de la mascota (Feature 023, Bloque H, `[GH:#103]`; T3673; REQ-CAR23-001, REQ-CAR23-002, REQ-CAR23-005, EDGE-023-010; prototipo aprobado en T3671). Bloque de la ficha con vista previa del PNG,
 * interruptores de microchip (apagado) y fecha de nacimiento (encendido), «Descargar PNG» y «Compartir» (Web Share; oculto si el navegador no lo ofrece) y «Ver a tamaño completo» para pantallas de 320 px.
 *
 * El PNG se genera por adelantado (no en el clic) para que Web Share conserve el gesto del usuario. QR-1: con `qrSvg` (solo justo tras activar o regenerar la tarjeta de emergencia, cuando el cliente conoce el SVG) el
 * carné incluye el QR; sin él sale sin QR y con una nota breve. Mascota fallecida: «En memoria» y nunca QR. Sin teléfono ni datos del dueño. Quién lo monta decide el acceso (permisos existentes de la ficha).
 *
 * @implements REQ-CAR23-001, REQ-CAR23-002, REQ-CAR23-005, EDGE-023-010
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { avatarFocusOf, avatarVersionOf, isDeceased, type ComputedAge, type PetProfile } from '../view-model.ts';
import { downloadBlobAs } from '../emergency-view.ts';
import { buildPetCardModel, PET_CARD_TEXTS, petCardInputFromProfile, type PetCardModel } from '../pet-card-view.ts';
import { canSharePng, loadPetCardPhoto, renderPetCardPng, sharePetCard, type PetCardPhoto, type PetCardPng } from '../pet-card-render.ts';
import { Button } from './Field.tsx';
import { ImageLightbox } from './ImageLightbox.tsx';

export const PET_CARD_UI = {
  title: 'Carné digital',
  intro: 'Una imagen con los datos básicos de tu mascota para guardarla o enviarla. No incluye tu teléfono ni tus datos.',
  includeMicrochip: 'Incluir el microchip',
  includeBirthDate: 'Incluir la fecha de nacimiento',
  download: 'Descargar PNG',
  share: 'Compartir',
  preparing: 'Preparando imagen…',
  preparingNote: 'Estamos dibujando el carné. Un momento.',
  retry: 'Reintentar',
  fullSize: 'Ver a tamaño completo',
  noShare: 'Tu navegador no permite compartir directo. Descarga la imagen y envíala desde tu galería.',
  failed: 'No pudimos preparar la imagen del carné. Inténtalo de nuevo; si sigue fallando, recarga la página.',
  shared: 'Carné compartido.',
  cancelled: 'Cancelaste el envío. No se compartió nada.',
  photoFailed: 'No pudimos cargar la foto de tu mascota. El carné se dibuja con su inicial. Reintenta para volver a pedir la foto antes de descargarlo.',
  retryPhoto: 'Reintentar foto',
  shareFailed: 'No pudimos compartir el carné. Descárgalo y envíalo desde tu galería.',
  cardOffNote: 'La tarjeta de emergencia está desactivada. Los carnés que descargaste antes conservan el código QR, pero dejará de funcionar al desactivarse.',
  memorialNote: 'En memoria: el carné no incluye el código QR de emergencia.',
  downloaded: (fileName: string): string => `Listo: guardamos «${fileName}» en tu dispositivo.`,
} as const;

type Notice = { readonly kind: 'ok' | 'info' | 'err'; readonly text: string } | null;

export function PetCardDownload({ profile, age, qrSvg = null, qrCardOff = false }: { readonly profile: PetProfile; readonly age: ComputedAge | null; readonly qrSvg?: string | null; /** M-02 (Neo): tarjeta de emergencia desactivada; avisa que los PNG ya descargados conservan un QR que ya no funciona. */ readonly qrCardOff?: boolean }): JSX.Element {
  const hasChip = typeof profile.microchipId === 'string' && profile.microchipId.trim() !== '';
  const [includeChip, setIncludeChip] = useState(false);
  const [includeBirth, setIncludeBirth] = useState(true);
  const [photo, setPhoto] = useState<{ readonly key: string; readonly asset: PetCardPhoto | null; readonly failed: boolean } | null>(null);
  const [rendered, setRendered] = useState<{ readonly model: PetCardModel; readonly asset: PetCardPhoto | null; readonly result: PetCardPng } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [photoAttempt, setPhotoAttempt] = useState(0);
  const [notice, setNotice] = useState<Notice>(null);
  // Sin `key` por mascota (el carné es un único slot): al cambiar de mascota los interruptores vuelven a su valor por defecto (microchip apagado, D-H-04) y se limpia el aviso.
  const [forPet, setForPet] = useState(profile.id);
  if (forPet !== profile.id) {
    setForPet(profile.id);
    setIncludeChip(false);
    setIncludeBirth(true);
    setNotice(null);
  }
  const [sharing, setSharing] = useState(false);
  const sharingRef = useRef(false);
  const canShare = useMemo(() => canSharePng(), []);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const avatarVersion = avatarVersionOf(profile);
  const focus = avatarFocusOf(profile);
  const photoKey = `${profile.id}:${avatarVersion ?? 'none'}:${photoAttempt}`;
  const deceased = isDeceased(profile);

  useEffect(() => {
    let alive = true;
    void loadPetCardPhoto(profile.id, avatarVersion, focus).then((loaded) => {
      if (alive) setPhoto({ key: photoKey, asset: loaded.kind === 'ok' ? loaded.photo : null, failed: loaded.kind === 'failed' });
    });
    return () => {
      alive = false;
    };
    // `focus` es un objeto nuevo por render; la clave de la foto (mascota + versión + reintento) es la identidad real.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoKey]);

  const model = useMemo(
    () => buildPetCardModel(petCardInputFromProfile(profile, age, { includeMicrochip: includeChip && hasChip, includeBirthDate: includeBirth, qrSvg })),
    [profile, age, includeChip, includeBirth, hasChip, qrSvg],
  );
  const photoReady = photo !== null && photo.key === photoKey;
  const photoFailed = photoReady && photo.failed;

  useEffect(() => {
    if (!photoReady) return;
    let alive = true;
    setFailed(false);
    void renderPetCardPng(model, { photo: photo.asset }).then((result) => {
      if (!alive) return;
      if (result === null) setFailed(true);
      else setRendered({ model, asset: photo.asset, result });
    });
    return () => {
      alive = false;
    };
  }, [model, photo, photoReady, attempt]);

  // B-03: el PNG solo vale para el modelo y la foto con que se pintó; tras regenerar el QR (o cambiar un interruptor) no se muestra ni se descarga el anterior.
  const png = photoReady && rendered !== null && rendered.model === model && rendered.asset === photo.asset ? rendered.result : null;
  const preparing = !failed && png === null;

  const onDownload = (): void => {
    if (png === null) return;
    downloadBlobAs(png.blob, model.fileName);
    setNotice({ kind: 'ok', text: PET_CARD_UI.downloaded(model.fileName) });
  };
  const onShare = async (): Promise<void> => {
    if (png === null || sharingRef.current) return; // B-01: un segundo toque mientras la hoja está abierta no vuelve a llamar a share
    sharingRef.current = true;
    setSharing(true);
    const outcome = await sharePetCard(png.blob, model.fileName, `${PET_CARD_TEXTS.kind}: ${model.name}`);
    sharingRef.current = false;
    setSharing(false);
    setNotice(outcome === 'shared' ? { kind: 'ok', text: PET_CARD_UI.shared } : outcome === 'cancelled' ? { kind: 'info', text: PET_CARD_UI.cancelled } : { kind: 'err', text: PET_CARD_UI.shareFailed });
  };

  return (
    <section aria-labelledby={`pet-card-title-${profile.id}`} data-testid="pet-card-download" className="grid min-w-0 gap-4 rounded-block border border-white bg-white p-5 shadow-glass">
      <h3 id={`pet-card-title-${profile.id}`} ref={titleRef} tabIndex={-1} className="text-lg font-semibold focus:outline-none">
        {PET_CARD_UI.title}
      </h3>
      <p className="max-w-prose text-sm text-slate-800">{PET_CARD_UI.intro}</p>
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
        <div className="mx-auto w-full max-w-sm min-w-0">
          {png === null ? (
            <div role="img" aria-label={model.altText} className="grid aspect-[3/4] w-full place-items-center rounded-2xl border border-slate-300 bg-slate-100 p-4 text-center text-sm text-slate-800">
              {failed ? null : PET_CARD_UI.preparing}
            </div>
          ) : (
            <img src={png.dataUrl} alt={model.altText} width={1080} height={1440} data-testid="pet-card-preview" className="aspect-[3/4] w-full rounded-2xl border border-slate-300 object-contain" />
          )}
        </div>
        <div className="grid min-w-0 gap-3">
          {hasChip ? (
            <label className="flex min-h-11 items-center gap-3 text-sm text-slate-900">
              <input type="checkbox" className="h-5 w-5 accent-forest" checked={includeChip} onChange={(e) => { setNotice(null); setIncludeChip(e.target.checked); }} />
              {PET_CARD_UI.includeMicrochip}
            </label>
          ) : null}
          <label className="flex min-h-11 items-center gap-3 text-sm text-slate-900">
            <input type="checkbox" className="h-5 w-5 accent-forest" checked={includeBirth} onChange={(e) => { setNotice(null); setIncludeBirth(e.target.checked); }} />
            {PET_CARD_UI.includeBirthDate}
          </label>
          <div className="flex flex-wrap gap-3">
            {failed ? (
              <Button onClick={() => setAttempt((n) => n + 1)}>{PET_CARD_UI.retry}</Button>
            ) : (
              <Button onClick={onDownload} disabled={preparing}>
                {preparing ? PET_CARD_UI.preparing : PET_CARD_UI.download}
              </Button>
            )}
            {canShare ? (
              <Button variant="secondary" onClick={() => void onShare()} disabled={png === null || sharing}>
                {PET_CARD_UI.share}
              </Button>
            ) : null}
            {png === null ? null : (
              <ImageLightbox
                idPrefix={`pet-card-lightbox-${profile.id}`}
                title={`${PET_CARD_TEXTS.kind}: ${model.name}`}
                alt={model.altText}
                src={png.dataUrl}
                fallbackRef={titleRef}
                renderTrigger={({ ref, open }) => (
                  <button type="button" ref={ref} onClick={open} className="min-h-12 rounded-full border border-primary bg-white px-5 text-sm font-semibold text-primary hover:bg-meadow focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2">
                    {PET_CARD_UI.fullSize}
                  </button>
                )}
              />
            )}
          </div>
          {failed ? (
            <p role="alert" className="rounded-xl border border-red-700 bg-red-50 p-3 text-sm font-semibold text-red-900">
              {PET_CARD_UI.failed}
            </p>
          ) : null}
          {photoFailed ? (
            <div role="status" className="grid gap-2 rounded-xl border border-amber-700 bg-amber-50 p-3 text-sm font-semibold text-amber-900">
              <p>{PET_CARD_UI.photoFailed}</p>
              <div>
                <Button variant="secondary" onClick={() => setPhotoAttempt((n) => n + 1)}>
                  {PET_CARD_UI.retryPhoto}
                </Button>
              </div>
            </div>
          ) : null}
          {preparing && photoReady ? (
            <p role="status" className="text-sm text-slate-800">
              {PET_CARD_UI.preparingNote}
            </p>
          ) : null}
          {notice === null ? null : (
            <p role={notice.kind === 'err' ? 'alert' : 'status'} className={`rounded-xl border p-3 text-sm font-semibold ${notice.kind === 'err' ? 'border-red-700 bg-red-50 text-red-900' : notice.kind === 'ok' ? 'border-emerald-700 bg-emerald-50 text-emerald-900' : 'border-slate-400 bg-slate-50 text-slate-900'}`}>
              {notice.text}
            </p>
          )}
          {!canShare ? <p className="text-sm text-slate-800">{PET_CARD_UI.noShare}</p> : null}
          {qrCardOff && !deceased ? <p role="status" className="text-sm text-slate-800">{PET_CARD_UI.cardOffNote}</p> : null}
          {deceased ? <p className="text-sm text-slate-800">{PET_CARD_UI.memorialNote}</p> : model.qr === null ? <p className="text-sm text-slate-800">{PET_CARD_TEXTS.noQrNote}</p> : null}
        </div>
      </div>
    </section>
  );
}
