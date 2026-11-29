# Data Model: Feature 015

**Estado**: `DRAFT`. Numeración de migraciones: SQLite siguiente a `0042_share_link_pets.sql`; PostgreSQL siguiente a `0038_share_link_pets.sql` (**verificar en disco al escribir cada una**; una por bloque con datos: C, E, F, G; paridad `NFR-015-002`). Marcas de tiempo: `TEXT` ISO 8601 UTC (`YYYY-MM-DDTHH:mm:ss.sssZ`), como 012 (errata E-2). Sin `CHECK` con regex (SQLite no tiene `REGEXP`): formatos validados en dominio. Bloques A, B y D **no** tienen cambios de datos. Enmienda Caso B 2026-11-29 (adenda `D1..D3`, `D8`; dictámenes `/trinity`, `/rama`, `/lock`).

## Bloque C `[GH:#88]` — Filas salientes uniformes (`D2`, `A-3`)

**`co_owner_invitation_unresolved`** (nueva, aditiva; solo co-propiedad; **no** se usa en el Tipi)
| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | TEXT (UUID) | PK |
| `pet_id` | TEXT | NOT NULL, FK `pets(id)` ON DELETE CASCADE |
| `inviter_user_id` | TEXT | NOT NULL, FK `users(id)` ON DELETE CASCADE |
| `username_typed` | TEXT | NOT NULL, longitud 3..32, normalizado a minúsculas (formato validado en dominio) |
| `created_at` | TEXT | NOT NULL |
| `expires_at` | TEXT | NOT NULL; mismo plazo que una invitación real |
| `cancelled_at` | TEXT | NULL |

Propósito: que toda invitación de co-propiedad aceptada con `202` cuyo destino **no** se resuelve (inexistente, no elegible o ya propietario) deje una fila de aspecto idéntico a la de un destino real (`INV-INV15-001`, `EDGE-015-056`). No guarda relación alguna con la cuenta del **destinatario** (solo `inviter_user_id`, FK a la cuenta del invitador) ni confirma existencia. Estado derivado: `INVITED` hasta `expires_at`, luego `EXPIRED`; `CANCELLED` si `cancelled_at`. Índice `(pet_id, inviter_user_id, created_at)`. Purga a 30 días desde `min(expires_at, cancelled_at)` (ventana visible de `Q15-04`) mediante un **job de purga NUEVO** (`N-3`): el mantenimiento existente solo purga `household_invitations` terminales a 90 días y no contiene esta tabla; el job se declara en T2033 y su borrado se prueba en T2033/T2037. Visibilidad de `username_typed` (`N2` = A, Neo 2026-11-29): **solo quien invita** (`inviter_user_id` = solicitante) lo lee; en la lectura `listSentCoOwnerInvitations` el resto de co-propietarios recibe el marcador «Invitación enviada por otro titular» (constante de dominio `SENT_BY_OTHER_OWNER_LABEL`), sin el texto tecleado; la misma regla se aplica a las filas reales para no distinguirlas (`INV-INV15-001`). La tabla guarda siempre el valor; el enmascarado es de lectura. `/rama` revalida en `T2003` (dato: `username` tecleado por el invitador).

## Bloque E `[GH:#90]` — Enlace temporal de cuidador

**`care_links`** (nueva)
| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | TEXT (UUID) | PK |
| `pet_id` | TEXT | NOT NULL, FK `pets(id)` ON DELETE CASCADE (el enlace muere con la mascota, `EDGE-015-021`) |
| `token_hash` | TEXT | NOT NULL, UNIQUE, longitud 64 (SHA-256 hex); **nunca** el token |
| `label` | TEXT | NOT NULL, longitud 1..60 (puntos de código; NFC y sin control/bidi validados en dominio) |
| `created_by_user_id` | TEXT | NULL, FK `users(id)` ON DELETE SET NULL (antes de poner `NULL` al borrar la cuenta, el enlace se revoca con motivo `ACCOUNT_DELETED`; ver `EDGE-015-023`, `D3`) |
| `created_at` | TEXT | NOT NULL |
| `expires_at` | TEXT | NOT NULL; `expires_at > created_at`; `expires_at - created_at <= CARE_LINK_MAX_TTL_HOURS` (guarda de dominio) |
| `revoked_at` | TEXT | NULL |
| `revoked_by_user_id` | TEXT | NULL, FK `users(id)` ON DELETE SET NULL (NULL si la revocación es automática) |
| `revoke_reason` | TEXT | NULL; catálogo cerrado `OWNER`, `CREATOR_LEFT`, `ACCOUNT_DELETED` (validado en dominio; `D3`, `INV-ENL15-007`); NOT NULL si `revoked_at` no es nulo |
| `version` | INTEGER | NOT NULL DEFAULT 1 |

Índices: `UNIQUE(token_hash)`; `(pet_id, expires_at)` para el conteo de activos bajo el bloqueo por mascota. Estado **derivado** (ADR-015-07): `ACTIVE` ⇔ `revoked_at IS NULL AND now < expires_at`. Tope de activos verificado dentro de la transacción (`INV-ENL15-003`). Purga por mantenimiento a `CARE_LINK_PURGE_DAYS` desde `min(expires_at, revoked_at)`, **en transacción por lotes e idempotente**: primero `UPDATE care_log_entries SET performed_by_label = 'Cuidador temporal' WHERE performed_by_link_id = <id>` y después `DELETE` del enlace (la FK pone `performed_by_link_id` en `NULL`).

**`care_log_entries`** (existente, aditiva)
| Cambio | Detalle |
|---|---|
| `performed_by_link_id` | TEXT NULL, FK `care_links(id)` ON DELETE SET NULL |
| `performed_by_label` | TEXT NULL, snapshot del nombre del enlace al registrar; **al purgar el enlace se sustituye por el marcador genérico «Cuidador temporal»** (`CARE_LINK_PURGED_LABEL`, `D1`, `A-2`), de modo que el nombre del tercero no sobrevive a la purga |
| Autoría | Regla de dominio y `CHECK` diferido (segundo paso de despliegue), con **tres casos válidos** (`A-1`): (1) autoría de usuario: `performed_by_user_id` no nula y `performed_by_link_id` nula; (2) autoría por enlace vigente: `performed_by_user_id` nula, `performed_by_link_id` no nula y `performed_by_label` no nulo; (3) **autoría anonimizada** (enlace purgado **o** cuenta del autor eliminada): `performed_by_user_id` nula, `performed_by_link_id` nula y `performed_by_label` no nulo (valor «Cuidador temporal» si procede de un enlace; «Usuario eliminado» si procede de una cuenta). Nunca ambas columnas de autor no nulas. La purga y el borrado de cuenta dejan el `CHECK` íntegro y el historial conserva la autoría. **`A-1` (CONFIRMADO en disco, no hipótesis)**: `performed_by_user_id` es `ON DELETE SET NULL` (`0039_care_mode.sql:47`; PostgreSQL `0035:47`) y las filas de usuario tienen `performed_by_label` NULL, por lo que borrar la cuenta del autor dejaría usuario NULL, enlace NULL y etiqueta NULL (ningún caso válido). **Decisión del Architect (sin cambio de producto)**: mantener tres casos y hacer que el **borrado de cuenta escriba el marcador en la misma transacción** y **antes** del `DELETE` de `users`: `UPDATE care_log_entries SET performed_by_label = 'Usuario eliminado' WHERE performed_by_user_id = <id> AND performed_by_label IS NULL` (constante nueva `CARE_AUTHOR_DELETED_LABEL = 'Usuario eliminado'`, coherente con el patrón de `D1`; no se reutiliza «Cuidador temporal» para no atribuir a un enlace lo que fue una persona con cuenta). Se descartó el cuarto caso «todo NULL»: dejaría pasar filas sin autoría por error y vaciaría el sentido del `CHECK`. La migración del `CHECK` incluye antes un **backfill** de filas ya huérfanas por borrados previos de 012: `UPDATE care_log_entries SET performed_by_label = 'Usuario eliminado' WHERE performed_by_user_id IS NULL AND performed_by_link_id IS NULL AND performed_by_label IS NULL`. La prueba obligatoria está en `T2055`. El `CHECK` se añade tras un ciclo de despliegue con ambos tipos de filas válidos (despliegue rodante, `deploy-rolling-bloque-E.md`). |
| Reversión | `revertedBy` puede ser usuario o el mismo enlace (`reverted_by_link_id` NULL, FK SET NULL); **fallback de `B-5`**: si `reverted_at` no es nulo y ambos `reverted_by_*` son NULL (cuenta borrada o enlace purgado), la UI muestra «revertido por otra persona» sin identidad (no vacío); regla de dominio: el enlace solo revierte filas con su `performed_by_link_id`. |

**Auditoría**: crear, revocar y vencer enlaces → traza interna con quién, `pet_id`, **solo `care_links.id`** (UUID sin dato personal; **sin** `label` ni derivado alguno del `label`: un hash sin clave de un texto corto sería reversible por diccionario y reintroduciría el nombre del tercero tras su purga de 30 días, `N-1`; sin FK, el UUID sobrevive a la purga del enlace), vigencia y `revoke_reason`; **sin** token ni hash de token. Retención `CARE_LINK_AUDIT_RETENTION_DAYS` (365, valor de trabajo, `M-2`). El dictamen de `/rama` (T2003) sobre `performed_by_label` queda resuelto por `D1`.

## Bloque F `[GH:#91]` — Gobernanza

- **`ABSENCE_MIN_INACTIVE_DAYS`**: sin migración. Clave `care.absence_min_inactive_days` en `platform_parameters` (texto), interpretada por el catálogo (entero, `[14, MAX]`, defecto `Q15-09`).
- **`admin_identities.person_id`**: **ya existe** (`0037`/`0033`). Sin cambio de esquema; se añade auditoría (`ADMIN_PERSON_ID_SET`, valor enmascarado `abc…xyz` solo si longitud ≥ 24; si no, solo la marca «asignado»; cambio de un valor existente con motivo obligatorio) en la tabla de auditoría existente.
- **`owner_requests`** (existente, aditiva; solo disputas `CHIP_DISPUTE/CHIP_APPROPRIATION`):
| Columna | Tipo | Restricciones |
|---|---|---|
| `solo_enabled_at` | TEXT | NULL |
| `solo_executes_after` | TEXT | NULL; `>= solo_enabled_at + ADMIN_SOLO_NOTICE_HOURS` |
| `solo_enabled_by_admin_id` | TEXT | NULL, FK `admin_identities(id)` ON DELETE RESTRICT (como `0037`) |
| `solo_enable_count` | INTEGER | NOT NULL DEFAULT 0, `<= ADMIN_SOLO_ENABLES_PER_DISPUTE` |
| `solo_cancelled_at` | TEXT | NULL |
| `solo_state` | TEXT | NULL; catálogo cerrado de `STATE-ADMSOLO15-001` (validado en dominio) |
| `solo_outcome` | TEXT | NULL; subconjunto cerrado de `DisputeResolution` (`REJECT`, `ADD_CO_OWNER`, `REQUEST_CHANGE_PRINCIPAL`), **sellado al habilitar** e inmutable hasta cancelar (`INV-ADM15-005`, `H-04`); NOT NULL mientras `solo_state` esté habilitado |
La transición a dual es **por lectura** (conteo de administradores activos con `person_id` distinto; **activo** = fila en `admin_identities`, creada solo en el primer acceso verificado con Google, no desactivada, con `person_id` válido; `D4`) dentro de la transacción de ejecución, **serializada con la activación de administradores y la asignación de `person_id` por un bloqueo de gobernanza común** (`EDGE-015-051`); sin cron. Se audita además el estado de los demás administradores al habilitar. `solo_executes_after` = `solo_enabled_at` + 120 h (`ADMIN_SOLO_NOTICE_HOURS`, `D8`). Copia seudónima congelada del `person_id` del decisor reutiliza `resolved_by_person_id` de `0037`.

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
Sesión y cookies (`#110`), teléfono (`users.phone` y columnas de emergencia de 012; `#97`), invitaciones salientes **reales** (lectura derivada de tablas existentes; `#88`; la única tabla nueva del Bloque C es `co_owner_invitation_unresolved`), rutinas (`#89`).
