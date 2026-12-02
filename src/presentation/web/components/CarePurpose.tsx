/**
 * Bloque «Para qué sirve el Modo cuidador» (feature 017, Bloque I, T2443; REQ-CUI17-003; acta `/sati` T2440 §4.1): finalidad visible al inicio, sin acción previa ni tooltip, con el mismo párrafo central en
 * Tipis y en la ficha y una frase final según el rol. Las notas de pie (hora de Bogotá, límites, sin recordatorios) entran como hijos. Sin «solo lectura» (EDGE-012-049).
 *
 * @implements REQ-CUI17-003, REQ-CUI17-004
 */
import type { ReactNode } from 'react';
import { SectionPurpose } from './SectionPurpose.tsx';
import { CARE_PURPOSE_BODY, CARE_PURPOSE_CAREGIVER, CARE_PURPOSE_OWNER, CARE_PURPOSE_TIPI, CARE_PURPOSE_TITLE } from '../care-view.ts';

export type CarePurposeAudience = 'TIPI' | 'OWNER' | 'CAREGIVER';
const SENTENCE: Readonly<Record<CarePurposeAudience, string>> = { TIPI: CARE_PURPOSE_TIPI, OWNER: CARE_PURPOSE_OWNER, CAREGIVER: CARE_PURPOSE_CAREGIVER };

export function CarePurpose({ audience, idPrefix, children }: { readonly audience: CarePurposeAudience; readonly idPrefix: string; readonly children?: ReactNode }): JSX.Element {
  // J3 (T2468): envoltorio de `SectionPurpose` con las constantes del Modo cuidador; sin cambio visual.
  return (
    <SectionPurpose idPrefix={idPrefix} title={CARE_PURPOSE_TITLE} body={CARE_PURPOSE_BODY} sentence={SENTENCE[audience]}>
      {children}
    </SectionPurpose>
  );
}
