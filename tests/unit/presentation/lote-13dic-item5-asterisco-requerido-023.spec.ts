import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Lote 2026-12-13, ítem 5 (023): el asterisco de campo requerido usa el token `danger` (#b91c1c, carmesí de la paleta) con contraste WCAG AA (>= 4,5:1) sobre blanco, crema de la web y fondos de formulario.
 * @implements REQ-USR23-006
 */
const FILES = [
  'components/CareLinksPanel.tsx',
  'components/Field.tsx',
  'components/InviteeCombobox.tsx',
  'components/DateField.tsx',
  'pages/ChangeTemporaryPasswordPage.tsx',
  'pages/PasswordResetPage.tsx',
];
const lum = (hex: string): number => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const ratio = (a: string, b: string): number => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe('asterisco de campo requerido', () => {
  it.each(FILES)('%s: todo asterisco decorativo lleva text-danger', (file) => {
    const src = readFileSync(`src/presentation/web/${file}`, 'utf8');
    const marks = src.match(/<span aria-hidden="true"[^>]*>\*? ?\*? ?<\/span>/g)?.filter((m) => m.includes('*')) ?? [];
    expect(marks.length).toBeGreaterThan(0);
    for (const m of marks) expect(m).toContain('className="text-danger"');
  });
  it('danger coincide con tailwind.config y supera 4,5:1 sobre los fondos de formulario', () => {
    expect(readFileSync('tailwind.config.ts', 'utf8')).toContain("danger: '#b91c1c'");
    for (const bg of ['#ffffff', '#EFE8D8', '#FAF9F6', '#F4EFE8']) expect(ratio('#b91c1c', bg), bg).toBeGreaterThanOrEqual(4.5);
  });
});
