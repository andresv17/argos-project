# Data Model — Feature 022
Migraciones aditivas por motor (PG `0052`, `0053`; SQLite `0056`, `0057`). Sin cambios a tablas existentes. Todo propuesto hasta la firma de Neo.

## `ai_usage` (E, G) — solo contadores, nunca texto (INV-022-004)
`scope TEXT CHECK IN ('OWNER','VET')`, `subject_key TEXT` (OWNER: `user_id`; VET: hash SHA-256 del token, nunca el token), `day DATE` (día civil `America/Bogota`), `count INTEGER NOT NULL`, PK `(scope, subject_key, day)`. Más una fila global `scope='GLOBAL'`, `subject_key=''`. Consumo atómico (`INSERT … ON CONFLICT … DO UPDATE … WHERE count < tope`). Retención 35 días (barrido).

## `ai_consents` (E)
`user_id`, `notice_version`, `granted_at`; PK `(user_id, notice_version)`. Reutiliza el patrón de consentimiento de escena; sin datos de la mascota.

## `suggestion_groups` (F)
`id`, `status` (6 valores cerrados), `priority` (`P0..P3` o NULL), `category` (5 valores), `title` (generado por IA o recortado; solo `/admin`), `public_title` (curado; NULL = no público), `merged_into` (FK propia o NULL), `embedding` (`REAL[]` PG / JSON `TEXT` SQLite, NULL si no se pudo calcular), `classification_status` (`DONE|PENDING|FAILED`), `classification_attempts`, `created_at`, `updated_at`. Índice por `status`.

## `suggestions` (F)
`id`, `user_id` (FK; `ON DELETE CASCADE` para el derecho al olvido), `group_id` (FK), `body` (texto, ≤ 1 000 caracteres; **dato personal indirecto**: solo `/admin` y propio usuario), `operator_id`, `created_at`. Índices `(user_id, created_at)` y `group_id`. Demanda del grupo = `COUNT(DISTINCT user_id)` de sus sugerencias y de las de grupos fusionados en él.

## `suggestion_operators` (F)
`id`, `name`, `message` (≤ 600), `photo_object_id` (medios, prefijo `suggestions/`), `position`, `active`, `created_at`. Cabecera: foto `EquipoCompleto` y texto en parámetros (`suggestions.header_text`) y en el mismo almacén de medios.

## Parámetros de catálogo (plataforma)
(La cuota de IA es por usuario y día, no por mascota ni por ubicación; el selector de Manada no añade tablas ni columnas y no persiste la mascota elegida ni el texto.)

`ai.owner.enabled`, `ai.vet.enabled`, `ai.owner.daily_quota`, `ai.vet.daily_quota`, `ai.global_daily_cap`, `ai.model`, `ai.embedding_model`, `ai.max_output_tokens`, `suggestions.enabled`, `suggestions.daily_limit`, `suggestions.pending_cap`, `suggestions.header_text` (AD-22-10).

## Sin datos persistentes
#157, #154 (usa avatar existente), #155 (caché solo en memoria y cabeceras HTTP), #151 (copy y constantes).
