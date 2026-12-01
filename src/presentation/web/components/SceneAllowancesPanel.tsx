/**
 * «Tu disponibilidad» (feature 017, T2416 y T2443; actas `/sati` T2402 §2 y T2440 §5): remanentes PROPIOS del usuario con `getSceneAllowances`. La cuota propia va como frase directa (sin rotulo ni cupo global); el
 * antiabuso va en un `<details>` cerrado que se abre solo si hay un limite agotado. Sin `aria-live` propio, sin barras de progreso, sin USD ni costos; el estado agotado se dice con texto («Agotado»).
 *
 * @implements REQ-BUG17-011, SC-017-018, INV-BUG17-007
 */
import { ALW_DETAILS_SUMMARY, ALW_DETAILS_SUMMARY_EXHAUSTED, ALW_HEADING, ALW_LOAD_FAIL, sceneAllowanceRows } from '../scene-allowances-view.ts';
import { browserRenewal } from '../browser-scheduler.ts';
import type { SceneAllowances } from '../scene-api.ts';

export function SceneAllowancesPanel({ idPrefix, allowances, failed, headingLevel = 3 }: { readonly idPrefix: string; readonly allowances: SceneAllowances | null; readonly failed?: boolean; readonly headingLevel?: 3 | 5 }): JSX.Element | null {
  if (allowances === null) return failed === true ? <p className="text-sm text-slate-800">{ALW_LOAD_FAIL}</p> : null;
  const Title = `h${headingLevel}` as 'h3' | 'h5';
  const headingId = `${idPrefix}-alw-heading`;
  const rows = sceneAllowanceRows(allowances, browserRenewal.now());
  const mine = rows.find((r) => r.id === 'userQuota');
  const abuse = rows.filter((r) => r.id !== 'userQuota');
  const anyExhausted = abuse.some((r) => r.exhausted);
  const list = (items: typeof rows): JSX.Element => (
    <dl className="grid gap-2 text-sm text-slate-900">
      {items.map((r) => (
        <div key={r.id} data-allowance={r.id}>
          <dt className="font-semibold">{r.label}</dt>
          <dd className="m-0">{r.text}</dd>
        </div>
      ))}
    </dl>
  );
  return (
    <section aria-labelledby={headingId} data-testid="scene-allowances" className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3">
      <Title id={headingId} className="text-base font-semibold text-slate-900">
        {ALW_HEADING}
      </Title>
      {mine === undefined ? null : <p data-allowance="userQuota" className="text-sm text-slate-900">{mine.text}</p>}
      {abuse.length === 0 ? null : (
        <details {...(anyExhausted ? { open: true } : {})} className="text-sm text-slate-900">
          <summary className="min-h-12 cursor-pointer py-3 font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2">{anyExhausted ? ALW_DETAILS_SUMMARY_EXHAUSTED : ALW_DETAILS_SUMMARY}</summary>
          {list(abuse)}
        </details>
      )}
    </section>
  );
}
