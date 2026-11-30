/**
 * Versión SemVer del portal (feature 015, Bloque G, T2092; REQ-PUB15-001, NFR-015-003, ADR-015-12). ÚNICA fuente de verdad: `package.json#version`.
 * - Bundle de producción: `scripts/build-server.mjs` incrusta `__APP_VERSION__` (la imagen final no lleva `package.json`).
 * - Vitest y Vite en desarrollo: `define` de `vite.config.ts` la incrusta igual.
 * - `tsx` en desarrollo (sin `define`): se lee `package.json` junto a la raíz del repositorio una sola vez.
 * Sin datos adicionales (ni commit, ni fecha de build, ni host).
 *
 * @implements REQ-PUB15-001, NFR-015-003, ADR-015-12
 */
import { readFileSync } from 'node:fs';

declare const __APP_VERSION__: string | undefined;

let cached: string | null = null;

export function appVersion(): string {
  if (cached !== null) return cached;
  if (typeof __APP_VERSION__ === 'string') {
    cached = __APP_VERSION__;
  } else {
    const manifest = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { version: string };
    cached = manifest.version;
  }
  return cached;
}
