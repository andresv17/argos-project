# Lectura de producción solo lectura — bug #157 («No se pudo cargar tu perfil» en /admin)

Fecha de ejecución: 2026-12-07 (UTC ~18:30–18:45) · Autor: /link (subagente) · Autorización: Neo (Nivel 2), 2026-12-07 · Alcance: SOLO LECTURA (Neon `SELECT` dentro de `BEGIN READ ONLY` + `ROLLBACK`; Cloud Run `logging read`). Sin migraciones, despliegues, escrituras, cambios IAM, reinicios ni borrados. Sin commit. Sin credenciales en disco ni en el informe.

Acceso a la cadena de conexión: se leyó el secreto `argos-database-url` de Secret Manager (proyecto `argos-av-2026`) y se inyectó por stdin en un proceso de consulta efímero (script en el scratchpad de la sesión, sin la cadena escrita en disco ni impresa). No se pidió en el chat. Ese script solo imprimió nombres de migración, conteos, timestamps y nombres de tabla.

## 1. Neon — `schema_migrations` (H1)

| Comprobación | Resultado |
|---|---|
| Versión `0049_admin_credentials` | **Presente**, `applied_at` 2026-12-06T01:12:41.695Z |
| Versión `0050_admin_profiles` | **Presente**, `applied_at` 2026-12-06T01:12:41.860Z |
| Total de versiones aplicadas | **51** (de `0001_baseline` a `0051_admin_notification_reads`, sin huecos en la secuencia) |
| Tablas admin en `public` | `admin_credentials`, `admin_profiles`, `admin_notification_reads` (las tres existen) |

Nota: la columna del registro de migraciones es `version` (TEXT) y los valores llevan sufijo de nombre, por ejemplo `0049_admin_credentials`.

## 2. Cloud Run — servicio `argos` (proyecto `argos-av-2026`, us-central1), últimas 72 h

Ventana: desde 2026-12-04T20:10:43Z hasta ahora. Solo `gcloud logging read`.

**Peticiones a `/api/admin/profile` (6 en total, todas GET):**

| Timestamp (UTC) | Status | Host | Revisión |
|---|---|---|---|
| 2026-12-06T01:16:49Z | 200 | tipi.pet | argos-00109-quj |
| 2026-12-06T01:16:52Z | 200 | tipi.pet | argos-00109-quj |
| 2026-12-06T01:16:54Z | 200 | tipi.pet | argos-00109-quj |
| 2026-12-06T01:16:55Z | 200 | tipi.pet | argos-00109-quj |
| 2026-12-06T01:17:00Z | 200 | tipi.pet | argos-00109-quj |
| 2026-12-06T01:17:24Z | 200 | tipi.pet | argos-00109-quj |

- Ninguna petición a `/api/admin/profile` después de 2026-12-06T01:17:24Z.
- Los seis 200 caen justo después del despliegue de las 01:11Z y tienen apariencia de verificación post-despliegue (no confirmado).

**Errores y señales buscadas en la ventana de 72 h:**
- `42P01`: **0 entradas** (en cualquier severidad, texto o jsonPayload).
- `PROFILE_LOAD_FAILED`: **0 entradas**.
- `ERR-*` relacionado con perfil: **0 entradas**.
- Búsqueda amplia de `profile` en texto o mensaje: **0 entradas**.
- Cualquier petición con ruta `/admin` en la ventana: 66×200, 1×204, 2×302, 3×304, 12×404 (sin 5xx).
- Única familia de 5xx: 4 entradas ERROR `503` en `/internal/maintenance` ("instance failed the readiness check"; 2026-12-05T08:00Z, 2026-12-05T10:00Z, 2026-12-06T05:00Z, 2026-12-07T07:30Z). No están relacionadas con el perfil.

**Ventana UTC y host de 42P01 o 5xx relacionados con el perfil:** no aplica. No hay ninguno en las 72 h.

## 3. Respuesta HTTP real con sesión de administrador — PENDIENTE

- No hay cookie de sesión de administrador en el entorno de la sesión (comprobado solo por nombres de variables de entorno; no hay variable con cookie ni sesión admin).
- No se pidió en el chat. No se hizo `GET /api/admin/profile` autenticado.
- Pendiente: que Neo aporte una sesión admin por canal seguro, o que la prueba se haga desde su navegador (status, `content-type`, presencia de `ETag`).

## 4. Conclusión explícita sobre H1

**H1 (0049/0050 ausentes → 42P01 → 500): DESCARTADA.**

Evidencia:
- Neon: `0049_admin_credentials` y `0050_admin_profiles` están aplicadas (2026-12-06T01:12:41Z), con sus tres tablas admin presentes.
- Cloud Run: 0 entradas `42P01` y 0 `PROFILE_LOAD_FAILED` en 72 h; las 6 peticiones a `/api/admin/profile` devuelven 200.

Lo que la lectura **no** explica: el fallo que reporta Neo no aparece en los logs de producción. Las únicas peticiones al endpoint son de 2026-12-06T01:16–01:17Z y ninguna posterior. Posibles explicaciones, no verificadas:
1. La petición fallida no llega a `argos` (otro host o ruta, o el fallo ocurre antes de salir del cliente).
2. El fallo se produjo en una sesión o momento anterior a la ventana (no hay peticiones de perfil desde el 2026-12-06T01:17Z).
3. El fallo es de cliente (`getOwnProfile` / `ProfilePanel`), coherente con `claude/diag-022-T3210-perfil-admin.md` §4 (causa no identificada localmente, opacidad por `PROFILE_LOAD_FAILED` que colapsa red, 5xx y 404).

## 5. Plan de remedio T3216

**No redactado.** La condición de la instrucción (H1 confirmada) no se cumple. No se creó `claude/diag-022-T3216-remedio.md`.

## 6. Recomendaciones

1. Neo reproduce el fallo en `https://tipi.pet/admin` y anota hora exacta (UTC) y host. Si el fallo es real, esa petición debería aparecer en los logs de `argos`; si no aparece, la causa está en cliente o en otro host. Repetir esta misma lectura con esa ventana.
2. Capturar el status HTTP y `content-type` de `GET /api/admin/profile` desde el navegador de Neo (paso 3 pendiente).
3. Mantener T3211 (caracterización) y el diagnóstico de causa en la UI, según `claude/diag-022-T3210-perfil-admin.md` §6. El diagnóstico de status/causa en `FAILED` (T3212, commit 04de021) ya permitiría distinguir el caso en la siguiente reproducción.
4. Ninguna mutación se ejecutó; no hay nada que revertir en Neon ni en Cloud Run.
