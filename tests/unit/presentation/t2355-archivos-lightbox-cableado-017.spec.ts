import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ClinicalFilesPanelView, type ClinicalFilesPanelViewProps } from '../../../src/presentation/web/components/ClinicalFilesPanel.tsx';

/**
 * H-T2355-1 (Feature 017, S6 «Archivos»; REQ-MED17-001, SC-017-007): «Historial / archivos» (ClinicalFilesPanel) monta el ImageLightbox para imagenes y conserva el visor en linea para el PDF.
 * Render estatico: el boton «Ver» de la imagen lleva la etiqueta de la superficie FILES y no dispara `onView`; el PDF mantiene «Ver <nombre>»; sin `onResolveImage` todo vuelve al visor.
 *
 * @implements REQ-MED17-001, SC-017-007
 */
const PET = '44444444-4444-4444-8444-444444444401';
const PDF = { id: '55555555-5555-4555-8555-555555555501', petId: PET, kind: 'FILE', mime: 'application/pdf', sizeBytes: 2048, originalName: 'hemograma.pdf', createdAt: '2026-11-12T10:00:00.000Z' } as const;
const IMG = { ...PDF, id: '55555555-5555-4555-8555-555555555502', mime: 'image/png', originalName: 'foto-visor.png' } as const;
const noop = (): void => undefined;

function render(extra: Partial<ClinicalFilesPanelViewProps>): string {
  const props: ClinicalFilesPanelViewProps = {
    items: [PDF, IMG], total: 2, page: 1, canUpload: false, canDelete: false, uploading: false, chosenName: null, error: null, viewer: null, confirmDeleteId: null,
    onChoose: noop, onUpload: noop, onView: noop, onCloseViewer: noop, onAskDelete: noop, onConfirmDelete: noop, onCancelDelete: noop, onPage: noop, ...extra,
  };
  return renderToStaticMarkup(h(ClinicalFilesPanelView, props));
}

describe('H-T2355-1 ClinicalFilesPanel cablea el ImageLightbox (S6)', () => {
  it('[REQ-MED17-001] con onResolveImage la imagen y el PDF conservan un boton «Ver <nombre>» accesible, sin visor en linea abierto', () => {
    const markup = render({ onResolveImage: () => Promise.resolve('https://media.example/x') });
    expect(markup).toContain('aria-label="Ver hemograma.pdf"');
    expect(markup).toMatch(/<button[^>]*aria-label="[^"]*foto-visor\.png"[^>]*>/);
    expect(markup).not.toContain('<dialog');
    expect(markup).not.toContain('Visor de');
  });

  it('[REQ-MED17-001] el contenedor entrega onResolveImage con un acceso nuevo (api.access) y la vista importa el ImageLightbox unico', () => {
    const source = readFileSync('src/presentation/web/components/ClinicalFilesPanel.tsx', 'utf8');
    expect(source).toContain("import { ImageLightbox } from './ImageLightbox.tsx'");
    expect(source).toMatch(/opensInLightbox\('FILES', item\.mime\)/);
    expect(source).toMatch(/onResolveImage=\{async \(item\) => \(await api\.access\(petId, item\.id\)\)\.url\}/);
  });

  it('[REQ-MED17-001] sin onResolveImage la vista conserva el boton «Ver» del visor en linea para la imagen', () => {
    const markup = render({});
    expect(markup).toContain('aria-label="Ver foto-visor.png"');
  });
});
