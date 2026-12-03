/**
 * Fondo difuminado del hero de la ficha (Feature 019, REQ-MAS19-002, EDGE-019-001).
 *
 * @implements REQ-MAS19-002, EDGE-019-001
 */
import { useState } from 'react';

/**
 * Fondo del hero (REQ-MAS19-002, draft 1): la MISMA foto de perfil, difuminada, bajo un velo oscuro. Solo CSS y la ruta local del avatar (sin recursos externos);
 * decorativa (`alt=""`, `aria-hidden`) y, si la imagen falla, desaparece y queda el degradado (EDGE-019-001).
 */
export function HeroBackdrop({ src }: { readonly src: string }): JSX.Element | null {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return <img src={src} alt="" aria-hidden="true" data-testid="pet-hero-backdrop" onError={() => setFailed(true)} className="absolute inset-0 -z-20 h-full w-full scale-110 object-cover opacity-30 blur-2xl" />;
}
