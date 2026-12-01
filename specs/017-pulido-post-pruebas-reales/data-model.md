# Data Model: Pulido Post-Pruebas Reales (Feature 017)

Cambios de datos **mínimos y aditivos**; el resto de la feature es presentación y reglas de lectura.

## Registro de síntoma (`[GH:#126]`, `REQ-PAR17-004`)

| Campo | Tipo | Regla |
|---|---|---|
| `occurredTime` | `string \| null` (`HH:mm`, 24 h) | Opcional; solo con `category = SYMPTOM` (`null` en las demás); hora de pared del hogar (`America/Bogota`); `null` en registros previos. Validado `^([01]\d\|2[0-3]):[0-5]\d$`. Contrato: `contracts/schemas/symptom-time.schema.json` |

- **Sin DDL** (`AD-17-05`, acta `/rama` T2303): el campo vive solo en la columna `data` del `CustomParameterRecord` (SQLite `data TEXT`, PostgreSQL `data JSONB`); `symptomType`/`severity` ya siguen ese patrón. La «migración aditiva» es de **compatibilidad de lectura** (ausente = `null`). Memoria replica el campo. Solo si se decidiera una columna indexada (Caso B) la numeración libre sería SQLite `0048` y PostgreSQL `0044`, sin editar `0047`/`0043`.
- Orden de listado: fecha descendente, luego `occurredTime` descendente (los `null` al final de su día).
- Respaldo: sobre `3.4.0` (`contracts/schemas/backup-envelope-v34.schema.json`); `liftEnvelopeV33ToV34` deja `occurredTime: null` en registros antiguos; `1.0.0`..`3.3.0` siguen importando; un `3.4.0` en una build previa se rechaza (`ERR-BACKUP-VERSION-UNSUPPORTED`). No se expone en enlaces públicos ni resumen clínico compartido.

## Crear/editar Tipi con mascotas (`[GH:#120]`, `REQ-MPT17-003`)

- Entrada opcional `petIds: uuid[]` (`minItems 1`, `maxItems 20` = tope de **petición**, no límite de producto: no existe tope de mascotas por Tipi; únicos). Sin tabla nueva: reutiliza la asignación mascota↔hogar existente. Contrato: `contracts/openapi/households-pets.openapi.yaml` (`createHousehold` con `petIds`; `assignPetsToHousehold` en lote para editar).
- Regla: cada `petId` debe ser propia (rol efectivo `OWNER`: titular o co-propietario `ACTIVE`, `REQ-OWN12-007`) del solicitante; todo o nada en la misma UoW (`INV-MPT17-001`); 404 `ERR-PET-NOT-FOUND` / 403 `ERR-ACC-FORBIDDEN` uniformes.

## Alertas (`[GH:#119]`, `INV-BUG17-001`)

- Sin cambio de esquema ni de catálogo. Regla de lectura (`AD-17-01`): un rol sin `READ_ALERTS` (`READER`) recibe `alertsSummary` neutro y `alert: null` por registro, resuelto antes de `keepsCard`/orden/conteos (`INV-BUG17-002`); `OWNER`/`ADMIN`/`CAREGIVER` sin cambio.

## Cuota y límites de escenas (`[GH:#119]`, `REQ-BUG17-001` REABIERTO, A2)

- **Retirado**: el cambio `scene.schema.json` 1.3.0 → 1.4.0 (`SceneQuota.limitedByGlobal`) y `remaining = min(hogar, global)` (orden de Neo, `AD-17-09`, `T2411`); no hay cambio de esquema en 006 salvo las enmiendas propuestas (`enmiendas-propuestas-a2.md`).
- **Parámetros** (`platform_parameters`, sin DDL de tabla; 11 claves de `contracts/schemas/scene-limits.schema.json`): `scene.monthly_cap_micro_usd` (5 000 000), `scene.cost_micro_usd.gemini-2.5-flash-image` (45 000), `scene.cost_micro_usd.gemini-3.1-flash-image` (75 000), `scene.global_quota_max` (semilla **80**, `Q17-A2-01`), `scene.user_quota.max` (5), `scene.user_quota.period` (`MONTH`), `scene.limit.failed_per_user_scene_day` (10), `scene.limit.closed_without_call_per_user_scene_day` (20), `scene.limit.attempts_per_user_day` (15), `scene.limit.cooldown_seconds` (60), `scene.limit.max_pets` (8). Autor de la última edición: de `admin_audit_entries` (sin valores).
- **Migración aditiva (Nivel 2, `Q17-A2-03`)**: `scene_attempts.provider_cost_micro_usd INTEGER NULL` (SQLite `0048`, PostgreSQL `0044`; el costo vigente en el momento de la llamada; `NULL` = intento sin llamada o previo). Paridad en los 3 motores.
- **Contadores por usuario** (`INV-BUG17-007`): consumo de cuota por `(user_id, window_key)`; intentos del actor, fallos y cerrados por `(user_id, scene_id)` desde `scene_attempts.actor_user_id` en ventana móvil de 24 h; el consumo previo por hogar no se migra (`Q17-A2-04`). `window_key`: `YYYY-MM`, `YYYY-Www` o `YYYY-MM-DD` según el período.
- Cupo global: contador `scene.global_quota_used.YYYY-MM` existente; devolución idempotente por intento (`INV-BUG17-005`).

## Historial de rutinas (`[GH:#123]`, `REQ-CUI17-001`)

- Sin tabla nueva: lectura de rutinas con estado inactivo/finalizado y sus tomas dentro de la retención vigente (`Q17-05`). Si el repositorio hoy filtra solo rutinas activas, se añade una lectura (`includeInactive`) acotada y paginada.
