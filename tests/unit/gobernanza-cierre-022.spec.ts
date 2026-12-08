/**
 * Evidencia de gobernanza y cierre de la feature 022 (T3401, traza estricta): reglas de proceso verificables en el repositorio sin cambiar comportamiento. Lecturas de solo lectura de CLAUDE.md,
 * `package.json` y `claude/entorno-y-lecciones.md`.
 *
 * @implements NFR-022-001, NFR-022-003, NFR-022-004, REQ-VER22-001, SC-022-010
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(path, 'utf8');

describe('gobernanza 022', () => {
  it('[NFR-022-001] la potestad de COMPLETED, APPROVED/LOCKED y push es exclusiva de Neo (CLAUDE.md §1)', () => {
    const rules = read('CLAUDE.md');
    expect(rules).toContain('Potestad Exclusiva de `Neo`');
    expect(rules).toContain('Marcar una tarea como `COMPLETED`');
    expect(rules).toContain('Ejecutar `git push`');
  });
  it('[NFR-022-003] sin auditorías repetidas por hallazgos BAJA o INFO (CLAUDE.md §7)', () => {
    expect(read('CLAUDE.md')).toContain('no se repiten rondas de `/oracle` por hallazgos BAJA o INFO');
  });
  it('[NFR-022-004] cero dependencias nuevas de IA: ni SDK de Vertex ni de Gemini en package.json (REST propio)', () => {
    const pkg = JSON.parse(read('package.json')) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
    const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    expect(names.filter((n) => /vertex|genai|generative-ai|gemini|openai|anthropic/i.test(n))).toEqual([]);
  });
  it('[REQ-VER22-001] el cierre registra los hechos fijos de 022 en claude/entorno-y-lecciones.md', () => {
    expect(read('claude/entorno-y-lecciones.md')).toContain('## Feature 022');
  });
  it('[SC-022-010] el cierre corre `npm run test:gate` una sola vez: el script existe', () => {
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    expect(pkg.scripts['test:gate']).toContain('compile-contracts.sh');
  });
});
