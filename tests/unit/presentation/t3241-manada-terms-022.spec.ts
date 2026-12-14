/**
 * T3241 (022, Bloque D, #151): «Manada» sustituye a «Tipi» cuando «Tipi» significa hogar. `terms.ts` es la unica fuente (web, admin y servidor, con paridad),
 * `BRAND_NAME` queda intacto y un barrido por AST con lista blanca de marca falla ante cualquier «Tipi»/«Tipis» funcional en texto visible.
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
      expect(m['HOUSEHOLD_TERM']).toEqual({ singular: 'Manada', plural: 'Manadas', singularLower: 'manada', pluralLower: 'manadas' });
    }
    expect(mods[1]!['HOUSEHOLD_PHRASE']).toEqual(mods[0]!['HOUSEHOLD_PHRASE']);
    expect(mods[2]!['HOUSEHOLD_PHRASE']).toEqual(mods[0]!['HOUSEHOLD_PHRASE']);
  });
  it('[REQ-MAN22-001][EDGE-022-012] frases completas con concordancia («una Manada», «tu Manada», «las manadas»)', async () => {
    const p = (await load('presentation/web/terms.ts'))['HOUSEHOLD_PHRASE'] as Record<string, string> | undefined;
    expect(p).toMatchObject({
      s: 'Manada', p: 'Manadas', sl: 'manada', pl: 'manadas',
      una: 'una Manada', Una: 'Una Manada', la: 'la Manada', La: 'La Manada', esta: 'esta Manada', Esta: 'Esta Manada', esa: 'esa Manada',
      del: 'de la Manada', al: 'a la Manada', ninguna: 'ninguna Manada', otra: 'otra Manada', nueva: 'nueva Manada', delNueva: 'de la nueva Manada', misma: 'misma Manada', ultima: 'última Manada',
      toda: 'toda la Manada', Toda: 'Toda la Manada',
    });
  });
  it('[REQ-MAN22-003] la marca no cambia: BRAND_NAME sigue siendo «Tipi» en web y admin', () => {
    expect(WEB_BRAND).toBe('Tipi');
    expect(ADMIN_BRAND).toBe('Tipi');
  });
  it('[REQ-MAN22-004] el texto de servidor «Un miembro de tu …» sale de la constante del servidor', async () => {
    const lim = await load('domain/platform/feature-016-limits.ts');
    expect(lim['NOTIFICATION_DELETED_ACTOR_LABEL']).toBe('Un miembro de tu Manada');
  });
});

// ---------- barrido de regresion (SC-022-005) ----------
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const f = join(dir, n);
    return statSync(f).isDirectory() ? walk(f) : /\.(ts|tsx)$/.test(n) ? [f] : [];
  });

/** Frases donde «Tipi» es la marca/producto/operador (lista blanca). Todo lo demas con «Tipi»/«Tipis» en texto visible es hogar y debe usar `terms.ts`. */
const BRAND = [
  /Acerca de Tipi/, /Volver a Tipi/, /de privacidad de Tipi/, /Términos de uso de Tipi/, /Qué es Tipi/, /no es Tipi/, /Tipi (es una|lo ofrece|no |puede usar|envía|elimina|vuelve|está dirigido|las trata|gestiona|lo guarda|sirve)/,
  /(usar|uses|conocer|funciona|opera|abrió|fija|operad[oa] por|contratado por|clave de|instalación de|Cloud de|QR de|acceso a|entrar a|nombre visible de) Tipi/, /(en|En) Tipi/, /Tipi en cifras/, /Tipi Display/, /Tipi lo /,
  // 022 (T3270): textos APROBADOS del asistente de IA (prototipo T3260 y aviso `assistant-1`), donde «Tipi» es la marca/operador, no el hogar.
  /([Aa]sistente|el) de Tipi/, /Tipi guarda/,
  // 022 (T3315): aviso de copias (§3.2, H-08 cerrado) y de sugerencias (`suggestions-1`): «Tipi» es la marca/operador, no el hogar.
  // 022 (E1, T3441): aviso unificado `ai-1` (`ai-notice-unified.md`, APPROVED): «Tipi» es la marca/operador, no el hogar.
  /inteligencia artificial de Tipi/, /resto de Tipi/, /funciones de IA de Tipi/,
  /Tipi conserva/, /equipo de Tipi/, /Copias y registros de Tipi/, /Hagamos de Tipi un sitio mejor/,
  // 023/024: «Tipi» como marca de la plataforma (cuenta, página, correos, novedades, invitaciones y avisos); el hogar es «Manada» (orden de Neo 2026-12-14, R-ORD24).
  /(cuenta|página|correos|[Cc]orreo|cifras públicas|[Nn]ovedades|equipo) de Tipi/, /(invitó|invita|unirse|enlace|invitas|salen|[Ee]nvía|envía|guarda|Qué guarda|[Ii]nvitación|invitar) (a |de |del )?Tipi/, /^\s*Tipi\s*$/, /· Tipi/, /acepta Tipi/, /Tipi (la suprime|te permite|te escribe|deja de|guarda|puede enviar|avisa|acepta|envía)/, /de Tipi/,
];
const FILES_ALLOW_BARE = /\/(brand|promo-view)\.ts$/; // `BRAND_NAME` y `PRINT_NAME`

const functionalHits = (): string[] => {
  const hits: string[] = [];
  const files = [...walk('src/presentation'), 'src/domain/platform/feature-016-limits.ts'];
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const check = (text: string, pos: number): void => {
      if (!/(?<![\wáéíóúñ])Tipis?(?![\wáéíóúñ])/.test(text)) return;
      if (FILES_ALLOW_BARE.test(f)) return;
      let rest = text;
      for (const re of BRAND) rest = rest.replace(new RegExp(re.source, 'g'), (m) => m.replace(/Tipis?/g, '·'));
      if (/(?<![\wáéíóúñ])Tipis?(?![\wáéíóúñ])/.test(rest)) hits.push(`${f}:${sf.getLineAndCharacterOfPosition(pos).line + 1}: ${text.trim().slice(0, 70)}`);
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

describe('T3241 barrido SC-022-005: ningun «Tipi» funcional en texto visible', () => {
  it('[REQ-MAN22-005][SC-022-005] web, admin y servidor no contienen «Tipi»/«Tipis» como sinonimo de hogar', () => {
    expect(functionalHits()).toEqual([]);
  });
  it('[REQ-MAN22-003] el barrido ve la marca: «Tipi» como producto sigue permitido (no vacia la lista blanca)', () => {
    expect(readFileSync('src/presentation/web/pages/AboutPage.tsx', 'utf8')).toContain('Acerca de Tipi');
  });
});

describe('T3241 nav «Mis Manadas» de /households (orden de Neo 2026-12-07)', () => {
  it('[REQ-MAN22-001] el nav de la lista usa TIPIS_TAB_LABEL («Mis Manadas», de terms.ts) y no el literal «Mis tipis»', () => {
    const src = readFileSync('src/presentation/web/pages/HouseholdsPage.tsx', 'utf8');
    expect(src).not.toMatch(/aria-label="Mis tipis"/);
    expect(src).toContain('<nav aria-label={TIPIS_TAB_LABEL}>');
  });
});
