/**
 * Franja de contexto de la ficha en modo consulta (Feature 014, Bloque D, `[GH:#94]`, acta Sati §2): insignia de texto «Consultar», explicación y, solo para titulares,
 * el botón «Gestionar en Mis mascotas». Todo es texto de React (nunca HTML).
 *
 * @implements REQ-MPT17-004, REQ-CON14-001, REQ-CON14-004, EDGE-014-007
 */
import { RING } from './RegistroPanel.tsx';
import { HOUSEHOLD_PHRASE as HP } from '../terms.ts';

/** Copy del aviso de consulta (017, REQ-MPT17-004, acta /sati T2330 §2): fuente unica. A = titular (con el boton «Gestionar en Mis mascotas»); B = sin enlace. */
export const CONSULT_BANNER_COPY = {
  intro: (petName: string, contextLabel: string): string => `Estás en modo consulta de tus ${HP.p}. Ves a ${petName} desde ${contextLabel}.`,
  withManage: 'Para editar su perfil o registrar datos, usa «Gestionar en Mis mascotas».',
  withoutManage: 'Desde aquí solo puedes consultar su ficha.',
} as const;

export function ConsultBanner({ petName, contextLabel, manageLink, onManage }: {
  readonly petName: string;
  readonly contextLabel: string;
  readonly manageLink: boolean;
  readonly onManage: () => void;
}): JSX.Element {
  const text = `${CONSULT_BANNER_COPY.intro(petName, contextLabel)} ${manageLink ? CONSULT_BANNER_COPY.withManage : CONSULT_BANNER_COPY.withoutManage}`;
  return (
    <section aria-label="Vista de consulta" className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3">
      <span className="rounded-full border border-border-strong px-2 py-0.5 text-xs font-semibold text-slate-900">Consultar</span>
      <p className="min-w-0 break-words text-sm text-slate-800">{text}</p>
      {manageLink ? (
        <button type="button" onClick={onManage} className={`min-h-12 rounded px-2 text-sm font-semibold text-slate-900 underline lg:ml-auto ${RING}`}>
          Gestionar en Mis mascotas
        </button>
      ) : null}
    </section>
  );
}
