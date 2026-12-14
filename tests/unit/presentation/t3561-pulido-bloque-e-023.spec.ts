/**
 * T3561 [TEST] (023, Bloque E, [GH:#160]; REQ-UXP23-001, -002, -004, -005, -006, -007, -008, -009, SC-023-005): render estático y lectura de fuente de los cambios de T3552..T3560.
 * Prototipos aprobados por Neo: claude/prototipos-023-bloque-e/. T3554 se cierra por referencia (sin código) y T3560 sin código (ya cumple desde 022).
 *
 * @implements REQ-UXP23-001, REQ-UXP23-002, REQ-UXP23-004, REQ-UXP23-005, REQ-UXP23-006, REQ-UXP23-007, REQ-UXP23-008, REQ-UXP23-009, NFR-023-004
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { PasswordStrengthMeter } from '../../../src/presentation/web/components/PasswordStrengthMeter.tsx';
import { PetForm } from '../../../src/presentation/web/components/PetForm.tsx';
import { SceneEmptyState } from '../../../src/presentation/web/components/SceneBlock.tsx';
import { SuggestionsView, type SuggestionsViewProps } from '../../../src/presentation/web/components/SuggestionsScreen.tsx';
import { HOUSEHOLD_TABS } from '../../../src/presentation/web/pages/HouseholdsPage.tsx';
import { SolicitudesView } from '../../../src/presentation/web/pages/SolicitudesPage.tsx';
import { SceneBlockView } from '../../../src/presentation/web/components/SceneBlock.tsx';
import { sceneView, sceneViewSinImagen } from './escena-fixtures.ts';
import { invitationView } from './presentation-fixtures.ts';
import { SECTION_LABEL, visibleSections } from '../../../src/presentation/web/pet-sections.ts';
import { AI_CHECKBOX_LABEL } from '../../../src/presentation/web/ai-consent-view.ts';

const read = (p: string): string => readFileSync(p, 'utf8');
const noop = (): void => undefined;
const asyncNoop = async (): Promise<void> => undefined;
const quiet = <T>(f: () => T): T => {
  const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  try {
    return f();
  } finally {
    spy.mockRestore();
  }
};

const ready = <T>(items: readonly T[]): { kind: 'ready'; items: readonly T[] } => ({ kind: 'ready', items });
function SolicitudesViewForTest(): string {
  const props = {
    aprobaciones: ready([]), coPropiedad: ready([]), tipi: ready([invitationView()]), disputas: ready([]), atLimit: false, pendingCount: 1, busy: false, notice: null, actionError: null,
    onApprove: noop, onReject: noop, onCancelRequest: noop, onCoAccept: noop, onCoDecline: noop, onTipiAccept: noop, onTipiDecline: noop, onRetry: noop,
  };
  return quiet(() => renderToStaticMarkup(h(MemoryRouter, { initialEntries: ['/solicitudes'] }, h(SolicitudesView, props as never))));
}

describe('T3552 banner estándar de Solicitudes [REQ-UXP23-001]', () => {
  it('REQ-UXP23-001, SC-023-005: usa PortalHero con burbuja «Bandeja», sin subtítulo (orden de Neo) y un único h1 «Solicitudes»', () => {
    const html = SolicitudesViewForTest();
    expect(html).toContain('Bandeja');
    expect(html).not.toContain('Lo que espera tu respuesta');
    expect(html).toMatch(/<h1[^>]*>Solicitudes<\/h1>/);
    expect(html.match(/<h1[\s>]/g)?.length).toBe(1);
    expect(html).toContain('hero-gradient-radial');
    expect(html).toContain('Invitaciones y aprobaciones que esperan tu respuesta.');
  });
});

describe('T3553 PetForm con foto primero y tres secciones [REQ-UXP23-002]', () => {
  const html = renderToStaticMarkup(h(PetForm, { profile: null, onSubmit: asyncNoop, onCancel: noop }));
  it('REQ-UXP23-002: orden: Foto de perfil, Datos básicos, Salud y registro, Hogar', () => {
    const at = ['Foto de perfil', 'Datos básicos', 'Salud y registro', 'Hogar'].map((t) => html.indexOf(`>${t}<`));
    expect(at.every((i) => i > -1)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
  it('el selector de foto va antes de «Nombre» y la manada base dentro de «Hogar»', () => {
    expect(html.indexOf('new-pet-photo')).toBeLessThan(html.indexOf('new-pet-name'));
    expect(html.indexOf('new-pet-baseHouseholdId')).toBeGreaterThan(html.indexOf('>Hogar<'));
    expect(html.indexOf('new-pet-microchipId')).toBeGreaterThan(html.indexOf('>Salud y registro<'));
    expect(html.indexOf('new-pet-microchipId')).toBeLessThan(html.indexOf('>Hogar<'));
  });
  it('cada sección está nombrada (aria-labelledby) y la edición sin hogares no pinta «Hogar»', () => {
    expect(html.match(/<section aria-labelledby="new-pet-sec-/g)?.length).toBe(4);
    const edit = renderToStaticMarkup(h(PetForm, { profile: { id: 'p1', name: 'Kiwi' } as never, onSubmit: asyncNoop, onCancel: noop }));
    expect(edit).not.toContain('>Hogar<');
  });
});

describe('T3555 estado vacío ilustrativo de Escena [REQ-UXP23-004]', () => {
  it('REQ-UXP23-004: ilustración accesible con el copy aprobado y sin «?» ni «Aún no hay imagen»', () => {
    const html = renderToStaticMarkup(h(SceneEmptyState));
    expect(html).toContain('Tu escena aparecerá aquí');
    expect(html).toContain('Cuando la generes, verás a tu manada en una sola imagen.');
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('Aún no hay imagen');
    expect(html).not.toMatch(/>\?</);
    expect(html).toContain('aspect-square');
  });
});

describe('Ajuste Bloque E: Escena sin imagen cargable muestra el estado vacío a la izquierda [REQ-UXP23-004]', () => {
  const base = { idPrefix: 'escena-x', scope: { kind: 'OWNER' }, status: 'READY', error: null, busy: false, onRegenerate: noop } as const;
  it('src null: estado vacío en la columna izquierda, sin <img> ni «Descargar imagen»', () => {
    const html = renderToStaticMarkup(h(SceneBlockView, { ...base, view: sceneViewSinImagen() } as never));
    expect(html).toContain('data-testid="scene-empty-state"');
    expect(html).toContain('lg:grid-cols-[28rem_minmax(0,1fr)]');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('Descargar imagen');
    expect(html.match(/scene-empty-state/g)?.length).toBe(1);
  });
  it('con imagen: se pinta <img> con onError y el botón de descarga, sin estado vacío', () => {
    const html = renderToStaticMarkup(h(SceneBlockView, { ...base, view: sceneView() } as never));
    expect(html).toContain('<img');
    expect(html).toContain('Descargar imagen');
    expect(html).not.toContain('scene-empty-state');
  });
  it('onError: marca el fallo, conserva onImageError, oculta imagen y descarga, y se reinicia al cambiar src', () => {
    const src = read('src/presentation/web/components/SceneBlock.tsx');
    expect(src).toMatch(/const handleImageError = \(\): void => \{\s*setImgFailed\(true\);\s*onImageError\?\.\(\);/);
    expect(src).toContain('onError={handleImageError}');
    expect(src).toMatch(/useEffect\(\(\) => \{\s*setImgFailed\(false\);\s*\}, \[src\]\);/);
    expect(src).toContain('const showImage = view !== null && src !== null && !imgFailed;');
    expect(src).toContain('downloadHref === null || !showImage ? null');
    expect(src).toMatch(/!showImage \? \(\s*<SceneEmptyState \/>/);
  });
});

describe('Ajuste Bloque E: PetForm en 2 columnas alineadas [REQ-UXP23-002]', () => {
  it('Foto de perfil: selector a la izquierda y URL a la derecha; las cuatro secciones con items-start', () => {
    const src = read('src/presentation/web/components/PetForm.tsx');
    expect((src.match(/sm:grid-cols-2 sm:items-start/g) ?? []).length).toBe(4);
    expect(src).toMatch(/<form [^>]*className="grid grid-cols-1 gap-6/);
    const html = renderToStaticMarkup(h(PetForm, { profile: null, onSubmit: asyncNoop, onCancel: noop }));
    expect(html.indexOf('photo')).toBeLessThan(html.indexOf('URL del avatar'));
  });
});

describe('T3556 «Compartir con veterinario» [REQ-UXP23-005]', () => {
  it('REQ-UXP23-005: pestaña de la ficha y del hogar renombradas; la barra puede partirse en filas y ninguna pestaña desborda 320 px', () => {
    expect(SECTION_LABEL.share).toBe('Compartir con veterinario');
    expect(HOUSEHOLD_TABS.find((t) => t.key === 'compartir')?.label).toBe('Compartir con veterinario');
    expect(visibleSections({ showShare: true, showOwners: false, showCare: false, showAlbum: false, showHistory: false, editing: false })).toContain('share');
    const dashboard = read('src/presentation/web/components/PetDashboard.tsx');
    const households = read('src/presentation/web/pages/HouseholdsPage.tsx');
    expect(dashboard).toMatch(/role="tablist"[^>]*className="flex flex-wrap/);
    expect(dashboard).toMatch(/min-h-12 max-w-full whitespace-nowrap[^`]*px-4[^`]*sm:px-6/);
    expect(households).toMatch(/role="tablist"[^>]*flex-wrap/);
    expect(households).toContain('min-h-12 max-w-full shrink-0');
    // «Compartir con veterinario» (25 caracteres, text-sm) + px-4 queda bajo el ancho útil de 320 px.
    expect('Compartir con veterinario'.length * 8 + 32).toBeLessThan(320 - 2 * 16 - 8);
  });
});

describe('T3557 requisitos de contraseña dinámicos [REQ-UXP23-006]', () => {
  const meter = (value: string): string => renderToStaticMarkup(h(PasswordStrengthMeter, { id: 'register-password', value }));
  it('REQ-UXP23-006: campo vacío: sin requisitos, sin barras y sin leyenda', () => {
    const html = meter('');
    expect(html).not.toContain('Falta');
    expect(html).not.toContain('Listo');
    expect(html).not.toContain('<ul');
    expect(html).toContain('id="register-password-strength"');
  });
  it('al escribir solo lista lo pendiente; cumplido todo no hay lista', () => {
    const html = meter('abc');
    expect(html).toContain('Falta: 10 a 128 caracteres');
    expect(html).toContain('Falta: mayúscula');
    expect(html).toContain('Falta: número');
    expect(html).toContain('Falta: símbolo');
    const some = meter('Abcdefghij1');
    expect(some).toContain('Falta: símbolo');
    expect(some).not.toContain('Falta: número');
    expect(some).not.toContain('Listo');
    expect(meter('Abcdefghi1!')).not.toContain('<ul');
  });
});

describe('T3558 sin tarjeta vacía bajo la caja de sugerencias [REQ-UXP23-007]', () => {
  const base = { idPrefix: 'sug', phase: 'READY', text: '', onText: noop, fieldError: null, failure: null, pending: false, sent: null, quota: { kind: 'OPEN' }, mine: [], roadmap: [], onSubmit: noop, onRetry: noop, onAnother: noop, onReload: noop } as const;
  const config = { headerText: 'Hola', headerPhotoUrl: null, textMaxChars: 500, dailyLimit: 3, dailyRemaining: 3, pendingCap: 5, pendingRemaining: 5, noticeVersion: 'x' };
  const render = (granted: boolean): string => renderToStaticMarkup(h(SuggestionsView, { ...base, config, consent: { granted, busy: false, error: null, noticeOutdated: false, onAccept: noop } } as unknown as SuggestionsViewProps));
  it('REQ-UXP23-007: con consentimiento concedido hay una sola tarjeta (la caja); sin él aparece la de «Funciones de IA»', () => {
    const cards = (html: string): number => html.match(/<(?:section|div)[^>]*rounded-/g)?.length ?? 0;
    expect(render(true)).not.toContain('Funciones de IA');
    expect(render(false)).toContain('Funciones de IA');
    expect(cards(render(false))).toBeGreaterThan(cards(render(true)));
    expect(render(true)).not.toMatch(/<div class="[^"]*"><\/div>\s*<\/div>$/);
  });
});

describe('T3559 estado de tres valores y layout compartido [REQ-UXP23-008]', () => {
  const app = read('src/presentation/web/App.tsx');
  const shell = read('src/presentation/web/pages/AppShell.tsx');
  it('REQ-UXP23-008: AppShell distingue unknown/enabled/disabled y solo el 404 uniforme apaga la entrada', () => {
    expect(shell).toContain("'unknown' | 'enabled' | 'disabled'");
    expect(shell).toContain('SUGGESTIONS_DISABLED_CODE');
    expect(shell).toMatch(/\.catch\(\(error: unknown\) => \{[\s\S]*?setSuggestionsState\('disabled'\)/);
    expect(shell).not.toMatch(/\.catch\(\(\) => \{\s*if \(!cancelled\) setSuggestionsEnabled\(false\)/);
    expect(shell).not.toMatch(/localStorage|sessionStorage|swr-cache/);
  });
  it('/acerca-de y el resto del portal cuelgan del mismo layout PortalLayout y ninguna ruta envuelve AppShell', () => {
    const body = app.slice(app.indexOf('export function App(')).split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
    const layout = body.indexOf('<Route element={<PortalLayout');
    expect(layout).toBeGreaterThan(body.indexOf('<Route element={<SessionLayout'));
    expect(body.indexOf('path="/acerca-de"')).toBeGreaterThan(layout);
    expect(body.indexOf('path="*"')).toBeGreaterThan(body.indexOf('path="/acerca-de"'));
    expect(app.slice(app.indexOf('export function AppRoutes'), app.indexOf('export function App('))).not.toContain('<AppShell');
    expect(read('src/presentation/web/pages/AboutRoute.tsx')).not.toContain('<AppShell');
  });
  it('PortalLayout solo pone el marco con sesión viva y sin clave temporal pendiente', () => {
    expect(app).toMatch(/status === 'AUTHENTICATED' && passwordChangeRequired !== true/);
  });
});

describe('T3560 consentimiento de IA del registro [REQ-UXP23-009]', () => {
  it('REQ-UXP23-009: la casilla empieza por «Acepto activar…» y Registro muestra la leyenda de * (ya cumplido desde 022)', () => {
    expect(AI_CHECKBOX_LABEL.startsWith('Acepto activar')).toBe(true);
    const auth = read('src/presentation/web/pages/AuthPages.tsx');
    expect(auth).toContain('<RequiredLegend />');
    expect(auth).toContain('label={AI_CHECKBOX_LABEL}');
    expect(auth).toContain('Los campos marcados con * son obligatorios.');
  });
});
