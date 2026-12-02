# /rama · Feature 018 · Baseline de privacidad y logs (T2503, Fase 0) · solo lectura

- Fecha: 2026-12-02 · Rama: `018-seguridad-2-0` (HEAD 89cdd68) · Alcance: exclusiones de Cloud Logging, retención, PII en registros de aplicación.
- Sin edición de `src/`, `terraform/`, `specs/`, `tasks.md` ni contratos. Sin `[x]`, sin push. Ningún valor real de token, correo o IP se reproduce aquí: solo archivo, línea y regla.
- Fuera de esta pasada: baseline de cobertura (`vitest --coverage`) y confirmación de herramientas (Q18-04) de T2503. Pendientes de `/keymaker`.

## 1. Veredicto

**APTO CONDICIONADO.** El diseño de logs ya es sólido (serializadores de petición por plantilla, redacción global de texto en `logMethod`, exclusiones por ruta de los tokens conocidos). No bloquea la Fase A, pero B5 no puede cerrarse sin: (a) cerrar los huecos de exclusión de §3, (b) ampliar la lista de campos sensibles y (c) decisión de Neo sobre retención de `_Default` y IP de Cloud Run (§4). STATUS: **Validation Required**.

## 2. Exclusiones de Cloud Logging (`terraform/logging.tf`)

Todas usan `resource.type="cloud_run_revision"` sobre `httpRequest.requestUrl`. Ninguna está aplicada en Logs Explorer desde este repo: la verificación es `[HUM]` (T2595, REQ-IAC18-004).

| Filtro (línea) | Cubre | Evaluación |
|---|---|---|
| `shared_token_requests` (:10) `:"/shared/"` | `/shared/{token}` y `/api/shared/{token}/...` (subcadena común) | OK. Cubre también avatar y archivos por token. |
| `invitees_search_requests` (:23) `:"/invitees?q="` | `/api/households/{h}/invitees?q=` | OK solo si `q` es el primer parámetro (ver H-03). |
| `google_auth_callback_requests` (:34) | `/api/auth/google/callback` (code, state) | OK. |
| `admin_google_auth_callback_requests` (:46) | `/api/admin/auth/google/callback` | OK. |
| `emergency_qr_page_requests` (:58) `=~ ^https?://[^/]+/e/` | `/e/{token}` | OK, anclado. Requiere que `requestUrl` sea URL absoluta (así lo entrega Cloud Run). |
| `emergency_qr_api_requests` (:67) `=~ ^https?://[^/]+/api/emergency/` | `/api/emergency/{token}` | OK, anclado. |
| `pets_preview_requests` (:80) `:"/clinical-summary/pets"` | `petIds` en query | OK. |
| `co_owner_invitees_search_requests` (:92) `:"/co-owner-invitees"` | `?q=` de co-propietarios | OK. |
| `promo_visit_requests` (:106) `/api/public/visits` y `[?&]src=` | visitas y fuente de campaña | OK. |
| `notifications_id_cursor_requests` (:121) | `/api/notifications/{id}/...` y `?cursor=` | OK, quirúrgico (precedente Neo d). |

Huecos detectados (ver §3): `GET /api/pets?q=` y `GET /api/chip-requests?cursor=` no tienen exclusión.

## 3. Hallazgos (ruta:línea)

- **H-01 MEDIA — Búsqueda de mascotas sin exclusión.** `src/infrastructure/http/routes/pets.routes.ts:35` (`GET /api/pets`, cabecera de la ruta :4 documenta `?q=`). La consulta viaja en la URL y el registro de Cloud Run la guarda en `_Default`. Mismo patrón que `invitees` (:23), que sí está excluido. Recomendación: añadir exclusión `httpRequest.requestUrl:"/api/pets?q="` o `=~ "/api/pets[?]"` (cuidado: no excluir `/api/pets/{id}`), con prueba de regex (T2513).
- **H-02 MEDIA — Cursor de solicitudes de chip sin exclusión.** `src/infrastructure/http/routes/chip.routes.ts:89` (`GET /api/chip-requests?cursor=`). El cursor es `base64url(userId|createdAt|id)` (:35): es decodificable y contiene el id de usuario. Precedente: `notifications` cursor excluido (`logging.tf:121`). Recomendación: añadir `/api/chip-requests?` con `cursor=`.
- **H-03 BAJA — Exclusión de `invitees` depende del orden de parámetros.** `logging.tf:23` busca `/invitees?q=`. Una petición `?x=1&q=` no coincidiría. Recomendación: `=~ "/invitees[?]([^&]*&)?q="`.
- **H-04 MEDIA — IP del cliente en el registro de plataforma.** `src/infrastructure/http/cloud-logging.ts:9-10` documenta que `run.googleapis.com/requests` (IP, URL, user-agent) lo escribe Cloud Run y la app no lo suprime. La IP es dato personal según la interpretación habitual de Ley 1581/2012 y del RGPD. No hay en el repo ninguna retención configurada: la retención de `_Default` es la del proyecto por defecto (no verificada en disco). Requiere decisión de Neo (Nivel 2 en retención y base legal): fijar días en `google_logging_project_bucket_config` o aceptar y documentar.
- **H-05 BAJA — Retención no declarada en Terraform.** Búsqueda `retention|_Default|google_logging_project_bucket` en `terraform/`: solo aparece el comentario de `logging.tf`. Verificación `[HUM]`: `gcloud logging buckets describe _Default --location=global --project=<p>` y anotar `retentionDays`.

## 4. PII y secretos en registros de la aplicación

### 4.1 Mecanismos existentes (correctos)
- `src/infrastructure/http/cloud-logging.ts:157-158` `serializeRequest`: solo método y ruta con plantilla (`routeOptions.url`), sin query, IP, cookie ni Authorization. Rutas no existentes: `(sin-ruta)` (:151).
- `cloud-logging.ts:168-175` `serializeError`: solo SQLSTATE y nombre de restricción; nunca `message`, `stack`, `detail`.
- `cloud-logging.ts:198` `redact` de `req.headers.cookie` y `res.headers["set-cookie"]`.
- `cloud-logging.ts:199-202` serializadores `req`/`err` y `logMethod` que pasa todo argumento de pino por `scrubValue` → `redactSecrets` (:94-115): correos (:111), URL firmadas y `X-Goog-*` (:100-101), claves de objeto de medios (:102), `/shared/<token>` (:103), `/e/` y `/api/emergency/` (:104), `/c/` (:105), cookie de admin (:108), `DATABASE_URL` y sus fragmentos (:112-113).
- `cloud-logging.ts:91` `SENSITIVE_FIELDS` (`token`, `signedUrl`, `objectKey`, `microchipId`, `original_name`, `x-goog-api-key`…) se omiten por clave, a cualquier profundidad.
- Llamadas de error de la app solo emiten `error.name` o cadenas fijas: `maintenance-use-cases.ts:247` y `:455`; `server.ts:213`; `problem-details.ts:98` (req/err serializados); `care-links.routes.ts:172`, `emergency.routes.ts:112`, `shared.routes.ts:124` (`err` reducido a SQLSTATE).
- Tests existentes de redacción: `tests/unit/cloud-logging.spec.ts`, `tests/unit/t582-redaccion-logs-medios.spec.ts`, `tests/unit/emergency-012/log-redaction-012.spec.ts`, `tests/security/t1134-privacidad-logs-callback-008.security.spec.ts`, `tests/security/t1117-privacidad-google-008.security.spec.ts`, `tests/security/t2314-error-5xx-logs-017.security.spec.ts`, `tests/security/t1239-retencion-privacidad-admin-009.security.spec.ts`.

### 4.2 Salidas que eluden `logMethod` (revisar)
- **H-06 MEDIA-BAJA** `src/infrastructure/http/server.ts:341`: `console.error(error instanceof Error ? error.message : error)` en el arranque. No pasa por `redactSecrets`: un mensaje de error de conexión que incluya `DATABASE_URL` se volcaría. Recomendación: pasar por `redactSecrets(…, config.databaseUrl)` o registrar solo `error.name`.
- **H-07 BAJA** `src/infrastructure/http/scene-composition.ts:100` y `src/infrastructure/persistence/postgres/postgres-database.ts:70`: `process.stderr.write(line)` sin redacción. La línea del generador está documentada como plantilla fija (:99); la de Postgres depende de quien llama (`defaultLog`). Verificar que ningún llamador pase `err.message` ni la URL de conexión.
- `server.ts:213` (`console.error` con cadena fija): OK.

### 4.3 Campos que faltan en `SENSITIVE_FIELDS` (cloud-logging.ts:91)
- **H-08 MEDIA** Añadir como mínimo: `email`, `password`, `passwordhash`, `authorization`, `cookie`, `set-cookie`, `ip`, `remoteaddress`, `x-forwarded-for`, `phone`, `recoverytoken`, `verificationtoken`, `code`, `state`, `petids`, `cursor`, `q`. Motivo: `scrubValue` solo redacta por clave si está en la lista; los correos sueltos sí los cubre `EMAIL_PATTERN` (:111), pero un teléfono, una contraseña o una IP en un campo sin forma de correo no.
- **H-09 MEDIA (dependiente de H-16-04 de 016)** Datos clínicos: `medicationName`, `doseText` y similares no están en la lista y no se ha verificado en esta pasada si llegan a algún `log.*`. Recomendación: test que rechace en log cualquier clave clínica de `data-model` (historial, vacunas, peso, medicación).

### 4.4 Muestra de fixtures y objetos de error
- **H-10 BAJA** `scrubValue` deja intactos los objetos de clase (:134) y `Error` bajo claves serializadas (:139). Un `DomainError` con `detail` que contenga correo pasa por `req`/`err`, no por las claves libres: el serializador limita a SQLSTATE, pero un `Error` pasado como argumento suelto a `request.log.warn(obj, …)` sí se copia con sus campos (:139). Verificar con test de muestra.

## 5. Criterio de aceptación de B5 (privacidad y logs) propuesto

Para T2546 (inventario), T2547 (logs) y T2548 (minimización). Se considera cumplido cuando:

1. **Exclusiones**: existen filtros para `/api/pets?q=` (H-01) y `/api/chip-requests?cursor=` (H-02), y `/invitees` no depende del orden de parámetros (H-03). Cada filtro tiene prueba estática (T2513) y simulación del regex contra URLs de muestra con token, `q`, `cursor`, `petIds`, `src=` y casos negativos (`/api/pets/{id}` no excluido).
2. **Sin sobre-redacción silenciosa**: los filtros excluyen solo las rutas enumeradas; prueba de que `/api/pets/{id}` y `/api/notifications/summary` siguen registrándose.
3. **Serializadores**: `serializeRequest` nunca emite query, IP, cookie ni Authorization (prueba existente ampliada con `?q=`, `?cursor=`, `?petIds=`, `?src=`).
4. **Salidas sin `logMethod`**: ninguna llamada `console.*` ni `process.stderr.write` en `src/` emite texto no fijo sin `redactSecrets` (H-06, H-07). Prueba estática o lint.
5. **Campos sensibles**: `SENSITIVE_FIELDS` ampliado (H-08) con prueba que pasa cada clave a `scrubValue` y espera `[REDACTED]`.
6. **Clínica**: prueba que rechaza claves clínicas en log (H-09).
7. **Muestra**: un test serializa una petición y un error con datos de muestra (correo, IP, token, cursor, clínica) y verifica que ninguno aparece en la salida. Los valores de fixture son ficticios; ningún valor real en reportes (NFR-018-003).
8. **Retención e IP** (H-04, H-05): decisión de Neo documentada (días de `_Default` y tratamiento de la IP en `run.googleapis.com/requests`), con la configuración en Terraform o su excepción firmada. Es Nivel 2 en la parte de base legal.
9. **Logs Explorer** (REQ-IAC18-004): verificación `[HUM]` de Neo: `/e/`, `/api/emergency/` y `/clinical-summary/pets?petIds=` ausentes de `_Default`, y nuevos filtros ausentes tras el apply.
10. **Cierre**: `/rama` revalida (acotado a H-01..H-10) y `/oracle` valida en disco. Sin `[x]` por agentes (techo REVIEW, CLAUDE.md §1).

## 6. Recomendación para tareas

- `/architect`: incorporar H-01..H-03, H-08, H-09 en T2547 y H-04/H-05 como `[HUM]` en T2595.
- `/keymaker`: implementar exclusiones y tests de §5 tras aprobación de Morpheus; no tocar el apply.
- Neo: decidir retención e IP (H-04) antes de T2595.

FROM: Rama · TO: Morpheus · Nivel de datos: sin PII en esta acta.
