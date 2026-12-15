# Veredicto /lock — Bloque B r2 (T3938), 024 — 2026-12-14

Worktree: /Users/andresvalejo/argos-wt-024 (rama 024-pulido-ux-gestion-admin, HEAD 421f0de).
Alcance: baja administrativa forzada con transferencia (`src/application/use-cases/admin-user-deactivation-use-case.ts`), cascada compartida (`account-use-cases.ts` `eraseAccountInTransaction`), guarda del último SUPER_ADMIN, serialización PG/SQLite.
Restricciones respetadas: no se editó `src/`, `tests/` ni specs; no commit ni push; solo este acta.

## Verificación de serialización (lo que SÍ está bien)

- PG: `runInTransaction` ejecuta siempre `SELECT pg_advisory_xact_lock(K)` antes de `work` (`src/infrastructure/persistence/postgres/postgres-unit-of-work.ts:99`, `runInTransaction` en línea 58-59). Es un candado global de escritores, por transacción, no solo de la guarda.
- PG `lockForGuard` = `SELECT admin_id FROM admin_delegates WHERE status IN ('INVITED','ACTIVE') ORDER BY admin_id FOR UPDATE` (`src/infrastructure/persistence/postgres/postgres-admin-repositories.ts:375-377`). Es correcto pero redundante con el advisory lock. No protege filas que aún no existen (fantasma): lo cubre el advisory lock.
- SQLite: `runInTransaction` encola en proceso (`sqlite-unit-of-work.ts:35-38`) y `execute` abre `BEGIN IMMEDIATE` (`sqlite-unit-of-work.ts:125`). `lockForGuard` es no-op (`sqlite-admin-repositories.ts:419`), correcto porque el escritor único ya serializa. El camino de la baja admin está dentro de `runOwnershipTransaction` → `runInTransaction` → `BEGIN IMMEDIATE`: cubierto.
- Memoria: `lockForGuard` no-op, cola serial. Correcto para tests.
- Orden de bloqueos: advisory → fila de usuario (`findByIdForUpdate`, `postgres-repositories.ts:177`) → delegados FOR UPDATE → mascotas (`applyLeave`). Todos los escritores pasan por el advisory lock, así que no hay interbloqueo entre transacciones de escritura.

## Hallazgos

### H-1 (MEDIA) La guarda modela la baja de un SUPER como si quitara su fila de delegado, pero la baja nunca toca `admin_delegates`
- Evidencia: `admin-user-deactivation-use-case.ts:56` (`remaining = superEmails - emails`) asume que la persona deja de ser SUPER. `eraseAccountInTransaction` (`account-use-cases.ts`, cascada completa) no referencia `adminDelegates` ni `admin_delegates` (grep: 0 coincidencias en `account-use-cases.ts` y `account-google-deletion-use-cases.ts`). La fila del delegado queda `ACTIVE`/`SUPER_ADMIN`.
- Consecuencia: tras la baja hay un SUPER_ADMIN sin cuenta de usuario que sigue contando en el tope y en la guarda. Escenario reproducible (con raíz `r`, delegados `D1(d1)` y `D2(d2)` ACTIVE SUPER): D1 da de baja la cuenta U2 (users.email = d2) y, a la vez, D2 da de baja U1 (users.email = d1). Las dos transacciones se serializan, ambas pasan (`remaining` = {r,d1} y {r,d2}) y terminan con U1 y U2 borradas, pero D1 y D2 siguen `ACTIVE` en `admin_delegates`. Ningún cero en datos, pero la guarda razona sobre un estado que no existe.
- Mitigación determinista (decisión de Neo, no técnica): o bien la baja de una cuenta con correo de delegado SUPER ACTIVO marca ese delegado `DISABLED` en la MISMA transacción (y entonces la resta de la guarda es correcta), o bien deja de restar sus correos. Hoy el test T3942 (`t3936...api.spec.ts:234`) solo comprueba que la baja "procede", no el estado del delegado.

### H-2 (MEDIA) Autobaja detectada solo por correo; la comparación por id no sirve
- Evidencia: `admin-user-deactivation-use-case.ts:47` compara `actor.adminId === account.id`. Son espacios de id distintos (`admin_delegates`/`admin_identities` vs `users`): en la práctica nunca coincide. La única defensa es `:49` (`emails.has(actorIdentity.email)`).
- EDGE-024-026-A (reproducible): raíz `r` entra con Google como `r`; la misma persona tiene una cuenta de usuario con `users.email = o` (distinto) y sin identidad Google con `r`. El admin da de baja esa cuenta: `emails = {o}`, no hay coincidencia con `r`, `targetIsSuper` = false, la baja pasa. Resultado: el actor se da de baja a sí mismo por la vía admin, que la regla "sin autoafectación" (EDGE-024-026) prohíbe.
- Mitigación: comparar por `provider_subject` (sub de Google del actor frente a `auth_identities.provider_subject` de la cuenta), no solo por correo. Mantener el correo como comprobación adicional.

### H-3 (MEDIA/BAJA) Mapeo admin↔usuario por correo: normalización insuficiente y colisiones entre tablas
- Normalización: solo `trim().toLowerCase()` (`:45`, `:49`, `:54`). Los alias de Gmail (puntos, `+etiqueta`) no se normalizan.
  - EDGE-024-026-B (reproducible): raíz `andresv@gmail.com` (lista `ARGOS_ADMIN_EMAILS`); cuenta de usuario con `users.email = andres.v@gmail.com`. La guarda no ve la coincidencia; el correo canónico de la identidad admin no se resta; la baja pasa. Si la cuenta es de la misma persona que el SUPER, se le da de baja su cuenta de usuario sin el 409 (la raíz sigue existiendo, así que no hay cero, pero viola la intención).
- Colisión entre tablas: `users.email` tiene índice único `lower(email)` (`postgres/migrations/0058_email_unico_023.sql:15`; SQLite `0062_email_unico_023.sql`) y `auth_identities.email` tiene el suyo (`0058...:13`). Son índices separados, así que el correo X puede ser `users.email` de la cuenta A y `auth_identities.email` de la cuenta B a la vez.
  - EDGE-024-026-C: si X es un delegado SUPER ACTIVO, la cuenta A (que no es el SUPER) queda marcada como objetivo SUPER: falso positivo (409 `ERR-USR24-LAST-SUPER-ADMIN` cuando no hay otro SUPER, o resta de X de la lista). Hoy el veredicto es conservador, no permisivo, pero es incorrecto.
- Mitigación: resolver el SUPER por `provider_subject`/`admin_identities` y no por comparación de correos; si se mantiene el correo, normalizar alias Gmail solo para comparar y tratar las colisiones A/B como 409 explícito.

### H-4 (BAJA) `list(1000)` trunca la lista de delegados en la guarda
- `admin-user-deactivation-use-case.ts:52`: si hubiera más de 1000 filas en `admin_delegates`, la guarda no vería SUPER más allá del corte. Hoy el tope de delegados (`checkSlot`) es muy inferior. Riesgo nulo con la configuración actual; anotar para cuando el tope crezca.

### H-5 (BAJA) Duración de la transacción forzada bajo el advisory lock
- `postgres-unit-of-work.ts` fija `statement_timeout` 10 s e `idle_in_transaction_session_timeout` 15 s. La baja forzada hace bucles N+1 sobre mascotas y hogares (`account-use-cases.ts`, bloque forced) dentro de una única transacción que retiene el advisory lock global. Una cuenta con muchas mascotas puede superar el timeout: rollback limpio (fallo seguro), pero bloquea a todos los escritores mientras tanto. Medir con cuenta grande antes del cierre.

### H-6 (BAJA, no reproducido) Asignación de mascota ajena dentro de un hogar en cascada
- `account-use-cases.ts` lanza `ERR-INTERNAL-UNEXPECTED` si una asignación de mascota ajena cae en un hogar en cascada. `household-use-cases.ts:411` elimina asignaciones al salir del hogar, así que es probablemente inalcanzable. No lo he reproducido; dejarlo como comprobación de integración.

## Casos pedidos: verdicto por caso

1. Dos bajas simultáneas: serializadas (advisory PG / BEGIN IMMEDIATE SQLite). Sin entrelazado entre la lectura de la guarda y el borrado. Ver H-1 para el efecto sobre la intención.
2. Dos SUPER que se dan de baja mutuamente: pasan ambas por la serialización; no queda cero en datos porque la baja no quita filas de delegado (H-1). Si la raíz está en `ARGOS_ADMIN_EMAILS` (siempre, según la configuración actual), el cero no es alcanzable por esta vía.
3. Transferencia a un miembro que se da de baja a la vez: sin ventana, porque la lectura de membresías ocurre dentro de la transacción serializada y `chooseHouseholdSuccessor` solo elige `status === 'ACTIVE'` (`src/domain/account/account-deletion-guards.ts:70-90`). Sin hallazgo.
4. Cambio de rol del sucesor durante la transacción: mismo argumento que (3); la prioridad ADMIN se evalúa con el snapshot de la transacción. Sin hallazgo.
5. Hogar con un único miembro ACTIVE que es el propio dado de baja: entra en `plan.cascadeHouseholdIds`; el sucesor es null y las mascotas se borran como en 023. Cubierto por T3936 (línea 213). Sin hallazgo.
6. Mascota con dos co-propietarios ACTIVE: `chooseSuccessor` (`src/domain/pet/co-ownership.ts:186-196`) excluye al que sale y elige el de `joined_at` menor (empate por `user_id`). Con dos ACTIVE hay sucesor, así que el caso "sin sucesor" es inalcanzable en ese escenario; la mascota pasa al primero y el otro sigue co-propietario. Sin hallazgo.
7. Mapeo por correo: ver H-2 y H-3.
8. Verificación de `lockForGuard` en PG y `BEGIN IMMEDIATE` en SQLite: confirmado (ver sección de verificación). El lock de la guarda es redundante con el advisory lock, pero correcto.

## Cobertura de pruebas

- No hay ninguna prueba concurrente de la baja forzada. T3936 solo es secuencial (`tests/integration/api/t3936-gestion-usuarios-bloque-b-024.api.spec.ts:243`, "dos bajas del mismo usuario", sin entrelazado).
- No hay prueba de autobaja por correo distinto, ni de alias Gmail, ni de colisión de correo entre `users` y `auth_identities`.

## Mitigaciones deterministas propuestas (para /architect y /seraph; no editado aquí)

- M-1 (H-1): decidir con Neo si la baja de una persona SUPER desactiva su delegado en la misma transacción. Si sí, añadir el `DISABLED` y probarlo; si no, retirar la resta de correos de la guarda.
- M-2 (H-2): añadir comprobación por `provider_subject` del actor frente a la cuenta objetivo; test: raíz con Google `r` y cuenta de usuario con correo distinto -> 409.
- M-3 (H-3): comparar SUPER por identidad, no por correo; test de alias Gmail y de colisión `users`/`auth_identities`.
- M-4 (tests): prueba de dos bajas concurrentes (PG y SQLite) con barrera (fault injection) para el escenario D1/D2 de H-1.

## Hallazgos a Neo (decisión de nivel 2)

- H-1 es una decisión de producto: ¿la baja de la cuenta de una persona SUPER debe también retirar su rol de delegado? Mientras no se decida, el sistema queda con SUPER activos sin cuenta.

RESUMEN: sin cero SUPER alcanzable por la baja de usuario (serialización correcta en PG y SQLite). Hallazgos de modelo (H-1), autobaja por correo (H-2) y mapeo por correo (H-3) son MEDIA; el resto BAJA o no reproducido.
