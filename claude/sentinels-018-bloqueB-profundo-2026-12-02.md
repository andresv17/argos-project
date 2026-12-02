# Acta Sentinels — Feature 018, Bloque B, auditoría PROFUNDA en local (2026-12-02)

FROM: Sentinels (/sentinels, haiku) · TO: Morpheus · STATUS: Validation Required
Rama: 018-seguridad-2-0 · Sin commit, sin push, sin cambios en src/, terraform/, .github/ ni tasks.md. Sin [x].
Acta previa (superficial): `claude/sentinels-018-bloqueB-2026-12-02.md`. Esta acta la amplía y la corrige.

## Entorno (solo local, sin producción)

- Servidor aislado: `127.0.0.1:3299` (puertos 3100, 5173 y 3199 no usados), sirviendo `dist/` real del SPA (`index.html` 200). SQLite nueva en scratchpad (`deep/argos-018-deep.sqlite`), no es la BD de desarrollo.
- Usuario de prueba `dast-local-018` creado en la SQLite local (aprobado a ACTIVE solo en esa BD desechable). Contraseña generada aleatoriamente y guardada en scratchpad con permisos 600; no aparece en ningún artefacto.
- PostgreSQL: contenedor `proyectoargos-postgres-1` (postgres:17) en `127.0.0.1:55432`, base `argos_test`. Las pruebas PG usan un esquema temporal `argos_t_<uuid>` que se elimina al final. No se usó ninguna otra base.
- Ninguna petición a `*.run.app` ni a `tipi.pet`. k6 y ZAP apuntan solo a 127.0.0.1 (ZAP a `host.docker.internal:3299`, que resuelve al mismo host).
- Secretos: cookie de sesión y contraseña redactadas en todos los artefactos (saneador con verificación posterior; único acierto residual `Set-Cookie: x=1` es un valor sintético de un spec anterior).

## Estado por tarea

| Tarea | Estado | Qué se hizo | Qué falta y por qué |
|---|---|---|---|
| T2535 DAST activo (B1) | **Hecha** | ZAP `zap-api-scan.py` modo activo (`-a`) con el OpenAPI local del contrato (servidor reescrito a `:3299`), sesión autenticada inyectada por reemplazo de cabeceras (Cookie y `X-Argos-Request`). Corrida 1 descartada parcialmente: el escaneo llamó a `POST /api/auth/logout` y la sesión murió a mitad. Corrida 2 sin logout: 2 312 peticiones autenticadas, 0 respuestas 401 y 0 rechazos CSRF. | Spider de la SPA (`zap-full-scan`) no ejecutado: el escaneo de API cubre el contrato, no el DOM del SPA. |
| T2551 k6 escalado (B6) | **Hecha, sin punto de quiebre** | `claude/evidencia-018-k6/k6-018-quiebre.js`, escenario `ramping-arrival-rate`: healthz hasta 1 200 req/s y `/api/pets` autenticado hasta 300 req/s (total ~1 500 req/s). 2m30s, 81 373 iteraciones, 0 descartadas, 0 fallos HTTP, 81 373 checks OK. | Quiebre no alcanzado en el rango. Umbrales `abortOnFail` (p95 > 500 ms o fallos > 1 %) nunca disparados. Para buscar el quiebre real hay que subir a > 2 000 req/s; el generador k6 y el servidor de una sola instancia local no son representativos de Cloud Run (`max_instance_count = 2`). |
| T2544 un solo uso, expiración, revocación, 404 uniforme, hash (B4) | **Parcial** (ver nota) | `tests/security/sentinels-018-bloqueB-enlaces-un-uso.security.spec.ts`: 10 pruebas (5 cuidador, 4 compartido, 1 invitación), 10 PASS. Enlace de cuidador: revocado y vencido dan 404 `ERR-ENL15-LINK-NOT-FOUND` idéntico al token inexistente; un enlace revocado no registra tomas; `care_links` no contiene el token en claro. Enlace compartido: control 200, revocado y vencido = 404 uniforme; `share_links` sin token en claro. Invitación de hogar: la segunda aceptación falla (≥ 400). | Nota de criterio: el enlace de cuidador es **reutilizable dentro de su vigencia** por diseño (REQ-ENL15-003, registra varias tomas), así que «un solo uso» no le aplica y no se exige. Recuperación de contraseña: **no existe** flujo de recuperación en `src/infrastructure/http` ni en `src/application/use-cases` (búsqueda por forgot/recover/recuper/restablec sin resultado), se reporta como no ejecutado, no como verde. |
| T2545 IDs ajenos / 404 y no 403 (B4) | **Parcial** | Reutiliza `tests/security/sentinels-018-bloqueB-idor.security.spec.ts` (15 operaciones `/api/pets/{petId}` con mascota ajena = respuesta idéntica a inexistente, PASS). | No se añadió matriz nueva de Tipis y hogares ajenos con cambio de IDs en esta pasada (criterio M18-09: aserción dentro de T2537). Pendiente para `/sentinels` en la siguiente iteración. |
| T2565 concurrencia de cuota de escenas (B6, EDGE-018-010) | **Hecha en el puerto atómico** | `tests/security/sentinels-018-bloqueB-cuota-concurrencia.security.spec.ts`: 10 `sceneEmailQuota.consume` simultáneos con máximo 3, cada uno en su transacción. **PostgreSQL 17 real** y SQLite de archivo: exactamente 3 aceptadas; una reserva adicional en serie se rechaza. 4/4 PASS. | No cubre el flujo completo `RunSceneGenerationUseCase` con proveedor (requiere arnés de escena) ni `refund` con fallo de BD (EDGE-018-010, segunda mitad): no ejecutado. |
| T2566 chunked, requestTimeout, slots (B6) | **Parcial, con hallazgos** | Chunked sin `Content-Length` de 11 MiB → **413 en 19 ms** (`claude/evidencia-018-sentinels-profundo/t2566-live.mjs`). Cuerpo detenido con `Content-Length` 5 MiB → **sin cierre a los 70 s**. 4 cuerpos detenidos + 1 subida legítima → **429 `ERR-RATE-LIMITED`** (`t2566-slots.mjs`). | Memoria pico por instancia no medida. El contador de bytes del cliente no prueba lo que lee el servidor (el buffer del socket absorbe el envío). Ver H-018-B6-03 y H-018-B6-04. |
| T2549 recuperación y escenas (B6) | **Parcial** | Login y registro: bloqueo por usuario y registro por IP re-verificados (ver hallazgo ALTA). | Recuperación de contraseña: no existe en código (ver T2544). Escenas: límite de generación por API no probado en esta pasada. |
| T2550 uploads, multipart de disputas (B6) | **Parcial** | Ya cubierto en la pasada previa (HTML/SVG/ELF/PE/PHP → 415; polyglot PNG; 10 MiB + 1 → 413). | Multipart de disputas de chip no probado. |

Nota T2544: las pruebas de enlaces no son «rojas» porque los controles existen; sí constituyen el oráculo pedido (404 uniforme, revocación, expiración, sin token en claro). La única excepción de diseño es el enlace de cuidador, que es reutilizable por especificación.

## Salida del ZAP activo (T2535), corrida autenticada

- Herramienta: `ghcr.io/zaproxy/zaproxy:stable`, `zap-api-scan.py -a -m 3` sobre `openapi-local.yaml` (servidor reescrito a `http://host.docker.internal:3299/api`).
- URLs: 94. Peticiones de escaneo autenticadas: 2 312 en el servidor (200: 66, 404: 1 397, 422: 849).
- Resultado: **FAIL-NEW 0, WARN-NEW 2, INFO 0, PASS 122**.
- Reglas activas en PASS: Path Traversal [6], Remote File Inclusion [7], CRLF Injection [40003], Server Side Include [40009], XSS reflejado [40012], XSS persistente [40014/40016/40017], SQL Injection [40018, y variantes de tiempo 40019–40022, 40027], XSS DOM [40026], inyección de comandos [90020, 90037], SSTI [90035/90036], XPath [90021], buffer y format string [30001/30002], code injection [90019].
- Alertas:
  - **BAJA** 90004 Cross-Origin-Resource-Policy ausente o inválido (3 instancias).
  - **BAJA** 100001 Tipo de contenido inesperado (5 instancias).
  - **INFO** 10049 Contenido no almacenable y almacenable/cacheable (5 instancias cada una).
  - **INFO** 90005 cabeceras Sec-Fetch-* ausentes (5 instancias cada una).
  - **INFO** 100000 respuesta de error de cliente: 1 602 instancias (son los 404 y 422 de la fuzzing de parámetros, no un fallo).
- Interpretación: no hay vulnerabilidad explotable detectada por las reglas activas. La cobertura de inyección es real pero no exhaustiva (un escaneo de API con 94 URLs y 3 minutos por regla no sustituye una prueba manual de autorización por rol).
- Artefactos: `claude/evidencia-018-zap-activo/zap-api-018-activo.{html,json,md}`, `zap-run.log`, `openapi-local.yaml`. La corrida con logout queda en `run1-logout-*`.

## Hallazgos por severidad (ruta:línea)

**ALTA**
- **H-018-B6-01 — Login sin límite por IP (credential stuffing), reconfirmado en profundidad.** CWE-307, OWASP A07:2021. `src/infrastructure/http/routes/auth.routes.ts:27-33`: el handler de login no invoca limitador; el de registro sí (`:21`). El bloqueo es solo por usuario (`src/domain/auth/auth-policies.ts:120-136`). Reproducción: `npx vitest run tests/security/sentinels-018-bloqueB-limites.security.spec.ts -t "60 usuarios"` (FAIL esperado: 60 intentos desde una IP sin 429).

**MEDIA**
- **H-018-B6-02 — Elusión del límite por IP rotando `X-Forwarded-For` con `trustProxyHops = 1` en entrada directa.** CWE-348/CWE-307. `src/infrastructure/http/app.ts:89` (`hop < trustProxy`) y límite de registro `auth.routes.ts:21`. Mitigado con origin-verify (sin cabecera → 403 antes del límite). Residual si falta el secreto fuera de prod. Reproducción: `-t "rotar"` en el spec de límites.
- **H-018-B6-03 — NUEVO — Denegación de servicio de las subidas: cuerpos detenidos agotan los slots de concurrencia.** CWE-400. El slot se toma en `preParsing` (`src/infrastructure/http/routes/media.routes.ts:74` y `:102`, limitador creado en `:70`), antes de leer el cuerpo. Cuatro subidas con cuerpo detenido ocupan `ARGOS_MEDIA_MAX_CONCURRENT_UPLOADS = 4` y una subida legítima recibe 429 (`claude/evidencia-018-sentinels-profundo/t2566-slots.mjs`, salida `{"legit":{"status":429,"code":"ERR-RATE-LIMITED"}}`). Un usuario autenticado puede bloquear las subidas de la instancia mientras dure el cuerpo detenido. Severidad MEDIA: requiere sesión; mitigable con `requestTimeout` corto y/o slot tomado solo tras leer cabeceras y cuerpo completo.
- **H-018-B6-04 — NUEVO — Sin `requestTimeout` configurado en el servidor.** CWE-400 (Slowloris). `src/infrastructure/http/app.ts:87-91` (`Fastify({...})` sin `requestTimeout` ni `connectionTimeout`). En vivo, un cuerpo con `Content-Length` 5 MiB y 1 KiB enviado no se cierra en 70 s (`t2566-live.mjs`, variante `stalled`). El valor efectivo por defecto de Node (300 s) no se ha comprobado más allá de 70 s. T2566 exige cerrar en `requestTimeout`: incumplido o no verificable hasta 300 s. Recomendación: fijar `requestTimeout` explícito (p. ej. 30 s) y verificarlo por socket real.
- **H-018-B6-01b — MEDIA (consecuencia de B6-01) — bloqueo de cuenta usable como denegación de servicio.** CWE-645/CWE-400. Cinco fallos desde cualquier origen bloquean la cuenta víctima con la contraseña correcta (control PASS en `andres` con 429). Requiere decisión de diseño de `/architect` (límite por IP o por par IP+usuario).

**BAJA**
- **H-018-B3-01 — Codificación porcentual de traversal devuelve 500.** CWE-755/CWE-22 (sin lectura). `GET /api/pets/..%2f..%2fx` → 500 `ERR-INTERNAL-UNEXPECTED`; la ruta de estáticos está en `src/infrastructure/http/app.ts:271` / `server.ts:277`. Reproducción: `-t "codificación"` en el spec de superficie. Sin fuga de contenido.
- **H-018-B3-02 — Nombre de archivo sin saneado de `<`, `>`, `"`, `:`.** CWE-79 latente. `src/domain/media/media-names.ts:25-27` (`sanitizeName`). Sin XSS demostrado: `MediaPanel.tsx:64,79` escapa como texto. Defensa en profundidad.
- **H-018-B5-ZAP-01 — CORP ausente y tipo de contenido inesperado** (ZAP 90004 y 100001). Dos BAJA de cabeceras; se revisan en B8 junto con CSP.

**INFO**
- H-018-B3-03: `GET /api/version` sin autenticación (previsto por Feature 015).
- H-018-B3-04: el 404 de Fastify refleja la URL en el cuerpo JSON (sin datos).
- ZAP 10049 y 90005: contenido cacheable en `/` y cabeceras Sec-Fetch ausentes (esperables en API).

## Gates de etapa 1 (sobre lo añadido en esta pasada)

- `npx tsc --noEmit`: **RC 0** (`claude/evidencia-018-sentinels-profundo/tsc.log`).
- `vitest` dirigido, specs nuevas (T2544 + T2565): **14/14 PASS** con `TEST_DATABASE_URL` (PG 127.0.0.1:55432, base `argos_test`).
- `vitest` dirigido, suite completa de Bloque B de Sentinels (6 archivos, 36 pruebas): **32 PASS, 4 FAIL**. Los 4 FAIL son hallazgos reales ya documentados y **no se han adaptado**: H-018-B6-01 (login), H-018-B6-02 (XFF), H-018-B3-01 (codificación) y H-018-B3-02 (nombre de archivo).
- `bash scripts/verify-oracles.sh`: **RC 0**, 909 archivos, **0 débiles, CUMPLE**.
- `bash scripts/verify-traceability.sh --feature 018`: **RC 0, CUMPLE** (purity 0 violaciones).

## Lo que no se ha hecho y por qué

- T2561 (re-test de remediaciones) y T2564: fuera de esta pasada (depende de remediaciones de /keymaker; T2564 ya estaba en la pasada previa).
- T2565 flujo completo con proveedor y `refund` con fallo de BD: no ejecutado (requiere arnés de escena).
- T2544 enlace de cuidador «un solo uso»: no aplica por diseño (REQ-ENL15-003).
- T2544 recuperación de contraseña: no existe la funcionalidad en el código.
- T2549 límite de generación de escenas: no probado.
- T2566 memoria pico: no medida.
- Los probes de upload y de slots son scripts en vivo, no specs de vitest. Recomendación: promoverlos a un spec con socket real para que entren en el gate.

## Recomendación para Morpheus

1. Bloque B **no cierra** en esta pasada. Tareas con hallazgos abiertos: T2567 (ALTA H-018-B6-01), T2558/T2559 (remediación de login y XFF), T2566 (H-018-B6-03 y H-018-B6-04) y decisión de diseño sobre H-018-B6-01b.
2. Asignar a `/keymaker` (pre-autorizado B5): límite por IP en login; slot de subida tras leer cabeceras y cuerpo, o `requestTimeout` explícito; saneado de `sanitizeName` y de la ruta de estáticos.
3. Asignar a `/sentinels` una segunda pasada: T2545 (matriz de IDs con Tipis y hogares ajenos), T2550 (multipart de disputas), T2549 (escenas) y promover los probes de T2566 a spec.
4. Para el punto de quiebre real de T2551, repetir el escenario con más carga (> 2 000 req/s) y medir CPU del proceso.

FROM: Sentinels · TO: Morpheus · STATUS: Validation Required
RECOMMENDED NEXT STEP: `/keymaker` remedia H-018-B6-01 (login), H-018-B6-03/04 (uploads y requestTimeout) y H-018-B3-01/02; después `/sentinels` relanza esta pasada y promueve los probes de T2566 a spec.
