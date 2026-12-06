/**
 * T3073 (021, Bloque L, [GH:#149], REQ-REG21-001): casilla obligatoria de Terminos y Condiciones en el registro y en la eleccion de username de Google, con enlaces a /terminos y
 * /privacidad (nueva pestana, rel="noopener"), error anunciado (role="alert") y foco a la primera casilla que falta (18+ antes que Terminos, como el servidor).
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ChooseUsernameView } from '../../../src/presentation/web/pages/ChooseUsernamePage.tsx';
import { TERMS_REQUIRED_MESSAGE, TermsAcceptanceField, firstMissingCheckbox, termsErrorsFor } from '../../../src/presentation/web/pages/AuthPages.tsx';

const noop = (): void => undefined;
const field = (props: { checked?: boolean; errors?: Record<string, string> }): string =>
  renderToStaticMarkup(h(TermsAcceptanceField, { id: 'register-termsAccepted', checked: props.checked ?? false, onChange: noop, errors: props.errors ?? {} }));

describe('T3073 TermsAcceptanceField', () => {
  it('casilla obligatoria con etiqueta y enlaces a /terminos y /privacidad en nueva pestana con rel noopener', () => {
    const markup = field({});
    expect(markup).toContain('id="register-termsAccepted"');
    expect(markup).toContain('name="termsAccepted"');
    expect(markup).toMatch(/type="checkbox"/);
    expect(markup).toMatch(/required=""/);
    expect(markup).toContain('Acepto los');
    for (const href of ['/terminos', '/privacidad']) expect(markup).toMatch(new RegExp(`<a [^>]*href="${href}"[^>]*>`));
    const links = markup.match(/<a [^>]*>/g) ?? [];
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toMatch(/target="_blank"/);
    for (const link of links) expect(link).toMatch(/rel="[^"]*noopener[^"]*"/);
  });

  it('el enlace queda FUERA de la etiqueta de la casilla (no conmuta la casilla) y el input lo describe', () => {
    const markup = field({});
    expect(markup).toMatch(/<\/label>[\s\S]*<a /);
    expect(markup).toContain('aria-describedby="register-termsAccepted-hint"');
  });

  it('con error lo anuncia (role="alert", aria-invalid) y lo une al hint en aria-describedby; marcada, sin error', () => {
    const markup = field({ errors: { termsAccepted: TERMS_REQUIRED_MESSAGE } });
    expect(markup).toMatch(/<p id="register-termsAccepted-error"[^>]*role="alert"[^>]*>Para crear la cuenta debes aceptar los Términos y Condiciones\.<\/p>/);
    expect(markup).toContain('aria-invalid="true"');
    expect(markup).toContain('aria-describedby="register-termsAccepted-hint register-termsAccepted-error"');
    const ok = field({ checked: true, errors: termsErrorsFor({ termsAccepted: TERMS_REQUIRED_MESSAGE }, true) });
    expect(ok).not.toContain('role="alert"');
    expect(ok).not.toContain('aria-invalid');
  });
});

describe('T3073 foco y limpieza', () => {
  it('termsErrorsFor quita solo el error de la casilla al marcarla', () => {
    const errors = { termsAccepted: TERMS_REQUIRED_MESSAGE, username: 'x' };
    expect(termsErrorsFor(errors, true)).toEqual({ username: 'x' });
    expect(termsErrorsFor(errors, false)).toEqual(errors);
  });
  it('firstMissingCheckbox: 18+ antes que Terminos; solo si no hay otros errores', () => {
    expect(firstMissingCheckbox({}, false, false)).toBe('adult');
    expect(firstMissingCheckbox({}, true, false)).toBe('terms');
    expect(firstMissingCheckbox({}, true, true)).toBeNull();
    expect(firstMissingCheckbox({ username: 'x' }, false, false)).toBeNull();
  });
});

describe('T3073 paso de Google y registro', () => {
  it('ChooseUsernameView muestra la casilla de Terminos con sus enlaces', () => {
    const markup = renderToStaticMarkup(h(MemoryRouter, null, h(ChooseUsernameView, { values: {}, errors: {}, message: null, restart: false, busy: false, onChange: noop, onSubmit: noop })));
    expect(markup).toContain('id="choose-termsAccepted"');
    expect(markup).toContain('href="/terminos"');
    expect(markup).toContain('href="/privacidad"');
  });
  it('RegisterPage y el paso de Google envian termsAccepted: true solo con la casilla marcada (el servidor repite la exigencia)', () => {
    const register = readFileSync(new URL('../../../src/presentation/web/pages/AuthPages.tsx', import.meta.url), 'utf8');
    const choose = readFileSync(new URL('../../../src/presentation/web/pages/ChooseUsernamePage.tsx', import.meta.url), 'utf8');
    expect(register).toContain('id="register-termsAccepted"');
    expect(register).toMatch(/adultDeclaration: true, termsAccepted: true/);
    expect(choose).toMatch(/adultDeclaration: true, termsAccepted: true/);
  });
});
