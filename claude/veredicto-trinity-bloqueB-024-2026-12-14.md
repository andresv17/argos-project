# Veredicto Trinity — Bloque B (#179), feature 024 — 2026-12-14
Worktree argos-wt-024, HEAD 3575d43. Revisión estática (sin ejecutar tests ni el servidor).

## Hallazgos
- **MEDIA-1 — Falta limitador 429 en los GET nuevos.** `src/infrastructure/http/routes/admin-users.routes.ts:45-47`: `quota-resets` usa solo `gate(false)` (sesión), sin `limiter.consume`. El contrato `admin-users-0.2.0.openapi.yaml` (listUserQuotaResets) declara `429 ERR-RATE-LIMITED` con `Retry-After`, y ningún código lo emite (divergencia contrato/código). Mitigantes: exige sesión admin, rol OPERATIONS, páginas de máximo 50 y solo lectura. Lista y detalle (líneas 41-44) tampoco tienen limitador, por diseño previo (023). Remediación: o bien añadir un scope de lectura (p. ej. `USER_QUOTA_RESETS_READ`, con límite holgado) en `admin-governance-rate-limit.ts:15-22` y usarlo en la ruta; o bien quitar el 429 del contrato (cambio de contrato, nivel Neo).
- **BAJA-1 — Respuesta distinta para usuario inexistente y para uno no ACTIVE.** `admin-users-use-cases.ts:371-373`: ref válido y desconocido da 404, y uno INACTIVE da 200 con lista vacía. Eso confirma la existencia de la traza de una cuenta dada de baja. Solo lo ve un admin OPERATIONS que ya ve el estado en `getAdminUser`, así que no agrega información. No hace falta acción.
- **BAJA-2 — La lectura de `lastActiveAt` y del historial no deja traza de auditoría.** Es lectura admin de datos de actividad personal. Se pide decisión de política (Rama/Neo); no es una brecha de código.
- **INFO-1 — Sin hallazgos CRIT/ALTA.**

## Verificado (OK)
- **Autorización por rol.** `admin-role-registry.ts:119` fija `quota-resets` en OPERATIONS (SUPER_ADMIN y OPERATOR). SUPPORT recibe 403 en la puerta única. Hay defensa en profundidad en `admin-users-use-cases.ts:366`, con `canSeeActivity`, que repite el 403 (ERR-ADM11-ROLE-NOT-AUTHORIZED). Los roles se comparan por igualdad exacta.
- **Sin sesión.** `gate()` devuelve `uniformNotFound` (404 uniforme) antes de leer parámetros, de modo que el 404 no distingue ruta de sesión.
- **IDOR / enumeración por userRef.** `requireRef` valida UUID y devuelve el mismo `ERR-USR23-NOT-FOUND` para ref mal formada o desconocida. La consulta filtra por `target_ref = ref` con la ref ya validada. No hay una dimensión de tenant: los roles admin son globales por diseño.
- **lastActiveAt.** Se calcula solo si `canSeeActivity(actor)` (`admin-users-use-cases.ts:161,178`). Solo se lee desde el contexto `/admin`: grep en `src/presentation` y `src/infrastructure/http` no encuentra otro uso que la ruta admin (INV-024-001..003 cumplidos). No hay endpoint de portal ni `toSessionView` que lo incluya. No se expone `last_active_at` al usuario (INV-024-002).
- **Cursor y limit.** `limit` solo acepta `^\d{1,3}$` entre 1 y 50, y rechaza arrays y otros tipos (422). El cursor exige base64url de máximo 256 caracteres, formato `ISO|id` estricto y re-codificación idéntica (anti-canon). Los cursores anómalos dan 422 y nunca el inicio de la lista. El SQL va parametrizado en SQLite (`sqlite-admin-users-024.ts:23-24`) y Postgres (`postgres-admin-users-024.ts:27-31`), sin interpolación, y `LIMIT` va como parámetro numérico ya validado.
- **Escritura de last_active_at.** `auth-use-cases.ts:249-258,291`: se hace dentro de la misma transacción, con try/catch best-effort y catch sin log (no filtra PII). El UPDATE es condicional, parametrizado y a lo sumo una vez por hora UTC más una al cambiar de día en Bogotá. Solo se escribe en solicitudes no pasivas (`renew !== false`). Nota técnica: dentro de una transacción Postgres, un error de `touch` podría marcar la transacción como abortada y hacer fallar el commit, aunque el catch lo trague. Es un riesgo de disponibilidad y no de confidencialidad; conviene un SAVEPOINT o una prueba de caos (para Oracle/Smith).
- **actorRef en el historial.** Es un id opaco de admin, visible solo para OPERATIONS. Aceptable.
- **Logs.** Sin interpolación de datos personales en los logs nuevos.
- **Semgrep.** `p/typescript` más `p/secrets` sobre los 9 archivos del bloque (use-cases, rutas, registro de roles, repos sqlite/postgres/memory, user-activity y migraciones): 0 hallazgos. En la corrida de comprobación sobre `admin-users-use-cases.ts` se evaluaron 74 reglas con 0 hallazgos.

## No verificado
- No se ejecutó el servidor ni las pruebas dinámicas (403 de SUPPORT, 404 uniforme y 422 de cursor), que se asumen cubiertas por los tests del bloque.
- Las migraciones no se aplicaron a una base real.
- No se revisó el cliente web.
- No se evaluó el comportamiento de la transacción Postgres ante un `touch` fallido (ver nota).
