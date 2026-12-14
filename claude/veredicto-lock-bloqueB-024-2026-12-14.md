# Veredicto /lock — Bloque B 024 (T3938) — 2026-12-14

Worktree: `/Users/andresvalejo/argos-wt-024` · rama `024-pulido-ux-gestion-admin` · HEAD `3575d43`
Alcance: EDGE-024-002, 003, 004, 025, 027 y los casos límite pedidos (escritura de `last_active_at`, reset de cuota vs historial, baja vs reinicio, cursores y `limit`).
Método: lectura de código y de las suites `tests/integration/api/t3936-gestion-usuarios-bloque-b-024.api.spec.ts` y `tests/unit/t3933-ultima-actividad-dominio-024.spec.ts`. No se ejecutaron tests ni se editó nada en `src/`, `tests/` ni `specs/`. Sin commit ni push.

Limitación: las suites son secuenciales. Ninguna de las suites 024 de este bloque contiene concurrencia real (`Promise.all` o dos conexiones). PostgreSQL no está verificado en vivo (cabecera de `postgres-admin-users-024.ts`). Todo lo "concurrente" de abajo es razonamiento sobre el código, no prueba.

## Hallazgos

### H-1 (ALTA) EDGE-024-004: spec, tests y tasks contradicen el comportamiento de la baja con hogar compartido
- `specs/024-pulido-ux-gestion-admin/spec.md:212`: con hogares compartidos y co-propiedad "no se borran los datos del hogar... y el historial de cuotas queda anonimizado".
- `tasks.md` T3937: "la cuenta y sus datos se eliminan aun siendo aceptados".
- Código: `src/application/use-cases/account-use-cases.ts` (cascada `eraseAccountInTransaction`, ~línea 322-325) lanza `rejectBlocked` (409 `ERR-ACCOUNT-OWNS-SHARED-*`) ANTES de cualquier escritura. La anonimización del historial está en la línea 428, después del bloqueo. Con bloqueo nunca se anonimiza.
- Test: T3936 "EDGE-024-004" asserta 409 y `target_ref` sin cambios (count = 1). Coherente con el código, incompatible con la mitad de la frase del spec ("historial queda anonimizado").
- La rama "co-propiedad sin bloqueo" (baja que sí procede con sucesor, `chooseSuccessor`) no está en T3936; solo aparece en `t3917-autoeliminacion-copropiedad-024.spec.ts` (no revisado en detalle).
- Consecuencia: la rama del spec "baja aceptada + historial anonimizado + datos del hogar intactos" no tiene prueba ni implementación verificable como redactada. Hay que decidir si el spec o el test se corrigen. Es una decisión de Neo (Nivel 2 / producto), no técnica.

### H-2 (MEDIA) Escritura de `last_active_at` dentro de la transacción de autenticación en PostgreSQL: el `catch` no es inocuo
- `src/application/use-cases/auth-use-cases.ts:254-260`: `recordUserActivity` captura cualquier error y sigue ("best-effort... un fallo nunca rompe la peticion").
- `auth-use-cases.ts:286-288`: se llama dentro de la misma `runInTransaction` que `sessions.save` (la renovación).
- Con PostgreSQL, un error SQL dentro de la transacción la deja en estado abortado. El `catch` traga el error, pero las sentencias siguientes fallan (25P02) y el `COMMIT` termina como ROLLBACK sin error. Efecto posible: la renovación de la sesión se pierde en silencio mientras la petición responde 200. El comentario de la línea 253 no se cumple en PG.
- Disparador: cualquier error SQL en el `UPDATE` (timeout de sentencia, deadlock, lock timeout). No hay prueba de inyección de fallo. Reproducción propuesta: PG en vivo con `statement_timeout` bajo y bloqueo previo de la fila de `users`; verificar que la sesión no se renueva y que la petición sigue "OK".
- En SQLite no ocurre (no hay tx abortada por sentencia fallida de este tipo), así que el test local no lo detecta.

### H-3 (MEDIA) Posible deadlock en PostgreSQL entre renovación de sesión y baja del mismo usuario
- Renovación (`auth-use-cases.ts:286` y luego `288`): bloquea la fila de `sessions` (save) y después la fila de `users` (touch, solo si escribe; una vez por hora o al cambiar de día Bogotá).
- Baja (`admin-user-deactivation-use-case.ts`, `findByIdForUpdate(users)`, luego `account-use-cases.ts` `sessions.deleteByUser`): bloquea `users` y después `sessions`.
- Orden inverso. Con la petición de renovación y la baja del mismo usuario en la misma ventana de escritura de `touch`, PG puede detectar deadlock y abortar una de las dos (500 en la baja o renovación caída). Ventana estrecha, no reproducida.
- Mitigación sugerida: en `recordUserActivity`, ejecutar `touch` antes de `sessions.save`, o tomar el orden usuario → sesión en todas las rutas.
- No probado: ninguna suite con dos conexiones PG.

### H-4 (BAJA-MEDIA) Escritura de `last_active_at` bajo concurrencia: monotonía correcta, `previous` puede quedar obsoleto
- Análisis de la regla `touch` (`postgres-admin-users-024.ts:42-52`): el CTE `prev` lee la instantánea previa al bloqueo. Si la escritura se hizo tras esperar a otra transacción, `previous` devuelto puede no ser el valor realmente comparado. Solo afecta al conteo de activos (T4135, que usa `previous`).
- Escrituras no retroceden: una escritura exige `last_active_at < hourCutoff` o `< bogotaDayStart`, y ambas son ≤ `now`; por tanto el valor siempre sube. Correcto por razonamiento.
- Reproducción del `previous` obsoleto: dos peticiones del mismo usuario con relojes separados más de una hora. Improbable en producción; no probado.
- Cambio de día Bogotá a medianoche: `activityWriteWindow` (`src/domain/admin/user-activity.ts:19-22`) calcula bien el inicio del día (`floor((ms-5h)/día)*día+5h`). Cubierto en unit y en API para 04:50 → 05:10 → 05:40 UTC. NO cubierto: dos peticiones simultáneas a 04:59:59.9 y 05:00:00.1 (dos escrituras de día distinto a la vez). Por la regla monótona, el resultado sería una sola escritura o dos en orden; no hay prueba.
- SQLite: `sqliteUserActivityRepository.touch` hace `read` y luego `write` sin atomicidad propia. Solo es seguro si la transacción es `BEGIN IMMEDIATE` (lo declara el comentario de `sqlite-admin-users-024.ts`). Verificar que el camino de autenticación lo use; no está probado.

### H-5 (MEDIA) EDGE-024-003: prueba correcta en SQLite, sin cobertura de SCENES ni de PG
- `admin-users-use-cases.ts:249-268`: lectura previa, reset, lectura posterior, insert de historial y auditoría en la misma `runInTransaction`. Si el insert falla, el reset se revierte.
- T3936 (EDGE-024-003) prueba el fallo con `DROP TABLE` (500, `ai_usage` = 2, sin auditoría). Bien. Limitaciones: solo ASSISTANT; SCENES usa `deleteByKey` (`admin-users-use-cases.ts:~250`) y no se prueba que también revierta; PG no verificado.

### H-6 (MEDIA) EDGE-024-027 y reset vs baja: serialización correcta por código, sin prueba concurrente
- Reset: `requireActiveAccount` (`admin-users-use-cases.ts:194-200`) lee el trace y luego `users.findByIdForUpdate` (`FOR UPDATE`, `postgres-repositories.ts:175-178`). Baja: `findByIdForUpdate` antes de la cascada. En PG ambas se serializan en la fila de `users`; si la baja confirma primero, el reset recibe `null` y responde 404. En SQLite, `BEGIN IMMEDIATE` serializa todo.
- Anonimización y reset: el reset inserta con `target_ref = account.id` bajo el mismo candado; la anonimización (`account-use-cases.ts:428`) corre después del candado de la baja. No hay fila residual con `users.id` en el orden verificado.
- Lo probado (T3936, EDGE-024-027): solo secuencial (baja, luego segunda baja = 404 y reset = 404, historial = 0 filas). Lo no probado: entrelazado real (reset en vuelo mientras llega la baja) y dos bajas simultáneas.
- Bajas simultáneas: la segunda cae en `userNotFound` tras el candado (`admin-user-deactivation-use-case.ts:43-46`): correcto por código.

### H-7 (BAJA) EDGE-024-022: cursores y `limit` anómalos cubiertos, con tres huecos menores
- Cubierto (T3936): `limit=0`, `51`, `abc`, cursor `%25%25`, `YWJj`, cursor con fecha no ISO. Todos 422 `ERR-SCHEMA-VALIDATION-FAILED`. Cursor válido: paginación y `nextCursor` null.
- `decodeResetCursor` (`admin-users-use-cases.ts:349-355`) exige round-trip exacto; bien.
- No cubierto: `limit=050` se acepta (regex `\d{1,3}`, `Number` = 50). Inocuo; `parseLimit` también lo acepta en el listado.
- No cubierto: un cursor válido de OTRO usuario se acepta y devuelve filas de este usuario anteriores a ese instante. No hay fuga (filtro por `target_ref`), pero el cursor no está ligado a la cuenta. Inocuo, no probado.
- `reset_at` se compara como texto (`listByTarget`, `WHERE reset_at < $2`). Correcto sólo si todos los instantes tienen el mismo formato ISO de ancho fijo. Verificar la generación de `nowIsoTimestamp`.

### H-8 (MEDIA) EDGE-024-002: no existe prueba en disco
- Las suites `T3923/T3924` (paginador de usuarios con cursor estable ante baja concurrente) no están en el worktree. `grep` de `T3924` en `tests/` no devuelve nada. Por tanto EDGE-024-002 no tiene prueba que lo respalde. Esto no lo cubre T3936 (que trata el historial).
- Lectura del código (`admin-users-use-cases.ts:151-165`, `postgres-user-existence-trace.ts:51-54`): keyset `(k, ref)` con `ORDER BY k, ref`, sin saltos ni repetidos por diseño. El `total` sale de `countDirectory` en una sentencia aparte; puede no coincidir con la página en un instante de bajas concurrentes (el spec pide que "el total se refresque", así que es aceptable, pero debe probarse).

### H-9 (BAJA) EDGE-024-025: cubierto en parte
- T3936 prueba que la sesión responde 401 tras la baja, y que no quedan filas en `sessions` ni `password_reset_tokens` del usuario. No se prueba "pruebas de re-autenticación pendientes" (el spec lo nombra) ni que un enlace de restablecimiento ya emitido no se pueda canjear tras la baja (la fila se borra, pero el canje no está probado directamente).

### H-10 (BAJA) Purga de 36 meses sin prueba en las suites del bloque
- `user-existence-trace-maintenance.ts:13` purga `admin_quota_reset_log` por `purge_after <= now`. No hay prueba de ello en T3936 ni T3933 (el `grep` de `purgeDue` no aparece en estas suites). Revisar `tests/integration/persistence/sqlite-repositories.spec.ts`, que sí menciona la tabla; no lo revisé en detalle.

### H-11 (BAJA, alcance) La anonimización del historial también se ejecuta en la autoeliminación voluntaria
- `account-use-cases.ts:428` está en la cascada compartida (`eraseAccountInTransaction`), que usa también la baja voluntaria (`account-use-cases.ts:262`). REQ-USR24-009 habla de la baja administrativa. La anonimización en autoeliminación es coherente con INV-024-004, pero no hay prueba de ello y conviene decidirlo explícitamente.

## Lo que sí está bien (verificado por lectura)
- Reset de cuota y su historial en una sola `runInTransaction` (EDGE-024-003), con lectura previa del valor y la auditoría en la misma unidad.
- Baja: el bloqueo por hogar se evalúa antes de cualquier escritura (sin efectos parciales).
- Dos bajas: idempotente por 404 tras el candado.
- Cursores del historial: keyset `(reset_at, id)` con round-trip; sin saltos aunque entren reinicios nuevos entre páginas (el keyset no depende de offsets).

## No probado (resumen)
1. Ninguna concurrencia real en las suites 024 (escritura de `last_active_at`, reset vs historial, baja vs reset, dos bajas).
2. PostgreSQL en vivo para todo el bloque (`TEST_DATABASE_URL`).
3. Fallo de `touch` dentro de la transacción de autenticación en PG (H-2) y deadlock renovación/baja (H-3).
4. EDGE-024-002 (sin archivo de prueba en disco).
5. Rama "co-propiedad aceptada" de EDGE-024-004 en el contexto de la baja admin (H-1).
6. Purga a 36 meses (H-10).

## Recomendaciones (mínimo para cerrar el riesgo)
- Decidir H-1 con Neo (spec 212 vs T3937 vs 409 del test) antes de firmar T3938/T3939.
- Añadir al menos una prueba concurrente en SQLite (`Promise.all` de baja y reset; dos `touch` a la misma hora y a cambio de día) y una prueba de inyección de fallo en `touch` para la transacción de autenticación.
- Reordenar `recordUserActivity` (antes de `sessions.save`) o documentar el riesgo de tx abortada en PG (H-2/H-3); verificar en PG live.
- Confirmar la existencia de T3923/T3924 (EDGE-024-002) o marcarlas como pendientes.
- Enviar a `/seraph` los escenarios destructivos H-2, H-3 y H-6 para pruebas negativas o de propiedad.
