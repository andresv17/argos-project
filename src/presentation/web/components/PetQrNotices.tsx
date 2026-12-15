import { HOUSEHOLD_PHRASE as HP } from '../terms.ts';
import { HELP_QR } from '../help-copy.ts';
import { HelpCard } from './HelpCard.tsx';
/**
 * Avisos de la ficha de la mascota (020, `[GH:#134]`): texto literal de «Compartir» (REQ-QRF20-003) y aviso de privacidad de la pestaña «QR» sobre la foto en la ficha pública (REQ-QRF20-002, `Q20-07 = 2`).
 *
 * @implements REQ-QRF20-002, REQ-QRF20-003
 */
export const SHARE_MULTI_PET_NOTICE = `Si quieres compartir la información de varias de tus mascotas, puedes hacerlo desde tu ${HP.s}.`;

export function ShareMultiPetNotice(): JSX.Element {
  return (
    <p data-testid="share-multi-pet-notice" className="rounded-2xl border border-midnight/10 bg-white px-4 py-3 text-sm text-slate-900">
      {SHARE_MULTI_PET_NOTICE}
    </p>
  );
}

/** Ayuda de la pestaña «QR» (024, Anexo 5; reemplaza el aviso de la foto en la ficha pública): componente único `HelpCard` con la lista numerada 1..3. */
export function QrPublicPhotoNotice(): JSX.Element {
  return <HelpCard idPrefix="qr" {...HELP_QR} />;
}
