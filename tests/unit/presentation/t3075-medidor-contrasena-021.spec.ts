/**
 * T3075 [TEST] (GH:#149, REQ-REG21-004, INV-021-006, DD-21-05): medidor de fortaleza solo cliente. La función pura espeja `password-policy.ts`
 * (10 a 128 caracteres Unicode, mayúscula, número y símbolo ASCII); el componente anuncia con `aria-live="polite"` y texto (no solo color);
 * la contraseña no sale del campo: sin red, sin almacenamiento, sin consola.
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, PASSWORD_SYMBOLS, isPasswordCompliant } from '../../../src/domain/auth/password-policy.ts';
import { PASSWORD_RULES, passwordStrength } from '../../../src/presentation/web/password-strength.ts';
import { PasswordStrengthMeter } from '../../../src/presentation/web/components/PasswordStrengthMeter.tsx';

describe('t3075 función pura de fortaleza', () => {
  it('[REQ-REG21-004] espeja los umbrales de password-policy.ts', () => {
    expect(PASSWORD_RULES.minLength).toBe(PASSWORD_MIN_LENGTH);
    expect(PASSWORD_RULES.maxLength).toBe(PASSWORD_MAX_LENGTH);
    expect(PASSWORD_RULES.symbols).toBe(PASSWORD_SYMBOLS);
  });
  it('[REQ-REG21-004] los cuatro requisitos se evalúan por separado', () => {
    expect(passwordStrength('').met).toEqual({ length: false, upper: false, digit: false, symbol: false });
    expect(passwordStrength('abcdefghij').met).toEqual({ length: true, upper: false, digit: false, symbol: false });
    expect(passwordStrength('Abcdefghi1!').met).toEqual({ length: true, upper: true, digit: true, symbol: true });
    expect(passwordStrength('A1!').met.length).toBe(false);
    expect(passwordStrength('Aa1!' + 'x'.repeat(125)).met.length).toBe(false);
    expect(passwordStrength('Aa1! ' + 'x'.repeat(5)).met.symbol).toBe(true);
    expect(passwordStrength('Aaaaaaaaa1 ').met.symbol).toBe(false);
  });
  it('[REQ-REG21-004] la longitud cuenta puntos de código Unicode, igual que el servidor', () => {
    expect(passwordStrength('😀'.repeat(10)).met.length).toBe(true);
    expect(passwordStrength('😀'.repeat(9)).met.length).toBe(false);
  });
  it('[REQ-REG21-004] cumple todo exactamente cuando el servidor acepta la composición', () => {
    for (const sample of ['Abcdefghi1!', 'abcdefghi1!', 'Abcdefghij!', 'Abcdefghij1', 'Ab1!', 'Zebra-Tulip-42']) {
      expect(passwordStrength(sample).level === 'STRONG').toBe(isPasswordCompliant(sample));
    }
  });
  it('niveles: vacío, débil, media y cumple', () => {
    expect(passwordStrength('').level).toBe('EMPTY');
    expect(passwordStrength('abc').level).toBe('WEAK');
    expect(passwordStrength('Abcdefghijk').level).toBe('WEAK');
    expect(passwordStrength('Abcdefghij1').level).toBe('FAIR');
    expect(passwordStrength('Abcdefghi1!').level).toBe('STRONG');
  });
});

describe('t3075 componente accesible (INV-021-006)', () => {
  const html = (value: string): string => renderToStaticMarkup(h(PasswordStrengthMeter, { id: 'register-password', value }));
  it('región aria-live="polite" con texto del nivel y lista de requisitos con estado en texto', () => {
    const markup = html('Abcdefghij1');
    expect(markup).toContain('aria-live="polite"');
    expect(markup).toContain('Seguridad de la contraseña: Media');
    expect(markup).not.toContain('Listo:');
    expect(markup).toMatch(/Falta: símbolo/);
    expect(markup).not.toContain('Falta: número');
    expect(html('Abcdefghi1!')).toContain('Cumple los requisitos');
  });
  it('vacío no muestra nivel falso y nunca incluye el valor tecleado', () => {
    // T3557 (REQ-UXP23-006): con el campo vacío no hay requisitos ni leyenda; al escribir solo se listan los pendientes.
    expect(html('')).not.toContain('Falta:');
    expect(html('')).not.toContain('Escribe tu contraseña');
    expect(html('')).not.toContain('Listo:');
    expect(html('Abcdefghi1!')).not.toContain('<ul');
    expect(html('Secreta-Clave-77')).not.toContain('Secreta-Clave-77');
  });
  it('sin red, almacenamiento ni consola; montado en RegisterPage tras el campo de contraseña', () => {
    const src = readFileSync('src/presentation/web/components/PasswordStrengthMeter.tsx', 'utf8') + readFileSync('src/presentation/web/password-strength.ts', 'utf8');
    expect(src).not.toMatch(/fetch\(|XMLHttpRequest|localStorage|sessionStorage|console\.|sendBeacon|document\.cookie/);
    expect(readFileSync('src/presentation/web/pages/AuthPages.tsx', 'utf8')).toContain('<PasswordStrengthMeter');
  });
});
