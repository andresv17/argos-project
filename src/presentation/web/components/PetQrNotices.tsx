import { HOUSEHOLD_PHRASE as HP } from '../terms.ts';
/**
 * Avisos de la ficha de la mascota (020, `[GH:#134]`): texto literal de «Compartir» (REQ-QRF20-003) y aviso de privacidad de la pestaña «QR» sobre la foto en la ficha pública (REQ-QRF20-002, `Q20-07 = 2`).
 *
 * @implements REQ-QRF20-002, REQ-QRF20-003
 */
export const SHARE_MULTI_PET_NOTICE = `Si quieres compartir la información de varias de tus mascotas, puedes hacerlo desde tu ${HP.s}.`;
export const QR_PUBLIC_PHOTO_NOTICE = 'La ficha pública que se abre al escanear el QR muestra la foto principal de tu mascota, además del nombre, las alergias críticas y los teléfonos de contacto. Quien tenga el QR puede verla sin iniciar sesión.';

export function ShareMultiPetNotice(): JSX.Element {
  return (
    <p data-testid="share-multi-pet-notice" className="rounded-2xl border border-midnight/10 bg-white px-4 py-3 text-sm text-slate-900">
      {SHARE_MULTI_PET_NOTICE}
    </p>
  );
}

export function QrPublicPhotoNotice(): JSX.Element {
  return (
    <p data-testid="qr-public-photo-notice" role="note" className="rounded-2xl border border-terracota/40 bg-orange-50 px-4 py-3 text-sm font-semibold text-slate-900">
      {QR_PUBLIC_PHOTO_NOTICE}
    </p>
  );
}
