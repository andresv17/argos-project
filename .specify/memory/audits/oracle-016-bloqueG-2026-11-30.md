# Acta /oracle — Feature 016, Bloque G (GH #96): T2280..T2283 (previa al cierre T2284)

Fecha: 2026-11-30 · Rol: /oracle (solo lectura y compuertas) · **Veredicto: CUMPLE** (0 CRIT, 0 ALTA, 0 MEDIA, 2 BAJA, 3 INFO). PostgreSQL real sin verificar (sin `TEST_DATABASE_URL`; queda para CI).

## Compuertas de etapa 1 (CLAUDE.md §7)
| Compuerta | Resultado |
|---|---|
| `npx tsc --noEmit` | rc 0 |
| vitest `notification-retention-purge-016` + `-access-016` | 46 verdes, 23 omitidas (PG), 0 rojas |
| vitest dirigido (22 archivos: maintenance, postgres/sqlite-maintenance, ops/maintenance-route, suites 016 previas) | 435 verdes, 104 omitidas; 1 timeout de 5 s en `maintenance-route` («401 sin Authorization», arranque en frío, 4,05 s); reejecutado solo: 21/21 verdes (INFO-3) |
| `verify-oracles.sh` | 810 archivos, 0 débiles, CUMPLE |
| `verify-traceability.sh --feature 016` | 115/115 mapeados, pureza 0 violaciones, CUMPLE |
| `compile-contracts.sh --feature 016 --out <scratchpad>` | rc 0; `src/generated/api` sin diff |
| `ui-invitation-logs.security.spec.ts` | 9/9 |
No se ejecutó `test:gate`, suite completa, PostgreSQL ni e2e.

## Verificación por punto
(a) Vigencia única: `expiredPredicate` = `((created_at < c OR (read_at IS NOT NULL AND read_at < r)) AND NOT OPEN_ACTION)`, complemento exacto de `alivePredicate`; ambos usan `notificationCutoffs`; memoria usa `!isNotificationAlive`. `ACTION_REQUIRED` con `resolved_at` NULL no se purga (prueba EDGE-016-033, resuelta sí). CUMPLE.
(b) `purgeExpiredNotifications`: una UoW por lote con `lockTimeoutMs = NOTIFICATION_SWEEP_LOCK_TIMEOUT_MS`, lote `NOTIFICATION_PURGE_BATCH`, `catch` que registra sin identificadores y termina la pasada sin lanzar; PG con `ctid` fuera de la transacción global de `purgeExpiredInBatches`. CUMPLE.
(c) Se invoca en `runMaintenance` ANTES del barrido; no suma a los 5 conteos ni escribe auditoría; sin job ni ruta nuevos; contrato 003 y `/internal/maintenance` sin cambios (21/21 de la ruta). CUMPLE.
(d) Ganchos en la misma transacción: `applyLeave`, CHANGE/TRANSFER_PRINCIPAL, `endMembership`, `DeleteHousehold`, `recordRevoked`, `eraseAccountInTransaction` (anonimiza antes de `users.delete`; local y Google comparten la cascada). `deleteWithoutAccessSql` = `NOT ACCESS_PREDICATE` (espejo exacto; la distinción por categoría la da el propio predicado). `paramsWithoutActorName` retira la clave si superara 512 B (la baja nunca falla por CHECK). Matriz 1..12 con una prueba por caso. CUMPLE.
(e) Ver BAJA-2.
(f) `CARE_LINK_EXPIRING` se borra por `dedupe_key` del enlace revocado (solo ese; prueba matriz 5). Otros avisos del enlace (p. ej. `CARE_LINK_FIRST_USE`) no se borran al revocar: pertenecen a la mascota/titular, que conserva acceso; vencen por la purga. Coherente con la matriz (el titular no pierde acceso). CUMPLE.
(g) Ver BAJA-1.
(h) «Remoción de co-propietario»: en 012 no existe una remoción distinta de la salida voluntaria (único camino `coOwners.transition(... 'LEFT')` en `applyLeave`; las solicitudes son DELETE_PET, CHANGE/TRANSFER_PRINCIPAL, INVITE y CLAIM), por lo que se cubre con la matriz 1/2 sin caso propio. «Transferencia»: el principal anterior pasa a co-propietario ACTIVE y conserva el acceso, de modo que el hook no borra (prueba matriz 3, ambos usuarios conservan todo). «Degradación sin salida»: pierde CAREGIVER/HEALTH_QR y conserva ACTIVITY por el hogar (matriz 2). Coherente con la conservación vs. pérdida de 012.

## Hallazgos
- **BAJA-1 (g)** Quitar una asignación mascota-hogar sin pasar por la matriz no borra los avisos `ACTIVITY` de los demás miembros del hogar sobre esa mascota: `UnassignPetUseCase` (`assignment-use-cases.ts:90`), poda de asignaciones en la transferencia (`ownership-use-cases.ts:46`) y `withdrawDepartingOwner` (`co-ownership-use-cases.ts:54`). La matriz de `REQ-RET16-003` es cerrada y no lo lista; no hay exposición (lista, resumen y lectura aplican `ACCESS_PREDICATE` y dan 404), solo retención invisible hasta el vencimiento y reaparición si la mascota se reasigna dentro de 60 días. Recomendación: decisión de /architect y Neo sobre añadir `dropNoticesWithoutAccess({recipientUserIds: miembros ACTIVE, petId})` o aceptar el residuo; no bloquea el cierre.
- **BAJA-2 (e)** Observación del Keymaker: al salir del hogar la sustitución de `actorLabel` ocurre ANTES de emitir `MEMBER_LEFT`, así que ese aviso conserva el nombre de quien sale. **No contradice REQ-RET16-003**: `Q16-16` = B habla de «sus avisos» existentes y de «tras su baja» (cuenta eliminada); `MEMBER_LEFT` es `ACTIVITY` con `actorLabel` permitido (`A_OPT_P`, REQ-EMI16-004) y su único propósito es nombrar a quien sale. Si luego elimina la cuenta, `anonymizeActorNotices(…, null)` lo sustituye porque conserva `actor_user_id`. Hacerlo después lo dejaría como «Un miembro de tu Tipi salió», inútil. Riesgo residual: ninguna prueba fija este orden ni la anonimización posterior de `MEMBER_LEFT` al borrar la cuenta; la redacción de la spec («y al salir del hogar») es ambigua. Recomendación opcional: una línea aclaratoria en spec/tasks y una prueba de regresión.
- **INFO-1** La sustitución por salida de hogar acota a avisos del hogar y `ACTIVITY` de mascotas aún asignadas; las filas de mascotas desasignadas en esa misma transacción (asignación ya retirada) no se anonimizan, pero sus destinatarios sin otro acceso las pierden por el borrado; quedan solo a titulares/co-propietarios.
- **INFO-2** Quickstart §G no ejecutado en navegador (declarado por el Keymaker); PostgreSQL real sin validar: la paridad PG (23 pruebas omitidas, `ctid`, `lock_timeout`) queda para CI o `TEST_DATABASE_URL`.
- **INFO-3** `maintenance-route.spec.ts` primer test rozó el límite de 5 s en frío (flaky de carga, no relacionado con el Bloque G; pasa solo en 4,0 s).

Sin cambios de código, tests, specs ni contratos por /oracle. Sin commit ni `[x]`. T2284 queda a `/morpheus` y firma de Neo.
