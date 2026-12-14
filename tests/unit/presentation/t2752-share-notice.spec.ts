/**
 * T2752 (020, Bloque B, `[GH:#134]`): aviso literal visible en «Compartir» para compartir varias mascotas desde el tipi.
 *
 * @implements REQ-QRF20-003
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SHARE_MULTI_PET_NOTICE, ShareMultiPetNotice } from '../../../src/presentation/web/components/PetQrNotices.tsx';

describe('T2752 aviso de Compartir [REQ-QRF20-003]', () => {
  it('[REQ-QRF20-003] el texto es exactamente el fijado por la spec', () => {
    expect(SHARE_MULTI_PET_NOTICE).toBe('Si quieres compartir la información de varias de tus mascotas, puedes hacerlo desde tu Manada.');
  });
  it('[REQ-QRF20-003] se dibuja visible (parrafo, sin hidden ni sr-only)', () => {
    const markup = renderToStaticMarkup(h(ShareMultiPetNotice));
    expect(markup).toContain(`>${SHARE_MULTI_PET_NOTICE}</p>`);
    expect(markup).not.toMatch(/\bhidden\b|sr-only/);
  });
  it('[REQ-QRF20-003] PetsPage lo monta al inicio del shareSlot, antes del panel de enlaces', () => {
    const src = readFileSync('src/presentation/web/pages/PetsPage.tsx', 'utf8');
    const slot = src.slice(src.indexOf('shareSlot:'));
    expect(slot.indexOf('<ShareMultiPetNotice />')).toBeGreaterThan(-1);
    expect(slot.indexOf('<ShareMultiPetNotice />')).toBeLessThan(slot.indexOf('<ShareLinksPanel'));
  });
});
