/** 020 T2778 (REQ-MED20-006, EDGE-020-007, AD-20-11): la selección múltiple del Álbum admite min(10, cupo); lo sobrante se descarta con aviso y no se encola. */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ALBUM_BATCH_MAX, planAlbumBatch } from '../../../src/presentation/web/album-batch.ts';
import { PhotoAlbumView, type PhotoAlbumViewProps } from '../../../src/presentation/web/components/PhotoAlbum.tsx';

const limits = (photoCount: number, maxPhotosPerPet = 10): { photoCount: number; maxPhotosPerPet: number } => ({ photoCount, maxPhotosPerPet });

describe('t2778 tanda del Álbum', () => {
  it('el tope por tanda es 10', () => {
    expect(ALBUM_BATCH_MAX).toBe(10);
  });
  it('EDGE-020-007: 7 fotos y selección de 6: se aceptan 3 y se avisa de las 3 descartadas', () => {
    const plan = planAlbumBatch(6, limits(7));
    expect([plan.accept, plan.discarded]).toEqual([3, 3]);
    expect(plan.notice).toBe('Elegiste 6 fotos; se agregaron las primeras 3 (es lo que cabe en el álbum). Las otras 3 no se subieron.');
  });
  it('[REQ-MED20-006] 0 fotos y selección de 14: se aceptan 10 y se descartan 4 (tope de la tanda)', () => {
    const plan = planAlbumBatch(14, limits(0, 24));
    expect([plan.accept, plan.discarded]).toEqual([10, 4]);
    expect(plan.notice).toBe('Elegiste 14 fotos; se agregaron las primeras 10 (el máximo por tanda es 10). Las otras 4 no se subieron.');
    expect(plan.notice).toContain('Las otras 4 no se subieron');
  });
  it('el cupo sale de getAlbumLimits, no de un 10 cableado', () => {
    expect(planAlbumBatch(5, limits(0, 24)).accept).toBe(5);
    expect(planAlbumBatch(12, limits(20, 24)).accept).toBe(4);
  });
  it('sin sobrante no hay aviso; sin límites cargados solo rige el tope de la tanda; singular correcto', () => {
    expect(planAlbumBatch(4, limits(0, 24))).toEqual({ accept: 4, discarded: 0, notice: null });
    expect(planAlbumBatch(12, null).accept).toBe(10);
    expect(planAlbumBatch(0, limits(0))).toEqual({ accept: 0, discarded: 0, notice: null });
    expect(planAlbumBatch(2, limits(9)).notice).toBe('Elegiste 2 fotos; se agregó la primera (es lo que cabe en el álbum). La otra no se subió.');
  });
  it('el contenedor descarta lo sobrante antes de encolar y la vista anuncia el aviso', () => {
    const src = readFileSync('src/presentation/web/components/PhotoAlbum.tsx', 'utf8');
    expect(src).toContain('planAlbumBatch(picked.length, limits)');
    expect(src).not.toContain('const extra: UploadEntry[]');
    const base = { petName: 'Luna', items: [], urls: {}, page: 1, total: 0, status: 'READY', error: null, onPage: () => undefined, onImageError: () => undefined } as PhotoAlbumViewProps;
    const html = renderToStaticMarkup(h(PhotoAlbumView, { ...base, batchNotice: 'Elegiste 6 fotos; aviso.' }));
    expect(html).toMatch(/<div[^>]*role="status"[^>]*>(?:<svg[\s\S]*?<\/svg><div[^>]*><span[^>]*>[^<]*<\/span>)Elegiste 6 fotos; aviso\.<\/div>/);
    expect(renderToStaticMarkup(h(PhotoAlbumView, base))).not.toContain('Elegiste');
  });
});
