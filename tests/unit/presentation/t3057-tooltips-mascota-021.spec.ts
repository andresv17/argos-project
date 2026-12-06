/**
 * T3057 / T3060 [TEST] (GH:#148; REQ-PRF21-003, REQ-PRF21-004, EDGE-021-021): tooltips accesibles de «URL del avatar» y «Microchip» en `PetForm` (hover, foco, clic que fija,
 * Esc, `aria-describedby`, 44 px) y ubicación/Tipi solo con permiso de lectura (sin permiso no se renderiza ni se pide).
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { nextInfoTipState, type InfoTipEvent, type InfoTipState } from '../../../src/presentation/web/info-tip.ts';
import { AVATAR_URL_TIP, MICROCHIP_TIP } from '../../../src/presentation/web/pet-tips.ts';
import { canReadPetLocation } from '../../../src/presentation/web/pet-tips.ts';
import { PetForm } from '../../../src/presentation/web/components/PetForm.tsx';

const read = (p: string): string => readFileSync(p, 'utf8');
const run = (events: readonly InfoTipEvent[]): InfoTipState => events.reduce<InfoTipState>((s, e) => nextInfoTipState(s, e), { open: false, pinned: false });

describe('t3057 transición del InfoTip: hover y foco abren, el clic fija, Esc cierra [REQ-PRF21-003]', () => {
  it('hover abre; salir del puntero cierra si no está fijado', () => {
    expect(run(['enter'])).toEqual({ open: true, pinned: false });
    expect(run(['enter', 'leave'])).toEqual({ open: false, pinned: false });
  });
  it('foco abre; perder el foco cierra si no está fijado', () => {
    expect(run(['focus-in'])).toEqual({ open: true, pinned: false });
    expect(run(['focus-in', 'focus-out'])).toEqual({ open: false, pinned: false });
  });
  it('el clic sobre lo que hover o foco ya abrieron lo FIJA (no lo cierra: lección H-1) y sobrevive a salir y desenfocar', () => {
    expect(run(['enter', 'focus-in', 'click'])).toEqual({ open: true, pinned: true });
    expect(run(['enter', 'click', 'leave'])).toEqual({ open: true, pinned: true });
    expect(run(['focus-in', 'click', 'focus-out'])).toEqual({ open: true, pinned: true });
  });
  it('un segundo clic lo suelta; Esc y el clic fuera siempre cierran', () => {
    expect(run(['click', 'click'])).toEqual({ open: false, pinned: false });
    expect(run(['enter', 'click', 'escape'])).toEqual({ open: false, pinned: false });
    expect(run(['click', 'outside'])).toEqual({ open: false, pinned: false });
  });
  it('InfoTip usa la transición y escucha foco y desenfoque del botón', () => {
    const src = read('src/presentation/web/components/InfoTip.tsx');
    expect(src).toContain('nextInfoTipState');
    expect(src).toContain('onFocus');
    expect(src).toContain('onBlur');
  });
});

describe('t3057 PetForm: tooltips de «URL del avatar» y «Microchip» [REQ-PRF21-003]', () => {
  const html = renderToStaticMarkup(h(PetForm, { profile: null, onSubmit: async () => undefined, onCancel: () => undefined }));
  it('cada campo tiene su botón de ayuda de 44 px con nombre accesible, cerrado por defecto', () => {
    expect(html).toContain('aria-label="Ayuda: URL del avatar"');
    expect(html).toContain('aria-label="Ayuda: Microchip"');
    expect(html.match(/h-11 w-11/g)?.length).toBeGreaterThanOrEqual(2);
    expect(html).not.toContain('role="note"');
  });
  it('el texto de «URL del avatar» explica que es un enlace externo opcional que no se muestra como imagen directa', () => {
    expect(AVATAR_URL_TIP).toMatch(/enlace externo/i);
    expect(AVATAR_URL_TIP).toMatch(/opcional/i);
    expect(AVATAR_URL_TIP).toMatch(/no se muestra como imagen/i);
  });
  it('el texto de «Microchip» explica el identificador de 15 dígitos, dónde consultarlo y para qué sirve en Tipi', () => {
    expect(MICROCHIP_TIP).toContain('15 dígitos');
    expect(MICROCHIP_TIP).toMatch(/carné|veterinari/i);
    expect(MICROCHIP_TIP).toMatch(/Tipi/);
  });
  it('los campos siguen etiquetados y los tooltips no sustituyen la etiqueta', () => {
    expect(html).toContain('Microchip (15 dígitos, opcional)');
    expect(html).toContain('URL del avatar (opcional)');
  });
});

describe('t3060 ubicación y Tipi visibles a todos los roles del Tipi [REQ-PRF21-004][EDGE-021-021]', () => {
  // Decisión de Neo (#148, punto 4): la ubicación la ve cualquier miembro del Tipi; ya no depende de `assignPetToHouseholds` (antes: solo OWNER).
  it('canReadPetLocation es verdadero con cualquier rol que tenga el dashboard (lector incluido) y falso sin dashboard', () => {
    expect(canReadPetLocation({ assignPetToHouseholds: false })).toBe(true);
    expect(canReadPetLocation({ assignPetToHouseholds: true })).toBe(true);
    expect(canReadPetLocation({})).toBe(true);
    expect(canReadPetLocation(undefined)).toBe(false);
  });
  it('PetsPage pide las asignaciones con la regla canReadPetLocation (sin condicionar al permiso de asignación)', () => {
    const src = read('src/presentation/web/pages/PetsPage.tsx');
    expect(src).toMatch(/canReadPetLocation\(/);
    expect(src).not.toMatch(/assignPetToHouseholds[^\n]*(petTipis|canReadLocation)|canReadLocation[^\n]*assignPetToHouseholds/);
    const effect = src.slice(src.indexOf("api.GET('/pets/{petId}/assignments'") - 400, src.indexOf("api.GET('/pets/{petId}/assignments'"));
    expect(effect).toMatch(/canReadPetLocation|canReadLocation/);
  });
});
