import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as panelMod from '../../../src/presentation/admin/SceneLimitsPanel.tsx';
import { SceneLimitsPanel } from '../../../src/presentation/admin/SceneLimitsPanel.tsx';
import * as view from '../../../src/presentation/admin/scene-limits-view.ts';
import { LIMIT_KEYS, LIMIT_SCOPE, SEED_VALUES } from '../../fixtures/scene-limits-a2-017.ts';

/**
 * T2442 (Feature 017, Bloque I, sin punto B; PRUEBAS ROJAS hasta T2443; `/keymaker`): `/admin -> Parametros` en cuatro bloques con resumen (acordeon), copy del cliente, «Periodo» y alcance dinamico de
 * «Generaciones por usuario». Diseno vinculante: `claude/sati-017-T2440-2026-12-01.md` §1 (A), §3 (C), `H-17-I1` (bloque 4 = solo `scene.limit.max_pets`), `H-17-I2` (copy del cliente, `LIMIT_DESCRIPTION`),
 * `H-17-I5` (tarjetas h5), `H-17-I7` (`periodDraft`), `AD-17-41`, REQ-ADM17-001, -002, -003, -006, EDGE-017-024, SC-017-023, SC-017-025.
 * Contrato fijado para T2443:
 *  - `scene-limits-view.ts`: `LIMIT_BLOCKS` (id, title, description, keys), `LIMIT_DESCRIPTION` por clave, `LIM_UNSAVED`, `LIM_PERIOD_HINT`, `blockSummary(id, list)`, `userQuotaScope(periodDraft, savedPeriod)`.
 *  - `SceneLimitsPanel.tsx`: exporta `LimitBlock` (`block`, `open`, `unsaved`, `summary`, `onToggle`, `children`) y `LimitCard` (props nuevas `period` = borrador, `savedPeriod`, `onPeriodDraft`, `onDirty`).
 *  - Panel: los cuatro paneles se montan siempre y se ocultan con `hidden` (conservan borradores); estado inicial plegado; sin `sub` en URL.
 * Sin jsdom (render estatico); sin PII ni claves reales.
 *
 * @implements REQ-ADM17-001, REQ-ADM17-002, REQ-ADM17-003, REQ-ADM17-006, EDGE-017-024, SC-017-023, SC-017-025
 */
const mod = view as unknown as Record<string, unknown>;
const LimitBlock = (panelMod as unknown as Record<string, unknown>)['LimitBlock'] as never;
const LimitCard = (panelMod as unknown as Record<string, unknown>)['LimitCard'] as never;
const item = (key: (typeof LIMIT_KEYS)[number]) => ({ key, value: SEED_VALUES[key], defaultValue: SEED_VALUES[key], unit: 'IMAGES', scope: LIMIT_SCOPE[key], description: `Descripcion de ${key}`, min: 1, max: 5_000_000, lastEditedAt: null, lastEditedBy: null, writable: true });
const list = { items: LIMIT_KEYS.map(item), imagesFit: [{ model: 'gemini-2.5-flash-image', costMicroUsd: 45_000, fits: 111 }], activeModel: 'gemini-2.5-flash-image', monthSpendMicroUsd: 0, monthlyCapMicroUsd: 5_000_000 };
const panel = (l = list): string => renderToStaticMarkup(h(SceneLimitsPanel, { list: l } as never));
const cardOf = (html: string, key: string): string => new RegExp(`<li data-limit-key="${key.replace(/\./g, '\\.')}"[\\s\\S]*?</li>`).exec(html)?.[0] ?? '';

describe('T2442 (1) acordeon de cuatro bloques con resumen (REQ-ADM17-001, -002, SC-017-023)', () => {
  it('[REQ-ADM17-001] [1] LIMIT_BLOCKS: cuatro bloques con titulo y claves; el bloque 4 contiene SOLO scene.limit.max_pets (H-17-I1); el cupo va antes de los costos', () => {
    const blocks = mod['LIMIT_BLOCKS'] as readonly { id: string; title: string; description: string; keys: readonly string[] }[];
    expect(blocks.map((b) => b.title)).toEqual(['Plataforma', 'Por persona', 'Costos', 'Protección antiabuso', 'Límites de escena y plataforma']); // 023 (T3536, decisión 4 de Neo): Plataforma, Por persona y Costos propio
    expect(blocks[4]?.keys).toEqual(['scene.limit.max_pets']);
    expect(blocks[1]?.keys).toEqual(['scene.user_quota.max', 'scene.user_quota.period']);
    expect(blocks[0]?.keys).toEqual(['scene.monthly_cap_micro_usd', 'scene.global_quota_max']);
    expect(blocks[2]?.keys).toEqual(['scene.cost_micro_usd.gemini-2.5-flash-image', 'scene.cost_micro_usd.gemini-3.1-flash-image']);
    expect(blocks.flatMap((b) => [...b.keys]).sort()).toEqual([...LIMIT_KEYS.slice(0, 11)].sort()); // 023: las 3 claves de 1.15.1 no pertenecen a los bloques antiguos
    expect(blocks[0]?.description).toBe('Aplica a todas las personas juntas: cuánto se puede gastar al mes en crear imágenes y cuántas imágenes se permiten en total.');
  });

  it('[1] el panel pinta cinco encabezados-boton plegados (aria-expanded=false), con aria-controls, resumen visible y descripcion por aria-describedby', () => {
    const html = panel();
    const buttons = [...html.matchAll(/<button[^>]*id="lim-block-([a-z]+)-btn"[^>]*>/g)];
    expect(buttons).toHaveLength(5);
    for (const b of buttons) {
      expect(b[0]).toContain('aria-expanded="false"');
      expect(b[0]).toMatch(/aria-controls="lim-block-[a-z]+-panel"/);
      expect(b[0]).toMatch(/aria-describedby="lim-block-[a-z]+-summary/);
    }
    for (const title of ['Plataforma', 'Por persona', 'Costos', 'Protección antiabuso', 'Límites de escena y plataforma']) expect(html).toContain(title);
    expect(html).not.toMatch(/\?sub=|[&?]sub=|localStorage/);
  });

  it('[REQ-ADM17-002] [1] resumen del encabezado con valores vigentes (visible plegado): presupuesto, cuota, antiabuso y escena', () => {
    const html = panel();
    expect(html).toContain('Techo 5,00 USD · 80 imágenes al mes');
    expect(html).toContain('5 generaciones por persona, por mes');
    expect(html).toContain('15 intentos al día · espera de 60 s · 10 con error y 20 sin imagen por escena');
    expect(html).toContain('Hasta 8 mascotas por escena');
  });

  it('[1] blockSummary: singulares, espera 0, periodo desconocido y otro modelo activo', () => {
    const summary = mod['blockSummary'] as (id: string, l: typeof list) => string;
    const withValues = (over: Record<string, number | string>, extra: Partial<typeof list> = {}) => ({ ...list, ...extra, items: list.items.map((i) => (i.key in over ? { ...i, value: over[i.key] as never } : i)) });
    expect(summary('user', withValues({ 'scene.user_quota.max': 1, 'scene.user_quota.period': 'DAY' }))).toBe('1 generación por persona, por día');
    expect(summary('user', withValues({ 'scene.user_quota.period': 'YEAR' }))).toBe('5 generaciones por persona, por período');
    expect(summary('abuse', withValues({ 'scene.limit.cooldown_seconds': 0 }))).toContain('sin espera');
    expect(summary('scene', withValues({ 'scene.limit.max_pets': 1 }))).toBe('Hasta 1 mascota por escena');
    expect(summary('budget', withValues({ 'scene.global_quota_max': 1 }, { activeModel: 'gemini-3.1-flash-image' }))).toBe('Techo 5,00 USD · 1 imagen al mes');
    expect(summary('costs', withValues({ 'scene.global_quota_max': 1 }, { activeModel: 'gemini-3.1-flash-image' }))).toBe('Gemini 3.1: 0,075 USD por imagen');
  });

  it('[1] los cinco paneles se montan SIEMPRE con hidden (los borradores sobreviven al plegar) y conservan los 11 campos editables con el mismo formulario', () => {
    const html = panel();
    const panels = [...html.matchAll(/<div[^>]*id="lim-block-([a-z]+)-panel"[^>]*>/g)].map((m) => m[0]);
    expect(panels).toHaveLength(5);
    for (const p of panels) {
      expect(p).toMatch(/\bhidden(=""|\s|>)/);
      expect(p).toContain('role="region"');
      expect(p).toMatch(/aria-labelledby="lim-block-[a-z]+-title"/);
    }
    expect((html.match(/data-limit-key=/g) ?? []).length).toBe(11);
    expect((html.match(/<form aria-label="Editar /g) ?? []).length).toBe(11);
  });

  it('[1] el bloque 4 contiene solo la tarjeta de max_pets', () => {
    const html = panel();
    const start = html.indexOf('id="lim-block-scene-panel"');
    expect(start).toBeGreaterThan(-1);
    const tail = html.slice(start);
    expect((tail.match(/data-limit-key=/g) ?? []).length).toBe(1);
    expect(tail).toContain('data-limit-key="scene.limit.max_pets"');
  });

  it('[1] tarjetas h5 (antes h4): ya no hay <h4 id="lim-...-name"> y los titulos de bloque son h4 sin saltos (h3 > h4 > h5)', () => {
    const html = panel();
    expect(html).not.toMatch(/<h4 id="lim-[a-z0-9-]+-name"/);
    expect((html.match(/<h5 id="lim-[a-z0-9-]+-name"/g) ?? []).length).toBe(11);
    expect((html.match(/<h4[^>]*>\s*<button/g) ?? []).length).toBe(5);
  });

  it('[1] LimitBlock: abierto quita hidden y marca aria-expanded=true; plegado conserva los hijos con hidden', () => {
    const block = { id: 'user', title: 'Por persona', description: 'Descripcion del bloque', keys: [] };
    const closed = renderToStaticMarkup(h(LimitBlock, { block, open: false, unsaved: false, summary: 'Resumen X', onToggle: () => undefined }, h('p', null, 'Hijo vivo')));
    const open = renderToStaticMarkup(h(LimitBlock, { block, open: true, unsaved: false, summary: 'Resumen X', onToggle: () => undefined }, h('p', null, 'Hijo vivo')));
    expect(closed).toContain('Hijo vivo');
    expect(closed).toContain('Resumen X');
    expect(closed).toContain('aria-expanded="false"');
    expect(closed).toMatch(/id="lim-block-user-panel"[^>]*hidden|hidden[^>]*id="lim-block-user-panel"/);
    expect(open).toContain('aria-expanded="true"');
    expect(open).not.toMatch(/id="lim-block-user-panel"[^>]*hidden|hidden[^>]*id="lim-block-user-panel"/);
  });

  it('[1] «● Cambios sin guardar»: aparece (texto + marca) solo con unsaved y entra en aria-describedby del boton', () => {
    expect(mod['LIM_UNSAVED']).toBe('● Cambios sin guardar');
    const block = { id: 'budget', title: 'Plataforma', description: 'd', keys: [] };
    const dirty = renderToStaticMarkup(h(LimitBlock, { block, open: false, unsaved: true, summary: 'Resumen', onToggle: () => undefined }));
    const clean = renderToStaticMarkup(h(LimitBlock, { block, open: false, unsaved: false, summary: 'Resumen', onToggle: () => undefined }));
    expect(dirty).toContain('● Cambios sin guardar');
    expect(clean).not.toContain('Cambios sin guardar');
    const describedBy = /aria-describedby="([^"]+)"/.exec(dirty)?.[1] ?? '';
    for (const id of describedBy.split(' ')) expect(dirty).toContain(`id="${id}"`);
    expect(describedBy.split(' ').length).toBe(2);
  });

  it('[1][REQ-ADM17-003] sin regresion: el panel conserva «Resumen del mes», PUT por tarjeta (formularios) y «Solo lectura con tu rol.» sin formularios', () => {
    const html = panel();
    expect(html).toContain('Resumen del mes');
    expect(html).toContain('Regla: el cupo de imágenes por el costo de cada imagen no puede superar el techo mensual.');
    const ro = panel({ ...list, items: list.items.map((i) => ({ ...i, writable: false })) });
    expect(ro).not.toContain('<form');
    expect(ro).toContain('Solo lectura con tu rol.');
  });
});

describe('T2442 (2) copy del cliente y pista de «Periodo» (REQ-ADM17-006, H-17-I2)', () => {
  it('[REQ-ADM17-006] [2] LIMIT_DESCRIPTION: copy del cliente por clave, sin jerga DAY/WEEK/MONTH ni «Periodo» sin tilde', () => {
    const d = mod['LIMIT_DESCRIPTION'] as Record<string, string>;
    expect(Object.keys(d).sort()).toEqual([...LIMIT_KEYS].sort());
    expect(d['scene.user_quota.period']).toBe('Cada cuánto se reinicia el número de generaciones que puede crear cada persona. Al reiniciarse, todos vuelven a tener su cupo completo.');
    expect(d['scene.user_quota.max']).toBe('Cuántas generaciones puede crear cada persona en un período. Cuando las usa todas, espera a que el período se reinicie.');
    expect(d['scene.limit.max_pets']).toBe('Cuántas mascotas pueden aparecer juntas en una misma escena.');
    for (const text of Object.values(d)) expect(text).not.toMatch(/\b(DAY|WEEK|MONTH)\b|PLATFORM_|micro/);
  });

  it('[2] la tarjeta pinta el copy del cliente y IGNORA item.description del servidor', () => {
    const html = panel();
    expect(html).not.toContain('Descripcion de scene');
    expect(html).toContain('Cada cuánto se reinicia el número de generaciones que puede crear cada persona.');
  });

  it('[2] «Período»: pista «Valores permitidos: Día, Semana o Mes.» y NUNCA «Entre 0 y 5000000» en su tarjeta', () => {
    expect(mod['LIM_PERIOD_HINT']).toBe('Valores permitidos: Día, Semana o Mes.');
    const card = cardOf(panel(), 'scene.user_quota.period');
    expect(card).toContain('Valores permitidos: Día, Semana o Mes. Puede tardar hasta 1 minuto en aplicarse.');
    expect(card).not.toMatch(/Entre \d+ y \d+/);
    expect(card).toContain('Todos los usuarios');
    expect(card).toContain('type="radio"');
  });

  it('[2] los demas limites enteros conservan «Entre {min} y {max}.»', () => {
    expect(cardOf(panel(), 'scene.limit.max_pets')).toMatch(/Entre 1 y 5000000\./);
  });
});

describe('T2442 (3) alcance dinamico de «Generaciones por usuario» con periodDraft (EDGE-017-024, H-17-I7, SC-017-025)', () => {
  it('[EDGE-017-024] [3] userQuotaScope: día, semana, mes; desconocido -> «por período»; borrador distinto del vigente añade «(período sin guardar)»', () => {
    const scope = mod['userQuotaScope'] as (draft: string, saved: string) => string;
    expect(scope('MONTH', 'MONTH')).toBe('Cada usuario, por mes');
    expect(scope('DAY', 'DAY')).toBe('Cada usuario, por día');
    expect(scope('WEEK', 'WEEK')).toBe('Cada usuario, por semana');
    expect(scope('DAY', 'MONTH')).toBe('Cada usuario, por día (período sin guardar)');
    expect(scope('YEAR', 'YEAR')).toBe('Cada usuario, por período');
    expect(scope('YEAR', 'MONTH')).toBe('Cada usuario, por período (período sin guardar)');
  });

  const cardProps = (over: Record<string, unknown>) => ({ item: item('scene.user_quota.max'), etag: '"e"', viewerId: null, period: 'MONTH', savedPeriod: 'MONTH', onPeriodDraft: () => undefined, onDirty: () => undefined, onChanged: () => undefined, onSessionLost: () => undefined, ...over });

  it('[3] LimitCard de user_quota.max usa el periodo del FORMULARIO: «por día» + «(período sin guardar)» si difiere del vigente; ya no dice «por mes según el período»', () => {
    const html = renderToStaticMarkup(h(LimitCard, cardProps({ period: 'DAY', savedPeriod: 'MONTH' })));
    expect(html).toContain('Cada usuario, por día (período sin guardar)');
    expect(html).not.toMatch(/según el período|por mes/);
  });

  it('[3] sin borrador distinto: «Cada usuario, por mes» sin aviso; semana y período desconocido', () => {
    expect(renderToStaticMarkup(h(LimitCard, cardProps({})))).toContain('Cada usuario, por mes');
    expect(renderToStaticMarkup(h(LimitCard, cardProps({})))).not.toContain('sin guardar');
    expect(renderToStaticMarkup(h(LimitCard, cardProps({ period: 'WEEK', savedPeriod: 'WEEK' })))).toContain('Cada usuario, por semana');
    expect(renderToStaticMarkup(h(LimitCard, cardProps({ period: 'X', savedPeriod: 'X' })))).toContain('Cada usuario, por período');
  });

  it('[3] el panel con periodo vigente DAY pinta «por día» en Generaciones por usuario y «5 generaciones por persona, por día» en el resumen', () => {
    const withDay = { ...list, items: list.items.map((i) => (i.key === 'scene.user_quota.period' ? { ...i, value: 'DAY' as never } : i)) };
    const html = panel(withDay);
    expect(cardOf(html, 'scene.user_quota.max')).toContain('Cada usuario, por día');
    expect(cardOf(html, 'scene.user_quota.max')).not.toContain('sin guardar');
    expect(html).toContain('5 generaciones por persona, por día');
  });

  it('[3] cableado: el panel eleva period como periodDraft (estado del panel) hacia las dos tarjetas', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('src/presentation/admin/SceneLimitsPanel.tsx', 'utf8');
    expect(src).toMatch(/periodDraft/);
    expect(src).toMatch(/onPeriodDraft/);
    expect(src).toMatch(/onDirty/);
  });
});
