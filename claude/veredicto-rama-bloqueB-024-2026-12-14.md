# Acta /rama — T3937 · Revisión de privacidad del Bloque B (#179), 024

- **Fecha:** 2026-12-14
- **Worktree:** /Users/andresvalejo/argos-wt-024 (rama 024-pulido-ux-gestion-admin, HEAD 3575d43)
- **Commits auditados:** a1a9221 (servidor Bloque B), 9823993 (T3940 política y bump legal), dfe0ffc (compilación v47), c548acf (bitácora)
- **Alcance:** migraciones nuevas SQLite 0082/0083 y PG 0078/0079; repositorios PG, SQLite y memoria; casos de uso de baja, reinicio de cuota, autenticación y barrido; política `privacy-content.ts` y metadatos legales.
- **Restricciones respetadas:** no se editó src, tests, specs ni contenido legal; no hubo commit ni push; único archivo escrito: esta acta.

## 1. Veredicto en lenguaje llano

- **Baja y `users.id`: PASS.** Tras la baja, ninguna fila nueva de 024 conserva `users.id` en `target_ref`, y el historial de cuotas queda anonimizado en la misma transacción que el borrado de la cuenta.
- **`last_active_at`: PASS con observaciones.** Vive solo en la fila `users`, se borra con la cuenta y solo lo leen `/admin` con rol SUPER_ADMIN u OPERATOR. La ventana de escritura es más estricta que la pedida (ver BAJA-1).
- **Política y legal: NO PASA.** Hay un bump de versión legal sin autorización de Neo (ALTA-1) y la política describe una cookie que todavía no existe (ALTA-2). Ambos bloquean el cierre de T3940 y T3808.

## 2. Verificación de la prueba "ninguna fila nueva conserva users.id o dato personal"

| Tabla / campo | Dónde se escribe | Tras la baja | Resultado |
|---|---|---|---|
| `admin_quota_reset_log.target_ref` | `ResetUserQuotaUseCase` (`admin-users-use-cases.ts`, insert con `targetRef: account.id`) | `UPDATE ... SET target_ref = NULL` en `eraseAccountInTransaction` (`account-use-cases.ts:428`), antes de `users.delete` (`:431`) y en la misma transacción | PASS |
| `admin_quota_reset_log.actor_ref` | `actorRef: actor.adminId` | No se anonimiza. `adminId` es el de `admin_identities` (`admin-access.ts`, `admin-use-cases.ts:145`, id propio), no `users.id` | PASS con INFO-1 |
| `admin_quota_reset_log.feature/reset_at/value_*` | misma inserción | Sin datos personales | PASS |
| `admin_quota_reset_log.purge_after` | `purgeAfterOf(now)` = `reset_at` + 36 meses | Nunca se amplía por la baja; purga en `purgeUserExistenceTrace` (`user-existence-trace-maintenance.ts:9-12`) | PASS |
| `users.last_active_at` | `UPDATE` condicional (`sqlite-admin-users-024.ts`, `postgres-admin-users-024.ts`) | Columna de `users`, se borra con `users.delete` | PASS |
| Auditoría `admin_audit_entries` (nueva acción) | `auditUserAction` con `objectRef` = seudónimo HMAC | Sin `users.id` ni username | PASS (ver INFO-2) |
| `user_existence_trace` (D23-05, **no nuevo en 024**) | `recordDeletion` en `eraseAccountInTransaction` | Conserva `username`, fechas y motivo durante 36 meses | Aceptado por D23-05 (INFO-3) |

Pruebas dirigidas ejecutadas en el worktree (solo lectura): `tests/integration/api/t3936-gestion-usuarios-bloque-b-024.api.spec.ts` (17), `tests/unit/t3933-ultima-actividad-dominio-024.spec.ts` (3) y `tests/unit/t3935-aislamiento-ultima-actividad-024.spec.ts` (6). **26/26 verdes.** La prueba de `target_ref NULL` (`t3936` líneas 122-141) comprueba filas concretas; no hay una aserción genérica que recorra toda la tabla buscando `users.id`. Esto es una brecha de cobertura, no un fallo (MEDIA-3).

## 3. Migraciones

- **Numeración:** PG 0078 y 0079 siguen a 0077; SQLite 0082 y 0083 siguen a 0081. Sin colisiones.
- **Aditivas:** sí. `ALTER TABLE users ADD COLUMN last_active_at TEXT NULL` y `CREATE TABLE` sin FK a `users`, así que la baja no queda bloqueada por una clave foránea.
- **Paridad:** PG y SQLite coinciden en columnas, índices y `purge_after`. SQLite usa `STRICT`; PG no lo necesita.
- **Límite de la prueba:** el repositorio PG está marcado "NO VERIFICADO EN VIVO" (cabecera de `postgres-admin-users-024.ts`). Lo cubre solo `TEST_DATABASE_URL`. Sin ejecución en PG real no puedo afirmar paridad en el `touch` atómico (ver BAJA-1).

## 4. Escritura de `last_active_at`

- **Regla de hora:** la ventana es móvil de 60 minutos (`hourCutoff = now - 1 h`, `src/domain/admin/user-activity.ts:26`), no el límite de la hora UTC que pide REQ-USR24-007 y T3933. Es más estricta, así que no filtra datos; pero difiere de la especificación (BAJA-1).
- **Regla de día civil:** `bogotaDayStart` calcula medianoche de Bogotá con offset fijo -5 h. Correcto: Bogotá no tiene horario de verano.
- **Atomicidad:** en PG, un único `UPDATE ... WHERE` con CTE (`postgres-admin-users-024.ts`). En SQLite, la lectura y la escritura van en dos sentencias dentro de `BEGIN IMMEDIATE`. Ambas son seguras.
- **Best-effort:** `recordUserActivity` (`auth-use-cases.ts:254`) traga el error sin registrar datos personales. Aceptable.
- **Exposición:** `lastActiveAt` solo aparece en `ListAdminUsers` y `GetAdminUser` cuando hay actor con `canSeeActivity` (SUPER_ADMIN y OPERATOR). Las rutas pasan `actor(request)`. No se encontró ninguna otra vista, API de usuario ni texto legal que lo exponga. El resto de coincidencias de `last_active` (`absence-dispute-use-cases.ts:7`) es `sessions.last_activity_at`, un concepto anterior y distinto.

## 5. Hallazgos

### ALTA-1 — Bump de versión legal a 0.3.0 sin autorización de Neo (pedido por la tarea)

- **Dónde:** `src/domain/legal/legal-documents.ts:25` (terms `0.3.0`) y `:34` (privacy `0.3.0`); jurisdicción `República de Colombia` en `:28` y `:37`. No existe un directorio `legal/` en la raíz; el contenido vive en `src/domain/legal/` y `src/presentation/web/content/legal/`.
- **Commit:** 9823993 (keymaker). T3940 en `tasks.md` está `[ ]` y T3808 (validación legal de Neo) sigue `[ ]`.
- **Problemas concretos:**
  1. El bump de **terms** no figura en la orden de T3940, que solo pide subir `privacy`. Además, el texto de terms no cambió (el commit solo toca `privacy-content.ts`).
  2. Contradicción interna: el comentario del bloque privacy dice "`terms` conserva 0.2.0", pero el código fija terms en 0.3.0.
  3. `TERMS_VERSION` (`src/domain/auth/terms-acceptance.ts:17`) y `ADULT_NOTICE_VERSION` (`src/domain/auth/adult-declaration.ts:15`) derivan de `terms.version`. Las aceptaciones nuevas quedan selladas con 0.3.0 sobre un texto de términos idéntico al de 0.2.0. No encontré lógica de re-consentimiento que compare versiones, así que las cuentas existentes siguen con 0.2.0 sin que nadie les pida aceptar de nuevo.
  4. `validationStatus` sigue en `PENDING_LEGAL_VALIDATION`, pero `updatedAt` y `owner` siguen con placeholders y el texto nunca fue validado.
- **Riesgo:** registro de consentimiento con versión que no corresponde al texto aceptado, y un bump legal que no pasó por Neo (decisión de nivel 2 según CLAUDE.md §7).
- **Recomendación:** revertir el bump de terms y dejar privacy en 0.3.0 solo si Neo lo autoriza explícitamente, o mantener todo el paquete en 0.2.0 hasta que T3808 quede firmada. No cerrar T3940 ni T3808 sin esa firma. Escalar a **TO: Neo (Andrés Vallejo — Level 2)**.

### ALTA-2 — La política declara una cookie que aún no existe

- **Dónde:** `src/presentation/web/content/legal/privacy-content.ts:209`: «Estado de tu solicitud de registro: una cookie técnica… dura hasta 14 días, se borra al iniciar sesión…».
- **Hechos:** el ticket D24-09 = B no está implementado. T3952 (migración `registration_tickets` y emisión de cookie), T3953 (`GET /auth/registration-status`), T3954 y T3955 siguen `[ ]`. No hay ruta `registration-status` en `src` (fuera de `generated`), y `auth.routes.ts` no emite ninguna cookie de ese tipo.
- **Riesgo:** la política publica una cookie, su duración y su borrado antes de que existan. Es una divulgación inexacta con versión legal nueva.
- **Recomendación:** retirar la entrada de cookie de `privacy-content.ts` hasta que T3952 esté hecha y verificada, o dejarla marcada como pendiente sin publicarla. Repetir la verificación de duración y borrado al cerrar T3952-T3955 (T3960 de `/rama` ya lo prevé).

### MEDIA-1 — La frase de finalidad puede subdeclarar el dato

- **Dónde:** `privacy-content.ts:63` («…medir su uso con cifras agregadas que no identifican a nadie») y `:72` («…y medir el uso agregado del servicio»).
- **Hecho:** los contadores de activos sí son agregados. Pero `users.last_active_at` es una marca **por cuenta** que se guarda mientras la cuenta vive y que ven SUPER_ADMIN y OPERATOR en la lista de usuarios. La frase no dice que el dato está ligado a la cuenta ni que lo ven los administradores.
- **Matiz:** D24-15 aprobó la frase genérica "sin nombrar el campo" (spec.md:70). No la bloqueo, pero la afirmación "cifras que no identifican a nadie" describe solo la mitad del tratamiento.
- **Recomendación:** que Neo y la revisión legal (T3808) confirmen que la frase aprobada cubre el dato por cuenta visible a administradores. Si no lo cubre, usar una redacción que lo diga sin nombrar el campo.

### MEDIA-2 — Discrepancia entre REQ-USR24-009 / T3937 y el bloqueo 409 de 023

- **Dónde:** `admin-user-deactivation-use-case.ts:52-59` y `account-use-cases.ts:343` lanzan `ERR-ACCOUNT-OWNS-SHARED-HOUSEHOLD` o `ERR-ACCOUNT-OWNS-SHARED-PETS` cuando la cuenta bloquea un hogar o mascotas compartidas.
- **Hecho:** REQ-USR24-009 dice que "la cuenta y sus datos se eliminan, incluso si la persona había sido aceptada", y T3937 pide la prueba "baja de un usuario que comparte hogar y mascota: los demás miembros conservan todo". El código aplica la decisión de 023 (409, sin cascada ni transferencia). Ninguna de las dos formulaciones coincide con el comportamiento real para un titular que bloquea.
- **Recomendación:** antes de escribir la prueba de T3937, que Neo confirme si el 409 se mantiene (y se corrige REQ-USR24-009) o si la baja debe proceder. No la cierro sin esa decisión.

### MEDIA-3 — Brecha en la prueba estática de "ningún users.id en la tabla"

- **Dónde:** `tests/integration/api/t3936-gestion-usuarios-bloque-b-024.api.spec.ts:122-141` comprueba filas concretas. No recorre todas las tablas nuevas buscando `users.id`.
- **Recomendación:** añadir (en el bloque de T3937, no en este cambio) una aserción que recorra `admin_quota_reset_log` tras la baja y compruebe que ninguna columna contiene el id eliminado.

### BAJA-1 — Ventana de escritura móvil frente a hora UTC

- **Dónde:** `src/domain/admin/user-activity.ts:26`, `hourCutoff: now - 60 min`.
- **Hecho:** REQ-USR24-007 y T3933 piden "una escritura por hora UTC". La ventana móvil es más estricta: a lo sumo una escritura cada 60 minutos, y puede retrasar la siguiente hasta 61 minutos. No filtra datos. Recomendación: documentar la diferencia en T3933 o ajustar la regla si Neo prefiere el límite horario exacto.

### INFO-1 — `actor_ref` no es `users.id`, pero se conserva tras la baja del titular

- `actor_ref` es `admin_identities.admin_id` (`admin-access.ts:22`). Sirve a la decisión de conservar el actor. Confirmar que ningún administrador tiene `admin_id` igual a un `users.id` (los ids se generan en distintas tablas; no encontré colisión posible). Si un administrador fuera también usuario y se diera de baja, su `admin_id` seguiría en las filas de otros usuarios, pero no como `users.id`.
- La reinicialización global de cuota de SUPER_ADMIN (`admin-administrators-quota-reset-use-cases.ts`) no escribe en `admin_quota_reset_log`. Es coherente con la spec (historial por usuario), pero conviene confirmarlo.

### INFO-2 — Auditoría con pseudónimo HMAC

- `auditUserAction` usa `objectRef` = HMAC de `users.id` (`admin-user-deactivation-use-case.ts:42`). Es seudónimo y no contiene `users.id` en claro. Sin hallazgo.

### INFO-3 — Traza D23-05 conserva username y motivo

- `user_existence_trace` (no nuevo en 024) guarda `username`, fechas y `reason` durante 36 meses. D23-05 lo aprobó; lo dejo constancia para que T3937 no lo cuente como fila nueva de 024.

## 6. Qué no pude verificar

- Paridad real con PostgreSQL (`TEST_DATABASE_URL` no disponible en esta sesión).
- Que el barrido de `purgeUserExistenceTrace` esté programado en producción.
- Re-consentimiento de versiones legales (no encontré lógica; no investigué más allá de `terms-acceptance.ts` y `adult-declaration.ts`).

## 7. Decisión de Neo pendiente (escalar)

1. ALTA-1: revertir o autorizar el bump legal 0.3.0 y la jurisdicción (Neo, nivel 2; T3808).
2. ALTA-2: retirar o marcar pendiente la cookie de estado de solicitud hasta T3952.
3. MEDIA-1: confirmar que la frase de finalidad cubre `last_active_at` por cuenta visible a administradores.
4. MEDIA-2: 409 de 023 frente a REQ-USR24-009 antes de escribir la prueba de T3937.

Sin registro en `claude/log-rama.md` ni en el bus central, por restricción explícita de la tarea (solo esta acta).
