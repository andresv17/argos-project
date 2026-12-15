/**
 * T2462 (Feature 017, Bloque J2, GH #126; PRUEBAS ROJAS hasta T2467; `/keymaker`): contrato observable por marcado e inspección de fuente del calendario propio de `DateField` (AD-17-44,
 * acta /sati Bloque J §3.3..3.5, criterios K1..K11). Sin jsdom (OBS-3 de T923): `renderToStaticMarkup` del panel (sin portal) y análisis de la fuente para el cierre en el mismo evento,
 * el retorno de foco, Escape, clic fuera y el foco atrapado; el recorrido con navegador real (320/1024/1280, axe, contraste) es T2472.
 *
 * @implements REQ-PAR17-006, REQ-PAR17-007, EDGE-017-027, EDGE-017-028, EDGE-017-029, SC-017-029
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CalendarPanel } from '../../../src/presentation/web/components/CalendarDialog.tsx';
import { DateField } from '../../../src/presentation/web/components/DateField.tsx';

const noop = (): void => undefined;
const DATE_SOURCE = readFileSync('src/presentation/web/components/DateField.tsx', 'utf8');
const DIALOG_SOURCE = readFileSync('src/presentation/web/components/CalendarDialog.tsx', 'utf8');
const stripComments = (source: string): string => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

const panel = (value: string, extra: Record<string, unknown> = {}, label = 'Fecha'): string =>
  renderToStaticMarkup(h(CalendarPanel, { label, value, todayIso: '2026-12-01', onPick: noop, onClose: noop, ...extra } as never));
const field = (value: string): string => renderToStaticMarkup(h(DateField, { id: 'weights-recordedAt', label: 'Fecha', name: 'recordedAt', value, onChange: noop, errors: {}, required: true }));
const tagsOf = (markup: string, tag: string): string[] => markup.match(new RegExp(`<${tag}\\b[^>]*>`, 'g')) ?? [];

describe('T2462 K1 diálogo modal y estructura (REQ-PAR17-006)', () => {
  it('[REQ-PAR17-006][K1] role=dialog modal con nombre «Elegir fecha: {label}» (aria-labelledby al encabezado)', () => {
    const markup = panel('2026-03-14', {}, 'Fecha de aplicación');
    const dialog = tagsOf(markup, 'div').find((tag) => tag.includes('role="dialog"')) ?? '';
    expect(dialog).toContain('aria-modal="true"');
    const labelledBy = /aria-labelledby="([^"]+)"/.exec(dialog)?.[1] ?? '';
    expect(labelledBy).not.toBe('');
    expect(new RegExp(`<h2[^>]*id="${labelledBy}"[^>]*>Elegir fecha: Fecha de aplicación</h2>`).test(markup)).toBe(true);
  });

  it('[REQ-PAR17-006][K6] role=grid con 7 columnheader (lunes primero) y nombre', () => {
    const markup = panel('2026-03-14');
    const grid = tagsOf(markup, 'table').find((tag) => tag.includes('role="grid"')) ?? '';
    expect(grid).toMatch(/aria-labelledby="[^"]+"/);
    expect(grid).toMatch(/aria-describedby="[^"]+"/);
    const heads = markup.match(/<th\b[^>]*>[^<]*<\/th>/g) ?? [];
    expect(heads).toHaveLength(7);
    expect(heads.map((th) => /<th[^>]*>([^<]*)</.exec(th)?.[1])).toEqual(['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do']);
    expect(heads.every((th) => th.includes('scope="col"') && th.includes('abbr="'))).toBe(true);
    expect(heads[0]).toContain('abbr="lunes"');
  });

  it('[REQ-PAR17-006][K6] un único tabindex=0 en la grilla (el día con foco), el resto -1; el día elegido lleva aria-selected y hoy aria-current="date"', () => {
    const markup = panel('2026-12-04');
    const cells = markup.match(/<td\b[^>]*>[\s\S]*?<\/td>/g) ?? [];
    const dayButtons = cells.filter((td) => td.includes('<button'));
    expect(dayButtons).toHaveLength(31);
    expect(markup.match(/tabindex="0"/g)).toHaveLength(1);
    const focused = dayButtons.filter((td) => td.includes('tabindex="0"'));
    expect(focused).toHaveLength(1);
    expect(focused[0]).toContain('data-iso="2026-12-04"');
    expect(focused[0]).toContain('aria-label="viernes 4 de diciembre de 2026"');
    const selected = cells.filter((td) => /aria-selected="true"/.test(td));
    expect(selected).toHaveLength(1);
    expect(selected[0]).toContain('data-iso="2026-12-04"');
    const current = cells.filter((td) => td.includes('aria-current="date"'));
    expect(current).toHaveLength(1);
    expect(current[0]).toContain('data-iso="2026-12-01"');
  });

  it('[REQ-PAR17-006][K1][EDGE-017-028] sin valor o con valor inválido el foco (tabindex 0) abre en hoy y no hay día elegido', () => {
    for (const value of ['', '2026-02-30', '2026-03-']) {
      const markup = panel(value);
      const focused = (markup.match(/<td\b[^>]*>[\s\S]*?<\/td>/g) ?? []).filter((td) => td.includes('tabindex="0"'));
      expect(focused).toHaveLength(1);
      expect(focused[0]).toContain('data-iso="2026-12-01"');
      expect(markup).not.toContain('aria-selected="true"');
    }
  });

  it('[REQ-PAR17-006] el mes visible es el del valor: marzo de 2026 muestra 31 días, selects con mes y año actuales y región en vivo sr-only', () => {
    const markup = panel('2026-03-14');
    expect((markup.match(/data-iso="2026-03-\d\d"/g) ?? []).length).toBeGreaterThanOrEqual(31);
    expect(markup).not.toContain('data-iso="2026-12-');
    const selects = markup.match(/<select\b[^>]*>[\s\S]*?<\/select>/g) ?? [];
    expect(selects).toHaveLength(2);
    expect(selects[0]).toContain('aria-label="Mes"');
    expect(selects[0]).toMatch(/<option value="3" selected="">marzo<\/option>/);
    expect(selects[0]!.match(/<option /g)).toHaveLength(12);
    expect(selects[1]).toContain('aria-label="Año"');
    expect(selects[1]).toMatch(/<option value="2026" selected="">2026<\/option>/);
    expect(markup).toMatch(/<p[^>]*aria-live="polite"[^>]*>marzo de 2026<\/p>/);
  });

  it('[REQ-PAR17-006] mes anterior/siguiente, «Elegir hoy» y «Cerrar» son botones type=button', () => {
    const markup = panel('2026-03-14');
    for (const name of ['Mes anterior', 'Mes siguiente']) expect(markup).toMatch(new RegExp(`<button[^>]*type="button"[^>]*aria-label="${name}"|<button[^>]*aria-label="${name}"[^>]*type="button"`));
    expect(markup).toMatch(/<button[^>]*type="button"[^>]*>Elegir hoy<\/button>/);
    expect(markup).toMatch(/<button[^>]*type="button"[^>]*>Cerrar<\/button>/);
    expect(tagsOf(markup, 'button').every((tag) => tag.includes('type="button"'))).toBe(true);
  });

  it('[REQ-PAR17-006] la ayuda de teclado es sr-only y describe la grilla', () => {
    const markup = panel('2026-03-14');
    const describedBy = /<table[^>]*aria-describedby="([^"]+)"/.exec(markup)?.[1] ?? '';
    expect(new RegExp(`<p[^>]*id="${describedBy}"[^>]*class="[^"]*sr-only`).test(markup) || new RegExp(`<p[^>]*class="[^"]*sr-only[^"]*"[^>]*id="${describedBy}"`).test(markup)).toBe(true);
    expect(markup).toContain('Entrar para elegir y Escape para cerrar');
  });

  it('[EDGE-017-027] con min y max, los días fuera del rango son botones disabled y «Elegir hoy» se deshabilita si hoy queda fuera', () => {
    const markup = panel('2026-12-04', { min: '2026-12-03', max: '2026-12-10' });
    const dayTag = (iso: string): string => tagsOf(markup, 'button').find((tag) => tag.includes(`data-iso="${iso}"`)) ?? '';
    expect(dayTag('2026-12-02')).toContain('disabled=""');
    expect(dayTag('2026-12-11')).toContain('disabled=""');
    expect(dayTag('2026-12-03')).not.toContain('disabled=""');
    expect(dayTag('2026-12-10')).not.toContain('disabled=""');
    expect(tagsOf(markup, 'button').find((tag) => tag.includes('data-today-button')) ?? '').toContain('disabled=""');
  });
});

describe('T2462 K7 tamaños de objetivo (D-J1 aceptada: 44×48 a 320, 48×48 desde 360)', () => {
  it('[REQ-PAR17-007][K7] celdas de día h-12 con ancho w-11 a 320 y w-12 desde 360', () => {
    const buttons = tagsOf(panel('2026-12-04'), 'button').filter((tag) => tag.includes('data-iso='));
    expect(buttons).toHaveLength(31);
    for (const tag of buttons) {
      expect(tag).toContain('h-12');
      expect(tag).toContain('w-11');
      expect(tag).toContain('min-[360px]:w-12');
    }
  });

  it('[REQ-PAR17-007][K7] botones de mes, «Elegir hoy», «Cerrar» y selects de al menos 48 px (min-h-12; los de mes también min-w-12)', () => {
    const markup = panel('2026-12-04');
    const nonDay = tagsOf(markup, 'button').filter((tag) => !tag.includes('data-iso='));
    expect(nonDay).toHaveLength(4);
    for (const tag of nonDay) expect(tag).toMatch(/\bh-12\b|\bmin-h-12\b/);
    for (const tag of nonDay.filter((t) => t.includes('Mes ')))
      expect(tag).toMatch(/\bw-12\b|\bmin-w-12\b/);
    for (const tag of tagsOf(markup, 'select')) expect(tag).toMatch(/\bh-12\b|\bmin-h-12\b/);
  });

  it('[REQ-PAR17-007][K7] hoja inferior bajo 640 px (ancho completo) y tarjeta centrada de 23,5 rem desde 640 px; sin ancho fijo que desborde', () => {
    const markup = panel('2026-12-04');
    const dialog = tagsOf(markup, 'div').find((tag) => tag.includes('role="dialog"')) ?? '';
    expect(dialog).toContain('w-full');
    expect(dialog).toContain('max-h-[100dvh]');
    expect(dialog).toContain('overflow-y-auto');
    expect(dialog).toContain('sm:w-[23.5rem]');
    expect(dialog).toContain('rounded-t-2xl');
    expect(markup).toMatch(/fixed inset-0/);
  });

  it('[REQ-PAR17-006][K9] estados visuales sin depender solo del color: elegido con relleno y negrita, hoy con anillo, foco con ring terracota', () => {
    const markup = panel('2026-12-04');
    const tag = (iso: string): string => tagsOf(markup, 'button').find((t) => t.includes(`data-iso="${iso}"`)) ?? '';
    expect(tag('2026-12-04')).toMatch(/bg-primary/);
    expect(tag('2026-12-04')).toMatch(/font-bold|font-semibold/);
    expect(tag('2026-12-01')).toMatch(/ring-2/);
    expect(tag('2026-12-10')).toContain('focus-visible:ring-terracota');
  });
});

describe('T2462 K2 K3 cierre en el mismo evento, retorno de foco, Escape y clic fuera (fuente)', () => {
  const dialogCode = stripComments(DIALOG_SOURCE);
  const fieldCode = stripComments(DATE_SOURCE);

  it('[REQ-PAR17-006][K2] elegir un día (clic, Entrar, Espacio, «Elegir hoy») llama onPick con el ISO desde el panel', () => {
    expect(dialogCode).toMatch(/onClick=\{\(\) => onPick\(/);
    expect(dialogCode).toContain('keyAction(');
    expect(dialogCode).toMatch(/action\.type === 'select'/);
    expect(dialogCode).toMatch(/data-today-button/);
  });

  it('[REQ-PAR17-006][K2] en DateField la elección reparte segmentos, emite ISO, cierra (setOpen(false)) y devuelve el foco al botón en la misma ejecución', () => {
    expect(fieldCode).toMatch(/handlePick[\s\S]*parseDateText\(iso\)[\s\S]*commit\(parsed\.segments, parsed\.iso, null\)[\s\S]*close\(\)/);
    expect(fieldCode).toMatch(/const close = \(\): void => setOpen\(false\)/);
    // el foco vuelve al botón en un efecto de layout (mismo commit que el desmontaje del diálogo, cuando ya no hay página inerte)
    expect(fieldCode).toMatch(/useIsomorphicLayoutEffect\(\(\) => \{[\s\S]*wasOpen\.current && !open[\s\S]*buttonRef\.current\?\.focus\(\)/);
    expect(fieldCode).not.toMatch(/setTimeout|requestAnimationFrame/);
  });

  it('[REQ-PAR17-006][K3] Escape y «Cerrar» cierran sin cambiar el valor (onClose, no onPick) y Escape no se propaga', () => {
    expect(dialogCode).toMatch(/event\.key === 'Escape'[\s\S]*stopPropagation\(\)[\s\S]*onClose\(\)/);
    expect(dialogCode).toMatch(/onClick=\{onClose\}/);
  });

  it('[REQ-PAR17-006][K3] el clic en el fondo cierra (solo si el objetivo es el propio fondo)', () => {
    expect(dialogCode).toMatch(/event\.target !== event\.currentTarget\) return;[\s\S]*onClose\(\)/);
  });

  it('[REQ-PAR17-006][K3][T2472] el clic en el fondo hace preventDefault en mousedown antes de cerrar: la acción por defecto no mueve el foco a body tras devolverlo al botón', () => {
    expect(dialogCode).toMatch(/onMouseDown=\{handleBackdrop\}/);
    expect(dialogCode).toMatch(/event\.target !== event\.currentTarget\) return;\s*event\.preventDefault\(\);\s*onClose\(\)/);
  });

  it('[REQ-FEC7-004][T2472] a 320 px el campo cabe: segmentos de ancho fijo >= 44 px (021, REQ-DEU21-002: ya no se encogen bajo el área táctil) y botón de 48 px sin desbordar (suma de anchos fijos <= 220 px)', () => {
    const sizes = [...DATE_SOURCE.matchAll(/(day|month|year): '(w-(\d+) min-w-\d+ shrink-0[^']*)'/g)].map((m) => Number(m[3]) * 4);
    expect(sizes).toHaveLength(3);
    // pl-3 (12) + segmentos + 2 barras (~9 c/u) + botón 48 + pr-1 (4) <= 220
    expect(12 + sizes.reduce((a, b) => a + b, 0) + 18 + 48 + 4).toBeLessThanOrEqual(220);
    expect(field('')).toContain('h-12 w-12');
  });

  it('[REQ-PAR17-006][K5] foco atrapado: Tab recorre los controles del diálogo en círculo y el resto de la página queda inerte mientras está abierto', () => {
    expect(dialogCode).toMatch(/event\.key !== 'Tab'/);
    expect(dialogCode).toMatch(/querySelectorAll/);
    expect(dialogCode).toMatch(/inert/);
    expect(dialogCode).toContain('createPortal(');
    expect(dialogCode).toMatch(/document\.body/);
  });

  it('[EDGE-017-029] un solo calendario abierto: el estado de apertura vive en un único registro de módulo que cierra el anterior', () => {
    expect(dialogCode).toMatch(/openCalendarCloser|activeCalendarClose/);
  });

  it('[REQ-PAR17-006][K10] el diálogo se monta en un portal fuera del <form>: un Enter dentro no envía el formulario padre y todo botón es type="button"', () => {
    expect(tagsOf(panel('2026-12-04'), 'button').every((tag) => tag.includes('type="button"'))).toBe(true);
    expect(dialogCode).toMatch(/createPortal\([\s\S]*document\.body,?\s*\)/);
  });
});

describe('T2462 contrato externo de DateField intacto (REQ-PAR17-006, AD-17-44)', () => {
  it('[REQ-PAR17-006] el botón sigue llamándose «Abrir calendario de {label}», descrito por «Fecha elegida: …», y ahora anuncia el diálogo (aria-haspopup, aria-expanded=false)', () => {
    const button = /<button[^>]*aria-label="Abrir calendario[^"]*"[^>]*>/.exec(field('2026-11-19'))?.[0] ?? '';
    expect(button).toContain('aria-label="Abrir calendario de Fecha"');
    expect(button).toContain('aria-haspopup="dialog"');
    expect(button).toContain('aria-expanded="false"');
    expect(button).toContain('type="button"');
    expect(field('2026-11-19')).toContain('Fecha elegida: 19/11/2026');
    expect(field('')).toContain('Sin fecha elegida');
  });

  it('[REQ-PAR17-006][K10] cerrado, el DateField no pinta ningún diálogo ni calendario', () => {
    const markup = field('2026-11-19');
    expect(markup).not.toContain('role="dialog"');
    expect(markup).not.toContain('role="grid"');
  });
});

describe('T2462 barrido: sin selector nativo en src/ (REQ-PAR17-006)', () => {
  function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? sourceFiles(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
    });
  }
  const SOURCES = sourceFiles('src');

  it('[REQ-PAR17-006] ningún archivo de src/ declara <input type="date"> ni llama showPicker()', () => {
    const withDateInput = SOURCES.filter((file) => /<input\b[^>]*?\btype=["']date["']/.test(stripComments(readFileSync(file, 'utf8'))));
    const withShowPicker = SOURCES.filter((file) => stripComments(readFileSync(file, 'utf8')).includes('showPicker'));
    expect(withDateInput).toEqual([]);
    expect(withShowPicker).toEqual([]);
  });

  it('[REQ-PAR17-006] DateField ya no exporta openNativePicker/closeNativePicker ni usa pickerRef', () => {
    const code = stripComments(DATE_SOURCE);
    expect(code).not.toMatch(/openNativePicker|closeNativePicker|pickerRef|-picker/);
  });

  it('[REQ-PAR17-006] sin dependencias nuevas: el calendario solo importa react, react-dom y módulos locales', () => {
    for (const source of [DATE_SOURCE, DIALOG_SOURCE, readFileSync('src/presentation/web/date-calendar.ts', 'utf8')]) {
      const imports = source.match(/^import .* from '([^']+)'/gm) ?? [];
      expect(imports.every((line) => /from '(react|react-dom|\.\.?\/)/.test(line))).toBe(true);
    }
  });

  it('[REQ-PAR17-006] todos los campos de fecha comparten el componente: PetForm y CarePanel siguen delegando en TextField type="date" y sin calendario propio', () => {
    for (const file of ['src/presentation/web/components/PetForm.tsx', 'src/presentation/web/components/CarePanel.tsx']) {
      const source = readFileSync(file, 'utf8');
      expect(source, file).toContain('type="date"');
      expect(source, file).not.toMatch(/CalendarDialog|CalendarPanel|date-calendar/);
    }
  });
});
