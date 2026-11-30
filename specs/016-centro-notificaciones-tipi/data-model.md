# Data Model: Feature 016

**Estado**: `DRAFT` (enmienda Caso B 2026-11-30; decisiones de Neo `Q16-01..Q16-16` aplicadas). Numeración de migraciones (verificada en disco en `fe8f97c` y por `/rama`: última SQLite `0046_promo_visits.sql`, última PostgreSQL `0042_promo_visits.sql`; sin colisión en `main`, `origin/*` ni ramas locales): **una sola migración por motor** (`Q16-15` = A, firmada por Neo): SQLite `0047_notifications_016.sql` y PostgreSQL `0043_notifications_016.sql`, que crean `notifications` **y** `notification_preferences` (no existen migraciones `0048` ni `0044`). Verificar de nuevo la numeración al escribirlas. Marcas de tiempo: `TEXT` ISO 8601 UTC (`YYYY-MM-DDTHH:mm:ss.sssZ`), como 012/015. Sin `CHECK` con regex (SQLite no tiene `REGEXP`): formatos validados en dominio. Migraciones **aditivas**: ni `UPDATE` masivo, ni `DROP`, ni reconstrucción de tablas. Los Bloques A, C, D, F y G **no** añaden tablas (G solo añade pasos de purga) y E **no** añade migración propia (su tabla va en `0047`/`0043`).

## Bloque B `[GH:#95]` — `notifications`

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | TEXT (UUID v4 de CSPRNG) | PK, `length(id) = 36` |
| `recipient_user_id` | TEXT | NOT NULL, FK `users(id)` ON DELETE CASCADE |
| `category` | TEXT | NOT NULL, `CHECK IN ('ACTION_REQUIRED','CAREGIVER','ACTIVITY','HEALTH_QR')` |
| `type` | TEXT | NOT NULL, **sin `CHECK IN` de catálogo** (`/mifune` P5: el catálogo vive solo en `notification-policy.ts` y falla cerrado; `CHECK (length(type) BETWEEN 1 AND 40)` como única cota); la pareja `(type, category)` y la tabla de `params` por `type` las valida el dominio |
| `target_kind` | TEXT | NOT NULL, `CHECK IN ('SOLICITUDES','PET','PET_CARE','PET_RECORDS','PET_ALBUM','PET_QR','HOUSEHOLD','ACCOUNT_NOTIFICATIONS')` |
| `target_ref` | TEXT | NULL, `CHECK (target_ref IS NULL OR length(target_ref) BETWEEN 1 AND 36)`; **formato fijo por `target_kind`** validado en dominio (UUID v4 de mascota/hogar, ancla ∈ {`aprobaciones`,`co-propiedad`,`tipi`,`disputas`} o `NULL`); nunca una URL |
| `pet_id` | TEXT | NULL, FK `pets(id)` ON DELETE CASCADE (permite la minimización por mascota); **obligatorio** si el aviso nombra mascota y el destinatario es titular/co-propietario `ACTIVE`; **NULL** para la clase *solicitud dirigida* |
| `household_id` | TEXT | NULL, FK `households(id)` ON DELETE CASCADE; obligatorio si el aviso lleva contexto de hogar (miembro) |
| `source_id` | TEXT | NULL, `CHECK (source_id IS NULL OR length(source_id) BETWEEN 1 AND 64)`; id **opaco** del registro de origen (solicitud, invitación, reclamación, disputa, vacuna…) con el que `resolveBySource` resuelve pendientes (`REQ-EMI16-007`); sin FK (el origen está en tablas distintas); **nunca** token, hash de token ni id de enlace |
| `params` | TEXT | NOT NULL, JSON con **tabla cerrada por `type`** (claves `petName`, `actorLabel`, `routineName`, `occurredAt`; **sin** `medicationName` ni `doseText`, `Q16-08` = B; ver `spec.md`); `CHECK (length(params) <= 512)`; claves ajenas o valores que incumplen `TEXT_POLICY`/≥ 7 dígitos rechazados en dominio (falla cerrado) |
| `dedupe_key` | TEXT | NOT NULL, `CHECK (length(dedupe_key) BETWEEN 1 AND 128)`; **opaca** (`REQ-EMI16-011`) |
| `created_at` | TEXT | NOT NULL |
| `read_at` | TEXT | NULL (`NULL` = no leída) |
| `resolved_at` | TEXT | NULL (`Q16-05` = C): `NULL` = la **fuente sigue abierta**; `resolveBySource` lo fija junto con `read_at`; solo tiene sentido en `ACTION_REQUIRED` (las informativas lo dejan `NULL`) |
| `actor_user_id` | TEXT | NULL (`Q16-16` = B), FK `users(id)` ON DELETE SET NULL; autor de la acción cuando es una cuenta (`NULL` para el enlace temporal y para actor eliminado); **no se expone en la API** |

**Coherencia por `CHECK` sobre el enum estable `target_kind`** (conserva `P5`: no depende del catálogo de `type`): `CHECK (target_kind NOT IN ('PET','PET_CARE','PET_RECORDS','PET_ALBUM','PET_QR') OR pet_id IS NOT NULL)` y `CHECK (target_kind <> 'HOUSEHOLD' OR household_id IS NOT NULL)`. La parte «`petName` presente ⇔ `pet_id` no nulo» y «sin `pet_id` para destinatarios sin acceso» (`INV-NOT16-007`) la impone el dominio por (`type` × rol del destinatario). **Paridad**: los **mismos** `CHECK` van en la migración PostgreSQL `0043` y la prueba de paridad (T2220) los compara (`/rama` H-16-05).

**Restricciones e índices**
- `UNIQUE (recipient_user_id, dedupe_key)` (idempotencia, `ADR-016-04`).
- Índice de bandeja `(recipient_user_id, read_at, created_at DESC, id)`; índice parcial de pendientes de acción `(recipient_user_id, created_at DESC) WHERE category = 'ACTION_REQUIRED' AND resolved_at IS NULL` (SQLite y PostgreSQL admiten índices parciales).
- Índice de resolución `(source_id) WHERE source_id IS NOT NULL` (parcial) para `resolveBySource`.
- Índice de purga `(read_at, created_at)` o el que el Keymaker justifique para el borrado por lotes.
- Índices `(recipient_user_id, pet_id)` y `(recipient_user_id, household_id)` para el borrado transaccional por pérdida de acceso y para el predicado de acceso. **Nota `/mifune` P6 (opcional)**: se mantienen por defecto; solo pueden retirarse si el `EXPLAIN` de T2225 y `/rama` demuestran que no hacen falta (PostgreSQL no indexa FK automáticamente).
- `SQLite`: `STRICT`; `PostgreSQL`: `jsonb` **no**: `params` es `TEXT` por paridad y para no habilitar consultas sobre contenido.
- **Tope por destinatario** `NOTIFICATION_MAX_PER_RECIPIENT = 500` (`REQ-EMI16-010`): lo aplica el helper de emisión (descarta primero leídas más antiguas, luego informativas no leídas más antiguas; nunca `ACTION_REQUIRED` abiertas ni filas de tipos de barrido con `created_at >= now − NOTIFICATION_SWEEP_PROTECT_DAYS` (29 = ventana 14 + antelación 15), para que el tope no expulse una ocurrencia que el barrido aún ve y la reemita); no es un `CHECK` ni un trigger. Sin cambio de esquema ni de contrato.

**Columnas decididas por Neo** (incluidas en `0047`/`0043`):

| Columna | Decisión | Efecto |
|---|---|---|
| `resolved_at TEXT NULL` | `Q16-05` = C (pendiente = fuente abierta) | `pendingAction` cuenta `ACTION_REQUIRED` con `resolved_at IS NULL`; la purga excluye exactamente esos abiertos; `read-all` no los toca |
| `actor_user_id TEXT NULL REFERENCES users(id) ON DELETE SET NULL` | `Q16-16` = B | antes de borrar la cuenta del actor, o al salir del hogar, `params.actorLabel` de sus avisos se sustituye por «Un miembro de tu Tipi» (misma transacción, 3 motores); el FK deja luego `actor_user_id` en `NULL`; ningún nombre de actor se persiste tras su baja |
| (sin `care_link_id`) | `Q16-10` = B | la etiqueta del enlace temporal es la constante «Cuidador temporal»; no hay vínculo con `care_links` |

**No se guarda**: IP, agente de usuario, microchip (ni parcial), teléfono, correo, token del enlace o del QR ni su hash, id del enlace temporal, nombre de medicamento ni dosis (`Q16-08` = B), ni la identidad de la contraparte de una disputa. `actorLabel` es el nombre de usuario visible entre miembros que ya se ven (o «Cuidador temporal» para el enlace, o «Un miembro de tu Tipi» tras la baja del actor).

**Estado derivado** (`STATE-NOTIF16-001`): `UNREAD` (`read_at IS NULL`) → `READ` (`read_at` fijado con `COALESCE`, idempotente y estable) → `PURGED` (borrada por el mantenimiento o por pérdida de acceso). No hay `UNREAD` tras `READ`. Ortogonal: una `ACTION_REQUIRED` puede estar `READ` y seguir **abierta** (`resolved_at IS NULL`) hasta que su fuente se resuelva.

**Pendiente de acción** (`Q16-05` = C) = `category = 'ACTION_REQUIRED' AND resolved_at IS NULL` (aunque esté leída). **`attention`** del resumen = recuento de filas distintas con `read_at IS NULL OR (category = 'ACTION_REQUIRED' AND resolved_at IS NULL)` (número de la insignia y estado del icono). Al resolverse la solicitud origen, `resolveBySource(source_id)` fija `resolved_at` y `read_at` (`ADR-016-05`); **nunca** se resuelve por `target_kind`/`target_ref` (`L16-01`).

**Predicado de acceso único** (`REQ-NOT16-010`): lo comparten `list`, `summary`, `markRead` y `markAllRead`, como `JOIN`/`EXISTS` dentro de la misma sentencia: `(pet_id IS NULL OR EXISTS (acceso vigente del destinatario a esa mascota, con la potestad que exige la categoría)) AND (household_id IS NULL OR EXISTS (membresía ACTIVE))`. Las filas *solicitud dirigida* (`pet_id` y `household_id` nulos) se rigen por `source_id`. Misma semántica en memoria, SQLite y PostgreSQL (suite de paridad, T2220).

**Operación atómica de lectura** (`REQ-NOT16-011`): `UPDATE notifications SET read_at = COALESCE(read_at, :now) WHERE id = :id AND recipient_user_id = :session AND <predicado> RETURNING …`; 0 filas = `404` uniforme. `read-all`: `WHERE recipient_user_id = :session AND read_at IS NULL AND NOT (category = 'ACTION_REQUIRED' AND resolved_at IS NULL) AND <predicados de acceso y vigencia>` (`Q16-05` = C).

**Predicado de vigencia único** (`Q16-01` = A): una fila está **vencida** si `created_at < now−60d OR (read_at IS NOT NULL AND read_at < now−30d)` y **no** es una `ACTION_REQUIRED` abierta (`resolved_at IS NULL`). Lista, resumen, `markRead`, `read-all` y la purga usan **esta misma condición** (las vencidas no se listan, no cuentan y dan `404` aunque la purga no haya corrido; la purga borra exactamente ese conjunto), con la misma semántica en memoria, SQLite y PostgreSQL.

## Bloque E `[GH:#96]` — `notification_preferences`

| Columna | Tipo | Restricciones |
|---|---|---|
| `user_id` | TEXT | PK, FK `users(id)` ON DELETE CASCADE |
| `caregiver` | INTEGER / BOOLEAN | NOT NULL, `CHECK IN (0,1)` (PostgreSQL: `boolean`) |
| `activity` | INTEGER / BOOLEAN | NOT NULL, ídem |
| `health_qr` | INTEGER / BOOLEAN | NOT NULL, ídem |
| `updated_at` | TEXT | NOT NULL |

Fila ausente = las tres activas (sin backfill ni siembra). **No existe columna para `ACTION_REQUIRED`**: no es configurable por modelo (`INV-NOT16-005`). Por simplicidad de paridad las columnas booleanas siguen la convención del repositorio para booleanos (verificar en disco; `INTEGER 0/1` en SQLite). Un **único** `NotificationRepositoryPort` expone también los métodos de preferencias (`/mifune` P4).

## Bloque G `[GH:#96]` — Retención y purga

| Dato | Regla (`Q16-01` = A, firmada por Neo) | Clave de tiempo |
|---|---|---|
| Notificación leída | se borra a los **30 días** de `read_at` | `read_at` |
| Notificación no leída | se borra a los **60 días** de `created_at` | `created_at` |
| Predicado único (vida máxima 60 días) | `created_at < now−60d OR (read_at IS NOT NULL AND read_at < now−30d)` (el mismo en lista, resumen, lectura y purga) | `created_at`, `read_at` |
| `ACTION_REQUIRED` abierto (`resolved_at IS NULL`) | **excluido** de la purga por antigüedad (`L16-09`, firmado); se purga con la regla general una vez resuelto | — |
| Pérdida de acceso | borrado **transaccional e inmediato**, en la misma transacción del cambio de acceso, por (`recipient_user_id`, `pet_id` [`AND category IN (…)`]) y (`recipient_user_id`, `household_id`); matriz de casos con prueba por caso en `spec.md` (`REQ-RET16-003`) | evento |
| Mascota o cuenta eliminada | cascada por FK (SQLite con `foreign_keys = ON`; PostgreSQL por FK; `DELETE FROM users\|pets\|households` real, no anonimización) | evento |

- **Los 3 motores**: memoria, SQLite y PostgreSQL implementan el mismo paso `purgeExpired(now)`; **una UoW por lote** (≤ `NOTIFICATION_PURGE_BATCH` = 500), nunca una global (`pg_advisory_xact_lock` global de PostgreSQL; `lock_timeout` corto); PostgreSQL por lotes `DELETE … WHERE ctid IN (SELECT ctid … LIMIT $n)` dentro de `purgeExpiredInBatches`; SQLite con el mismo predicado y `secure_delete = ON`. El resultado **no suma** a ninguno de los 5 conteos del contrato 003 ni escribe auditoría (`INV-AUD-001`); la prueba de paridad ejecuta la misma suite contra los tres. El fallo de un lote no aborta la purga ni el mantenimiento.
- **Barridos** (`REQ-EMI16-008`): solo ocurrencias dentro de `NOTIFICATION_SWEEP_LOOKBACK_DAYS` (14, menor que la retención mínima), **medida contra la fecha de la ocurrencia y no contra `created_at` de la fila**: `due_at` (`CARE_ROUTINE_OVERDUE`), fecha de vencimiento de la vacuna/desparasitación (`DUE_SOON`: ventana propia, ancla en `[now, now + 15 d]`, pues el evaluador solo clasifica `DUE_SOON` con `daysRemaining >= 0`; las ya vencidas son `OVERDUE`) y `created_at` de la reclamación (`CHIP_CLAIM_RECEIVED`, reconciliación). Una fila `DUE_SOON` nace como pronto en `vencimiento − 15 d` y se purga como pronto en `vencimiento + 15 d`, cuando su ocurrencia (ancla `< now`) ya está fuera de ventana; por eso la purga no puede provocar una re-emisión. El tope por destinatario respeta la misma invariante (arriba). Prueba: purga y después barrido → 0 filas nuevas (`EDGE-016-029`).
- Retención del texto: como `params` no contiene prosa, la máxima exposición es el nombre de la mascota, `actorLabel` y, en cuidado, nombre de la rutina solo en `CARE_ROUTINE_DONE`, nunca medicamento ni dosis (`Q16-08` = B).
- `actorLabel` del enlace temporal es la constante «Cuidador temporal» (`Q16-10` = B), sin vínculo con el enlace; no contradice `D1` de 015.

## Qué NO cambia

`care_links`, `care_link_audit`, `audit_log`, `rate_limit_events` y los 5 conteos de mantenimiento; ninguna tabla de 012 o 015 se altera. Las alertas sanitarias siguen **derivándose** en lectura; la notificación `*_DUE_SOON` es una **proyección** emitida por el barrido, no la fuente de verdad.
