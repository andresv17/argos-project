# Data Model — Feature 022
Migraciones aditivas por motor (PG `0052`, `0053`; SQLite `0056`, `0057`). Sin cambios a tablas existentes. Todo propuesto hasta la firma de Neo. Decisiones de Neo (2026-12-07) incorporadas: D22-14 (retención y borrado), D22-16 (consentimiento por propósito), topes de costo, F2 sin barrido de reintento, operadores = texto de cara al usuario, Bloque G diferido (sin `ai.vet.*` ni scope `VET`).

## `ai_usage` (E) — solo contadores y costo, nunca texto (INV-022-004)
`scope TEXT CHECK IN ('OWNER','GLOBAL','COST')`, `subject_key TEXT` (OWNER: `user_id`; GLOBAL: `''`; COST: función `ASSISTANT|SUGGESTIONS`, y `VET` cuando se retome el Bloque G), `day DATE` (día civil `America/Bogota`), `kind TEXT NOT NULL DEFAULT 'CALL' CHECK IN ('CALL','REFUSAL')` (los rechazos del dominio con llamada al LLM, REQ-IAD22-010, se cuentan en filas `kind='REFUSAL'` con el mismo `scope='OWNER'` y tope propio 3× la cuota diaria), `count INTEGER NOT NULL`, `cost_micros INTEGER NOT NULL DEFAULT 0` (costo estimado en micro-USD, solo filas `COST`), PK `(scope, subject_key, day, kind)`. Fila global `GLOBAL` = tope de **150 consultas/día**; filas `COST` = tope en USD (`ai.monthly_usd_cap`, alerta y corte; asistente y sugerencias cuentan, veterinario también cuando exista). Consumo atómico (`INSERT … ON CONFLICT … DO UPDATE … WHERE count < tope`). Sin FK (la clave OWNER es texto): **borrado explícito de las filas OWNER del usuario al eliminar la cuenta** (INV-022-009). Retención 35 días (barrido).

## `ai_consents` (E, F2)
`user_id` (**FK a la cuenta, `ON DELETE CASCADE`**), `purpose TEXT CHECK IN ('ASSISTANT','SUGGESTIONS')` (D22-16), `notice_version`, `granted_at`; PK `(user_id, purpose, notice_version)`. Reutiliza el patrón de consentimiento de escena; sin datos de la mascota.

## `suggestion_groups` (F)
`id`, `status` (6 valores cerrados), `priority` (`P0..P3` o NULL), `category` (5 valores), `title` (generado por IA o recortado del cuerpo, ambos texto derivado del autor; solo `/admin`), `public_title` (curado; NULL = no público), `merged_into` (FK propia, **`ON DELETE SET NULL`**, o NULL), `embedding` (`REAL[]` PG / JSON `TEXT` SQLite, NULL si no se pudo calcular o se anuló), `classification_status` (`DONE|UNCLASSIFIED`; sin intentos ni reintento automático, H-03: el administrador clasifica a mano), `created_at`, `updated_at`. Índice por `status`. **Un grupo sin sugerencias vinculadas se borra** (con `embedding`, `title` y `public_title`); «sin autores» incluye los autores de los grupos fusionados en él (recursivo), de modo que un destino no se borra mientras una fuente fusionada conserve autores; si conserva otros autores, `embedding` y `title` (generado **o recortado**) se anulan al borrarse una de sus sugerencias (D22-14, REQ-SUG22-012).

## `suggestions` (F)
`id`, `user_id` (FK; `ON DELETE CASCADE`: el borrado de la cuenta borra la sugerencia y su texto, sin desvinculación), `group_id` (FK), `body` (texto, ≤ 1 000 caracteres; **dato personal indirecto**: solo `/admin` sin autor ni correo y el propio usuario), `created_at`. **Sin `operator_id`**: la BD no asocia al usuario con el personaje de presentación mostrado. Índices `(user_id, created_at)` y `group_id`. Retención **12 meses** desde `created_at`, constante `SUGGESTION_RETENTION_MONTHS = 12` en código (no parámetro de `/admin`, H-12). Demanda del grupo = `COUNT(DISTINCT user_id)` de sus sugerencias y de las de grupos fusionados en él.

## `suggestion_operators` (F) — personajes de presentación
`id`, `name` (nombre de presentación configurable), `message` (≤ 600), `photo_object_id` (medios, prefijo `suggestions/`), `position`, `active`, `created_at`. **Texto de cara al usuario, no personas reales**: sin identidad, correo ni dato personal de ningún operador. Cabecera: foto `EquipoCompleto` y texto en parámetros (`suggestions.header_text`) y en el mismo almacén de medios.

## `suggestion_groups.public_description` (H, aditivo)
Columna nullable `public_description TEXT` (≤ 300; una línea; PG siguiente número libre `0055`, SQLite `0059`, a confirmar por `/keymaker`). Texto curado por el administrador (no derivado del autor); se borra con el grupo y no se anula cuando el grupo conserva autores. Sin cambio de retención (INV-022-008). Contrato `suggestions` 0.4.0 `DRAFT`.

## Matriz de retención por tabla (D22-14; definitiva en T3281, valida `/rama` en T3205)
| Tabla | Dato | Retención | Borrado con la cuenta | Mecanismo |
|---|---|---|---|---|
| `ai_usage` OWNER | contadores por usuario/día | 35 días | sí, **explícito** (sin FK) | borrado en la transacción de baja de cuenta + barrido de 35 días |
| `ai_usage` GLOBAL/COST | contadores y costo agregado, sin dato personal | 35 días | no aplica | barrido de 35 días |
| `ai_consents` | versión y fecha de consentimiento | mientras exista la cuenta | sí | `ON DELETE CASCADE` |
| `suggestions` | texto (`body`) | 12 meses (constante) | sí | `ON DELETE CASCADE` + barrido diario de mantenimiento (plazo ≤ 24 h) |
| `suggestion_groups` | `embedding`, `title`, `public_title`, `public_description`, estado | hasta quedarse sin autores | sí, si queda sin autores | borrado del grupo; derivados (`embedding`, `title` generado o recortado) anulados si continúa; grupos fusionados cuentan como autores |
| `suggestion_operators` | nombre de presentación, mensaje, foto | indefinida (sin dato personal) | no aplica | gestión en `/admin` |
| Asistente (preguntas/respuestas) | **no se persiste** | 0 | no aplica | INV-022-004 (sin tabla, sin web storage, sin logs) |
| Copias de la BD (`dumps/` en GCS) | respaldos que pueden contener los datos anteriores | 14 días (`soft delete = 0 s`) | no directo; rota por plazo | regla de retención del bucket (H-08 CERRADO 2026-12-08) |
| Historial de recuperación de Neon (PITR) | cambios recientes de la rama `production` | 6 horas; sin ramas de respaldo, snapshots ni exportaciones programadas | no directo; expira solo | ventana PITR de Neon (H-08 CERRADO 2026-12-08) |
| Registros técnicos (Cloud Logging `_Default`) | sin texto de preguntas ni sugerencias | 30 días | no aplica | retención del sumidero `_Default` (H-08 CERRADO 2026-12-08) |

Re-*embedding* (`ai.embedding_model` cambia): usa solo los textos vivos de las sugerencias del grupo; un vector anulado no se reconstruye con texto ya borrado.

## Parámetros de catálogo (plataforma)
(La cuota de IA es por usuario y día, no por mascota ni por ubicación; el selector de Manada no añade tablas ni columnas y no persiste la mascota elegida ni el texto.)

`ai.owner.enabled`, `ai.owner.daily_quota`, `ai.global_daily_cap` (inicial 150), `ai.monthly_usd_cap`, `ai.usd_alert_threshold`, `ai.model` (inicial Flash-Lite 3.1), `ai.embedding_model`, `ai.max_output_tokens`, `suggestions.enabled`, `suggestions.daily_limit`, `suggestions.pending_cap`, `suggestions.header_text` (AD-22-10), `ai.owner.system_prompt` y `ai.vet.system_prompt` (Bloque H: STRING 20..2000, defecto = texto del código, bloque editable del prompt; el sobre de seguridad NO es parámetro, INV-022-011). Sin `ai.vet.*` (Bloque G diferido). La retención de sugerencias **no** es parámetro.

## Sin datos persistentes
#157, #154 (usa avatar existente), #155 (caché solo en memoria y cabeceras HTTP), #151 (copy y constantes).

## Enmienda E1 (`DRAFT`, 2026-12-09; solo cobra efecto con la firma de Neo en T3431; revisión previa de `/rama`, T3432)
Migraciones aditivas, siguientes números libres por motor (PG `0056`, SQLite `0060`; a confirmar por `/keymaker`).

### `ai_assistant_turns` (nueva, D22-17) — **texto de preguntas y respuestas** (sustituye a la fila «Asistente (preguntas/respuestas): no se persiste» de la matriz)
`id` (uuid), `user_id` (**FK a la cuenta, `ON DELETE CASCADE`**), `pet_id` (**FK a la mascota, `ON DELETE CASCADE`**), `question TEXT` (≤ 500), `answer TEXT` (≤ 4000; salida del modelo o rechazo fijo del servidor), `refused BOOLEAN`, `created_at`. Índice `(user_id, pet_id, created_at)` y `(created_at)` para el barrido. Sin `ClinicalSummary`, sin identificadores del modelo ni del proveedor. Retención: **N turnos o D días, lo primero** (`ai.owner.history_max_turns` 10, `ai.owner.history_retention_days` 30). Borrado: al insertar (excedentes y vencidos del par usuario/mascota), lectura que no sirve vencidos, barrido diario ≤ 24 h, retiro del consentimiento de IA (todas las filas del usuario), baja de cuenta (cascade + borrado explícito probado), baja de mascota (cascade), `DELETE .../history`. **Nunca** en `ai_usage`, auditoría ni logs. Asistente del veterinario por enlace: sin tabla.

### `ai_consents` (cambio aditivo, D22-19)
`purpose` admite además `'AI'` (consentimiento único, `notice_version = 'ai-1'`). PG: `DROP`/`ADD CONSTRAINT` del `CHECK`; SQLite: reconstrucción de tabla con copia. Las filas antiguas `ASSISTANT`/`SUGGESTIONS` no se migran ni se reutilizan (el aviso anterior decía «no guardamos tus preguntas») y se borran al retirar. El consentimiento de escena de 006 conserva su tabla.

### Parámetros nuevos (admin 1.13.0, `DRAFT`)
`ai.owner.history_max_turns` (INTEGER, defecto 10, 1..50) y `ai.owner.history_retention_days` (INTEGER, defecto 30, 1..365).

### Borrado al perder el acceso y auditoría de IA (condiciones C4 y C6 de `/rama`, `DRAFT`)
- **`ai_assistant_turns` y pérdida de acceso (D22-20, REQ-IAD22-024)**: se borran las filas de `(user_id, pet_id)` **en la misma transacción** que la salida o expulsión del hogar, la pérdida de titularidad o de Propietario Legal, la eliminación de la mascota o la transferencia. Prueba PG y SQLite (T3452).
- **Retiro del consentimiento (REQ-IAD22-023)**: además de borrar turnos, fija `revokedAt` en los `SceneConsent` de 006 del usuario, purga imágenes con `media_deletion_queue` (REQ-ESC6-025) y anula `embedding`/título generado de los grupos con sugerencias del usuario (texto y `public_title` se conservan).
- **Sugerencias**: el usuario puede borrar las propias (`DELETE /api/suggestions/mine/{suggestionId}`, REQ-SUG22-018).
- **Fila de auditoría de IA (matriz)**: `admin_audit_entries` y `ai_usage` registran solo acción, identificador y recuentos; **nunca** texto de preguntas, respuestas ni sugerencias (INV-022-016). Canario en T3450. Ningún endpoint de `/admin`, soporte o exportación lee `ai_assistant_turns` (INV-022-017). Cifrado de columna: no en esta entrega (se revisa por C2.4); cifrado en reposo de Neon/GCS = verificación externa pendiente.

### Matriz de retención (filas nuevas o cambiadas; texto en `ai-notice-unified.md` §4)
`ai_assistant_turns`: N turnos o D días, borrado con la cuenta sí. **Copias (`dumps/` 14 días, PITR 6 h)** pueden contener estas filas: `/rama` declara o acepta. `ai_consents`: añade propósito `AI`.
