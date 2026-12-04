/**
 * 020 (T2772, REQ-MED20-001, AD-20-09): descarga de la imagen del lightbox con `Blob` + `<a download>`. Vive aparte de `ImageLightbox.tsx` para que ese componente siga sin `fetch`, `blob:` ni
 * temporizadores (guardas de 017). El `blob:` se revoca de forma diferida (nunca de inmediato: cancela la descarga en algunos navegadores, lección PR #102). Devuelve `false` si la descarga falló.
 */
import { lightboxDownloadName } from './image-lightbox.ts';
import { fetchImageBlob } from './media-api.ts';

// Revocación diferida SIN temporizadores (la UI no los admite, REQ-UI-002): el `blob:` anterior se revoca al pedir la descarga siguiente o al salir de la página; nunca de inmediato.
let lastUrl: string | null = null;
let hooked = false;
const revokeLast = (): void => {
  if (lastUrl !== null) URL.revokeObjectURL(lastUrl);
  lastUrl = null;
};

export async function downloadLightboxImage(src: string, title: string): Promise<boolean> {
  try {
    const blob = await fetchImageBlob(src);
    if (blob === null) return false;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = lightboxDownloadName(title, blob.type);
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    revokeLast();
    lastUrl = url;
    if (!hooked) {
      hooked = true;
      window.addEventListener('pagehide', revokeLast);
    }
    return true;
  } catch {
    return false;
  }
}
