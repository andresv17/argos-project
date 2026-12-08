#!/usr/bin/env node
// T3281 (022, decision de Neo 2026-12-07): gate de build de produccion. FALLA (exit 1) si pendingNoticeMarkers() devuelve algun marcador [X-nn PENDIENTE…] en el texto del aviso del asistente.
// Uso:
//   node scripts/verify-notice-markers.mjs                  evalua el aviso real (src/presentation/web/assistant-view.ts)
//   node scripts/verify-notice-markers.mjs --module <ruta>  evalua otro modulo que exporte pendingNoticeMarkers() (pruebas)
// Salida: 0 = sin marcadores, 1 = marcadores pendientes, 2 = uso incorrecto o modulo ilegible (falla cerrado). Lo invocan `npm run build` (via `verify:notice`) y el plugin de vite en mode=production.
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
let target = resolve(root, 'src/presentation/web/assistant-view.ts');
if (args.length > 0) {
  if (args[0] !== '--module' || args.length !== 2) {
    console.error('Uso: node scripts/verify-notice-markers.mjs [--module <ruta>]');
    process.exit(2);
  }
  target = resolve(args[1]);
}
if (!existsSync(target)) {
  console.error(`[Notice Gate] No existe el modulo del aviso: ${target}`);
  process.exit(2);
}
let markers;
let gate;
try {
  const mod = await import(pathToFileURL(target).href);
  if (typeof mod.pendingNoticeMarkers !== 'function') throw new Error('el modulo no exporta pendingNoticeMarkers()');
  markers = mod.pendingNoticeMarkers();
  gate = (await import(pathToFileURL(resolve(root, 'src/presentation/web/notice-build-gate.ts')).href)).noticeBuildGate;
} catch (e) {
  console.error(`[Notice Gate] No se pudo evaluar el aviso: ${e.message}`);
  process.exit(2);
}
const result = gate(markers);
if (result.ok) {
  console.log(`[Notice Gate] ${result.message}`);
} else {
  console.error(`[Notice Gate] ${result.message}`);
  process.exit(1);
}
