/**
 * T3674 (Feature 023, Bloque H, [GH:#103]): componente `PetCardDownload` (marcado estatico), montaje en la ficha y en el panel del QR, y permisos (REQ-CAR23-001, REQ-CAR23-002, REQ-CAR23-005; SC-023-008).
 * Sin jsdom: `renderToStaticMarkup` y lectura del cableado de `PetsPage`.
 *
 * @implements REQ-CAR23-001, REQ-CAR23-002, REQ-CAR23-005
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { encodeQr, qrToSvg } from '../../../src/domain/emergency/qr-encoder.ts';
import { PET_CARD_UI, PetCardDownload } from '../../../src/presentation/web/components/PetCardDownload.tsx';
import type { PetProfile } from '../../../src/presentation/web/view-model.ts';

const SVG = qrToSvg(encodeQr('https://argos.example/e/token-de-prueba'));
const profile = { id: 'p-1', name: 'Luna', species: 'CANINE', breed: 'Criollo', sex: 'FEMALE', birthDate: '2023-08-12', microchipId: '985112004558213', lifeStatus: 'ALIVE' } as unknown as PetProfile;
const age = { years: 3, months: 4 } as never;
const markup = (p: PetProfile = profile, qrSvg?: string | null): string => renderToStaticMarkup(h(PetCardDownload, { profile: p, age, ...(qrSvg === undefined ? {} : { qrSvg }) }));
const read = (path: string): string => readFileSync(path, 'utf8');

describe('T4122 PetCardDownload: interruptores del reverso (REQ-CAR24-004, REQ-CAR24-005, D24-17-b)', () => {
  const withData = (extra: Record<string, unknown>): string => renderToStaticMarkup(h(PetCardDownload, { profile, age, ...extra } as never));
  it('sin datos del responsable ni alertas (otro rol / sin lectura): no hay interruptores del reverso', () => {
    const html = markup();
    expect(html).not.toContain(PET_CARD_UI.includeOwner);
    expect(html).not.toContain(PET_CARD_UI.includeMedicalAlerts);
  });
  it('con datos: los interruptores existen y estan ENCENDIDOS por defecto (orden de Neo), sin aviso de privacidad (retirado por orden de Neo, HUM 024)', () => {
    const html = withData({ owner: { name: 'Clara', phone: null, email: 'c@x.es' }, customParameters: [{ category: 'DIET_CHANGE', title: 'Sin pollo', recordedAt: '2026-05-01' }] });
    expect(html).toContain(PET_CARD_UI.includeOwner);
    expect(html).toContain(PET_CARD_UI.includeMedicalAlerts);
    expect(html).not.toContain('cualquier persona que lo reciba');
    expect(PET_CARD_UI).not.toHaveProperty('privacyNote');
    expect((html.match(/<input[^>]*type="checkbox"[^>]*>/g) ?? []).filter((b) => b.includes('checked=""')).length).toBe(3); // fecha de nacimiento, responsable y alertas
  });
  it('PetsPage arma el responsable solo para la titular (principal) y pasa los registros ya leidos', () => {
    const page = readFileSync('src/presentation/web/pages/PetsPage.tsx', 'utf8');
    expect(page).toMatch(/owner=\{user !== null && dashboard\.owner\.userId === user\.id \?/);
    expect(page).toMatch(/customParameters=\{dashboard\.customParameters\}/);
  });
});

describe('T3674 PetCardDownload (marcado inicial)', () => {
  it('interruptores por defecto: microchip apagado, fecha de nacimiento encendida', () => {
    const html = markup();
    expect(html).toContain(PET_CARD_UI.includeMicrochip);
    expect(html).toContain(PET_CARD_UI.includeBirthDate);
    const chip = /<input[^>]*type="checkbox"[^>]*>/g;
    const boxes = html.match(chip) ?? [];
    expect(boxes.length).toBe(2);
    expect(boxes[0]).not.toContain('checked');
    expect(boxes[1]).toContain('checked');
  });
  it('sin microchip registrado no hay interruptor de microchip', () => {
    const html = markup({ ...profile, microchipId: null } as PetProfile);
    expect(html).not.toContain(PET_CARD_UI.includeMicrochip);
    expect(html).toContain(PET_CARD_UI.includeBirthDate);
  });
  it('mientras prepara: boton deshabilitado «Preparando imagen…», vista con texto alternativo y sin «Compartir» en un navegador sin Web Share', () => {
    const html = markup();
    expect(html).toContain(PET_CARD_UI.preparing);
    expect(html).toMatch(/<button[^>]*disabled[^>]*>[^<]*Preparando imagen/);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Carné de Luna');
    expect(html).not.toContain(`>${PET_CARD_UI.share}<`);
    expect(html).toContain(PET_CARD_UI.noShare);
  });
  it('QR-1 (HUM 024): sin SVG no hay nota del codigo QR (texto retirado por orden de Neo); fallecida: nota «En memoria» y nunca QR', () => {
    expect(markup()).not.toContain('El código QR se incluye al activar');
    expect(markup(profile, SVG)).not.toContain('El código QR se incluye al activar');
    const deceased = markup({ ...profile, lifeStatus: 'DECEASED' } as PetProfile, SVG);
    expect(deceased).toContain(PET_CARD_UI.memorialNote);
    expect(deceased).not.toContain('El código QR se incluye al activar');
  });
  it('no repite el texto introductorio retirado por decision de Neo (sin telefono ni datos del dueno)', () => {
    expect(markup().toLowerCase()).not.toContain('datos básicos de tu mascota');
    expect(markup().toLowerCase()).not.toContain('tu teléfono');
    expect(PET_CARD_UI).not.toHaveProperty('intro');
  });
});

describe('M-02 (Neo) tarjeta de emergencia desactivada: el aviso se retiro (HUM 024)', () => {
  const withOff = (p: PetProfile, off?: boolean): string => renderToStaticMarkup(h(PetCardDownload, { profile: p, age, ...(off === undefined ? {} : { qrCardOff: off }) }));
  it('desactivada, activa, sin estado o fallecida: nunca se muestra el aviso de carnes descargados ni el texto del QR', () => {
    expect(PET_CARD_UI).not.toHaveProperty('cardOffNote');
    for (const html of [withOff(profile, true), withOff(profile), withOff(profile, false), withOff({ ...profile, lifeStatus: 'DECEASED' } as unknown as PetProfile, true)]) {
      expect(html).not.toContain('conservan el código QR');
      expect(html).not.toContain('dejará de funcionar');
    }
  });
  it('PetsPage lo cablea desde el estado de emergencia (OFF con motivo) sin tocar contratos', () => {
    const page = read('src/presentation/web/pages/PetsPage.tsx');
    expect(page).toContain("deactivated: status.status === 'OFF' && status.statusReason !== null");
    expect(page).toMatch(/qrCardOff=\{emergencyOn !== null && emergencyOn\.petId === dashboard\.profile\.id && emergencyOn\.deactivated\}/);
  });
});

describe('T3674 montaje y permisos (REQ-CAR23-005)', () => {
  const page = read('src/presentation/web/pages/PetsPage.tsx');
  it('REQ-CAR23-005: [M-1] UN solo carne: la ficha lo monta (cardSlot) fuera del modo consulta y sin el rol lector, y recibe el QR recien emitido por onIssued', () => {
    expect(page).toMatch(/const cardSlot =\s*dashboard !== null && consult === undefined && dashboard\.myRole !== 'READER' \? \(\s*<PetCardDownload[^>]*qrSvg=\{issuedQr !== null && issuedQr\.petId === dashboard\.profile\.id \? issuedQr\.qrSvg : null\}/);
    expect(page).toMatch(/onIssued=\{\(qrSvg\) => setIssuedQr\(/);
    expect(page.match(/<PetCardDownload/g)?.length).toBe(1);
    expect(page).not.toContain('issuedSlot');
    expect(page).not.toMatch(/<PetCardDownload[^>]*\bkey=/);
  });
  it('[M-1] PetDashboard pinta cardSlot en la pestaña «Carné» (no bajo el hero) y EmergencyCardPanel solo avisa con onIssued (sin segunda instancia del carne)', () => {
    expect(read('src/presentation/web/components/PetDashboard.tsx')).toMatch(/activeSection === 'card' \? cardSlot/);
    expect(read('src/presentation/web/components/PetDashboard.tsx')).not.toMatch(/\{transferSlot\}\s*\{cardSlot\}/);
    const panel = read('src/presentation/web/components/EmergencyCard.tsx');
    expect(panel).not.toContain('issuedSlot');
    expect(panel).not.toContain('PetCardDownload');
    expect(panel).toMatch(/onIssuedRef\.current\?\.\(issuedSvg\)/);
    expect(panel).toMatch(/\(\) => onIssuedRef\.current\?\.\(null\)/);
  });
  it('el servidor y los contratos no cambian: el carne es solo cliente (sin rutas ni token nuevos)', () => {
    const src = read('src/presentation/web/components/PetCardDownload.tsx') + read('src/presentation/web/pet-card-render.ts') + read('src/presentation/web/pet-card-view.ts');
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''); // los comentarios citan lo prohibido
    expect(code).not.toMatch(/\/api\/emergency|activate|regenerate|token/i);
    expect(code).not.toContain('new Image(');
    expect(code).not.toContain('.toBlob(');
  });
});
