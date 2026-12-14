# Data Model — Feature 024

Migraciones **aditivas** por motor; sin cambios destructivos. Todo propuesto (`DRAFT`) hasta la firma de Neo. Numeración: la 023 cerró en **PG `0077`** y **SQLite `0081`** (desde 023 la numeración de SQLite va 4 por delante de la de PostgreSQL; cada par se documenta en el encabezado «Equivale a la NNNN de …» y en `schema-parity.spec.ts`). Los números siguientes son orientativos: `/keymaker` los confirma al crear cada archivo.

| Tabla / columna | Bloque | Condición | PG | SQLite | Marca |
|---|---|---|---|---|---|
| `admin_quota_reset_log` | B (#179) | siempre | `0078` | `0082` | **[RAMA]** |
| `users.last_active_at` | B (#179), M | siempre | `0079` | `0083` | **[RAMA]** |
| `usage_daily_counters` | M (#181) | siempre | `0080` | `0084` | **[RAMA]** (agregados) |
| `email_blocklist` | B (#179) | solo D24-04 = B | `0081` | `0085` | **[RAMA]** |
| `registration_tickets` | C (024-02) | solo D24-09 = B | `0082` | `0086` | **[RAMA] [TRINITY]** |
| Estado previo a la cola (`PENDING_EMAIL`) | C (024-03) | solo D24-08 = B | `0083` | `0087` | **[RAMA] [TRINITY]** |
| `registration_summary_state` | F (#188) | D24-12 = A | `0084` | `0088` | — |
| Clave de catálogo `email.cost_micro_usd_per_email` | N (#182) | D24-07 | sin tabla | sin tabla | — |

Sin tablas ni migraciones para: Bloques A, D, E, G, H, I, J, K, L, N (salvo la clave) ni para la consolidación de secretos (O), que no cambia el esquema.

## `admin_quota_reset_log` (B, REQ-USR24-003, D24-02)
Una fila por reinicio de cuota **exitoso**, escrita en la misma unidad de trabajo que `resetUserQuota`.
- `id` (clave), `target_ref` (referencia opaca del usuario afectado: `users.id` si sigue vivo; id de su fila de traza si fue dado de baja), `actor_ref` (referencia opaca del administrador), `feature` (enum cerrado igual al de `resetUserQuota` en admin-users 0.1.x: `SCENES`, `ASSISTANT`, `SUGGESTIONS`), `reset_at` (UTC), `value_before` (entero ≥ 0), `value_after` (entero ≥ 0), `purge_after` (UTC; `reset_at` + 36 meses).
- **Sin** correo, nombre de usuario, texto libre ni IP. Índice `(target_ref, reset_at DESC)`.
- Retención: 36 meses (misma regla que la traza, `INV-023-002`); purga con el barrido existente. Si el usuario es dado de baja, las filas **se conservan** hasta su `purge_after` (el historial sirve a la trazabilidad interna) y no se eliminan en cascada; no cuelgan del hogar ni de las mascotas (REQ-USR24-009).
- Dato sobre una persona: **[RAMA]** confirma finalidad, retención y que no entra al respaldo descargable del titular salvo dictamen (D24-15 aplica por analogía). El respaldo solo exporta mascotas (`backup-use-cases.ts:3`), así que no es el instrumento de acceso a este dato: brecha previa a 024, sin implementar [ENMIENDA-024-A].

## `users.last_active_at` (B, M, REQ-USR24-007, D24-16)
- `TEXT NULL` UTC (SQLite) / `TIMESTAMPTZ NULL` (PG), **sin relleno** de las cuentas existentes (EDGE-024-005: «Sin dato»).
- Se escribe a lo sumo una vez por hora y por usuario, con precisión de minuto, desde la validación de sesión.
- **Visible solo** en `AdminUserSummary.lastActiveAt` (`/admin`). **Prohibido** en cualquier DTO, vista, correo, respaldo, log o texto legal dirigido al usuario (INV-024-002). Se purga con la cuenta (columna de `users`).
- Uso derivado permitido: cálculo diario de «usuarios activos» (M), solo como número.

## `usage_daily_counters` (M, REQ-EST24-001)
- `day` (fecha civil en `America/Bogota`), `metric` (enum cerrado, ver abajo), `total` (entero ≥ 0). Clave primaria `(day, metric)`. Sin columnas de persona.
- Métricas (D24-06): `LOGINS`, `EMAILS_TRANSACTIONAL`, `EMAILS_NOTIFICATION`, `EMAILS_LIST`, `SCENES_GENERATED`, `ASSISTANT_QUERIES_OWNER`, `ASSISTANT_QUERIES_VET`, `LINKS_VET`, `LINKS_CARE`, `LINKS_QR`, `QR_SCANS`, `PETS_CREATED`, `HOUSEHOLDS_CREATED`, `CARE_ACTIONS`, `ACTIVE_USERS_DAILY`, `ACTIVE_USERS_MONTHLY`.
- Retención 24 meses, purga con el barrido. Incremento por `UPSERT`. Paridad PG/SQLite.

## `email_blocklist` (B, solo D24-04 = B, REQ-USR24-005)
- `email_hmac` (HMAC-SHA256 del correo normalizado con clave derivada por HKDF para el propósito `email-blocklist`; **sin correo en claro**), `reason` (solo `ABUSE`), `created_at`, `purge_after` (36 meses). Índice único por `email_hmac`.
- No introduce un secreto nuevo: la clave sale de la consolidación (O) o, mientras tanto, de `ARGOS_SUPPRESSION_HMAC_SECRET` solo si `/trinity` lo autoriza (preferible esperar a O).
- Un correo bloqueado recibe la misma respuesta que un registro normal (EDGE-024-006).

## `registration_tickets` (C, solo D24-09 = B)
- `ticket_hash` (SHA-256 del identificador de 256 bits; **nunca** el identificador), `user_id` (FK a la solicitud), `created_at`, `expires_at` (14 días), `consumed_at` NULL. `consumed_at` se marca al **iniciar sesión con éxito** (el `GET` de estado no consume: es idempotente) y se purga al vencer [ENMIENDA-024-A] (Trinity T24-07).
- La cookie lleva solo el identificador aleatorio, `HttpOnly; Secure; SameSite=Strict; Path=/api/auth/registration-status`; se borra con `Set-Cookie` de `Max-Age=0` en la respuesta de inicio de sesión que consume el ticket y en el 404, que es idéntico byte a byte para ausente, inválido, vencido o consumido. El ticket nunca se emite en el 409 `EMAIL-IN-USE` [ENMIENDA-024-A].

## Estado previo a la cola (C, solo D24-08 = B)
- Estado nuevo `PENDING_EMAIL` en `STATE-ACCT9-001` (transición única `PENDING_EMAIL → PENDING` al confirmar el token; vencido el token sin confirmar, la solicitud se descarta con retención corta). Reutiliza la tabla de tokens de verificación de 023 (24 h, un solo uso, solo hash). **Se descarta con D24-08 = A.**

## `registration_summary_state` (F, D24-12 = A)
- Una fila: `next_due_at` (UTC, NULL si no hay solicitudes pendientes de aviso), `pending_count`. El barrido existente la revisa al vencer `min_interval_minutes` y reserva el envío por clave (`REGISTRATION_SUMMARY:<next_due_at>`) en `notification_email_dispatch`.

## Contratos y compilación
Los contratos de `contracts/openapi/` describen las rutas y DTO anteriores; `error-catalog.json` añade los códigos nuevos. `compile-contracts.sh --feature 024` los compila hacia `src/generated/` solo tras la firma de Neo (T3908).
