# /rama — H-08 Copias, registros y exportación (Feature 022)

**Fecha**: 2026-12-07 · **Rama**: `022-integracion-llm-ia-pulido` · **Tipo**: solo lectura en disco (sin commit, sin push, sin cambios en `specs/`, `src/` ni `terraform/`, sin consultas a producción)
**Encargo**: Neo (Nivel 2, 2026-12-07), delegación del H-08 de `claude/rama-022-T3205-datos.md` y revalidación `claude/rama-022-T3205-revalidacion.md` (H-08 «no revalidado», N-5 abierto). Texto de referencia: `specs/022-integracion-llm-ia-pulido/ai-notice-retention-DRAFT.md` §3.1 (fila `[H-08 PENDIENTE]`) y §3.2.

**Nota de nombres**: el bucket `argos-<proyecto>-exports` (`terraform/buckets.tf`) **no** es la exportación del usuario. Solo guarda los respaldos `dumps/` de Postgres. La exportación del usuario es `POST /api/backup/export` (`src/infrastructure/http/routes/backup.routes.ts:34`).

---

## 1. Tabla de copias y registros

| # | Copia / registro | Dónde (ruta:línea) | Plazo de rotación verificado en disco | Estado de la verificación |
|---|---|---|---|---|
| C1 | Respaldos `pg_dump` en GCS, prefijo `dumps/` | `terraform/buckets.tf:11` (`storage_class = STANDARD`, `us-central1`); `terraform/buckets.tf:20-28` (`lifecycle_rule`, `action Delete`, `age = 14`, `matches_prefix = ["dumps/"]`) | **14 días** (`buckets.tf:26`). Sin versionado: en `specs/003-cloud-gcp/spec.md:130` (REQ-IAC-008) se declara «versionado desactivado» | Regla **en código**. Aplicada en GCP: **no verificado** (requiere lectura del bucket real). |
| C2 | Papelera de GCS (soft delete) del bucket de dumps | `terraform/buckets.tf:16-18` (`retention_duration_seconds = 0`) | **0 s**: el borrado es definitivo, sin recuperación | Regla en código. Aplicada en GCP: **no verificado**. |
| C3 | Respaldo semanal manual (runbook) | `terraform/README.md:129-139` (pipe `pg_dump` → `gcloud storage cp`, objeto `dumps/AAAA-MM-DD.sql`) | Cadencia semanal (`terraform/buckets.tf:2`, comentario). No hay job automático en `.github/workflows/` ni en `terraform/scheduler.tf` | **Manual**, ejecutado por Neo. Que existan dumps reales y con qué cadencia: **no verificado**. |
| C4 | Historial de recuperación de Neon (PITR) | `specs/003-cloud-gcp/plan.md:119` (ADR-003-02: «PITR 6 h nativo de Neon»); `plan.md:122` (ventana de borrado `max(PITR 6 h, VACUUM ≤ 7 d, dumps 14 d)`); `plan.md:200`; `specs/003-cloud-gcp/research.md:34` (fuente: documentación de Neon, consultada 2026-11-15) | **6 h** según documento; no hay config de Neon en `terraform/` (Neon está fuera de IaC) | **Solo documental.** Plan real: **no verificado** (`/link`). |
| C5 | Purga física de Postgres (heap) | `.github/workflows/vacuum-argos.yml:18` (cron `0 7 * * 1`, semanal); `specs/003-cloud-gcp/plan.md:122` (precisión T452a: `VACUUM (ANALYZE)` simple **no purga los bytes del heap**; la purga completa depende del disparo manual `full` tras cada baja de cuenta, con recordatorio en el runbook) | Semanal (tuplas muertas reutilizables); purga física de bytes **solo** en disparo manual `full` | Cron en código verificado. Ejecución real del disparo manual tras bajas: **no verificado** (no hay registro en disco de ejecuciones). |
| C6 | Registros de Cloud Logging, sumidero `_Default` | `terraform/logging.tf:152-156` (`google_logging_project_bucket_config`, `retention_days = 30`); `terraform/logging.tf:150-151` (comentario: el valor real «verificar en T2595a… no se aplica aquí») | **30 días** (valor fijado en código) | Regla en código. Valor **real** en el proyecto: **no verificado**. Además, `specs/003-cloud-gcp/research.md:125` indica que la retención por defecto de `_Default` no se pudo confirmar. |
| C7 | Registros de Cloud Logging, sumidero `_Required` (auditoría de administración GCP) | No definido en `terraform/` | Supuesto **400 días**, valor de Google no citado | Marcado `[verificar]` en `specs/003-cloud-gcp/data-model.md:86`. **No verificado.** |
| C8 | Registros de la aplicación (`cloud-logging.ts`) | `src/infrastructure/http/cloud-logging.ts` (lista `SENSITIVE_FIELDS`, redacción); exclusiones de `_Default` en `terraform/logging.tf` (solo rutas de cuenta, enlaces y QR; **ninguna** exclusión para `/api/assistant/*` ni para sugerencias) | Igual que C6 (30 días en `_Default`) | Redacción: no revisada a fondo en esta pasada. Ausencia de exclusión para rutas del asistente: verificada (grep de `logging.tf`). |
| C9 | Contadores `ai_usage` (ámbitos OWNER/GLOBAL/COST) | Purga: `src/application/use-cases/maintenance-use-cases.ts:622` (`purgeAiUsage`), `src/application/use-cases/ai-maintenance.ts`; contrato: `src/application/ports/ai-usage.port.ts:33` (35 días); disparador `terraform/scheduler.tf:9-11` (`argos-maintenance`, `*/15 * * * *`) | **35 días**, barrido cada 15 min | **Verificado en código** (purga cableada al mantenimiento). Sin contenido de texto. |
| C10 | Consentimiento `ai_consents` | `src/infrastructure/persistence/postgres/migrations/0053_ai_consents.sql:6` (`REFERENCES users (id) ON DELETE CASCADE`) | Mientras exista la cuenta; baja por cascada | **Verificado en código**. (Migración real 0053; `data-model.md` cita 0052/0053: aclarado en N-6.) |
| C11 | Sugerencias (`suggestions`, `suggestion_groups`) | No hay migración ni código en `src/` (`ls` de migraciones PG sin ningún archivo de sugerencias; `grep` de `suggestion` en `src/infrastructure` sin resultados) | Solo en diseño: 12 meses (`ai-notice-retention-DRAFT.md` §3.1, `REQ-SUG22-012`) | **Solo diseño.** No existe el dato hoy. |
| C12 | Exportación del usuario (sobre 3.5.0) | `src/application/use-cases/backup-use-cases.ts:202-259` (`ExportBackupUseCase`, `schemaVersion: '3.5.0'` en línea 259); `src/domain/records/record-invariants.ts:222-273` (`RECORD_MODULES`: `weights`, `bodyMeasurements`, `vaccinations`, `dewormings`, `medicalVisits`, `customParameters`) | No aplica (es un archivo descargable). Sin plazo de conservación en servidor | **Verificado en código**. Ver §2. |

Lectura de la tabla: el dato de sugerencias y del asistente **ya** tiene plazo real en la base activa (C9, C10 y la cascada de cuenta). En copias (C1, C3, C4) y en registros (C6, C7) el plazo **no** está verificado en el valor real.

---

## 2. ¿La exportación del usuario incluye datos del asistente o de sugerencias?

**NO. Verificado en código.**

- `ExportBackupUseCase.execute` (`backup-use-cases.ts:205-215`) recopila solo `pets` del usuario y los módulos de `MODULES`, que es `Object.keys(RECORD_MODULES)` (`backup-use-cases.ts:82`). `RECORD_MODULES` tiene 6 claves (`record-invariants.ts:223-273`), todas de registros clínicos de mascotas.
- La cabecera del caso de uso (`backup-use-cases.ts:3-7`) declara que el sobre no incluye «hogares, sesiones ni credenciales». No menciona consentimientos ni contadores.
- `grep` de `suggest|sugerenc|assistant|ai_usage|ai_consent` en `backup-use-cases.ts`, `backup.routes.ts` y `domain/backup/*.ts`: **cero resultados**.
- Consecuencia: `ai_consents`, `ai_usage` y las sugerencias (cuando existan) **no** salen en la exportación. Eso es coherente con la matriz de `ai-notice-retention-DRAFT.md` §3.1 pero **no** lo dice ninguna spec.
- Hueco de producto (no de código): REQ-SUG22-012 y el aviso no fijan si el derecho de acceso (exportación) debe incluir las sugerencias del propio usuario. Es decisión de Neo (ver §4).

**Sí incluye** (verificado): las mascotas propias y sus 6 colecciones, y el borrado de cuenta elimina `ai_usage` OWNER explícitamente (`account-use-cases.ts:297`) y `ai_consents` por cascada (C10).

---

## 3. Lo que queda sin verificar y a quién se delega

Todo lo que requiere leer GCP o Neon real es **solo lectura** y va a `/link`. Ningún agente toca producción.

| # | Pendiente | Por qué no se verifica en disco | Delegación |
|---|---|---|---|
| V1 | Lifecycle real del bucket `*-exports` (¿14 días aplicados?) y soft delete real (0 s) | Solo existe la regla en Terraform | `/link`: `gcloud storage buckets describe` y `gcloud storage buckets describe --format='value(lifecycle)'` (solo lectura) |
| V2 | Existencia y fecha de los dumps `dumps/` y cadencia real del runbook | Es manual (`terraform/README.md:129`) y no hay registro de ejecución | `/link`: `gcloud storage ls gs://…-exports/dumps/` (solo listar) |
| V3 | Plan real de Neon y ventana PITR real | Neon está fuera de `terraform/`, la ventana de 6 h es documental | `/link`: consulta de solo lectura al plan de Neon (`neonctl` o panel), sin crear ramas |
| V4 | Retención real de `_Default` (30 días aplicado) | El comentario de `logging.tf:151` dice que no se aplicó | `/link`: `gcloud logging buckets describe _Default --location=global` |
| V5 | Retención real de `_Required` (400 días) | No está en Terraform; `[verificar]` en `data-model.md:86` | `/link`: `gcloud logging buckets describe _Required --location=global` |
| V6 | Prueba de que la purga `full` tras bajas se ejecutó alguna vez | No hay registro en disco de disparos `workflow_dispatch` | `/link`: consultar historial de ejecuciones de `vacuum-argos.yml` (`gh run list`, solo lectura) |
| V7 | Ubicación real de almacenamiento (N-5) | Neon `aws-us-east-2` es un dato de `plan.md:119` y `research.md:53`; no verificado en la cuenta | `/link` junto a V3 (mismo plan de Neon) |
| V8 | Redacción de `SENSITIVE_FIELDS` en `cloud-logging.ts` para rutas del asistente | No revisado a fondo en esta pasada | `/trinity` o `/rama` en una pasada corta, si Neo lo pide |

Ningún punto de V1-V7 es bloqueante para escribir el aviso con lo ya verificado (ver §5), pero **sí** para publicar la frase de copias.

---

## 4. Decisiones que quedan para Neo (Nivel 2 / producto)

1. Si la exportación del usuario debe incluir sus sugerencias (derecho de acceso). Hoy no las incluye (§2).
2. Si el aviso debe anunciar el plazo de 14 días de los respaldos, sabiendo que es una regla de Terraform aún no confirmada en GCP (V1, V2).
3. Si el plazo de registros (30 días, C6) se publica antes de confirmarse en GCP (V4, V5).

---

## 5. Texto de copias propuesto para el aviso (solo afirma lo verificado)

Sustituye a `ai-notice-retention-DRAFT.md` §3.2, línea «Copias de seguridad» (`[H-08 PENDIENTE: …]`). Cada frase lleva su base. Lo marcado `[PENDIENTE /link]` **no se publica** hasta cerrar V1-V5.

> **Copias de seguridad.** Tipi guarda copias de su base de datos para recuperarla si algo falla. Las copias de respaldo que contienen tus datos se borran automáticamente a los 14 días. `[PENDIENTE /link: confirmar en la configuración real del almacenamiento de copias]`
>
> **Eliminar tu cuenta.** Al eliminarla, Tipi borra de su base de datos activa tus sugerencias, tu consentimiento y tus contadores de uso, y tus mascotas con sus registros. Esos datos siguen en las copias de respaldo hasta que se borran por el plazo de arriba. `[PENDIENTE /link: plazo del historial de recuperación de la base de datos]`
>
> **Registros técnicos.** Tipi conserva registros técnicos de funcionamiento `[PENDIENTE /link: 30 días, valor real]`. Los registros no contienen el texto de tus preguntas ni de tus sugerencias.
>
> **Descarga de tus datos.** La exportación que descargas desde tu cuenta incluye tus mascotas y sus registros. No incluye tus sugerencias, tu consentimiento ni tus contadores de uso. `[Decisión 1 de Neo: si se amplía]`

Notas para `/architect` antes de cerrar T3281:
- La frase «se borran automáticamente a los 14 días» es verificable solo cuando V1 esté confirmado. Hasta entonces, el aviso no debe afirmar que el borrado es total (ya lo dice el draft §3.2).
- «borra de la base activa tus sugerencias…»: verificado para el asistente y `ai_consents` (C9, C10). Para sugerencias es **diseño**, no código (C11). Mantener la condición hasta que exista el código.
- No usar «borrado total» ni «no guardamos copias»: ninguna de las dos frases está verificada.

---

## 6. Veredicto de H-08

- Estado: **ABIERTO**. Verificado en disco: C1, C2, C5 (cron), C6 (valor en código), C9, C10, C12 y la exclusión de la exportación (§2).
- Pendiente de datos reales: V1 a V7 (`/link`, solo lectura).
- Pendiente de decisión: §4 (Neo).
- No toca código ni specs. No bloquea el borrador de T3281, pero sí su publicación (N-5 y H-08 siguen abiertos en el draft).
