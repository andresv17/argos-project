# Acta /oracle - 017 T2423: revalidacion corta de MEDIA-1 y MEDIA-2 de A2 (2026-12-01)

Commits: 5f90daa (AD-17-32 + H-PRE), d0d7dcf (AD-17-33), 9eb8570 (BAJA-1), f3206d5 (VERIF-1 t1306), bb286d4 (log). HEAD bb286d4. Revalidacion corta (CLAUDE.md §7.3). Sin cambios de codigo/spec, sin [x], sin push, sin logos.

## Veredicto: CUMPLE (0 CRIT, 0 ALTA, 0 MEDIA, 0 BAJA nueva, 4 INFO). Sin escalada.

## Gates (etapa 1, una sola vez)
- npx tsc --noEmit: exit 0.
- bash scripts/verify-oracles.sh: 839 archivos, 0 oraculos debiles, CUMPLE.
- bash scripts/verify-traceability.sh --feature 017: CUMPLE (pureza 0 violaciones).
- vitest dirigido con PG 17 real (TEST_DATABASE_URL 127.0.0.1:55432): 31 archivos, 538 verdes, 0 rojas, 0 omitidas (t2423 x2, t1296 x3, t1292, t947, t1258, t1262, t1525-registro-central (5/5, antes 2 rojas), t2415, t2416, t2422, t2406 x2, t875 x2, t1051, t1163, t1310, t2314 x2, t961, t2420 x5, t1846, t2405, t2404). No se corrio test:gate ni Playwright (t1306 e2e 5/5 reportado por keymaker, no re-ejecutado; ver INFO-4).

## (1) MEDIA-2 cerrada
- QuotaEditor retirado: ParametersPanel.tsx (import y montaje borrados, `quota` ya no se calcula) y SceneParameterEditors.tsx (componente y sus imports). Solo queda `SceneLimitsSection`. grep en src: no queda otra UI de escritura.
- Ruta 009: admin-parameter-use-cases.ts:148-154. Para `scene.global_quota_max` llama `evaluateGlobalQuotaSave` (scene-limits-use-cases.ts:199-207), que usa `ruleWith` -> `evaluateSceneSaveRule` con costos y techo efectivo (min(techo, absoluto, tope duro)) leidos de BD en la transaccion vigente; si no acepta lanza `ERR-ADMIN-SCENE-COST-CAP-EXCEEDED` antes de escribir y de auditar. `assertSpendRule` queda SOLO en la rama `else` (modelo y proveedor). El orden rango sintactico -> regla se conserva (parseo canonico previo).
- Caminos de escritura de `scene.global_quota_max` en src: 009 (admin-parameter-use-cases.ts) y A2 (scene-limits-use-cases.ts), ambos con la misma regla; el resto de menciones son lectura (runtime, provider-parameters, app-config, catalogos, migraciones de siembra). No hay tercer camino.
- Prueba de cruce real (t2423-unificacion, 6/6): techo 2 000 000 fijado por A2 (cupo 20 antes) + cupo 100 por 009 -> COST-CAP, fila y auditoria sin cambio (toEqual y conteo); techo editable manda (5 000 000 acepta 100); costo editable manda (100 000 rechaza 51, acepta 50); matriz [1,20,44,45,100,111,5 000 000] mismo codigo en 009 y A2 y coherente con floor(2 000 000/45 000)=44; 0 y 5 000 001 siguen ERR-SCHEMA; el error no filtra cifras de 5+ digitos.

## (2) MEDIA-1 cerrada
- scene-view.ts:30 «Generaciones restantes del periodo: R de M»; :278-279 «Se agotaron las generaciones del periodo...»; :317 ya no hay entrada propia de ERR-SCENE-QUOTA-EXCEEDED en PROBLEM_TEXT: lo cubre `SCENE_BLOCK_FALLBACK` (scene-allowances-view.ts, sin cambios) con texto neutro. Cupo global conserva «mensual» (SCENE_GLOBAL_QUOTA_TEXT, :273, pinneado en t2423).
- Doble anuncio: SceneBlock.tsx:199-208 ya no hace `setError(provisional)` para codigos de bloqueo; hace `setError(null)`, lee allowances y compone una vez (si la lectura falla, `sceneBlockMessage` devuelve el respaldo). Resto de codigos: una sola llamada, con `return` previo. Correcto. Prueba directa del no-doble-anuncio en el componente: no existe (la de t2423 cubre el texto del respaldo, no la secuencia); INFO-3.

## (3) Debilitamiento de pruebas: NO hay relajacion. Cada cambio mantiene la intencion y esta autorizado por AD-17-14/AD-17-32 (spec.md:235, :253) y por T2423.
- t1296 (3 pruebas movidas): la intencion de EDGE-009-036 era «el gasto acumulado del mes (intentos sin par, ventana America/Bogota, usadas) cuenta al validar el guardado». AD-17-14 sustituye EDGE-009-036 para el cupo global (cupo x costo <= techo, sin gasto acumulado); el gasto acumulado se conserva en la ruta que sigue usando `assertSpendRule`, el cambio de modelo. Las tres pruebas conservan los mismos numeros (4 500 000 / 750 000 + N x 75 000 / 4 950 000 acepta, 5 250 000 rechaza), los mismos codigos y la misma ventana Bogota, y asertan rechazo Y aceptacion. El cupo global deja de rechazar por gasto acumulado: es el cambio de contrato aprobado (INFO-1), no una aserción eliminada. La prueba de cruce t2423 cubre el nuevo comportamiento del cupo.
- t1305 e2e (2 sustituidas por 1 de ausencia): el editor deja de existir; la prueba de ausencia asevera 0 `param-scene.global_quota_max`, 0 label y 0 boton, y `puts` vacio. Las dos retiradas eran sobre un control que ya no existe: «max 111 derivado» (obsoleto desde T2422/AD-17-29, el rango es 1..5 000 000) y EDGE-009-016 (412 recarga del tope). La conducta 412 sigue cubierta: servidor t1258:346 y t1264:60, panel A2 (rama PRECONDITION en SceneLimitsPanel.tsx:154 y scene-limits-api.ts:75) y e2e t2418. Pierde la cobertura e2e especifica del 412 en el viejo editor, no la conducta (INFO-2).
- t1306 e2e: sube la exigencia, no la baja. Antes el cambio a 3.1 pasaba con cupo 80 sembrado; ahora afirma el rechazo 422 COST-CAP con el modelo intacto (`[code, valueOf] == [COST-CAP, FLASH]`) y luego baja el cupo a 66 (200) y acepta el cambio. Coherente con 80 x 75 000 > 5 000 000 y con el defecto sembrado AD-17-29.
- Pruebas de texto (t1163, t2314, t875, t1051, t1310, e2e pulido-017 y escena-008): solo cambia «este mes» -> «del periodo» y, en t2314:172, el pin de ERR-SCENE-QUOTA-EXCEEDED pasa al texto del respaldo neutro (consecuencia de AD-17-33, que lo autoriza «solo en ese texto»). No se quitan aserciones. t961 sin diff.

## (4) BAJA-1 cerrada
- SceneLimitsPanel.tsx:200 `aria-label={LIM_FORM_LABEL(nombre)}` en el form; :281 `aria-label={LIM_SAVE_LABEL(nombre, busy)}` en el boton. El nombre del boton empieza por el texto visible («Guardar X», WCAG 2.5.3) y desambigua por limite (2.4.6). t2415 renderiza el panel: 12 botones, 12 formularios, Set de 12 distintos, `^Guardar \S.+`.

## (5) H-PRE cerrada, sin ocultar brecha
- t1525 registro central: 5/5 verdes. El cambio de la prueba suma las 3 operaciones /admin/* de `scene-limits.openapi.yaml` (GET /api/admin/scene-limits, POST .../preview, PUT .../{key}) a MATRIX_KEYS y a `known`, con `expect` exacto de las 3 y de que cada ruta aparezca en el texto de admin-role-registry. La prueba que compara rutas montadas contra el registro sigue siendo la fuente que detectaria una ruta no registrada, y pasa; t1846 (matriz rol x ruta) 9/9 verde con las rutas incluidas. Las rutas YA existian en el registro desde T2412 (acta A2 las daba como preexistentes y la prueba la habia reportado roja por no leer ese contrato). Brecha real de gobierno de roles: ninguna.

## (6) Textos de respaldo
- «del periodo» es neutro por DAY/WEEK/MONTH y cumple REQ-BUG17-010/011 y AD-17-33 (que ordena «texto neutro por periodo»): ACEPTABLE (INFO). La palabra derivada hoy/esta semana/este mes sigue solo en el portal nuevo (scene-allowances-view.ts:75 `periodWord`, derivado del periodo vigente) como pide REQ-BUG17-011; el «este mes» de :112 es el cupo global de la plataforma, mensual por construccion.

## Hallazgos
- INFO-1: el cupo global por 009 y A2 ya no rechaza por gasto acumulado; solo cupo x costo <= techo (AD-17-14/AD-17-32). El bloqueo de generacion por gasto (AD-17-13) no cambia. Conforme a spec.
- INFO-2: perdida de la cobertura e2e del 412 en el editor retirado (conducta cubierta por t1258, t1264, t2405 y t2418).
- INFO-3: sin prueba directa de «un solo anuncio» en SceneBlock (secuencia setError(null) -> compuesto); el texto del respaldo si esta probado.
- INFO-4: t1306 e2e (5/5) y t1305 e2e no re-ejecutados por /oracle (reporte de keymaker; t1306 afirma el nuevo comportamiento por inspeccion coherente con los unitarios verdes).
- Pendientes ajenos a este alcance, sin cambio: BAJA-2 A2 (sin evidencia 320/1024/1280), BAJA-3 y BAJA-4 heredadas; T2409 firma de Neo; tasks.md sin [x] (T2423 lista para REVIEW de Neo).

## Siguiente paso
Sin revalidacion adicional (CLAUDE.md §7.3). /morpheus puede continuar: T2423 a REVIEW de Neo, luego T2419 (cierre y test:gate unico).
