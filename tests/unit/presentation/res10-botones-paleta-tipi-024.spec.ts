/**
 * 024 Resolución 10 (Neo): consistencia de botones en la web y en /admin con el estándar de `Field.tsx` (`Button`): píldora, primario midnight con hover forest y texto blanco,
 * secundario blanco con borde de marca; el hover nunca es crema (`meadow`, `accent`, `clay`, `sky`). Incluye «Compartir» del Carné.
 *
 * @implements REQ-UXS24-002
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
const lines = walk(join(ROOT, 'src', 'presentation')).flatMap((file) => readFileSync(file, 'utf8').split('\n').map((text, i) => ({ at: `${relative(ROOT, file)}:${i + 1}`, text })));

describe('Resolución 10: botones con la paleta Tipi (REQ-UXS24-002)', () => {
  it('ningún hover de la presentación usa un tono crema (meadow, accent, accent-soft, clay, sky, cream)', () => {
    const bad = lines.filter(({ text }) => /hover:bg-(?:meadow|accent|accent-soft|accent\/\d+|clay|sky|cream|admin-cream|pastel-cream)\b/.test(text));
    expect(bad.map((l) => l.at)).toEqual([]);
  });
  it('los botones de /admin son píldora (rounded-full) como el estándar de Field.tsx', () => {
    const bad = lines.filter(({ at, text }) => at.startsWith('src/presentation/admin/') && /^(?:export )?const (?:BUTTON|BUTTON_BASE|PRIMARY|OUTLINE)\b/.test(text.trim()) && /rounded-xl/.test(text));
    expect(bad.map((l) => l.at)).toEqual([]);
  });
  it('el botón primario (midnight) lleva texto blanco y hover forest, en la web y en /admin', () => {
    const primaries = lines.filter(({ text }) => /\bbg-midnight\b/.test(text) && /\bhover:bg-forest\b/.test(text) && /border-midnight|rounded-full/.test(text));
    expect(primaries.length).toBeGreaterThan(5);
    expect(primaries.filter(({ text }) => /text-cream/.test(text)).map((l) => l.at)).toEqual([]);
  });
  it('«Compartir» del Carné usa el botón secundario estándar (Button de Field.tsx), sin estilos propios', () => {
    const src = readFileSync('src/presentation/web/components/PetCardDownload.tsx', 'utf8');
    expect(src).toMatch(/<Button variant="secondary" onClick=\{\(\) => void onShare\(\)\}/);
    const field = readFileSync('src/presentation/web/components/Field.tsx', 'utf8');
    expect(field).toContain("secondary: 'border border-primary bg-white text-primary shadow-sm hover:bg-admin-meadow'");
    expect(field).toContain("primary: 'bg-midnight text-white shadow-lg shadow-midnight/10 hover:bg-forest'");
  });
});
