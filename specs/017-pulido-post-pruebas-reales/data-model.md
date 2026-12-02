# Data Model: Pulido Post-Pruebas Reales (Feature 017)

Cambios de datos **mínimos y aditivos**; el resto de la feature es presentación y reglas de lectura.

## Registro de síntoma (`[GH:#126]`, `REQ-PAR17-004`)

| Campo | Tipo | Regla |
|---|---|---|
| `occurredTime` | `string \| null` (`HH:mm`, 24 h) | Opcional; solo con `category = SYMPTOM` (`null` en las demás); hora de pared del hogar (`America/Bogota`); `null` en registros previos. Validado `^([01]\d\|2[0-3]):[0-5]\d$`. Contrato: `contracts/schemas/symptom-time.schema.json` |

- **Sin DDL** (`AD-17-05`, acta `/rama` T2303): el campo vive solo en la columna `data` del `CustomParameterRecord` (SQLite `data TEXT`, PostgreSQL `data JSONB`); `symptomType`/`severity` ya siguen ese patrón. La «migración aditiva» es de **compatibilidad de lectura** (ausente = `null`). Memoria replica el campo. Solo si se decidiera una columna indexada (Caso B) la numeración libre sería SQLite `0048` y PostgreSQL `0044`, sin editar `0047`/`0043`.
- **Entrada (`AD-17-35`)**: `CreateCustomParameterInputV17`/`UpdateCustomParameterInputV17` (mismo archivo) admiten `occurredTime` opcional-nullable solo con `SYMPTOM`; crear: ausente = sin hora; PATCH: omitida = conserva, `null` = borra. Sin DDL ni columna; el listado y el respaldo `3.4.0` no cambian.
- Orden de listado: fecha descendente, luego `occurredTime` descendente (los `null` al final de su día).
- Respaldo: sobre `3.4.0` (`contracts/schemas/backup-envelope-v34.schema.json`); `liftEnvelopeV33ToV34` deja `occurredTime: null` en registros antiguos; `1.0.0`..`3.3.0` siguen importando; un `3.4.0` en una build previa se rechaza (`ERR-BACKUP-VERSION-UNSUPPORTED`). No se expone en enlaces públicos ni resumen clínico compartido.

## Crear/editar Tipi con mascotas (`[GH:#120]`, `REQ-MPT17-003`)

- Entrada opcional `petIds: uuid[]` (`minItems 1`, `maxItems 20` = tope de **petición**, no límite de producto: no existe tope de mascotas por Tipi; únicos). Sin tabla nueva: reutiliza la asignación mascota↔hogar existente. Contrato: `contracts/openapi/households-pets.openapi.yaml` (`createHousehold` con `petIds`; `assignPetsToHousehold` en lote para editar).
- Regla: cada `petId` debe ser propia (rol efectivo `OWNER`: titular o co-propietario `ACTIVE`, `REQ-OWN12-007`) del solicitante; todo o nada en la misma UoW (`INV-MPT17-001`); 404 `ERR-PET-NOT-FOUND` / 403 `ERR-ACC-FORBIDDEN` uniformes.

## Alertas (`[GH:#119]`, `INV-BUG17-001`)

- Sin cambio de esquema ni de catálogo. Regla de lectura (`AD-17-01`): un rol sin `READ_ALERTS` (`READER`) recibe `alertsSummary` neutro y `alert: null` por registro, resuelto antes de `keepsCard`/orden/conteos (`INV-BUG17-002`); `OWNER`/`ADMIN`/`CAREGIVER` sin cambio.

## Cuota y límites de escenas (`[GH:#119]`, `REQ-BUG17-001` REABIERTO, A2)

- **Retirado**: el cambio `scene.schema.json` 1.3.0 → 1.4.0 (`SceneQuota.limitedByGlobal`) y `remaining = min(hogar, global)` (orden de Neo, `AD-17-09`, `T2411`); no hay cambio de esquema en 006 salvo las enmiendas propuestas (`enmiendas-propuestas-a2.md`).
- **Parámetros** (`platform_parameters`, sin DDL de tabla; 11 claves de `contracts/schemas/scene-limits.schema.json`; `AD-17-39`/`AD-17-40`, Enmienda 017-A): `scene.monthly_cap_micro_usd` (techo mensual **único**; semilla/defecto 5 000 000 como valor inicial, sin máximo de política, cota técnica `1..9 007 199 254 740 991`); la fila `scene.monthly_cap_absolute_micro_usd` (`AD-17-27`) **se retira del catálogo y queda inerte** si existe en BD (no se lee, no se aplica, no se borra; sin migración destructiva), `scene.cost_micro_usd.gemini-2.5-flash-image` (45 000), `scene.cost_micro_usd.gemini-3.1-flash-image` (75 000), `scene.global_quota_max` (semilla **80** como **fila sembrada por migración** y defecto 80 en código, rango `1..5 000 000`, `AD-17-29`), `scene.user_quota.max` (5), `scene.user_quota.period` (`MONTH`), `scene.limit.failed_per_user_scene_day` (10), `scene.limit.closed_without_call_per_user_scene_day` (20), `scene.limit.attempts_per_user_day` (15), `scene.limit.cooldown_seconds` (60), `scene.limit.max_pets` (8). Autor de la última edición: de `admin_audit_entries` (sin valores). **Fila ausente = defecto de código; presente e inválida = fallo cerrado** (`AD-17-28`).
- **Migración aditiva (Nivel 2, `Q17-A2-03`)**: `scene_attempts.provider_cost_micro_usd INTEGER NULL` (SQLite `0048`, PostgreSQL `0044`; el costo vigente en el momento de la llamada; `NULL` = intento sin llamada o previo). Paridad en los 3 motores.
- **Contadores por usuario** (`INV-BUG17-007`): consumo de cuota por `(user_id, window_key)`; intentos del actor, fallos y cerrados por `(user_id, scene_id)` desde `scene_attempts.actor_user_id` en ventana móvil de 24 h; el consumo previo por hogar no se migra (`Q17-A2-04`). `window_key`: `YYYY-MM`, `YYYY-Www` o `YYYY-MM-DD` según el período.
### Cuota por correo — `scene_email_quota_usage` (`REQ-BUG17-014`, `AD-17-30`) — dictamen `/rama` 2026-12-01 APLICADO; migraciones y secreto firmados por Neo (Nivel 2)

Reemplaza a `scene_quota_carry` como fuente del consumo de la cuota propia; **no** referencia `users`, `households`, `home_scenes` ni `scene_attempts` (sin FK, sin `ON DELETE CASCADE`), por lo que borrar y recrear un hogar, o sus escenas e intentos, no la altera.

| Columna | Tipo | Regla |
|---|---|---|
| `email_key` | `TEXT NOT NULL` | `HMAC-SHA256(ARGOS_SCENE_QUOTA_HMAC_SECRET, "mail:" + correo normalizado en minúsculas y sin espacios)` en hex minúsculas (64 caracteres); usuario sin correo: `HMAC(secreto, "user:" + userId)`. **Nunca el correo en claro.** CHECK SQLite `length(email_key) = 64 AND email_key NOT GLOB '*[^0-9a-f]*'`; PostgreSQL `email_key ~ '^[0-9a-f]{64}$'`. El correo se normaliza igual que el de identidad (sin quitar puntos de Gmail) y se calcula en memoria y se descarta |
| `window_key` | `TEXT NOT NULL` | `YYYY-MM`, `YYYY-Www` o `YYYY-MM-DD` según `scene.user_quota.period` (mismos formatos de hoy) |
| `consumed_generations` | `INTEGER NOT NULL` | `CHECK (consumed_generations >= 0)`; se incrementa solo con una publicación exitosa (`INV-ESC6-004`) con `UPDATE ... SET consumed = consumed + 1 WHERE consumed < max` atómico tras `INSERT ... ON CONFLICT DO NOTHING` (mismo patrón que el cupo global) |
| `updated_at` | `TEXT`/`TIMESTAMPTZ NOT NULL` | Instante ISO UTC |

- **Clave primaria** `(email_key, window_key)`; índice por `window_key` para la purga. SQLite `STRICT`; PostgreSQL `TEXT`/`INTEGER`/`TIMESTAMPTZ`.
- **Migración aditiva (Nivel 2, APROBADA por Neo tras el dictamen de `/rama`)**: SQLite `0049_scene_email_quota_usage.sql`, PostgreSQL `0045_scene_email_quota_usage.sql`; solo `CREATE TABLE` e índice, sin editar `0013`/`0048`/`0044`, sin backfill (`Q17-A2-04`: el consumo previo por hogar no se migra; el secreto **nunca** entra en SQL ni en migraciones; el despliegue reinicia la cuota de la ventana en curso, nota de versión), paridad en memoria/SQLite/PostgreSQL. `scene_quota_carry` queda sin uso nuevo (no se elimina en 017). La migración también siembra `scene.global_quota_max = 80` en `platform_parameters` con `INSERT ... ON CONFLICT DO NOTHING` (`AD-17-29`) **si** `/keymaker` la incorpora en `0049`/`0045` en lugar de la semilla de arranque (decisión de implementación, un solo mecanismo).
- **Secreto dedicado (autorizado por Neo)**: `ARGOS_SCENE_QUOTA_HMAC_SECRET`, >= 32 bytes decodificados en hex, generado localmente, en Secret Manager (`terraform/secret_manager.tf`) y Cloud Run; nunca en la imagen ni en `.env` versionado. **Arranque cerrado** fuera de `NODE_ENV=test` si falta o es inválido; sin fallback a hash sin clave; no se reutiliza ni se deriva (HKDF) de `ARGOS_AUDIT_HMAC_SECRET`. **Rotación**: solo por incidente de fuga; reinicia la cuota de la ventana en curso para todos (no se puede recalcular sin el correo); procedimiento Nivel 2 anotado en la auditoría de `/admin`; no rompe la restauración de auditoría.
- **Al borrar la cuenta** (dictamen `/rama`): clave `mail:` = opción **A**, la fila no se borra (no hay FK) y **permanece solo hasta el fin de su ventana** (`window_key` pasado), cuando la purga `/internal/maintenance`; así borrar y recrear con el mismo correo no reinicia la cuota (`EDGE-017-021`). Clave `user:<userId>` (cuenta sin correo) = opción **B**: `DeleteAccountUseCase` borra la fila con la cuenta. La tabla **no entra** en el respaldo exportable (sobre 3.4.0 sin cambio de versión) ni en el resumen compartido, no aparece en logs, auditoría, errores ni respuestas HTTP y no contiene el correo en claro. Ambas claves son dato personal seudonimizado.
- **Runbook REQ-PG-016** (`terraform/README.md`, paso 3 de restauración): la tabla **no tiene FK**, por lo que la cascada de borrado de hogar/cuenta **no la limpia**; tras restaurar un `pg_dump` puede reaparecer una fila de una cuenta borrada después del dump dentro de su ventana (riesgo aceptado), y se purga por ventana vencida sin acción manual. Restaurar sin el mismo secreto deja las filas inservibles (cuota en cero) sin exponer datos.
- Cambio de correo: nueva clave, consumo previo no transferido (efecto conocido).
- Cupo global: contador `scene.global_quota_used.YYYY-MM` existente; devolución idempotente por intento (`INV-BUG17-005`).

## Historial de rutinas (`[GH:#123]`, `REQ-CUI17-001`)

- Sin tabla nueva: lectura de rutinas con estado inactivo/finalizado y sus tomas dentro de la retención vigente (`Q17-05`). Si el repositorio hoy filtra solo rutinas activas, se añade una lectura (`includeInactive`) acotada y paginada.
