import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SceneLimitsPanel } from '../../../src/presentation/admin/SceneLimitsPanel.tsx';
import { parseLimitPreview, parseLimitsList } from '../../../src/presentation/admin/scene-limits-api.ts';
import { LIMIT_KEYS, draftToValue, formatLimitValue, limErrCap, parseUsdToMicro, previewText, usdText } from '../../../src/presentation/admin/scene-limits-view.ts';
import { LIMIT_SCOPE, SEED_VALUES } from '../../fixtures/scene-limits-a2-017.ts';

/**
 * T2415 (Feature 017, Bloque A2; `/keymaker`): vista pura y tarjetas de los 11 limites en /admin (acta `/sati` T2402): formato USD por aritmetica entera, conversion y validacion de borradores, texto
 * «caben N imagenes» de la vista previa y del rechazo, validacion de forma del cliente y tarjetas con las cuatro etiquetas de datos.
 *
 * @implements REQ-BUG17-007, REQ-BUG17-009, SC-017-012, SC-017-015
 */
const item = (key: (typeof LIMIT_KEYS)[number]) => ({ key, value: SEED_VALUES[key], defaultValue: SEED_VALUES[key], unit: 'IMAGES', scope: LIMIT_SCOPE[key], description: `Descripcion de ${key}`, min: 1, max: 5_000_000, lastEditedAt: null, lastEditedBy: null, writable: true });
const list = { items: LIMIT_KEYS.map(item), imagesFit: [{ model: 'gemini-2.5-flash-image', costMicroUsd: 45_000, fits: 111 }], activeModel: 'gemini-2.5-flash-image', monthSpendMicroUsd: 0, monthlyCapMicroUsd: 5_000_000 };

describe('T2415 formato y conversion de USD (sin coma flotante)', () => {
  it('[REQ-BUG17-009] 5 000 000 -> «5,00 USD»; 45 000 -> «0,045 USD»; 11 250 000 -> «11,25 USD»', () => {
    expect([usdText(5_000_000), usdText(45_000), usdText(11_250_000), usdText(75_000)]).toEqual(['5,00 USD', '0,045 USD', '11,25 USD', '0,075 USD']);
  });

  it('[REQ-BUG17-009] «0,045», «0.045» y «5» se convierten a micro-USD enteros; mas de 6 decimales y texto no numerico se rechazan', () => {
    expect([parseUsdToMicro('0,045'), parseUsdToMicro('0.045'), parseUsdToMicro('5'), parseUsdToMicro('5,000001')]).toEqual([45_000, 45_000, 5_000_000, 5_000_001]);
    expect(parseUsdToMicro('0,0000001')).toBe('DECIMALS');
    expect(parseUsdToMicro('abc')).toBeNull();
    expect(parseUsdToMicro('-1')).toBeNull();
  });

  it('[REQ-BUG17-009] formato de valor por unidad con singular y plural', () => {
    expect(formatLimitValue('scene.global_quota_max', 80)).toBe('80 imágenes');
    expect(formatLimitValue('scene.limit.max_pets', 1)).toBe('1 mascota');
    expect(formatLimitValue('scene.user_quota.period', 'MONTH')).toBe('Mes');
    expect(formatLimitValue('scene.limit.cooldown_seconds', 60)).toBe('60 segundos');
  });
});

describe('T2415 borradores y rechazo de la regla de guardado (REQ-BUG17-007, SC-017-015)', () => {
  it('[SC-017-015] entero fuera de rango o no entero = error en linea que nombra el limite; dentro de rango = valor', () => {
    expect(draftToValue('scene.user_quota.max', '5', { min: 1, max: 50 })).toEqual({ value: 5 });
    expect(draftToValue('scene.user_quota.max', '51', { min: 1, max: 50 })).toMatchObject({ error: expect.stringContaining('Generaciones por persona') });
    expect(draftToValue('scene.user_quota.max', '5.5', { min: 1, max: 50 })).toHaveProperty('error');
    expect(draftToValue('scene.cost_micro_usd.gemini-2.5-flash-image', '0,045', { min: 1, max: 1_000_000 })).toEqual({ value: 45_000 });
  });

  it('[REQ-BUG17-007] el rechazo y la vista previa dicen cuantas imagenes caben (111) y que no se guardo', () => {
    const preview = { accepted: false, fits: 111, globalQuotaMax: 250, capacityMicroUsd: 11_250_000, monthlyCapMicroUsd: 5_000_000 };
    expect(previewText(preview)).toContain('Caben 111 imágenes');
    expect(limErrCap('scene.global_quota_max', preview)).toMatch(/No se guardó Imágenes por mes en toda la plataforma\..*11,25 USD.*5,00 USD.*caben 111 imágenes/);
    expect(previewText({ ...preview, accepted: true, globalQuotaMax: 80, capacityMicroUsd: 3_600_000 })).toContain('caben 111 imágenes al mes');
  });
});

describe('T2415 cliente: validacion de forma', () => {
  it('[REQ-BUG17-009] una lista con una clave fuera del catalogo o un tipo incorrecto se descarta (falla cerrado)', () => {
    expect(parseLimitsList(list)?.items).toHaveLength(14); // 023: 11 + 3 de admin 1.15.1
    expect(parseLimitsList({ ...list, items: [{ ...item('scene.global_quota_max'), key: 'scene.t_gen' }] })).toBeNull();
    expect(parseLimitsList({ ...list, monthSpendMicroUsd: 'x' })).toBeNull();
    expect(parseLimitPreview({ accepted: true, fits: 1, globalQuotaMax: 1, capacityMicroUsd: 1, monthlyCapMicroUsd: 1 })).toEqual({ accepted: true, fits: 1, globalQuotaMax: 1, capacityMicroUsd: 1, monthlyCapMicroUsd: 1 });
    expect(parseLimitPreview({ accepted: 'si' })).toBeNull();
  });
});

describe('T2415 tarjetas', () => {
  it('[SC-017-012] 11 tarjetas con las cuatro etiquetas, la vista previa solo en las 4 claves de la regla, el periodo como radios y sin T_GEN/T_LEASE', () => {
    const html = renderToStaticMarkup(h(SceneLimitsPanel, { list } as never));
    expect((html.match(/data-limit-key=/g) ?? []).length).toBe(11);
    for (const label of ['Valor vigente', 'Valor por defecto', 'Alcance', 'Última edición']) expect((html.match(new RegExp(`${label}: `, 'g')) ?? []).length, label).toBe(11);
    expect((html.match(/role="status"/g) ?? []).length).toBe(4);
    expect(html).toContain('type="radio"');
    expect(html).toContain('Sin cambios: valor inicial del sistema');
    expect(html).not.toMatch(/T_GEN|T_LEASE/);
  });

  it('[SC-017-012] con writable = false no hay formulario y se dice «Solo lectura con tu rol.»', () => {
    const ro = { ...list, items: list.items.map((i) => ({ ...i, writable: false })) };
    const html = renderToStaticMarkup(h(SceneLimitsPanel, { list: ro } as never));
    expect(html).not.toContain('<form');
    expect(html).toContain('Solo lectura con tu rol.');
  });

  it('[BAJA-1][WCAG 2.4.6] los 11 botones «Guardar» y los 11 formularios tienen un nombre accesible UNICO por limite (T2423)', () => {
    const html = renderToStaticMarkup(h(SceneLimitsPanel, { list } as never));
    const buttons = [...html.matchAll(/<button type="submit"[^>]*aria-label="([^"]+)"/g)].map((m) => m[1]);
    const forms = [...html.matchAll(/<form aria-label="([^"]+)"/g)].map((m) => m[1]);
    expect(buttons).toHaveLength(11);
    expect(forms).toHaveLength(11);
    expect(new Set(buttons).size).toBe(11);
    expect(new Set(forms).size).toBe(11);
    // El texto visible («Guardar») va al inicio del nombre accesible (WCAG 2.5.3) y ningun nombre es solo «Guardar».
    for (const name of buttons) expect(name).toMatch(/^Guardar \S.+/);
    expect(buttons).toContain('Guardar Imágenes por mes en toda la plataforma');
  });
});
