/**
 * T2736 (020, Bloque E): el riel de mascotas es compacto en movil (indicador de alertas en vez de la linea larga; texto completo como nombre accesible y tooltip) y mantiene la linea completa desde md.
 * Sin jsdom: renderToStaticMarkup.
 *
 * @implements REQ-RSP20-004
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { compactAlertsText, PetCardList } from '../../../src/presentation/web/components/PetCards.tsx';
import { alertsLine } from '../../../src/presentation/web/view-model.ts';
import { card } from './presentation-fixtures.ts';

const noop = (): void => undefined;
const withCard = (role: 'OWNER' | 'READER'): string => renderToStaticMarkup(h(PetCardList, { cards: [card('p1', 'Luna', { role })], activePetId: 'p1', onSelect: noop }));

describe('T2736 riel compacto en movil [REQ-RSP20-004]', () => {
  it('[REQ-RSP20-004] el indicador compacto muestra el total y su nombre accesible/tooltip es la linea completa', () => {
    const html = withCard('OWNER');
    const full = alertsLine({ overdueCount: 1, dueSoonCount: 2, upToDateCount: 0, totalActiveAlerts: 3 });
    expect(html).toContain(`role="img" aria-label="${full}" title="${full}"`);
    expect(html).toMatch(/data-alert-compact=""[^>]*class="[^"]*\bmd:hidden\b[^"]*"><span aria-hidden="true">3<\/span>/);
  });
  it('[REQ-RSP20-004] la linea completa y el detalle largo solo se ven desde md (hidden md:inline)', () => {
    const html = withCard('OWNER');
    expect(html).toMatch(/class="hidden whitespace-nowrap[^"]*md:inline[^"]*">Alertas: 1 vencida · 2 próximas</);
    expect(html).toMatch(/class="hidden text-xs tabular-nums md:inline[^"]*">Perro/);
  });
  it('[REQ-RSP20-004] total 0 muestra ✓ y sin permiso de alertas no hay indicador (T2721 se conserva)', () => {
    expect(compactAlertsText({ overdueCount: 0, dueSoonCount: 0 })).toBe('✓');
    expect(compactAlertsText({ overdueCount: 2, dueSoonCount: 0 })).toBe('2');
    expect(withCard('READER')).not.toContain('data-alert-compact');
  });
  it('[REQ-RSP20-004] cada opcion conserva 48 px de alto (min-h-12) y el nombre sigue visible', () => {
    const html = withCard('OWNER');
    expect(html).toMatch(/role="option"[^>]*class="[^"]*\bmin-h-12\b/);
    expect(html).toContain('>Luna<');
  });
});
