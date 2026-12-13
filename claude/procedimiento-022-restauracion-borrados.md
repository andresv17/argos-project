# Procedimiento 022: reaplicar borrados tras restaurar un dump o un PITR

- Tarea: T3454 [GOV] (feature 022, Enmienda E1). Agente: `/link`. Fecha: 2026-12-09.
- Requisitos que cubre: REQ-IAD22-026 (C3.3 de `/rama`, H-RAMA-004), EDGE-022-022, y la verificación externa C2.3 (sección 6).
- Estado: **DOCUMENTAL. NO EJECUTADO.** Este documento no ejecuta ni prueba nada contra producción ni contra Neon o GCS. La prueba de restauración real (dry-run) queda pendiente (sección 7).
- Condición previa: este procedimiento debe estar validado antes de desplegar el historial de IA a producción. No es condición de la firma de T3431.
- Ámbito: el procedimiento se apoya en la infraestructura que existe hoy en el repositorio. Los pasos marcados como **brecha 022** no tienen fuente de datos ni código en disco todavía.

## 1. Fuentes de la infraestructura existente (no inventar comandos)

Cada paso cita su origen. Si una fuente cambia, este documento debe revisarse.

| Tema | Origen en el repo | Qué aporta |
|---|---|---|
| Bucket de dumps `argos-<project_id>-exports`, `dumps/`, 14 días, `soft delete = 0 s`, acceso uniforme, sin acceso público | `terraform/buckets.tf` (líneas 1-30) | Retención de copias de 14 días. Región `us-central1`. `prevent_destroy = true`. |
| Respaldo semanal por pipe `pg_dump` a `gcloud storage cp` (sin archivo local) | `terraform/README.md`, §«Respaldo y restauración», subsección «Respaldo semanal por pipe» | Comando de respaldo, validación de tamaño, borrado del objeto parcial. Usa `DATABASE_URL_DIRECT` (rol `argos_migrator`). |
| Restauración sin resurrección (REQ-PG-016), pasos 1 a 6 | `terraform/README.md`, §«Restauración sin resurrección (REQ-PG-016)» | Export de `ACCOUNT_DELETE`, restauración del dump, reaplicación de borrados por HMAC, revocación de sesiones, revocación de enlaces, borrado de la rama, RPO/RTO. |
| Compuerta técnica de enlaces para el veterinario | `scripts/restore-share-links.ts` (T795) y `terraform/README.md` paso 4b | Falla con código 1 si queda un enlace con `revoked_at` nulo. |
| Copia en formato custom de PostgreSQL antes de migrar | `scripts/migration-safety-021.sh` (`backup --engine postgres`, `pg_dump --format=custom`) | Copia distinta del dump semanal: ver brecha B-1. |
| Pruebas estáticas del runbook | `tests/unit/backup-restore-runbook-docs.spec.ts`, `tests/unit/backup-runbook-hardening.spec.ts` | Comprueban que el texto del runbook existe. No restauran nada. |
| Ventana PITR de Neon de 6 horas, solo rama `production`, sin snapshots ni exportaciones programadas | `specs/022-integracion-llm-ia-pulido/ai-notice-retention.md` §3.2 y H-08 (cerrado 2026-12-08 por Neo en la consola de Neon) | Fuente de restauración PITR. Se declara verificada por Neo, no por `/link`. |
| Esquema de tablas 022 (`ai_consents`, `ai_assistant_turns`, `suggestions`, `ai_usage`) y matriz de retención | `specs/022-integracion-llm-ia-pulido/data-model.md` (matriz de retención y «Enmienda E1») | Tablas que hay que reconciliar tras restaurar. Son propuestas: no existen aún en `src/` ni en migraciones (T3268/T3435 pendientes). |

No hay CLI de Neon verificada en el repo. `terraform/README.md` paso 5 indica que la rama de respaldo de Neon se borra en la consola, y que no hay clave de API de Neon en los secretos (D-19).

## 2. Cuándo aplica

- Restauración desde un dump `dumps/<AAAA-MM-DD>.sql`, con antigüedad de 7 días como máximo (RPO objetivo, NFR-CLD-014).
- Restauración desde el PITR de Neon, con ventana de 6 horas.
- Cualquier restauración hacia una base que vuelva a servir producción. Una restauración de prueba en una rama temporal también debe pasar por la sección 3 para no dejar datos borrados vivos en la rama.

Decisión: solo Neo (Nivel 2) decide restaurar. Ningún agente la ejecuta (CLAUDE.md §1 y `terraform/README.md`: «Nada de esto lo ejecuta un flujo ni un agente»).

## 3. Pasos

### Paso 0. Registrar la decisión y el punto de corte

- Anote la hora UTC de la decisión, la fuente (dump con fecha, o PITR con instante) y el motivo.
- Calcule el RPO: ahora menos la fecha del dump (`terraform/README.md`, paso 6). Con PITR, RPO es ahora menos el instante elegido.
- **Brecha B-2:** el repo no define cómo congelar escrituras durante la restauración. Hasta que Neo lo fije, el procedimiento no garantiza que no se pierdan escrituras entre la captura de `LIVE_URL` y el reinicio del servicio.

### Paso 1. Exportar de la base viva los borrados de cuenta (antes de restaurar)

Origen: `terraform/README.md`, paso 1 (REQ-PG-016).

```bash
psql "$LIVE_URL" -X -A -t -c "SELECT entity_id FROM audit_log WHERE mutation_type = 'ACCOUNT_DELETE'" > account_delete_ids.txt
```

- `LIVE_URL` es la URL directa de la base viva. Nunca se escribe en el historial del shell.
- El archivo contiene seudónimos HMAC. Guárdelo fuera del repositorio y bórrelo al terminar.

**Brecha B-3 (borrados posteriores al dump que no son de cuenta).** El paso 1 solo recoge `ACCOUNT_DELETE`. C3.3 exige reaplicar también:

- retiros de consentimiento de IA (`ai_consents`, propósitos `ASSISTANT`, `SUGGESTIONS` y `AI`);
- borrados del historial del asistente (`ai_assistant_turns`) por retiro de consentimiento, por pérdida de acceso a la mascota (D22-20) o por vencimiento;
- borrados de sugerencias por retiro o por vencimiento de 12 meses;
- revocaciones de enlaces (ya cubiertas por el paso 4b).

En `src/` no encontré un `mutation_type` de auditoría para el retiro de consentimiento de IA ni para la pérdida de acceso. Por eso no hay fuente de datos para reaplicar esos borrados. Se necesita una decisión de Neo y de `/keymaker` sobre cómo registrarlos antes de promover el historial. Mientras tanto, la reaplicación de esos borrados **no es verificable** con el procedimiento actual.

### Paso 2. Restaurar

Origen para dump: `terraform/README.md`, paso 2.

```bash
gcloud storage cat "gs://${BUCKET}/dumps/<fecha>.sql" | psql "$RESTORED_URL" -X -v ON_ERROR_STOP=1 --single-transaction
```

- `RESTORED_URL` es la URL directa de una rama o base vacía de Neon creada para restaurar.
- `--single-transaction` y `ON_ERROR_STOP=1` abortan y revierten ante el primer error.
- **Brecha B-1 (formato).** El respaldo semanal de `terraform/README.md` usa `pg_dump` en formato plano (SQL), y el comando de restauración usa `psql`. `scripts/migration-safety-021.sh` crea copias con `--format=custom`, que `psql` no puede restaurar. Antes de restaurar, confirme el formato del objeto con `gcloud storage cat "gs://${BUCKET}/dumps/<fecha>.sql" | head -c 200`. Si el objeto no es SQL plano, use `pg_restore`, y deje constancia en el registro.

Para PITR de Neon: cree la rama restaurada desde la consola de Neon, con un instante dentro de las últimas 6 horas. No hay comando de CLI verificado en el repo. Anote el instante y la URL directa de la rama.

### Paso 3. Reaplicar los borrados de cuenta por HMAC

Origen: `terraform/README.md`, paso 3. Requiere el mismo `ARGOS_AUDIT_HMAC_SECRET` que la base viva. Rotarlo rompe este paso.

1. Calcule el HMAC de cada `users.id` restaurado y cruce con `account_delete_ids.txt`. Comando de `terraform/README.md`, paso 3 (sin repetirlo aquí).
2. Elimine las cuentas coincidentes en una transacción, en el orden de hoja a raíz del caso de uso `DeleteAccountUseCase` (B9), con el bloque SQL de `terraform/README.md` paso 3.
3. Compruebe `referencias_restantes = 0` (poscondición B10).

Nota del runbook: `\copy` requiere `psql` cliente local y lee el archivo de la máquina donde corre `psql`.

Nota del runbook (H-K-T454-2): el `audit_log` restaurado conserva en claro los IDs de las cuentas borradas. Este procedimiento no lo corrige.

### Paso 3b. Reaplicar borrados 022 (brecha B-3, no ejecutable todavía)

Plantilla. **No ejecutar** hasta que existan las tablas y la fuente de datos de B-3:

- Fuente: lista de `user_id` y `pet_id` con retiro de consentimiento de IA, o con pérdida de acceso a la mascota, con fecha posterior al dump. Pendiente de definición (B-3).
- Acción: borrar en la base restaurada `ai_assistant_turns` y `suggestions` de esos pares, y las filas de `ai_consents` retiradas. El borrado en cascada de cuenta ya cubre `ai_assistant_turns`, `suggestions` y `ai_consents` cuando la cuenta se borra (`ON DELETE CASCADE`, `data-model.md`).
- Verificación: consulta de conteo de filas residuales, que debe ser 0 para cada lista.

### Paso 4. Revocar sesiones restauradas

Origen: `terraform/README.md`, paso 4. Revoca todas las sesiones del dump.

### Paso 4b. Revocar enlaces para el veterinario (obligatorio)

Origen: `terraform/README.md`, paso 4b, y `scripts/restore-share-links.ts`.

```bash
RESTORED_URL="$RESTORED_URL" npx tsx scripts/restore-share-links.ts
```

Debe terminar con código 0. Con código 1, no reabra el servicio.

### Paso 5. Eliminar la rama o base temporal

Origen: `terraform/README.md`, paso 5. Se borra en la consola de Neon (Branches). No hay comando CLI verificado.

### Paso 6. Registrar RPO y RTO

Origen: `terraform/README.md`, paso 6. RPO objetivo <= 7 días (dump) o <= 6 horas (PITR). RTO objetivo <= 2 horas (NFR-CLD-015).

### Paso 7. Reabrir el servicio

Origen: `terraform/README.md`, final de la sección de restauración. Cambie `TF_VAR_database_url` (secreto de GitHub, rol `argos_app`, URL con `-pooler`) y siga el runbook de rotación: nueva versión numérica, revisión sin tráfico, humo, promoción. Esa parte está ensayada en T478 y T469 según el runbook.

Solo después de los pasos 1 a 4b. El orden es: pasos 1-4 y 4b, luego 5 y 6, y solo después la rotación de `TF_VAR_database_url` (`terraform/README.md`).

## 4. Comprobaciones posteriores

- Ninguna cuenta de `account_delete_ids.txt` tiene fila en `users` de la base que sirve.
- Ningún enlace de `share_links` con `revoked_at` nulo.
- Ninguna sesión del dump válida.
- Conteo de referencias de B-3 igual a 0 (cuando B-3 esté resuelto).
- `/internal/maintenance` ejecutado una vez y 0 huérfanos en `scenes/` y `households/` (`terraform/README.md`, sección de escena).

## 5. Lo que este procedimiento NO garantiza

- Escrituras entre el punto de corte y la reapertura (B-2).
- Borrados de consentimiento, turnos y sugerencias posteriores al dump (B-3).
- Formato correcto del dump (B-1, a confirmar antes de restaurar).
- Que la rama de Neon o el bucket estén cifrados en reposo (sección 6).

## 6. Pendiente de verificación externa (C2.3): cifrado en reposo

**Estado: PENDIENTE DE VERIFICACIÓN EXTERNA. No afirmado.** Ningún documento del repo confirma el cifrado en reposo de Neon ni de GCS con una fuente verificada. `terraform/README.md` dice «Sin cifrado propio: el bucket cifra en reposo», pero es una afirmación del runbook, sin cita de la documentación del proveedor. El acta `claude/acta-022-T3432-rama.md` (C2.3) lo marca como «Fuente externa, no verificada en este acta».

Qué debe revisar Neo o un operador, sin usar claves de API ni modificar nada:

1. **Neon (base de datos, proyecto de ARGOS, región `aws-us-east-2` según `ai-notice-retention.md` N-5).**
   - Consultar la documentación pública de seguridad de Neon y buscar la sección de cifrado en reposo (encryption at rest). Confirmar que aplica al plan contratado y a la región.
   - Confirmar también qué copias y respaldos gestiona Neon (H-08 dice que solo hay rama `production` con PITR de 6 horas; no afirmar más).
   - Registrar la URL exacta de la documentación consultada y la fecha. `/link` no fija URLs de documentación de Neon sin verificarlas.
2. **GCS (bucket `argos-<project_id>-exports`, `us-central1`).**
   - Consultar la documentación de Google Cloud sobre cifrado por defecto en reposo (Default encryption at rest) y confirmar que aplica a los buckets de Cloud Storage.
   - Confirmar si el bucket usa clave gestionada por el cliente (CMEK). `terraform/buckets.tf` no declara ningún bloque de cifrado, así que el resultado esperado es la clave gestionada por Google, pero hay que comprobarlo.
   - Comando de solo lectura sugerido, a confirmar con la salida real del operador: `gcloud storage buckets describe "gs://argos-<project_id>-exports" --format="yaml(default_kms_key)"`. Si el campo está vacío, no hay CMEK.
3. **Registro:** cuando Neo confirme, anotar en `specs/022-integracion-llm-ia-pulido/ai-notice-retention.md` (N-5 y H-08) la fuente y la fecha. Esta nota no la modifica `/link` en este encargo.

Observación de cruce (D22-15): Neon está en `aws-us-east-2` (Ohio, EE. UU.) y el bucket en `us-central1`. Esto no es cifrado, pero sí afecta a la declaración de residencia. No se trata aquí.

## 7. Dry-run (pendiente)

- El encargo de T3454 pide una prueba con dry-run sin tocar producción. **No se ha ejecutado.** Este encargo es solo lectura y no se llamó a Neon, GCS ni a ninguna base.
- Opción de prueba local propuesta: contenedor PostgreSQL 17 efímero, como en las verificaciones previas de `/link` (`claude/log-link.md`, 2026-11-28), con datos sintéticos, un dump generado con el comando de `terraform/README.md` y restauración con los pasos 2 a 4b. Requiere autorización de Neo, porque levanta un contenedor local.
- Una prueba de restauración real contra una rama de Neon requiere autorización explícita de Neo (Nivel 2) y no se propone sin ella.

## 8. Decisiones pendientes para Neo

1. Definir la fuente de datos de los borrados de B-3 (consentimiento, turnos, sugerencias, pérdida de acceso) antes de promover el historial a producción.
2. Confirmar el formato del dump (B-1) y, si hace falta, la ruta de `pg_restore`.
3. Definir cómo se congela o se acota la escritura durante la restauración (B-2).
4. Autorizar, si lo desea, la prueba local de la sección 7.
5. Realizar la verificación externa de la sección 6 y registrar la fuente.
