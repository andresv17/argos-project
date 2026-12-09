import { createHash } from 'node:crypto';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ADULT_NOTICE_VERSION } from '../../src/domain/auth/adult-declaration.ts';
import { TERMS_VERSION } from '../../src/domain/auth/terms-acceptance.ts';
import { LEGAL_DOCUMENTS } from '../../src/domain/legal/legal-documents.ts';
import { PRIVACY_CONTENT } from '../../src/presentation/web/content/legal/privacy-content.ts';
import { TERMS_CONTENT } from '../../src/presentation/web/content/legal/terms-content.ts';
import { PrivacyPolicyPage } from '../../src/presentation/web/pages/PrivacyPolicyPage.tsx';
import { TermsPage } from '../../src/presentation/web/pages/TermsPage.tsx';

/**
 * T3519 (Feature 023, Bloque A, [GH:#169]; D23-06 A, REQ-AUT23-004): los Terminos mencionan que la fecha de nacimiento se pide SOLO para confirmar la edad, el paquete legal sube de version
 * (una sola para terminos y privacidad, 021) y la Politica de Datos NO cambia de texto (su huella de contenido queda fijada aqui).
 */
const sha256 = (value: unknown): string => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const render = (Page: typeof TermsPage): string => renderToStaticMarkup(h(MemoryRouter, null, h(Page)));

describe('T3519 Terminos: mencion de la fecha de nacimiento [REQ-AUT23-004]', () => {
  it('la seccion de mayoria de edad dice que la fecha de nacimiento se pide solo para confirmar la edad', () => {
    const section = TERMS_CONTENT.sections.find((s) => s.heading.includes('Mayoría de edad'))!;
    const text = JSON.stringify(section.blocks);
    expect(text).toContain('fecha de nacimiento');
    expect(text).toContain('solo para confirmar que eres mayor de edad');
  });

  it('/terminos lo muestra y /privacidad no menciona un cambio (sigue con su texto vigente)', () => {
    const terms = render(TermsPage);
    expect(terms).toContain('te pedimos tu fecha de nacimiento');
    expect(terms).toContain('<strong>solo para confirmar que eres mayor de edad</strong>');
    expect(render(PrivacyPolicyPage)).not.toContain('te pedimos tu fecha de nacimiento');
  });
});

describe('T3519 version y re-aceptacion [D23-06 A, REQ-REG21-003]', () => {
  it('terminos y privacidad comparten la version nueva 0.2.0 y el registro la toma de ahi', () => {
    expect([LEGAL_DOCUMENTS.terms.version, LEGAL_DOCUMENTS.privacy.version]).toEqual(['0.2.0', '0.2.0']);
    expect([TERMS_VERSION, ADULT_NOTICE_VERSION]).toEqual(['0.2.0', '0.2.0']);
  });
});

describe('T3519 la Politica de Datos queda SIN cambios [D23-06 A]', () => {
  it('la huella del contenido de la Politica es la de 022 (cualquier edicion del texto rompe esta prueba)', () => {
    expect(sha256(PRIVACY_CONTENT)).toBe('b5f4056463cc547a8d5b9e141a0540fa801870d48ffe1aa1ed8982d56b2900a7');
  });
});
