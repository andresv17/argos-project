// @implements REQ-TIP13-004
import { describe, expect, it } from 'vitest';
import { BLOCK_LABEL, BLOCK_NAMES } from '../../src/presentation/admin/parameters-view.ts';

describe('Migración «Hogar → Tipi» (013): identificadores intactos', () => {
  it('[REQ-TIP13-004] las claves HOUSEHOLD_* de parameters-view se mantienen', () => {
    expect([...BLOCK_NAMES]).toEqual(['STYLE_BASE_TEXT', 'HOUSEHOLD_WITH_PHOTO', 'HOUSEHOLD_GENERIC', 'PRESERVATION_BLOCK', 'PIXEL_REDRAW_RULE', 'STYLE_CLOSING']);
    expect(Object.keys(BLOCK_LABEL).sort()).toEqual([...BLOCK_NAMES].sort());
    expect(BLOCK_NAMES.filter((k) => k.startsWith('HOUSEHOLD_'))).toEqual(['HOUSEHOLD_WITH_PHOTO', 'HOUSEHOLD_GENERIC']);
    expect(BLOCK_LABEL).toHaveProperty('HOUSEHOLD_WITH_PHOTO');
    expect(BLOCK_LABEL).toHaveProperty('HOUSEHOLD_GENERIC');
  });
});
