/**
 * H-07 (018, /rama): todo escritor de log de `src/` (`process.stderr.write`, `process.stdout.write`, `console.*`) escribe una CADENA FIJA o pasa por `redactSecrets`.
 * Prueba estática: falla si reaparece un escritor con texto interpolado sin redactar. Las excepciones son una lista explícita y justificada.
 *
 * @implements NFR-018-002, NFR-017-002
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(process.cwd(), 'src');
const WRITER = /(process\.(?:stderr|stdout)\.write|console\.(?:log|info|warn|error|debug|trace))\(/g;

/** Excepciones justificadas: archivo (relativo a la raíz) -> fragmento exacto de la llamada permitida y motivo. */
const EXCEPTIONS: ReadonlyArray<{ file: string; call: string; reason: string }> = [
  { file: 'src/application/use-cases/maintenance-use-cases.ts', call: "console.error(`[maintenance] ${task} falló y se revirtió (${error instanceof Error ? error.name : 'Unknown'}); se reintenta en la próxima pasada`)", reason: '`task` es una constante interna cerrada y solo se interpola `Error.name` (nunca el mensaje); la capa de aplicación no importa infraestructura (redactSecrets).' },
  { file: 'src/application/use-cases/maintenance-use-cases.ts', call: "console.error(`[maintenance] barrido de la ficha QR falló (${error instanceof Error ? error.name : 'Unknown'}); se reintenta en la próxima pasada`)", reason: 'Solo se interpola `Error.name`; la capa de aplicación no importa infraestructura.' },
  { file: 'src/application/use-cases/suggestion-retention.ts', call: "console.warn(`[maintenance] purgeExpiredSuggestions fallo: ${error instanceof Error ? error.name : 'UnknownError'}`)", reason: '022 (BAJA-2, 39354a0): solo se interpola `Error.name` (nombre de clase), sin mensaje, texto ni datos personales; la capa de aplicacion no importa `redactSecrets`.' },
  { file: 'src/application/use-cases/user-existence-trace-maintenance.ts', call: "console.error('[maintenance] purgeUserExistenceTrace fallo; se reintenta en la siguiente pasada', error instanceof Error ? error.name : typeof error)", reason: '023 C (T3574): solo se escribe un texto fijo y `Error.name` o `typeof`; nunca el mensaje, la traza ni identificadores.' },
];

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) return entry === 'generated' ? [] : sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry) ? [path] : [];
  });
}

/** Texto de la llamada: desde el escritor hasta el paréntesis que lo cierra (equilibrado). */
function callText(source: string, start: number): string {
  let depth = 0;
  for (let index = source.indexOf('(', start); index < source.length; index += 1) {
    if (source[index] === '(') depth += 1;
    if (source[index] === ')') {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  return source.slice(start);
}

/** Cadena fija: un único literal ('...' o "...") o plantilla sin interpolación. */
const FIXED_STRING = /^[\w.]+\(\s*(?:'[^'\\\n]*'|"[^"\\\n]*"|`[^`$\\]*`)\s*\)$/;

function violations(): string[] {
  const found: string[] = [];
  for (const file of sourceFiles(SRC)) {
    const source = readFileSync(file, 'utf8');
    const name = relative(process.cwd(), file);
    for (const match of source.matchAll(WRITER)) {
      const call = callText(source, match.index!);
      if (FIXED_STRING.test(call) || call.includes('redactSecrets(')) continue;
      if (EXCEPTIONS.some((exception) => exception.file === name && exception.call === call)) continue;
      found.push(`${name}: ${call}`);
    }
  }
  return found;
}

describe('H-07 (018): escritores de log de src/ redactados o de cadena fija', () => {
  it('[REQ-SEC18-005] ningun process.stderr.write / console.* de src/ escribe texto interpolado sin redactSecrets, salvo la lista explicita', () => {
    expect(violations()).toEqual([]);
  });

  it('los escritores de scene-composition y postgres-database pasan por redactSecrets', () => {
    for (const file of ['src/infrastructure/http/scene-composition.ts', 'src/infrastructure/persistence/postgres/postgres-database.ts']) {
      expect(readFileSync(join(process.cwd(), file), 'utf8'), file).toMatch(/process\.stderr\.write\(`\$\{redactSecrets\(line, undefined\)\}\\n`\)/);
    }
  });

  it('la lista de excepciones no contiene entradas obsoletas (cada llamada permitida sigue existiendo)', () => {
    for (const exception of EXCEPTIONS) {
      expect(readFileSync(join(process.cwd(), exception.file), 'utf8'), exception.reason).toContain(exception.call);
    }
  });
});
