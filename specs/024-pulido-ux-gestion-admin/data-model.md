# Data Model — Feature 024

Migraciones **aditivas** por motor; sin cambios destructivos. Todo propuesto (`DRAFT`) hasta la firma de Neo; decisiones de Neo del 2026-12-14 aplicadas [DECISION-NEO-2026-12-14]. Numeración: la 023 cerró en **PG `0077`** y **SQLite `0081`** (desde 023 la numeración de SQLite va 4 por delante de la de PostgreSQL; cada par se documenta en el encabezado «Equivale a la NNNN de …» y en `schema-parity.spec.ts`). Los números siguientes son orientativos: `/keymaker` los confirma al crear cada archivo.

| Tabla / columna | Bloque | Condición | PG | SQLite | Marca |
|---|---|---|---|---|---|
| `admin_quota_reset_log` | B (#179) | siempre | `0078` | `0082` | **[RAMA]** (anonimizado en la baja) |
| `users.last_active_at` | B (#179), M | siempre | `0079` | `0083` | **[RAMA]** |
| `usage_daily_counters` | M (#181) | siempre | `0080` | `0084` | **[RAMA]** (agregados) |
| ~~`registration_tickets`~~ | C (#193) | D24-09 = B, **variante sin tabla** (retirada) [ENMIENDA-BLOQUE-C-024] | sin tabla | sin tabla | **[TRINITY]** (cookie firmada) |
| `registration_summary_state` | F (#188) | D24-12 = A (decidida); no existe aún en `src` (Bloque F sin implementar), se conserva | `0081` | `0085` | — |
| Clave de catálogo `email.cost_micro_usd_per_email` | N (#182) | D24-07 | sin tabla | sin tabla | — |

Sin tablas ni migraciones para: Bloques A, D, E, G, H, I, J, K, L, N (salvo la clave) ni para la consolidación de secretos (O), que no cambia el esquema. **Retirados por decisión de Neo**: `email_blocklist` (D24-04 = A, no se bloquea el correo) y el estado `PENDING_EMAIL` (D24-08 = A). Los números `0081`/`0085` pasan a `registration_summary_state` [ENMIENDA-BLOQUE-C-024] al retirarse `registration_tickets`; no hay migración ni purga del ticket de registro.

## `admin_quota_reset_log` (B, REQ-USR24-003, D24-02)
Una fila por reinicio de cuota **exitoso**, escrita en la misma unidad de trabajo que `resetUserQuota`.
- `id` (clave), `target_ref` (referencia opaca del usuario afectado; **anulable**: `users.id` mientras la cuenta vive y `NULL` tras la baja), `actor_ref` (referencia opaca del administrador), `feature` (enum cerrado igual al de `resetUserQuota` en admin-users 0.1.x: `SCENES`, `ASSISTANT`, `SUGGESTIONS`), `reset_at` (UTC), `value_before` (entero ≥ 0), `value_after` (entero ≥ 0), `purge_after` (UTC; `reset_at` + 36 meses).
- **Sin** correo, nombre de usuario, texto libre ni IP. Índice `(target_ref, reset_at DESC)`.
- Retención: 36 meses desde `reset_at` (`purge_after`; nunca se amplía por la baja), purga con el barrido existente. **Al dar de baja al usuario, la misma transacción de la baja anonimiza sus filas** (`target_ref` = NULL; se conservan `feature`, `reset_at`, `value_before`, `value_after` y `actor_ref`), decisión de Neo [DECISION-NEO-2026-12-14] (dictamen A-1/A-2 de `/rama`); tras la baja ninguna fila contiene `users.id` ni dato personal (prueba en T3931/T3936). No se eliminan en cascada, no cuelgan del hogar ni de las mascotas (REQ-USR24-009). Pierde sentido consultarlas por usuario tras la baja: `GET .../quota-resets` de un usuario dado de baja devuelve lista vacía.
- Dato sobre una persona: **[RAMA]** confirmó finalidad y retención; el respaldo descargable no lo incluye (solo exporta mascotas, `backup-use-cases.ts:3`); esa brecha previa a 024 es `DEUDA-024-RESPALDO-CUENTA` (feature propia, sin implementar).

## `users.last_active_at` (B, M, REQ-USR24-007, D24-16)
- `TEXT NULL` UTC (SQLite) / `TIMESTAMPTZ NULL` (PG), **sin relleno** de las cuentas existentes (EDGE-024-005: «Sin dato»).
- Escritura **condicional y atómica** (D24-16): `UPDATE users SET last_active_at = :now WHERE id = :id AND (last_active_at IS NULL OR last_active_at < :now - 1 h OR día civil `America/Bogota` de `last_active_at` <> día civil de :now)`, que devuelve el valor anterior (mecanismo por motor a confirmar por `/keymaker`). Conciliación: como máximo **una escritura por hora UTC** por usuario, más una adicional **solo al cambiar el día civil de Bogotá** (a lo sumo una al día), con precisión de minuto, best-effort, desde la validación de sesión.
- **Visible solo** en `AdminUserSummary.lastActiveAt` (`/admin`) y solo para `SUPER_ADMIN` y `OPERATOR` (nunca usuario ni `SUPPORT`). **Prohibido** en cualquier DTO, vista, correo, respaldo, log o texto legal dirigido al usuario (INV-024-002). Se purga con la cuenta (columna de `users`).
- Uso derivado permitido: al ganar la escritura condicional y cambiar el día (o el mes) civil de Bogotá se incrementa `ACTIVE_USERS_DAILY` (o `ACTIVE_USERS_MONTHLY`) en `usage_daily_counters`; ya no hay cálculo en lote desde la columna (dictamen `/rama` A-4). Solo números.

## `usage_daily_counters` (M, REQ-EST24-001)
- `day` (fecha civil en `America/Bogota`), `metric` (enum cerrado, ver abajo), `total` (entero ≥ 0). Clave primaria `(day, metric)`. Sin columnas de persona.
- Métricas (D24-06): `LOGINS`, `EMAILS_TRANSACTIONAL`, `EMAILS_NOTIFICATION`, `EMAILS_LIST`, `SCENES_GENERATED`, `ASSISTANT_QUERIES_OWNER`, `ASSISTANT_QUERIES_VET`, `LINKS_VET`, `LINKS_CARE`, `LINKS_QR`, `PETS_CREATED`, `HOUSEHOLDS_CREATED`, `CARE_ACTIONS`, `ACTIVE_USERS_DAILY`, `ACTIVE_USERS_MONTHLY`.
- Los escaneos de QR (`QR_SCANS`) quedan fuera del MVP (backlog, decisión de Neo). Visible para `SUPER_ADMIN` y `OPERATOR`. Retención 24 meses, purga con el barrido. Incremento por `UPSERT`. Paridad PG/SQLite.

## Ticket de registro — cookie firmada, sin tabla (C, #193, D24-09 = B, variante sin tabla) [ENMIENDA-BLOQUE-C-024]
Sin tabla, sin migración, sin `consumed_at`, sin hash almacenado, sin purga (nada que purgar en base de datos). Implementado por `/keymaker` en `src/infrastructure/http/registration-ticket.ts`.
- **Cookie** `argos_reg_ticket`: `HttpOnly; Secure; SameSite=Strict; Path=/api/auth/registration-status`, vigencia 14 días. Valor `v1.<userId>.<exp>.<HMAC>` (`exp` en segundos; HMAC-SHA256 base64url). Se emite en el 201 del registro (nunca en el 409 `EMAIL-IN-USE`) y se borra con `Set-Cookie` de `Max-Age=0` en el inicio de sesión con éxito y en el 404.
- **Estado**: se lee de `users` (`PENDING`/`APPROVED`/`REJECTED`) y de `sessions` (`findLastActivityOfUser`). **Regla de sesión**: si el usuario tiene una sesión con actividad >= instante de emisión (`exp` - 14 días), el estado responde 404 (el ticket quedó consumido de hecho por el inicio de sesión). El 404 es idéntico byte a byte para ausente, inválido, vencido o consumido; el `GET` es idempotente.
- **Clave de firma (INTERINA)**: HKDF-SHA256 (salt `argos-registration-ticket`, `info = argos|v1|registration-ticket`, 32 bytes) desde `deps.auditHmacSecret` (`ARGOS_AUDIT_HMAC_SECRET`). Provisional hasta el maestro del Bloque O: cuando exista `argos-master-key` se migra a `deriveSecret(master, 'registration-ticket', 1)` con doble verificación gradual (tarea en T4171/T4172/T4173). Sin secreto nuevo.
- **Riesgo aceptado (límite de la regla de sesión)**: si la purga de sesiones borra la sesión del usuario aprobado antes de que venza la cookie (hasta 14 días), el ticket volvería a validar y mostraría «aprobada» una vez más; solo revela el estado de la propia solicitud al portador de la cookie (sin sesión ni datos), y se borra en el siguiente 404 o inicio de sesión. Aceptado por D24-09 = B; ver EDGE-024-038.

## `registration_summary_state` (F, D24-12 = A)
- Una fila: `next_due_at` (UTC, NULL si no hay solicitudes pendientes de aviso), `pending_count`. El barrido existente la revisa al vencer `min_interval_minutes` y reserva el envío mediante UPDATE condicional atómico sobre esa misma fila de estado (`registration_summary_state`): `UPDATE ... SET next_due_at=<siguiente> WHERE next_due_at=$1` con `$1` = el `next_due_at` leído; gana quien obtiene `rowCount`/`changes` = 1 y los demás no envían. No se reserva en `notification_email_dispatch`.

## Contratos y compilación
Los contratos de `contracts/openapi/` describen las rutas y DTO anteriores; `error-catalog.json` añade los códigos nuevos. `compile-contracts.sh --feature 024` los compila hacia `src/generated/` solo tras la firma de Neo (T3908).
