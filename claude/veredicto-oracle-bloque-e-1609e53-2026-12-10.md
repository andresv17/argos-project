# Veredicto /oracle Bloque E — Revalidación corta 1609e53 — 2026-12-10

Resultado: **PASS**. 0 CRIT, 0 ALTA, 0 MEDIA, 0 BAJA, 1 INFO.

1. SceneBlock: `showImage = view !== null && src !== null && !imgFailed`; sin imagen cargable se renderiza `SceneEmptyState` en la columna izquierda (grid de 2 columnas ahora depende solo de `view`). `<img>` y enlace de descarga solo con `showImage`. `handleImageError` marca el fallo y llama `onImageError?.()`. `useEffect` reinicia `imgFailed` al cambiar `src`. El `SceneEmptyState` de la columna derecha fue eliminado (una sola ocurrencia en JSX).
2. PetForm: solo `sm:items-start` en 4 secciones y quitar `sm:col-span-2` al contenedor del selector de foto; sin cambios de estado, validación ni submit.
3. Pruebas t3561: coherentes con el código. Las dos primeras renderizan SceneBlockView (src null y con imagen); la de onError es por inspección de fuente (convención t1027), nota, no hallazgo.

Gates: tsc exit 0; vitest 14 archivos / 187 tests verdes (t3561, t875, t2618 y specs de SceneBlock/PetForm: t936, t876, t1051, t2716, t530, t526, t3222a, t1183, t2341, t2351, t2352); verify-oracles CUMPLE (0 débiles); verify-traceability --feature 023 CUMPLE.

INFO-1: stderr de vitest muestra un warning de React en TextField de PetForm (stack de render); no falla pruebas ni lo introduce este diff (no toca TextField).
