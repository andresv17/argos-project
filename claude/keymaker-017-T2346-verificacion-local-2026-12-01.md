# T2346 [LOCAL] Verificación local Bloque D (017) — keymaker, 2026-12-01 (HEAD 92a2508)

## Gates
- `npx tsc --noEmit`: 0 errores. `verify-oracles.sh`: 860 archivos, 0 débiles, CUMPLE. `verify-traceability.sh --feature 017`: CUMPLE (77/135 IDs, pureza 0).

## Vitest dirigido (con TEST_DATABASE_URL=...:55432, contenedor proyectoargos-postgres-1 activo)
11 archivos, 321 tests, 321 verdes, 0 fallos: t2341 api (21), pg (4), pg-fake (5), respaldo-340 (21, incluye 5 PG real), fecha-peso-categorias (17), grafica-peso-ejes (32), hora-sintoma-ui (13), records hora (57), record-invariants (32), backup-migration (37), backup-use-cases (82). Sin suite completa ni test:gate.

## Recorrido §D en Chromium (app real 3600/5600, SQLite temporal; spec temporal borrada, copia en evidencia-t2346/zz-t2346-tmp.spec.ts.txt; datos crudos medidas-bloque-d.json; capturas PNG)
Resultado por criterio, idéntico en 320/1024/1280 salvo lo indicado:
- Calendario (peso): botón «Abrir calendario de Fecha» (1). Tras `change` simulado en el input oculto (el popup nativo no es operable por Playwright) el foco queda en el BUTTON «Abrir calendario de Fecha» y sr-only «Fecha elegida: 14/03/2026». CUMPLE. NO medido: el popup nativo real (comprobación manual H-17-D4 sigue pendiente de Neo/oracle en navegador real).
- Peso: step 0.1, type number, alto 50 px; ArrowUp 10 -> 10.1, ArrowDown -> 10. CUMPLE.
- Gráfica (3 mediciones): role img, aria-label con «Peso (kg)» y «Fecha», `text` «Peso (kg)» y «Fecha» presentes, 0 `<title>`, figcaption + tabla «Evolución de peso», 0 solapes de etiquetas, fuente min 12 en unidades del viewBox. Sin scroll horizontal (scrollWidth = clientWidth = 320/1024/1280). CUMPLE salvo hallazgos H1 y H2.
- Síntoma con hora: campos Hora y Minuto (alto 48 px) visibles solo con categoría Síntoma (0 sin categoría y 0 con «Otro»); pegar «09:30» en Hora rellena 09/30; al guardar el listado muestra «2026-03-05 · a las 09:30». Sin errores. CUMPLE.
- Categorías: [Elige una categoría (deshabilitada, valor vacío), Síntoma, Cambio de dieta, Alergia, Cirugía, Comportamiento, Otro]; valor inicial vacío. CUMPLE. NO medido: marcador ausente en edición, teclado S/O (C3), axe.
- scrollWidth ≤ clientWidth: peso, formulario de parámetro y lista de parámetros, 3 anchos: 320/320, 1024/1024, 1280/1280. CUMPLE.

## Hallazgos (producción NO tocada)
- H1 (MEDIA, defecto real): WeightChart `useMeasuredWidth` hace `useEffect(..., [])` y lee `ref.current` al montar; cuando el componente se monta SIN mediciones (estado vacío, sin `<figure>`) y la primera medición se registra en esa sesión, `ref.current` era null y no se mide nunca: el viewBox queda en 600 mientras el contenedor mide 254/369/497 px. Escala medida 0.42 / 0.62 / 0.83 (fuente efectiva ≈5 / 7,4 / 9,9 px) en 320/1024/1280, incumple sati G2 (escala 0,95–1,05, fuente ≥ 12 px). Tras recargar la página la medición es correcta (viewBox 280/369/497, escala 0.91/1/1). Pendiente de que T2343 lo cubra con una prueba (los unit no usan el cambio 0 -> 1 con ResizeObserver real). Sugerencia: efecto dependiente de si hay figura (callback ref o dependencia en `entries.length > 0`).
- H2 (BAJA): a 320 px el contenedor mide 254 px y `clampChartWidth` impone mínimo 280, así que tras recarga la escala es 0.907 (fuente efectiva 10,9 px < 12) y el SVG excede su contenedor en medida de viewBox pero no el de layout (svg w-full, sin desborde horizontal). Sati G2 pide ≥ 12 px; requiere decisión del arquitecto/sati (mínimo del acotado).
