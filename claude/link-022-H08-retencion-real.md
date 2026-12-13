# H-08 — Retención real de dumps, respaldos y logs (argos-av-2026)

Fecha: 2026-12-07 · Agente: /link (solo lectura, sin commit) · Delegación: Neo, Nivel 2
Alcance: Terraform en `terraform/` y lectura GCP (describe/list/get-iam-policy). Sin mutaciones, sin cambios IAM, sin secretos impresos.

## 1. Terraform (verificado en disco)

| Plazo / dato | Valor en código | Fuente |
|---|---|---|
| Dumps `dumps/` en bucket exports: borrado automático | 14 días (`age = 14`, `matches_prefix = ["dumps/"]`) | `terraform/buckets.tf:20-29` |
| Bucket exports: soft delete | 0 s (borrado definitivo) | `terraform/buckets.tf:16-18` |
| Bucket exports: ubicación / clase | us-central1, STANDARD, sin acceso público | `terraform/buckets.tf:10-14` |
| Bucket exports: protección de destrucción | `prevent_destroy = true` | `terraform/buckets.tf:36-38` |
| Bucket medios: lifecycle | Ninguno (los objetos viven mientras exista el registro); soft delete 0 s | `terraform/buckets_media.tf:4, 17-19` |
| Logging `_Default`: retención | 30 días (`retention_days = 30`) | `terraform/logging.tf:13-17` |
| Logging `_Required`: retención | No gestionado en Terraform (no hay recurso) | — |
| Job de dump | NO existe en Terraform. Es un runbook manual de Neo (pg_dump por pipe a `gs://argos-<project>-exports/dumps/<fecha>.sql`) | `terraform/README.md:129-139` |
| Job de mantenimiento | Cloud Scheduler `*/15 * * * *` America/Bogota, POST `/internal/maintenance` (no es dump) | `terraform/scheduler.tf:6-25` |
| Cloud SQL (backups) | No aparece en Terraform; la base es Neon | `grep` sobre `terraform/` sin coincidencias de `google_sql_*` |
| Retención de PITR/copias de Neon | No definida en el repo | `terraform/README.md:168, 264, 285` solo mencionan PITR/ramas sin plazo |

Nota: `terraform/logging.tf:11-12` dice que el valor de `_Default` "no se aplica aquí" y que la retención actual está por verificar (T2595a). El valor vivo (ver §2) coincide con el código (30), pero eso no prueba que el estado de Terraform esté aplicado.

Nota sobre contenido: el dump semanal es un `pg_dump` de la base completa (`terraform/README.md:165`), por lo tanto contiene datos personales. El nombre del objeto es solo la fecha (`README.md:148`), pero el contenido no está anonimizado. El README indica que el respaldo exportable de la aplicación (`ExportBackupUseCase`, sobre 3.x) sí contiene datos de usuario, pero no incluye fotos ni escenas (`README.md:163`).

## 2. GCP (solo lectura, verificado)

| Comando | Resultado resumido |
|---|---|
| `gcloud logging buckets list --project=argos-av-2026 --location=global` | `_Default`: retentionDays **30**, ACTIVE, no bloqueado. `_Required`: retentionDays **400**, ACTIVE, **locked** |
| `gcloud logging sinks list --project=argos-av-2026` | `_Default` y `_Required` (solo sumideros a buckets por defecto; sin exportaciones a otros destinos) |
| `gcloud storage buckets list --project=argos-av-2026` | `argos-argos-av-2026-exports`, `argos-argos-av-2026-media`, `argos-av-2026-tfstate` (US-CENTRAL1) |
| `gcloud storage buckets describe gs://argos-argos-av-2026-exports` | lifecycle: Delete con `age: 14` y `matchesPrefix: [dumps/]`; `softDeletePolicy.retentionDurationSeconds: '0'` |
| `gcloud storage buckets describe gs://argos-argos-av-2026-media` | sin `lifecycle_config`; `softDeletePolicy.retentionDurationSeconds: '0'` |
| `gcloud storage buckets get-iam-policy gs://argos-argos-av-2026-exports` | Solo roles legacy (`legacyBucketOwner/Reader`, `legacyObjectOwner/Reader`); no se listaron miembros. Pendiente verificar que no haya `serviceAccount:` (ver §3) |
| `gcloud storage ls -l gs://argos-argos-av-2026-exports/dumps/` | "matched no objects": no hay objetos visibles bajo `dumps/` para la cuenta activa (ver §3) |
| `gcloud scheduler jobs list --location=us-central1` | `argos-maintenance` `*/15 * * * *` ENABLED. Es el único job; no hay job de dump |
| `gcloud run jobs list --region=us-central1` | Sin jobs de Cloud Run |
| `gcloud sql instances list` | **No verificable**: Cloud SQL Admin API no habilitada en el proyecto. Confirma que no hay instancia Cloud SQL |

No se ejecutó ningún comando de escritura. La API de Cloud SQL no se activó (gcloud pidió confirmación y no se aceptó).

## 3. No verificado / límites

1. Retención de Neon (PITR y copias): no hay cadena de conexión ni clave de API de Neon (D-19), y no se pidió. No se puede confirmar desde el repo.
2. Dumps existentes: `gs://.../dumps/` devolvió "no matched objects". No distingue entre bucket vacío y falta de permiso de listado para la cuenta activa. No se pudo confirmar si hay dumps recientes (RPO <= 7 d según README:154).
3. Exclusiones de Cloud Logging (`logging.tf`, p. ej. `/shared/`): la CLI de este entorno no tiene el subcomando `gcloud logging exclusions`. Sin verificar si están aplicadas en vivo.
4. Miembros IAM del bucket de exports: no se comprobó la ausencia de `serviceAccount:` en la política (solo se listaron roles legacy).
5. Plazos de Cloud Logging de `_Default` y `_Required`: verificados como valores de configuración del bucket (30 y 400 días), no como prueba de que cada entrada de log haya sido retenida ese tiempo.

## 4. Dato exacto que debe confirmar Neo en la consola de Neon

En Neon (proyecto de producción, rol de la base argos):
- Plan y **ventana de historial / restauración PITR** configurada (en días u horas), en Project settings o Branches.
- Número de **ramas de respaldo o restauración** que existen hoy (no deben quedar ramas temporales de restauración, README:264).
- Si hay algún **export o snapshot programado** fuera de los dumps manuales (no hay en el repo).

Anotar el resultado en `claude/entorno-y-lecciones.md` o en el registro del incidente.

## 5. Conclusión resumida

- Dumps manuales semanales en GCS: borrado a 14 días, soft delete 0 s (definitivo). Ventana de 2 copias si se cumple la cadencia semanal (`terraform/README.md:154`).
- Logs de aplicación: 30 días (`_Default`); auditoría `_Required`: 400 días bloqueado.
- Bucket de medios: sin caducidad (vive mientras exista el registro).
- No hay job automatizado de dump ni Cloud SQL. El respaldo de la base depende de Neon (plazo sin verificar) y del runbook manual.
