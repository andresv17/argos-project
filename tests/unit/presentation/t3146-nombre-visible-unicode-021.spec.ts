/**
 * Pulido BAJA-1 de /trinity sobre T3146 (021, I-bis): el nombre visible rechaza caracteres C1, de control bidireccional y de ancho cero,
 * con la misma regla en cliente (profile-view) y en servidor (admin-profile).
 *
 * @implements REQ-ADM21-005
 */
import { describe, expect, it } from 'vitest';
import { validateDisplayName } from '../../../src/presentation/admin/profile-view.ts';
import { parseAdminDisplayName } from '../../../src/domain/admin/admin-profile.ts';

const BAD = ['\u0080', '\u009F', '​', '‌', '‍', '‎', '‏', '‪', '‮', '⁠', '⁦', '⁩', '﻿'];

describe('[REQ-ADM21-005] nombre visible sin invisibles ni control bidireccional', () => {
  it.each(BAD)('rechaza U+%s en cliente y servidor', (ch) => {
    const name = `Ana${ch}Perez`;
    expect(validateDisplayName(name)).toEqual({ ok: false, reason: 'CHARS' });
    expect(() => parseAdminDisplayName(name)).toThrow(expect.objectContaining({ code: 'ERR-SCHEMA-VALIDATION-FAILED' }));
  });
  it('acepta acentos, ñ y espacios internos', () => {
    expect(validateDisplayName('  María Núñez Peña ')).toEqual({ ok: true, value: 'María Núñez Peña' });
    expect(parseAdminDisplayName('María Núñez Peña')).toBe('María Núñez Peña');
  });
});
