/**
 * T3241 (022, Bloque D, #151; revisado por orden de Neo 2026-12-11, R7): el termino del hogar vuelve a ser «Tipi» (antes «Manada»). `terms.ts` es la unica fuente
 * (web, admin y servidor, con paridad), `BRAND_NAME` queda intacto y un barrido por AST falla ante cualquier «Manada»/«Manadas» literal en texto visible fuera de la lista
 * blanca del Asistente de IA (oraculos propios t3270, t3279, t3280, `ai-assistant-use-cases.ts`).
 *
 * @implements REQ-MAN22-001, REQ-MAN22-003, REQ-MAN22-005, SC-022-005, EDGE-022-012, D22-04
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { BRAND_NAME as ADMIN_BRAND } from '../../../src/presentation/admin/brand.ts';
import { BRAND_NAME as WEB_BRAND } from '../../../src/presentation/web/brand.ts';

const load = async (p: string): Promise<Record<string, unknown>> => {
  const path = `../../../src/${p}`;
  return (await import(/* @vite-ignore */ path).catch(() => ({}))) as Record<string, unknown>;
};

describe('T3241 terms.ts: fuente unica y paridad [REQ-MAN22-001, REQ-MAN22-004]', () => {
  it('[REQ-MAN22-002][REQ-MAN22-005][SC-022-005] [REQ-MAN22-001] web, admin y servidor exportan el mismo termino (D22-04: singular y plural con M mayuscula, minuscula para prosa)', async () => {
    const mods = [await load('presentation/web/terms.ts'), await load('presentation/admin/terms.ts'), await load('domain/shared/terms.ts')];
    for (const m of mods) {
      expect(m['HOUSEHOLD_TERM']).toEqual({ singular: 'Tipi', plural: 'Tipis', singularLower: 'tipi', pluralLower: 'tipis' });
    }
    expect(mods[1]!['HOUSEHOLD_PHRASE']).toEqual(mods[0]!['HOUSEHOLD_PHRASE']);
    expect(mods[2]!['HOUSEHOLD_PHRASE']).toEqual(mods[0]!['HOUSEHOLD_PHRASE']);
  });
  it('[REQ-MAN22-001][EDGE-022-012] frases completas con concordancia («un Tipi», «tu Tipi», «los tipis»)', async () => {
    const p = (await load('presentation/web/terms.ts'))['HOUSEHOLD_PHRASE'] as Record<string, string> | undefined;
    expect(p).toMatchObject({
      s: 'Tipi', p: 'Tipis', sl: 'tipi', pl: 'tipis',
      una: 'un Tipi', Una: 'Un Tipi', la: 'el Tipi', La: 'El Tipi', esta: 'este Tipi', Esta: 'Este Tipi', esa: 'ese Tipi',
      del: 'del Tipi', al: 'al Tipi', ninguna: 'ningún Tipi', otra: 'otro Tipi', nueva: 'nuevo Tipi', delNueva: 'del nuevo Tipi', misma: 'mismo Tipi', ultima: 'último Tipi',
      toda: 'todo el Tipi', Toda: 'Todo el Tipi',
    });
  });
  it('[REQ-MAN22-003] la marca no cambia: BRAND_NAME sigue siendo «Tipi» en web y admin', () => {
    expect(WEB_BRAND).toBe('Tipi');
    expect(ADMIN_BRAND).toBe('Tipi');
  });
  it('[REQ-MAN22-004] el texto de servidor «Un miembro de tu …» sale de la constante del servidor', async () => {
    const lim = await load('domain/platform/feature-016-limits.ts');
    expect(lim['NOTIFICATION_DELETED_ACTOR_LABEL']).toBe('Un miembro de tu Tipi');
  });
});

// ---------- barrido de regresion (SC-022-005) ----------
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const f = join(dir, n);
    return statSync(f).isDirectory() ? walk(f) : /\.(ts|tsx)$/.test(n) ? [f] : [];
  });

/** Archivos con «Manada» propia del Asistente de IA (oraculos t3270, t3279, t3280 y copia del asistente en servidor): se respetan por orden de Neo. */
const ASSISTANT_ALLOW = /\/(assistant-herd|assistant-view|ai-parameters-view|prompt-parameters-view|AssistantChat|AssistantHerdPanel|ai-assistant-use-cases)\.(ts|tsx)$/;
const MANADA = /(?<![\wáéíóúñ])[Mm]anadas?(?![\wáéíóúñ])/;

const functionalHits = (): string[] => {
  const hits: string[] = [];
  const files = [...walk('src/presentation'), 'src/domain/platform/feature-016-limits.ts', 'src/application/use-cases/notification-retention.ts'];
  for (const f of files) {
    if (ASSISTANT_ALLOW.test(f) || /\/terms\.ts$/.test(f)) continue;
    const src = readFileSync(f, 'utf8');
    const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const check = (text: string, pos: number): void => {
      if (MANADA.test(text)) hits.push(`${f}:${sf.getLineAndCharacterOfPosition(pos).line + 1}: ${text.trim().slice(0, 70)}`);
    };
    const visit = (n: ts.Node): void => {
      if (ts.isImportDeclaration(n)) return;
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) check(n.text, n.getStart(sf));
      else if (ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) check(n.text, n.getStart(sf));
      else if (ts.isJsxText(n)) check(n.text, n.pos);
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return hits;
};

describe('T3241 barrido SC-022-005: ninguna «Manada» literal en texto visible fuera del Asistente', () => {
  it('[REQ-MAN22-005][SC-022-005] web, admin y servidor no contienen «Manada»/«Manadas» como termino de hogar', () => {
    expect(functionalHits()).toEqual([]);
  });
  it('[REQ-MAN22-003] el barrido ve la marca: «Tipi» como producto sigue presente (no vacia la fuente)', () => {
    expect(readFileSync('src/presentation/web/pages/AboutPage.tsx', 'utf8')).toContain('Acerca de Tipi');
  });
});

describe('T3241 nav «Mis Tipis» de /households (orden de Neo 2026-12-07)', () => {
  it('[REQ-MAN22-001] el nav de la lista usa TIPIS_TAB_LABEL («Mis Tipis», de terms.ts) y no el literal «Mis tipis»', () => {
    const src = readFileSync('src/presentation/web/pages/HouseholdsPage.tsx', 'utf8');
    expect(src).not.toMatch(/aria-label="Mis tipis"/);
    expect(src).toContain('<nav aria-label={TIPIS_TAB_LABEL}>');
  });
});
