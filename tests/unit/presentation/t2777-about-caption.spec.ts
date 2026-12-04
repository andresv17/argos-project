/** 020 T2777 (REQ-MED20-005, Q20-02): «Acerca de» muestra photoAlt como <figcaption> bajo la foto; el panel rotula el campo y conserva el aviso de alt vacío. */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AboutContent } from '../../../src/presentation/web/pages/AboutPage.tsx';
import { ALT_FIELD_LABEL, altWarning } from '../../../src/presentation/admin/AboutPanel.tsx';

const render = (photoUrl: string | null, photoAlt: string): string => renderToStaticMarkup(h(AboutContent, { about: { bodyMarkdown: 'Hola', photoUrl, photoAlt } }));

describe('t2777 pie de la foto en Acerca de', () => {
  it('[REQ-MED20-005] con foto y texto: figcaption visible bajo la foto, escapado, y el alt sigue igual', () => {
    const html = render('/api/about/photo?v=2', 'Equipo "Tipi" <b>');
    expect(html).toMatch(/<figure[^>]*><img[^>]*alt="Equipo &quot;Tipi&quot; &lt;b&gt;"[^>]*\/><figcaption[^>]*>Equipo &quot;Tipi&quot; &lt;b&gt;<\/figcaption><\/figure>/);
  });
  it('sin foto no hay figura ni pie; con foto y texto vacío no hay figcaption', () => {
    expect(render(null, 'Pie sin foto')).not.toContain('figcaption');
    expect(render('/api/about/photo?v=2', '   ')).not.toContain('figcaption');
    expect(render('/api/about/photo?v=2', '')).toContain('alt=""');
  });
  it('el campo del panel se rotula como pie y texto alternativo y el aviso de alt vacío se mantiene', () => {
    expect(ALT_FIELD_LABEL).toBe('Texto debajo de la foto (también es el texto alternativo)');
    expect(readFileSync('src/presentation/admin/AboutPanel.tsx', 'utf8')).toContain('{ALT_FIELD_LABEL}');
    expect(altWarning('/api/about/photo?v=1', '')).toContain('no tiene texto alternativo');
    expect(altWarning(null, '')).toBeNull();
  });
});
