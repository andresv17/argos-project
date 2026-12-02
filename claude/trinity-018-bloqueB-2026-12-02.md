# Acta Trinity — Feature 018, Bloque B [GH:#30] (partes /trinity)
Fecha: 2026-12-02 · HEAD a79a6be · Solo lectura sobre src/, terraform/, .github/, tasks.md. Sin commit/push. Producción: solo `curl -I`/`openssl s_client` pasivos contra https://tipi.pet.
Tareas: T2530 (B0), T2531, T2532, T2533, T2534 (parte trinity), T2539, T2541, T2542 (parte trinity), T2552 (parte trinity), T2553, T2554, T2567 (parte trinity). Estado: evidencia lista para REVIEW; no se marca [x].

## T2530 — B0 Planificación NIST SP 800-115 (REQ-SEC18-008)
- Fases: planificación → descubrimiento → ataque → reporte → remediación → re-test (B9).
- Alcance: repo (src/, scripts/, terraform/, Dockerfile, package-lock.json), historial Git completo (1633 commits), API/SPA local. Fuera de alcance: ataque activo a producción, Cloudflare/GCP consola, DAST/fuzzing (T2535/T2537/T2544 son de /sentinels), RLS, privacidad (/rama).
- Ambientes: LOCAL (todo); PRODUCCIÓN solo pasiva (`curl -I`, `openssl s_client`, sin payloads, sin escaneo de puertos, sin tocar `*.run.app`).
- Reglas de compromiso: valores de secretos nunca impresos; hallazgo de secreto real = PARADA; no corregir producción; remediación solo vía T2558..T2560 (/keymaker).
- Plantilla de hallazgo: ID `H18-B-NN` · Severidad (CRIT/ALTA/MEDIA/BAJA/INFO) + CVSS v3.1 estimado · CWE · OWASP Top 10 2021 · ASVS 4.0 · WSTG · ruta:línea · evidencia · recomendación · estado.
- Herramientas/versiones: semgrep 1.186.0, gitleaks 8.30.1, trufflehog 3.100.1, trivy 0.76.2, checkov 3.4.12, osv-scanner 2.7.1, npm audit (red disponible), knip 6.50.0.

## T2533 — Secretos en historial (REQ-SEC18-004) — SIN PARADA
- gitleaks (`git`, 1633 commits, 269 MB, `--redact`): 36 candidatos, TODOS falsos positivos tras triage: 6 en `terraform/tests/secret_versions.tftest.hcl` (fixtures de mock_provider, commit a79a6be), 3 en prosa de `claude/*.md` (frases tipo "api 21, …"), 26 en `tests/**`/fixtures (contraseñas/tokens sintéticos de prueba: password/ID_TOKEN/CLIENT_SECRET de simuladores), 1 `private-key` en `tests/integration/build/build-server.spec.ts:100` (commit 89c5ff1; fixture), 1 en `src/infrastructure/config/app-config.ts:112` = huella SHA-256 del secreto de fixtures (denylist REQ-AUD-001, no es un secreto) y `canonical-fixtures.json:7165` (`secretHexForTestsOnly`).
- trufflehog `git --only-verified`: 21 680 chunks, **0 verificados, 0 secretos vivos**.
- `node scripts/scan-secrets.mjs repo` (árbol actual): 1 hallazgo, `terraform/tests/secret_versions.tftest.hcl:12` regla `hmac-auditoria`: fixture sintético ("ab1234…") del test de terraform de T2526 (bloque A). Falso positivo de reglas, pero hace fallar el escáner del repo: **H18-B-01 (BAJA)**.
- Ningún valor impreso salvo el fixture sintético citado.

## T2531 — SAST (REQ-SEC18-007)
- Reglas propias `tests/security/sast-rules/` (6 reglas) sobre `src/`: 677 archivos, **0 hallazgos**.
- `p/cwe-top-25` (105 reglas, 821 archivos src+scripts): 1 hallazgo; `p/owasp-top-ten`+`p/typescript`+`p/nodejs`+`p/security-audit` (290 reglas): el mismo único hallazgo.
- H18-B-02 (INFO, falso positivo): `src/infrastructure/http/routes/dev-media.routes.ts:37` `direct-response-write` (CWE-79). Mitigado: ruta no registrada con NODE_ENV=production (línea 25), requiere sesión, `nosniff`, `Content-Disposition: attachment` salvo image/*, y el MIME solo puede ser jpeg/png/webp/pdf por magic bytes (`src/domain/media/media-signatures.ts:54-70`; sin SVG). Sin acción.

## T2532 — SCA (REQ-SEC18-007, NFR-018-004) — EJECUTADO (red disponible)
- `npm audit --omit=dev`: 2 moderadas (0 alta/crítica) — `glob 9.0.0–14.0.5` (GHSA-qxr8-q827-836c, vía `@fastify/static/node_modules/glob`) y `minimatch 7.0.0–11.0.7` (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4). H18-B-03 (BAJA en la práctica): patrones los fija el código al arranque, no entrada del atacante; el runtime final no incluye node_modules (esbuild bundle) pero sí el código empaquetado.
- `npm audit` completo: 16 (11 moderadas, 1 alta, 4 CRÍTICAS), todas dev. osv-scanner (lockfile): vitest 2.1.9 (GHSA-5xrq-8626-4rwp CVSS 9.8; GHSA-82fw-gwwq-j7x9), tinypool 1.1.1 (GHSA-5gmw-xhrv-c9v3 y GHSA-85c8-ppgw-ccpr, 9.5), vite 5.4.21 (8 avisos, hasta 7.5), qs 6.15.1 (4), esbuild 0.21.5, cross-spawn 7.0.6, glob 10.5.0, minimatch 9.0.9, @vitest/mocker. **H18-B-04 (MEDIA, solo toolchain de desarrollo/CI)**: exponen riesgo si el servidor de vitest/vite se levanta con `--api`/`server.host` expuesto o se ejecutan PRs no confiables en CI. CWE-1395/CWE-94. Actualizar vitest ≥3.2.6/4.x y vite ≥6.4.4 es cambio de dependencias externas (Nivel 2, /merovingian + Neo). 
- trivy fs sobre `package-lock.json` (HIGH/CRITICAL, deps de producción): 0 vulnerabilidades.
- `npm ls --omit=dev`: NO UTILIZABLE en este entorno (ELSPROBLEMS: "missing/UNMET" por el symlink `node_modules/node_modules` y árbol local incompleto); no se usó como evidencia. `npm audit` y osv sí leen `package-lock.json`.
- knip 6.50.0 `--dependencies`: devDependencies sin uso `json-schema-to-typescript`, `openapi-typescript` (falsos positivos probables: los usa `scripts/compile-contracts.sh`, que knip no analiza); no listadas `gaxios`, `google-auth-library` (tests, transitivas de @google-cloud/storage), `playwright`, binario `semgrep`. H18-B-05 (INFO).

## T2534 — IaC (parte trinity; REQ-SEC18-002, REQ-IAC18-006)
- checkov 3.4.12 sobre `terraform/`: 11 pasan, 5 fallan, 81 recursos: CKV_GCP_84 (Artifact Registry sin CMEK, `artifact_registry.tf:4`), CKV_GCP_62 (sin access logging de bucket, `buckets.tf:7`, `buckets_media.tf:8`), CKV_GCP_78 (sin versionado, `buckets.tf:7`, `buckets_media.tf:8`). **H18-B-06 (BAJA/INFO)**: CKV_GCP_78 versionado desactivado es decisión de retención/privacidad (rama), CMEK y logging de acceso = consola/coste.
- Revisión manual: IAM sin roles de proyecto salvo la excepción documentada `roles/aiplatform.user` (`iam.tf:193`); `*_iam_member` acotados; `public_access_prevention=enforced` y `uniform_bucket_level_access` en ambos buckets; `prevent_destroy` en buckets y secretos (9 en `secret_manager.tf`). `public_invoker` con `allUsers` (`iam.tf:166-171`) + `ingress=INGRESS_TRAFFIC_ALL` (`cloud_run.tf:28`) = `*.run.app` accesible por IAM; la defensa depende de `origin-verify` en app (T2515, fail-closed prod/staging). **H18-B-07 (MEDIA, aceptada por diseño ADR-018)**: CWE-284/ASVS 1.14; dependencia de consola Cloudflare (regla de cabecera); no verificado en prod (T2539 acceso a `*.run.app` requiere la URL; no se sondeó).
- trivy config `Dockerfile`: 26/27 OK; DS-0026 (LOW, sin HEALTHCHECK; Cloud Run usa sondas). Dockerfile: base fijada por digest, multi-etapa, `USER 1000:1000`, sin secretos, `.dockerignore` excluye .env/*.pem/tfstate. H18-B-08 (INFO).

## T2539/T2541 — Superficie, cabeceras y TLS (REQ-SEC18-002)
Local (`src/infrastructure/http/plugins/security-headers.ts:11,41-47`): CSP, X-Content-Type-Options, Referrer-Policy en todas las respuestas; sin CORS (no hay plugin; superficies públicas "sin CORS") = same-origin. CSRF `X-Argos-Request` (`csrf-guard.ts:27-33`).
Producción (https://tipi.pet, pasivo, 2026-12-02 13:16 UTC):
- `http://tipi.pet` → 301 a `https://tipi.pet/` (OK). HTTP/2 200, servidor cloudflare.
- Presentes: CSP (`default-src 'self'; img-src 'self' data: <bucket>; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; frame-src <bucket>; object-src 'none'`), `x-content-type-options: nosniff`, `referrer-policy: no-referrer`.
- TLS: TLS 1.3, AES_256_GCM_SHA384, cert Let's Encrypt (CN=tipi.pet, verify OK); TLS 1.0 y 1.1 rechazados por el cliente local (no concluyente del servidor: openssl local sin esos protocolos).
- `/healthz` en el borde: 404 (no expuesto; correcto).
- **H18-B-09 (MEDIA, CVSS 5.3)** `Strict-Transport-Security` AUSENTE en producción ni en la app ni en Cloudflare. CWE-319/CWE-523, OWASP A02/A05:2021, ASVS 4.0 v14.4.5 (V9.1.1), WSTG-CONF-07. Recomendación: HSTS en consola Cloudflare (SSL/TLS > Edge Certificates, max-age ≥ 15552000 con includeSubDomains tras verificar subdominios) o en `security-headers.ts` como parte de /keymaker. Reporte de consola (T2594).
- **H18-B-10 (BAJA)** Faltan `Permissions-Policy`, `Cross-Origin-Opener-Policy`/`Cross-Origin-Resource-Policy` y `X-Frame-Options` (mitigado por `frame-ancestors 'none'`; INFO para este último). CWE-693, ASVS 14.4.x, WSTG-CONF-12.
- H18-B-11 (BAJA) CSP sin `script-src`/`style-src`/`connect-src` explícitos (cubiertos por `default-src 'self'`; correcto y estricto; sin `unsafe-inline`). Observación: `report-uri` ausente (INFO).
- Sin evidencia de ajustes TLS mínimo en Cloudflare (consola; "Minimum TLS Version" no verificable pasivamente).

## T2542 (parte trinity) — Sesión, OIDC, hashing, tokens (REQ-SEC18-003)
- OIDC: `jwtVerify` con `issuer`, `audience` y `algorithms:['RS256']` fijos en `src/infrastructure/http/oidc-verify.ts:54` y `google-oidc-verify.ts:165-168`; JWKS remoto; expiración la valida jose. PASS (ASVS 3.5/ V8).
- Sesión: token opaco 32 B (`crypto-secure-token.adapter.ts:16`), SHA-256 en BD, cookie `HttpOnly; SameSite=Strict; Path=/; Secure` configurable (`session-auth.ts:51`); admin Strict con TTL 10 min idle (`admin-session-policy.ts:12`). Cambio de contraseña revoca otras sesiones (`account-use-cases.ts:108`). Sin `localStorage/sessionStorage` en `src/`. Tokens de enlace: 256 bits `randomBytes`. PASS.
- Origen: `origin-verify.ts:24` `timingSafeEqual`. PASS.
- **H18-B-12 (MEDIA, CVSS 4.8)** scrypt `N=16384` (2^14) en `src/infrastructure/adapters/scrypt-password-hasher.adapter.ts:23`, mientras la Constitución (línea 338) fija **N=2^15**; además por debajo del mínimo OWASP actual (2^17,r=8,p=1). CWE-916, ASVS 2.4.1/2.4.4, deriva normativa código↔constitución. Los hashes embeben N, por lo que subir N requiere "rehash on login". Requiere decisión: alinear a N=2^15 (cumple la Constitución, bajo riesgo) o enmienda (Nivel 2). Verificar latencia (DoS algorítmico) junto a H18-B-13.
- Cookie `Secure`: depende de `COOKIE_SECURE=true` fijado en el workflow de deploy (`deploy-argos.yml:297`); en producción observada no se pudo verificar sin login (no se hizo, pasivo).

## T2567 — Limitador de `POST /api/auth/login` (EDGE-018-014)
- `src/infrastructure/http/routes/auth.routes.ts:27-33`: sin limitador HTTP por IP (el registro sí, `registrationLimiter`, líneas 20-23). La defensa existente es bloqueo por identificador en el caso de uso (`auth-use-cases.ts:146-147`, `assertNotLockedOut`, ventana en `domain/auth/auth-policies.ts:35`, constantes de STATE-AUTH-SESSION-001) y verificación scrypt con hash dummy para cuentas inexistentes (timing uniforme).
- **H18-B-13 (ALTA, CVSS 7.5 por agregar scrypt+sin tope por IP)** — marcada ALTA por mandato de T2567 ("ausencia de limitador"); matiz: no hay ausencia total, hay lockout por cuenta. Huecos: (a) password spraying / credential stuffing con muchos identificadores distintos desde una IP (cada identificador tiene su propia ventana); (b) coste CPU scrypt (N=2^14) sin tope por IP, hasta `max_instance_count=2` (DoS CWE-400/CWE-770); (c) bloqueo dirigido de una cuenta por terceros (CWE-645). CWE-307, CWE-799, OWASP A07:2021, ASVS 2.2.1/11.1.4, WSTG-ATHN-03. Recomendación (B9, /keymaker, sin contrato nuevo salvo 429): limitador por IP efectiva en login análogo al de registro; el 429 existente en el catálogo se evalúa con /architect si no existe (Caso B). Re-test local por /sentinels (T2549).
- Dependencia: IP efectiva correcta (`ARGOS_TRUST_PROXY_HOPS`, defecto 1, `app-config.ts:24,224`; con Cloudflare delante debe ser 2 según su doc `app-config.ts:75`). El valor en producción viene de `vars.ARGOS_TRUST_PROXY_HOPS` (`deploy-argos.yml:256,275`) y NO es verificable desde el repo. **H18-B-14 (MEDIA, verificación para Neo)**: si es 1 tras Cloudflare, `request.ip` es la IP del borde y todo limitador por IP comparte un cubo/permite evasión por XFF.

## T2552 (parte trinity) — XSS/CSRF (REQ-SEC18-007)
- XSS: 0 `dangerouslySetInnerHTML`/`innerHTML`/`eval`/`document.write` en `src/` (reglas propias + grep); Markdown de "Acerca de" renderiza árbol de nodos React, no HTML (`about-markdown.ts`, `about-markdown-view.tsx`); enlaces `target=_blank` con `rel="noopener noreferrer"`. `href={node.href}` en `about-markdown-view.tsx:18` y `PetAvatar.tsx:31`: revisar que el parser restrinja esquemas a http(s)/ruta (H18-B-15 INFO, lo cubre una prueba existente de 010 según cabecera del archivo; no re-verificada aquí). CSP sin `unsafe-inline` refuerza.
- CSRF: guard en `onRequest` para POST/PUT/PATCH/DELETE con `X-Argos-Request: 1`; exenciones solo `/internal/*` (Bearer OIDC), `/api/shared*`, `/api/emergency*`, `/e*` (sin sesión, 404 uniforme); cookie `SameSite=Strict`. PASS. Specs de regresión existentes: `tests/security/exploits/session-csrf.security.spec.ts`. No se añadieron pruebas (sin hallazgo que las exija).

## T2553 — Inyección SQL/NoSQL (REQ-SEC18-007)
- Repos PG (`client.query` con `$n`) y SQLite (`prepare` con `?`): todas las interpolaciones `${…}` en sentencias son constantes de módulo (listas de columnas, `placeholders(n)`, `RECORD_TABLES[module].table` con `module` enum cerrado, fragmentos `where` construidos con `ph()` parametrizado en `notification-sql.ts:85-108`, `recent()` en `postgres-admin-repositories.ts:178`). Sin concatenación de entrada de usuario; búsqueda de username con `substr/lower` y no `LIKE` (`sqlite-repositories.ts:274`). **PASS, 0 hallazgos.** NoSQL: no aplica.

## T2554 — Entorno (REQ-SEC18-007)
- `src/infrastructure/config/app-config.ts`: único lector de `process.env` (regla SAST `argos-no-process-env-outside-config` = 0 hallazgos; otros usos en `migrator-config.ts`, `share-config.ts`, `emergency-config.ts` lo reciben como parámetro/`EnvironmentSource`). Secretos obligatorios fuera de `NODE_ENV=test` (arranque cerrado: `invalidSecret` línea 570, cuota línea 574, origin-verify prod/staging línea 577); denylist de secretos públicos por huella SHA-256 (líneas 112/476-483); HOST 0.0.0.0 solo prod/postgres; driver `memory` solo test/staging; `fake` de escenas rechazado en production; `NODE_ENV` sin definir falla cerrado. PASS.
- H18-B-16 (BAJA): `ARGOS_TRUST_PROXY_HOPS` por defecto `1` (línea 224) es seguro como valor por omisión, pero ver H18-B-14.
- H18-B-17 (INFO, ya conocido H-06): `src/infrastructure/http/server.ts:341` `console.error(error.message)` en el arranque; pertenece a T2547/T2560 (/rama, keymaker): `error.message` de un fallo de arranque podría incluir fragmentos de DATABASE_URL. CWE-532, ASVS 7.1.1. Remediar con `redactSecrets` o solo `error.name`.

## Resumen por severidad
- CRIT: 0 · ALTA: 1 (H18-B-13) · MEDIA: 5 (H18-B-04 [toolchain dev], 07, 09, 12, 14) · BAJA: 6 (01, 03, 06, 10, 11, 16) · INFO: 5 (02, 05, 08, 15, 17).
- Secreto real en historial: NO. Producción modificada: NO.
- Pendientes no cubiertos aquí: T2535/T2537/T2540/T2543-T2545 (sentinels/seraph), T2546-T2548 (rama), T2555/T2556 (reporte consolidado; este acta es su insumo), acceso directo `*.run.app` = 403 (requiere URL no disponible en el repo).
