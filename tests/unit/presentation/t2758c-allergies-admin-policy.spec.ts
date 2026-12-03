/**
 * 020 — Decisión final de Neo: el ADMIN de hogar conserva la edición de alergias críticas (ahora en la pestaña QR).
 * La ficha QR sigue siendo solo del OWNER; el ADMIN ve la pestaña con el editor únicamente.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { qrTabPolicy } from '../../../src/presentation/web/pet-sections.ts';

describe('t2758c política de la pestaña QR por rol', () => {
  it('OWNER: pestaña, ficha QR y editor de alergias', () => {
    expect(qrTabPolicy('OWNER')).toEqual({ showTab: true, showCard: true, showAllergies: true });
  });
  it('ADMIN: pestaña y editor de alergias, sin ficha QR', () => {
    expect(qrTabPolicy('ADMIN')).toEqual({ showTab: true, showCard: false, showAllergies: true });
  });
  it.each(['CAREGIVER', 'READER', undefined])('%s: sin pestaña ni editor', (role) => {
    expect(qrTabPolicy(role)).toEqual({ showTab: false, showCard: false, showAllergies: false });
  });
  it('PetsPage usa la política para la pestaña y para el contenido del slot', () => {
    const page = readFileSync('src/presentation/web/pages/PetsPage.tsx', 'utf8');
    expect(page).toContain('qrTabPolicy(dashboard.myRole)');
    expect(page).toMatch(/showCard[\s\S]*<EmergencyCardPanel/);
    expect(page).toMatch(/showAllergies[\s\S]*<CriticalAllergiesEditor/);
  });
});
