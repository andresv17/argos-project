/**
 * 020 — Decisión de Neo (Q-B4 = QR): el editor de alergias críticas vive en la pestaña QR
 * y sale de Compartir. Prueba estructural sobre PetsPage (los slots son JSX literal).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const PAGE = readFileSync('src/presentation/web/pages/PetsPage.tsx', 'utf8');
const slot = (name: 'shareSlot' | 'qrSlot'): string => {
  const start = PAGE.indexOf(`${name}: (`);
  expect(start).toBeGreaterThan(-1);
  return PAGE.slice(start, PAGE.indexOf('</>', start));
};

describe('t2758b alergias críticas en la pestaña QR', () => {
  it('el editor está en qrSlot, junto al panel de la ficha QR', () => {
    const qr = slot('qrSlot');
    expect(qr).toMatch(/<CriticalAllergiesEditor[^\n]*petId=\{dashboard\.profile\.id\}/);
    expect(qr).toContain('<EmergencyCardPanel');
  });
  it('el editor ya no está en shareSlot; el aviso y el panel de Compartir siguen', () => {
    const share = slot('shareSlot');
    expect(share).not.toContain('CriticalAllergiesEditor');
    expect(share).toContain('<ShareMultiPetNotice');
    expect(share).toContain('<ShareLinksPanel');
  });
  it('qrSlot conserva el aviso de foto pública', () => {
    expect(slot('qrSlot')).toContain('<QrPublicPhotoNotice');
  });
});
