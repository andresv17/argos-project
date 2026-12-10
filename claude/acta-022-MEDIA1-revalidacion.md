# Acta 022 — Revalidación corta MEDIA-1 (commit 2c93351) — /oracle, 2026-12-07

Veredicto: **MEDIA-1 CUMPLE**.

Gates (literales): tsc 0 errores; vitest 9 archivos / 192 pruebas verdes (t3271 7, t3269 29, unit/ai, t1258 81, t3270 7); verify-oracles CUMPLE (0 débiles); verify-traceability --feature 022 CUMPLE.

1. Vías de escritura de ai.*: única vía HTTP PUT /api/admin/parameters/:key -> UpdateAdminParameterUseCase (compareAndSet, línea 166, tras la verificación; el 422 aborta la transacción antes de escribir). No hay PUT batch. scene-limits-use-cases solo escribe claves scene.*. La regla cubre ai.owner.enabled=true (existente), y ai.model / ai.monthly_usd_cap / ai.cost_input / ai.cost_output con enabled=true y driver real, validando el estado resultante (valor pendiente sustituido en la lectura). Apagar y fake no se restringen.
2. Prueba roja: el commit añade las pruebas junto al código; antes no existía la rama else-if ni el chequeo de tarifa en usdAllows, por lo que las aserciones (422 y 429 con calls=0) no podían cumplirse (inferencia por diff, no ejecutada contra HEAD~1). Aserciones fuertes: estado persistido leído con stored() tras cada 422 (100000/400000, modelo, 25); casos ''/0; subir tarifa 200; apagar 200 y luego 0 permitido; fake permite 0.
3. Ruta de escape: enabled=true guardado con fake y arranque con driver real y tarifa 0 -> usdAllows devuelve false (también con tope null) -> 429 ERR-AI-QUOTA-EXCEEDED con fake.calls.length 0 (t3269, entrada 0 y salida 0, y luego 200 con tarifas válidas).
4. Sin debilitamiento: diff de tests = 42 inserciones, 0 borrados.

Notas (BAJA/INFO, sin acción): el par de pruebas t3269 usa setParam de arnés (no pasa por la regla admin), correcto porque simula estado ya guardado. Rojo previo no ejecutado.
