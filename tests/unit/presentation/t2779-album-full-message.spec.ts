/** 020 T2779 (REQ-MED20-007): mensaje de álbum lleno «N de 10 fotos. Elimina alguna foto.» con el tope de getAlbumLimits. */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { albumFullText, mediaProblemMessage } from '../../../src/presentation/web/media-view.ts';
import { PhotoAlbumView, type PhotoAlbumViewProps } from '../../../src/presentation/web/components/PhotoAlbum.tsx';

const base = { petName: 'Luna', items: [], urls: {}, page: 1, total: 10, status: 'READY', error: null, onPage: () => undefined, onImageError: () => undefined } as PhotoAlbumViewProps;
const view = (photoCount: number, maxPhotosPerPet: number): string => renderToStaticMarkup(h(PhotoAlbumView, { ...base, limits: { photoCount, maxPhotosPerPet } as never }));

describe('t2779 álbum lleno', () => {
  it('[REQ-MED20-007] texto exacto con el tope recibido', () => {
    expect(albumFullText(10, 10)).toBe('10 de 10 fotos. Elimina alguna foto.');
    expect(albumFullText(24, 24)).toBe('24 de 24 fotos. Elimina alguna foto.');
  });
  it('la vista lo muestra, sin la frase de Historial / archivos', () => {
    const html = view(10, 10);
    expect(html).toContain('Álbum lleno');
    expect(html).toContain('<p>10 de 10 fotos. Elimina alguna foto.</p>');
    expect(html).not.toContain('Historial');
    expect(view(9, 10)).not.toContain('Álbum lleno');
  });
  it('el aviso del 409 sigue siendo el del catálogo de la 005 (contrato, no se toca)', () => {
    expect(mediaProblemMessage('ERR-MEDIA-ALBUM-LIMIT')).toContain('Elimina alguna foto');
  });
});
