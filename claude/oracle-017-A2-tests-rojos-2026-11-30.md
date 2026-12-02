# Acta /oracle — Feature 017, Bloque A2: T2401 + pruebas rojas T2403..T2406 (2026-11-30)

Alcance: c5f7040 (scripts T2401), 09b1aeb (src/generated/v41), 4dd2f1f (fixture + t2403/t2404/t2405/t2406). Rama 017-pulido-post-pruebas-reales. Sin stash, push, commits ni [x].

## Veredicto: CUMPLE (0 CRIT, 0 ALTA, 2 MEDIA, 4 BAJA, 4 INFO)
T2410 puede arrancar. Las 2 MEDIA se corrigen en las pruebas/spec (no bloquean la implementacion del dominio salvo `isSpendCapReached`, ver MEDIA-1).

## Gates (etapa 1)
- `npx tsc --noEmit`: 0 errores.
- vitest dirigido a las 4 suites: 57 rojas / 1 verde (58 tests: t2403 18/18 rojas, t2404 17 rojas + 1 verde, t2405 12/12, t2406 10/10). Rojo esperado.
- `verify-oracles.sh`: 825 archivos, 0 debiles. `verify-traceability.sh --feature 017`: CUMPLE (92/92 spec->tasks; 40/127 con codigo informativo); 016 CUMPLE.
- `compile-contracts.sh --feature 017` rc 0, idempotente (git status de src/generated vacio); 016 rc 0.
- T2401: CUMPLE. NO_OWN_CATALOG levantado solo para 017 y 013/014 intactas; OWNED_017 anade solo los 5 ERR-SCENE-*; CsrfHeader y codigos ERR-AUTH-* corregidos en 9071e54; v41 regenerado == committed.

## (1) Causa real del rojo
- t2403/t2406 (dominio y vistas): `Failed to load url ../../src/domain/scene/scene-limits.ts` / `scene-allowances-view.ts` / `SceneLimitsPanel.tsx` / `scene-limits-view.ts`; `getSceneAllowances` ausente en scene-api.ts. Import dinamico con ruta en variable (@vite-ignore), tsc no la resuelve, sin falso rojo por tipos. El import estatico `sceneRenewalDateText` existe y la afirmacion '1 de diciembre' pasa antes de cargar el modulo.
- t2404: rojo por comportamiento real (ERR-RATE-LIMITED por escena, `limits` no leido, costo no guardado, sin reverificacion/devolucion: generatorCalls 1, refunds 0). `limits` si se propaga: `sceneFixture` hace `...rest` sobre SceneServices.
- t2405: 404 de rutas ausentes; `/api/admin/parameters` 250 devuelve hoy ERR-SCHEMA-VALIDATION-FAILED (no COST-CAP); la auditoria solo tiene ADMIN_SESSION_START; columna y 0048 ausentes; el caso de cache falla por `defaultValue` de clave no registrada. Todas por causa A2.
- Verde de entrada (t2404 ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED): legitima. Es regresion del comportamiento de 009/006 ya existente (isExhausted -> codigo propio, 0 intentos). INFO-1, no es falso verde.

## (2) Oraculos
0 debiles segun el script. Aserciones exactas (toEqual con codigo + Retry-After 40, 85 500, etc.). Debilidades menores en BAJA-1.

## (3) Cobertura A2
Cubierto: regla de guardado 80x45000 acepta, 250 rechaza (fits 111, 11 250 000), frontera 100x50000 / 101, techo 3 599 999/3 600 000, costo 62 500/62 501, cambio de modelo activo, absoluto 5 000 001; semilla; 11 claves sin T_GEN/T_LEASE; orden techo->cupo->cuota->antiabuso (dominio y generacion); devolucion exactamente una vez; 7 codigos con mensaje propio sin dinero; aislamiento entre usuarios (fallos, cerrados, actor, cooldown, cuota); DAY/WEEK/MONTH (Bogota, 2026-W49 correcto) y ROLLING_24H; periodo cambiado; costo por intento y NULL con Anexo A; costo invalido -> ERR-SCENE-DISABLED; max_pets por solicitud; auditoria sin valor (el 33 no aparece); sin limitedByGlobal; cache 61 s y valor invalido -> defecto.

## Hallazgos
- MEDIA-1 Semantica del techo sin fijar y titulo contradictorio. t2403 titula `isSpendCapReached`: "gasto >= techo"; t2404 usa "gasto + costo de la llamada > techo". El spec (REQ-BUG17-004, AD-17-13, EDGE-017-010) no dice cual. Las dos aserciones de t2403 (95 000/90 000/45 000 true; 0/90 000/45 000 false) son verdaderas bajo ambas y no hay frontera (gasto+costo == techo). Accion: architect fija la regla en una linea del spec y keymaker alinea titulo y anade frontera exacta (== techo permite; +1 bloquea) antes de implementar `isSpendCapReached` en T2410.
- MEDIA-2 `getSceneAllowances` servidor sin prueba roja. T2406 de tasks.md exige "solo contadores propios (escena ajena sin revelar existencia)" e INV-BUG17-007 para el portal; ninguna suite prueba el caso de uso/ruta (solo el cliente fetch y las vistas). T2416 quedaria sin rojo para: contadores solo del usuario autenticado, sceneId ajeno/inexistente indistinguible (404), sin sceneId -> failedForScene/closedWithoutCallForScene null, platformQuota. Accion: keymaker anade rojas (integracion o unit con UoW) antes de T2416; no bloquea T2410.
- BAJA-1 Oraculos blandos: t2405 `put` sin If-Match `toBeGreaterThanOrEqual(400)` (contrato no fija codigo; fijar 412/428 o aclarar); t2406 `userQuota text /0/` y `attemptsPerDay /\d/` aceptan cualquier digito (usar "0" como palabra completa o texto exacto de la vista).
- BAJA-2 EDGE-017-010 por API no ejercitado: el titulo de t2405 promete "bajar el techo bajo el gasto acumulado es valido", el cuerpo solo prueba 5 000 001 y la constante. Con gasto inyectado (intentos con costo) PUT del techo debe dar 200.
- BAJA-3 Contrato interno asumido: `scene.limits` como objeto sincrono mutable en SceneServices (t2404) y firmas inventadas (`evaluateSceneSaveRule`, `userQuotaWindow(period, today, offset)`, `decideGenerationBlock`, `sceneMonthSpend`, `isSpendCapReached`, `sceneAllowanceRows`, `sceneBlockMessage`, `previewText`, props `{list}` del panel) no estan en plan.md/AD (ADR-017-09 habla de PlatformParametersPort). Declarado por keymaker; T2410/T2414/T2416 deben adoptarlas o renegociar via architect antes de codificar. Morpheus debe ratificarlas en el despacho.
- BAJA-4 Paridad SQLite de la generacion: tasks.md T2404 pide UoW en memoria y SQLite; t2404 es solo memoria y t2405 solo comprueba columna/migracion, no que el costo se guarde en SQLite. Cubrir en T2413 (PostgreSQL 0044 ya declarado alli; sin 0044 en esta entrega, correcto).
- INFO-1 Verde de entrada legitima (ver arriba).
- INFO-2 Rangos del contrato (LimitValue 0..5 000 000) vs catalogo min 1: coherente (catalogo mas estricto por clave).
- INFO-3 Accesibilidad y 320/1024/1280 de T2406 no estan en estas pruebas; corresponden al e2e/recorrido (T2417/T2418).
- INFO-4 Sin PII ni secretos; usuarios ANDRES/MARIA de fixtures; el commit toca solo tests/fixtures + log-keymaker.

## (4) Contratos
Items, SceneLimitsList, LimitPreviewResult, AllowanceWindow (windowType CALENDAR/ROLLING_24H, windowKey null en movil), SceneAllowances, rutas /admin/scene-limits, /{key}, /preview, /scene/allowances, 412/422 y los 5 codigos del catalogo 0.1.0 coinciden con lo que usan las pruebas; no hay campos inventados fuera del contrato en HTTP (las firmas internas van en BAJA-3).

## (5) Migraciones
SQLite 0048 solo en t2405 (columna INTEGER NULL sin default); ultima existente 0047. PostgreSQL 0044 diferida a T2413 (ultima PG 0043).

## Siguiente
T2410 puede arrancar: antes, architect cierra MEDIA-1 (una linea de spec) y keymaker ajusta t2403 (titulo + frontera); MEDIA-2 y BAJA se resuelven en T2412..T2416 sin reabrir oracle (BAJA/INFO no repiten ronda, CLAUDE.md 7.3). Revalidacion corta solo de MEDIA-1/2.
