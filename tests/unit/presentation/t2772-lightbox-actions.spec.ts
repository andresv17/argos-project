/** 020 T2772 (REQ-MED20-001, EDGE-020-003): acciones del lightbox: descargar, cerrar y anterior/siguiente (ocultos con una sola foto). */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ImageLightboxView } from '../../../src/presentation/web/components/ImageLightbox.tsx';
import { LIGHTBOX_COPY, lightboxDownloadName, neighborIndex } from '../../../src/presentation/web/image-lightbox.ts';
import { readFileSync } from 'node:fs';

const noop = (): void => undefined;
const ready = { status: 'READY', attempt: 1, autoRetried: 0, error: null } as const;
const render = (extra: Record<string, unknown> = {}): string =>
  renderToStaticMarkup(h(ImageLightboxView, { idPrefix: 'lb', state: ready, title: 'Foto 2 de 3 de Luna', alt: 'Foto 2 de 3 de Luna', src: '/img.jpg', onClose: noop, onRetry: noop, onImageLoad: noop, onImageError: noop, ...extra } as never));

describe('t2772 acciones del lightbox', () => {
  it('con una sola foto: sin Anterior/Siguiente; con Descargar, Cerrar y zoom', () => {
    const html = render();
    expect(html).not.toContain(`>${LIGHTBOX_COPY.prev}<`);
    expect(html).not.toContain(`>${LIGHTBOX_COPY.next}<`);
    expect(html).toContain(`>${LIGHTBOX_COPY.download}<`);
    expect(html).toContain(`>${LIGHTBOX_COPY.close}`);
    expect(html).toContain(`aria-label="${LIGHTBOX_COPY.zoomIn}"`);
    expect(html).toContain(`aria-label="${LIGHTBOX_COPY.zoomOut}"`);
    expect(html).toContain(`role="toolbar" aria-label="${LIGHTBOX_COPY.toolbar}"`);
  });
  it('con vecinos aparecen Anterior y Siguiente', () => {
    const html = render({ onPrev: noop, onNext: noop });
    expect(html).toContain(`>${LIGHTBOX_COPY.prev}<`);
    expect(html).toContain(`>${LIGHTBOX_COPY.next}<`);
    expect(render({ onNext: noop })).not.toContain(`>${LIGHTBOX_COPY.prev}<`);
  });
  it('sin imagen lista (cargando o con error) no hay barra de acciones', () => {
    expect(render({ state: { status: 'LOADING', attempt: 1, autoRetried: 0, error: null } })).not.toContain('role="toolbar"');
    expect(render({ state: { status: 'ERROR', attempt: 1, autoRetried: 0, error: 'GONE' } })).not.toContain('role="toolbar"');
  });
  it('vecinos dentro de la tanda; una sola foto no tiene', () => {
    expect([neighborIndex(0, 1, 1), neighborIndex(0, 1, -1)]).toEqual([null, null]);
    expect([neighborIndex(0, 3, -1), neighborIndex(0, 3, 1), neighborIndex(2, 3, 1), neighborIndex(2, 3, -1)]).toEqual([null, 1, null, 1]);
  });
  it('nombre de descarga: sin caracteres de ruta y con extensión por tipo', () => {
    expect(lightboxDownloadName('Foto 1 de 3 de Luna, subida el 17 nov 2026', 'image/webp')).toBe('Foto 1 de 3 de Luna, subida el 17 nov 2026.webp');
    expect(lightboxDownloadName('../../etc/passwd', 'image/png')).toBe('.. .. etc passwd.png');
    expect(lightboxDownloadName('   ', 'text/plain')).toBe('imagen.jpg');
  });
  it('la revocación del blob es diferida y sin temporizadores (REQ-UI-002)', () => {
    const src = readFileSync('src/presentation/web/lightbox-download.ts', 'utf8');
    expect(readFileSync('src/presentation/web/components/ImageLightbox.tsx', 'utf8')).toContain('downloadLightboxImage(src, title)');
    expect(src).not.toMatch(/\bsetTimeout\b|\bsetInterval\b/);
    expect(src).toContain("addEventListener('pagehide', revokeLast)");
    expect(src).not.toMatch(/anchor\.click\(\);\s*URL\.revokeObjectURL/);
  });
  it('el álbum conecta Anterior/Siguiente solo cuando hay vecino', () => {
    const album = readFileSync('src/presentation/web/components/PhotoAlbum.tsx', 'utf8');
    expect(album).toContain('neighborIndex(index, items.length, -1)');
    expect(album).toContain('neighborIndex(index, items.length, 1)');
  });
});
