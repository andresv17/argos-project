# Acta /oracle — 022 Bloque F1 (datos y núcleo): T3303, T3310, T3311, T3316
Fecha 2026-12-07 · HEAD 1df5a22 (commits f052ee5, fd1e923, bb377eb, 89cd5d3 [T3279, ajeno a F1], 1df5a22) · Veredicto: **CUMPLE CON ESCALADA** (sin CRIT/ALTA/MEDIA; solo BAJA/INFO).

## Gates literales (etapa 1; sin test:gate, sin Docker)
- `npx tsc --noEmit`: rc 0.
- `npx vitest run tests/unit/suggestions tests/unit/ai tests/integration/api/t3263-compilador-022.spec.ts tests/unit/persistence`: 9 archivos / 97 tests verdes.
- Extra (SQLite/memoria): `tests/integration/persistence/t3311-suggestions-022.spec.ts` + `schema-parity.spec.ts`: 29 verdes, 5 omitidos (todos PostgreSQL).
- `bash scripts/verify-oracles.sh`: 1107 archivos, 0 débiles, CUMPLE.
- `bash scripts/verify-traceability.sh --feature 022`: 93/93 IDs mapeados, pureza 0 violaciones, CUMPLE.
- NO ejecutado: `compile-contracts.sh` (regenera `src/generated`; se verificó estáticamente que v44 contiene los 4 ERR-SUG-* y que t3263 verde). **Paridad PostgreSQL real NO corrió (sin `TEST_DATABASE_URL`): PENDIENTE, no es verde.**
- T3303, T3310, T3311, T3316 siguen `[ ]` en tasks.md (confirmado).

## 1. Contrato vs implementación
- Cupo diario: `bogotaDayBounds` (UTC-5 fijo, [00:00 Bogotá, +1 día)), orden DIARIO antes que PENDIENTES (`decideSuggestionQuota`); `resetsAt` = `…T05:00:00.000Z`. Límites no enteros/≤0 cierran en falso. CUMPLE.
- Pendientes derivados: `countPendingForUser` por grupo efectivo (sigue `mergedInto`, tolera ciclos y destino borrado); cierre cargado con `loadGroupClosure`; sin columna contador. CUMPLE.
- Transacción única con bloqueo por usuario (PG `SELECT … FOR UPDATE` sobre `users`; SQLite `BEGIN IMMEDIATE`; memoria cola). CUMPLE (PG real sin correr).
- El núcleo NO consulta consentimiento: no existe 403 ni `requireAnalysis`/`ERR-SUG-CONSENT-REQUIRED` en `src` fuera de nada (grep: solo aparecen NOT_ANALYZED y NOTICE-OUTDATED en `src/generated`). Guarda en grupo propio `Otro`/`UNCLASSIFIED`/`Pending Review` (INV-022-006).
- Respuesta 201 con `analysis=NOT_ANALYZED` y 400 `ERR-SUG-NOTICE-OUTDATED` (POST /suggestions/consent): NO están implementados todavía; son rutas/casos de uso de T3312 (Bloque F2, `[ ]`, bloqueado por T3304/T3302). Lo de F1 (catálogo v44 con ERR-SUG-NOTICE-OUTDATED, sin CONSENT-REQUIRED) CUMPLE. Queda como verificación obligatoria del gate F2.

## 2. Operadores (decisión 10)
Tablas: `suggestion_operators` solo name/message/photo_object_id/position/active; `suggestions` sin `operator_id`; el núcleo devuelve el personaje elegido (aleatorio inyectado) sin persistirlo; `validateOperatorInput` rechaza claves extra; invariante ≥1 activo en dominio (`canRemoveOperator`). CUMPLE.

## 3. Retención / olvido
- `SUGGESTION_RETENTION_MONTHS = 12` constante en dominio (no parámetro); corte de 12 meses calendario (29-feb→28-feb); barrido `purgeExpiredSuggestions` enganchado en `runMaintenance` (diario ⇒ ≤24 h), una transacción, no lanza.
- `reconcileSuggestionGroups`: sube por `mergedInto`, baja por `findMergedInto`, `groupsWithoutAuthors` recursivo con memo y guardia de ciclos; borra hojas antes que destinos; grupos con autores restantes: `embedding` y `title` anulados, `public_title` curado se conserva (coherente con data-model).
- Cascada con la cuenta: FK `ON DELETE CASCADE` + `groupIdsOfUser` capturado antes de `users.delete` y reconciliación en la misma transacción (`eraseAccountInTransaction`).
- EDGE-022-015: el puerto de grupos solo expone `update` (UPDATE) y `insert` separados; `update` sobre grupo borrado es no-op en las tres implementaciones; no resucita datos. CUMPLE.

## 4. Desviaciones
- Migraciones PG 0054 / SQLite 0058 en lugar de 0053/0057: ACEPTABLE y correcta (0053/0057 = ai_consents, verificado en disco); aditivas (3 tablas + índices, sin ALTER/UPDATE/DROP). No cambia contrato ni producto. T3311 menciona 0053/0057 en texto → deriva documental.
- `embedding` TEXT JSON (PG) vs `REAL[]` del data-model: ACEPTABLE. No hay consulta de similitud en BD (la comparación es en aplicación sobre 3..5 candidatos; F2); TEXT mantiene paridad exacta con SQLite (`STRICT`), y `schema-parity.spec.ts` lo exige estáticamente (verde). Mismo (de)serializador JSON en ambos repos. Sin cambio de contrato ⇒ no escala a Neo. Cobertura PG real: pendiente.

## Hallazgos
- BAJA-1 (doc): data-model.md dice `REAL[]` y tasks T3311 dice 0053/0057; actualizar a TEXT JSON y 0054/0058 (a `/architect`).
- BAJA-2: `purgeExpiredSuggestions` traga toda excepción sin traza; un fallo persistente rompería INV-022-008 sin señal. Recomendado registrar un contador/log técnico sin dato personal (`/keymaker`, en F2 o T3317).
- INFO-1: al borrar autores de un grupo fuente A fusionado en B, `reconcile` solo anula derivados de los grupos afectados (A), no de B. Correcto mientras B no derive de texto de A; confirmar en T3320+ (fusión) que el re-embedding use solo textos vivos (data-model l.30).
- INFO-2: si no hay operador activo, el envío falla con ERR-SUG-INVALID (la invariante ≥1 activo se garantiza en `/admin`, T3314; sembrar al menos uno).
- INFO-3: commit 89cd5d3 (T3279) del rango pedido es del Bloque E cliente, ya auditado; fuera de F1.
- Escalada a Neo: ninguna de contrato/producto. Pendiente operativo: correr paridad PG con `TEST_DATABASE_URL` (Docker/Link) antes del cierre F.
