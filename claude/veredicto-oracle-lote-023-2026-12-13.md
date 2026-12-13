# Veredicto Oracle — lote 023 (da6c61c..436b89d), 2026-12-13

Veredicto global: PASS CON CONDICIONES (solo hallazgos BAJA/INFO; sin CRIT/ALTA/MEDIA).

| Commit | Veredicto |
|---|---|
| da6c61c | PASS (pares exactos; aserciones intactas) |
| 73cadb6 | PASS (diff idéntico a 9abd3fd: +minifyWhitespace, +minifySyntax) |
| 3a7a37b | PASS (solo api.ts y error-translator.ts; sin generated/App/vite) |
| 4e8a568 | PASS (10 archivos esperados; static-assets.ts ausente) |
| 0f3c11f | PASS CON CONDICIONES (H-1 BAJA) |
| 9edcdde | PASS (2 líneas slate-500 -> slate-600 en estado bloqueado) |
| 436b89d | PASS (restaura las dos vistas admin; diff vs 3bcf6c5 de src/presentation/admin vacío) |

## Hallazgos
- H-1 BAJA: 0f3c11f incluye suggestions-parameters-view.ts y vet-parameters-view.ts (-2 líneas c/u), contra su propio mensaje ("sin vistas admin"). Corregido por 436b89d; el rango neto es correcto. Si se hace squash o PR, no hay impacto.
- H-2 INFO: `git diff 3bcf6c5..HEAD -- specs` muestra +221 líneas en specs/023/contracts (openapi care-action-photo, email-invitations, README). Provienen de commits anteriores al rango (965b877 y previos), no del lote.
- H-3 INFO: tsc conserva solo el error preexistente PetsPage.tsx(669,192) `scrollSignal`.
- H-4 INFO: JPEG recodificados sin GPS; son activos públicos (brand/tipi-login.jpg y 5 de public/suggestions: header, mara, mota, munchies, pancho), no fotos personales del usuario.

## Puntos 1-8
1. da6c61c: EXCEPCIONES_023 con 1 par exacto (layer-dependencies: novedades-content.ts -> content/novedades.json) y 4 pares exactos (presentation-architecture), sin comodines. Solo se añadieron las constantes y un `.filter`/`&&` de uso; ningún `expect` cambió.
2. 73cadb6 = 9abd3fd (mismas 2 líneas).
3. 3a7a37b: 2 archivos; src/generated sin diff.
4. 4e8a568: index.html (2 preload de fuentes), 6 imágenes, AboutPage (decoding async), AppShell (useMemo en 2 contextos), AuthPages (lazy + async). static-assets.ts no aparece.
5. 0f3c11f: las 5 vistas pedidas (parameters/governance/ai/suggestions/vet) no figuran en el rango neto; `git diff 3bcf6c5..HEAD --stat -- src/presentation/admin/` vacío. ports/index.ts y photo-thumbnail.ts idénticos a 5ca0e15 (sin diff). Ver H-1.
6. 9edcdde confirmado.
7. 436b89d confirmado.
8. App.tsx, vite.config.ts, static-assets.ts, .claude/settings.json, src/generated sin diff vs 3bcf6c5; specs: ver H-2.

## Gates (worktree argos-wt-023, un archivo por vez)
tsc: solo error preexistente. Specs, todos verdes (tests): layer-dependencies 4; presentation-architecture 4; build-server 8; t826 9; t1538 13; t1444 11; t1411 18; promo-visit-capture-015 11; t2013f 2; t3579-google 4; t3579-pantalla 13; t2314 26; t3713 16; t1407 14; t2709 3; t3754 8; t875 23; t3764 9; t544 14; presentation/api.spec 7; t3618 10; t3315 3; t3385 9; t3313 21. Total 24 archivos, 0 fallos.
verify-oracles: CUMPLE (1259 archivos, 0 débiles). verify-traceability --feature 023: CUMPLE (201/201, pureza 0).

Observación: el código muerto retirado se verificó por la cobertura de los specs y tsc; no se re-auditó cada export con grep exhaustivo (alcance previo de /dojo).
