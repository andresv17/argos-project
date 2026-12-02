# Feature Specification: Seguridad 2.0 e Infraestructura de Producción Consolidada (Feature 018)

**Feature Branch**: `018-seguridad-2-0` (a crear localmente desde `origin/main` por `/morpheus`; sin `git push` de agentes)
**Created**: 2026-12-02
**Status**: `APPROVED` (Firmado por Neo, Nivel 2, 2026-12-02 — T2500; Q18-01..06 resueltas; `/mouse` y `/oracle` PASS).
**Delta Fase 0 — pendiente re-firma Nivel 2** (2026-12-02, resoluciones 1–9 de Neo vía Logos iter 128 incorporadas por `/architect`; ver sección «Delta Fase 0»). Hasta la re-firma (T2505) quedan bloqueadas T2515 y T2516; el estado `APPROVED` previo NO cubre el delta.
**Input**: `claude/inbox-feature-018.md` (GitHub Project #5; 2 ítems: `[GH:#98]` P0 Infraestructura/Terraform/Deploy y `[GH:#30]` P1 Auditoría Seguridad 2.0), tratado como el prompt funcional de Neo, más el **mandato vinculante de Neo del 2026-12-02** (orden de ejecución, pre-autorizaciones, cobertura, exclusión de la 020).

> Regla de redacción: la spec no inventa decisiones de producto. Lo que el inbox dejaba abierto se fijó como `Q18-NN`; Neo resolvió Q18-01..06 el 2026-12-02 (Logos iter 124). Neo firma la spec en `T2500`.

## Orden de bloques (mandato de Neo)

1. **Bloque A — `[GH:#98]` (P0)**: IaC y despliegue consolidados, validados SOLO en local (`terraform fmt/validate` sin `apply`, pruebas de configuración, `tsc`, `vitest`).
2. **Bloque B — `[GH:#30]` (P1)**: auditoría y endurecimiento (RBAC, superficies públicas, tokens/privacidad, DDoS/abuso, OWASP Top 10 / ASVS L2 / WSTG, CWE/SANS 25, NIST SP 800-115) con remediación y re-test.
3. **Bloque C — Cobertura global de ramas ≥ 95 %** (alcance adicional del inbox #30).
4. **Cierre** (`[GOV]`/`[HUM]`).

Continuidad inmediata entre A y B: el Bloque B no espera `terraform apply`, despliegues ni consola GCP/Cloudflare. Lo que exija esos pasos queda como recomendación accionable en el reporte final (T2594).

## Hallazgo de línea base (verificado en disco, 2026-12-02)

El inbox #98 describe trabajo "diferido"; el repositorio ya contiene la mayor parte, commiteado y con el árbol de `terraform/` y `.github/` limpio (`git status`):

| Pieza del inbox #98 | Estado en disco |
|---|---|
| `PHONE_HMAC_KEY` (secreto TF, IAM, `--set-secrets`) | Presente: `secret_manager.tf` (`phone_hmac_key`), `iam.tf` (`run_phone_hmac_key`, deployer viewer), `deploy-argos.yml` (`PHONE_SECRET_FLAG`, condicional) |
| `ARGOS_ORIGIN_VERIFY_SECRET` | Presente: `secret_manager.tf` (versión con `count` condicional), `iam.tf`, `infraestructura.yml`, `deploy-argos.yml` (`ORIGIN_VERIFY_SECRET_FLAG` condicional), `src/infrastructure/http/plugins/origin-verify.ts` y `src/infrastructure/config/app-config.ts` (secreto **opcional**) |
| `ARGOS_SCENE_QUOTA_HMAC_SECRET` ("pendiente de 017") | Presente: `secret_manager.tf` (`scene_quota_hmac_secret`), `iam.tf`, `deploy-argos.yml` (`--set-secrets`, no condicional). Su versión se carga a mano con `gcloud` (`secret_manager.tf` ~240) y no hay `TF_VAR` en `variables.tf`/`infraestructura.yml`; Q18-06 = B lo pasa a Terraform vía `TF_VAR` |
| Exclusiones de logs `/e/`, `/api/emergency/`, `petIds` | Presentes y ancladas por regex en `logging.tf` (`emergency_qr_page_requests`, `emergency_qr_api_requests`, `pets_preview_requests`) |
| `ARGOS_SHARE_PETS_CREATE_ENABLED=true` | Presente en `deploy-argos.yml` |
| `feature-012-limits.ts` | EXISTE: `src/domain/platform/feature-012-limits.ts` (147 líneas), importado por casos de uso (p. ej. `absence-dispute-use-cases.ts`). Debe permanecer en `domain/platform` (Constitución II: no mover a infraestructura/`src/infrastructure/config/app-config.ts`). Verificar existencia y ubicación; cerrar como INFO documentado |
| `ARGOS_PUBLIC_BASE_URL` / `ARGOS_TRUST_PROXY_HOPS` | Validados en `deploy-argos.yml` (`^https://...$`, `^[0-3]$`) |
| LLM/pgvector, ClamAV | pgvector/LLM pertenecen a la 020 (fuera de alcance). Existe `deterministic-malware-scanner.adapter.ts` (puerto de antimalware); ClamAV real no está en `terraform/` |

Consecuencia: el Bloque A es de **verificación, cierre de brechas y pruebas de consistencia** IaC↔código↔workflow, no de construcción desde cero. Brechas candidatas que el Bloque A debe confirmar con pruebas: (1) `ARGOS_ORIGIN_VERIFY_SECRET` es opcional (fail-open si no hay versión; Q18-01 = A lo vuelve obligatorio en producción) lo que contradice "sin bypass de origen" del inbox #30; (2) paridad `infraestructura.yml` ↔ `variables.tf` para el secreto de cuota; (3) ausencia de una prueba que ate cada secreto de `src/infrastructure/config/app-config.ts` a recurso TF + IAM + `--set-secrets`.

Línea base de cobertura (`coverage/coverage-summary.json`, 2026-12-01): **ramas 92,34 %** (8549/9258), líneas 98,25 %. Alcance actual de medición en `vite.config.ts`: `src/domain/**` y `src/application/**` (excluye `src/application/ports/**`); umbrales 95 líneas / 92 ramas local / 90 ramas en CI (dispensa de Neo 2026-11-28, deuda movida a la 018). Faltan ≈ 247 ramas cubiertas para llegar al 95 %.

## Política de ejecución pre-autorizada por Neo (vinculante)

| Concepto | Regla |
|---|---|
| Hallazgos Crítico/Alto/Medio de #30 | Remediación directa por el crew (`/keymaker` + `/trinity`/`/seraph`) con re-test, sin pedir permiso intermedio |
| Hallazgos Bajos y ajustes de consola GCP/Cloudflare | Se documentan en el reporte final (T2594) como recomendación accionable; no bloquean |
| Pruebas de carga, rate limiting, fuerza bruta, uploads maliciosos, fuzzing | **SOLO contra entorno local** (puertos aislados `E2E_API_PORT`/`E2E_WEB_PORT`, sin `pkill`) |
| Producción | **Solo lectura pasiva** (`curl -I`, TLS 1.2/1.3, redirección HTTPS, presencia de cabeceras). Prohibido cualquier prueba activa, de estrés o escaneo agresivo |
| Paradas obligatorias (únicas) | (a) secreto real expuesto en el historial Git que requiera rotación; (b) cambio que requiera enmienda constitucional; (c) cierre técnico: `terraform apply`, consola GCP/Cloudflare, `git push` — NUNCA sin Neo |
| Potestad de Neo (sin cambio) | `[x]`/`COMPLETED`, `APPROVED`/`LOCKED`, dependencias de Nivel 2, `git push` |

## Fuera de alcance (explícito)

- **Feature 020**: IA clínica, rol Veterinario y sugerencias con IA (y su pgvector/LLM). Su superficie se audita en su propio ciclo.
- Edición de `contracts/**` de features 001..017 y de `src/generated/**` (se regenera solo por `scripts/compile-contracts.sh`). Si un hallazgo exige contrato nuevo: contrato propio `DRAFT 0.1.0` bajo `specs/018-seguridad-2-0/contracts/` y Caso B al `/architect`.
- Ejecutar `terraform apply`, tocar consola GCP/Cloudflare o hacer `git push`.

## User Stories

### US-A — Infraestructura de producción consolidada `[GH:#98]` (P0)
Como Neo, quiero que todo secreto, variable y exclusión de logs de producción de las features 012–017 estén declarados en Terraform y el workflow, con pruebas locales que impidan la deriva, para abrir la beta sin pasos manuales en la consola de GCP.

Requisitos:
- **REQ-IAC18-001**: inventario único (tabla en `research.md`) de cada variable/secreto de `src/infrastructure/config/app-config.ts` ↔ recurso `terraform/` ↔ IAM ↔ `deploy-argos.yml` ↔ `infraestructura.yml`; cero huecos.
- **REQ-IAC18-002**: prueba de configuración (vitest) que falla si un secreto de `src/infrastructure/config/app-config.ts` no tiene recurso TF, IAM de `argos-run` y `--set-secrets`.
- **REQ-IAC18-003**: `PHONE_HMAC_KEY`, `ARGOS_ORIGIN_VERIFY_SECRET` y `ARGOS_SCENE_QUOTA_HMAC_SECRET` conectados de extremo a extremo con valores solo vía `TF_VAR_*`/GitHub Secrets (la versión del secreto de cuota por Terraform, Q18-06 = B, sin `gcloud` manual); cero secretos en claro en Git (`scripts/scan-secrets.mjs repo`).
- **REQ-IAC18-004**: exclusiones de Cloud Logging verificadas por prueba estática del filtro (`/e/`, `/api/emergency/`, `/clinical-summary/pets` por `petIds`) y por simulación local del regex contra URLs de muestra; la verificación **en Logs Explorer** es tarea `[HUM]` de Neo. Retención de `_Default` declarada en `terraform/logging.tf` (ver REQ-SEC18-005).
- **REQ-IAC18-005**: `deploy-argos.yml` inyecta todas las variables y secretos sin pasos manuales; `ARGOS_PUBLIC_BASE_URL=https://tipi.pet` y `ARGOS_TRUST_PROXY_HOPS` validados (regex ya presentes) y documentados.
- **REQ-IAC18-006**: `terraform fmt -check -recursive` y `terraform init -backend=false && terraform validate` en verde, sin `apply` ni credenciales.
- **REQ-IAC18-007**: `X-Origin-Verify` obligatorio (Q18-01 = A, RESUELTA; F-03 resuelta por Neo): `src/infrastructure/http/plugins/origin-verify.ts`/`src/infrastructure/config/app-config.ts` fallan cerrado en `NODE_ENV=production` **y `staging`** si `ARGOS_ORIGIN_VERIFY_SECRET` falta; en `development` y `test` el secreto es opcional. Una prueba fija el comportamiento por ambiente (INV-11 del gate `/trinity`). Se conservan `/healthz`, `/readyz` y las exenciones exactas de `src/infrastructure/http/plugins/origin-verify.ts:13-17`; la carga del secreto en Secrets y la regla de Cloudflare son T2595a/T2595b `[HUM]` (orden estricto a → b). El workflow `deploy-argos.yml` aborta en producción si no hay versión del secreto (EDGE-018-008) y la versión no es condicional (bloque `moved`, EDGE-018-012).
- **REQ-IAC18-008**: runbook de `terraform plan` limpio y smoke test (QR de emergencia, subconjunto `PETS`, Modo Cuidador, borde) como checklist ejecutable por Neo (`quickstart.md`, único lugar del runbook); su ejecución es `[HUM]`. Orden obligatorio de activación del origen (EDGE-018-007) con criterio de salida por paso y plan de rollback `gcloud run services update-traffic`. **Paso obligatorio fuera de banda (R2) ANTES de T2595a**: comparar el SHA-256 de `argos-scene-quota-hmac-secret` (`gcloud secrets versions access latest ... | shasum -a 256`) contra el del valor a cargar en GitHub Secrets; si no coinciden, no se carga y se escala a Neo (rotaría en silencio la cuota).
- **REQ-IAC18-009**: higiene: constantes `feature-012-limits.ts` (verificar existencia y que el módulo permanece en `src/domain/platform/`, Constitución II; cerrar como INFO documentado, sin mover el archivo) y secretos/variables nuevos de 013–017 inventariados; LLM/pgvector excluido por la 020; ClamAV real diferido por decisión de Neo (Q18-03; deuda `DEUDA-018-CLAMAV-UPLOADS`).

### US-B — Auditoría y endurecimiento Seguridad 2.0 `[GH:#30]` (P1)
Como Neo, quiero una auditoría reproducible con remediación y re-test, para abrir la beta con cero hallazgos Críticos/Altos abiertos.

Requisitos (cada uno se traza a un ítem del inbox #30):
- **REQ-SEC18-001 RBAC**: matriz rol×acción documentada y contrastada con el registro central de rutas; IDOR horizontal/vertical, co-propiedad, `/admin` con rol + step-up/SSO; autorización en backend (no solo UI).
- **REQ-SEC18-002 Superficies públicas**: inventario de endpoints/rutas públicas; archivos expuestos (`.env`, `.git`, backups, source maps, docs de API); errores sin trazas/versiones; cabeceras (CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy); CORS; TLS (pasivo en producción).
- **REQ-SEC18-003 Tokens y sesiones**: sesión/SSO/OIDC (`iss`/`aud`/firma/expiración/`alg: none` si aplica), hash de contraseñas, almacenamiento en cliente, rotación/revocación, cookies `Secure/HttpOnly/SameSite`, invalidación al logout/cambio de contraseña, un solo uso y expiración de enlaces (recuperación, invitación, compartir, cuidador), sesiones concurrentes, RLS/IDOR por URL.
- **REQ-SEC18-004 Secretos**: escaneo del historial Git completo; si aparece un secreto real, **parada** (rotación por Neo).
- **REQ-SEC18-005 Privacidad (Ley 1581/2012)**: inventario de datos personales y sensibles; cifrado en tránsito/reposo (verificación de configuración); minimización en respuestas; logs sin PII/tokens; consentimiento, política y cookies. Criterios de aceptación B5 (acta `/rama`, resolución 9 de Neo):
  - **B5-H01**: exclusión de Cloud Logging para `/api/pets?q=` (sin excluir `/api/pets/{id}`), con prueba estática y simulación de regex (T2513/T2547).
  - **B5-H02**: exclusión para `/api/chip-requests?cursor=` (el cursor es decodificable y contiene el id de usuario).
  - **B5-H03**: la exclusión de `invitees` no depende del orden de parámetros (`?x=1&q=` también excluido).
  - **B5-H06**: `src/infrastructure/http/server.ts:341` (`console.error` de arranque) pasa por `redactSecrets` o registra solo `error.name`.
  - **B5-H08**: `SENSITIVE_FIELDS` (`src/infrastructure/http/cloud-logging.ts:91`) ampliado (`email`, `password`, `passwordhash`, `authorization`, `cookie`, `set-cookie`, `ip`, `remoteaddress`, `x-forwarded-for`, `phone`, `recoverytoken`, `verificationtoken`, `code`, `state`, `petids`, `cursor`, `q`) con prueba por clave → `[REDACTED]`.
  - **B5-H09**: prueba que rechaza claves clínicas (historial, vacunas, peso, medicación) en cualquier `log.*`.
  - **Retención (H-04/H-05, resolución 7 de Neo)**: `terraform/logging.tf` declara `google_logging_project_bucket_config` de `_Default` con retención explícita de **30 días** (`retentionDays` actual verificado en T2595a). La IP del cliente en `run.googleapis.com/requests` se **acepta y documenta** (Ley 1581/2012, 30 días, IAM restringido) sin duplicarla en los logs de aplicación (el serializador nunca emite IP).
  - **Cierre B5**: `/rama` revalida acotado a H-01..H-10 (T2569) y `/oracle` valida en disco.
- **REQ-SEC18-006 Abuso/DDoS (solo local)**: rate limiting confirmado en login, registro, recuperación, APIs y generación de escenas; fuerza bruta/credential stuffing; uploads (MIME/magic bytes/extensión/tamaño); carga y estrés controlados para hallar el punto de quiebre; WAF/CDN documentado (consola = recomendación). Casos límite del gate `/lock`: limitador de login localizado o ausencia como hallazgo (EDGE-018-014), límites ×N por instancia y XFF (EDGE-018-009), concurrencia de cuota de escenas (EDGE-018-010), uploads concurrentes y cuerpo lento (EDGE-018-011).
- **REQ-SEC18-007 Aplicación y dependencias**: XSS, CSRF, inyección (consultas parametrizadas), variables de entorno sin defaults inseguros, `debug` apagado en producción, SCA (`npm audit`), dependencias sin uso.
- **REQ-SEC18-008 Marcos**: trazabilidad hallazgo → OWASP Top 10 / ASVS L2 / WSTG / CWE / NIST 800-115; metodología planificación → descubrimiento → ataque → reporte → remediación → re-test.
- **REQ-SEC18-009 Entregables**: reporte de hallazgos (CVSS, evidencia, recomendación), checklist ASVS L2 diligenciado, issue GitHub por cada Crítico/Alto (si existiera, con autorización de `gh` de Neo), re-test.
- **NFR-018-001**: aceptación de #30: 0 Críticos/Altos abiertos; Medios remediados con re-test (pre-autorizado) o con plan; ASVS L2 cumplido o con excepción justificada.

### US-C — Cobertura global de ramas ≥ 95 % (alcance adicional #30)
- **REQ-COV18-001**: cobertura de ramas ≥ 95 % medida con `vitest run --coverage` (`@vitest/coverage-v8` 2.1.9, ya instalado), sobre `src/domain/**` + `src/application/**` (Q18-02 = A).
- **REQ-COV18-002**: umbral `branches` de `vite.config.ts` sube a 95 directo (`branches: 95`, local y CI; retira la dispensa 90/92 de Neo 2026-11-28); sin relajar aserciones ni excluir código funcional para "ganar" cobertura. **Prohibido `v8 ignore`** salvo lista explícita archivo:línea + motivo en el acta de T2587, verificada por grep (el número de marcas coincide con la lista). En `vite.config.ts` solo cambia la línea del umbral: prohibido tocar `coverage.include`/`coverage.exclude` (cambiarlos = parada).
- **REQ-COV18-003**: toda prueba nueva respeta `verify-oracles.sh` (cero oráculos débiles).
- **NFR-018-002**: gobernanza de proceso: gates por etapa de `CLAUDE.md` §7; `test:gate` solo en T2591. Lista cerrada de IDs **solo-proceso** exentos de evidencia de código bajo `SDD_STRICT_EVIDENCE=1` (fijada en T2501, no ad hoc en T2591): `NFR-018-002`, `SC-018-007`, `REQ-IAC18-008`, `REQ-SEC18-009`, `NFR-018-003`. Ningún ID técnico se excluye.
- **NFR-018-003**: privacidad en pruebas y reportes: ningún secreto, token, correo ni valor real aparece en reportes, logs o fixtures (solo archivo, línea y regla).
- **NFR-018-004**: ninguna dependencia npm de producción nueva sin Nivel 2; las herramientas de auditoría ya están instaladas (Q18-04); cualquier herramienta adicional se instala solo por Neo (§ herramientas en `research.md`).

## Decisiones de Neo y preguntas (`Q18-NN`) — Q18-01..06 RESUELTAS por Neo (2026-12-02, Logos iter 124)

| ID | Pregunta | Recomendación | Nivel 2 |
|---|---|---|---|
| **Q18-01** | `ARGOS_ORIGIN_VERIFY_SECRET` hoy es opcional (fail-open). ¿Hacerlo obligatorio en producción (fail-closed)? | **RESUELTA por Neo (2026-12-02) = A**: obligatorio en `NODE_ENV=production` **y `staging`** (fail-closed; delta F-03, pendiente de re-firma), opcional en development/test, manteniendo las exenciones exactas de `src/infrastructure/http/plugins/origin-verify.ts:13-17`. La carga del secreto en GitHub Secrets/Secret Manager y la regla de Cloudflare quedan en el cierre `[HUM]` T2595a (secretos y apply) → T2595b (Cloudflare, deploy y smoke), ANTES de promover tráfico | Sí (decidida; sin enmienda constitucional) |
| **Q18-02** | "Cobertura global de ramas": ¿alcance actual o también `src/infrastructure/**` y `src/presentation/**`? | **RESUELTA por Neo (2026-12-02) = A**: cobertura global de ramas ≥ 95 % sobre `src/domain/**` + `src/application/**`, sin enmienda constitucional (≈247 ramas por cubrir). Ampliar el alcance seguiría siendo enmienda → parada | Sí (decidida) |
| **Q18-03** | ClamAV real para uploads/disputas en producción | **RESUELTA por Neo (2026-12-02) = Diferir**: sin ClamAV real en producción; validación determinista MIME/magic bytes (`deterministic-malware-scanner.adapter.ts`). Deuda técnica `DEUDA-018-CLAMAV-UPLOADS` registrada en `claude/deuda-018-clamav-uploads.md` (riesgo residual y criterio de activación futura) y citada en el reporte final T2594 | Sí (decidida; habilitarlo requeriría nueva decisión de Neo) |
| **Q18-04** | Herramientas de auditoría (gitleaks, trufflehog, tfsec/checkov/trivy, ZAP, k6, osv-scanner, knip) | **RESUELTA por Neo (2026-12-02)**: ya instaladas (gitleaks 8.30.1, trufflehog 3.100.1, trivy 0.76.2, checkov 3.4.12, k6 2.4.0, osv-scanner 2.7.1, knip 6.50.0 y la imagen Docker `ghcr.io/zaproxy/zaproxy:stable` para ZAP). El crew las usa directamente (ver `research.md`); `scan-secrets.mjs`, `semgrep`, `terraform validate`, vitest y playwright siguen como complemento | No (sin instalación pendiente) |
| **Q18-05** | Umbral CI 95 % de ramas desde el primer PR de la 018 | **RESUELTA por Neo (2026-12-02) = A**: subir `branches` de `vite.config.ts` a 95 % (local y CI) tras completar T2586, en T2585 | No |
| **Q18-06** | La versión de `ARGOS_SCENE_QUOTA_HMAC_SECRET` se carga a mano con `gcloud` (`secret_manager.tf` ~240; sin `TF_VAR`), lo que contradice "sin pasos manuales en GCP" de #98 | **RESUELTA por Neo (2026-12-02) = B**: la versión se gestiona por Terraform vía `TF_VAR` (`variables.tf` + `google_secret_manager_secret_version` condicional como el secreto de origen + `infraestructura.yml` con GitHub Secret), sin carga manual con `gcloud`. Se implementa dentro de T2516 (sin tarea nueva) y se prueba en T2512. Delta R2: antes de cargar el GitHub Secret, comparar huellas SHA-256 fuera de banda (T2595a) | Sí (decidida) |

## Edge cases
- **EDGE-018-001**: el historial Git contiene un secreto real → PARADA, informe a Neo (rotación); el crew no reescribe historia ni hace push.
- **EDGE-018-002**: un hallazgo exige enmienda constitucional o contrato firmado → Caso B al `/architect`, parada si es constitucional.
- **EDGE-018-003**: el endurecimiento rompe una prueba e2e existente → se ajusta el código, nunca se relaja la aserción.
- **EDGE-018-004**: `X-Origin-Verify` obligatorio sin secreto cargado (`production` y `staging`) → el arranque falla cerrado con mensaje que no incluye valores; `/healthz`/`/readyz` siguen exentos; en `development`/`test` el secreto es opcional (INV-11).
- **EDGE-018-005**: la prueba de carga local satura el puerto → puertos aislados, límite de duración, cierre de su PID hijo; sin `pkill`.
- **EDGE-018-006**: `npm audit` sin red → se registra como no ejecutado, nunca como limpio.
- **EDGE-018-007** (ALTA): secreto de origen desplegado antes de la regla de Cloudflare → 403 en todo el tráfico público. Orden duro verificable (T2523), smoke test bidireccional antes de promover tráfico (T2524) y rollback `update-traffic`; ejecución en T2595b.
- **EDGE-018-008** (ALTA): sin versión de `argos-origin-verify-secret` el deploy omite el flag y pasa en verde (fail-open del workflow) → `deploy-argos.yml` aborta en producción; la prueba de deriva falla si un secreto obligatorio no está sin condición en `--set-secrets` (T2525, implementa T2516).
- **EDGE-018-009** (ALTA): límites de abuso en memoria por instancia (tope efectivo ×2 con `max_instance_count = 2`) y `X-Forwarded-For` falsificado con entrada directa a `*.run.app` → pruebas con dos instancias y XFF; ×2 aceptado y declarado en T2594 (T2564).
- **EDGE-018-010** (ALTA): N generaciones de escena simultáneas sobre cupo N−k → exceso de generaciones o cupo global desalineado; `refund` silencioso → prueba de concurrencia (PG y SQLite; sin `TEST_DATABASE_URL` = «no ejecutado», EDGE-018-006) (T2565).
- **EDGE-018-011** (MEDIA): 8 uploads de 10 MiB sin `Content-Length` o con cuerpo lento → OOM o conexiones colgadas; 413 antes de leer, memoria pico medida, `requestTimeout` (T2566).
- **EDGE-018-012** (MEDIA): vaciar la variable de Terraform destruye la versión del secreto de origen; quitar el `count` sin bloque `moved` provoca delete+create (R3) → protección de versión y `moved` probados (T2526; implementa T2516).
- **EDGE-018-013** (MEDIA): rotación del secreto de origen desfasada entre Cloudflare y Cloud Run → 403 hasta el siguiente deploy; sin secreto dual. Runbook de rotación (T2523) y declaración como riesgo residual en T2594 (T2589).
- **EDGE-018-014** (ALTA a verificar): `POST /api/auth/login` sin limitador verificado → fuerza bruta; se localiza el limitador o se registra su ausencia como hallazgo para B9 (T2567, primer paso de T2549).
- **EDGE-018-015** (BAJA): `/healthz/`, `/HEALTHZ`, `//healthz` y rutas exentas sin prueba de frontera → 403 con guard activo (caso de borde en T2514).

## Delta Fase 0 — pendiente re-firma Nivel 2
Resoluciones 1–9 de Neo (Logos iter 128) tras los gates de Fase 0 (`/trinity`, `/merovingian`, `/rama`, `/mifune`, `/lock`; actas `claude/*-018-fase0-2026-12-02.md`). **Estado: pendiente de re-firma de Neo (Nivel 2) en T2505; este delta no cambia ningún `APPROVED`/`LOCKED`.**
1. R2: huella SHA-256 fuera de banda del secreto de cuota antes de T2595a (REQ-IAC18-008).
2. R4: T2595 se divide en T2595a (secretos + apply) y T2595b (Cloudflare, deploy, smoke bidireccional, rollback), orden estricto a → b.
3. F-03: `ARGOS_ORIGIN_VERIFY_SECRET` fail-closed en production y staging; opcional en development y test (REQ-IAC18-007, INV-11).
4. Gates `/rama`, `/lock`, `/mifune` = gate único de Fase 0 (T2503/T2504); `/rama` revalida acotado a H-01..H-10 al cierre de B5 (T2569).
5. 18 podas M18-01..M18-18 del acta `/mifune` aplicadas en `tasks.md` (IDs retirados sin reuso: T2518, T2583, T2584); regla `v8 ignore`/`vite.config.ts` (REQ-COV18-002).
6. Lista cerrada de IDs solo-proceso para `SDD_STRICT_EVIDENCE=1` (NFR-018-002).
7. Retención `_Default` 30 días e IP aceptada y documentada (REQ-SEC18-005).
8. EDGE-018-007..015 y T-NEW-01..09 → T2523, T2524, T2525, T2564, T2565, T2566, T2526, T2567, T2589.
9. Criterios B5 H-01, H-02, H-03, H-06, H-08, H-09 (REQ-SEC18-005).

## Success Criteria
- **SC-018-001**: inventario IaC↔código sin huecos y prueba de deriva en verde (A).
- **SC-018-002**: `terraform fmt -check` y `validate` en verde, 0 secretos en claro (A).
- **SC-018-003**: exclusiones de logs verificadas por prueba (A); verificación en Logs Explorer entregada a Neo.
- **SC-018-004**: reporte de auditoría con 0 Críticos/Altos abiertos y Medios remediados con re-test (B).
- **SC-018-005**: checklist ASVS L2 completo con excepciones justificadas (B).
- **SC-018-006**: cobertura de ramas ≥ 95 % en `vitest run --coverage` con umbral 95 en `vite.config.ts` (C).
- **SC-018-007**: cierre: `test:gate` único en verde (T2591), `verify-traceability --feature 018` CUMPLE, `verify-ci-ready` 4/4.
- **SC-018-008**: ninguna prueba activa contra producción (solo `curl -I`/TLS) y ninguna ejecución de `apply`/push por agentes.

## Marco de roles
`/link`: Terraform/CI/Secret Manager · `/keymaker`: código y pruebas · `/trinity`: auth, tokens, SAST · `/seraph`: auth/RBAC QA · `/sentinels`: vectores de exploit en local · `/rama`: privacidad de logs/PII · `/mouse`: validación estructural única de la spec · `/oracle`: auditoría en disco · gates previos: `/trinity`, `/merovingian`, `/rama`, `/lock`, `/mifune`.

## Decisiones del Bloque B (Neo, Nivel 2, Logos iter 132) — texto, sin nuevo APPROVED/LOCKED
El delta de decisiones de Neo del iter 132 es parte de la firma. Se cierran las preguntas pendientes del Bloque B:
- **Aceptados como residuales (reporte T2594)**: H-018-B6-01b (INV-AUTH-005 solo por identificador; riesgo de spec 001 L280 mitigado por `LoginIpRateLimiter`); CORP de ZAP (90004); dependencias dev (vitest, vite, tinypool, qs) → `DEUDA-018-DEVDEPS-SCA`; residuales de `/sentinels` (a) goteo lento retiene 2 de 4 slots, (b) cupo por proceso ×2 con 2 instancias, (c) `requestTimeout` cierra a 64,2–64,7 s con tope 65 s, (d) T2551 sin quiebre a 2 500 req/s y ruta autenticada sin medir; IP en logs de Cloud Run (H-04), retención 30 d de `_Default`.
- **H-018-T2545-01 (REQ-HOUSE2-003/REQ-OWN12-007)**: se mantiene 403 `ERR-ACC-FORBIDDEN` en hogar ajeno; 404 si el recurso no existe.
- **scrypt**: N = 2^15 con rehash-on-login, sin enmienda constitucional (Constitución L338); hashes N = 16384 verifican y se recalculan al login.
- **T436 (terraform-root)**: enmienda aprobada (opción a): solo `terraform/tests/` con `*.tftest.hcl`; siguen prohibidos `modules/`, `locals.tf`, bloques `module`/`locals`.
- **T2546/T2548**: `/rama` + `/keymaker`; alcance «Tipis» = `/api/pets/{id}` más cobertura hogar/microchip/co-propiedad ya en `t2536` e `idor`.
- **T2595b**: verificar `vars.ARGOS_TRUST_PROXY_HOPS` (2 con Cloudflare Proxy; 1 DNS-only) y HSTS en Cloudflare para `tipi.pet`, sin alterar `security-headers.ts`.
