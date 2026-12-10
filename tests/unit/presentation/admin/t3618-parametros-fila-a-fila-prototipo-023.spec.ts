/**
 * T3618 (reabierta, 023): `/admin → Parámetros` sigue el prototipo aprobado `claude/prototipos-023-parametros/parametros.html` FILA A FILA. El test extrae del HTML del prototipo la lista ordenada de rótulos de cada
 * tarjeta (título de tarjeta, `h5` de cada fila y subbloques colapsables) y la compara con el DOM que renderiza `ParametersPanel` con un catálogo completo. Falla si cambia un rótulo, el orden, o si aparece una fila
 * que el prototipo no tiene. Las filas del prototipo SIN clave en el contrato quedan declaradas en `PENDIENTES` (no se inventan en el cliente; las cubrirá la enmienda admin-parameters 1.15.1 de /architect): el test
 * exige que cada una siga ausente del DOM y que no haya otras ausentes sin declarar.
 *
 * @implements REQ-ADM23-009
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ParametersPanel } from '../../../../src/presentation/admin/ParametersPanel.tsx';
import { PARAMETER_KEYS, type ParameterKey, type ParameterView } from '../../../../src/presentation/admin/parameters-api.ts';
import { LIMIT_KEYS } from '../../../../src/presentation/admin/scene-limits-view.ts';

const PROTO = readFileSync('claude/prototipos-023-parametros/parametros.html', 'utf8');

/** Filas del prototipo sin clave en el contrato vigente (admin-parameters 1.15.0). No se mapean a otra clave ni se inventan. */
const PENDIENTES: Readonly<Record<string, readonly string[]>> = {
  'Escena': ['Escenas globales por período', 'Escenas personales al mes', 'Alerta de gasto'],
  'Asistente IA usuario': ['Consultas globales al mes'],
  'Sugerencias': ['Sugerencias globales al mes', 'Sugerencias personales por mes'],
};

const plain = (fragment: string): string =>
  fragment
    .replace(/<svg[\s\S]*?<\/svg>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();

/** Rótulos en orden de documento, agrupados por tarjeta (`h3` con botón) en prototipo y en DOM renderizado. */
function labelsByCard(html: string): Map<string, string[]> {
  const tokens: { at: number; kind: 'card' | 'row'; text: string }[] = [];
  for (const m of html.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/g)) tokens.push({ at: m.index ?? 0, kind: 'card', text: plain(m[1] ?? '') });
  for (const m of html.matchAll(/<h5\b[^>]*>([\s\S]*?)<\/h5>/g)) tokens.push({ at: m.index ?? 0, kind: 'row', text: plain(m[1] ?? '') });
  for (const m of html.matchAll(/<button\b(?=[^>]*aria-controls="[^"]*")(?=[^>]*class="[^"]*(?:disc-btn|w-full items-center justify-between)[^"]*")[^>]*>\s*<span>([\s\S]*?)<\/span>/g)) {
    const text = plain(m[1] ?? '');
    if (!tokens.some((t) => t.text === text && t.kind === 'card' && Math.abs(t.at - (m.index ?? 0)) < 600)) tokens.push({ at: m.index ?? 0, kind: 'row', text });
  }
  tokens.sort((a, b) => a.at - b.at);
  const out = new Map<string, string[]>();
  let card = '';
  for (const t of tokens) {
    if (t.kind === 'card') {
      card = t.text;
      out.set(card, []);
    } else if (card !== '') out.get(card)?.push(t.text);
  }
  return out;
}

const view = (key: ParameterKey): ParameterView => {
  const bool = key === 'scene.enabled' || key.endsWith('.enabled');
  const type = key.includes('prompt') || key === 'suggestions.header_text' ? 'JSON_BLOCKS' : bool ? 'BOOLEAN' : 'INTEGER';
  const value = bool ? 'true' : key === 'scene.provider_model' ? 'gemini-2.5-flash-image' : key === 'scene.provider_driver' ? 'FAKE' : key === 'ai.global_quota_period' ? 'DAY' : key === 'ai.model' || key === 'ai.embedding_model' ? '' : key === 'public.promo_sources' ? '[]' : '5';
  return { key, valueType: type, value, default: value, source: 'DEFAULT', constraints: { min: 0, max: 100000 }, writable: true, lastEditedAt: null, lastEditedBy: null, etag: '"etag-fijo-0001"' };
};
const limitItem = (key: (typeof LIMIT_KEYS)[number]) => ({ key, value: key === 'scene.user_quota.period' ? 'MONTH' : 5, defaultValue: key === 'scene.user_quota.period' ? 'MONTH' : 5, unit: 'IMAGES', scope: 'PLATFORM_MONTH', description: '', min: 0, max: 5_000_000, lastEditedAt: null, lastEditedBy: null, writable: true });
const limits = { etag: '"etag-limites-0001"', list: { items: LIMIT_KEYS.map(limitItem), imagesFit: [], activeModel: 'gemini-2.5-flash-image', monthSpendMicroUsd: 0, monthlyCapMicroUsd: 5_000_000 } };

const rendered = renderToStaticMarkup(
  h(ParametersPanel, {
    viewerId: null,
    onSessionLost: () => undefined,
    self: { delegateId: 'd1', role: 'SUPER_ADMIN', isRoot: true },
    preload: { params: PARAMETER_KEYS.map(view), imagesFit: [], limits: limits as never },
  }),
);
const proto = labelsByCard(PROTO);
const dom = labelsByCard(rendered);

describe('T3618 Parámetros fila a fila según el prototipo aprobado', () => {
  it('el prototipo tiene las seis tarjetas, en este orden', () => {
    expect([...proto.keys()]).toEqual(['Escena', 'Asistente IA usuario', 'Sugerencias', 'Asistente IA veterinario', 'Cuentas estadísticas y visitas', 'Parámetros generales']);
  });

  it('el DOM tiene las mismas seis tarjetas, en el mismo orden', () => {
    expect([...dom.keys()]).toEqual([...proto.keys()]);
  });

  for (const card of ['Escena', 'Asistente IA usuario', 'Sugerencias', 'Asistente IA veterinario', 'Cuentas estadísticas y visitas', 'Parámetros generales']) {
    it(`«${card}»: filas y rótulos literales, en el orden del prototipo (menos las pendientes de clave)`, () => {
      const pend = PENDIENTES[card] ?? [];
      const expected = (proto.get(card) ?? []).filter((l) => !pend.includes(l));
      expect(dom.get(card)).toEqual(expected);
      for (const p of pend) {
        expect(proto.get(card)).toContain(p);
        expect(dom.get(card)).not.toContain(p);
      }
    });
  }

  it('Escena no conserva los bloques antiguos «Plataforma» / «Por persona», ni «AJUSTABLE»', () => {
    expect(dom.get('Escena')).not.toContain('Plataforma');
    expect(dom.get('Escena')).not.toContain('Por persona');
    expect(rendered).not.toContain('Plataforma');
    expect(rendered).not.toContain('Por persona');
    expect(rendered).not.toContain('AJUSTABLE');
  });
});
