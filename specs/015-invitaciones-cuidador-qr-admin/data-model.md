# Data Model: Feature 015

**Estado**: `DRAFT`. Numeración de migraciones: SQLite y PostgreSQL ya usan `0043_invitaciones_enviadas_015.sql` / `0039_invitaciones_enviadas_015.sql` (Bloque C); **Bloque E: SQLite `0044_care_links.sql`, PostgreSQL `0040_care_links.sql`**; F y G toman los siguientes libres (**verificar en disco al escribir cada una**; paridad `NFR-015-002`). Marcas de tiempo: `TEXT` ISO 8601 UTC (`YYYY-MM-DDTHH:mm:ss.sssZ`), como 012 (errata E-2). Sin `CHECK` con regex (SQLite no tiene `REGEXP`): formatos validados en dominio. Bloques A, B y D **no** tienen cambios de datos. Enmienda Caso B 2026-11-29 (adenda `D1..D3`, `D8`; dictámenes `/trinity`, `/rama`, `/lock`). Enmienda Caso B Bloque C 2026-11-29 (adenda `C1..C9` de Neo; `T-C1..T-C8` `/trinity`, `A-1..A-3`, `M-1..M-5` `/rama`): en `DRAFT` hasta la firma de Neo.

## Bloque C `[GH:#88]` — Filas salientes uniformes (`D2`, `A-3`)

**`co_owner_invitation_unresolved`** (nueva, aditiva; solo co-propiedad; **no** se usa en el Tipi)
| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | TEXT (UUID) | PK |
| `pet_id` | TEXT | NOT NULL, FK `pets(id)` ON DELETE CASCADE |
| `inviter_user_id` | TEXT | NOT NULL, FK `users(id)` ON DELETE CASCADE |
| `username_typed` | TEXT | NOT NULL, longitud 3..32, **normalizado a minúsculas** al escribir (NFC, recorte y minúsculas, igual que `normalizeUsername` de 012; `C4` = A); formato validado en dominio |
| `created_at` | TEXT | NOT NULL |
| `expires_at` | TEXT | NOT NULL; mismo plazo que una invitación real |
| `cancelled_at` | TEXT | NULL |

Índices adicionales: `(cancelled_at, expires_at)` o el que el Keymaker justifique para la purga por lotes. Propósito: que toda invitación de co-propiedad aceptada con `202` cuyo destino **no** se resuelve (inexistente o no elegible; **un destino que ya es propietario o co-propietario `ACTIVE` no genera fila: `409 ERR-OWN12-ALREADY-OWNER`, `D4` = A**) deje una fila de aspecto idéntico a la de un destino real (`INV-INV15-001`, `EDGE-015-056`). No guarda relación alguna con la cuenta del **destinatario** (solo `inviter_user_id`, FK a la cuenta del invitador) ni confirma existencia. Estado derivado: `INVITED` hasta `expires_at`, luego `EXPIRED`; `CANCELLED` si `cancelled_at`. Índice `(pet_id, inviter_user_id, created_at)`. Purga: ver «Retención uniforme de 30 días» más abajo (`C3` = A). **Visibilidad de `username_typed`** (`N2` = A, `C1` = A): **solo quien invita** (`inviter_user_id` = solicitante) lo lee. El enmascarado ocurre **en el servidor, por fila y antes de serializar**, tanto en filas no resueltas como en filas reales de `pet_co_owners`: para el resto de titulares la respuesta lleva `username: null` y `ownerNotice: "SENT_BY_OTHER_OWNER"` (código de enumeración; el texto «Invitación enviada por otro titular» es copy de la SPA, no dato ni constante de dominio; B-2 `/rama` y `C1`), de modo que el texto ajeno nunca viaja y no es posible leerlo por la red. La tabla guarda siempre el valor tecleado. **Caja** (`C4` = A, `A-2` `/rama`, `T-C2`): en ambos tipos de fila el `username` entregado al invitador va **en minúsculas**; la fila real se normaliza en la lectura (`LOWER`) porque la cuenta puede conservar mayúsculas; `sentAt`/`expiresAt` salen del mismo TTL y del mismo origen de reloj, y el orden es el mismo. **El servidor aplica la misma regla en toda superficie que lea `pet_co_owners` o la tabla nueva** (lista saliente, exportación, lecturas de administración y `getPetOwnership`; ver verificación `listCoOwners` en `spec.md`).

### Retención uniforme de 30 días (`C3` = A, `A-1` `/rama`)
- **Clave única** para filas reales y no resueltas de co-propiedad: `min(expires_at, cancelled_at)`; en `pet_co_owners` equivale a `COALESCE(left_at, expires_at)` porque una fila solo se cancela o rechaza mientras está `INVITED` (`left_at` < `expires_at`). **Plazo único: 30 días**, igual a la ventana visible de `Q15-04`; una fila deja de listarse y se borra en el mismo instante lógico (no hay fila visible sin existir ni existente sin ser visible).
- **Cambio sobre 012 (declarado)**: la purga de 012 (`purgeOwnershipData`, `OWNERSHIP_TERMINAL_RETENTION_DAYS = 90`) pasa de **90 a 30 días solo para las filas de `pet_co_owners` en `DECLINED`, `CANCELLED` y `EXPIRED`** (invitaciones que nunca llegaron a propietario). `LEFT`, `PROMOTED` y `ENDED` conservan 90 días, y `owner_requests` y disputas no cambian. No se edita el contrato de 012 (la retención es constante de aplicación, `NFR-012-009`); la enmienda se documenta aquí y en `spec.md`.
- **Mecanismo (decisión del Architect)**: **no hay job nuevo**; es un **paso adicional dentro de `purgeOwnershipData`** (patrón 012, una pasada diaria, una transacción, idempotente, sin auditoría): (1) `DELETE` de `co_owner_invitation_unresolved` con `min(expires_at, cancelled_at) < now - 30 d`; (2) `DELETE` de `pet_co_owners` con la misma clave `min(expires_at, cancelled_at) < now - 30 d` en: `status IN ('DECLINED','CANCELLED') AND cancelled_at < cutoff`; `status = 'INVITED' AND expires_at < cutoff` (**R-1**: `EXPIRED` se deriva al leer y solo se materializa al tocar la mascota, `co-ownership-support.ts:100-108`; una `INVITED` vencida y nunca tocada se purga igual, sin depender del estado almacenado); y `status = 'EXPIRED' AND expires_at < cutoff` si se materializó; (3) el borrado de 90 días de los demás estados terminales no cambia. Paridad SQLite/PostgreSQL. Prueba obligatoria en `T2032` (día 29 se conserva, día 31 se borra, idempotencia, no toca otras tablas ni estados).

### Tope diario por IP (`C6` = A, `M-3` `/rama`, `T-C5` `/trinity`)
- **Ámbito nuevo** en `rate_limit_events`: `INVITEE_SEARCH_DAILY_IP` (además del ámbito por usuario `INVITEE_SEARCH_DAILY_USER`). El `CHECK (scope IN ('EXPORT','INVITE'))` de `0002_account_identity.sql:41` se amplía en la migración del Bloque C (SQLite: reconstrucción de tabla; PostgreSQL: `ALTER` del `CHECK`; paridad `NFR-015-002`) y se añade `subject_ip_hmac TEXT NULL` (64 hex) con `subject_user_id` pasando a admitir `NULL` solo en ese ámbito (regla de dominio y `CHECK`: exactamente una de las dos columnas no nula).
- **Clave**: `subject_ip_hmac = HMAC-SHA-256(clave, "invitee-search-daily-ip:" + día civil America/Bogota + ":" + IP efectiva)`. La clave es la de seudonimización de auditoría (`ARGOS_AUDIT_HMAC_SECRET`, puerto existente de seudonimización) con prefijo de dominio y el día dentro del mensaje; **la IP en claro no se guarda ni se registra**. Si el puerto actual no admite contexto, el Keymaker lo eleva como Caso B (no se crea secreto nuevo). **IP efectiva** = la que resuelve `ARGOS_TRUST_PROXY_HOPS`; IPv6 agrupada por prefijo `/64` (propuesta de `T-C5`).
- **Retención**: 2 días civiles (`INVITEE_SEARCH_IP_RETENTION_DAYS = 2`), purga dentro del mismo paso diario; el HMAC cambia cada día, por lo que no permite correlacionar entre días.

### Finalidad y tratamiento de terceros sin cuenta (`C7` = A, `M-4`/`M-5` `/rama`)
- **Finalidad**: guardar lo que el invitador tecleó mientras su invitación está viva (≤ 30 días tras vencer o cancelar) para mostrársela en «Invitaciones enviadas» y mantener la fila uniforme (`INV-INV15-001`). El `username_typed` de una persona sin cuenta, o con una cuenta distinta, es un identificador de un **tercero no informado**: solo se trata para esa finalidad, solo lo lee quien lo tecleó, no se copia a auditoría, registros, analítica ni correos y se purga a los 30 días.
- **Base y marco**: ejecución del servicio solicitado por el invitador e interés legítimo acotado; marco aplicable **Ley 1581 de 2012 (Habeas Data, Colombia)**. **Esto es una nota de diseño, no un dictamen jurídico: la valida Neo / su asesoría.** No se publica política de privacidad nueva en este bloque.
- **Exportación del invitador**: la exportación de datos del invitador **excluye** el `username_typed` de terceros (filas no resueltas) **y** el `username` de filas reales ajenas al invitador; incluye solo recuento y fechas de sus invitaciones enviadas. Prueba en `T2032`.
- **Borrado de cuenta del invitador**: `inviter_user_id` es `ON DELETE CASCADE` (las filas no resueltas desaparecen); en `pet_co_owners` rige la pseudonimización de 012. Tras borrar al invitador nadie lee su `username_typed` (prueba en `T2032`, `B-3`).
- **Registros de la petición** (`C5` = A, dependencia **cerrada**): la exclusión `google_logging_project_exclusion.co_owner_invitees_search_requests` ya está aplicada por Neo en `terraform/logging.tf` (commit `eb918e3`); el prefijo `q` no se registra en ningún log de la aplicación.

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
| `revoke_reason` | TEXT | NULL; catálogo cerrado `OWNER`, `CREATOR_LEFT`, `ACCOUNT_DELETED` y, desde la enmienda 0.4.0 (`MAG-E-08`), `PET_DECEASED` (revocación de todos los enlaces en la misma transacción del fallecimiento, hook de 007; validado en dominio; `D3`, `INV-ENL15-007`); NOT NULL si `revoked_at` no es nulo |
| `version` | INTEGER | NOT NULL DEFAULT 1 |

Índices: `UNIQUE(token_hash)`; `(pet_id, expires_at)` para el conteo de activos bajo el bloqueo por mascota. Estado **derivado** (ADR-015-07): `ACTIVE` ⇔ `revoked_at IS NULL AND now < expires_at`. Tope de activos verificado dentro de la transacción (`INV-ENL15-003`). Purga por mantenimiento a `CARE_LINK_PURGE_DAYS` desde `min(expires_at, revoked_at)`, **en transacción por lotes e idempotente**: primero `UPDATE care_log_entries SET performed_by_label = 'Cuidador temporal' WHERE performed_by_link_id = <id>` y después `DELETE` del enlace (la FK pone `performed_by_link_id` en `NULL`).

**`care_log_entries`** (existente, aditiva)
| Cambio | Detalle |
|---|---|
| `performed_by_link_id` | TEXT NULL, FK `care_links(id)` ON DELETE SET NULL |
| `performed_by_label` | TEXT NULL, snapshot del nombre del enlace al registrar; **al purgar el enlace se sustituye por el marcador genérico «Cuidador temporal»** (`CARE_LINK_PURGED_LABEL`, `D1`, `A-2`), de modo que el nombre del tercero no sobrevive a la purga |
| Autoría | Regla de dominio y `CHECK` diferido (segundo paso de despliegue), con **tres casos válidos** (`A-1`): (1) autoría de usuario: `performed_by_user_id` no nula y `performed_by_link_id` nula; (2) autoría por enlace vigente: `performed_by_user_id` nula, `performed_by_link_id` no nula y `performed_by_label` no nulo; (3) **autoría anonimizada** (enlace purgado **o** cuenta del autor eliminada): `performed_by_user_id` nula, `performed_by_link_id` nula y `performed_by_label` no nulo (valor «Cuidador temporal» si procede de un enlace; «Usuario eliminado» si procede de una cuenta). Nunca ambas columnas de autor no nulas. La purga y el borrado de cuenta dejan el `CHECK` íntegro y el historial conserva la autoría. **`A-1` (CONFIRMADO en disco, no hipótesis)**: `performed_by_user_id` es `ON DELETE SET NULL` (`0039_care_mode.sql:47`; PostgreSQL `0035:47`) y las filas de usuario tienen `performed_by_label` NULL, por lo que borrar la cuenta del autor dejaría usuario NULL, enlace NULL y etiqueta NULL (ningún caso válido). **Decisión del Architect (sin cambio de producto)**: mantener tres casos y hacer que el **borrado de cuenta escriba el marcador en la misma transacción** y **antes** del `DELETE` de `users`: `UPDATE care_log_entries SET performed_by_label = 'Usuario eliminado' WHERE performed_by_user_id = <id> AND performed_by_label IS NULL` (constante nueva `CARE_AUTHOR_DELETED_LABEL = 'Usuario eliminado'`, coherente con el patrón de `D1`; no se reutiliza «Cuidador temporal» para no atribuir a un enlace lo que fue una persona con cuenta). Se descartó el cuarto caso «todo NULL»: dejaría pasar filas sin autoría por error y vaciaría el sentido del `CHECK`. La migración del `CHECK` incluye antes un **backfill** de filas ya huérfanas por borrados previos de 012: `UPDATE care_log_entries SET performed_by_label = 'Usuario eliminado' WHERE performed_by_user_id IS NULL AND performed_by_link_id IS NULL AND performed_by_label IS NULL`. La prueba obligatoria está en `T2055`. El `CHECK` se añade tras un ciclo de despliegue con ambos tipos de filas válidos (despliegue rodante, `deploy-rolling-bloque-E.md`). |
| Reversión | `revertedBy` puede ser usuario o el mismo enlace (`reverted_by_link_id` NULL, FK SET NULL); **fallback de `B-5`**: si `reverted_at` no es nulo y ambos `reverted_by_*` son NULL (cuenta borrada o enlace purgado), la UI muestra «revertido por otra persona» sin identidad (no vacío); regla de dominio: el enlace solo revierte filas con su `performed_by_link_id`. |

**`care_link_routine_optins`** (nueva; `MAG-E-01`, `Q15-15` = A; migración `0044`/`0040` junto con `care_links`). Opt-in del titular por rutina `MEDICATION` para el enlace; **sin fila = no habilitada** (apagado por defecto). Vive en 015 para **no** tocar el contrato de rutinas de 012.
| Columna | Tipo | Restricciones |
|---|---|---|
| `routine_id` | TEXT | PK, FK `care_routines(id)` ON DELETE CASCADE (una versión nueva de la rutina es otra fila de `care_routines`, por lo que **nace deshabilitada**: `MAG-E-01` se reaplica a cada versión) |
| `enabled_by_user_id` | TEXT | NULL, FK `users(id)` ON DELETE SET NULL |
| `enabled_at` | TEXT | NOT NULL |

Solo se admiten filas para rutinas con clase `MEDICATION` (regla de dominio). Elegibilidad por enlace (dominio puro, además del opt-in): sin versión nueva en los últimos 14 días (`supersedes_routine_id`), `effective_from <= hoy`, dosis dentro del umbral de confirmación de 012 y rutina vigente. `care_log_entries` registra la hora del deshacer de medicación por enlace con `reverted_at` y autoría existentes (`MAG-E-03`); no hay columna nueva.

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
Sesión y cookies (`#110`), teléfono (`users.phone` y columnas de emergencia de 012; `#97`), invitaciones salientes **reales** (lectura derivada de tablas existentes; `#88`; la única **tabla** nueva del Bloque C es `co_owner_invitation_unresolved`; además el ámbito y la columna de `rate_limit_events` descritos arriba y el cambio de plazo de purga de 012 de 90 a 30 días para `DECLINED`/`CANCELLED`/`EXPIRED`), rutinas (`#89`).
