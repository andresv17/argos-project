/** 024 T4082 (REQ-ABO24-001, REQ-ABO24-002, EDGE-024-015, SC-024-009): «Acerca de» sin imagen o con imagen rota no deja contenedor ni signo «?». */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AboutContent } from '../../../src/presentation/web/pages/AboutPage.tsx';

const render = (photoUrl: string | null): string => renderToStaticMarkup(h(AboutContent, { about: { bodyMarkdown: 'Hola', photoUrl, photoAlt: 'Pie' } }));
const web = readFileSync('src/presentation/web/pages/AboutPage.tsx', 'utf8');
const admin = readFileSync('src/presentation/admin/AboutPanel.tsx', 'utf8');

describe('t4082 Acerca de sin imagen (024)', () => {
  it('[REQ-ABO24-002] sin imagen no se dibuja figura, imagen ni pie', () => {
    const html = render(null);
    expect(html).not.toContain('<figure');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('figcaption');
  });
  it('[REQ-ABO24-002, EDGE-024-015] la imagen web se oculta por completo en onError y no usa el fallback de Escenas', () => {
    expect(web).toMatch(/onError=\{\(\) => setFailed\(true\)\}/);
    expect(web).toContain('if (failed) return null;');
    expect(web).not.toMatch(/SceneBlock|Scene[A-Za-z]*Fallback/);
    expect(render('/api/about/photo?v=2')).toContain('<figure');
  });
  it('[REQ-ABO24-001] /admin oculta la imagen ante onError y muestra el estado neutro sin signo «?»', () => {
    expect(admin).toMatch(/onError=\{\(\) => setBrokenUrl\(saved\.photoUrl\)\}/);
    expect(admin).toContain('brokenUrl !== saved.photoUrl');
    expect(admin).toContain('Aún no hay foto.');
    expect(admin).not.toMatch(/>\s*\?\s*</);
  });
});
