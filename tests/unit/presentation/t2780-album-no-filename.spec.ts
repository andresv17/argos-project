/** 020 T2780 (REQ-MED20-008): las tarjetas del Álbum no muestran el nombre del archivo, solo la fecha; el nombre sigue en los datos y en el nombre accesible de «Borrar». */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PhotoAlbumView, type PhotoAlbumViewProps } from '../../../src/presentation/web/components/PhotoAlbum.tsx';

const item = { id: '55555555-5555-4555-8555-555555555501', petId: '11111111-1111-4111-8111-111111111111', kind: 'PHOTO', mime: 'image/jpeg', sizeBytes: 100, originalName: 'IMG_secreto-0042.jpg', createdAt: '2026-11-17T12:00:00.000Z' };
const props = { petName: 'Luna', items: [item], urls: { [item.id]: '/api/x/1' }, page: 1, total: 1, status: 'READY', error: null, canDelete: true, onPage: () => undefined, onImageError: () => undefined } as unknown as PhotoAlbumViewProps;

describe('t2780 tarjetas del álbum sin nombre de archivo', () => {
  const html = renderToStaticMarkup(h(PhotoAlbumView, props));
  it('[REQ-MED20-008] el texto visible de la tarjeta no incluye el nombre; sí la fecha', () => {
    const visible = html.replace(/ aria-label="[^"]*"/g, '').replace(/ alt="[^"]*"/g, '');
    expect(visible).not.toContain('IMG_secreto-0042');
    expect(html).toMatch(/<p class="text-sm font-semibold text-white">\d{1,2} \w+\.? 2026|<p class="text-sm font-semibold text-white">[^<]*2026/);
  });
  it('el nombre accesible de «Borrar» conserva el nombre (ya era accesible)', () => {
    expect(html).toContain('aria-label="Borrar IMG_secreto-0042.jpg"');
  });
  it('el texto alternativo y la miniatura tampoco usan el nombre', () => {
    expect(html).not.toMatch(/alt="[^"]*IMG_secreto/);
    expect(html).not.toMatch(/title="[^"]*IMG_secreto/);
  });
});
