import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * T1821 (Feature 013, Bloque B, [GH:#85]): INV-TIP13-001 ACOTADO (directiva de Neo, 2026-11-28; claude/decisiones-neo-013-bloqueB-copy-2026-11-28.md).
 * Falla solo si «Hogar/Hogares» aparece en la navegación (`AppShell`), en títulos de entidad o en encabezados de sección de las vistas de entidad.
 * El texto natural (copy, descripciones, consentimientos) y las referencias al ESPACIO FÍSICO de la foto («foto de tu hogar», «Foto del hogar»)
 * quedan FUERA: ya no es un escáner de toda la presentación. Los identificadores (`household*`, `HOUSEHOLD_*`, `/households`) no contienen «hogar».
 *
 * @implements REQ-TIP13-001, REQ-TIP13-002, REQ-TIP13-003, REQ-TIP13-004, REQ-TIP13-005, INV-TIP13-001
 */
const ROOT = join(import.meta.dirname, '..', '..');
const PRESENTATION = join(ROOT, 'src', 'presentation');

/** Excepciones declaradas (no son texto visible). `pattern` se elimina del texto antes de buscar `/hogar/i`; `file` limita su alcance. */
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
    reason: 'D1 (Neo: conservar): nombre de archivo de descarga `tipi-hogar-AAAA-MM-DD.png`, fijado por REQ-ESC6-035',
  },
];

/** Archivos de navegación (todo su texto fuera de comentarios) y de vistas de entidad (solo títulos y encabezados). */
const NAVIGATION = ['web/pages/AppShell.tsx'];
const ENTITY_VIEWS = ['web/pages/HouseholdsPage.tsx', 'web/pages/AccountPage.tsx', 'web/components/SceneBlock.tsx', 'web/components/HomeSceneImage.tsx', 'web/components/PetAssignments.tsx'];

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

const HEADING_RE = /<(?:h[1-6]|Title|legend)\b[^>]*>([\s\S]*?)<\/(?:h[1-6]|Title|legend)>|(?:aria-label|label)="([^"]*)"|label=\{?['"`]([^'"`]*)['"`]/g;

function visibleText(rel: string): string {
  const path = join(PRESENTATION, rel);
  let text = stripComments(readFileSync(path, 'utf8'), false);
  for (const e of EXCEPTIONS) if (e.file === rel) text = text.replace(e.pattern, '');
  return text;
}

/** Navegación: ninguna línea de `AppShell` fuera de comentarios dice «hogar/hogares». */
export function scanNavigation(): string[] {
  return NAVIGATION.flatMap((rel) => visibleText(rel).split('\n').flatMap((l, i) => (/hogar/i.test(l) ? [`${rel}:${i + 1}  ${l.trim().slice(0, 120)}`] : [])));
}

/** Títulos de entidad y encabezados de sección (h1..h6, `Title`, `legend`, `aria-label` y `label`) de las vistas de entidad. */
export function scanEntityTitles(): string[] {
  return ENTITY_VIEWS.flatMap((rel) => [...visibleText(rel).matchAll(HEADING_RE)].flatMap((m) => {
    const t = (m[1] ?? m[2] ?? m[3] ?? '').trim();
    return /hogar/i.test(t) ? [`${rel}  ${t.slice(0, 120)}`] : [];
  }));
}

describe('T1821 INV-TIP13-001 acotado: navegación, títulos de entidad y encabezados no dicen «hogar»', () => {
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

  it('el detector de encabezados reconoce títulos con «hogar» y deja pasar el texto natural', () => {
    const m = (src: string): string[] => [...src.matchAll(HEADING_RE)].map((x) => (x[1] ?? x[2] ?? x[3] ?? '').trim());
    expect(m('<h1 className="x">Hogares</h1>')).toEqual(['Hogares']);
    expect(m('<nav aria-label="Mis hogares">')).toEqual(['Mis hogares']);
    expect(m('<p>Sube la foto de tu hogar</p>')).toEqual([]);
  });

  it('[INV-TIP13-001][SC-013-003] navegación (AppShell): 0 coincidencias /hogar/i fuera de comentarios', () => {
    expect(scanNavigation()).toEqual([]);
  });

  it('[INV-TIP13-001][SC-013-003] títulos de entidad y encabezados de sección: 0 coincidencias /hogar/i', () => {
    expect(scanEntityTitles()).toEqual([]);
  });

  it('[REQ-TIP13-002][REQ-TIP13-003] las vistas de entidad conservan los títulos nuevos «Manadas» y «Mi Manada»', () => {
    expect(visibleText('web/pages/HouseholdsPage.tsx')).toMatch(/<h1[^>]*>\{HP\.p\}<\/h1>/);
    expect(visibleText('web/components/HomeSceneImage.tsx')).toMatch(/Mi \{HP\.s\}/);
    expect(visibleText('web/components/SceneBlock.tsx')).toMatch(/Mi \{HP\.s\}/);
  });
});

describe('T1821 REQ-TIP13-005: la ruta /households se conserva', () => {
  it('[REQ-TIP13-005] App.tsx mantiene /households y /households/:householdId/resumen, sin /tipis ni redirección', () => {
    const app = readFileSync(join(PRESENTATION, 'web', 'App.tsx'), 'utf8');
    expect(app).toMatch(/\/households/);
    expect(app).not.toMatch(/['"`]\/tipis/);
  });
});
