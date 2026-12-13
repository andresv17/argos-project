# Acta Architect — diagnóstico t2319 (017) sobre origin/main limpio — 2026-12-02

Origen: orden de Neo vía Logos. Método: worktree aislado de origin/main (eaebae7), node_modules enlazado, sin tocar el árbol principal.

## Resultado
`npx vitest run tests/integration/contracts/t2319-contratos-propios-017.spec.ts` en origin/main: **1 failed | 3 passed**. Falla igual: `t2319...spec.ts:51` ("el script es idempotente"). Es PREEXISTENTE, no es de 018.

## Causa raíz
`scripts/codegen.mjs:96-99` (`sourceLabel`) estampa `(vX, ${meta.status})` en la cabecera de `src/generated/v41/**` (`Source: ...`). El commit c730807 (2026-12-01, cierre 017, firmas Nivel 2 de Neo) cambió `x-sdd-metadata.status` DRAFT -> APPROVED en:
- specs/017-pulido-post-pruebas-reales/contracts/schemas/scene-limits.schema.json
- specs/017-pulido-post-pruebas-reales/contracts/schemas/symptom-time.schema.json
- specs/017-pulido-post-pruebas-reales/contracts/openapi/scene-limits.openapi.yaml
- specs/017-pulido-post-pruebas-reales/contracts/errors/error-catalog.json
- (backup-envelope-v34 queda APPROVED también en la salida compilada)
pero NO regeneró el snapshot `src/generated/v41` (último commit del snapshot: 3a529e3, anterior). La recompilación produce solo cambios de la etiqueta de estado en comentarios de cabecera (9 archivos, 21 líneas +/-: client.ts, openapi-types.ts, error-codes.ts, field-errors.ts, schemas/types.ts, validators.{cjs,mjs,d.cts,d.mts}). Cero cambios de forma de tipos/validadores. Primera línea divergente: `src/generated/v41/schemas/types.ts` líneas 4, 11, 12 (backup-envelope-v34, scene-limits, symptom-time: DRAFT vs APPROVED).

## Relación con 018
Ninguna. c730807 es ancestro de la rama 018-seguridad-2-0 y de origin/main; los commits A/B de 018 no tocan contratos 017. Paso 4 (comparar con árbol de trabajo) no aplica porque falla en origin/main; no se ejecutó el test en el árbol principal para no regenerar src/generated.

## Remediación propuesta (no ejecutada)
Regenerar el snapshot con `bash scripts/compile-contracts.sh --feature 017` y commitear solo esos 9 archivos (cambio puramente cosmético de cabecera, sin relajar la prueba) en un commit `chore(017)` propio, separado de 018. src/generated/v41 es "DO NOT EDIT" y está bajo INV-ARCH-003: se regenera, no se edita. No requiere decisión de contrato de Neo; sí su autorización de commit (rama/PR).

Worktree eliminado; árbol principal intacto.
