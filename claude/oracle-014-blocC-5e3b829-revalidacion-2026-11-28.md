# Acta Oracle — Feature 014, Bloque C (GH #93), revalidación corta (MAX_RETRY=1)
Fecha: 2026-11-28. Rango 93a5095..5e3b829. Veredicto: **CUMPLE**. H-1, H-2 y H-3 cerrados.

## H-1 (refresco al volver visible, opción a de Neo)
- `onBecameVisible(doc, refresh)` suscribe `visibilitychange`, refresca solo con `visibilityState === 'visible'` y devuelve la baja (removeEventListener).
- El panel la usa en un `useEffect` con `!skip` y `load(setError)` silencioso. Sin setInterval/setTimeout en el panel (grep limpio). El comentario sobre INV-AUTH2-002 ya no está; ahora cita EDGE-014-006.
- Test: cubre oculto sin refresco, visible con refresco, oculto de nuevo, baja de listeners (size 0, sin más refrescos) y que el panel invoque `onBecameVisible(document,`.
- El test de código fuente ahora prohíbe solo `setInterval|setTimeout`. Coherente con la decisión de Neo. La prohibición de `Date`/`Date.now` (REQ-UI-002) no estaba en ese test antes (comprobado en 93a5095); vive como comentario en `care-view.ts`, que no usa `Date` en `nextCareOccurrence`. No se perdió ninguna invariante.

## H-3 (frontera)
- Caso nuevo: '10:00' a las 10:00 se omite (mañana, +1) y '10:01' cuenta hoy.
- Mutación `time <= nowTime` → `time < nowTime` en copia de scratchpad (no en el árbol): el test de frontera FALLA (1 failed | 29 passed). Mutante muerto.

## H-2
- Sati §4 coherente: horas de hoy posteriores a ahora cuentan y se rotulan «hoy»; igual o anterior no cuentan. Concuerda con `care-view.ts:163`.

## Reproducción
- `npx tsc --noEmit`: rc 0.
- vitest t1931 + t1936 (no-file-parallelism): 2 archivos, 38/38 verdes.
- `verify-oracles.sh`: 726 archivos, 0 débiles, CUMPLE.
- `verify-traceability.sh --feature 014`: pureza 0 violaciones, CUMPLE.
- No se repitió suite completa ni e2e. Sin cambios al árbol ni commits.
