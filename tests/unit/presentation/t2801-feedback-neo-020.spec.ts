/** 020 feedback de Neo tras probar C y D (F4..F6): regresiones dirigidas sobre el cableado de la vista. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = (p: string): string => readFileSync(`src/presentation/web/${p}`, 'utf8');

describe('F4: botón Compartir del hero con tooltip «Próximamente»', () => {
  const s = src('components/PetDashboard.tsx');
  const block = s.slice(s.indexOf('data-testid="pet-hero-share"') - 400, s.indexOf('data-testid="pet-hero-share"') + 1400);
  it('el botón es enfocable (aria-disabled, no disabled), sin acción y descrito por el tooltip', () => {
    expect(block).toContain('aria-disabled="true"');
    expect(block).not.toMatch(/\sdisabled\s/);
    expect(block).toContain('aria-describedby="pet-hero-share-tip"');
    expect(block).not.toMatch(/data-testid="pet-hero-share"[^>]*onClick/);
  });
  it('el tooltip dice «Próximamente», role=tooltip, visible al pasar el cursor y al recibir foco', () => {
    expect(block).toContain('id="pet-hero-share-tip"');
    expect(block).toContain('role="tooltip"');
    expect(block).toContain('Próximamente');
    expect(block).toContain('group-hover:visible');
    expect(block).toContain('group-focus-within:visible');
  });
});
