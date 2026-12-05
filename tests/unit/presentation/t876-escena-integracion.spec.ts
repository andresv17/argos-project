/**
 * T876 (006, Fase 7): el bloque de escena en la vista «Hogar» (encabezado de cada tarjeta de hogar) y en «Mis mascotas» para el propietario sin hogar (D6-04 = A,
 * D6-05 = A, D6-09 = A), con foco visible, contraste AA y reflujo a 320 px. REQ-ESC6-019, REQ-ESC6-005; NFR-ESC6-004; SC-ESC6-014, SC-ESC6-015, SC-ESC6-029.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HouseholdCard } from '../../../src/presentation/web/pages/HouseholdsPage.tsx';
import { SceneBlockView } from '../../../src/presentation/web/components/SceneBlock.tsx';
import { household } from './presentation-fixtures.ts';
import { HOUSEHOLD_ID, sceneView } from './escena-fixtures.ts';

const noop = (): void => undefined;
const read = (path: string): string => readFileSync(path, 'utf8');

describe('T876 integración del bloque de escena (D6-04 = A)', () => {
  it('[REQ-ESC6-019] la tarjeta del hogar muestra la escena en su encabezado (antes de los miembros) cuando recibe el bloque', () => {
    const view = household('OWNER');
    const html = renderToStaticMarkup(h(HouseholdCard, { view, myUserId: 'u', onMemberAction: noop, onDelete: noop, inviteForm: null, sceneSlot: h('div', { id: 'escena-prueba' }, 'ESCENA') }));
    expect(html.indexOf('ESCENA')).toBeGreaterThan(-1);
    expect(html.indexOf('ESCENA')).toBeLessThan(html.indexOf('Miembros de'));
    expect(renderToStaticMarkup(h(HouseholdCard, { view, myUserId: 'u', onMemberAction: noop, onDelete: noop, inviteForm: null }))).not.toContain('ESCENA');
  });

  it('[D6-04 = A][N2-15 = B] HouseholdsPage monta la escena del hogar y la del propietario sin hogar (solo con 0 hogares); «Mascotas» ya no monta ninguna escena de gestión', () => {
    const households = read('src/presentation/web/pages/HouseholdsPage.tsx');
    expect(households).toMatch(/<HomeScene[^>]*kind: 'HOUSEHOLD'/);
    expect(households).toMatch(/<HomeScene[^>]*kind: 'OWNER'/);
    const pets = read('src/presentation/web/pages/PetsPage.tsx');
    expect(pets).not.toMatch(/<HomeScene[^>]*kind: 'OWNER'/);
    expect(pets).not.toMatch(/<HomeScene\b/);
  });

  it('[SC-ESC6-109][SC-ESC6-110] «Mascotas» ya no lleva reloadToken ni petsRevision (la relectura por alta de mascota quedó sin ruta de interfaz)', () => {
    const pets = read('src/presentation/web/pages/PetsPage.tsx');
    expect(pets).not.toMatch(/petsRevision|reloadToken|setPetsRevision/);
  });

  it('[NFR-ESC6-004] cada bloque monta con su propio prefijo de ids (varios hogares en la misma página no repiten ids)', () => {
    const households = read('src/presentation/web/pages/HouseholdsPage.tsx');
    expect(households).toMatch(/idPrefix=\{`escena-\$\{view\.household\.id\}`\}/);
  });

  it('[NFR-ESC6-004] reflujo a 320 px: ni anchos fijos ni desbordes; la imagen y los botones se ajustan (min-w-0, max-w-full, flex-wrap)', () => {
    const html = renderToStaticMarkup(h(SceneBlockView, { idPrefix: 'x', scope: { kind: 'HOUSEHOLD', householdId: HOUSEHOLD_ID }, view: sceneView({ pending: 1 }), status: 'READY', error: null, busy: false, onRegenerate: noop }));
    expect(html).toContain('min-w-0');
    expect(html).toContain('max-w-full');
    expect(html).toContain('flex-wrap');
    expect(html).not.toMatch(/\b(w|min-w)-\[\d+px\]/);
    expect(html).not.toMatch(/\bw-(\d{3,}|\[)/);
  });

  it('[NFR-ESC6-004] contraste AA: el texto usa slate-900/800 sobre blanco y el aviso «desactualizada» usa la variante Advertencia del catálogo (contraste AA propio, sin texto gris claro)', () => {
    const source = read('src/presentation/web/components/SceneBlock.tsx');
    expect(source).not.toMatch(/text-(slate|gray)-(300|400|500)\b/);
    expect(source).toMatch(/<StatusBubble variant="warning">\{SCENE_STALE_TEXT\}<\/StatusBubble>/);
  });
});
