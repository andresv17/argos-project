/**
 * Descripción introductoria «Para qué sirve …» (feature 017, Bloque J3, T2468; REQ-UXC17-005; acta `/sati` Bloque J §4.1): generalización exacta de `CarePurpose` (tarjeta crema del Modo cuidador) que usan
 * Compartir, Escena e Historial/Archivos. Siempre arriba, antes de la tarjeta de trabajo, visible sin acción (ni tooltip ni `<details>`). El primer párrafo (`body`) dice para qué sirve; el segundo
 * (`sentence`, opcional) lo que depende de quién eres; las notas de pie (`children`) son avisos operativos de la pantalla.
 *
 * @implements REQ-UXC17-005, REQ-UXC17-006, REQ-CUI17-003, SC-017-030
 */
import type { ReactNode } from 'react';

export interface SectionPurposeProps {
  readonly idPrefix: string;
  readonly title: string;
  readonly body: string;
  readonly sentence?: string | undefined;
  readonly children?: ReactNode;
}

export function SectionPurpose({ idPrefix, title, body, sentence, children }: SectionPurposeProps): JSX.Element {
  const titleId = `${idPrefix}-purpose-title`;
  return (
    <section aria-labelledby={titleId} className="grid min-w-0 gap-2 rounded-2xl border border-border-strong bg-cream p-4 md:p-5">
      <h3 id={titleId} className="text-lg font-semibold text-slate-900">{title}</h3>
      <p className="text-sm text-slate-900">{body}</p>
      {sentence === undefined ? null : <p className="text-sm text-slate-900">{sentence}</p>}
      {children === undefined || children === null ? null : <div className="grid min-w-0 gap-1 text-sm text-slate-800">{children}</div>}
    </section>
  );
}
