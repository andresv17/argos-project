# Acta Oracle — Feature 018, Bloque C [GH:#30] (T2580..T2587) — 2026-12-02

Veredicto: **CUMPLE CON ESCALADA** (escalada: hallazgo previo de t2319, no regresión de C; ver §6).

1. `grep -rn "v8 ignore" src/` -> 0 coincidencias. CUMPLE (lista explícita vacía = conteo 0).
2. `git diff vite.config.ts`: único cambio, `thresholds: { lines: 95, branches: 95 }` (retira ternario 90/92). `coverage.include/exclude` intactos. CUMPLE.
3. Cobertura: `vitest run --coverage` con `--coverage.reportOnFailure` y excluyendo solo t2319: 797 archivos pasan, 11667 tests pasan. Ramas globales 95,10 % (9129/9599); líneas 98,83 %. Desglose: domain 98,64 % (3405/3452); application 93,12 % (5724/6147); domain+application combinado 95,10 % (coincide con el total: include solo cubre ambos). Nota: el umbral es global; application por sí sola queda bajo 95 y se cumple por compensación con domain. CUMPLE. (Keymaker reportó 9125/9596; diferencia de 4 ramas, inocua.)
4. 19 suites `tests/unit/cov18-*.spec.ts`: 19 passed, 94 tests passed. grep de `toBeTruthy` / `not.toBeNull()` en esas suites: 0. `verify-oracles.sh`: 936 archivos, 0 oráculos débiles. CUMPLE.
5. Gates etapa 1: `npx tsc --noEmit` sin salida (OK); vitest dirigido cov18 OK; `verify-oracles.sh` CUMPLE; `verify-traceability.sh --feature 018` CUMPLE (9/57 IDs trazados, 48/48 spec->tasks, pureza 0 violaciones).
6. t2319-contratos-propios-017: FALLA (types.ts regenerado en `src/generated/v41/schemas/types.ts` difiere del almacenado en el test; `compile-contracts.sh --feature 017` reescribe `src/generated/v41/**`). C no toca contracts/, scripts ni src/ (git status sin cambios en src/ ni contracts/ salvo la reescritura que provoca el propio test). El test no está modificado respecto a HEAD (último cambio a2b688a, 017). Es hallazgo previo (deriva de contratos 018 A/B vs. snapshot v41), a resolver antes/en T2591. No se relajó. La corrida completa reescribió 9 archivos de `src/generated/v41/**`; restaurados con `git checkout HEAD -- src/generated/v41` (src/ queda limpio).

Sin edición de código, sin [x], sin commit. Cobertura medida pasa el umbral 95 de vite.config.ts.
