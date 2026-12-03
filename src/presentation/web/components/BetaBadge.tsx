/**
 * Insignia «Beta» discreta (020, T2715, REQ-UXM20-004, AD-20-03): texto único de `brand.ts`, no interactiva, con nombre accesible. `dark` sobre barras oscuras (crema), `light` sobre fondos claros (bosque).
 *
 * @implements REQ-UXM20-004
 */
import { BETA_ARIA_LABEL, BETA_LABEL } from '../brand.ts';

export function BetaBadge({ tone = 'light', className = '' }: { readonly tone?: 'light' | 'dark'; readonly className?: string }): JSX.Element {
  const colors = tone === 'dark' ? 'border-cream/50 text-cream' : 'border-forest/40 text-forest';
  return (
    <span data-testid="beta-badge" role="img" aria-label={BETA_ARIA_LABEL} className={`inline-flex shrink-0 select-none items-center rounded-full border px-2 py-0.5 text-xs font-semibold leading-none ${colors} ${className}`.trim()}>
      <span aria-hidden="true">{BETA_LABEL}</span>
    </span>
  );
}
