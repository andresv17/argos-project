/**
 * T2756 (020, Bloque B, `[GH:#134]`): `EmergencyPublicPage` muestra la foto de la mascota cuando `photoUrl` no es `null` (sin marco ni texto cuando es `null`; `alt` descriptivo sin datos privados;
 * `referrerPolicy: 'no-referrer'`). Sin jsdom: `renderToStaticMarkup` del documento presentacional e inspeccion de la fuente.
 *
 * @implements REQ-QRF20-002, EDGE-020-001
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EmergencyPublicDocument, safeEmergencyPhotoUrl } from '../../../src/presentation/web/pages/EmergencyPublicPage.tsx';

const TOKEN = 'A'.repeat(43);
const PHOTO = `/api/emergency/${TOKEN}/photo`;
const BASE = { petName: 'Luna', criticalAllergies: ['Penicilina'], contactPhones: [{ phone: '+573001234567' }] };
const render = (view: Record<string, unknown>): string => renderToStaticMarkup(h(EmergencyPublicDocument, { state: { kind: 'READY', view } as never }));

describe('T2756 foto en la ficha publica [REQ-QRF20-002, EDGE-020-001]', () => {
  it('[REQ-QRF20-002] con photoUrl dibuja una sola imagen con alt descriptivo, no-referrer y la ruta propia', () => {
    const markup = render({ ...BASE, photoUrl: PHOTO });
    expect(markup.match(/<img /g)).toHaveLength(1);
    expect(markup).toContain(`src="${PHOTO}"`);
    expect(markup).toContain('alt="Foto de Luna"');
    expect(markup).toContain('referrerPolicy="no-referrer"');
    expect(markup).toContain('data-testid="emergency-public-photo"');
    expect(markup).not.toMatch(/<a [^>]*photo|download=/);
  });
  it('[EDGE-020-001] con photoUrl null o ausente no hay imagen, marco vacio ni texto sobre la foto (queda el simbolo Tipi)', () => {
    for (const view of [{ ...BASE, photoUrl: null }, BASE]) {
      const markup = render(view);
      expect(markup).not.toContain('<img');
      expect(markup).not.toContain('emergency-public-photo');
      expect(markup).not.toMatch(/sin foto|foto no disponible/i);
      expect(markup).toContain('tipi-simbolo-crema.svg');
    }
  });
  it('[INV-020-003] solo se acepta la forma cerrada de la ruta: otro origen, esquemas peligrosos, tokens cortos o sufijos se ignoran', () => {
    expect(safeEmergencyPhotoUrl(PHOTO)).toBe(PHOTO);
    for (const bad of [null, undefined, '', `https://evil.example${PHOTO}`, `//evil.example${PHOTO}`, 'javascript:alert(1)', `/api/emergency/${'A'.repeat(42)}/photo`, `${PHOTO}?x=1`, `${PHOTO}/`, `/api/emergency/${TOKEN}/photos`, `/api/pets/abc/avatar`, 'data:image/png;base64,AAAA']) {
      expect(safeEmergencyPhotoUrl(bad)).toBeNull();
      expect(render({ ...BASE, photoUrl: bad })).not.toContain('<img');
    }
  });
  it('[REQ-QRF20-002] el alt no lleva datos privados (solo el nombre publico ya visible) y el HTML del nombre se escapa', () => {
    const markup = render({ ...BASE, petName: '"><b>x</b>', photoUrl: PHOTO });
    expect(markup).not.toContain('<b>x</b>');
    expect(markup).not.toMatch(/alt="[^"]*(\+57|Penicilina|@)/);
  });
  it('[EDGE-020-001] si la imagen falla al cargar (foto eliminada: 404) el cuadro desaparece y vuelve el simbolo', () => {
    const src = readFileSync('src/presentation/web/pages/EmergencyPublicPage.tsx', 'utf8');
    expect(src).toContain('onError={() => setFailed(true)}');
    expect(src).toContain('if (failed) return fallback;');
  });
  it('[REQ-QRF20-002] el cliente HTTP publico sigue sin cookie ni referente y la vista admite photoUrl', () => {
    const api = readFileSync('src/presentation/web/emergency-api.ts', 'utf8');
    expect(api).toContain("credentials: 'omit', referrerPolicy: 'no-referrer'");
    expect(api).toContain('readonly photoUrl?: string | null;');
  });
});
