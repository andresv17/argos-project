# Acta Sentinels — Feature 018, Bloque B [GH:#30] (2026-12-02)

FROM: Sentinels (/sentinels, haiku) · TO: Morpheus · STATUS: Validation Required
Rama: 018-seguridad-2-0 · Sin commit, sin push, sin cambios en src/, terraform/, .github/ ni tasks.md. Sin [x].

## Alcance ejecutado

| Tarea | Estado | Evidencia |
|---|---|---|
| T2537 IDOR, IDs en URL y query (B2) | Hecha (parcial en cuerpo) | `tests/security/sentinels-018-bloqueB-idor.security.spec.ts` (2/2 PASS) |
| T2540 Archivos expuestos, errores, debug (B3) | Hecha | `tests/security/sentinels-018-bloqueB-superficie.security.spec.ts` (2 PASS, 1 FAIL = H-018-B3-01) |
| T2535 DAST ZAP baseline (local) | Hecha (baseline, no activo) | ZAP `ghcr.io/zaproxy/zaproxy:stable` `zap-baseline.py` sobre `http://host.docker.internal:3199`: PASS 65, WARN 3, FAIL 0 (`scratchpad/zap-018-baseline.log`) |
| T2549 Rate limit login/registro, fuerza bruta (B6) | Hecha (parcial: sin recuperación ni escenas) | `tests/security/sentinels-018-bloqueB-limites.security.spec.ts` |
| T2564 XFF con trustProxyHops=1 (B6, EDGE-018-009) | Hecha | mismo archivo (1 FAIL = H-018-B6-02; origin-verify PASS) |
| T2550 Uploads MIME/firma/tamaño (B6) | Hecha (parcial: sin multipart de disputas) | `tests/security/sentinels-018-bloqueB-uploads.security.spec.ts` (11 PASS, 1 FAIL = H-018-B3-02 nombre de archivo) |
| T2566 Concurrencia y tamaño de uploads (B6) | Parcial | mismo archivo: 8 concurrentes → 4×201, 4×429; sin variante chunked ni `requestTimeout` |
| T2551 k6 carga local con umbrales (B6) | Hecha, sin punto de quiebre | `scratchpad/k6-018-local.js`, resumen en `scratchpad/k6-018.log` |

No ejecutadas (fuera del alcance que dio Morpheus o no tocadas por esta misión):
T2544, T2545 (B4, Agente sentinels), T2561 (re-test, depende de remediaciones de keymaker), T2565 (concurrencia de cuota de escenas, Agente keymaker + sentinels; requiere `TEST_DATABASE_URL` para PG).

## Entorno de prueba (solo local)

- Pruebas de vitest: in-process (`inject`) sobre SQLite en memoria, sandbox en `os.tmpdir()`. Sin red.
- Instancia viva: `createProductionApp` con `NODE_ENV=test`, `HOST=127.0.0.1`, `PORT=3199`, `ARGOS_TRUST_PROXY_HOPS=1`, SQLite en el escenario de `scratchpad/`, estáticos de fixture. Detenida tras la prueba (PID confirmado y terminado, puerto libre).
- k6 y ZAP apuntan solo a `127.0.0.1:3199` (k6 aborta si el destino no es 127.0.0.1). Sin contacto con producción: ningún `curl`, `openssl` ni `curl -I` contra `*.run.app`.
- Aviso de alcance: los probes en vivo usaron un `staticRoot` de fixture; el comportamiento del SPA real de `dist/` no se ha verificado aquí.

## Hallazgos (severidad, CWE/OWASP, ruta:línea, reproducción)

**H-018-B6-01 — ALTA — Login sin límite por IP (credential stuffing).** CWE-307 · OWASP A07:2021 · ASVS V2.2.1.
- Ruta: `src/infrastructure/http/routes/auth.routes.ts:27-33` (el handler de login no invoca ningún limitador; el de registro sí, `:21`). Bloqueo solo por usuario: `src/domain/auth/auth-policies.ts:120-136`, `src/application/use-cases/auth-use-cases.ts:147`.
- Evidencia: 60 usuarios distintos con contraseña errónea desde la misma IP → 60×`401 ERR-AUTH-INVALID-CREDENTIALS`, ningún 429. Distribución registrada en el log del test.
- Reproducción: `npx vitest run tests/security/sentinels-018-bloqueB-limites.security.spec.ts -t "60 usuarios"`.
- Controles que pasan: bloqueo por usuario tras 5 fallos (`429 ERR-AUTH-TOO-MANY-ATTEMPTS`) y la contraseña correcta queda bloqueada también.
- Veredicto T2567: la ausencia del limitador de login queda confirmada (criterio de la tarea: ALTA).

**H-018-B6-01b — MEDIA — Bloqueo de cuenta usable como denegación de servicio.** CWE-645 / CWE-400 (bloqueo de terceros). Consecuencia del mismo bloqueo por usuario sin límite por IP: 5 fallos desde cualquier origen bloquean la cuenta víctima con la contraseña correcta (control PASS, `andres` → 429 tras el k6). Requiere decisión de diseño de /architect (límite por IP o por par IP+usuario).

**H-018-B6-02 — MEDIA (config-dependiente; BAJA en prod con origin-verify) — Elusión del límite por IP rotando X-Forwarded-For con `trustProxyHops = 1` en entrada directa.** CWE-348 · CWE-307.
- Ruta: `src/infrastructure/http/app.ts:89` (función `hop < trustProxy`); límite de registro `auth.routes.ts:21`.
- Evidencia: 7 registros desde el mismo socket con XFF distinto → 7×`201` (el límite es 5/24 h por IP, `app-config.ts:429`).
- Mitigación verificada: con `ARGOS_ORIGIN_VERIFY_SECRET` y sin cabecera `X-Origin-Verify` → 7×`403` antes de cualquier límite (control PASS). En prod/staging la variable es obligatoria (`app-config.ts:577-578`). Residual: si el secreto se filtra o la variable falta fuera de prod, la elusión vuelve.
- Reproducción: `npx vitest run tests/security/sentinels-018-bloqueB-limites.security.spec.ts -t "rotar"`.

**H-018-B3-01 — BAJA — Rutas con codificación porcentual de traversal devuelven 500.** CWE-755 · CWE-22 (intento, sin lectura).
- Evidencia viva: `GET /api/pets/..%2f..%2fx` → 500 `ERR-INTERNAL-UNEXPECTED` (el log registra `req.url "/*"`, es decir, el manejador de estáticos). `GET /api/%2e%2e` → 500 en vivo y 200 en inject (inconsistencia entre transporte real y `inject`).
- No hay fuga: un SQLite en el directorio padre del `staticRoot` no se sirvió (404/500), el cuerpo es JSON sin pila ni rutas.
- Línea exacta no aislada: el registro de estáticos está en `src/infrastructure/http/app.ts:271` / `server.ts:277`.
- Reproducción: `npx vitest run tests/security/sentinels-018-bloqueB-superficie.security.spec.ts -t "codificación"`.

**H-018-B3-02 — BAJA — Nombre original de archivo sin saneado de `<`, `>`, `"` ni `:`.** CWE-79 (latente, almacenado) · CWE-116.
- Ruta: `src/domain/media/media-names.ts:25-27` (`sanitizeName`, quita barras y CRLF pero conserva HTML). Evidencia: `originalName` persistido como `....etcpasswdSet-Cookie: x=1<img src=x onerror=alert(1)>.jpg` y devuelto en JSON. Sin XSS demostrado: `MediaPanel.tsx:64,79` escapa como texto de React. Defensa en profundidad.
- Reproducción: `-t "nombre de archivo hostil"` en `sentinels-018-bloqueB-uploads`.

**H-018-B3-03 — INFO — `GET /api/version` expone la versión (0.17.0) sin autenticación.** Previsto por la Feature 015; `cache-control: public, max-age=300`. Documentar en el reporte de B8.

**H-018-B3-04 — INFO — 404 por defecto de Fastify refleja la URL (con id ajeno) en el cuerpo JSON.** Sin 200 ni datos. Reflexión, no fuga.

**ZAP (baseline) — BAJA/INFO.** WARN-NEW 10049 (contenido almacenable/cacheable en `/`), 10063 (sin `Permissions-Policy`), 90004 (sin COEP). FAIL 0. Cabeceras presentes en vivo: CSP, `nosniff`, `Referrer-Policy: no-referrer`. HSTS no aparece en local (lo aporta el borde; cubrirlo en T2541).

## Controles que pasan (PASS)

- T2537: 15 operaciones `/api/pets/{petId}` con mascota ajena responden idéntico a una inexistente (estado y código), sin 403; control positivo con mascota propia = 200.
- T2537 query: `?petId=` ajeno, `?id=` y combinaciones no filtran datos.
- T2549: bloqueo por usuario (INV-AUTH-005) activo; registro por IP: 5 aceptados, la sexta `429 ERR-ACCOUNT-REGISTRATION-RATE-LIMITED`.
- T2550: HTML, SVG, ELF, PE y PHP con cabecera de imagen → `415 ERR-MEDIA-TYPE-NOT-ALLOWED`; FILE con HTML → 415; PNG con cola HTML (polyglot) se guarda como `image/png`; `Content-Type` multipart no cambia la decisión; 10 MiB + 1 → `413 ERR-MEDIA-TOO-LARGE`; avatar > 512 KiB → 413.
- T2566: 8 subidas simultáneas → como máximo 4 aceptadas (`ARGOS_MEDIA_MAX_CONCURRENT_UPLOADS = 4`), el resto 429.
- T2540: 17 rutas sensibles (`.env`, `.git`, `package.json`, SQLite, dump, source maps, `openapi.json`, `app-config.ts`) sin contenido sensible; errores de JSON y ruta desconocida sin pila ni librerías.
- T2551 (k6, 60 VU durante ~55 s): `healthz` p95 2,26 ms, 0 % fallos, umbrales cumplidos. Sin punto de quiebre a 60 VU (no se buscó más allá).

## Gates de etapa 1 (lo que añadí)

- `npx tsc --noEmit`: RC 0, 0 errores (tras quitar un import sin uso en `uploads`).
- `npx vitest run` sobre los 4 archivos nuevos: 22 pruebas, 18 PASS, 4 FAIL. Los 4 FAIL son los hallazgos H-018-B6-01, H-018-B6-02, H-018-B3-01 y H-018-B3-02 (oráculos intencionalmente rojos; no se ha corregido `src/`).
- `bash scripts/verify-oracles.sh`: RC 1 por 7 oráculos débiles, **ninguno en archivos de Sentinels**. Están en `tests/security/t2538-admin-blindaje-018.security.spec.ts:66,141` (`not.toBeNull()`) y `tests/security/t2542-sesion-sso-oidc-018.security.spec.ts:51,59,132,150,151` (`toThrow()` sin `ERR-*`). Owner: /seraph (T2538) y /trinity+/seraph (T2542). Un `toBeTruthy()` propio (idor:38) quedó corregido.
- `bash scripts/verify-traceability.sh --feature 018`: RC 0, CUMPLE.

## Recomendación

1. `/keymaker` (T2558/T2559, pre-autorizado): límite por IP en `/api/auth/login` (H-018-B6-01, ALTA) y decisión de diseño sobre el bloqueo por usuario (H-018-B6-01b). Bajo `X-Forwarded-For`, usar la IP derivada del salto de confianza ya validado (H-018-B6-02).
2. `/keymaker`: normalizar la codificación porcentual del manejador de estáticos (H-018-B3-01) y sanear `<>"` en `sanitizeName` (H-018-B3-02).
3. `/seraph`: corregir los oráculos débiles de T2538 y T2542 para que `verify-oracles` cumpla (ver lista arriba).
4. `/trinity`: T2567 confirmado; decidir la severidad final y el acta de OWASP/ASVS en T2555.
5. Pendiente: T2544/T2545 y T2565 (dispatch de `/sentinels` tras remediación), variante chunked y `requestTimeout` de T2566, y recuperación de contraseña para T2549.
