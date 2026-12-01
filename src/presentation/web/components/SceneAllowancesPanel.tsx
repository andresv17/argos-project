/**
 * «Tus generaciones» (feature 017, T2416; acta `/sati` T2402 §2): remanentes PROPIOS del usuario con `getSceneAllowances`. Las dos primeras filas (cuota propia y cupo de la plataforma) siempre visibles; el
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
  const main = rows.filter((r) => r.id === 'userQuota' || r.id === 'platformQuota');
  const abuse = rows.filter((r) => r.id !== 'userQuota' && r.id !== 'platformQuota');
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
      {list(main)}
      {abuse.length === 0 ? null : (
        <details {...(anyExhausted ? { open: true } : {})} className="text-sm text-slate-900">
          <summary className="min-h-12 cursor-pointer py-3 font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2">{anyExhausted ? ALW_DETAILS_SUMMARY_EXHAUSTED : ALW_DETAILS_SUMMARY}</summary>
          {list(abuse)}
        </details>
      )}
    </section>
  );
}
