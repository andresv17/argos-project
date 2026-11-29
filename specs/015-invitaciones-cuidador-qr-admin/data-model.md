# Data Model: Feature 015

**Estado**: `DRAFT`. Numeración de migraciones: SQLite siguiente a `0042_share_link_pets.sql`; PostgreSQL siguiente a `0038_share_link_pets.sql` (**verificar en disco al escribir cada una**; una por bloque con datos: E, F, G; paridad `NFR-015-002`). Marcas de tiempo: `TEXT` ISO 8601 UTC (`YYYY-MM-DDTHH:mm:ss.sssZ`), como 012 (errata E-2). Sin `CHECK` con regex (SQLite no tiene `REGEXP`): formatos validados en dominio. Bloques A, B, C y D **no** tienen cambios de datos.

## Bloque E `[GH:#90]` — Enlace temporal de cuidador

**`care_links`** (nueva)
| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | TEXT (UUID) | PK |
| `pet_id` | TEXT | NOT NULL, FK `pets(id)` ON DELETE CASCADE (el enlace muere con la mascota, `EDGE-015-021`) |
| `token_hash` | TEXT | NOT NULL, UNIQUE, longitud 64 (SHA-256 hex); **nunca** el token |
| `label` | TEXT | NOT NULL, longitud 1..60 (puntos de código; NFC y sin control/bidi validados en dominio) |
| `created_by_user_id` | TEXT | NULL, FK `users(id)` ON DELETE SET NULL (seudonimizado al borrar la cuenta; ver `EDGE-015-023`) |
| `created_at` | TEXT | NOT NULL |
| `expires_at` | TEXT | NOT NULL; `expires_at > created_at`; `expires_at - created_at <= CARE_LINK_MAX_TTL_HOURS` (guarda de dominio) |
| `revoked_at` | TEXT | NULL |
| `revoked_by_user_id` | TEXT | NULL, FK `users(id)` ON DELETE SET NULL |
| `version` | INTEGER | NOT NULL DEFAULT 1 |

Índices: `UNIQUE(token_hash)`; `(pet_id, expires_at)` para el conteo de activos bajo el bloqueo por mascota. Estado **derivado** (ADR-015-07): `ACTIVE` ⇔ `revoked_at IS NULL AND now < expires_at`. Tope de activos verificado dentro de la transacción (`INV-ENL15-003`). Purga por mantenimiento a `CARE_LINK_PURGE_DAYS` desde `min(expires_at, revoked_at)`.

**`care_log_entries`** (existente, aditiva)
| Cambio | Detalle |
|---|---|
| `performed_by_link_id` | TEXT NULL, FK `care_links(id)` ON DELETE SET NULL |
| `performed_by_label` | TEXT NULL, snapshot del nombre del enlace al registrar (sobrevive a la purga) |
| Autoría | Regla de dominio y `CHECK` diferido (segundo paso de despliegue): **exactamente una** de `performed_by_user_id` / `performed_by_link_id` no nula; el `CHECK` se añade tras un ciclo de despliegue con ambos tipos de filas válidos (despliegue rodante, `deploy-rolling-bloque-E.md`). |
| Reversión | `revertedBy` puede ser usuario o el mismo enlace (`reverted_by_link_id` NULL, FK SET NULL); regla de dominio: el enlace solo revierte filas con su `performed_by_link_id`. |

**Auditoría**: crear, revocar y vencer enlaces → traza interna seudonimizada (`label` y `pet_id`; **sin** token ni hash). `/rama` dictamina la retención de `performed_by_label` (T2003).

## Bloque F `[GH:#91]` — Gobernanza

- **`ABSENCE_MIN_INACTIVE_DAYS`**: sin migración. Clave `care.absence_min_inactive_days` en `platform_parameters` (texto), interpretada por el catálogo (entero, `[14, MAX]`, defecto `Q15-09`).
- **`admin_identities.person_id`**: **ya existe** (`0037`/`0033`). Sin cambio de esquema; se añade auditoría (`ADMIN_PERSON_ID_SET`, valor truncado) en la tabla de auditoría existente.
- **`owner_requests`** (existente, aditiva; solo disputas `CHIP_DISPUTE/CHIP_APPROPRIATION`):
| Columna | Tipo | Restricciones |
|---|---|---|
| `solo_enabled_at` | TEXT | NULL |
| `solo_executes_after` | TEXT | NULL; `>= solo_enabled_at + ADMIN_SOLO_NOTICE_HOURS` |
| `solo_enabled_by_admin_id` | TEXT | NULL, FK `admin_identities(id)` ON DELETE RESTRICT (como `0037`) |
| `solo_enable_count` | INTEGER | NOT NULL DEFAULT 0, `<= ADMIN_SOLO_ENABLES_PER_DISPUTE` |
| `solo_cancelled_at` | TEXT | NULL |
| `solo_state` | TEXT | NULL; catálogo cerrado de `STATE-ADMSOLO15-001` (validado en dominio) |
La transición a dual es **por lectura** (conteo de administradores `ACTIVE` con `person_id` distinto) dentro de la transacción de ejecución; sin cron. Copia seudónima congelada del `person_id` del decisor reutiliza `resolved_by_person_id` de `0037`.

## Bloque G `[GH:#111]` — Métricas y fuentes

**`promo_visits`** (nueva)
| Columna | Tipo | Restricciones |
|---|---|---|
| `src` | TEXT | NOT NULL, longitud 1..24; `OTRAS` reservado |
| `day` | TEXT | NOT NULL, `YYYY-MM-DD` (día civil de `America/Bogota`) |
| `count` | INTEGER | NOT NULL DEFAULT 0, `>= 0` |
| PK | | `(src, day)`; `UPSERT` incremental atómico |

Sin IP, agente, cookie, referencia ni marca por visita (`INV-PUB15-001`). Retención propuesta: 400 días (valor de `/rama`, T2090). Parámetros editables (si `Q15-12`/`Q15-13` = A): `public.stats_threshold` y `public.promo_sources` en el catálogo de `/admin` (texto en `platform_parameters`, sin tabla).
**Métricas públicas**: sin tabla; `COUNT` de `users` (estado `ACTIVE`) y `pets` (no eliminadas) con cache en memoria.

## Datos que NO cambian
Sesión y cookies (`#110`), teléfono (`users.phone` y columnas de emergencia de 012; `#97`), invitaciones salientes (lectura derivada de tablas existentes; `#88`), rutinas (`#89`).
