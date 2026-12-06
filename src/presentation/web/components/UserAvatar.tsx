/**
 * Foto de perfil de la cuenta (feature 011, #78, T1556; REQ-PRF11-001, SC-011-057, SC-011-058, EDGE-011-007): con `avatarVersion` muestra la imagen del proxy autenticado de la misma
 * origen (`/api/account/avatar?v=<versión>`, sin id de usuario ni URL externa); sin foto, o si la carga falla, las iniciales del nombre, sin texto de error visible. Decorativa (`alt=""`):
 * el nombre ya está en el texto vecino.
 *
 * @implements REQ-PRF11-001, REQ-PRF11-002, SC-011-057, SC-011-058, EDGE-011-007
 */
import { useState } from 'react';
import { objectPositionOf, type AvatarFocusValue } from '../avatar-framing.ts';
import { petInitials, userAvatarImagePath } from '../view-model.ts';

const SIZE_CLASS = { 32: 'h-8 w-8 text-xs', 40: 'h-10 w-10 text-sm', 64: 'h-16 w-16 text-lg', 96: 'h-24 w-24 text-2xl', 128: 'h-32 w-32 text-4xl' } as const;

export function UserAvatar({ displayName, avatarVersion, avatarFocus = null, size, initialsAsPseudo = false, wrapImage }: {
  readonly displayName: string;
  readonly avatarVersion: number | null | undefined;
  /** 021 N (REQ-PRF21-009): punto de encuadre de la foto completa (`null` = centrada). */
  readonly avatarFocus?: AvatarFocusValue | null;
  readonly size: keyof typeof SIZE_CLASS;
  /**
   * 017 (T2336, NFR-017-004): dentro de un enlace con `aria-label`, las iniciales como TEXTO hacen que axe (`label-content-name-mismatch`, WCAG 2.5.3) vea «A Ana» como texto visible y no lo
   * encuentre en el nombre «Perfil de Ana». Con `true` se pintan con `::before` desde `data-initials` (mismo aspecto, sin nodo de texto); por defecto siguen siendo texto.
   */
  readonly initialsAsPseudo?: boolean;
  /** 017 (T2352, REQ-MED17-001, D-E1 = A): «Foto de perfil» de la cuenta envuelve la foto cargada en el botón del `ImageLightbox` (solo con foto y sin fallo). El chip del encabezado no lo pasa. */
  readonly wrapImage?: (args: { readonly imagePath: string; readonly image: JSX.Element }) => JSX.Element;
}): JSX.Element {
  // La versión cuya carga falló: una versión nueva (subida o reemplazo) vuelve a intentarse.
  const [failedVersion, setFailedVersion] = useState<number | null>(null);
  const version = avatarVersion ?? null;
  const imagePath = userAvatarImagePath(version);
  const image = <img src={imagePath ?? ''} alt="" loading="lazy" onError={() => setFailedVersion(version)} className="h-full w-full object-cover" style={{ objectPosition: objectPositionOf(avatarFocus) }} />;
  return (
    <span {...(wrapImage === undefined ? { 'aria-hidden': true as const } : {})} className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ${SIZE_CLASS[size]}`}>
      {imagePath !== null && failedVersion !== version ? (
        wrapImage === undefined ? image : wrapImage({ imagePath, image })
      ) : (
        initialsAsPseudo ? (
          <span data-initials={petInitials(displayName)} className="inline-flex h-full w-full items-center justify-center bg-lime text-xs font-bold text-forest before:content-[attr(data-initials)]" />
        ) : (
          <span className="inline-flex h-full w-full items-center justify-center bg-secondary font-bold text-white">{petInitials(displayName)}</span>
        )
      )}
    </span>
  );
}
