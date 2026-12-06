/**
 * Avatar de la mascota (REQ-AVA-001, REQ-AVA-002, D-19 A): prioridad avatar cargado (imagen del proxy autenticado de la misma origen, `?v=` por versión) >
 * inicial en el color de dueño. `avatarUrl` NUNCA se renderiza como imagen (la CSP estricta lo impide ni pide nada a un tercero): se ofrece como enlace de
 * texto «Ver enlace externo» (`AvatarExternalLink`). Si la imagen cargada falla, cae a la inicial.
 *
 * @implements REQ-AVA-001, REQ-AVA-002, REQ-AVA-003, REQ-UI2-003, REQ-UI-007
 */
import { useState } from 'react';
import { objectPositionOf, type AvatarFocusValue } from '../avatar-framing.ts';
import { avatarImagePath, externalAvatarLink, OWNER_COLORS, petInitials, type OwnerColorToken } from '../view-model.ts';

const SIZE_CLASS = { 32: 'h-8 w-8 text-xs', 64: 'h-16 w-16 text-lg', 96: 'h-24 w-24 text-2xl', hero: 'h-32 w-32 text-4xl md:h-48 md:w-48 md:text-6xl' } as const;

/** Forma del recorte: círculo (riel y tarjetas) o cuadro redondeado con borde blanco (hero de la ficha, draft 1 de 019). */
const SHAPE_CLASS = { round: 'rounded-full', square: 'rounded-[2.5rem] border-4 border-white shadow-2xl' } as const;

/** Huella genérica de especie (SVG en línea, `currentColor`, decorativa). */
function SpeciesGlyph(): JSX.Element {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="6.5" cy="10" r="1.6" />
      <circle cx="10" cy="6.5" r="1.6" />
      <circle cx="14" cy="6.5" r="1.6" />
      <circle cx="17.5" cy="10" r="1.6" />
      <path d="M12 12.5c-2.6 0-5 2.4-5 4.6 0 1.4 1.1 2 2.4 2 1 0 1.6-.4 2.6-.4s1.6.4 2.6.4c1.3 0 2.4-.6 2.4-2 0-2.2-2.4-4.6-5-4.6Z" />
    </svg>
  );
}

/** Enlace de texto al `avatarUrl` externo (REQ-AVA-003): http(s) solamente, pestaña nueva y sin referrer; sin valor válido no renderiza nada. */
export function AvatarExternalLink({ avatarUrl }: { readonly avatarUrl: string | null | undefined }): JSX.Element | null {
  const href = externalAvatarLink(avatarUrl);
  if (href === null) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-primary underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
      Ver enlace externo
    </a>
  );
}

export function PetAvatar({ name, petId, avatarVersion, avatarFocus = null, colorToken, size, shape = 'round', wrapImage }: {
  readonly name: string;
  readonly petId: string;
  readonly avatarVersion: number | null;
  /** 021 N (REQ-PRF21-009): punto de encuadre; la foto completa se muestra con `object-fit: cover` y `object-position` (`null` = centrada, como las fotos anteriores). */
  readonly avatarFocus?: AvatarFocusValue | null;
  readonly colorToken: OwnerColorToken | null;
  readonly size: 32 | 64 | 96 | 'hero';
  readonly shape?: 'round' | 'square';
  /**
   * 017 (T2352, REQ-MED17-001, D-E1 = A): la ficha de la mascota envuelve la FOTO cargada en el botón del `ImageLightbox`. Se llama solo con foto cargada y sin fallo (sin foto, o si falla, no hay botón);
   * con él el avatar deja de ser `aria-hidden` en bloque (un botón dentro de un contenedor oculto sería inaccesible) y solo lo son sus adornos. Las tarjetas no lo pasan: siguen decorativas.
   */
  readonly wrapImage?: (args: { readonly imagePath: string; readonly image: JSX.Element }) => JSX.Element;
}): JSX.Element {
  const [failed, setFailed] = useState(false);
  const imagePath = avatarImagePath(petId, avatarVersion);
  // Aro de dueño solo en contexto de hogar (hay `colorToken`): decorativo, el texto «Dueño: …» siempre está.
  const ring = colorToken === null ? undefined : { boxShadow: `0 0 0 3px ${OWNER_COLORS[colorToken]}` };
  const initialsStyle = colorToken === null ? undefined : { backgroundColor: OWNER_COLORS[colorToken] };
  const image = <img src={imagePath ?? ''} alt="" loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover" style={{ objectPosition: objectPositionOf(avatarFocus) }} />;
  return (
    <span {...(wrapImage === undefined ? { 'aria-hidden': true as const } : {})} className={`relative inline-flex shrink-0 ${SIZE_CLASS[size]}`}>
      <span className={`inline-flex h-full w-full items-center justify-center overflow-hidden ${SHAPE_CLASS[shape]}`} {...(ring === undefined ? {} : { style: ring })}>
        {imagePath !== null && !failed ? (
          wrapImage === undefined ? image : wrapImage({ imagePath, image })
        ) : (
          <span className={`inline-flex h-full w-full items-center justify-center font-bold text-white ${colorToken === null ? 'bg-secondary' : ''}`} {...(initialsStyle === undefined ? {} : { style: initialsStyle })}>
            {petInitials(name)}
          </span>
        )}
      </span>
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-0.5 -right-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full border border-slate-200 bg-white text-primary">
        <SpeciesGlyph />
      </span>
    </span>
  );
}
