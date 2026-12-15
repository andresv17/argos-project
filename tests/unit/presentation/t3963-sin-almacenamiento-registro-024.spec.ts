/**
 * T3963 (024-02, #193; INV-024-009, INV-023-008): ni la bandera de aviso de «cuenta aprobada», ni el ticket, ni borradores, tokens o contraseñas se guardan en `localStorage` ni `sessionStorage`.
 * La única escritura de `localStorage` de la SPA sigue siendo la versión de Novedades vista; el aviso viaja como estado de navegación en memoria y sin identidad.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { APPROVED_NOTICE_REASON } from '../../../src/presentation/web/registration-status-api.ts';

const ROOT = join(import.meta.dirname, '../../../src/presentation/web');
const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : /\.(ts|tsx)$/.test(name) ? [join(dir, name)] : []));
const code = (file: string): string => readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('T3963 [INV-024-009] sin almacenamiento del navegador en el flujo de registro', () => {
  const touched = ['registration-status-api.ts', 'pages/AccountStatusPage.tsx', 'pages/AuthPages.tsx'].map((f) => join(ROOT, f));

  it.each(touched)('%s no usa localStorage, sessionStorage, IndexedDB ni document.cookie [INV-024-009]', (file) => {
    expect(code(file)).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie/);
  });

  it('solo novedades-seen.ts escribe en localStorage y ningún archivo usa sessionStorage', () => {
    const writers = walk(ROOT).filter((f) => /localStorage\.setItem|localStorage\[/.test(code(f)));
    expect(writers.map((f) => f.slice(ROOT.length + 1))).toEqual(['novedades-seen.ts']);
    expect(walk(ROOT).filter((f) => /sessionStorage/.test(code(f)))).toEqual([]);
  });

  it('la bandera del aviso es una constante sin identidad y no un valor de la persona', () => {
    expect(APPROVED_NOTICE_REASON).toBe('approved');
    expect(APPROVED_NOTICE_REASON).not.toMatch(/@|\d{3,}|user|usuario/i);
  });

  it('la SPA nunca lee la cookie del ticket (HttpOnly): ninguna referencia a su nombre', () => {
    expect(walk(ROOT).filter((f) => /argos_reg_ticket/.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
});
