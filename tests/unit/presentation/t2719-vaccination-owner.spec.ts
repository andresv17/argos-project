/**
 * T2719 (020, Bloque A): «Estado de vacunación» no repite «Dueño» al final del cuadro; queda el de junto a la foto (hero).
 *
 * @implements REQ-UXM20-008
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PetDashboard } from '../../../src/presentation/web/components/PetDashboard.tsx';
import { dashboard } from './presentation-fixtures.ts';

const noop = (): void => undefined;
const asyncNoop = async (): Promise<void> => undefined;
const render = (role: 'OWNER' | 'READER'): string =>
  renderToStaticMarkup(h(PetDashboard, { dashboard: dashboard(role), activeTab: 'weights', onTabChange: noop, onAddRecord: asyncNoop, onEdit: noop, onDelete: noop }));

describe('T2719 «Estado de vacunación» sin «Dueño» repetido [REQ-UXM20-008]', () => {
  it('[REQ-UXM20-008] la tarjeta de vacunación no contiene «Dueño»', () => {
    for (const role of ['OWNER'] as const) {
      // T2721: el READER no ve la tarjeta (sin READ_ALERTS); la prueba aplica a quien la ve.
      const html = render(role);
      const start = html.indexOf('Estado de vacunación');
      expect(start).toBeGreaterThan(-1);
      const card = html.slice(start, html.indexOf('</section>', start));
      expect(card).not.toContain('Dueño');
    }
  });
  it('[REQ-UXM20-008] la vista completa conserva una sola burbuja «Dueño» (la de junto a la foto)', () => {
    for (const role of ['OWNER', 'READER'] as const) expect(render(role).split('Dueño:').length - 1).toBe(1);
  });
});
