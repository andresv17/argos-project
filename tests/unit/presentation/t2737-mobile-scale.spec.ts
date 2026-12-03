/**
 * T2737 (020, Bloque E): escala movil por tokens (`tailwind.config.ts` + `styles.css`): radios, relleno de tarjeta y titular de la ficha bajan en < 768 px; el cuerpo
 * se queda en >= 14 px (sin tocar el `font-size` raiz) y el area tactil minima es 44 px. Inspeccion de fuente (sin jsdom).
 *
 * @implements REQ-RSP20-005
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import config from '../../../tailwind.config.ts';

const css = readFileSync('src/presentation/web/styles.css', 'utf8');
const rem = (name: string, block: string): number => Number(new RegExp(`--${name}:\\s*([\\d.]+)rem`).exec(block)?.[1]);
const desktop = /:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
const mobile = /@media \(max-width: 767px\)\s*\{\s*:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';

describe('T2737 escala movil por tokens [REQ-RSP20-005]', () => {
  it('[REQ-RSP20-005] los tokens de radio, tarjeta y titular son menores en movil que en escritorio', () => {
    for (const t of ['radius-hero', 'radius-panel', 'radius-block', 'space-card', 'text-pet-title']) expect(rem(t, mobile)).toBeLessThan(rem(t, desktop));
  });
  it('[REQ-RSP20-005] el cuerpo no baja de 14 px: el font-size raiz no se reduce y el titular movil no es menor que 2rem', () => {
    expect(css).not.toMatch(/html\s*\{[^}]*font-size/);
    expect(css).not.toMatch(/@media[^{]*\{\s*(?:html|body)\s*\{[^}]*font-size/);
    expect(rem('text-pet-title', mobile)).toBeGreaterThanOrEqual(2);
  });
  it('[REQ-RSP20-005] tailwind.config expone los tokens (rounded-hero/panel/block, p-card, text-pet-title) y el minimo tactil de 44 px', () => {
    const ext = config.theme?.extend as Record<string, Record<string, unknown>>;
    expect(ext['borderRadius']).toMatchObject({ hero: 'var(--radius-hero)', panel: 'var(--radius-panel)', block: 'var(--radius-block)' });
    expect(ext['spacing']).toMatchObject({ card: 'var(--space-card)' });
    expect(JSON.stringify(ext['fontSize'])).toContain('var(--text-pet-title)');
    expect(ext['minHeight']).toMatchObject({ 'touch-min': '2.75rem', touch: '3rem' });
  });
  it('[REQ-RSP20-005] la ficha usa los tokens: titular text-pet-title y tarjetas p-card', () => {
    const src = readFileSync('src/presentation/web/components/PetDashboard.tsx', 'utf8');
    expect(src).toContain('text-pet-title');
    expect(src).not.toMatch(/text-5xl[^"]*md:text-8xl/);
    expect(src).toMatch(/STAT_CARD = '[^']*\bp-card\b/);
  });
});
