/**
 * T2751 (020, Bloque B, `[GH:#134]`): pestana «QR» tras «Album» (`PetSection 'qr'`, `?tab=qr`); `EmergencyCard` sale de «Compartir»; aviso de privacidad de la foto publica (Q20-07 = 2);
 * los enlaces `?tab=compartir` siguen validos (EDGE-020-010). Sin jsdom: `renderToStaticMarkup` e inspeccion de la fuente.
 *
 * @implements REQ-QRF20-001, REQ-QRF20-002, EDGE-020-010
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PetDashboard } from '../../../src/presentation/web/components/PetDashboard.tsx';
import { QR_PUBLIC_PHOTO_NOTICE, QrPublicPhotoNotice } from '../../../src/presentation/web/components/PetQrNotices.tsx';
import { activeTabToUrl, resolveActive, tabButtonId, urlToActiveTab, visibleSections, type SectionFlags } from '../../../src/presentation/web/pet-sections.ts';
import { parseTabState, petAllowance } from '../../../src/presentation/web/use-url-tab-state.ts';
import { dashboard } from './presentation-fixtures.ts';

const noop = (): void => undefined;
const SLOT = (name: string) => h('p', null, `RANURA-${name}`);
const FLAGS: SectionFlags = { showShare: true, showOwners: true, showCare: true, showAlbum: true, showQr: true, showHistory: true, editing: false };
const SLOTS = { mediaSlot: SLOT('ARCHIVOS'), albumSlot: SLOT('ALBUM'), shareSlot: SLOT('SHARE'), ownersSlot: SLOT('OWNERS'), careSlot: SLOT('CARE'), qrSlot: SLOT('QR') };
const render = (activeTab: Parameters<typeof resolveActive>[0], extra: Record<string, unknown> = {}): string =>
  renderToStaticMarkup(h(PetDashboard, { dashboard: dashboard('OWNER'), activeTab, onTabChange: noop, onAddRecord: async () => undefined, onEdit: noop, onDelete: noop, ...SLOTS, ...extra } as never));
const tabsOf = (markup: string): string[] => {
  const list = /<div[^>]*role="tablist"[^>]*aria-label="Secciones de la ficha"[^>]*>(.*?)<\/div>/s.exec(markup)?.[1] ?? '';
  return [...list.matchAll(/<button[^>]*role="tab"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, ''));
};

describe('T2751 pestana QR [REQ-QRF20-001]', () => {
  it('[REQ-QRF20-001] «QR» va justo despues de «Album» y solo con la ranura', () => {
    expect(visibleSections(FLAGS)).toEqual(['registro', 'share', 'owners', 'care', 'album', 'qr']);
    expect(tabsOf(render('weights'))).toEqual(['Registro', 'Compartir con veterinario', 'Propietarios', 'Modo cuidador', 'Álbum', 'QR']);
    expect(tabsOf(render('weights', { qrSlot: undefined }))).toEqual(['Registro', 'Compartir con veterinario', 'Propietarios', 'Modo cuidador', 'Álbum']);
    expect(visibleSections({ ...FLAGS, showQr: undefined })).not.toContain('qr');
  });
  it('[REQ-QRF20-001] la seccion qr muestra solo su ranura; Compartir ya no la lleva', () => {
    const qr = render('qr');
    expect(qr).toContain('RANURA-QR');
    expect(qr).not.toContain('RANURA-SHARE');
    expect(render('share')).not.toContain('RANURA-QR');
    expect(render('share')).toContain('RANURA-SHARE');
  });
  it('[REQ-QRF20-001] deep-link ?tab=qr: URL <-> pestana, id del boton y lista cerrada', () => {
    expect(urlToActiveTab('qr', null)).toBe('qr');
    expect(activeTabToUrl('qr')).toEqual({ tab: 'qr', sub: null });
    expect(tabButtonId('qr', null)).toBe('module-tab-qr');
    expect(resolveActive('qr', FLAGS).section).toBe('qr');
    expect(resolveActive('qr', { ...FLAGS, showQr: false }).section).toBe('registro');
    const allow = petAllowance({ ...FLAGS });
    expect(allow.tabs).toContain('qr');
    expect(parseTabState('?tab=qr', 'pet', allow).tab).toBe('qr');
    expect(petAllowance({ ...FLAGS, showQr: false }).tabs).not.toContain('qr');
  });
  it('[EDGE-020-010] ?tab=compartir sigue valido y resuelve a Compartir (sin 404 ni pestana vacia)', () => {
    expect(urlToActiveTab('compartir', null)).toBe('share');
    const allow = petAllowance({ ...FLAGS });
    expect(parseTabState('?tab=compartir', 'pet', allow).tab).toBe('compartir');
    expect(resolveActive('share', FLAGS).section).toBe('share');
    expect(render('share')).toContain('RANURA-SHARE');
  });
  it('[REQ-QRF20-002] aviso de privacidad visible de la foto principal en la ficha publica (Q20-07 = 2)', () => {
    const markup = renderToStaticMarkup(h(QrPublicPhotoNotice));
    expect(markup).toContain('foto principal');
    expect(markup).toContain(QR_PUBLIC_PHOTO_NOTICE.replace(/,/g, ','));
    expect(markup).not.toMatch(/\bhidden\b|sr-only/);
  });
  it('[REQ-QRF20-001] PetsPage monta EmergencyCardPanel en qrSlot y no en shareSlot', () => {
    const src = readFileSync('src/presentation/web/pages/PetsPage.tsx', 'utf8');
    const qrIndex = src.indexOf('qrSlot:');
    const shareIndex = src.indexOf('shareSlot:');
    expect(qrIndex).toBeGreaterThan(shareIndex);
    expect(src.slice(shareIndex, qrIndex)).not.toContain('<EmergencyCardPanel');
    expect(src.slice(qrIndex)).toContain('<QrPublicPhotoNotice />');
    expect(src.slice(qrIndex, qrIndex + 900)).toContain('<EmergencyCardPanel');
    expect(src).toContain('showQr: owned && qrTabPolicy(dashboard.myRole).showTab'); // 020: la pestaña también la ve el ADMIN (editor de alergias)
  });
});
