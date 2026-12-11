import { createElement as h, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import * as panelMod from '../../../src/presentation/admin/SceneLimitsPanel.tsx';
import { SceneLimitsPanel } from '../../../src/presentation/admin/SceneLimitsPanel.tsx';
import * as view from '../../../src/presentation/admin/scene-limits-view.ts';
import { LIMIT_KEYS as FIXTURE_KEYS, LIMIT_SCOPE, SEED_VALUES } from '../../fixtures/scene-limits-a2-017.ts';

/**
 * T2445 (Feature 017, Bloque I, punto B; PRUEBAS ROJAS hasta T2446/T2447; `/keymaker`): parte de cliente de la opcion U (Q17-I-01 = U). `/admin -> Parametros` con 11 limites (sin «Techo absoluto de gasto»),
 * techo sin maximo de politica («Minimo 0,000001 USD, sin maximo.»), cota tecnica de entero seguro y CONFIRMACION al superar 5,00 USD segun el acta `/sati` T2440 §2.3 (grupo en linea, no modal).
 * Contrato fijado para T2447:
 *  - `scene-limits-view.ts`: `LIMIT_KEYS` (11), sin `scene.monthly_cap_absolute_micro_usd` en `LIMIT_NAME`/`LIMIT_UNIT`/`LIMIT_DESCRIPTION`/`LIMIT_BLOCKS`; `LIM_CAP_CONFIRM_FROM_MICRO_USD` (= 5 000 000, umbral de la
 *    confirmacion, NO tope); `requiresCapConfirmation(key, micro)` (solo el techo mensual y solo si `micro > 5 000 000`); `capConfirmTitle(v)`, `capConfirmBody(v)`, `capConfirmYes(v)`, `capConfirmYesLabel(v)`,
 *    `LIM_CAP_CONFIRM_CANCEL` con `v` = `usdAmount(micro)` (p. ej. «100,00»); `draftToValue` sin respaldo de 5 000 000 y con cota segura; `limHintRange` del techo = «Minimo 0,000001 USD, sin maximo.».
 *  - `SceneLimitsPanel.tsx`: `CapConfirmation` (componente SIN hooks; props `valueMicro`, `busy`, `groupRef`, `onConfirm`, `onCancel`): `role="group"`, `tabIndex=-1`, `aria-labelledby` -> h5, Esc = `onCancel`.
 *    El foco al grupo al aparecer, el retorno del foco al campo al cancelar y el envio solo tras confirmar son del `LimitCard` y se prueban en e2e (T2455: sin jsdom en las pruebas unitarias).
 * Sin PII ni claves reales.
 *
 * @implements REQ-ADM17-004, REQ-ADM17-005, REQ-ADM17-007, EDGE-017-022, SC-017-024, AD-17-39, AD-17-40
 * Cubre SC-017-024
 */
const mod = view as unknown as Record<string, unknown>;
const ABS = 'scene.monthly_cap_absolute_micro_usd';
const CAP = 'scene.monthly_cap_micro_usd';
const KEYS11 = FIXTURE_KEYS.slice(0, 11).filter((k) => (k as string) !== ABS); // 023: las 3 claves de admin 1.15.1 no tienen tarjeta en este panel
const call = <R>(name: string, ...args: unknown[]): R => {
  const f = mod[name];
  if (typeof f !== 'function') throw new Error(`falta la funcion ${name} en scene-limits-view.ts`);
  return (f as (...a: unknown[]) => R)(...args);
};
const text = (name: string): string => {
  const v = mod[name];
  if (typeof v !== 'string') throw new Error(`falta la constante ${name} en scene-limits-view.ts`);
  return v;
};
const item = (key: (typeof FIXTURE_KEYS)[number]) => ({ key, value: SEED_VALUES[key], defaultValue: SEED_VALUES[key], unit: 'IMAGES', scope: LIMIT_SCOPE[key], description: `Descripcion de ${key}`, min: 1, max: key === CAP ? Number.MAX_SAFE_INTEGER : key.startsWith('scene.cost_micro_usd.') ? 1_000_000 : 5_000_000, /* costos: max real del catalogo (1 USD) */ lastEditedAt: null, lastEditedBy: null, writable: true });
const list11 = { items: KEYS11.map(item), imagesFit: [{ model: 'gemini-2.5-flash-image', costMicroUsd: 45_000, fits: 111 }], activeModel: 'gemini-2.5-flash-image', monthSpendMicroUsd: 0, monthlyCapMicroUsd: 5_000_000 };
const panel = (): string => renderToStaticMarkup(h(SceneLimitsPanel, { list: list11 } as never));
const cardOf = (html: string, key: string): string => new RegExp(`<li data-limit-key="${key.replace(/\./g, '\\.')}"[\\s\\S]*?</li>`).exec(html)?.[0] ?? '';

describe('T2445 (2) catalogo de 11 claves en la interfaz (REQ-ADM17-005)', () => {
  it('[REQ-ADM17-005] [2] LIMIT_KEYS, LIMIT_NAME, LIMIT_UNIT y LIMIT_DESCRIPTION tienen 11 claves y ninguna es el absoluto', () => {
    expect(mod['LIMIT_KEYS'] as readonly string[]).toHaveLength(14); // 023: 11 + 3 de admin 1.15.1
    for (const name of ['LIMIT_KEYS', 'LIMIT_NAME', 'LIMIT_UNIT', 'LIMIT_DESCRIPTION']) {
      const v = mod[name] as readonly string[] | Record<string, string>;
      const keys = Array.isArray(v) ? v : Object.keys(v);
      expect(keys, name).toHaveLength(14);
      expect(keys, name).not.toContain(ABS);
    }
  });

  it('[2] LIMIT_BLOCKS: «Plataforma» tiene techo y cupo y «Costos» (023, T3536) los dos costos, sin el absoluto; en total 11 claves en los cinco bloques', () => {
    const blocks = mod['LIMIT_BLOCKS'] as readonly { keys: readonly string[] }[];
    expect(blocks[0]?.keys).toEqual([CAP, 'scene.global_quota_max']);
    expect(blocks[2]?.keys).toEqual(['scene.cost_micro_usd.gemini-2.5-flash-image', 'scene.cost_micro_usd.gemini-3.1-flash-image']);
    expect(blocks.flatMap((b) => [...b.keys]).sort()).toEqual([...KEYS11].sort());
  });

  it('[2] el panel pinta 11 tarjetas y 11 formularios; no existe «Techo absoluto de gasto» ni «Tope de seguridad del gasto mensual»; el techo mensual se llama «Techo mensual de gasto»', () => {
    const html = panel();
    expect((html.match(/data-limit-key=/g) ?? []).length).toBe(11);
    expect((html.match(/<form aria-label="Editar /g) ?? []).length).toBe(11);
    expect(html).not.toContain('Techo absoluto');
    expect(html).not.toContain('Tope de seguridad del gasto mensual');
    expect(html).not.toContain(ABS);
    expect(cardOf(html, CAP)).toContain('Techo mensual de gasto');
  });
});

describe('T2445 (1)(5) techo sin maximo de politica en la interfaz (REQ-ADM17-004, EDGE-017-022)', () => {
  const capItem = { min: 1, max: Number.MAX_SAFE_INTEGER };

  it('[REQ-ADM17-004] [1] draftToValue acepta 100, «100,00» y «100.5» USD como 100 000 000 y 100 500 000 µUSD, sin error de rango', () => {
    expect(call('draftToValue', CAP, '100', capItem)).toEqual({ value: 100_000_000 });
    expect(call('draftToValue', CAP, '100,00', capItem)).toEqual({ value: 100_000_000 });
    expect(call('draftToValue', CAP, '100.5', capItem)).toEqual({ value: 100_500_000 });
    expect(call('draftToValue', CAP, '5,000001', capItem)).toEqual({ value: 5_000_001 });
  });

  it('[1][5] sin respaldo de 5 000 000: con max null el techo tambien acepta 100 USD (la unica cota es tecnica)', () => {
    expect(call('draftToValue', CAP, '100', { min: 1, max: null })).toEqual({ value: 100_000_000 });
  });

  it('[5] cota tecnica de entero seguro: 9007199254,740991 USD = MAX_SAFE_INTEGER se acepta; un µUSD mas, no; el error no menciona 5,00 USD ni «Entre»', () => {
    expect(call('draftToValue', CAP, '9007199254,740991', capItem)).toEqual({ value: Number.MAX_SAFE_INTEGER });
    const over = call<{ error?: string }>('draftToValue', CAP, '9007199254,740992', capItem);
    expect(over.error).toBeTypeOf('string');
    expect(over.error).not.toMatch(/5,00 USD|Entre /);
  });

  it('[5] el minimo sigue en 0,000001 USD: 0 y vacio dan error de rango; mas de 6 decimales conserva «Usa hasta 6 decimales.»', () => {
    expect(call<{ error?: string }>('draftToValue', CAP, '0', capItem).error).toBeTypeOf('string');
    expect(call<{ error?: string }>('draftToValue', CAP, '', capItem).error).toBeTypeOf('string');
    expect(call('draftToValue', CAP, '1,0000001', capItem)).toEqual({ error: 'Usa hasta 6 decimales.' });
    expect(call('draftToValue', CAP, '0,000001', capItem)).toEqual({ value: 1 });
  });

  it('[1] la pista del techo es «Mínimo 0,000001 USD, sin máximo.» y desaparece «Entre 0,000001 y 5,00 USD»', () => {
    expect(call('limHintRange', CAP, 1, Number.MAX_SAFE_INTEGER)).toBe('Mínimo 0,000001 USD, sin máximo.');
    expect(call('limHintRange', CAP, 1, null)).toBe('Mínimo 0,000001 USD, sin máximo.');
    const card = cardOf(panel(), CAP);
    expect(card).toContain('Mínimo 0,000001 USD, sin máximo. Puede tardar hasta 1 minuto en aplicarse.');
    expect(panel()).not.toMatch(/Entre 0,000001 y 5,00 USD/);
  });

  it('[1] el techo se muestra como «100,00 USD» sin maximo; el valor por defecto sigue siendo la semilla 5,00 USD', () => {
    const l = { ...list11, monthlyCapMicroUsd: 100_000_000, items: list11.items.map((i) => (i.key === CAP ? { ...i, value: 100_000_000 } : i)) };
    const html = renderToStaticMarkup(h(SceneLimitsPanel, { list: l } as never));
    const card = cardOf(html, CAP);
    expect(card).toContain('Valor vigente: </dt><dd class="inline">100,00 USD');
    expect(card).toContain('Valor por defecto: </dt><dd class="inline">5,00 USD');
    expect(html).toContain('Techo 100,00 USD');
  });

  it('[1] otras unidades conservan su rango propio (cupo global 1..5 000 000, mascotas 1..8): la ausencia de tope es solo del techo', () => {
    expect(call('draftToValue', 'scene.limit.max_pets', '9', { min: 1, max: 8 })).toMatchObject({ error: expect.any(String) });
    expect(call('draftToValue', 'scene.global_quota_max', '5000001', { min: 1, max: 5_000_000 })).toMatchObject({ error: expect.any(String) });
  });
});

describe('T2445 (4) confirmacion al superar 5,00 USD: reglas y texto (REQ-ADM17-007, sati T2440 §2.3)', () => {
  it('[REQ-ADM17-007] [4] el umbral es la semilla 5 000 000 y la confirmacion exige estrictamente MAS de 5,00 USD solo en el techo mensual', () => {
    expect(mod['LIM_CAP_CONFIRM_FROM_MICRO_USD']).toBe(5_000_000);
    expect(call('requiresCapConfirmation', CAP, 5_000_000)).toBe(false);
    expect(call('requiresCapConfirmation', CAP, 5_000_001)).toBe(true);
    expect(call('requiresCapConfirmation', CAP, 100_000_000)).toBe(true);
    expect(call('requiresCapConfirmation', CAP, 1)).toBe(false);
    expect(call('requiresCapConfirmation', CAP, 4_999_999)).toBe(false);
    for (const other of ['scene.cost_micro_usd.gemini-2.5-flash-image', 'scene.global_quota_max', 'scene.limit.max_pets']) expect(call('requiresCapConfirmation', other, 100_000_000), other).toBe(false);
  });

  it('[4] textos de la confirmacion con el valor (sin equivalente en pesos): titulo, cuerpo, boton principal y Cancelar', () => {
    expect(call('capConfirmTitle', '100,00')).toBe('¿Subir el techo mensual a 100,00 USD?');
    expect(call('capConfirmYes', '100,00')).toBe('Sí, subir a 100,00 USD');
    expect(call('capConfirmYesLabel', '100,00')).toBe('Confirmar techo mensual de 100,00 USD');
    expect(text('LIM_CAP_CONFIRM_CANCEL')).toBe('Cancelar');
    const body = call<string>('capConfirmBody', '100,00');
    expect(body).toBe(
      'Estás fijando un techo más alto que el valor inicial de 5,00 USD. La plataforma podrá gastar hasta 100,00 USD al mes creando imágenes. Este valor queda registrado con tu nombre y la fecha. El límite de gasto que pusiste en la consola de Google sigue siendo la última barrera: revísalo si cambias este valor.',
    );
    for (const s of [call<string>('capConfirmTitle', '100,00'), call<string>('capConfirmYes', '100,00'), body]) expect(s).not.toMatch(/COP|pesos|\$|equivale/i);
  });
});

type Props = Record<string, unknown> & { children?: ReactNode; onClick?: () => void; onKeyDown?: (e: unknown) => void };
const walk = (node: ReactNode, out: ReactElement<Props>[] = []): ReactElement<Props>[] => {
  if (node === null || node === undefined || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const c of node) walk(c as ReactNode, out);
    return out;
  }
  const el = node as ReactElement<Props>;
  out.push(el);
  walk(el.props?.children, out);
  return out;
};

describe('T2445 (4) CapConfirmation: grupo en linea, foco, Esc y botones (sati T2440 §2.3)', () => {
  const CapConfirmation = (panelMod as unknown as Record<string, unknown>)['CapConfirmation'] as ((p: Record<string, unknown>) => ReactElement<Props>) | undefined;
  const make = (over: Record<string, unknown> = {}) => {
    if (typeof CapConfirmation !== 'function') throw new Error('falta el componente CapConfirmation en SceneLimitsPanel.tsx');
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const groupRef = { current: null };
    const props = { valueMicro: 100_000_000, busy: false, groupRef, onConfirm, onCancel, ...over };
    return { props, onConfirm, onCancel, groupRef, tree: CapConfirmation(props) };
  };

  it('[4] marcado: role=group, tabindex=-1, aria-labelledby apunta al h5 con el titulo; NO es dialogo modal', () => {
    const { props } = make();
    const html = renderToStaticMarkup(h(CapConfirmation as never, props as never));
    expect(html).toMatch(/<div[^>]*role="group"/);
    expect(html).toMatch(/<div[^>]*tabindex="-1"/);
    const labelled = /aria-labelledby="([^"]+)"/.exec(html)?.[1] ?? '';
    expect(labelled).not.toBe('');
    expect(html).toMatch(new RegExp(`<h5[^>]*id="${labelled}"[^>]*>¿Subir el techo mensual a 100,00 USD\\?</h5>`));
    expect(html).not.toMatch(/role="(alert)?dialog"|aria-modal/);
    expect(html).toContain('Estás fijando un techo más alto que el valor inicial de 5,00 USD.');
  });

  it('[4] dos botones de 48 px (min-h-12) apilados a 320 y en fila desde 640: «Sí, subir a 100,00 USD» (nombre accesible «Confirmar techo mensual de 100,00 USD») y «Cancelar»', () => {
    const { props } = make();
    const html = renderToStaticMarkup(h(CapConfirmation as never, props as never));
    const buttons = [...html.matchAll(/<button[^>]*>[\s\S]*?<\/button>/g)].map((m) => m[0]);
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toContain('Sí, subir a 100,00 USD');
    expect(buttons[0]).toContain('aria-label="Confirmar techo mensual de 100,00 USD"');
    expect(buttons[1]).toContain('>Cancelar<');
    for (const b of buttons) expect(b).toMatch(/type="button"/);
    for (const b of buttons) expect(b).toContain('min-h-12');
    expect(html).toMatch(/grid gap-2 sm:flex/);
  });

  it('[4] foco: el grupo recibe `groupRef` (el LimitCard le da el foco al aparecer)', () => {
    const { tree, groupRef } = make();
    expect(tree.props['ref'] ?? (tree as unknown as { ref?: unknown }).ref).toBe(groupRef);
  });

  it('[4] Esc cancela (onCancel una vez, sin confirmar); otras teclas no hacen nada', () => {
    const { tree, onCancel, onConfirm } = make();
    const keyDown = tree.props.onKeyDown;
    expect(keyDown).toBeTypeOf('function');
    const esc = { key: 'Escape', preventDefault: vi.fn(), stopPropagation: vi.fn() };
    keyDown?.(esc);
    expect(onCancel).toHaveBeenCalledTimes(1);
    keyDown?.({ key: 'Enter', preventDefault: vi.fn(), stopPropagation: vi.fn() });
    keyDown?.({ key: 'Tab', preventDefault: vi.fn(), stopPropagation: vi.fn() });
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('[4] los botones disparan solo su accion: «Sí, subir…» -> onConfirm; «Cancelar» -> onCancel', () => {
    const { tree, onCancel, onConfirm } = make();
    const buttons = walk(tree).filter((e) => e.type === 'button');
    expect(buttons).toHaveLength(2);
    buttons[1]?.props.onClick?.();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
    buttons[0]?.props.onClick?.();
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('[4] ocupado: el boton principal pasa a «Guardando…», aria-disabled y NO reenvia (doble clic ignorado)', () => {
    const { tree, onConfirm } = make({ busy: true });
    const primary = walk(tree).filter((e) => e.type === 'button')[0] as ReactElement<Props>;
    expect(primary.props['aria-disabled']).toBe('true');
    primary.props.onClick?.();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(JSON.stringify(walk(tree).map((e) => e.props?.children))).toContain('Guardando…');
  });

  it('[4] el valor sale del valueMicro con formato usdAmount: 5 000 001 -> «5,000001 USD»; 250 000 000 -> «250,00 USD»', () => {
    const a = renderToStaticMarkup(h(CapConfirmation as never, make({ valueMicro: 5_000_001 }).props as never));
    const b = renderToStaticMarkup(h(CapConfirmation as never, make({ valueMicro: 250_000_000 }).props as never));
    expect(a).toContain('¿Subir el techo mensual a 5,000001 USD?');
    expect(b).toContain('Sí, subir a 250,00 USD');
  });
});
