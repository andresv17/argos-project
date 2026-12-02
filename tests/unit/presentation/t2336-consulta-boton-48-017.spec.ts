/**
 * T2336 (Feature 017, `/keymaker`; REQ-MPT17-004, NFR-017-004): el boton «Gestionar en Mis mascotas» del aviso de consulta (variante A, titulares) mide 48 px (`min-h-12`), no 44 (acta /sati T2330 §6.2).
 * La medida real en Chromium va en el e2e `tests/e2e/pulido-017/t2336-bloque-c-mascotas-tipis.spec.ts`; la variante B no tiene boton.
 *
 * @implements REQ-MPT17-004, NFR-017-004
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ConsultBanner } from '../../../src/presentation/web/components/ConsultBanner.tsx';

const noop = (): void => undefined;
const banner = (manageLink: boolean): string => renderToStaticMarkup(h(ConsultBanner, { petName: 'Luna', contextLabel: 'Zeta', manageLink, onManage: noop }));

describe('T2336 boton «Gestionar en Mis mascotas» a 48 px (REQ-MPT17-004)', () => {
  it('variante A: el boton existe y usa min-h-12 (no min-h-11)', () => {
    const button = /<button[^>]*>/.exec(banner(true))?.[0] ?? '';
    expect(button).toMatch(/\bmin-h-12\b/);
    expect(button).not.toMatch(/\bmin-h-11\b/);
  });

  it('variante B: sin boton', () => {
    expect(banner(false)).not.toContain('<button');
  });
});
