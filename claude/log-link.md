# Bitácora de Link (Operador de nube)

## 2026-11-17 — T469 ensayo único: inicio
- Autorización de Neo (Nivel 2, Logos) para el ensayo T469 en argos-av-2026 (us-central1), presupuesto 1 USD.
- Estado inicial leído en solo lectura: servicio argos, latestReady = argos-00008-cup, tráfico 100 % a argos-00008-cup. Revisiones: 00001-qf7, 00002-xoh, 00004-cir, 00008-cup.

> Rotada el 2026-12-13 (cierre 023). Entradas completas en claude/archivo/log-link-hasta-023-2026-12-13.md. Esta bitácora conserva las últimas 200 líneas.

- 2026-12-05 | Link | CC-LINK-021-T2PG-03: contenedor `argos-verify-021-pg16-t4` (postgres:16 = PostgreSQL 16.16) en 127.0.0.1:55432, base `argos_verify`, contraseña aleatoria en fichero temporal (borrado). `proyectoargos-postgres-1` (BD de desarrollo) no tocado.
- 2026-12-05 | Link | H-LINK-021-T2PG-02: el bucle de migraciones 0001..0050 falló por partición de palabras en la ruta con espacios (`Proyecto Argos`); no se aplicaron a `public`. No afecta al resultado: el fixture de la suite crea su esquema por prueba y aplica las migraciones; la BD se usa solo como servidor.
- 2026-12-05 | Link | Resultado `npx vitest run tests/integration/persistence/t-ret-2-anonimizar-admin-021.spec.ts` con TEST_DATABASE_URL: rc=0, Test Files 1 passed, Tests 22 passed, 0 fallidas, 0 omitidas. Desglose: argumentos 4, memoria 6, PostgreSQL real 6, SQLite 6.
- 2026-12-05 | Link | Limpieza: `docker rm -f` del contenedor y borrado del directorio temporal del scratchpad. `docker ps -a` sin contenedores argos-verify. Sin commit, sin push, sin tasks.md, sin [x], sin código modificado.

## 2026-12-05 — 021 · T-RET-1 y T-RET-2 PG real sobre ec6292f en postgres:16 desechable (orden Neo, sin commit, sin push, sin [x], sin código)
- 2026-12-05 | Link | CC-LINK-021-T3PG-01: HEAD verificado = ec6292f (rama 021). Docker daemon 28.3.2 activo. Sin contenedores argos-verify previos. Contenedor `argos-verify-021-pg16-t3` (postgres:16 = PostgreSQL 16.16) en 127.0.0.1:55432; base temporal `argos_verify_021`. `proyectoargos-postgres-1` (Exited, BD de desarrollo) no tocado.
- 2026-12-05 | Link | CC-LINK-021-T3PG-02: `npx vitest run` con TEST_DATABASE_URL sobre t-ret-1-baja-admin-021.spec.ts y t-ret-2-anonimizar-admin-021.spec.ts. Sin migraciones aplicadas a mano: el fixture de la suite crea su esquema por prueba. Resultado JSON: 51/51 pasadas, 0 fallidas, 0 omitidas (rc=0).
- 2026-12-05 | Link | Desglose: T-RET-1 21 (memoria 7, SQLite 7, PostgreSQL real 7). T-RET-2 30 (argumentos y compuertas 6, memoria 8, SQLite 8, PostgreSQL real 8). Motor PG total 15/15, 0 omitidas. Ya no hay omisiones PG en ninguna de las dos specs.
- 2026-12-05 | Link | H-LINK-021-T3PG-01 (nota de conteo): la salida verbose duplica algunas lineas PG; el conteo fiable es el del reporter JSON (51 total). Las cifras 21 y 22 de rondas previas (ec6292f/c7b8ed0) corresponden a otro estado de la spec y no se comparan con esta.
- 2026-12-05 | Link | Limpieza: `DROP DATABASE argos_verify_021`, `docker rm -f argos-verify-021-pg16-t3` (0 contenedores argos-verify restantes) y borrado del directorio temporal del scratchpad (contraseña incluida). Sin commit, sin push, sin tasks.md, sin [x], sin tocar src/tests/specs/scripts ni logos.

## 2026-12-05 — 021 · PG real de las pruebas afectadas por 5ebfd34 (orden Neo/Morpheus, sin commit, sin push, sin [x], sin código ni specs)
- 2026-12-05 | Link | CC-LINK-021-T4PG-01: HEAD verificado = 5ebfd34. Docker daemon 28.3.2 activo; sin contenedores argos-verify previos. Contenedor `argos-verify-021-pg16-t4` (postgres:16 = PostgreSQL 16.16) en 127.0.0.1:55432; base temporal `argos_verify_021_t4`; contraseña aleatoria en fichero temporal (borrado).
- 2026-12-05 | Link | CC-LINK-021-T4PG-02: `npx vitest run` con TEST_DATABASE_URL sobre t3131-correcciones-auditoria-021, persistence/postgres-maintenance, persistence/sqlite-maintenance, persistence/t3112-migraciones-repos-admin-021 (interpretacion de "admin-credential": no hay spec con ese nombre; es el que cubre los repos de credenciales), t-ret-1 y t-ret-2. Resultado JSON: 93/93 pasadas, 0 fallidas, 0 omitidas.
- 2026-12-05 | Link | Desglose por motor (reporter JSON, agrupado por nombre de bloque): PostgreSQL real 17/17 (t-ret-1 7, t-ret-2 8, postgres-maintenance vivo 2; los 2 de maintenance se cuentan en "otros" del desglose), memoria 22/22, SQLite 22/22, resto sin motor (argumentos, compuertas, migraciones, maintenance mock) 32/32. Total 93/93, 0 omitidas.
- 2026-12-05 | Link | H-LINK-T4PG-01 (HALLAZGO, cobertura): t3131-correcciones-auditoria-021.spec.ts solo tiene factorias memoria y SQLite (no PG). El SQL de exclusion de raices (`NOT (admin_id = ANY($5::text[]))`, postgres-admin-credential-repository.ts:72) NO se ejecuta con un array no vacio en ninguna prueba PG: t-ret-1/t-ret-2 pasan [] o undefined. Produccion (maintenance-use-cases.ts:249) si pasa rootAdminIds.
- 2026-12-05 | Link | Verificacion ad hoc (fuera del repo, en la BD temporal): tabla minima admin_credentials y el mismo CTE con exclusion ['raiz1'] -> anonimiza a1 y a2, conserva raiz1 (intacta) y a3 (ACTIVE); con exclusion vacia anonimiza tambien a raiz1 (1 fila). Resultado correcto, pero es replica del SQL, no prueba del repositorio.
- 2026-12-05 | Link | Limpieza: `DROP DATABASE argos_verify_021_t4`, `docker rm -f argos-verify-021-pg16-t4` (0 contenedores argos-verify restantes), borrado del directorio temporal del scratchpad (contraseña incluida). Docker Desktop queda activo. Sin commit, sin push, sin tasks.md, sin [x], sin tocar src/tests/specs/scripts ni logos.
- 2026-12-05 | Link | RECOMENDACION (no aplicada): /keymaker o /architect añadan un bloque PG a t3131 con excludeAdminIds no vacio para cubrir H-RAMA-02 en PostgreSQL real.

## 2026-12-05 — Feature 021 H-LINK-T4PG-01 verificación PG real (Link, sin código)
- 2026-12-05 | Link | CC-LINK-T4PG-1: contenedor desechable `argos-verify-021-pg16-t5` (postgres:16, 127.0.0.1:55432), base `argos_verify_021`. Sin otros `argos-verify*`; el contenedor `proyectoargos-postgres-1` (salido, de otro proyecto) no se tocó.
- 2026-12-05 | Link | H-LINK-T4PG-01 (commit bb42302): `TEST_DATABASE_URL=... npx vitest run` sobre los 5 specs de la misión. JSON: 99 totales, 99 pass, 0 skip, 0 fail. Por motor (título): PostgreSQL 23/0/0, SQLite 26/0/0, resto 50/0/0.
- 2026-12-05 | Link | Pruebas PG nuevas en tests/integration/t3131-correcciones-auditoria-021.spec.ts: `[H-LINK-T4PG-01] anonymizeDisabledBefore con excludeAdminIds NO vacio ... (PostgreSQL)` PASS y `con excludeAdminIds vacio o ausente ... (PostgreSQL)` PASS.
- 2026-12-05 | Link | Limpieza: base y contenedor eliminados. Sin cambios en código, specs, commits, push, [x] ni logos.
- 2026-12-05 | Link | H-LINK-T4PG-01: CERRADO a nivel de Link (evidencia PG16.16 real en disco). Scratchpad: /private/tmp/claude-501/s/449199475382/scratchpad/vitest-t4pg-021.json.

## 2026-12-05 — 021 · Bloque P: verificacion PG real de 0051/0055 y script de seguridad (orden Neo, sin consultar)
- 2026-12-05 | Link | CC-LINK-P-SAFETY-01: commit 954f90e (solo scripts/migration-safety-021.sh): TABLES + admin_notification_reads, SQLITE_VERSIONS 0055, PG_VERSIONS 0051; textos 5 tablas / 3 versiones. `bash -n` OK. Base HEAD de5 40239/c387ffb.
- 2026-12-05 | Link | CC-LINK-P-PG-01: contenedor desechable `argos-verify-021-pg16-t6` (postgres:16 = PostgreSQL 16.16) en 127.0.0.1:55432, base `argos_verify_021`. No existian `argos-verify*` previos.
- 2026-12-05 | Link | H-LINK-P-PG-01: `TEST_DATABASE_URL=... npx vitest run` sobre t3156, schema-parity, postgres-pool y t3158. JSON: 58 totales, 58 pass, 0 skip, 0 fail, 16 suites.
- 2026-12-05 | Link | Desglose: PostgreSQL vivo 6/0/0 (t3156 bloque PG 4, schema-parity paridad viva 1, postgres-pool pool real 1); SQLite 11/0/0; memoria 11/0/0; estaticos/mock sin motor 30/0/0 (schema-parity 17, postgres-pool 9, t3156 migraciones 4). t3158 solo cubre memory y sqlite (BACKENDS), sin PG.
- 2026-12-05 | Link | Limpieza: `docker rm -f argos-verify-021-pg16-t6`; 0 contenedores ni volumenes argos-verify restantes. Log en disco; sin push, sin [x], sin test:gate, sin logos, sin otros commits.
- 2026-12-05 | Link | H-LINK-P-PG-02 (HALLAZGO, cobertura): t3158-notificaciones-admin-endpoints-021 no tiene backend PostgreSQL; la ruta HTTP de read-state/read no se prueba contra PG real. Recomendacion: /keymaker decida si añade backend PG (no aplicado).
- Evidencia JSON: /private/tmp/claude-501/s/449199475382/scratchpad/vitest-t6-021-pg.json

## 2026-12-05 — H-LINK-P-PG-02 ejecución PG real t3158 (commit 5e0ab37, sin commit/push)
- CC-LINK-PG-T7-1: contenedor postgres:16 desechable `argos-verify-021-pg16-t7` en 127.0.0.1:55432 (PostgreSQL 16.16); no había otros `argos-verify*` (solo `proyectoargos-postgres-1`, parado, no tocado). Base temporal `argos_verify_021_t3158`; contraseña aleatoria solo en fichero temporal de 600, borrado tras la corrida.
- Corrida: `TEST_DATABASE_URL=... npx vitest run tests/integration/t3158-notificaciones-admin-endpoints-021.spec.ts --reporter=json` -> rc 0; JSON: total 18, passed 18, failed 0, skipped 0.
- Conteo por motor (JSON): memory 7/0/0, sqlite 7/0/0, PostgreSQL 4/0/0 (pass/fail/skip). La PG real ejecutada (no omitida).
- Limpieza: base eliminada, contenedor borrado, `docker ps -a | grep argos-verify` vacío, puerto 55432 libre. Sin cambios en código, specs, tasks.md, logos ni git.

## 2026-12-05 — 021 · T3162 y H-RAMA-03 PG real (HEAD f682680, orden Morpheus/keymaker, sin commit, sin push, sin [x], sin código ni specs)
- 2026-12-05 | Link | CC-LINK-T8PG-1: HEAD verificado = f682680. Docker activo; sin contenedores argos-verify previos ni volúmenes. Contenedor `argos-verify-021-pg16-t8` (postgres:16 = PostgreSQL 16.16) en 127.0.0.1:55432; base temporal `argos_verify_021_t8`; contraseña aleatoria en fichero temporal de 600 (borrado). `proyectoargos-postgres-1` (Exited, otro proyecto) no tocado.
- 2026-12-05 | Link | H-LINK-T8PG-01: `TEST_DATABASE_URL=... npx vitest run` sobre los 5 specs (t3162, t-ret-1, t-ret-2, t3156, t3158), `--reporter=json`, rc=0. JSON: 115 total, 115 pass, 0 fail, 0 skip, 0 todo; 5 archivos, todos passed.
- 2026-12-05 | Link | Desglose por motor (título): PostgreSQL 38/0/0 (t3162 7, t-ret-1 9, t-ret-2 10 incluido 1 de argumentos, t3156 8 titulados PG de los que 4 son repositorio vivo y 4 de migracion estatica, t3158 4); SQLite 36/0/0; memoria 36/0/0; resto sin motor 5/0/0. Bloque PG de t3162 completo y no omitido (purga por lotes, borde 90 d, lock_timeout, presupuesto, runMaintenance).
- 2026-12-05 | Link | Revisión SQL: `DELETE ... WHERE (admin_id, event_key) IN (SELECT ... LIMIT $2)` (postgres-admin-notification-read-repository.ts:15) y rowCount `?? 0` (líneas 18, 22, 41) ejecutados en PG real sin fallo; el LIMIT sin ORDER BY es aceptable para convergencia por lotes. Nota: `rowCount ?? 0` oculta un null como 0; no afecta a estos tests.
- 2026-12-05 | Link | Limpieza: `DROP DATABASE argos_verify_021_t8`, `docker rm -f argos-verify-021-pg16-t8`; `docker ps -a` sin argos-verify, 0 volúmenes argos-verify. Sin commit, push, [x], código, specs ni logos.

## 2026-12-05 — 021 · PG real de t3158 + t3162 en HEAD 9b1f525 (BAJA-1 createdAt), orden Neo, sin commit/push/[x]/código
- 2026-12-05 | Link | CC-LINK-T9PG-1: HEAD verificado = 9b1f525. Sin contenedores `argos-verify*` previos (solo `proyectoargos-postgres-1`, Exited, otro proyecto, no tocado). Contenedor `argos-verify-021-pg16-t9` (postgres:16 = PostgreSQL 16.16) en 127.0.0.1:55432; base `argos_verify_021_t9`.
- 2026-12-05 | Link | H-LINK-T9PG-01: `TEST_DATABASE_URL=... npx vitest run t3158 t3162 --reporter=json`, rc=0. JSON: 41 totales, 41 pass, 0 fail, 0 skip, 0 todo; 2 archivos passed. Por motor (titulo): PostgreSQL 11/0/0, SQLite 15/0/0, memoria 15/0/0.
- 2026-12-05 | Link | Limpieza: `DROP DATABASE argos_verify_021_t9`, `docker rm -f argos-verify-021-pg16-t9`; 0 contenedores ni volumenes argos-verify; puerto 55432 libre. Sin cambios en src/tests/specs/scripts (git status vacio). JSON: /private/tmp/claude-501/s/449199475382/scratchpad/vitest-t9-021-pg.json

## 2026-12-05 — 021 · T3001 test:gate completo sobre HEAD b6eacf2 (orden Neo, UNA sola corrida, sin commit/push/[x]/logos)
- 2026-12-05 | Link | CC-LINK-T3001-1: árbol limpio en src/, tests/, scripts/ (git status vacío). PostgreSQL desechable `argos-verify-021-pg16-gate` (postgres:16 = 16.16) en 127.0.0.1:55432, base `argos_verify_021_gate`; TEST_DATABASE_URL exportada, SDD_STRICT_EVIDENCE=1.
- 2026-12-05 | Link | H-LINK-T3001-1: `npm run test:gate` en primer plano/segundo plano -> EXIT=1 a los ~6 s. Log: claude/evidencia-021-test-gate/test-gate.log. Compile de contratos 002/003/006 OK; falla en `verify-traceability.sh` con SDD_STRICT_EVIDENCE=1 (último bloque "[SDD Traceability Gate] Resultado: FALLA", IDs trazados 33/120; IDs NFR-CLD, REQ-CICD, REQ-CLD, SC-CLD sin @implements en src/ ni título it/test en tests/). Purity gate: 0 violaciones.
- 2026-12-05 | Link | Consecuencia: la cadena `&&` se corta; NO se ejecutaron tsc, vitest ni coverage. No hay totales pass/fail/skip ni cobertura. No se reintentó (orden Neo: una sola vez).
- 2026-12-05 | Link | Limpieza: `docker rm -f argos-verify-021-pg16-gate`; 0 contenedores y 0 volúmenes argos-verify; contraseña temporal borrada. Árbol src/tests/scripts sin cambios; HEAD sigue b6eacf2.
- 2026-12-05 | Link | RECOMENDACIÓN a Neo/Morpheus: el gate con SDD_STRICT_EVIDENCE=1 no es verde en 003 (trazabilidad). Decidir si el gate de cierre 021 se aplica con strict (corregir trazabilidad de 003 vía keymaker) o sin strict; no se re-ejecuta sin orden.
- 2026-12-05 | Link | CC-LINK-T3001-2 (orden Neo, opción b): árbol limpio en src/, tests/, scripts/; HEAD b6eacf2; sin SDD_STRICT_EVIDENCE (env -u). PostgreSQL desechable argos-verify-021-pg16-gate2 (postgres:16.16) en 127.0.0.1:55432, base temporal argos_verify_021_gate_tmp; TEST_DATABASE_URL exportada.
- 2026-12-05 | Link | H-LINK-T3001-2: npm run test:gate UNA vez -> EXIT=1 (log claude/evidencia-021-test-gate/test-gate-b.log). Compuertas 002/003/006 y oracles CUMPLE. Tests: 10 files fallidos de 928; 17 tests fallidos / 13412 pass / 7 skip (13436). Cobertura: no se generó informe (sin coverage/ ni líneas All files); no verificable. Umbral del repo: vitest.thresholds.ts, 95 % local / 92 % CI (GITHUB_ACTIONS).
- 2026-12-05 | Link | Fallos: use-cases.spec.ts:228,243,358; admin-governance-races-015.spec.ts:48-87 (sembrado SQL crudo, 2 tests); t1846-rutas-admin-por-rol-013.spec.ts:118 (55 vs 53); assignments-ownership.api.spec.ts:77; t1621-regla-owner-compare-012.spec.ts:73 (semgrep 1 hallazgo); verify-ci-ready.spec.ts:148; postgres-repositories-part1.spec.ts:93,105,115,123,333; t831-esquema-escena-006.spec.ts:47 (61 vs 56 tablas); t2536-matriz-rol-accion-018.security.spec.ts:176; ui-invitation-logs.security.spec.ts:64.
- 2026-12-05 | Link | verify-traceability --feature 021: CUMPLE (IDs trazados 65/159; spec->tasks 146/146; purity 0). Log claude/evidencia-021-test-gate/traceability-021.log.
- 2026-12-05 | Link | Limpieza: contenedor y volumen argos-verify eliminados (0 restantes); contraseña temporal borrada. No se tocó código, specs, tasks.md; sin commit, push, [x] ni logos.
- 2026-12-05 | Link | CC-LINK-RACES-015-1: PG16 desechable argos-verify-021-pg16-races (127.0.0.1:55432, base temporal). vitest races-015 --reporter=json: 2 tests, 0 pass, 2 fail, 0 skip (de 4 esperados: el spec tiene 2 it). Fallo en spec L63 y L85: uc.executeSoloArbitration is not a function (admin-governance-use-cases.ts no exporta esa función; existe en admin-solo-arbitration-use-cases.ts). Seed SQL por pool L48-56 completó sin error. Log claude/evidencia-021-test-gate/races-015-pg.log. Contenedor y base eliminados (0 argos-verify). Sin código, commit, push ni [x].

## 2026-12-05 — 021 · races-015 sobre PostgreSQL 17 (orden Neo, HEAD 84d30cd)
- 2026-12-05 | Link | CC-LINK-RACES-015-PG17-1: compose docker-compose.test.yml (postgres:17.12, 127.0.0.1:55432), healthy; árbol src/tests/scripts limpio antes y después. TEST_DATABASE_URL exportada sin imprimir credenciales.
- 2026-12-05 | Link | H-LINK-RACES-015-PG17-1: `npx vitest run tests/integration/admin-governance-races-015.spec.ts --reporter=json` EXIT=1. TOTAL=2 PASS=0 FAIL=2 SKIP=0. Log: claude/evidencia-021-test-gate/races-015-pg17.log; JSON: claude/evidencia-021-test-gate/races-015-pg17.json.
- 2026-12-05 | Link | Fallo 1 (EDGE-015-051): spec L71 `activation` = SIN-CODIGO:GovernanceNotFoundError; probable origen admin-governance-use-cases.ts L142 (SECOND no aparece en activeIdentities tras el seed por SQL crudo). Causa probable, no verificada.
- 2026-12-05 | Link | Fallo 2 (RD-18/TRI-F-14): spec L88 recibe ERR-ADM15-SOLO-WINDOW-OPEN; origen src/domain/admin/solo-arbitration.ts L107. Causa probable: FixedClockAdapter por defecto es 2026-11-05T12:00Z (tests/fixtures/concurrent-engines.ts L99) y el seed fija solo_executes_after 2026-11-25, así que la ventana no se ha cumplido.
- 2026-12-05 | Link | Limpieza: `docker compose -f docker-compose.test.yml down -v`; 0 contenedores argos-verify/proyectoargos, 0 volúmenes, puerto 55432 libre. Sin cambios en código ni specs; sin commit, push, [x] ni logos.

## 2026-12-05 — 021 · races-015 sobre PostgreSQL 17 (repetición tras beedee7)
- 2026-12-05 | Link | CC-LINK-RACES-015-PG17-B1: árbol src/tests/scripts limpio antes (git status vacío) con HEAD beedee7. Compose docker-compose.test.yml (proyecto argos-verify-pg17-b, postgres:17 -> 17.12, 127.0.0.1:55432), healthy. Credenciales leídas del compose, no impresas.
- 2026-12-05 | Link | H-LINK-RACES-015-PG17-B1: `npx vitest run tests/integration/admin-governance-races-015.spec.ts --reporter=json` EXIT=0. TOTAL=2 PASS=2 FAIL=0 SKIP=0. JSON: claude/evidencia-021-test-gate/races-015-pg17-b.json. Log: claude/evidencia-021-test-gate/races-015-pg17-b.log.
- 2026-12-05 | Link | Limpieza: `docker compose -p argos-verify-pg17-b -f docker-compose.test.yml down -v`; 0 contenedores argos-verify, 0 volúmenes. Sin cambios en src/tests/scripts; sin commit, push, [x] ni logos.

### 2026-12-05 18:22 — test:gate final HEAD beedee7 (orden Neo, única)
- CC-LINK: compose argos-verify-pg17-gate levantado (postgres:17, healthy); bajado con down -v; sin argos-verify restantes.
- H-LINK: TEST_DATABASE_URL NO quedó exportada (sed con ancla de fin de línea falló); la corrida no recibió la URL del PG17 desechable. Pruebas PG de 009/021 fallaron en vez de omitirse; hay que revisar antes de reautorizar.
- Resultado: EXIT=1; Test Files 15 failed | 908 passed | 5 skipped; Tests 29 failed | 12716 passed | 673 skipped. Log: claude/evidencia-021-test-gate/test-gate-final.log. Cobertura no visible en el log.
- verify-traceability --feature 021 NO ejecutado (gate falló; orden: parar).

### 2026-12-05 18:44 — test:gate final HEAD 4237392 (orden Neo, única)
- PG17 desechable (argos-verify-pg17-final) healthy; TEST_DATABASE_URL exportada (solo longitud); SDD_STRICT_EVIDENCE no definida.
- npm run test:gate: EXIT=1. Tests 13430 pass / 7 skip / 0 fail (928 files). Cobertura: ramas 94.73% (<95% local, >92% CI), funciones 99.47%, líneas 98.63%.
- Fallo: "Coverage for branches (94.73%) does not meet global threshold (95%)". Log: claude/evidencia-021-test-gate/test-gate-final-2.log.
- verify-traceability --feature 021 NO ejecutado (parada por fallo de gate). Compose bajado con -v; sin residuos argos-verify.

### 2026-12-05 19:27 — test:gate final única HEAD 2ccd9d4 (orden Morpheus/Neo)
- PG17 desechable (compose docker-compose.test.yml, imagen postgres:17) healthy; TEST_DATABASE_URL exportada (longitud 59, sin imprimir credenciales); SDD_STRICT_EVIDENCE no definida.
- npm run test:gate: EXIT=0. Tests 13475 pass / 7 skip / 0 fail (932 files). Cobertura: statements 98.65 %, branches 95.19 % (10090/10599), functions 99.47 %, lines 98.65 %.
- verify-traceability --feature 021: CUMPLE (146/146 spec→tasks 1:1; IDs trazados 65/159; pureza 0). Logs: claude/evidencia-021-test-gate/test-gate-final-3.log y traceability-final-3.log.
- Compose bajado con down -v; sin residuos argos-verify en contenedores ni volúmenes. No hubo push ni cambios de código.

### 2026-12-07 18:10 — lectura de producción #157 / T3210 (solo lectura, autorizada por Neo)
- Neon: sin cadena de conexión en el entorno; schema_migrations NO consultada (PENDIENTE). Secreto argos-database-url no leído.
- Cloud Run argos (rev. argos-00109-quj): 0 peticiones a /api/admin/profile en 24 h; 6 peticiones 200 el 2026-12-06T01:16-01:17Z en 7 días; 0 entradas 42P01 / PROFILE_LOAD_FAILED.
- Sesión admin no disponible: respuesta HTTP real PENDIENTE. Informe: claude/link-022-T3210-prod-lectura.md (sin commit). H1 no confirmada; T3216 no redactado como aplicable.

## 2026-12-07 — T3203 · prueba us-central1 gemini-3.1-flash-lite (autorizada por Neo, Nivel 2)
- Identidad: cuenta de usuario gcloud local (sin claves nuevas, sin impersonación, sin cambios de IAM). Proyecto `argos-av-2026` (producción; no hay proyecto no productivo de ARGOS).
- Una sola generateContent (prompt de 1 palabra, maxOutputTokens 8) a us-central1: HTTP 404 NOT_FOUND ("not found or your project does not have access... or available in the specified region").
- Conclusión: disponible en us-central1 = NO CONCLUYENTE (inclinación NO). Sin llamada de control. Informe: claude/link-022-T3203-flash-lite-us-central1.md (sin commit).

## 2026-12-07 — T3214 · paridad PG local (bloque A #157) — BLOQUEADO
- Verificado: binario docker presente en /opt/homebrew/bin, pero el daemon no responde (docker info: socket ~/.docker/run/docker.sock inaccesible).
- Según protocolo: parado en paso 1. Sin contenedor, sin TEST_DATABASE_URL, sin suites ejecutadas, nada que eliminar.
- Localizadas suites PG de perfil/admin (grep TEST_DATABASE_URL). Informe: claude/link-022-T3214-pg-local.md (sin commit).

### 2026-12-07 — T3214 paridad PostgreSQL local (bloque A, #157)
- CC-LINK-T3214: contenedor efímero postgres:16 en 127.0.0.1:55432; TEST_DATABASE_URL solo en el entorno del comando; sin commit.
- Resultado: 3 suites (t3158, t3131, t1264) → 48 passed, 0 skipped, 0 failed (normal y verbose).
- H-LINK-T3214-01: no existe suite PG de perfil/ProfilePanel en tests/ (hueco de cobertura).
- Limpieza: contenedor y volumen anónimo eliminados (`docker rm -f -v`); `docker ps -a` vacío. Informe: claude/link-022-T3214-pg-local.md

### 2026-12-07 18:40 — #157 lectura de producción solo lectura (autorizada por Neo, Nivel 2)
- CC-LINK-157-RO: cadena Neon leída de Secret Manager (argos-database-url) solo hacia un proceso de consulta efímero (stdin); no impresa ni escrita en disco. Transacción READ ONLY + ROLLBACK. Sin mutaciones.
- H-LINK-157-01: Neon schema_migrations: 0049_admin_credentials y 0050_admin_profiles PRESENTES (aplicadas 2026-12-06T01:12:41Z); 51 versiones aplicadas; tablas admin presentes. H1 DESCARTADA.
- H-LINK-157-02: Cloud Run argos 72 h: 6 peticiones a /api/admin/profile, todas 200 (2026-12-06T01:16-01:17Z, host tipi.pet, rev argos-00109-quj). 0 entradas 42P01, 0 PROFILE_LOAD_FAILED, 0 ERR-* de perfil. Único 5xx: 503 readiness en /internal/maintenance.
- Pendiente: GET /api/admin/profile con sesión admin (no hay cookie en el entorno; no pedida). T3216 NO redactado (H1 no confirmada). Informe: claude/link-022-157-prod-lectura-solo-lectura.md (sin commit).
- 2026-12-07 18:31 link: H-08 retención real verificada (solo lectura). Terraform: dumps 14 d (buckets.tf:26), soft delete 0 s; _Default logs 30 d, _Required 400 d locked. Neon no verificable: Neo debe confirmar ventana PITR en consola. Informe claude/link-022-H08-retencion-real.md (sin commit).

## 2026-12-07 — H-08 verificación GCP solo lectura (V1, V2, V4, V5)
- CC: ejecutar solo describe/list/ls; V4/V5 con --project=argos-av-2026 por comando, sin gcloud config set.
- H-08 V1: lifecycle Delete age 14 prefijo dumps/ VERIFICADO; soft delete retentionDurationSeconds=0 (desactivado).
- H-08 V2: bucket vacio (0 objetos, listado sin 403) VERIFICADO; no es falta de permiso.
- H-08 V4 _Default retentionDays=30; V5 _Required retentionDays=400 locked=true. VERIFICADO.
- Informe: claude/link-022-H08-V1-V2-V4-V5.md (sin commit).

### 2026-12-08 — T3281 control de disponibilidad Vertex AI (4 llamadas autorizadas por Neo)
- CC-LINK-T3281: 4 `generateContent` mínimos (ping, maxOutputTokens 1) en argos-av-2026; token solo en cabecera, no impreso.
- H-LINK-T3281-01: las 4 respuestas son HTTP 404 con HTML genérico de Google (no JSON de Vertex); disponibilidad NO verificada, resultado no concluyente.
- Sin cuota/facturación observadas; sin cambios de infra, IAM ni commit. Evidencia: claude/diag-022-T3281-vertex-control.md

### 2026-12-08 · T3281 · Listado Vertex us-central1 (solo lectura, autorizado por Morpheus/Neo)
- CC: se hicieron 2 GET de listado (/v1 y /v1beta1 publishers/google/models, proyecto argos-av-2026, us-central1). Sin generación ni prompts.
- H: ambas respuestas HTTP 404 con HTML de Google Front End; no hay lista de modelos. pageSize=200 no probado (límite agotado).
- Estado: gemini-3.1-flash-lite, gemini-2.5-flash-lite, gemini-2.5-flash = NO VERIFICADO. Sin cambios de código ni contratos.
- Evidencia: claude/diag-022-T3281-vertex-listado.md

### 2026-12-08 · T3281 · Tercera llamada de listado (v1, pageSize=200, solo lectura)
- CC: GET autorizado con token efímero (no impreso ni guardado). Sin reintentos ni generación.
- H: HTTP 404 HTML de Google Front End (1646 B), igual que las 2 previas. Total 3 listados fallidos.
- Estado: gemini-3.1-flash-lite, gemini-2.5-flash-lite, gemini-2.5-flash = NO VERIFICADO. Sin defecto candidato para ai.model / ai.embedding_model.
- Evidencia: claude/diag-022-T3281-vertex-listado.md. Alternativa: Model Garden en us-central1 (consola).

### 2026-12-08 — T3275 insumo: URL, IDs, costo, auth local (solo lectura, /link)
- CC-LINK-T3275: sin cambios en GCP, IAM, código ni commit. Acta: claude/acta-022-ia-activacion.md (firma Neo PENDIENTE).
- H-LINK-T3275-01: docs oficiales (2026-12-08) dicen que gemini-2.5-flash y gemini-2.5-flash-lite se retiran el 2026-10-20 (ya pasado). Riesgo ALTA.
- H-LINK-T3275-02: gemini-3.1-flash-lite sigue sin prueba de endpoint en us-central1; text-*-embedding sin región ni método REST verificados; precios NO VERIFICADOS (página truncada).
- H-LINK-T3275-03: auth local por env no existe en código (solo metadata server); .gitignore no cubre credentials.json, *.pem, secrets.env.
- 2026-12-08 link: T3275 control 2 generateContent (3.1 y 3.5 flash-lite) us-central1 → 404 GFE HTML (anomalia reproducida); embeddings no probados; precios NO VERIFICADOS (paginas truncadas); sin commit. Acta sec. 10.

### 2026-12-08 20:40 — T3275 prueba única gemini-3.1-flash-lite us-central1 (autorizada por Neo, Nivel 2)
- CC-LINK-T3275-B: una sola generateContent (plantilla del adaptador, prompt "ping", maxOutputTokens 8) a argos-av-2026 us-central1; token efímero solo en cabecera, no persistido. Sin otros modelos, sin cambios.
- H-LINK-T3275-04: HTTP 404 Content-Type application/json, NOT_FOUND ("not found or your project does not have access... available in the specified region"). NO es el 404 GFE HTML: la anomalía no se reproduce en esta prueba. Resultado BLOCKED para gemini-3.1-flash-lite en us-central1 (2da evidencia, 2026-12-07 y 2026-12-08).
- gemini-3.5-flash-lite y gemini-3.5-flash: NO VERIFICADOS (fuera de la prueba única). Precios no verificados; sin paso 4. Acta sec. 11; evidencia scratchpad link-022-T3275-body.txt. Sin commit.

### 2026-12-09 07:30 — T3341 sondas de disponibilidad (4 generateContent autorizadas por Neo, /link)
- CC-LINK-T3341: exactamente 4 `generateContent` en argos-av-2026, plantilla del adaptador (ping, maxOutputTokens 8), token efímero solo en cabecera, no persistido ni impreso. Sin listados, IAM, recursos, código ni commit.
- H-LINK-T3341-01: us-central1 gemini-3.5-flash-lite 404 NOT_FOUND JSON; gemini-3.5-flash 404 NOT_FOUND JSON; gemini-2.5-flash-lite 404 NOT_FOUND JSON. Ninguno 200.
- H-LINK-T3341-02: host us-aiplatform.googleapis.com (multirregión us) con gemini-3.1-flash-lite devolvió 400 INVALID_ARGUMENT «Invalid hostname»; no concluyente. Sin 200 en ninguna sonda.
- Acta sec. 12 (sin firma marcada). Sin commit. Driver real sigue en fake. Decisión pendiente de Neo.

### 2026-12-09 — T3342 sondas global y us-central1 2.5-flash (4 generateContent autorizados por Neo, /link)
- CC-LINK-T3342: exactamente 4 `generateContent` en argos-av-2026 en el orden de Neo, plantilla del adaptador (ping, maxOutputTokens 8), token efímero solo en cabecera, no persistido ni impreso. Sin listados, IAM, recursos, código ni commit.
- H-LINK-T3342-01: global gemini-3.1-flash-lite, gemini-3.5-flash-lite y gemini-3.5-flash devolvieron 404 HTML genérico de Google (no JSON de Vertex); us-central1 gemini-2.5-flash igual 404 HTML. Ningún 200.
- H-LINK-T3342-02: no hay base para D9-27 (global no responde); driver real sigue fake. Anomalía HTML vs JSON documentada en acta sec. 13. Firma sin marcar. Sin commit.

### 2026-12-09 — T3454 [GOV] procedimiento de restauración 022 (solo lectura, documental, sin commit)
- CC-LINK-T3454-1: creado claude/procedimiento-022-restauracion-borrados.md. Pasos citados de terraform/README.md (§Respaldo y restauración, REQ-PG-016), terraform/buckets.tf, scripts/restore-share-links.ts y scripts/migration-safety-021.sh. Sin comandos inventados.
- H-LINK-T3454-1: brechas B-1 (dump semanal en formato plano vs migration-safety-021 en custom), B-2 (sin congelación de escrituras definida), B-3 (la fuente de borrados de consentimiento, turnos, sugerencias y pérdida de acceso no existe en src/; audit_log solo recoge ACCOUNT_DELETE).
- H-LINK-T3454-2: cifrado en reposo de Neon y GCS = PENDIENTE DE VERIFICACIÓN EXTERNA (C2.3). No afirmado. Consola/documentación a revisar indicada en la sección 6 del procedimiento.
- Sin dry-run (solo lectura; requiere autorización de Neo). Sin llamadas externas, sin cambios de infra, IAM, código ni tasks.md. Sin [x], sin commit, sin push.

- 2026-12-11 link: T3637 cambios en terraform/{secret_manager,iam,logging,cloud_run}.tf y deploy-argos.yml; fmt OK, validate OK, 14 specs verdes tras actualizar pins de inventario (4 specs).
  Decisión abierta: el código no lee ARGOS_INVITE_HMAC_SECRET (usa audit HMAC); se inyecta pero es inerte hasta cambio en src/ (keymaker).
  Desviación: deployer recibe viewer (solo metadatos) para resolver versiones; Neo confirma.

### 2026-12-11 — T3774 · R7 secretos y exclusiones de logs del correo (solo lectura + logging.tf)
- CC-LINK-T3774-1: `terraform/logging.tf` +2 exclusiones (`email_unsubscribe_query_requests` POST /api/email/unsubscribe con consulta; `baja_correo_restablecer_clave_requests`). `terraform fmt -check` OK. Sin apply, sin gcloud, sin push.
- H-LINK-T3774-01: los contenedores de EMAIL_WEBHOOK_SECRET, ARGOS_UNSUBSCRIBE_HMAC_SECRET, ARGOS_SUPPRESSION_HMAC_SECRET y sus _PREV NO existen en `secret_manager.tf`; `gcloud versions add` fallaría. Diff propuesto en el informe, no aplicado (fuera de alcance).
- H-LINK-T3774-02: `iam.tf` y `deploy-argos.yml` no inyectan los secretos nuevos; sin ese cableado no hay efecto en la app. Pendiente /keymaker o /link.
- Informe: claude/informe-link-T3774-2026-12-11.md. Commit local con logging.tf y el informe; sin [x].

## 2026-12-12 08:43 — T3790 secreto ARGOS_INVITE_EMAIL_ENC_KEY cableado (sin apply)
- CC: deploy-argos.yml resuelve latest_version(argos-invite-email-enc-key), aborta sin versión numérica, inyecta en EMAIL_SECRET_FLAG; ARGOS_INVITE_EMAIL_ENC_KEY_VERSION=1 en --set-env-vars.
- terraform: secret_manager.tf (contenedor), iam.tf (secretAccessor run + secretmanager.viewer deployer), cloud_run.tf (comentario). Solo definición; sin plan ni apply.
- Test nuevo: tests/unit/t3637-enc-key-invitaciones-workflow.spec.ts. Specs de workflow verdes (53 tests). fmt OK; traceability 023 CUMPLE.
- Paso manual de Neo: claude/paso-manual-enc-key-invitaciones-2026-12-12.md. Migraciones 0075/0076 pendientes en PostgreSQL real.

## 2026-12-13 — Terraform 023 (auth y backend) — BLOQUEADO
- Entorno: terraform 1.17.2 y gcloud presentes; gcloud activo `java1652@gmail.com`, proyecto `argos-av-2026`, token de gcloud válido.
- Backend: bucket `argos-av-2026-tfstate` (US-CENTRAL1) existe; `terraform init` con `-backend-config` (bucket, prefix `terraform/argos-state`) falla: `storage.NewClient() failed: could not find default credentials` (no hay ADC).
- Intento de diagnóstico de ADC (`application-default print-access-token`) denegado por el clasificador de auto mode; no se buscó otra vía de credenciales. Requiere que Neo ejecute `gcloud auth application-default login` (interactivo).
- Sin plan, sin import, sin apply. Variables secretas (`database_url`, `audit_hmac_secret`, etc.) no disponibles localmente; el plan completo también las necesitará.
