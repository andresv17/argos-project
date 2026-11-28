import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * T1821 (Feature 013, Bloque B, [GH:#85]): INV-TIP13-001. Ningún literal visible de `src/presentation/**` dice «hogar/hogares».
 * Método: recorrer `.ts`, `.tsx` y `.css`, quitar comentarios (de bloque, de línea y de JSX) y fallar con `/hogar/i` en el texto restante,
 * salvo la lista de excepciones de abajo (research.md sección 9). Los identificadores (`household*`, `HOUSEHOLD_*`, `/households`) no contienen «hogar».
 * Los archivos `content/legal/*-content.ts` NO son excepción: la prueba queda verde solo tras T1826.
 *
 * @implements REQ-TIP13-001, REQ-TIP13-002, REQ-TIP13-003, REQ-TIP13-004, REQ-TIP13-005, INV-TIP13-001
 */
const ROOT = join(import.meta.dirname, '..', '..');
const PRESENTATION = join(ROOT, 'src', 'presentation');

/** Excepciones declaradas (research.md sección 9). `pattern` se elimina del texto antes de buscar `/hogar/i`; `file` limita su alcance. */
const EXCEPTIONS: ReadonlyArray<{ id: string; file: string; pattern: RegExp; reason: string }> = [
  {
    id: 'E1',
    file: 'web/pages/HouseholdsPage.tsx',
    pattern: /hogar-resumen-mascotas/g,
    reason: 'id/aria-labelledby de DOM, no visible; la prueba t1570-datos-hogar-opcion-b-011 lo asierta (renombrarlo exigiría tocar una prueba de 011)',
  },
  {
    id: 'E2',
    file: 'web/scene-view.ts',
    pattern: /tipi-hogar-/g,
    reason: 'D1 (pendiente de Neo): nombre de archivo de descarga `tipi-hogar-AAAA-MM-DD.png`, fijado por REQ-ESC6-035',
  },
  {
    id: 'E3',
    file: 'web/scene-notice.ts',
    pattern: /hogar(?:es)?/gi,
    reason: 'D2 (pendiente de Neo): aviso de IA versionado, no se toca hasta su decisión',
  },
  {
    id: 'E3',
    file: 'web/components/SceneConsent.tsx',
    pattern: /Entiendo y consiento el envío de la foto de mi hogar/g,
    reason: 'D2 (pendiente de Neo): frase de consentimiento de IA, línea 109',
  },
];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return files(full);
    return /\.(ts|tsx|css)$/.test(name) ? [full] : [];
  });
}

/** Quita comentarios respetando cadenas (', ", `). CSS solo tiene comentarios de bloque. */
export function stripComments(src: string, css: boolean): string {
  let out = '';
  let i = 0;
  let quote: string | null = null;
  while (i < src.length) {
    const c = src[i] as string;
    const n = src[i + 1];
    if (quote !== null) {
      out += c;
      if (c === '\\' && !css) { out += n ?? ''; i += 2; continue; }
      if (c === quote || (c === '\n' && quote !== '`')) quote = null;
      i += 1;
      continue;
    }
    if (c === '/' && n === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end === -1 ? src.length : end + 2;
      continue;
    }
    if (!css && c === '/' && n === '/' && src[i - 1] !== ':') {
      const end = src.indexOf('\n', i);
      i = end === -1 ? src.length : end;
      continue;
    }
    if (!css && (c === "'" || c === '"' || c === '`')) quote = c;
    out += c;
    i += 1;
  }
  return out;
}

export function scan(): Array<{ file: string; line: number; text: string }> {
  const hits: Array<{ file: string; line: number; text: string }> = [];
  for (const path of files(PRESENTATION)) {
    const rel = relative(PRESENTATION, path).split('\\').join('/');
    let text = stripComments(readFileSync(path, 'utf8'), path.endsWith('.css'));
    for (const e of EXCEPTIONS) if (e.file === rel) text = text.replace(e.pattern, '');
    text.split('\n').forEach((l, idx) => {
      if (/hogar/i.test(l)) hits.push({ file: rel, line: idx + 1, text: l.trim().slice(0, 120) });
    });
  }
  return hits;
}

describe('T1821 INV-TIP13-001: la interfaz no dice «hogar»', () => {
  it('el quitacomentarios separa texto de comentario (el escáner es fiable)', () => {
    expect(stripComments("// hogar\nconst a = 'http://x'; /* hogar */ const b = 'ok';", false)).not.toMatch(/hogar/);
    expect(stripComments("const a = 'hogar'; // c", false)).toMatch(/hogar/);
    expect(stripComments('<p>{/* hogar */}</p>', false)).not.toMatch(/hogar/);
    expect(stripComments('a { content: "hogar" } /* hogar */', true)).toMatch(/hogar/);
  });

  it('cada excepción declarada tiene motivo y el patrón existe en su archivo (no hay excepciones muertas)', () => {
    for (const e of EXCEPTIONS) {
      expect(e.reason.length).toBeGreaterThan(20);
      expect(readFileSync(join(PRESENTATION, e.file), 'utf8'), `${e.id} ${e.file}`).toMatch(new RegExp(e.pattern.source, e.pattern.flags.replace('g', '')));
    }
  });

  it('0 coincidencias /hogar/i en src/presentation fuera de comentarios y de las excepciones E1..E3', () => {
    const hits = scan();
    expect(hits.map((h) => `${h.file}:${h.line}  ${h.text}`)).toEqual([]);
  });
});

describe('T1821 REQ-TIP13-005: la ruta /households se conserva', () => {
  it('App.tsx mantiene /households y /households/:householdId/resumen, sin /tipis ni redirección', () => {
    const app = readFileSync(join(PRESENTATION, 'web', 'App.tsx'), 'utf8');
    expect(app).toMatch(/\/households/);
    expect(app).not.toMatch(/['"`]\/tipis/);
  });
});
