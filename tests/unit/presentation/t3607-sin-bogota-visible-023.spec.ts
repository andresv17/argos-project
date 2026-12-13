/**
 * T3607 (023, Bloque D; REQ-ADM23-006; error-catalog 0.2.2 APPROVED): ninguna cadena visible de admin, asistente, sugerencias y veterinario menciona «Bogotá» (ni «Bogota»); la zona se
 * dice «hora local». Se excluye el identificador tecnico `America/Bogota` (zona IANA) y los comentarios; no se inspeccionan nombres de funcion (`formatBogota` es un identificador).
 * Las cuatro plantillas del catalogo de errores sustituidas por `textOverrides` (v45) tambien quedan sin la palabra.
 *
 * @implements REQ-ADM23-006
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ERROR_CATALOG } from '../../../src/generated/v46/errors/error-codes.ts';

const ROOT = join(__dirname, '..', '..', '..');
const FORBIDDEN = /Bogot/i;

/** Cadenas visibles de un fuente: literales y texto JSX, sin comentarios y sin la zona IANA. */
export function visibleStrings(source: string): string[] {
  const out: string[] = [];
  const token = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g;
  let rest = '';
  let last = 0;
  for (const m of source.matchAll(token)) {
    const text = m[0];
    rest += source.slice(last, m.index);
    last = (m.index ?? 0) + text.length;
    if (text.startsWith('/*') || text.startsWith('//')) continue;
    out.push(text);
    rest += ' ';
  }
  rest += source.slice(last);
  for (const m of rest.matchAll(/>([^<>{}=;()]+)</g)) out.push(m[1] ?? '');
  // Las interpolaciones `${...}` son codigo (identificadores como BOGOTA_MIDNIGHT_UTC), no texto visible.
  return out.map((s) => s.replace(/\$\{[^}]*\}/g, '').replaceAll('America/Bogota', ''));
}

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : /\.(ts|tsx)$/.test(name) ? [full] : [];
  });

const SURFACES: readonly string[] = [
  ...walk(join(ROOT, 'src/presentation/admin')),
  ...walk(join(ROOT, 'src/presentation/web')).filter((f) => /\/(assistant|Assistant|SharedAssistant|suggest|Suggest|vet|Vet)[^/]*$/.test(f)),
  join(ROOT, 'src/application/use-cases/ai-assistant-use-cases.ts'),
  join(ROOT, 'src/application/use-cases/shared-assistant-use-cases.ts'),
  join(ROOT, 'src/application/use-cases/suggestions-use-cases.ts'),
];

describe('T3607 sin «Bogotá» visible (REQ-ADM23-006)', () => {
  it('REQ-ADM23-006: el barrido cubre las superficies de admin, asistente, sugerencias y veterinario', () => {
    expect(SURFACES.length).toBeGreaterThan(40);
    expect(SURFACES.some((f) => f.endsWith('ai-parameters-view.ts'))).toBe(true);
    expect(SURFACES.some((f) => f.endsWith('SharedAssistant.tsx'))).toBe(true);
  });

  it('ninguna cadena visible contiene /Bogot/i (America/Bogota tecnico se conserva)', () => {
    const offenders = SURFACES.flatMap((file) => visibleStrings(readFileSync(file, 'utf8')).filter((s) => FORBIDDEN.test(s)).map((s) => `${file.slice(ROOT.length + 1)}: ${s.slice(0, 80)}`));
    expect(offenders).toEqual([]);
  });

  it('el detector atrapa literales y texto JSX con la palabra y deja pasar la zona IANA y los identificadores', () => {
    const bad = `const a = 'hora de Bogotá'; const b = <p>hora de Bogota</p>; const c = \`día civil de Bogotá\`;`;
    expect(visibleStrings(bad).filter((s) => FORBIDDEN.test(s))).toHaveLength(3);
    const good = `// hora de Bogotá\n/** Bogotá */\nexport function formatBogota() { return new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota' }); }`;
    expect(visibleStrings(good).filter((s) => FORBIDDEN.test(s))).toEqual([]);
  });

  it('las plantillas del catalogo sustituidas por textOverrides (v45) dicen «hora local» y no «Bogotá»', () => {
    for (const code of ['ERR-AI-QUOTA-EXCEEDED', 'ERR-SUG-DAILY-LIMIT', 'ERR-VET-QUOTA-EXCEEDED']) {
      const template = String((ERROR_CATALOG as unknown as Record<string, { detailTemplate: string }>)[code]?.detailTemplate);
      expect(template, code).toContain('(hora local)');
      expect(template, code).not.toMatch(FORBIDDEN);
    }
  });
});
