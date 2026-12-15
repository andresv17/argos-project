/**
 * T4065 (Feature 024, Bloque H, [GH:#191]): prueba estática de superficies sin crema y de contraste de los tokens (REQ-UXS24-001, REQ-UXS24-002, REQ-UXS24-003; SC-024-008).
 * Ningún cuadro interior ni caja de texto usa `bg-cream`, `bg-pastel-cream` ni `bg-admin-cream`; `bg-amber-50` solo vive dentro de la clase `aviso` (tailwind.config.ts); los fondos de página
 * (`min-h-screen`) son la lista blanca explícita.
 *
 * @implements REQ-UXS24-001, REQ-UXS24-002, REQ-UXS24-003
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import config from '../../../tailwind.config.ts';

const ROOT = process.cwd();
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
const SOURCES = [...walk(join(ROOT, 'src', 'presentation'))];
const lines = SOURCES.flatMap((file) => readFileSync(file, 'utf8').split('\n').map((text, i) => ({ at: `${relative(ROOT, file)}:${i + 1}`, text })));

/** Lista blanca: fondos de página (`min-h-screen` o contenedor de carga de la página). */
const isPageBackground = (text: string): boolean => /min-h-screen/.test(text);

/**
 * Excepciones explícitas (estados y marcadores, no cuadros ni campos): `bg-meadow`/`bg-accent-soft` solo es válido como (a) hover/foco (prefijo `hover:`/`focus:`),
 * (b) opción activa o conmutador activo, (c) insignia `rounded-full`, (d) marco o placeholder de imagen.
 */
const STATE_OR_MARKER: readonly RegExp[] = [
  /index === (?:state\.activeIndex|active)/,
  /on \? 'flex-row-reverse/,
  /rounded-full.*bg-(?:meadow|accent-soft)/,
  /<img /,
  /aspect-square w-full bg-meadow/,
  /border-2 border-forest bg-accent-soft/, // estado vacío destacado exigido por REQ-PRF21-001 (t3055)
];
const TINTED = /(?<![:\w-])bg-(?:clay\/\d+|meadow|accent-soft)\b/;

const luminance = (hex: string): number => {
  const channel = (i: number): number => {
    const v = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
};
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
const colors = (config.theme?.extend?.colors ?? {}) as Record<string, string | Record<string, string>>;
const tone = (key: string): string => String(colors[key]);

describe('T4065 superficies sin crema (REQ-UXS24-001, REQ-UXS24-002)', () => {
  it('[REQ-UXS24-002, SC-024-008] ningún cuadro interior usa bg-cream, bg-pastel-cream ni bg-admin-cream fuera de los fondos de página', () => {
    const bad = lines.filter(({ text }) => /\bbg-(cream|pastel-cream|admin-cream)\b/.test(text) && !isPageBackground(text));
    expect(bad.map((l) => l.at)).toEqual([]);
  });
  it('[REQ-UXS24-002] ningún cuadro interior ni campo usa bg-clay/xx, bg-meadow ni bg-accent-soft (salvo hover/foco y estados o marcadores listados)', () => {
    const bad = lines.filter(({ text }) => TINTED.test(text) && !isPageBackground(text) && !STATE_OR_MARKER.some((re) => re.test(text)));
    expect(bad.map((l) => `${l.at} ${l.text.trim().slice(0, 90)}`)).toEqual([]);
  });
  it('[REQ-UXS24-003] ningún campo de texto (input/textarea/select) declara fondo propio: usa la clase `field`', () => {
    const bad = lines.filter(({ text }) => /<(?:input|textarea|select)\b/.test(text) && /\bclassName=/.test(text) && /\bbg-(?:white|clay\/\d+|cream)\b/.test(text) && !/\bfield\b/.test(text) && !/type="(?:checkbox|radio|file)"/.test(text) && !/bg-white\/10/.test(text));
    expect(bad.map((l) => `${l.at} ${l.text.trim().slice(0, 90)}`)).toEqual([]);
  });
  it('[REQ-UXS24-001] bg-amber-50 no existe en componentes: los avisos ámbar usan la clase única `aviso`', () => {
    expect(lines.filter(({ text }) => /\bbg-amber-50\b/.test(text)).map((l) => l.at)).toEqual([]);
  });
  it('[REQ-UXS24-001] el token pastel.cream ya no existe; `cream` queda solo como color de texto', () => {
    expect((colors['pastel'] as Record<string, string>)['cream']).toBeUndefined();
    expect(lines.filter(({ text }) => /\b(?:bg|from|to|via)-cream\b/.test(text)).map((l) => l.at)).toEqual([]);
  });
  it('[REQ-UXS24-003] los campos de texto compartidos usan la clase única `field` (sin fondo clay ni crema)', () => {
    const field = readFileSync(join(ROOT, 'src/presentation/web/components/Field.tsx'), 'utf8');
    expect(field).toMatch(/className=\{[^}]*'field(?: min-w-0)?'/);
    for (const file of ['admin/param-ui.tsx', 'admin/UsersPanel.tsx', 'admin/AboutPanel.tsx', 'admin/AdministratorsPanel.tsx']) {
      expect(readFileSync(join(ROOT, 'src/presentation', file), 'utf8'), file).toMatch(/FIELD = ['`]field\b/);
    }
  });
});

describe('T4065 contraste de los tokens (NFR-024-004, WCAG 2.1)', () => {
  it('texto sobre blanco y sobre el cuadro hundido >= 4,5:1; borde de control y foco >= 3:1; aviso >= 4,5:1 [NFR-024-004]', () => {
    const white = tone('surface-solid');
    const sunken = tone('surface-sunken');
    expect(contrast(tone('text-primary'), white)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tone('text-primary'), sunken)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tone('text-muted'), white)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tone('text-muted'), sunken)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tone('border-strong'), white)).toBeGreaterThanOrEqual(3);
    expect(contrast(tone('terracota'), white)).toBeGreaterThanOrEqual(3);
    expect(contrast(tone('danger'), white)).toBeGreaterThanOrEqual(4.5);
    const aviso = colors['aviso'] as Record<string, string>;
    expect(contrast(aviso['text'] ?? '', aviso['bg'] ?? '')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(aviso['border'] ?? '', aviso['bg'] ?? '')).toBeGreaterThanOrEqual(3);
  });
});
