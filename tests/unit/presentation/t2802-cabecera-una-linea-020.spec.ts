/** 020 feedback de Neo: la cabecera cabe en una línea en lg tras renombrar a «Gestionar Manadas». */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = (p: string): string => readFileSync(`src/presentation/web/${p}`, 'utf8');

describe('F8: cabecera en una línea en lg', () => {
  it('los enlaces de la barra usan padding y gap compactos en lg', () => {
    const s = src('pages/AppShell.tsx');
    expect(s).toContain('lg:px-2 lg:text-[13px]');
    expect(s).toContain('lg:gap-1');
    expect(s).not.toMatch(/sm:px-4/);
    expect(s).toContain('lg:flex-nowrap lg:gap-0');
    expect(s).toContain('lg:mr-1');
    // medido en harness (claude/evidencia-020-E/medir-cabecera.ts): 1024 y 1280 px = 1 fila, cabecera de 74 px
  });
});
