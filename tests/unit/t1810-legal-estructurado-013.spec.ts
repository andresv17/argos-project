import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ADULT_NOTICE_VERSION } from '../../src/domain/auth/adult-declaration.ts';
import { LEGAL_DOCUMENTS } from '../../src/domain/legal/legal-documents.ts';
import { PRIVACY_CONTENT } from '../../src/presentation/web/content/legal/privacy-content.ts';
import { resolveTokens } from '../../src/presentation/web/content/legal/legal-segments.ts';
import { TERMS_CONTENT } from '../../src/presentation/web/content/legal/terms-content.ts';
import { PrivacyPolicyPage } from '../../src/presentation/web/pages/PrivacyPolicyPage.tsx';
import { TermsPage } from '../../src/presentation/web/pages/TermsPage.tsx';

/**
 * T1810 (Feature 013, Bloque A, [GH:#83]): contenido legal estructurado. La fixture `tests/fixtures/legal-013/*-baseline.html` es la salida de `/terminos` y `/privacidad`
 * capturada ANTES de mover el texto (INV-LEG13-002); solo T1826 (hogar -> Tipi) puede cambiarla, de forma explícita y revisable.
 *
 * @implements REQ-LEG13-001, REQ-LEG13-002, REQ-LEG13-003, REQ-LEG13-005, INV-LEG13-001, INV-LEG13-002
 */
const ROOT = join(import.meta.dirname, '..', '..');
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const render = (Page: ComponentType): string => renderToStaticMarkup(h(MemoryRouter, null, h(Page)));

function sourceFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const rel = join(dir, name);
    return statSync(join(ROOT, rel)).isDirectory() ? sourceFiles(rel) : [rel];
  });
}

describe('T1810 (a) regresión de contenido: salida idéntica a la capturada antes de mover (INV-LEG13-002)', () => {
  it('[INV-LEG13-002][REQ-LEG13-006] /terminos renderiza igual que la fixture', () => {
    expect(render(TermsPage)).toBe(read('tests/fixtures/legal-013/terms-baseline.html'));
  });
  it('[INV-LEG13-002][REQ-LEG13-006] /privacidad renderiza igual que la fixture', () => {
    expect(render(PrivacyPolicyPage)).toBe(read('tests/fixtures/legal-013/privacy-baseline.html'));
  });
  it('[REQ-LEG13-003] estructura: un h1 y un h2 por sección', () => {
    for (const [Page, content] of [[TermsPage, TERMS_CONTENT], [PrivacyPolicyPage, PRIVACY_CONTENT]] as const) {
      const html = render(Page);
      expect(html.match(/<h1[\s>]/g)?.length).toBe(1);
      expect(html.match(/<h2[\s>]/g)?.length).toBe(content.sections.length);
    }
  });
});

describe('T1810 (b) metadatos legales (REQ-LEG13-002)', () => {
  for (const key of ['terms', 'privacy'] as const) {
    it(`[REQ-LEG13-002] ${key}: version SemVer, updatedAt, owner, jurisdiction y contact presentes, con los valores de hoy (Q13-03)`, () => {
      const meta = LEGAL_DOCUMENTS[key];
      expect(meta.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(meta.version).toBe('0.3.0'); // 023 (T3519, D23-06 A): paquete 0.2.0; 024 (T3940, D24-15): paquete 0.3.0 (finalidad generica, cookie del estado de la solicitud y jurisdiccion)
      expect(meta.updatedAt).toBe('[FECHA DE ÚLTIMA ACTUALIZACIÓN]');
      expect(meta.owner).toBe('[NOMBRE DEL RESPONSABLE O PROYECTO]');
      expect(meta.jurisdiction).toBe('República de Colombia'); // 024 (T3940)
      expect(meta.contact).toBe('contacto@tipi.pet');
      expect(meta.validationStatus).toBe('PENDING_LEGAL_VALIDATION');
    });
  }
  it('[REQ-LEG13-002] resolveTokens sustituye los tres tokens y deja el resto intacto', () => {
    const values = { owner: 'O', jurisdiction: 'J', contact: 'C' };
    expect(resolveTokens('{owner}/{jurisdiction}/{contact}/{otro}', values)).toBe('O/J/C/{otro}');
  });
  it('[INV-LEG13-002][SC-013-001] el contenido no repite los literales de metadatos (solo tokens)', () => {
    const raw = JSON.stringify([TERMS_CONTENT, PRIVACY_CONTENT]);
    for (const literal of [LEGAL_DOCUMENTS.terms.owner, LEGAL_DOCUMENTS.terms.jurisdiction, LEGAL_DOCUMENTS.terms.contact]) expect(raw).not.toContain(literal);
  });
});

describe('T1810 (c) páginas sin texto legal ni HTML crudo (REQ-LEG13-001, REQ-LEG13-003)', () => {
  it('[REQ-LEG13-001][SC-013-002] TermsPage.tsx y PrivacyPolicyPage.tsx no contienen texto legal ni elementos de contenido', () => {
    for (const file of ['TermsPage.tsx', 'PrivacyPolicyPage.tsx']) {
      const src = read(`src/presentation/web/pages/${file}`);
      expect(src).not.toMatch(/<LegalSection|<LegalList|<p>|<li>|<strong>|\{OWNER\}|\{CONTACT\}|\{JURISDICTION\}/);
      expect(src).not.toContain('pendiente de validación legal');
    }
  });
  it('[REQ-LEG13-003] ni las páginas, ni el render, ni el contenido usan dangerouslySetInnerHTML', () => {
    const files = [...sourceFiles('src/presentation/web/content/legal'), 'src/presentation/web/pages/TermsPage.tsx', 'src/presentation/web/pages/PrivacyPolicyPage.tsx', 'src/presentation/web/components/LegalContent.tsx', 'src/presentation/web/components/LegalLayout.tsx'];
    for (const file of files) expect(read(file), file).not.toContain('dangerouslySetInnerHTML');
  });
});

describe('T1810 (d) versión de aviso adulto derivada (REQ-LEG13-005, INV-LEG13-001, Q13-02)', () => {
  it('[REQ-LEG13-005] ADULT_NOTICE_VERSION es igual a LEGAL_DOCUMENTS.terms.version', () => {
    expect(ADULT_NOTICE_VERSION).toBe(LEGAL_DOCUMENTS.terms.version);
  });
  it('[INV-LEG13-001][SC-013-001] ningún módulo fuera de src/domain/legal/ declara un literal de ADULT_NOTICE_VERSION ni de la versión de Términos', () => {
    for (const file of sourceFiles('src').filter((f) => /\.tsx?$/.test(f) && !f.startsWith(join('src', 'domain', 'legal')) && !f.startsWith(join('src', 'generated')))) {
      expect(read(file), file).not.toMatch(/ADULT_NOTICE_VERSION\s*(:\s*[\w'"]+\s*)?=\s*['"`]/);
    }
    expect(read('src/domain/auth/adult-declaration.ts')).not.toMatch(/['"]0\.1\.0['"]/);
  });
});

describe('T1810 (c) legal-documents.ts es un módulo puro, sin imports (INV-LEG13-001, REQ-LEG13-001)', () => {
  /** Sin comentarios ni literales de cadena/plantilla, para que el texto de los metadatos no dé falsos positivos. */
  const code = read('src/domain/legal/legal-documents.ts')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g, "''");
  it('[INV-LEG13-001] no tiene sentencias import (estáticas, de tipo, de efecto) ni import() dinámico', () => {
    expect(code).not.toMatch(/(^|[;}\s])import\s*(\(|[\w{*'"]|type\b)/m);
  });
  it('[INV-LEG13-001] no tiene `export ... from` ni `export * from` (reexportaciones que lo harían depender de otros módulos)', () => {
    expect(code).not.toMatch(/\bexport\s+(\*|\{[^}]*\}|type\s*\{[^}]*\})\s*(as\s+\w+\s*)?from\b/);
  });
  it('[INV-LEG13-001] el detector sí detecta un import añadido (la aserción puede fallar)', () => {
    const strip = (src: string): string => src.replace(/'(?:\\.|[^'\\\n])*'/g, "''");
    const bad = [strip("import { X } from './x.ts';\nexport const a = 1;"), strip("import type { X } from './x.ts';"), strip("import './x.ts';"), strip("const m = import('./x.ts');")];
    for (const src of bad) expect(src).toMatch(/(^|[;}\s])import\s*(\(|[\w{*'"]|type\b)/m);
    expect(strip("export * from './x.ts';")).toMatch(/\bexport\s+(\*|\{[^}]*\})\s*(as\s+\w+\s*)?from\b/);
  });
});
