/**
 * Bloque «Para qué sirve el Modo cuidador» (feature 017, Bloque I, T2443; REQ-CUI17-003; acta `/sati` T2440 §4.1): finalidad visible al inicio, sin acción previa ni tooltip, con el mismo párrafo central en
 * Tipis y en la ficha y una frase final según el rol. Las notas de pie (hora de Bogotá, límites, sin recordatorios) entran como hijos. Sin «solo lectura» (EDGE-012-049).
 *
 * @implements REQ-CUI17-003, REQ-CUI17-004
 */
import type { ReactNode } from 'react';
import { CARE_PURPOSE_BODY, CARE_PURPOSE_CAREGIVER, CARE_PURPOSE_OWNER, CARE_PURPOSE_TIPI, CARE_PURPOSE_TITLE } from '../care-view.ts';

export type CarePurposeAudience = 'TIPI' | 'OWNER' | 'CAREGIVER';
const SENTENCE: Readonly<Record<CarePurposeAudience, string>> = { TIPI: CARE_PURPOSE_TIPI, OWNER: CARE_PURPOSE_OWNER, CAREGIVER: CARE_PURPOSE_CAREGIVER };

export function CarePurpose({ audience, idPrefix, children }: { readonly audience: CarePurposeAudience; readonly idPrefix: string; readonly children?: ReactNode }): JSX.Element {
  const titleId = `${idPrefix}-purpose-title`;
  return (
    <section aria-labelledby={titleId} className="grid min-w-0 gap-2 rounded-2xl border border-border-strong bg-cream p-4 md:p-5">
      <h3 id={titleId} className="text-lg font-semibold text-slate-900">{CARE_PURPOSE_TITLE}</h3>
      <p className="text-sm text-slate-900">{CARE_PURPOSE_BODY}</p>
      <p className="text-sm text-slate-900">{SENTENCE[audience]}</p>
      {children === undefined || children === null ? null : <div className="grid min-w-0 gap-1 text-sm text-slate-800">{children}</div>}
    </section>
  );
}
