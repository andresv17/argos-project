# Anexo — Retención, baja y reversa de los datos de administrador (Delta 021-sexies) `[GH:#139]`

> **Estado: `DRAFT` — decisiones de retención APROBADAS por Neo (Nivel 2) el 2026-12-05 (ver §7.1); la casilla formal de firma sigue sin marcar (solo Neo).** Autor: `/architect`, 2026-12-05, por mandato de Neo. Cierra los hallazgos MEDIA de `/rama` (retención de `admin_credentials` y `admin_profiles`; copia previa y reversa inexistentes) registrados en `claude/log-rama.md` (2026-12-04, auditoría del commit `a0c0551`). **No modifica contratos, migraciones desplegadas ni código.** Los valores de §7.1 están aprobados por Neo y rigen para la implementación (T-RET-1..4 en `tasks.md`, Bloque R).

## 1. En lenguaje llano
Hoy una cuenta de administrador con contraseña, su perfil (nombre visible, zona horaria, avisos) y su foto **se guardan sin fecha de caducidad**, y «deshabilitar» solo apaga el acceso sin borrar nada. Esta propuesta separa dos cosas:
- **Deshabilitar** = pausa reversible. No se borra nada; se puede reactivar con la misma contraseña (EDGE-021-029).
- **Baja definitiva** = borrar lo personal. Ocurre a los **365 días** de estar deshabilitada (el mismo plazo que ya aprobaste para delegados en 011) o antes, **a petición**, con tu orden. Se borran el nombre, la zona horaria, las preferencias y la foto, y el usuario y la huella de la contraseña se reemplazan por valores vacíos. Queda un esqueleto sin datos personales (identificador interno, rol y fechas) para que la auditoría siga siendo coherente.

Además se deja escrito **cómo hacer una copia antes de migrar** y **cómo deshacer** las migraciones de administrador si algo sale mal, con un script que por defecto solo simula y que no borra nada sin tu confirmación escrita.

## 2. Inventario de datos (qué hay, de quién, cuánto dura hoy y propuesto)
| Dato | Tabla / lugar | ¿Personal? | Hoy | Propuesto |
|---|---|---|---|---|
| Usuario (`username`, `username_lower`) | `admin_credentials` (PG 0049 / SQLite 0053) | Sí (identificador) | Sin plazo | Baja definitiva: reemplazado por `retirado-<admin_id completo>` |
| Huella de contraseña (`password_hash`, scrypt) | `admin_credentials` | Sí (credencial) | Sin plazo | Baja definitiva: centinela `!no-password!` (ya existe en el adaptador, ADR-008-14: nunca verifica, tiempo constante) |
| `person_id` (control dual) | `admin_credentials` | Pseudónimo | Sin plazo | Baja definitiva: `NULL` |
| Rol, estado, `created_by_admin_id`, fechas, `must_change_password` | `admin_credentials` | No (operativo) | Sin plazo | Se conservan (esqueleto) |
| Sesiones (solo SHA-256 del token) | `admin_credential_sessions` | Técnico | Purga programada tras vida absoluta (`937d6f9`, H-RAMA-021O-03) | Sin cambio; además se borran al deshabilitar (ya ocurre) |
| Intentos fallidos (usuario válido + hora) | `admin_credential_attempts` | Técnico | Purga programada fuera de la ventana de bloqueo (`937d6f9`); usuarios mal formados no se guardan (H2) | Sin cambio; en la baja se borran los del usuario antiguo |
| Nombre visible, zona horaria, preferencias | `admin_profiles` (PG 0050 / SQLite 0054) | Sí | Sin plazo | Baja definitiva: **fila borrada** |
| Foto propia | GCS `admins/<admin_id>/avatar/<avatar_object_id>` | Sí | Sin plazo | Baja definitiva: objeto borrado por la cola de claves existente |
| Estado «leído» de la campana | `admin_notification_reads` (PG 0051 / SQLite 0055, DRAFT) | Pseudónimo | Retención 90 d (DD-21-28) | En la baja se borran sus filas por `admin_id` |
| Auditoría (ids y acciones, **sin** usuario ni nombre) | `admin_audit_entries` | Pseudónimo | `ARGOS_AUDIT_RETENTION_DAYS` = 730 | Sin cambio: tras la baja el `admin_id` ya no se puede ligar a una persona |

## 3. Decisiones propuestas (técnicas del arquitecto; el plazo y la supresión a petición son de Neo)
| Id | Decisión | Alternativa descartada |
|---|---|---|
| **DD-21-31** | **Deshabilitar no borra** (reversible, EDGE-021-029). Es el único estado previo a la baja; no hay plazo de gracia distinto. | Borrar al deshabilitar: impide reactivar y contradice DD-21-25. |
| **DD-21-32** | **Baja definitiva automática a los 365 días de `DISABLED`**, usando la **misma constante** `ADMIN_DELEGATE_DISABLED_RETENTION_DAYS` (única fuente, INV-ARCH-006); no se crea otra. El reloj es `updated_at` (se fija al deshabilitar; cualquier escritura posterior lo reinicia, lado seguro: nunca borra antes de tiempo). Sin columna nueva ni migración. | Constante nueva: dos plazos para el mismo ciclo de vida divergen con el tiempo. Columna `disabled_at`: migración con `ALTER` sin necesidad. |
| **DD-21-33** | **Anonimizar, no borrar, `admin_credentials`**: conserva `admin_id`, `role`, `status = DISABLED`, `created_by_admin_id`, `created_at`, `must_change_password`, `password_changed_at` y fija `updated_at = ahora`; reemplaza `username`/`username_lower` por `retirado-<admin_id completo>`, `password_hash` por `!no-password!` y `person_id` por `NULL`. La idempotencia se decide por el centinela del hash (no por el prefijo del usuario, que cualquiera podría escribir). La fila no se puede reactivar con acceso útil: el hash nunca verifica (EDGE-021-036). | Borrar la fila: rompe la coherencia con `admin_audit_entries`, `admin_notification_reads` y `person_id` de otras tablas (sin FK por INV-ADM9-002). |
| **DD-21-34** | **La baja borra en una sola transacción** la fila de `admin_profiles`, las filas de `admin_notification_reads` y los intentos del usuario antiguo, y **encola** el borrado de la foto con el mecanismo existente (clave del objeto saliente), nunca dentro de la transacción de BD. Sin la foto borrada, la baja no se considera completa (EDGE-021-037). | Borrar el objeto antes de confirmar la transacción: si la BD falla queda perfil sin foto. |
| **DD-21-35** | **Alcance**: cuentas con contraseña (`admin_credentials`) y los perfiles de **todos** los administradores dados de baja (incluidos los de Google: cuando 011 anonimiza al delegado `DISABLED` a los 365 días, la misma purga borra su `admin_profiles`, sus lecturas y su foto). **El raíz (`ARGOS_ADMIN_EMAILS`) queda fuera de la baja automática.** Dependencia: la purga de delegados de 011 **ya existe** (`purgeDelegateData`, ejecutada por `runMaintenance`; cierra DEUDA-011-PURGA-DELEGADOS). T-RET-1 **unifica sobre ella** (commit `35685d9`): la misma función, en la misma transacción y con la misma constante de 365 días, anonimiza al delegado de Google y además anonimiza `admin_credentials`, borra el perfil y encola la foto; no se crea una purga paralela. La decisión de Neo (365 días, anonimizar, borrar) no cambia. | Dos purgas separadas: dos transacciones y dos ventanas de inconsistencia. |
| **DD-21-36** | **Supresión a petición**: un administrador que pida borrar sus datos se **deshabilita** y, con **orden escrita de Neo** (acta en `claude/`), se aplica la baja definitiva sin esperar los 365 días. Sin ruta HTTP ni botón (EXT-21-01: no se inventa un mecanismo alternativo); se ejecuta con un script de mantenimiento (T-RET-2, §6). | Botón «borrar mi cuenta»: superficie nueva sin decisión de producto de Neo. |
| **DD-21-37** | **Alias de baja = `retirado-` + `admin_id` completo** (36 caracteres, 45 en total; cabe en el `CHECK` de 3 a 64 de `username`). Motivo: `admin_id` es UUID v4 (`CryptoUuidAdapter`), así que los 8 primeros caracteres son solo 32 bits de entropía; dos bajas con el mismo prefijo chocarían con el índice único `username_lower` y abortarían toda la pasada de mantenimiento, y como el reintento fallaría igual, ninguna otra baja pendiente se aplicaría. El `admin_id` completo es clave primaria, por lo que el alias es único por construcción, sin sufijo, sin reintento y sin comprobación previa. Longitud mínima que garantiza unicidad: el id completo; cualquier prefijo menor solo reduce la probabilidad, no la elimina. El alias no es dato personal (es un UUID aleatorio ya presente como clave) y la idempotencia sigue decidiéndose por el centinela del hash (DD-21-33). Es un detalle de implementación de la decisión de Neo (anonimizar el usuario); no altera plazo ni alcance. | Prefijo de 8 con sufijo determinista ante colisión: exige detectar la colisión (lectura previa) y deja alias de longitud variable. Ampliar a 12 o 16: sigue siendo probabilístico. Hash del id: lógica extra sin ventaja sobre el propio id. |

**Invariante propuesto (INV-021-015):** tras la baja definitiva de un `admin_id`, ninguna tabla ni objeto de GCS contiene su usuario, su huella verificable, su nombre visible, su zona horaria, sus preferencias ni su foto; solo persisten el esqueleto de DD-21-33 y la auditoría pseudónima.
**Escenarios propuestos:** **EDGE-021-036** (una cuenta anonimizada no autentica: el login responde el mismo 401 genérico y con tiempo comparable que un usuario inexistente; no se puede reactivar con acceso útil). **EDGE-021-037** (si el borrado de la foto falla, la clave queda en la cola y la purga reintenta; la baja no repite ni pierde filas; ejecutarla dos veces da el mismo resultado).

## 4. Copia previa y reversa de PG 0049/0050 y SQLite 0053/0054
**Hecho técnico clave:** las cuatro migraciones solo hacen `CREATE TABLE`/`CREATE INDEX` de tablas **nuevas y vacías**; no hay riesgo de perder datos existentes al aplicarlas. La copia sirve de **punto de retorno** (si luego hay que deshacer con datos ya cargados) y de respaldo del propio `schema_migrations`. El migrador de PG corre cada migración en una transacción con `lock_timeout = 5 s` (`scripts/migrate-postgres.ts`); el de SQLite, también transaccional (`sqlite-database.ts`). Versiones en `schema_migrations`: PG `0049_admin_credentials`, `0050_admin_profiles` (sin `.sql`); SQLite `0053_admin_credentials.sql`, `0054_admin_profiles.sql` (con `.sql`).

Herramienta: **`scripts/migration-safety-021.sh`** (creado por `/architect`; no toca `src/`, `tests/` ni `src/generated/`).

### 4.1 Antes de migrar (copia previa)
1. **SQLite (desarrollo/local):** `bash scripts/migration-safety-021.sh backup --engine sqlite --db <ruta .sqlite> --out <dir fuera del repo>` (usa `.backup` de SQLite, seguro con la base en uso; verifica `PRAGMA integrity_check`).
2. **PostgreSQL (Neon, producción):** `DATABASE_URL_DIRECT=… bash scripts/migration-safety-021.sh backup --engine postgres --out <dir fuera del repo>` (`pg_dump --format=custom`; requiere `pg_dump`; verificar luego con `pg_restore --list`). Alternativa equivalente si el plan de Neon lo permite: una *branch* de Neon tomada justo antes (no verificada por el arquitecto: lo confirma `/link`).
3. La copia contiene datos personales: **fuera del repositorio**, permisos de solo propietario (`chmod 700` del directorio), nunca en un commit, y **se borra a los 30 días** de confirmar el despliegue estable. Ubicación definitiva: la decide Neo (por defecto, disco local de Neo fuera del repo).
4. Aplicar la migración con el procedimiento vigente (`tsx scripts/migrate-postgres.ts` / arranque del servidor SQLite).

### 4.2 Reversa (solo si hay que deshacer)
Orden obligatorio (no saltar pasos):
1. **Desplegar la imagen anterior** (sin código que lea estas tablas). Con el código nuevo corriendo, la reversa rompe `/admin`.
2. **Tomar una copia nueva** con el §4.1 (los datos creados desde la migración existen solo ahí).
3. **Simulacro:** `bash scripts/migration-safety-021.sh rollback --engine <sqlite|postgres> [--db …]` (sin `--apply` no cambia nada; muestra filas por tabla y el SQL exacto).
4. **Aplicar:** `… rollback … --apply --confirm ROLLBACK-021-ADMIN-TABLES --backup <archivo de la copia>`. Una sola transacción: `DROP TABLE` de `admin_profiles`, `admin_credential_attempts`, `admin_credential_sessions`, `admin_credentials` y `DELETE FROM schema_migrations` **solo** de las dos versiones de la 021. **Esa limpieza es imprescindible:** sin ella el migrador da la versión por aplicada y, al volver a desplegar la 021, las tablas no se recrean y `/admin` falla. Si las tablas tienen filas, el script **se niega** salvo `--allow-data-loss` (orden expresa de Neo: se perderían cuentas, perfiles y sesiones).
5. **Verificar:** el script comprueba que no queden las tablas ni las versiones; luego `/readyz` en verde (criterio de subconjunto: versiones aplicadas de más no bloquean, `assertSchemaReady`).
6. **No cubierto, a propósito:** los objetos de GCS bajo `admins/` (la reversa no los borra; limpiarlos requiere orden de Neo, primero con `gsutil ls` solo lectura) y las migraciones previas de la 021 (PG 0048 / SQLite 0052, foto sin recorte; ver `avatar-focus-annex.md`).
7. **Volver a avanzar:** re-desplegar la 021 recrea las cuatro tablas vacías; los datos se recuperan solo desde la copia con `pg_restore -t <tabla> --data-only` (PG) o `sqlite3 … ".read"`/`ATTACH` (SQLite), con revisión de `/rama`.

### 4.3 Estado de la verificación
- **SQLite: probado** en una copia temporal con las migraciones reales 0053/0054 (copia verificada, simulacro, rechazo sin `--confirm`, rechazo con filas sin `--allow-data-loss`, reversa con retiro de las dos versiones y conservación de `0052`).
- **PostgreSQL: NO probado** (el equipo del arquitecto no tiene `psql` ni `pg_dump`; el script falla cerrado si faltan). Debe probarse contra una base PG desechable antes de confiar en él (T-RET-3, §6).

## 5. Qué NO cambia
Sin migraciones nuevas en este delta (la baja no necesita columnas); sin contratos nuevos ni cambios de rutas; `ARGOS_AUDIT_RETENTION_DAYS` y la purga de sesiones/intentos intactas; la reversa de las migraciones de foto (0048/0052) y de la campana (0051/0055) queda fuera de este anexo.

## 6. Tareas (T-RET-1..4, añadidas como casillas `[ ]` a `tasks.md`, Bloque R, el 2026-12-05 por orden de Neo)
| Id propuesto | Tipo / agente | Alcance |
|---|---|---|
| **T-RET-1** | `[IMPL]` `/keymaker` | Caso de uso y purga programada de baja definitiva (DD-21-32..35) junto con la purga de delegados de 011 (DEUDA-011-PURGA-DELEGADOS); repos memory/SQLite/PG; cola de borrado de foto. Sin migración. |
| **T-RET-2** | `[IMPL]` `/keymaker` | Script `scripts/anonymize-admin.ts` (simulacro por defecto, `--apply` + acta de Neo) para la supresión a petición (DD-21-36). |
| **T-RET-3** | `[LOCAL]` `/link` + `/rama` | Probar `migration-safety-021.sh` (rama PG) contra Postgres desechable; fijar ubicación y caducidad de las copias. |
| **T-RET-4** | `[TEST]` `/keymaker` | Prueba de `compile-contracts.sh --feature 021` (equivalente a `t2709-contratos-020.spec.ts`) y pruebas de INV-021-015, EDGE-021-036/037. |

## 7. Decisiones de Neo (`TO: Neo (Andrés Vallejo — Level 2)`)
### 7.1 Aprobadas por Neo el 2026-12-05
1. **Plazo de baja definitiva: 365 días desde `DISABLED`** (misma constante `ADMIN_DELEGATE_DISABLED_RETENTION_DAYS` de 011).
2. **Anonimizar `admin_credentials`** (DD-21-33) y **borrar** `admin_profiles`, la foto y las lecturas (`admin_notification_reads`) (DD-21-34).
3. **Supresión a petición** (DD-21-36): solo con **orden escrita de Neo** y script de mantenimiento; sin botón ni ruta HTTP.
4. **Copias previas fuera del repositorio, con caducidad de 30 días** (ubicación concreta se fija en T-RET-3).
5. **Purga unificada** de la baja de credenciales/perfiles de 021 con la purga de delegados de 011 (T-RET-1; DEUDA-011-PURGA-DELEGADOS).

**Firma formal de Neo (Nivel 2):** `[x] Firmada` — Firmada por Neo el 2026-12-05 (orden directa de Neo, Nivel 2, registrada por `/architect`). Aprobación de contenido registrada arriba.
