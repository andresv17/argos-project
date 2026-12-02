/**
 * Gráfico SVG determinista de evolución de peso y tabla con variación absoluta y porcentual (de la API). Ejes rotulados «Peso (kg)» y «Fecha» (REQ-PAR17-003): el viewBox
 * toma el ancho medido del contenedor acotado a [240, 720] (escala 1:1, texto de 12 px reales); el `<svg role="img">` es el único nodo de lectura (aria-label descriptivo y pie
 * que remite a la tabla «Evolución de peso»), sin `<title>` por punto.
 *
 * @implements REQ-UI-002, REQ-REC-001, REQ-PAR17-003, NFR-017-004
 */
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { clampChartWidth, formatKg, weightChart, weightRows, type WeightEntryView } from '../view-model.ts';

const INITIAL_WIDTH = 600;
const longDate = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/**
 * Ancho CSS medido del contenedor (acotado); sin `ResizeObserver` (SSR, pruebas) se queda en el valor inicial. `present` indica si el contenedor ya esta en el DOM: el efecto se
 * re-ejecuta cuando aparece (0 -> 1 mediciones en la misma sesion), de modo que se mide en cuanto el nodo existe.
 */
function useMeasuredWidth(present: boolean): readonly [RefObject<HTMLElement>, number] {
  const ref = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(INITIAL_WIDTH);
  useEffect(() => {
    const node = ref.current;
    if (!present || node === null) return;
    const measure = (): void => {
      if (node.clientWidth > 0) setWidth(clampChartWidth(node.clientWidth));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [present]);
  return [ref, width];
}

export function WeightChart({ entries }: { readonly entries: readonly WeightEntryView[] }): JSX.Element {
  const [ref, width] = useMeasuredWidth(entries.length > 0);
  const captionId = useId();
  if (entries.length === 0) {
    return (
      <div className="text-sm text-slate-800">
        <p className="font-semibold">Sin mediciones de peso.</p>
        <p className="text-text-muted">Registra el primer peso para ver la evolución.</p>
      </div>
    );
  }
  const chart = weightChart(entries, width);
  const { margins } = chart;
  const chronological = [...entries].reverse();
  const first = chronological[0]!.record;
  const last = chronological[chronological.length - 1]!.record;
  const reading =
    chronological.length === 1
      ? `1 medición: ${longDate(first.recordedAt)} (${formatKg(first.weightKg)}).`
      : `${chronological.length} mediciones, de ${longDate(first.recordedAt)} (${formatKg(first.weightKg)}) a ${longDate(last.recordedAt)} (${formatKg(last.weightKg)}).`;
  const label = `Evolución de peso en kilogramos según la fecha, eje vertical «Peso (kg)», eje horizontal «Fecha». ${reading} Mínimo ${chart.minLabel}, máximo ${chart.maxLabel}.`;
  const plotRight = chart.width - margins.right;
  const plotBottom = chart.height - margins.bottom;
  const midY = margins.top + (plotBottom - margins.top) / 2;
  return (
    <figure ref={ref} className="w-full">
      <svg
        role="img"
        aria-label={label}
        aria-describedby={captionId}
        viewBox={`0 0 ${chart.width} ${chart.height}`}
        className="h-auto w-full rounded-2xl border border-slate-200 bg-white"
      >
        <g aria-hidden="true" fontSize={12} fontWeight={500}>
          {chart.yTicks.map((t) => (
            <line key={`gy-${t.y}`} x1={margins.left} x2={plotRight} y1={t.y} y2={t.y} className="stroke-slate-200" strokeWidth={1} />
          ))}
          <line x1={margins.left} x2={margins.left} y1={margins.top} y2={plotBottom} className="stroke-slate-500" strokeWidth={1} />
          <line x1={margins.left} x2={plotRight} y1={plotBottom} y2={plotBottom} className="stroke-slate-500" strokeWidth={1} />
          {chart.yTicks.map((t) => (
            <text key={`ty-${t.y}`} x={margins.left - 8} y={t.y} textAnchor="end" dominantBaseline="middle" className="fill-text-muted">
              {t.label}
            </text>
          ))}
          {chart.xTicks.map((t) => (
            <g key={`tx-${t.x}`}>
              <line x1={t.x} x2={t.x} y1={plotBottom} y2={plotBottom + 4} className="stroke-slate-500" strokeWidth={1} />
              <text x={t.labelX} y={plotBottom + 20} textAnchor="middle" className="fill-text-muted">
                {t.label}
              </text>
            </g>
          ))}
          <text x={12} y={midY} textAnchor="middle" transform={`rotate(-90 12 ${midY})`} fontWeight={600} className="fill-text-primary">
            Peso (kg)
          </text>
          <text x={margins.left + (plotRight - margins.left) / 2} y={chart.height - 8} textAnchor="middle" fontWeight={600} className="fill-text-primary">
            Fecha
          </text>
        </g>
        <path d={chart.path} fill="none" className="stroke-primary" strokeWidth={2} />
        {chart.points.map((p) => (
          <circle key={`${p.x}-${p.y}-${p.label}`} cx={p.x} cy={p.y} r={5} strokeWidth={2} className="fill-primary stroke-white" />
        ))}
      </svg>
      <figcaption id={captionId} className="text-sm text-text-muted">
        Mínimo {chart.minLabel} · Máximo {chart.maxLabel}. Los valores exactos están en la tabla «Evolución de peso».
      </figcaption>
    </figure>
  );
}

export function WeightTable({ entries, actionsFor }: {
  readonly entries: readonly WeightEntryView[];
  /** Acciones por fila (editar, eliminar) cuando la ficha las ofrece; sin ellas no hay columna (REQ-BOR-003). */
  readonly actionsFor?: (entry: WeightEntryView) => ReactNode;
}): JSX.Element {
  const rows = weightRows(entries);
  return (
    <div role="region" aria-label="Evolución de peso (desplazable)" tabIndex={0} className="overflow-x-auto rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
      <table className="min-w-full text-left text-sm">
        <caption className="sr-only">Evolución de peso</caption>
        <thead>
          <tr className="border-b border-slate-400">
            <th scope="col" className="px-2 py-1 font-semibold">Fecha</th>
            <th scope="col" className="px-2 py-1 font-semibold">Peso</th>
            <th scope="col" className="px-2 py-1 font-semibold">Variación (kg)</th>
            <th scope="col" className="px-2 py-1 font-semibold">Variación (%)</th>
            {actionsFor === undefined ? null : <th scope="col" className="px-2 py-1 font-semibold">Acciones</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, index) => (
            <tr key={r.id} className="border-b border-slate-200">
              <td className="px-2 py-1 tabular-nums">{r.date}</td>
              <td className="whitespace-nowrap px-2 py-1 tabular-nums">{r.weight}</td>
              <td className="whitespace-nowrap px-2 py-1 tabular-nums">{r.deltaKg}</td>
              <td className="whitespace-nowrap px-2 py-1 tabular-nums">{r.deltaPercent}</td>
              {actionsFor === undefined ? null : <td className="px-2 py-1">{actionsFor(entries[index]!)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
