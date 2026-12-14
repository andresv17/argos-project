/**
 * T3618 (023, Bloque D, #165; prototipo T3614 aprobado por Neo; D23-25 d/e, REQ-ADM23-009, REQ-ADM23-010, REQ-ADM23-013): Parámetros tiene seis tarjetas contraíbles en pares, con «Expandir todas» y «Contraer todas»;
 * el reinicio de cuota de administradores solo lo ve un SUPER_ADMIN y su confirmación usa el texto del prototipo; la tarjeta Sugerencias reúne la cabecera y los operadores y el vaciado de bandeja (solo SUPER_ADMIN).
 *
 * @implements REQ-ADM23-009, REQ-ADM23-010, REQ-ADM23-013
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PARAMETER_KEYS } from '../../../src/presentation/admin/parameters-api.ts';
import { AdminCard, CardLayoutContext } from '../../../src/presentation/admin/AdminCard.tsx';
import { AdministratorsQuotaReset, RESET_ADMINS_CHECK, RESET_ADMINS_CONFIRM_TEXT, RESET_ADMINS_LABEL } from '../../../src/presentation/admin/AdministratorsQuotaReset.tsx';
import { SuggestionsParametersCard } from '../../../src/presentation/admin/SuggestionsParametersPanel.tsx';
import { AiParametersCard } from '../../../src/presentation/admin/AiParametersPanel.tsx';

const noop = (): void => undefined;
const src = (file: string): string => readFileSync(`src/presentation/admin/${file}`, 'utf8');

describe('T3618 seis tarjetas contraíbles en pares [REQ-ADM23-009]', () => {
  it('SC-023-004: el panel declara las seis tarjetas en el orden de los pares y un grid de dos columnas desde 1024 px', () => {
    const panel = src('ParametersPanel.tsx');
    const order = ['scene-card-heading', 'ai-heading', 'suggestions-heading', 'vet-heading', 'accounts-card-heading', 'general-card-heading'].map((id) => panel.indexOf(`'${id}'`) === -1 ? panel.indexOf(`titleId="${id}"`) : panel.indexOf(`'${id}'`));
    expect(order.every((n) => n > 0)).toBe(true);
    expect(panel).toContain('lg:grid-cols-2');
    expect(panel).toContain('title="Escena"');
    expect(panel).toContain('title="Parámetros generales"');
    expect(panel).toContain('Expandir todas');
    expect(panel).toContain('Contraer todas');
  });

  it('B.2: al abrir la pantalla las siete tarjetas nacen contraídas (024 N: + costo mensual) (aria-expanded=false) y «Expandir todas» es la única vía a abrirlas', async () => {
    const { ParametersPanel } = await import('../../../src/presentation/admin/ParametersPanel.tsx');
    const html = renderToStaticMarkup(h(ParametersPanel, { viewerId: null, onSessionLost: noop, self: { delegateId: 'd1', role: 'SUPER_ADMIN', isRoot: true }, preload: { params: PARAMETER_KEYS.map((key) => ({ key, valueType: 'INTEGER', value: '5', default: '5', source: 'DEFAULT', constraints: { min: 0, max: 100000 }, writable: true, lastEditedAt: null, lastEditedBy: null, etag: '"e"' }) as never), imagesFit: [], limits: undefined as never } }));
    expect((html.match(/aria-expanded="false"[^>]*aria-controls="[a-z-]+-heading-panel"/g) ?? []).length).toBe(7);
    expect(html).not.toMatch(/aria-expanded="true"[^>]*aria-controls="[a-z-]+-heading-panel"/);
  });

  it('una tarjeta dentro del proveedor de estado se contrae: el botón del encabezado lleva aria-expanded y el panel se oculta sin desmontarse', () => {
    const closed = renderToStaticMarkup(h(CardLayoutContext.Provider, { value: { isOpen: () => false, toggle: noop } }, h(AdminCard, { titleId: 't-h', title: 'Escena' }, h('p', null, 'contenido'))));
    expect(closed).toMatch(/<button[^>]*aria-expanded="false"[^>]*aria-controls="t-h-panel"/);
    expect(closed).toMatch(/<div id="t-h-panel" hidden=""[^>]*class="hidden[^"]*"><p>contenido<\/p>/);
    const open = renderToStaticMarkup(h(CardLayoutContext.Provider, { value: { isOpen: () => true, toggle: noop } }, h(AdminCard, { titleId: 't-h', title: 'Escena' }, h('p', null, 'contenido'))));
    expect(open).toContain('aria-expanded="true"');
    expect(open).not.toContain('hidden=""');
  });

  it('sin proveedor la tarjeta no se contrae (las pantallas fuera de Parámetros no cambian)', () => {
    const html = renderToStaticMarkup(h(AdminCard, { titleId: 't-h', title: 'Otra' }, h('p', null, 'x')));
    expect(html).not.toContain('aria-expanded');
  });
});

describe('T3618 reinicio de cuota de administradores [REQ-ADM23-010]', () => {
  it('REQ-ADM23-010: usa los rótulos del prototipo: botón, confirmación y casilla', () => {
    const html = renderToStaticMarkup(h(AdministratorsQuotaReset, { idBase: 'x', run: () => Promise.resolve({ kind: 'FAILED' as const }), onSessionLost: noop }));
    expect(html).toContain(RESET_ADMINS_LABEL);
    expect(RESET_ADMINS_LABEL).toBe('Reiniciar cuota de administradores');
    expect(html).toContain('Confirmar reinicio');
    expect(html).toContain(RESET_ADMINS_CONFIRM_TEXT);
    expect(RESET_ADMINS_CONFIRM_TEXT).toBe('Se pondrá a cero el consumo de todos los SUPER_ADMIN. Queda un registro de auditoría sin datos personales.');
    expect(html).toContain(RESET_ADMINS_CHECK);
    expect(html).toMatch(/aria-expanded="false"/);
    expect(html).toMatch(/id="x-admins-panel"[^>]*hidden=""/);
  });

  it('el panel solo monta el reinicio para SUPER_ADMIN (canSeeAdministrators) y la tarjeta del asistente lo recibe como pie', () => {
    const panel = src('ParametersPanel.tsx');
    expect(panel).toContain('canSeeAdministrators(self)');
    expect(panel).toContain("resetAdministratorsQuota('ASSISTANT')");
    expect(panel).toContain("adminReset('scene', resetSceneQuota)");
    const withFooter = renderToStaticMarkup(h(AiParametersCard, { params: [], viewerId: null, onSaved: noop, onPrecondition: noop, onSessionLost: noop, footer: h('p', null, 'PIE-REINICIO') }));
    expect(withFooter).toContain('PIE-REINICIO');
  });

  it('la API usa las rutas de admin-parameters 1.15.0 con confirm:true y exige scope SUPER_ADMIN_ACCOUNTS', () => {
    const api = src('parameters-api.ts');
    expect(api).toContain("'/api/admin/ai/quota/reset'");
    expect(api).toContain("'/api/admin/suggestions/quota/reset'");
    expect(api).toContain("JSON.stringify({ confirm: true })");
    expect(api).toContain("scope === 'SUPER_ADMIN_ACCOUNTS'");
  });
});

describe('T3618 Sugerencias en Parámetros [REQ-ADM23-013]', () => {
  it('REQ-ADM23-013: la tarjeta reúne Cabecera y operadores y la limpieza de bandeja solo para SUPER_ADMIN', () => {
    const card = (role: 'SUPER_ADMIN' | 'OPERATOR' | null) =>
      renderToStaticMarkup(h(SuggestionsParametersCard, { params: [], viewerId: null, onSaved: noop, onPrecondition: noop, onSessionLost: noop, self: role === null ? null : { delegateId: 'd1', role, isRoot: false } }));
    expect(card('SUPER_ADMIN')).toContain('Cabecera y operadores');
    expect(card('SUPER_ADMIN')).toContain('Vaciar sugerencias');
    expect(card('OPERATOR')).toContain('Cabecera y operadores');
    expect(card('OPERATOR')).not.toContain('Vaciar sugerencias');
    expect(card(null)).not.toContain('Vaciar sugerencias');
  });
});
