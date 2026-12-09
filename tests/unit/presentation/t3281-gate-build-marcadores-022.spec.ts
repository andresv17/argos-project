/**
 * T3281 (022, decision de Neo 2026-12-07): control de BUILD de produccion del aviso del asistente. `scripts/verify-notice-markers.mjs` (invocado por `npm run build` y por el plugin de vite en
 * `mode=production`) FALLA si `pendingNoticeMarkers().length > 0` ([H-08 PENDIENTE], [N-5 PENDIENTE] o cualquier [X-nn PENDIENTE…]); los tests unitarios de desarrollo NO lo ejecutan
 * (el gate no forma parte de `vitest`): esta suite solo prueba el gate con fixtures y comprueba que el marcador real y el codigo de salida del gate coinciden.
 *
 * @implements REQ-IAD22-013, INV-022-007
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { noticeBuildGate } from '../../../src/presentation/web/notice-build-gate.ts';
import { pendingNoticeMarkers } from '../../../src/presentation/web/assistant-view.ts';

const SCRIPT = fileURLToPath(new URL('../../../scripts/verify-notice-markers.mjs', import.meta.url));
const fixture = (name: string): string => fileURLToPath(new URL(`../../fixtures/notice-gate/${name}`, import.meta.url));
const run = (...args: string[]) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

describe('T3281 gate de build del aviso [REQ-IAD22-013]', () => {
  it('funcion pura: con marcadores falla y los nombra; sin marcadores pasa', () => {
    expect(noticeBuildGate([])).toEqual({ ok: true, message: expect.stringContaining('sin marcadores') });
    const bad = noticeBuildGate(['H-08', 'N-5']);
    expect(bad.ok).toBe(false);
    expect(bad.message).toContain('H-08');
    expect(bad.message).toContain('N-5');
  });
  it('CLI: con un modulo de aviso que lleva marcadores sale 1 y nombra el marcador; sin marcadores sale 0', () => {
    const bad = run('--module', fixture('con-marcador.mjs'));
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain('H-08');
    const good = run('--module', fixture('sin-marcador.mjs'));
    expect(good.status).toBe(0);
  });
  it('CLI sobre el aviso REAL: el codigo de salida es 1 si y solo si pendingNoticeMarkers() no esta vacio (H-08 cerrado: sale 0)', () => {
    const real = run();
    expect(real.status).toBe(pendingNoticeMarkers().length > 0 ? 1 : 0);
    expect(pendingNoticeMarkers()).toEqual([]);
    expect(real.status).toBe(0);
  });
  it('uso incorrecto (--module inexistente) sale 2, nunca 0 (falla cerrado)', () => {
    expect(run('--module', fixture('no-existe.mjs')).status).toBe(2);
  });
  it('cableado: npm run build y el plugin de vite (mode=production, tambien en Docker) invocan el gate; los tests no', () => {
    const pkg = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { scripts: Record<string, string> };
    expect(pkg.scripts['verify:notice']).toBe('node scripts/verify-notice-markers.mjs');
    expect(pkg.scripts['build']).toMatch(/^npm run verify:notice && /);
    expect(pkg.scripts['test']).not.toMatch(/verify:notice/);
    expect(pkg.scripts['test:gate']).not.toMatch(/verify:notice/);
    const vite = readFileSync(new URL('../../../vite.config.ts', import.meta.url), 'utf8');
    expect(vite).toMatch(/noticeBuildGate/);
    expect(vite).toMatch(/mode === 'production'/);
  });
});
