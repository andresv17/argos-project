# Despliegue rodante — Bloque E (Enlace temporal de cuidador, Opción B)

> **Feature**: 015 · **Bloque**: E `[GH:#90]` · **Tarea**: T2051 (`/link`) · **Estado**: `DRAFT` (plan; no ejecutado)
> **Autor**: `/link` (T2051) · **Dictámenes dependientes**: T2000, T2003 (`/rama`, condición B-C), `/maggie` (T2051, parte clínica)
> **Trazabilidad**: REQ-ENL15-003, REQ-ENL15-004, REQ-ENL15-008, REQ-ENL15-009, NFR-015-002, ADR-015-06, `A-1`, `D1`, `N-1`
> **Alcance**: solo plan. No se ejecuta nada en la nube, no hay `git push`, no se toca `src/`, `tests/`, contratos ni `tasks.md`.

---

## 1. Resumen para Neo

- El Bloque E añade un **cambio aditivo** en `care_log_entries` (dos columnas nulables y una FK) y una **tabla nueva** `care_links`. Es un cambio sin pérdida de datos, legible por la revisión anterior.
- El **`CHECK` de autoría** (tres casos válidos, `A-1`) es el único paso con riesgo: si se aplica mientras existe una instancia sin el marcador «Usuario eliminado», esa instancia **no podrá borrar cuentas** que tengan registros de cuidado. Por eso el `CHECK` va en una **segunda liberación**, separada, con compuerta explícita.
- Nombres de migración **corregidos respecto a la tarea**: la tarea y la petición mencionaban `0043` (SQLite) y `0039` (PostgreSQL), pero **esos números ya están ocupados en disco** por `0043_invitaciones_enviadas_015.sql` y `0039_invitaciones_enviadas_015.sql` (Bloque C). Los números libres son:
  - SQLite: `0044_care_links.sql` (fase 1) y el paso de `CHECK` de fase 2 con número siguiente libre al desplegarse.
  - PostgreSQL: `0040_care_links.sql` (fase 1) y el paso de `CHECK` de fase 2 con número siguiente libre al desplegarse.
  - `data-model.md` §Bloque E, `spec.md` y T2055 ya dicen `0044` / `0040` (corregido por `/architect` el 2026-11-29; sin otra colisión en disco: SQLite llega a `0043`, PostgreSQL a `0039`).

## 2. Hechos verificados en disco (base del plan)

| Hecho | Evidencia |
|---|---|
| Última migración SQLite en disco: `0043_invitaciones_enviadas_015.sql` | `src/infrastructure/persistence/sqlite/migrations/` |
| Última migración PostgreSQL en disco: `0039_invitaciones_enviadas_015.sql` | `src/infrastructure/persistence/postgres/migrations/` |
| `care_log_entries.performed_by_user_id` es `ON DELETE SET NULL` (SQLite y PG) | `0039_care_mode.sql:47`, `postgres/0035_care_mode.sql:47` |
| Precedente SQLite: cambios de `CHECK` en `care_log_entries` se hicieron con **triggers aditivos**, no con reconstrucción de tabla | `sqlite/migrations/0040_care_dose_unit_sin_iu.sql:4` |
| El workflow `deploy-argos.yml` ejecuta el job `migrate` (Neon directo) **antes** del job `deploy`, y el `deploy` crea la revisión con `--no-traffic`, la prueba (smoke) y luego promueve con `update-traffic --to-revisions NEW=100` | `.github/workflows/deploy-argos.yml` líneas 111–141, 301–341 |
| Rollback automático a la revisión que tenía el 100 % (`PREV_REVISION`) si falla el smoke | `deploy-argos.yml` líneas 250–254, 347–353 |
| `eraseAccountInTransaction` es el punto único de borrado (ambas vías) | `src/application/use-cases/account-use-cases.ts:186` |
| Terraform: `cloud_run.tf` no fija tráfico en el recurso; el tráfico lo gestiona el workflow | `terraform/cloud_run.tf:15,62-65` |
| Contratos públicos: `POST /care-links/open`, `POST /care-links/log`, `POST /care-links/log/revert` (token en el **cuerpo**, D5); gestión `/pets/{petId}/care-links[/{linkId}]` con sesión | `specs/015-.../contracts/openapi/care-links.openapi.yaml` |

**Consecuencia clave**: el `migrate` del pipeline se ejecuta en **cada** push a la rama de despliegue y aplica **todas** las migraciones pendientes de `migrations/`. Por tanto, **el `CHECK` nunca puede estar en un archivo de migración que llegue en la misma liberación que la fase 1**, ni en una liberación que se despliegue mientras una revisión anterior siga con tráfico.

## 3. Fases del despliegue

### Fase 1 — Aditiva y convivencia (liberación A)

Contenido:
1. `0044_care_links.sql` (SQLite) y `0040_care_links.sql` (PostgreSQL), **en paridad** (`NFR-015-002`):
   - `CREATE TABLE care_links` (estado derivado; `token_hash` con `UNIQUE`; índice `(pet_id, expires_at)`; sin `label` en claro en auditoría).
   - `ALTER TABLE care_log_entries ADD COLUMN performed_by_link_id TEXT NULL REFERENCES care_links (id) ON DELETE SET NULL`.
   - `ALTER TABLE care_log_entries ADD COLUMN performed_by_label TEXT NULL`.
   - `revoke_reason` incluido en `CREATE TABLE care_links` según `data-model.md`.
   - `CREATE TABLE care_link_routine_optins` (opt-in de medicación por rutina, apagado por defecto, `MAG-E-01`; aditiva, sin efecto sobre filas existentes).
   - Índices nuevos. **Sin** `CHECK` de autoría. **Sin** `UPDATE` masivo. **Sin** `DROP` ni reconstrucción de `care_log_entries`.
2. Código nuevo de la liberación A:
   - Marcador en `eraseAccountInTransaction` (`account-use-cases.ts:186`): antes de `repositories.users.delete`, las filas de `care_log_entries` con `performed_by_user_id = userId` pasan a `performed_by_label = 'Usuario eliminado'` **en la misma transacción**. Ambas vías de borrado (`DeleteAccountUseCase`, `DeleteAccountWithGoogleUseCase`) pasan por ella.
   - Escritura de `performed_by_label` al registrar por enlace; purga por lotes idempotente (`CARE_LINK_PURGED_LABEL = 'Cuidador temporal'`).
   - Rutas públicas (sección 5).

Condiciones de entrada:
- [ ] `T2052`–`T2054` en verde (dominio, contrato, seguridad) y `T2055` con la numeración corregida.
- [ ] Ninguna migración con `CHECK` de autoría dentro de la liberación A.

### Pausa de convivencia (obligatoria entre A y B)

- Desde que la liberación A recibe el 100 % del tráfico, **ninguna revisión anterior a A puede volver a recibir tráfico** salvo rollback de emergencia (sección 7).
- Duración mínima: hasta que (a) la revisión de A tenga el 100 % del tráfico durante al menos un ciclo completo de mantenimiento (purga) y (b) `gcloud run revisions list` no muestre revisiones anteriores con tráfico ni instancias activas.
- Confirmar que no quedan **trabajos asíncronos** de la revisión anterior (Cloud Tasks / Scheduler apuntando a una revisión concreta): si el mantenimiento se ejecuta por URL de revisión, debe apuntar a la revisión de A.

### Fase 2 — `CHECK` de autoría y backfill (liberación B, con compuerta de Neo)

Solo tras la compuerta de sección 4. Contenido de la migración B (número siguiente libre en el momento del despliegue):

1. **Backfill** de filas huérfanas (anteriores a 015, de cuentas ya borradas con `SET NULL`):
   ```sql
   UPDATE care_log_entries
      SET performed_by_label = 'Usuario eliminado'
    WHERE performed_by_user_id IS NULL
      AND performed_by_link_id IS NULL
      AND performed_by_label IS NULL;
   ```
   Este `UPDATE` debe ir **después** de que no quede ninguna instancia de la liberación anterior a A (si una escribe filas nuevas en esta ventana, quedarían huérfanas).
2. **`CHECK` de tres casos** (`A-1`):
   - (1) usuario: `performed_by_user_id` no nulo, `performed_by_link_id` nulo;
   - (2) enlace vigente: `performed_by_user_id` nulo, `performed_by_link_id` no nulo, `performed_by_label` no nulo;
   - (3) anonimizado: `performed_by_user_id` nulo, `performed_by_link_id` nulo, `performed_by_label` no nulo.
   - Nunca ambas columnas de autor no nulas.
   - **PostgreSQL**: `ALTER TABLE care_log_entries ADD CONSTRAINT ... CHECK (...) NOT VALID;` y después `VALIDATE CONSTRAINT` (no bloquea escrituras durante la validación).
   - **SQLite**: no admite `ADD CHECK`. Usar **triggers aditivos** `BEFORE INSERT` y `BEFORE UPDATE OF performed_by_user_id, performed_by_link_id, performed_by_label` que abortan con el mismo mensaje, siguiendo el precedente de `0040`. **No** reconstruir `care_log_entries` (riesgo de cascada sobre filas y de pérdida en un paso de migración).
   - Comprobación previa en la migración: si quedan filas con autoría inválida tras el backfill, la migración **aborta** y reporta el conteo.

Nota de implementación: el `UPDATE` del backfill y la creación del `CHECK` van en la misma transacción en SQLite; en PostgreSQL, el `UPDATE` y el `ADD CONSTRAINT ... NOT VALID` en una transacción y el `VALIDATE` en otra.

### Compuerta para pasar de A a B (decide Neo)

Todas deben cumplirse y quedar registradas en `claude/log-link.md`:
1. `care_links` y las dos columnas nuevas existen en la base de producción (consulta de catálogo, no solo el código).
2. Revisión de A con el 100 % del tráfico; ninguna revisión anterior con tráfico ni instancias.
3. Ningún trabajo asíncrono ni de mantenimiento apunta a una revisión anterior a A.
4. Prueba de la regla A-1 en preproducción o CI (**no** en producción con datos reales): borrar una cuenta autora con registros de cuidado → autoría no nula (`Usuario eliminado`) y `CHECK` íntegro.
5. Conteo previo de filas con autoría inválida = 0 tras el backfill (la migración lo verifica).
6. Aprobación explícita de Neo. `/link` no aprueba la fase 2.

## 4. Verificación previa (antes de la liberación A)

| # | Comprobación | Criterio |
|---|---|---|
| V1 | `npx tsc --noEmit` | rc=0 |
| V2 | `npx vitest run` dirigido a T2052, T2053 y suites de cuidado (`t1656`, `care-012.security`, `care-log`) | verde |
| V3 | Migraciones SQLite y PostgreSQL aplicadas en limpio y sobre una copia de la base de producción (o de preproducción con datos) | sin error; paridad de columnas |
| V4 | `grep` en `src/infrastructure/persistence/**` de `SELECT *` sobre `care_log_entries` y de mapeos posicionales | sin dependencia que rompa con columnas nuevas (la revisión anterior sigue leyendo) |
| V5 | Variables nuevas (`CARE_LINK_AUDIT_RETENTION_DAYS`, `CARE_LINK_PURGE_DAYS`) tipadas y validadas en `src/infrastructure/config/` con valor por defecto documentado | sin `process.env` sin validar (regla de `/link`) |
| V6 | Ningún secreto nuevo en Secret Manager: el token reutiliza `ShareTokenGeneratorPort` y `hashToken` | confirmado con `/trinity` |
| V7 | `bash scripts/verify-traceability.sh --feature 015` y `bash scripts/verify-oracles.sh` | rc=0 |
| V8 | Smoke local de `/c/` y `/care-links/*` con cabeceras (sección 5) | `no-store`, `noindex`, `no-referrer` presentes |

Las compuertas de bloque intermedio siguen CLAUDE.md §7; `npm run test:gate` completo solo en el cierre.

## 5. Ruta pública sin sesión (`/c/#token`, `/care-links/*`) — requisitos de despliegue

- **Shell `/c/*`**: el token viaja en el **fragmento** (`/c/#<token>`). El fragmento **no** llega al servidor ni a los registros de acceso de Cloud Run; la aplicación no debe leerlo en servidor ni incluirlo en `instance` ni en logs.
- **`/care-links/open`, `/care-links/log`, `/care-links/log/revert`**: el token va en el **cuerpo** (D5), nunca en la URL. Verificar en el despliegue que el registro de peticiones de la aplicación no imprime el cuerpo.
- **Cabeceras obligatorias** en 200, 404, 429, 403 y en el shell `/c/*`: `Cache-Control: no-store`, `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer` (`INV-ENL15-005`).
- **Sin caché intermedia**: ninguna capa (balanceador, CDN, caché de la plataforma) puede cachear `/c/*` ni `/care-links/*`. Si se añade un balanceador o CDN en el futuro, excluir estas rutas.
- **Sin sesión**: la cookie de sesión no cambia el resultado (`INV-ENL15-002`); el cliente usa `credentials: 'omit'`.
- **Errores uniformes**: token ausente, inexistente, vencido, revocado o mal formado → mismo `404 ERR-ENL15-LINK-NOT-FOUND` byte a byte (`INV-ENL15-006`).
- **Límites**: tasa por IP antes de resolver el token y por token con `Retry-After` (`EDGE-015-047`); el `429` de lectura no consume el cupo por token.
- **Verificación post-despliegue** de cabeceras con `curl -sI` contra la URL de la revisión (no contra la URL pública de caché), sobre `/c/`, un `POST /care-links/open` con token sintético y un `404` con token inexistente.

## 6. Verificación posterior (tras cada liberación)

| # | Comprobación | Criterio |
|---|---|---|
| P1 | Job `migrate` del pipeline | rc=0; `schema_migrations` con la versión nueva |
| P2 | Smoke del workflow (`deploy` job) | revisión nueva con smoke OK antes de `update-traffic` |
| P3 | `GET /healthz` y `GET /version` en la URL de producción | 200 |
| P4 | Cabeceras de `/c/` y `/care-links/*` (sección 5) | presentes |
| P5 | Revisiones con tráfico | solo la nueva tras la promoción |
| P6 | Fase 2 solamente: `SELECT count(*)` de autoría inválida | 0 |
| P7 | Fase 2 solamente: borrado de cuenta de prueba en preproducción | `CHECK` íntegro, autoría no nula |
| P8 | Logs de Cloud Run de la ventana de despliegue | sin el token sintético de P4 en ninguna línea (buscar el valor, no el formato) |

## 7. Rollback

### Liberación A (fase 1)
- **Tráfico**: volver a la revisión anterior con `gcloud run services update-traffic "$SERVICE" --project "$PROJECT_ID" --region "$REGION" --to-revisions "$PREV_REVISION=100"`. El workflow ya lo hace automáticamente si el smoke falla.
- **Esquema**: **no se revierte**. Las columnas nuevas son nulables y la tabla `care_links` no la lee el código anterior; la revisión anterior convive con el esquema de A.
- Si se decide quitar el esquema (solo si no hay filas en `care_links` ni en las columnas nuevas): script de bajada en orden inverso, con comprobación previa de conteo. Requiere aprobación de Neo.

### Liberación B (fase 2)
- **No es posible** volver a una revisión sin marcador con el `CHECK` activo: esa revisión no puede borrar cuentas con registros de cuidado.
- **Rollback del `CHECK`** (si hiciera falta, en vez de revertir el código): eliminar el `CHECK`/triggers (SQLite: `DROP TRIGGER`; PostgreSQL: `ALTER TABLE care_log_entries DROP CONSTRAINT ...`). Operación barata y sin pérdida de datos; el backfill `Usuario eliminado` se conserva (inocuo).
- **Rollback de tráfico**: solo a revisiones posteriores o iguales a A. El `PREV_REVISION` del workflow debe apuntar a una revisión con marcador; si la revisión previa fuese anterior a A, el despliegue debe **abortarse** y no promover.

### Rollback de emergencia (cualquier fase)
- Desactivar la ruta pública sin tocar el esquema: retirar temporalmente el tráfico a `/care-links/*` mediante la configuración de la aplicación (feature flag de la ruta, si se decide añadirlo en T2054) y devolver 503 con las cabeceras de sección 5. Esto **no** requiere rollback de esquema.

## 8. Riesgos

| ID | Riesgo | Mitigación |
|---|---|---|
| R1 | `CHECK` aplicado con una instancia sin marcador → fallo al borrar cuentas con registros de cuidado | Fase 2 separada; compuerta de sección 3; `CHECK` no en el mismo `migrate` que la fase 1 |
| R2 | El `migrate` del pipeline aplica migraciones de la fase 2 en cuanto se fusionan a la rama de despliegue | La migración B **no** se fusiona hasta la compuerta; si se fusiona antes, se difiere con un guardia de versión o se reemplaza por paso manual |
| R3 | Backfill captura filas de escrituras de una instancia antigua durante la ventana | Backfill solo tras la pausa de convivencia y el 100 % en A |
| R4 | Numeración de migraciones desfasada (tarea y `data-model.md`) | Corregida aquí; `/architect` debe actualizar `data-model.md` §Bloque E y T2055 |
| R5 | Token en logs de acceso o de aplicación | Fragmento no enviado; cuerpo no logueado; P8 |
| R6 | Caché intermedia de `/c/*` | Cabeceras `no-store`; sin CDN en estas rutas; P4 |
| R7 | Mantenimiento de purga ejecutándose sobre una revisión anterior | Pausa de convivencia; comprobar trabajos asíncronos |

## 9. Pendientes que no decide `/link`

- Corrección de numeración en `data-model.md` y T2055 → `/architect`.
- Decisión entre triggers o `CHECK` directo en SQLite (se propone triggers por precedente `0040`) → `/keymaker` con `/oracle`.
- Aprobación de la compuerta de fase 2 → **Neo**.
- Dictamen clínico de `/maggie` (parte de T2051 que no es de `/link`) → no incluido aquí.
