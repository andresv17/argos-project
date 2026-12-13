# Dictamen /rama — D-2: scene.global_quota_max 80 → 66 (Feature 023, Bloque D)

- Fecha: 2026-12-10 · Skill: /rama · Nivel: 2 (Neo) · Estado: REVIEW (no firmado, sin commit, sin push)
- Base: `specs/023-invitaciones-carne-novedades-pulido/bloque-d-replanificacion.md` §6, D-2. Directiva de Neo (Logos, 2026-12-10): defecto 66.

## Dictamen: APROBADA CON CONDICIÓN

La migración de datos es válida como UPDATE condicional idempotente en SQLite y PostgreSQL, pero **el criterio propuesto en el plan (`updated_by_user_id IS NULL`) no sirve** para detectar ediciones de administrador. Se usa en su lugar `updated_at <= applied_at` de la migración de siembra en `schema_migrations`.

## Hechos verificados en disco

| Hecho | Evidencia |
|---|---|
| Siembra `'80'` con `updated_by_user_id = NULL` | SQLite `0049_scene_email_quota_usage.sql` (ON CONFLICT DO NOTHING); PostgreSQL `0045_scene_email_quota_usage.sql` |
| Única siembra de la clave | grep en `src/`, `db/`, `migrations/`: solo esas dos migraciones; la 0021/0022 no siembran `scene.global_quota_max` |
| Las escrituras de administrador dejan `updated_by_user_id = NULL` | `sqlite-admin-repositories.ts:248-249` y `postgres-admin-repositories.ts:225,228`; el autor vive en `admin_audit_entries` (MER-09) |
| No existe columna `updated_by` ni `updated_by_user_id` fiable | `platform_parameters` solo tiene key, value, description, updated_at, updated_by_user_id (0011 / 0007) |
| El autor de una edición está en auditoría, pero auditoría tiene retención | `action = parameterUpdate`, `object_ref = key` (`admin-parameter-use-cases.ts:170`); purga `DELETE FROM admin_audit_entries WHERE occurred_at < @auditBefore` (`sqlite-unit-of-work.ts:107`). Ausencia de auditoría NO prueba que no hubo edición. |
| El migrador registra la versión tras el SQL, en la misma transacción | SQLite `sqlite-database.ts:105-115` (version = nombre con `.sql`); PostgreSQL `scripts/migrate-postgres.ts:126-134` (BEGIN, SQL, INSERT en `schema_migrations` con `applied_at` = default, COMMIT). Claves `MIGRATION_STEPS` sin `.sql`, así que la versión PG es el nombre sin `.sql` (confirmado por la clave `0026_scene_snapshot_v2`). |
| La siembra y `applied_at` de 0045 comparten la misma `now()` en PG | Ambas dentro de la transacción de 0045 |
| Próximos números libres | SQLite `0066` (última `0065_vet_link_total_023.sql`); PostgreSQL `0062` (última `0061_vet_link_total_023.sql`) |

## (1) Validez

- **SQLite: válida.** La subconsulta a `schema_migrations` devuelve `applied_at` de 0049 (ya registrada en la base). La siembra tiene `updated_at` anterior o igual a `applied_at` porque se escribe antes del INSERT en el ledger, dentro de la misma transacción. Una edición posterior tiene `updated_at` mayor.
- **PostgreSQL: válida.** Misma lógica, y la igualdad es exacta: siembra y `applied_at` usan `now()` de la misma transacción de 0045.
- **Idempotencia:** tras aplicar, `value = '66'`, así que la condición deja de cumplirse. Además el ledger impide reaplicar.
- **Fallo cerrado:** si falta la fila o falta 0049 en el ledger, la subconsulta es NULL y no se modifica nada.

## (2) Archivos propuestos

Los SQL están en **`claude/migraciones-propuestas-023-D2/`**, no en las carpetas de migraciones. Motivo: el migrador de SQLite aplica automáticamente cualquier `NNNN_*.sql` pendiente en el próximo arranque (`runMigrations`), así que dejarlos en `src/infrastructure/persistence/*/migrations/` los aplicaría a la base local de Neo al levantar la app. Al aprobarse se mueven a su destino. Esto se aparta de la instrucción literal de la tarea y queda para decisión de Neo o del orquestador.

- `claude/migraciones-propuestas-023-D2/0066_scene_global_quota_66_023.sql` (SQLite) → destino `src/infrastructure/persistence/sqlite/migrations/0066_scene_global_quota_66_023.sql`
- `claude/migraciones-propuestas-023-D2/0062_scene_global_quota_66_023.sql` (PostgreSQL) → destino `src/infrastructure/persistence/postgres/migrations/0062_scene_global_quota_66_023.sql`

SQLite (resumen; el archivo completo es el entregable):

```sql
UPDATE platform_parameters
   SET value = '66', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE key = 'scene.global_quota_max' AND value = '80' AND updated_by_user_id IS NULL
   AND updated_at <= (SELECT applied_at FROM schema_migrations WHERE version IN ('0049_scene_email_quota_usage.sql'));
```

Al mover los archivos hay que actualizar los tests que fijan la lista de migraciones (no ejecutados en esta tarea): `tests/integration/persistence/sqlite-repositories.spec.ts:148` y `:177`, `tests/integration/persistence/postgres-pool.spec.ts:104` (texto "termina en 0061"), y revisar `schema-parity.spec.ts`.

## (3) Distinguir "sin edición de administrador"

- `updated_by_user_id IS NULL`: **no discrimina.** Se deja la condición como guarda redundante, pero no como prueba.
- `updated_at` igual a la siembra: **no es una igualdad utilizable.** La hora de siembra varía por entorno y no se conoce en el SQL.
- **Criterio elegido: `updated_at <= applied_at(0049 o 0045)`.** Toda edición de administrador ocurre después de la siembra y por tanto tiene `updated_at` mayor. Una fila editada a `'80'` de forma explícita también queda excluida, que es lo deseado.
- **Alternativa descartada:** `NOT EXISTS` sobre `admin_audit_entries`. Se descarta porque la auditoría tiene purga por antigüedad: una edición antigua borrada haría que la fila pareciera "no editada" y se sobrescribiría. Es un fallo de corrupción de dato de admin, no aceptable.

**Riesgos residuales (a verificar antes de aplicar en producción):**
1. Reloj: en SQLite el `updated_at` de la app y el de la siembra usan el mismo proceso; en PostgreSQL la edición la escribe la app (reloj de la app) y `applied_at` usa el reloj de la base. Si el reloj de la app va atrasado respecto a la base, una edición reciente podría parecer anterior a la siembra. Mitigación: comprobar la sincronización de relojes (Cloud SQL / Cloud Run) o hacer la verificación de preflight de abajo.
2. Una fila creada a mano antes de 0049 (no hay rastro en el código) tendría `updated_at` anterior al ledger y se trataría como sembrada. Mitigación: el preflight.

**Preflight de solo lectura, a ejecutar en cada base real antes de aplicar (no ejecutado aquí):**
```sql
SELECT key, value, updated_by_user_id, updated_at FROM platform_parameters WHERE key = 'scene.global_quota_max';
SELECT version, applied_at FROM schema_migrations WHERE version LIKE '0049%' OR version LIKE '0045%';
SELECT occurred_at, action, object_ref FROM admin_audit_entries WHERE object_ref = 'scene.global_quota_max' ORDER BY occurred_at;
```
Se aplica solo si la fila es `'80'`, `updated_at <= applied_at` y la auditoría no muestra ediciones posteriores a la siembra (si la auditoría está vacía, no prueba nada, pero no la contradice).

## (4) Privacidad y retención

**Confirmado: la fila no contiene datos personales.** `scene.global_quota_max` es un entero de cuota global de la plataforma (`description`: "Cuota global mensual de imágenes de escena"). La migración solo lee `key`, `value`, `updated_at` y `schema_migrations`. No toca `updated_by_user_id`, que queda NULL, ni `admin_audit_entries`, que contiene identificadores de administrador y es la única parte con datos personales en el flujo. Sin logs de valores.

Nota: la verificación de edición depende de `admin_audit_entries`, que tiene purga por antigüedad (`maintenance`). La migración no la lee, así que la purga no la afecta. Sin cambios en retención.

## Puntos a corregir antes de aplicar

- **Desfase de defecto:** `bloque-d-replanificacion.md` §6 y su texto de D-2 dicen defecto 74 y 80 → 74. La directiva de Neo y el código actual (`src/domain/scene/scene-limits.ts:37`, ya en 66 en el árbol de trabajo) dicen 66. Esta migración asume 66; el plan debe actualizarse para no contradecirse.
- **Aplicación en el orden correcto:** esta migración debe quedar en el mismo despliegue que el defecto 66 del código. Si el código sube a 66 y la base sigue en 80, la base manda (la fila existente gana sobre el defecto), así que el cambio de datos es necesario y no opcional.
- **Número de migración:** 0066 (SQLite) y 0062 (PG). Si otra rama toma esos números antes del merge, renumerar.

## Recomendación

APROBAR la migración con la condición de usar `updated_at <= applied_at` (ya escrita en los dos archivos), ejecutar el preflight en cada base real, mover los archivos a su destino y actualizar los tests que fijan la lista. No se ejecutó ningún test ni se aplicó nada a ninguna base. No hubo commit ni push.
