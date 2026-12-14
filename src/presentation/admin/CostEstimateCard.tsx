/**
 * Tarjeta «Costo mensual estimado» de /admin → Parámetros (024, Bloque N, T4154, #182; prototipo T4151). Desglose en USD que se recalcula al editar cualquier tope, incluso antes de guardar;
 * «Cancelar cambios» vuelve a los vigentes. Solo lectura de parámetros: el guardado vive en cada tarjeta. *N* es un campo del cliente (1..100 000, defecto 100) que no se persiste.
 *
 * @implements REQ-COS24-002, REQ-COS24-003, EDGE-024-013, INV-024-007, SC-024-012
 */
import { useEffect, useMemo, useState } from 'react';
import { AdminCard } from './AdminCard.tsx';
import { StatusBubble } from './StatusBubble.tsx';
import { FIELD, FIELD_LABEL, OUTLINE } from './param-ui.tsx';
import { estimateMonthlyUserCost, parseProjectedUsers, PROJECTED_USERS_DEFAULT } from './monthly-cost-estimate.ts';
import { fetchUsers } from './users-api.ts';
import type { ParameterView } from './parameters-api.ts';
import type { LimitItemView } from './scene-limits-view.ts';
import {
  COST_CANCEL,
  COST_CARD_PURPOSE,
  COST_CARD_TITLE,
  COST_DRAFT_BODY,
  COST_DRAFT_KEYS,
  COST_DRAFT_LABEL,
  COST_DRAFT_TITLE,
  COST_EMAILS_HINT,
  COST_INCOMPLETE,
  COST_NO_RATE,
  COST_N_HINT,
  COST_N_INVALID,
  COST_TOKENS_NOTE,
  buildCostInputs,
  currentDrafts,
  isDirty,
  type CostDraftKey,
  type CostDrafts,
} from './cost-estimate-view.ts';

export function CostEstimateCard({ params, limits, existingUsers: preloaded }: { readonly params: readonly ParameterView[]; readonly limits: readonly LimitItemView[]; readonly existingUsers?: number }): JSX.Element {
  const base = useMemo(() => currentDrafts(params), [params]);
  const [drafts, setDrafts] = useState<CostDrafts>(base);
  const [nText, setNText] = useState(String(PROJECTED_USERS_DEFAULT));
  const [existing, setExisting] = useState<number | null>(preloaded ?? null);
  useEffect(() => setDrafts((d) => (isDirty(d, base) ? d : base)), [base]);
  useEffect(() => {
    if (preloaded !== undefined) return;
    let alive = true;
    void fetchUsers({ q: '', status: 'ACTIVE', cursor: null }).then((r) => alive && r.kind === 'OK' && setExisting(r.value.total));
    return () => {
      alive = false;
    };
  }, [preloaded]);
  const n = parseProjectedUsers(nText);
  const estimate = estimateMonthlyUserCost(buildCostInputs({ params, limits, existingUsers: existing ?? 0, projectedUsers: n ?? PROJECTED_USERS_DEFAULT }, drafts));
  const dirty = isDirty(drafts, base);
  const incomplete = estimate.items.some((i) => i.missingRate);
  return (
    <AdminCard titleId="cost-heading" title={COST_CARD_TITLE} purpose={COST_CARD_PURPOSE} testId="cost-estimate">
      {dirty ? (
        <div data-testid="cost-draft">
          <StatusBubble variant="guide">
            <strong>{COST_DRAFT_TITLE}</strong> {COST_DRAFT_BODY}
          </StatusBubble>
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {COST_DRAFT_KEYS.map((k: CostDraftKey) => (
          <div key={k} className="grid gap-1">
            <label htmlFor={`cost-${k}`} className={FIELD_LABEL}>
              {COST_DRAFT_LABEL[k].label}
            </label>
            <input id={`cost-${k}`} type="text" inputMode="numeric" value={drafts[k]} onChange={(e) => setDrafts({ ...drafts, [k]: e.target.value })} className={FIELD} />
            <span className="text-sm text-text-muted">{COST_DRAFT_LABEL[k].help}</span>
          </div>
        ))}
      </div>
      <p className="text-sm text-text-muted">{COST_EMAILS_HINT}</p>
      <button type="button" className={OUTLINE} disabled={!dirty} onClick={() => setDrafts(base)}>
        {COST_CANCEL}
      </button>
      <ul data-testid="cost-items" className="grid gap-0">
        {estimate.items.map((item) => (
          <li key={item.key} className="flex flex-wrap items-baseline justify-between gap-3 border-t border-slate-200 py-2">
            <span>
              {item.label}
              {item.missingRate ? <span className="ml-2 rounded-full border border-slate-400 bg-slate-100 px-2 text-sm font-semibold text-text-primary">{COST_NO_RATE}</span> : null}
            </span>
            <span className="font-bold tabular-nums">{item.usd}</span>
          </li>
        ))}
      </ul>
      <div aria-live="polite" className="grid gap-1 rounded-2xl bg-slate-50 p-3">
        <span className="text-sm text-text-muted">Total mensual por usuario</span>
        <span data-testid="cost-total" className="text-2xl font-bold tabular-nums text-midnight">
          {estimate.totalUsd}
        </span>
        {incomplete ? <span className="text-sm text-text-muted">{COST_INCOMPLETE}</span> : null}
      </div>
      <div aria-live="polite" className="grid gap-1">
        <h4 className="font-semibold text-text-primary">Tope para los usuarios existentes</h4>
        <span className="text-sm text-text-muted">{existing === null ? '—' : existing.toLocaleString('es-CO')} cuentas activas leídas de /admin.</span>
        <span data-testid="cost-cap" className="font-bold tabular-nums">
          {existing === null ? '—' : estimate.existingUsersCapUsd}
        </span>
      </div>
      <div className="grid gap-1">
        <h4 className="font-semibold text-text-primary">Proyección</h4>
        <label htmlFor="cost-n" className={FIELD_LABEL}>
          Usuarios activos proyectados (N)
        </label>
        <input id="cost-n" type="text" inputMode="numeric" value={nText} aria-invalid={n === null ? 'true' : undefined} onChange={(e) => setNText(e.target.value)} className={FIELD} />
        <span className="text-sm text-text-muted">{n === null ? COST_N_INVALID : COST_N_HINT}</span>
        <span aria-live="polite" data-testid="cost-projected" className="font-bold tabular-nums">
          {estimate.projectedUsd}
        </span>
      </div>
      <p className="text-sm text-text-muted">{COST_TOKENS_NOTE}</p>
    </AdminCard>
  );
}
