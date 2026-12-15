/** 024 T4082 (REQ-ABO24-001, REQ-ABO24-002, EDGE-024-015, SC-024-009): «Acerca de» sin imagen o con imagen rota no deja contenedor ni signo «?». */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';

// Sin DOM en el entorno: `useState` se sustituye por una celda observable para disparar el `onError` REAL de la imagen y volver a pintar el componente.
const cell = vi.hoisted(() => ({ value: false as unknown }));
vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  const useState = (initial: unknown): [unknown, (v: unknown) => void] => [cell.value === false ? initial : cell.value, (v) => { cell.value = v; }];
  return { ...actual, useState, default: { ...actual, useState } };
});
import { readFileSync } from 'node:fs';
import { AboutContent, AboutPhoto } from '../../../src/presentation/web/pages/AboutPage.tsx';

const render = (photoUrl: string | null): string => renderToStaticMarkup(h(AboutContent, { about: { bodyMarkdown: 'Hola', photoUrl, photoAlt: 'Pie' } }));
const web = readFileSync('src/presentation/web/pages/AboutPage.tsx', 'utf8');
const admin = readFileSync('src/presentation/admin/AboutPanel.tsx', 'utf8');

describe('t4082 Acerca de sin imagen (024)', () => {
  it('[REQ-ABO24-002] sin imagen no se dibuja figura, imagen ni pie [SC-024-009]', () => {
    const html = render(null);
    expect(html).not.toContain('<figure');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('figcaption');
  });
  it('[REQ-ABO24-002, EDGE-024-015] la imagen web se oculta por completo ante un error de carga (figura y pie) y no usa el fallback de Escenas', () => {
    expect(render('/api/about/photo?v=2')).toContain('<figure');
    cell.value = false;
    const first = AboutPhoto({ url: '/api/about/photo?v=2', alt: 'Pie de foto' }) as ReactElement<{ children: ReactElement[] }>;
    expect(first.type).toBe('figure');
    const [img, caption] = first.props.children as [ReactElement<{ onError: () => void }>, ReactElement<{ children: string }>];
    expect(img.type).toBe('img');
    expect(caption.type).toBe('figcaption');
    img.props.onError();
    expect(AboutPhoto({ url: '/api/about/photo?v=2', alt: 'Pie de foto' })).toBeNull();
    cell.value = false;
    expect(web).not.toMatch(/SceneBlock|Scene[A-Za-z]*Fallback/);
  });
  it('[REQ-ABO24-001] /admin oculta la imagen ante onError y muestra el estado neutro sin signo «?»', () => {
    expect(admin).toMatch(/onError=\{\(\) => setBrokenUrl\(saved\.photoUrl\)\}/);
    expect(admin).toContain('brokenUrl !== saved.photoUrl');
    expect(admin).toContain('Aún no hay foto.');
    expect(admin).not.toMatch(/>\s*\?\s*</);
  });
});
