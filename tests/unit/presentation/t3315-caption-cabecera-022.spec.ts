/**
 * 022 (#34): el texto de cabecera se pinta sin invisibles ni saltos dentro de palabras (U+00AD, U+200B-U+200D, U+2060, U+FEFF, NBSP, \n) y el validador de `suggestions.header_text` rechaza los invisibles.
 *
 * @implements REQ-SUG22-010
 */
import { describe, expect, it } from 'vitest';
import { normalizeHeaderText } from '../../../src/presentation/web/suggestions-view.ts';
import { validateSuggestionsField } from '../../../src/presentation/admin/suggestions-parameters-view.ts';
import { HEADER_INVISIBLE } from '../../../src/domain/platform/admin-parameter-catalog.ts';

describe('caption de cabecera (022)', () => {
  it('quita guion blando y anchos cero dentro de «requerimiento» y convierte saltos y NBSP en espacio', () => {
    expect(normalizeHeaderText('tu requeri­mien​to\n(a cambio de pollito).')).toBe('tu requerimiento (a cambio de pollito).');
    expect(normalizeHeaderText('a⁠b﻿c\r\n\r\nd')).toBe('abc d');
  });
  it('el texto aprobado queda intacto', () => {
    const t = 'Cuéntanos qué función te gustaría ver aquí. Uno de nuestros operadores tomará tu requerimiento (a cambio de pollito).';
    expect(normalizeHeaderText(t)).toBe(t);
  });
  it('validadores (cliente y dominio) rechazan invisibles y aceptan el texto limpio', () => {
    expect(validateSuggestionsField('suggestions.header_text', 'requeri­miento', {}).ok).toBe(false);
    expect(validateSuggestionsField('suggestions.header_text', 'a​b', {}).ok).toBe(false);
    expect(validateSuggestionsField('suggestions.header_text', 'requerimiento', {}).ok).toBe(true);
    expect(HEADER_INVISIBLE.test('x﻿y')).toBe(true);
    expect(HEADER_INVISIBLE.test('requerimiento')).toBe(false);
  });
});
