# Acta Sentinels: Feature 018, Bloque B, segunda pasada (2026-12-02)

FROM: Sentinels (/sentinels, haiku) · TO: Morpheus · STATUS: Validation Required
Rama: 018-seguridad-2-0 · HEAD a79a6be + remediaciones B9 (keymaker) sin commit.
Sin commit, sin push, sin cambios en src/, terraform/, .github/ ni tasks.md. Sin [x]. Solo local (127.0.0.1). Ningún dato de producción ni *.run.app / tipi.pet.
Acta previa: `claude/sentinels-018-bloqueB-profundo-2026-12-02.md`. Evidencia: `claude/evidencia-018-segunda-pasada/`.

## Entorno

- API local aislada en `127.0.0.1:3399` (`tsx src/infrastructure/http/server.ts`, SQLite en scratchpad, secretos HMAC efímeros generados en memoria y no persistidos). Apagada al final (solo se cerró el PID propio).
- PostgreSQL de pruebas `127.0.0.1:55432` (contenedor local, credenciales desechables de `docker-compose.test.yml`, pasadas por variable de entorno, no escritas en artefactos).
- Las pruebas de vitest usan el arnés en memoria (`createApi`) y `TEST_DATABASE_URL` para la variante PG.

## Estado por tarea

| Tarea | Estado | Qué se hizo | Qué falta |
|---|---|---|---|
| T2545 matriz IDs ajenos (Tipis y hogares), path/body/query | **Hecha, con hallazgo** | `tests/security/sentinels-018-bloqueB-matriz-ids.security.spec.ts`. 84 sondas: operaciones con `{petId}` o `{householdId}` servidas, cada una con ID ajeno frente a inexistente en path, body y query, con el otro ID propio. Controles positivos (mascota y hogar propios 200). Comparación de pares 404: 75. Resultado: 3 sondas 403 (`PUT /api/pets/{petId}/assignments/{householdId}`, las tres posiciones), 3 sondas 204 idénticas a inexistente, 0 discrepancias de estado o código con ID inexistente, 0 2xx exclusivos del ID ajeno. | Interpretación de «Tipis»: se tomó la ficha de mascota (`/api/pets/{petId}`). Matriz de Tipis con `chip` y microchip no incluida. |
| T2550 multipart de disputas | **Hecha** | `tests/security/sentinels-018-bloqueB-disputas-multipart.security.spec.ts`, 10/10 PASS (PG no aplica). Cubre: control PNG válido 202; 6 firmas disfrazadas (HTML, SVG, ELF, PE, PHP, PDF con JS) → 422 en 6/6; Content-Type declarado distinto → 422; archivo 10 MiB+1 dentro de cuerpo < 15 MiB → 413 `ERR-MEDIA-TOO-LARGE`; PNG 5000x4000 (20 MP) → 422; separador de límite dentro del archivo → 422; cabecera de parte > 2 KiB, `microchipId` de 65 bytes, parte sin filename, preámbulo y datos tras el cierre → 422; origen ajeno → 403 `ERR-AUTH-CSRF-REJECTED` sin consumir cupo; cupo por usuario (10) aislado entre usuarios; tope por IP (30) con cuatro cuentas, el 31.º → 429. | Chunked y 411/413 ya cubiertos en `chip-routes-012`; no repetidos. |
| T2549 límite de escenas (API) y resto de superficie | **Hecha, parcial en alcance** | `tests/security/sentinels-018-bloqueB-escenas-limite.security.spec.ts`, 6/6 PASS. GENERATE 6/h sobre HTTP: `202,200,200,200,200,200,429` con `ERR-RATE-LIMITED` y `Retry-After`; presupuesto compartido entre `/api/households/{id}/scene/generate` y `/api/me/scene/generate`; re-login, XFF rotado y otro hogar no reinician; aislamiento por usuario; 12 peticiones simultáneas dejan pasar exactamente 6; 401 sin sesión no consume. | No re-probado en esta pasada: límite PHOTO 10/h (`household-photo.routes.ts:22`) y USER_AVATAR. El consentimiento 10/h ya está en `t871-escena-openapi-006.spec.ts:329`. |
| T2551 quiebre k6 > 2 000 req/s | **Hecha, quiebre NO alcanzado** | Servidor `127.0.0.1:3399`. Script `claude/evidencia-018-segunda-pasada/k6-018-quiebre-2000.js`, `ramping-arrival-rate` con pico objetivo 2 000 req/s en `/healthz` + 500 req/s en `/api/version` = 2 500 req/s, 110 s, umbrales `abortOnFail`. Resultado: 175 596 peticiones (healthz 140 497, version 35 099, coincide con la integral planificada), 0 fallos HTTP, 0 iteraciones descartadas, p95 healthz 0,43 ms, p95 version 0,55 ms, máx 12 ms. Servidor: 0 respuestas 5xx. CPU del proceso (`top`, escala por núcleo, 8 lógicos en el M2): pico ≈ 44 %, meseta ≈ 30–40 % con 2 000 req/s. Memoria 176 → 224 MB. | Quiebre no alcanzado con la CPU disponible: el proceso no está saturado (≈ 44 % de un núcleo). Extrapolación no medida: el límite estaría en varios miles de req/s para estos endpoints. Ruta autenticada (`/api/pets`) NO medida a > 2 000 req/s: no se creó sesión de prueba. Registro de logs por petición activo en la prueba (≈ 54 MB de log), que suma carga real. |
| T2561 re-test de pruebas rojas bloqueB | **Hecha** | Las 6 suites originales (36 pruebas) con PG activo: **36/36 PASS**, RC 0 (`t2561-retest-vitest.log`). Antes: 4 FAIL (login sin límite por IP, XFF, `%2e%2e` → 500, `originalName`). Ahora PASS tras B9: `limites` (login por IP y XFF), `superficie` (B3-01 y B3-02). Las 2 variantes PG de T2565 solo pasan con `TEST_DATABASE_URL` válida; sin ella se omiten. | H-018-B6-03 y H-018-B6-04 no son specs de vitest: se re-verifican solo en código (ver abajo). |

## Gates de etapa 1

- `npx tsc --noEmit`: **RC 0** (`gate-tsc.log`).
- `bash scripts/verify-oracles.sh`: **RC 0**, 913 archivos, **0 débiles, CUMPLE** (`gate-verify-oracles.log`).
- `bash scripts/verify-traceability.sh --feature 018`: **RC 0, CUMPLE**, purity 0 violaciones (`gate-traceability-018.log`).
- `vitest` dirigido, 9 archivos Bloque B con PG: **52 PASS, 1 FAIL** (la matriz T2545, hallazgo real; no adaptada). `gate-vitest-bloqueB-segunda-pasada.log`.

## Hallazgos (por severidad)

**BAJA (nuevo, T2545)**
- **H-018-T2545-01: 403 frente a ID ajeno e inexistente en asignación de mascota.** `PUT /api/pets/{petId}/assignments/{householdId}` devuelve `403 ERR-ACC-FORBIDDEN` cuando el hogar es ajeno y también cuando es inexistente (path, body y query). Origen: `src/application/use-cases/assignment-use-cases.ts:69` (`if (!ownerIsActive) throw new DomainError('ERR-ACC-FORBIDDEN', ...)`), expuesto en `src/infrastructure/http/routes/assignments.routes.ts:24`. Contradice Constitución V.4 (404 uniforme, nunca 403). Sin oráculo de enumeración (la respuesta es idéntica para ajeno e inexistente), por eso BAJA. Conflicto con REQ-HOUSE2-003 y REQ-OWN12-007, que especifican explícitamente el 403: **decisión de `/architect` y Neo** (mantener el 403 documentado, o unificar a 404 y ajustar la especificación). Prueba roja: `tests/security/sentinels-018-bloqueB-matriz-ids.security.spec.ts` (aserción de `forbidden`). No adaptada.

**MEDIA (abiertos, arrastrados de la pasada previa; no re-probados en vivo)**
- **H-018-B6-03 (abierto por código):** el slot de subida se toma en `preParsing` antes de leer el cuerpo: `src/infrastructure/http/routes/media.routes.ts:91` (`preParsing: limiter`). Sin cambio tras B9 en esta ruta. Cuatro cuerpos detenidos bloquean subidas legítimas (medido en la pasada previa, `claude/evidencia-018-sentinels-profundo/t2566-slots.mjs`).
- **H-018-B6-04 (probablemente cerrado por código, no re-verificado en vivo):** `src/infrastructure/http/app.ts:96` ahora fija `requestTimeout: requestTimeoutMs` (valor por defecto `HTTP_REQUEST_TIMEOUT_MS`). Falta verificar con socket real que un cuerpo detenido se cierre dentro del plazo (T2566).
- **H-018-B6-01b (diseño, `/architect`):** cinco fallos desde cualquier origen bloquean la cuenta víctima con la contraseña correcta (`src/domain/auth/auth-policies.ts:120-136`). Sigue abierto como decisión de diseño.

**Cerrados en esta pasada (verificados con las suites)**
- H-018-B6-01 (login sin límite por IP) y H-018-B6-02 (XFF con `trustProxyHops=1`): PASS en `sentinels-018-bloqueB-limites`.
- H-018-B3-01 (`%2e%2e` → 500) y H-018-B3-02 (`originalName` sin saneado): PASS en `sentinels-018-bloqueB-superficie`.

## Lo que no se ha hecho y por qué

- T2551 con sesión autenticada a > 2 000 req/s: no se creó usuario de prueba con sesión (no se leyeron credenciales del scratchpad).
- Re-verificación en vivo de H-018-B6-03 y H-018-B6-04 (scripts `t2566-*.mjs`): fuera de las pruebas rojas pedidas en T2561.
- Límite PHOTO y USER_AVATAR de escenas: fuera de la matriz de esta pasada.
- Commit, push y marcado `[x]`: no solicitados ni autorizados.

## Recomendación para Morpheus

1. Escalar a `/architect` y Neo H-018-T2545-01 (403 frente a 404 en asignación). Mientras tanto, la prueba roja se mantiene como registro.
2. `/keymaker` (pre-autorizado B5): H-018-B6-03 (slot de subida tras leer cabeceras, o tras el cuerpo completo).
3. `/sentinels` tercera pasada corta: verificación en vivo de `requestTimeout` (H-018-B6-04) y de `preParsing` (H-018-B6-03), y matriz de Tipis con microchip si Neo lo considera parte de «Tipis».
4. T2551 con sesión autenticada si se quiere cerrar el punto de quiebre del camino caro.

FROM: Sentinels · TO: Morpheus · STATUS: Validation Required
RECOMMENDED NEXT STEP: Neo decide H-018-T2545-01 con `/architect`; `/keymaker` remedia H-018-B6-03; después `/sentinels` corre la verificación en vivo de H-018-B6-03/04.
