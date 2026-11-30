# Despliegue Feature 016 — diff del cron y notas de operación (T2286)

- **Autor:** `/link` (Link, operador de infraestructura), subagente de `/morpheus`. Solo lectura sobre `terraform/`, `Dockerfile`, `src/`; este documento es el único archivo escrito.
- **Fecha:** 2026-11-30 · **Rama:** `016-centro-notificaciones-tipi` · **HEAD al revisar:** `76f677e`.
- **Estado:** propuesta para revisión. **Nada aplicado.** Todo cambio de infraestructura es Nivel 2 y lo aplica **Neo** en el cierre (`TO: Neo (Andrés Vallejo — Level 2)`).
- **Ningún `terraform apply` ni `terraform plan` ejecutado. Sin commit, sin push, sin marcar `[x]`.**

---

## 1. Diff propuesto: cadencia del barrido (`Q16-13` = B)

Archivo: `terraform/scheduler.tf`. Es el **mismo** job `google_cloud_scheduler_job.maintenance` (un solo job, cupo gratuito de 1 de 3). Solo cambia la cadencia; no se crea ningún job nuevo.

```diff
--- a/terraform/scheduler.tf
+++ b/terraform/scheduler.tf
@@ -1,3 +1,3 @@
-# Job diario de mantenimiento (REQ-CLD-007, NFR-CLD-001, ADR-003-06). UN solo job: 1 de 3 gratis (cupo de
-# la cuenta de facturación). Horario 06:00 America/Bogota (plan.md §2.2). Llama por OIDC a
+# Job de mantenimiento cada 15 min (REQ-CLD-007, NFR-CLD-001, ADR-003-06; 016 Q16-13 = B). UN solo job: 1 de 3 gratis (cupo de
+# la cuenta de facturación). Cadencia */15 America/Bogota (016 REQ-EMI16-008; antes 06:00 diario). Llama por OIDC a
@@ -12,7 +12,7 @@ resource "google_cloud_scheduler_job" "maintenance" {
   name        = "argos-maintenance"
   description = "Mantenimiento diario de Argos (ADR-002-14)"
-  schedule    = "0 6 * * *"
+  schedule    = "*/15 * * * *"
   time_zone   = "America/Bogota"
```

Notas del diff:

- **Línea funcional obligatoria:** `schedule` pasa de `"0 6 * * *"` a `"*/15 * * * *"`. `time_zone` se mantiene en `America/Bogota`.
- **Comentario de cabecera:** el hunk de comentario es recomendado (evita que la cabecera diga «diario»). No cambia el recurso.
- **`description`** se deja tal cual para no provocar un cambio extra. Si Neo prefiere alinearla, es un cambio de texto sin efecto operativo.
- **Efecto esperado de `terraform plan`:** `0 to add, 1 to change, 0 to destroy`, con una única actualización in-place de `google_cloud_scheduler_job.maintenance` (`~ schedule`). Si el plan muestra más cambios, parar y revisar.
- **Orden de despliegue (obligatorio):**
  1. Aplicar la migración `0043` (`scripts/migrate-postgres.ts`).
  2. Desplegar la imagen nueva y que sirva el 100 % del tráfico.
  3. Recién entonces aplicar el cron `*/15`.
  Motivo: `runMaintenance` solo ejecuta el barrido y la purga de notificaciones en el código nuevo; la revisión anterior ignora la tabla nueva. Con el orden inverso, el barrido llegaría a una revisión que aún no lo tiene, o a una base sin tablas (los pasos de notificaciones van en `.catch(() => …)` y no abortan el mantenimiento, pero se pierde la pasada).

### 1.1 Coste y carga (estimación, a confirmar por Neo)

- Scheduler cobra por job, no por invocación: el job sigue dentro del cupo gratuito con cualquier cadencia.
- `*/15` = 96 invocaciones/día (≈ 2 900/mes) a `/internal/maintenance`. Con `min_instance_count = 0` cada pasada puede arrancar una instancia en frío. Es muy por debajo del cupo gratuito de solicitudes de Cloud Run; el efecto real es la latencia de arranque en frío de la pasada, no la facturación.
- Las pasadas son idempotentes (`dedupe_key`, ventana fija de 14 días, `ctid`/lotes), por lo que la frecuencia no duplica avisos.

---

## 2. Dockerfile (`COPY public` antes de `vite build`) — OK

- `Dockerfile`, etapa `build`: `COPY public public` está antes de `RUN node scripts/build-server.mjs … && ./node_modules/.bin/vite build`. Cumple la lección de 2026-11-25 (`claude/entorno-y-lecciones.md`).
- `vite.config.ts` no define `publicDir`, así que se usa el valor por defecto (`public/`), que `vite build` copia a `dist/`. La etapa final copia `dist/` completo, por lo que `dist/brand/tipi-*.svg` (y los nuevos `tipi-notif-con-novedades.svg` y `tipi-notif-sin-novedades.svg`) llegan a la imagen.
- `.dockerignore` **no** excluye `public` (sí excluye `tests`, `claude`, `specs`, `.claude`, `terraform`, `.git`, `dist`).
- Los 11 SVG de `public/brand/` están **versionados en git** (`git ls-files` los lista; ninguno aparece sin seguimiento). Un build desde el repositorio los incluye.
- **Acción requerida: ninguna.** Verificación posterior sugerida (no ejecutada aquí): `docker run --rm <imagen> ls dist/brand/` tras el build.

---

## 3. Migración PostgreSQL `0043_notifications_016.sql` — OK

- Numeración: 43 archivos en `src/infrastructure/persistence/postgres/migrations/`, de `0001_baseline.sql` a `0043_notifications_016.sql`, sin duplicados (`uniq -d` vacío). **No existen `0044` ni `0048`.** La cabecera de `0043` lo declara y no hay referencias a ellos en las migraciones.
- Contenido (46 líneas): `CREATE TABLE notifications`, `CREATE TABLE notification_preferences` y 7 `CREATE INDEX` sobre tablas nuevas. Grep de `ALTER|DROP|UPDATE|DELETE|TRUNCATE`: solo aparece en comentarios y en cláusulas `ON DELETE`. Es **aditiva**: no toca tablas existentes, no hace `UPDATE` masivo ni reconstruye nada.
- Paridad con SQLite: `src/infrastructure/persistence/sqlite/migrations/0047_notifications_016.sql` (existe). Mismos `CHECK` declarados en la cabecera de `0043`.
- Ejecución: `scripts/migrate-postgres.ts` (paso separado, no al arrancar; `server.ts` no migra, cumple REQ-PG-013). Cada migración corre en su transacción.
- **Acción requerida: ninguna en el código.** Orden de despliegue en la sección 1.

---

## 4. Presupuesto del barrido frente a `statement_timeout` — VERIFICAR (no cumple literalmente)

Valores reales (fuente: `src/domain/platform/feature-016-limits.ts`; `src/infrastructure/persistence/postgres/postgres-unit-of-work.ts`; `terraform/cloud_run.tf`):

| Concepto | Valor | Dónde se fija |
|---|---|---|
| `NOTIFICATION_SWEEP_LOCK_TIMEOUT_MS` (espera del candado por lote) | **2 000 ms** | `feature-016-limits.ts`, se aplica con `SET LOCAL lock_timeout` en la UoW del lote |
| `NOTIFICATION_SWEEP_STEP_BUDGET_MS` (presupuesto por paso) | **20 000 ms** | `feature-016-limits.ts`, medido con el reloj inyectado en `notification-sweep.ts` |
| `PG_STATEMENT_TIMEOUT` (`statement_timeout` de cada UoW) | **10 s** | `postgres-unit-of-work.ts`, `SESSION_CAPS` aplicado con `SET LOCAL` en **toda** transacción |
| `PG_LOCK_TIMEOUT` por defecto | 10 s | igual |
| `PG_IDLE_IN_TRANSACTION_TIMEOUT` | 15 s | igual |
| Timeout de la petición de Cloud Run | 120 s | `terraform/cloud_run.tf`, `timeout = "120s"` |
| `statement_timeout` a nivel de servidor/base | **no definido en Terraform** (sin `database_flags`; la base es Postgres externo vía `DATABASE_URL`, con `-pooler`) | no aplica |

Veredicto:

- **`lock_timeout` por lote (2 s) ≤ `statement_timeout` (10 s): CUMPLE.**
- **Presupuesto del paso (20 s) ≤ `statement_timeout` (10 s): NO CUMPLE literalmente.** El texto de T2286 pide que «el presupuesto de tiempo del barrido y el `lock_timeout` por lote no superen `statement_timeout`». El presupuesto es 2× el `statement_timeout`.
- Matiz técnico: el presupuesto se comprueba **entre lotes** (cada lote es una UoW propia). Ninguna sentencia individual supera 10 s, así que el servidor no cancela nada por encima de lo esperado. Pero la regla escrita no se cumple, y el margen real es que un paso puede encadenar varios lotes hasta ~20 s.
- Riesgo adicional, a verificar: no hay un tope global de duración de `runMaintenance` salvo el de Cloud Run (120 s). El barrido aporta hasta 20 s por paso; el bucle de purga de notificaciones (`purgeExpiredNotifications`, lotes de 500) debe confirmar que tiene su propio límite. No lo he podido medir sin ejecutar.

**Acciones propuestas (decisión de Neo, cambio de `src/` a cargo de `/keymaker`, no de `/link`):**

- **Opción A (recomendada):** bajar `NOTIFICATION_SWEEP_STEP_BUDGET_MS` a `≤ 10000` (p. ej. 8 000 ms), de modo que el presupuesto nunca supere `statement_timeout`. Es un cambio de una constante con test de regresión.
- **Opción B:** mantener 20 s y registrar una excepción firmada: el presupuesto es multi-transacción, no una sentencia. Entonces hay que añadir una prueba que mida el peor caso de `runMaintenance` < 120 s.

Hasta que Neo elija, el veredicto es **VERIFICAR**. No bloquea el cron (el barrido sigue siendo idempotente si se corta), pero el requisito escrito de T2286 no está cumplido.

---

## 5. Limitador de notificaciones por instancia y `max_instance_count = 2` — DOCUMENTADO, decisión de Neo

- `terraform/cloud_run.tf`: `scaling { min_instance_count = 0, max_instance_count = 2 }`; `max_instance_request_concurrency = 20`.
- Los cubos READ/MUTATE/404 son **en memoria por instancia** (`NOTIFICATION_RATE_*_PER_MIN` = 120 / 60 / 30 por minuto). No se comparten entre instancias.
- Cifra efectiva: con 2 instancias el límite **real por usuario es hasta ×2**: 240 lecturas/min, 120 mutaciones/min y 60 `404`/min en el peor caso. Un usuario que caiga en ambas instancias lo nota; el cursor no está firmado precisamente para no depender de una clave por proceso (`REQ-NOT16-010`, sección de API de bandeja).
- Opciones (Nivel 2, decide Neo, igual que el precedente de 015 S-3):
  - **(a)** Aceptar ×2 y documentarlo (estado actual, sin cambio de infraestructura).
  - **(b)** `max_instance_count = 1`: cifra exacta, pero sin escalado horizontal y con riesgo de disponibilidad.
- **Acción requerida (Neo):** elegir (a) o (b). Ninguna se aplica desde este documento.

---

## 6. Logging — exclusión QUIRÚRGICA aplicada en `terraform/logging.tf` (decisión de Neo (d); sustituye la propuesta amplia)

> **Nota de `/link` (2026-11-30):** la propuesta amplia de abajo (`notifications_requests` sobre todo `/api/notifications`) queda **sustituida** por la decisión (d) de Neo. El texto final está en `terraform/logging.tf`, recurso `google_logging_project_exclusion.notifications_id_cursor_requests`. Solo se excluye (a) la ruta con id `/api/notifications/{id}/...` y (b) la lista `/api/notifications` con `?cursor=`. Se preserva la telemetría de `summary`, `preferences`, `read-all` y la lista sin cursor.
>
> Filtro final (sin barras invertidas, RE2):
> ```
> resource.type="cloud_run_revision" AND (httpRequest.requestUrl =~ "^https?://[^/]+/api/notifications/[^/?]+/" OR httpRequest.requestUrl =~ "^https?://[^/]+/api/notifications[?]([^&]*&)?cursor=")
> ```
> Validación de alcance por lectura y con un script de prueba de regex: coinciden `/api/notifications/{uuid}/read`, `?cursor=` y `?limit=10&cursor=`; no coinciden `/api/notifications`, `?limit=10`, `?xcursor=`, `/summary` (con o sin query), `/preferences`, `/read-all` ni `/api/pets/...?cursor=`.
> `terraform fmt -check` y `terraform validate`: OK. No se ejecutó `plan` ni `apply`.
> Pendiente para Neo en el cierre: revisar `terraform plan` (debe mostrar solo la creación de esta exclusión, más las del cron de `scheduler.tf` si se aplican juntas) y aplicar.

Propuesta original (archivada, no aplicar):

Estado previo: la exclusión no existía.

- **Logs de aplicación: OK.** `src/infrastructure/http/cloud-logging.ts` (`serializeRequest`) registra `routeOptions.url` (la plantilla de ruta, p. ej. `/api/notifications/:id/read`), no la URL real. Las rutas no resueltas se sustituyen por `Route not found` y el texto pasa por `redactSecrets`.
- **Registro automático de Cloud Run: FALTA.** Cloud Run registra en `run.googleapis.com/requests` el campo `httpRequest.requestUrl` con la URL completa, incluidos el id (`/api/notifications/{uuid}/read`) y `?cursor=`. Ninguna exclusión existente en `terraform/logging.tf` cubre `/api/notifications`. Eso contradice `NFR-016-005` y la sección de API de bandeja («nunca el id ni `?cursor=`»).
- **Exclusión propuesta** (para añadir a `terraform/logging.tf` por Neo, siguiendo el precedente `co_owner_invitees_search_requests`):

```hcl
# Notificaciones (016, NFR-016-005, sección «API de bandeja»): el id de la notificación viaja en la ruta
# (/api/notifications/{id}/read) y el cursor opaco en la query (?cursor=); el registro automático de solicitudes
# de Cloud Run los guardaría en _Default. Los logs de aplicación ya usan la plantilla de ruta (cloud-logging.ts).
resource "google_logging_project_exclusion" "notifications_requests" {
  project     = var.project_id
  name        = "${var.project_prefix}-exclude-notifications-requests"
  description = "Excluye del sumidero _Default las solicitudes a /api/notifications (ids y cursor no deben quedar en el registro)."
  filter      = "resource.type=\"cloud_run_revision\" AND httpRequest.requestUrl:\"/api/notifications\""

  depends_on = [google_project_service.apis]
}
```

- **Trade-off a aceptar por Neo:** la exclusión descarta la entrada completa de cada solicitud a `/api/notifications*` del registro automático de Cloud Run, incluidos los códigos de estado. Los errores 5xx siguen en los logs de aplicación, pero se pierde la visibilidad de estado HTTP del registro automático para la bandeja. Si Neo quiere conservarla, la alternativa es excluir solo `httpRequest.requestUrl =~ "/api/notifications/[^?]+"` y `httpRequest.requestUrl =~ "cursor="` por separado, lo que mantiene las solicitudes sin datos sensibles.
- Precondición: `terraform plan` revisado por Neo (mismo criterio que el resto de exclusiones de `logging.tf`).

---

## 7. Resumen de decisiones de Nivel 2 pendientes para Neo

1. **Aplicar el cron `*/15`** (sección 1): `terraform plan` esperado de 1 cambio in-place; orden de despliegue: migración → revisión nueva al 100 % → cron.
2. **Presupuesto del barrido** (sección 4): elegir Opción A (`≤ 10 000 ms`, cambio en `src/` a cargo de `/keymaker`) u Opción B (excepción firmada y prueba de peor caso). Estado actual: VERIFICAR.
3. **`max_instance_count`** (sección 5): (a) aceptar ×2 o (b) fijar en 1.
4. **Exclusión de logging de `/api/notifications`** (sección 6): aprobar el recurso propuesto y su trade-off, o la variante por separado.
5. **Imagen y migración** (secciones 2 y 3): sin decisiones, solo confirmar el orden de despliegue.

---

## 8. Lecturas y comprobaciones realizadas (solo lectura)

- `~/.claude/skills/link/SKILL.md`, `claude/entorno-y-lecciones.md`, `specs/016-centro-notificaciones-tipi/tasks.md` (T2286, línea 138), `spec.md` (`Q16-13`, `Q16-15`, `NFR-016-004`, `NFR-016-005`, `REQ-EMI16-008`, `EDGE-016-029`, `REQ-RET16-001`).
- `Dockerfile`, `.dockerignore`, `public/brand/`, `git ls-files public/brand`.
- `src/infrastructure/persistence/postgres/migrations/` (43 archivos), `src/infrastructure/persistence/sqlite/migrations/0047_notifications_016.sql`, `scripts/migrate-postgres.ts`.
- `terraform/scheduler.tf`, `terraform/cloud_run.tf`, `terraform/logging.tf`, `terraform/variables.tf` (solo lectura; no se ejecutó `init`, `plan` ni `apply`).
- `src/domain/platform/feature-016-limits.ts`, `src/application/use-cases/notification-sweep.ts`, `src/application/use-cases/maintenance-use-cases.ts`, `src/infrastructure/persistence/postgres/postgres-unit-of-work.ts`, `src/infrastructure/persistence/postgres/postgres-maintenance.ts`, `src/infrastructure/http/cloud-logging.ts`.
- `vite.config.ts` (sin `publicDir`).
