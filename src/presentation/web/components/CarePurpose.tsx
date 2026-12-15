/**
 * Bloque «Para qué sirve el Modo cuidador» (feature 017, Bloque I; 024 T4035/T4036: texto único del Anexo 1 en el componente `HelpCard`, igual para propietario, cuidador y Tipi). Los avisos de pie
 * (límites de las instrucciones) entran como hijos. Sin «solo lectura» (EDGE-012-049).
 *
 * @implements REQ-CUI17-003, REQ-CUI17-004, REQ-UXC24-006
 */
import type { ReactNode } from 'react';
import { HelpCard } from './HelpCard.tsx';
import { HELP_CARE } from '../help-copy.ts';

export function CarePurpose({ idPrefix, children }: { readonly idPrefix: string; readonly children?: ReactNode }): JSX.Element {
  return <HelpCard idPrefix={idPrefix} {...HELP_CARE}>{children}</HelpCard>;
}
