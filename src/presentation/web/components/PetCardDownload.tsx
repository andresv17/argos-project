/**
 * Carné digital descargable de la mascota (Feature 023, Bloque H, `[GH:#103]`; T3673; REQ-CAR23-001, REQ-CAR23-002, REQ-CAR23-005, EDGE-023-010; prototipo aprobado en T3671). Bloque de la ficha con vista previa del PNG,
 * interruptores de microchip (apagado) y fecha de nacimiento (encendido), «Descargar PNG» y «Compartir» (Web Share; oculto si el navegador no lo ofrece) y «Ver a tamaño completo» para pantallas de 320 px.
 *
 * El PNG se genera por adelantado (no en el clic) para que Web Share conserve el gesto del usuario. QR-1: con `qrSvg` (solo justo tras activar o regenerar la tarjeta de emergencia, cuando el cliente conoce el SVG) el
 * carné incluye el QR; sin él sale sin QR y con una nota breve. Mascota fallecida: «En memoria» y nunca QR. Sin teléfono ni datos del dueño. Quién lo monta decide el acceso (permisos existentes de la ficha).
 *
 * @implements REQ-CAR23-001, REQ-CAR23-002, REQ-CAR23-005, EDGE-023-010, SC-023-008
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { avatarFocusOf, avatarVersionOf, isDeceased, type ComputedAge, type PetProfile } from '../view-model.ts';
import { downloadBlobAs } from '../emergency-view.ts';
import { buildPetCardModel, medicalAlertsFromRecords, PET_CARD_HEIGHT, PET_CARD_TEXTS, PET_CARD_WIDTH, petCardInputFromProfile, type PetCardModel, type PetCardOwnerInput } from '../pet-card-view.ts';
import { canSharePng, loadPetCardPhoto, renderPetCardPng, sharePetCard, type PetCardPhoto, type PetCardPng } from '../pet-card-render.ts';
import { Button } from './Field.tsx';
import { StatusBubble, type StatusVariant } from './StatusBubble.tsx';
import { ImageLightbox } from './ImageLightbox.tsx';

export const PET_CARD_UI = {
  title: 'Carné digital',
  includeMicrochip: 'Incluir el microchip',
  includeBirthDate: 'Incluir la fecha de nacimiento',
  includeOwner: 'Incluir mis datos de contacto en el reverso',
  includeMedicalAlerts: 'Incluir alertas médicas y alergias en el reverso',
  privacyNote: 'Este archivo incluye datos de contacto o de salud; cualquier persona que lo reciba podrá verlos.',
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

const NOTICE_VARIANT: Readonly<Record<'ok' | 'info' | 'err', StatusVariant>> = { ok: 'success', info: 'guide', err: 'error' };
type Notice = { readonly kind: 'ok' | 'info' | 'err'; readonly text: string } | null;

/** Aviso y «Reintentar foto» solo ante un fallo real de la foto de una mascota que SÍ tiene foto cargada (`avatarVersion` presente); sin foto nunca. */
export function photoFailureVisible(photoReady: boolean, failedLoading: boolean, avatarVersion: number | null): boolean {
  return photoReady && failedLoading && avatarVersion !== null;
}

export function PetCardDownload({ profile, age, qrSvg = null, qrCardOff = false, owner = null, customParameters = null }: { readonly profile: PetProfile; readonly age: ComputedAge | null; readonly qrSvg?: string | null; /** T4122 (D24-17-b): datos del responsable; solo se pasan cuando descarga la titular (principal); otro rol no los recibe y la fila no se dibuja. */ readonly owner?: PetCardOwnerInput | null; /** T4122: registros de la ficha (DIET_CHANGE y ALLERGY) ya leídos por el panel; sin lectura, sin dieta. */ readonly customParameters?: ReadonlyArray<{ readonly category: string; readonly title: string; readonly recordedAt: string }> | null; /** M-02 (Neo): tarjeta de emergencia desactivada; avisa que los PNG ya descargados conservan un QR que ya no funciona. */ readonly qrCardOff?: boolean }): JSX.Element {
  const hasChip = typeof profile.microchipId === 'string' && profile.microchipId.trim() !== '';
  const [includeChip, setIncludeChip] = useState(false);
  const [includeBirth, setIncludeBirth] = useState(true);
  // REQ-CAR24-005 (orden de Neo 2026-12-14: encendidos por defecto, el titular puede apagarlos); solo en memoria de la sesión (INV-024-009).
  const [includeOwner, setIncludeOwner] = useState(true);
  const [includeAlerts, setIncludeAlerts] = useState(true);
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
    setIncludeOwner(true);
    setIncludeAlerts(true);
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
  const hasOwnerData = owner !== null && [owner.name, owner.phone, owner.email].some((v) => typeof v === 'string' && v.trim() !== '');
  const medicalAlerts = useMemo(() => medicalAlertsFromRecords((profile as { readonly criticalAllergies?: readonly string[] }).criticalAllergies, customParameters), [profile, customParameters]);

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
    () => buildPetCardModel(petCardInputFromProfile(profile, age, { includeMicrochip: includeChip && hasChip, includeBirthDate: includeBirth, qrSvg, owner, medicalAlerts, includeOwner: includeOwner && hasOwnerData, includeMedicalAlerts: includeAlerts && medicalAlerts !== null })),
    [profile, age, includeChip, includeBirth, hasChip, qrSvg, owner, medicalAlerts, includeOwner, includeAlerts, hasOwnerData],
  );
  const photoReady = photo !== null && photo.key === photoKey;
  const photoFailed = photoFailureVisible(photoReady, photoReady && photo.failed, avatarVersion);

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
    <section aria-labelledby={`pet-card-title-${profile.id}`} data-testid="pet-card-download" className="grid min-w-0 gap-4 rounded-panel border border-hairline bg-white p-card shadow-glass">
      <h3 id={`pet-card-title-${profile.id}`} ref={titleRef} tabIndex={-1} className="font-display text-2xl tracking-tight text-midnight focus:outline-none">
        {PET_CARD_UI.title}
      </h3>
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
        <div className="mx-auto w-full max-w-md min-w-0">
          {png === null ? (
            <div role="img" aria-label={model.altText} className="grid aspect-[2144/2735] w-full place-items-center rounded-block border border-hairline bg-slate-50 p-4 text-center text-sm text-text-muted">
              {failed ? null : PET_CARD_UI.preparing}
            </div>
          ) : (
            <img src={png.dataUrl} alt={model.altText} width={PET_CARD_WIDTH} height={PET_CARD_HEIGHT} data-testid="pet-card-preview" className="w-full rounded-block border border-hairline bg-slate-50 object-contain shadow-admin" />
          )}
        </div>
        <div className="grid min-w-0 gap-3">
          <div className="grid gap-1 rounded-block border border-hairline bg-slate-50 p-4">
            {hasChip ? (
              <label className="flex min-h-11 items-center gap-3 text-sm text-text-primary">
                <input type="checkbox" className="h-5 w-5 accent-forest" checked={includeChip} onChange={(e) => { setNotice(null); setIncludeChip(e.target.checked); }} />
                {PET_CARD_UI.includeMicrochip}
              </label>
            ) : null}
            <label className="flex min-h-11 items-center gap-3 text-sm text-text-primary">
              <input type="checkbox" className="h-5 w-5 accent-forest" checked={includeBirth} onChange={(e) => { setNotice(null); setIncludeBirth(e.target.checked); }} />
              {PET_CARD_UI.includeBirthDate}
            </label>
            {hasOwnerData ? (
              <label className="flex min-h-11 items-center gap-3 text-sm text-text-primary">
                <input type="checkbox" className="h-5 w-5 accent-forest" checked={includeOwner} onChange={(e) => { setNotice(null); setIncludeOwner(e.target.checked); }} />
                {PET_CARD_UI.includeOwner}
              </label>
            ) : null}
            {medicalAlerts !== null ? (
              <label className="flex min-h-11 items-center gap-3 text-sm text-text-primary">
                <input type="checkbox" className="h-5 w-5 accent-forest" checked={includeAlerts} onChange={(e) => { setNotice(null); setIncludeAlerts(e.target.checked); }} />
                {PET_CARD_UI.includeMedicalAlerts}
              </label>
            ) : null}
            {(includeOwner && hasOwnerData) || (includeAlerts && medicalAlerts !== null) ? <p className="text-sm text-text-muted">{PET_CARD_UI.privacyNote}</p> : null}
          </div>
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
                  <Button ref={ref} variant="secondary" onClick={open}>
                    {PET_CARD_UI.fullSize}
                  </Button>
                )}
              />
            )}
          </div>
          {failed ? <StatusBubble variant="error">{PET_CARD_UI.failed}</StatusBubble> : null}
          {photoFailed ? (
            <StatusBubble variant="warning">
              <p>{PET_CARD_UI.photoFailed}</p>
              <div className="mt-2">
                <Button variant="secondary" onClick={() => setPhotoAttempt((n) => n + 1)}>
                  {PET_CARD_UI.retryPhoto}
                </Button>
              </div>
            </StatusBubble>
          ) : null}
          {preparing && photoReady ? (
            <p aria-live="polite" className="text-sm text-text-muted">
              {PET_CARD_UI.preparingNote}
            </p>
          ) : null}
          {notice === null ? null : <StatusBubble variant={NOTICE_VARIANT[notice.kind]}>{notice.text}</StatusBubble>}
          {!canShare ? <p className="text-sm text-text-muted">{PET_CARD_UI.noShare}</p> : null}
          {qrCardOff && !deceased ? <p aria-live="polite" className="text-sm text-text-muted">{PET_CARD_UI.cardOffNote}</p> : null}
          {deceased ? <p className="text-sm text-text-muted">{PET_CARD_UI.memorialNote}</p> : model.qr === null ? <p className="text-sm text-text-muted">{PET_CARD_TEXTS.noQrNote}</p> : null}
        </div>
      </div>
    </section>
  );
}
