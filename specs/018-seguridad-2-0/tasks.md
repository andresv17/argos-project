# Tasks: Seguridad 2.0 e Infraestructura de Producción Consolidada (Feature 018)

**Estado**: `DRAFT` (Q18-01..06 RESUELTAS por Neo 2026-12-02; pendiente de `/mouse`, `/oracle` y de la firma de Neo, Nivel 2). **Spec**: `specs/018-seguridad-2-0/spec.md` · **Plan**: `plan.md` · **Input**: `claude/inbox-feature-018.md`. Techo de los agentes: `REVIEW`; solo Neo marca `[x]`/`COMPLETED` y firma `APPROVED`/`LOCKED`. Rango de IDs: `T2500..T2597` (017 llega a T2477; sin reuso).

**Linked PR**: cada tarea termina con `· **Linked PR:** _pendiente_`; al abrir el PR, `/morpheus` (con autorización de Neo) reemplaza por `#NNN` sin cambiar `[ ]` (T2596). El PR cierra los Issues con `Closes #98`, `Closes #30`.

> ## ATENCIÓN NEO — PARADAS Y CIERRE TÉCNICO
> Los agentes NUNCA ejecutan `terraform apply`, consola GCP/Cloudflare ni `git push`. Paradas únicas: secreto real en historial Git (rotación), cambio que exija enmienda constitucional, y esos cierres técnicos. Todo lo demás (remediación Crítico/Alto/Medio con re-test, pruebas locales) está pre-autorizado.

## Format: `[ID] [GOV|HUM|ARCH|TEST|IMPL|LOCAL|AUDIT] [GH:#N] Descripción — REQ/SC; Dep: tareas · Agente · Linked PR`

## Mapa GH → bloque (orden obligatorio de Neo)
| Issue | Bloque | Tareas | Agente principal |
|---|---|---|---|
| Todos | Fase 0 — firmas, gates estratégicos, baseline | T2500..T2504 | `/morpheus`, `/trinity`, `/merovingian`, `/rama`, `/lock`, `/mifune` |
| `[GH:#98]` | A — Infraestructura, Terraform y deploy (P0) | T2510..T2522 | `/link`, `/keymaker`, `/trinity` |
| `[GH:#30]` | B — Auditoría y endurecimiento (P1) | T2530..T2563 | `/trinity`, `/seraph`, `/sentinels`, `/rama`, `/keymaker` |
| `[GH:#30]` | C — Cobertura global de ramas ≥ 95 % | T2580..T2587 | `/keymaker`, `/oracle` |
| Todos | Cierre | T2590..T2597 | `/keymaker`, `/mouse`, `/oracle`, `/morpheus`, Neo |

## Reglas transversales
- **Orden de verificación en toda `[IMPL]`**: (1) `[LOCAL]` del Keymaker (`npx tsc --noEmit`, `npx vitest run <archivos>`); (2) gates del bloque.
- **Compuertas de etapa 1 (`CLAUDE.md` §7)** en bloques intermedios: `npx tsc --noEmit`, `vitest` dirigido, `bash scripts/verify-oracles.sh`, `bash scripts/verify-traceability.sh --feature 018`. **`npm run test:gate` completo SOLO en T2591.** `vitest run --coverage` completo se corre en C solo para medir (T2580, T2586), no como gate de A/B.
- **Sincronización GitHub**: `/morpheus` ejecuta `node scripts/gh-project-sync.mjs sync --tasks specs/018-seguridad-2-0/tasks.md` al iniciar cada bloque y tras cada `[x]` de Neo.
- **Pre-autorizaciones**: ver spec (tabla de política). Pruebas activas solo local; producción solo `curl -I`/TLS. Bajos y consola → reporte T2594.
- **TDD**: pruebas rojas antes de remediar. Sin relajar aserciones de `tests/security/`.
- **SDD**: no se editan `contracts/**` ni `src/generated/**` de 001..017; si un hallazgo requiere contrato, contrato propio `DRAFT 0.1.0` + Caso B (`MAX_HOPS = 2`).
- **Secretos**: ningún valor real en reportes, logs ni fixtures (solo archivo, línea y regla). Hallazgo real en historial → PARADA.
- **Lecciones**: sin `api = create*Api()` como default de props; sin `pkill`; puertos aislados `E2E_API_PORT`/`E2E_WEB_PORT`; `bash -c` para barridos en zsh; las pruebas no leen `claude/`.
- **Bitácora**: cada tarea cerrada deja registro en `claude/log-<personaje>.md` y una línea en `claude/registro-proceso-argos.md`.
- **Sin Logos** salvo que Neo lo pida.
- **`/mouse` (T2592)**: pese a su ID de cierre, se despacha ANTES de iniciar el bloque A (única validación estructural de spec); T2500 depende de ella.

## Fase 0 — Firmas, gates estratégicos y baseline `[GH:#98]` `[GH:#30]` (todos)
- [x] T2500 [HUM] Neo firma la spec 018 (tras `/mouse` T2592 y `/oracle`) (Q18-01..06 ya RESUELTAS por Neo el 2026-12-02: A, A, Diferir, herramientas instaladas, A, B) — REQ-IAC18-007, REQ-COV18-001; Dep: T2592. · Agente: Neo · **Linked PR:** _pendiente_
- [ ] T2501 [GOV] Gate `/trinity` previo: matriz de amenazas, fail-closed de `X-Origin-Verify`, plan de pruebas de tokens/cookies/SSO; añadir soporte `--feature 018` a `scripts/verify-traceability.sh` (IDs `IAC18|SEC18|COV18`, `NFR|EDGE|SC-018`), exigiendo `contracts/` solo si la feature declara contratos (D-1 = A, RESUELTA por Neo; precedente 013) — REQ-SEC18-008; Dep: T2500. Nota: Q18-04 RESUELTA (herramientas ya instaladas; no hay que instalar nada). · Agente: `/trinity` + `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2502 [GOV] Gate `/merovingian`: causa-efecto de cambios en Terraform (`prevent_destroy`, IAM de mínimo privilegio) y de actualizar/eliminar dependencias — REQ-IAC18-001, REQ-SEC18-007; Dep: T2500. · Agente: `/merovingian` · **Linked PR:** _pendiente_
- [ ] T2503 [GOV] Gate `/rama` previo: inventario de datos personales (Ley 1581/2012), retención, PII en logs y exclusiones de Cloud Logging; baseline de cobertura por módulo (`vitest run --coverage`) y confirmación de las herramientas ya instaladas (Q18-04, `research.md`) — REQ-SEC18-005, REQ-COV18-001; Dep: T2500. · Agente: `/rama` + `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2504 [GOV] Gates `/lock` (casos límite: rate limit, uploads, orden de rollout del secreto de origen) y `/mifune` (anti-sobreingeniería del plan y de la cobertura) — NFR-018-001; Dep: T2500. · Agente: `/lock`, `/mifune` · **Linked PR:** _pendiente_

## Bloque A `[GH:#98]` — Infraestructura, Terraform y Deploy (P0; solo validación local)

- [ ] T2510 [AUDIT] [GH:#98] Inventario único secretos/variables: `src/infrastructure/config/app-config.ts` ↔ `terraform/*.tf` ↔ `iam.tf` ↔ `deploy-argos.yml` ↔ `infraestructura.yml` (tabla en `research.md`); lista de huecos — REQ-IAC18-001; Dep: T2502. · Agente: `/link` · **Linked PR:** _pendiente_
- [ ] T2511 [LOCAL] [GH:#98] Línea base `terraform fmt -check -recursive`, `terraform init -backend=false`, `terraform validate` (sin plan/apply) y `node scripts/scan-secrets.mjs repo` — REQ-IAC18-006, REQ-IAC18-003; Dep: T2510. · Agente: `/link` · **Linked PR:** _pendiente_
- [ ] T2512 [TEST] [GH:#98] Pruebas rojas de deriva IaC (ADR-018-01): cada secreto de `src/infrastructure/config/app-config.ts` tiene recurso TF, IAM de `argos-run` y `--set-secrets`; versión del secreto de cuota gestionada por Terraform vía `TF_VAR` (Q18-06 = B, RESUELTA): `variables.tf`, `google_secret_manager_secret_version` e `infraestructura.yml`, sin carga manual con `gcloud` — REQ-IAC18-002, SC-018-001; Dep: T2510. · Agente: `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2513 [TEST] [GH:#98] Pruebas de exclusiones de Cloud Logging: filtros `/e/`, `/api/emergency/` (regex anclado) y `/clinical-summary/pets` (`petIds`) contra URLs de muestra; aserción de que `deploy-argos.yml` no contiene secretos en claro — REQ-IAC18-004, REQ-IAC18-003, SC-018-003; Dep: T2510. · Agente: `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2514 [TEST] [GH:#98] Pruebas rojas de `X-Origin-Verify` fail-closed en producción (arranque sin secreto, exenciones exactas de `src/infrastructure/http/plugins/origin-verify.ts:13-17` (`/healthz`, `/readyz`, `/internal/maintenance`, `/internal/scene-worker`; ninguna otra ruta `/internal/*`), tiempo constante, 403 con `no-store`) — REQ-IAC18-007, EDGE-018-004; Dep: T2501, T2500 (Q18-01). · Agente: `/keymaker` + `/trinity` · **Linked PR:** _pendiente_
- [ ] T2515 [IMPL] [GH:#98] Implementar `X-Origin-Verify` obligatorio en producción en `src/infrastructure/config/app-config.ts` y `src/infrastructure/http/plugins/origin-verify.ts` según Q18-01 = A (RESUELTA; fail-closed con exenciones exactas; sin tocar contratos) — REQ-IAC18-007; Dep: T2514. · Agente: `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2516 [IMPL] [GH:#98] Cerrar brechas de T2510/T2512 en `terraform/*.tf`, `deploy-argos.yml` e `infraestructura.yml` (secretos de 013–017; Q18-06 = B: variable `scene_quota_hmac_secret` en `variables.tf`, `google_secret_manager_secret_version` condicional en `secret_manager.tf`, `TF_VAR_scene_quota_hmac_secret` en `infraestructura.yml` y retirada de la instrucción `gcloud`; flag de origen no condicional en prod); `ARGOS_PUBLIC_BASE_URL=https://tipi.pet` y `TRUST_PROXY_HOPS` documentados en `terraform/README.md` — REQ-IAC18-005, REQ-IAC18-003; Dep: T2512, T2513, T2515. · Agente: `/link` · **Linked PR:** _pendiente_
- [ ] T2517 [IMPL] [GH:#98] Higiene: verificar que `src/domain/platform/feature-012-limits.ts` existe y permanece en `domain/platform` (Constitución II; NO mover a `app-config.ts`), cerrar como INFO documentado; inventariar variables/secretos de 013–017; LLM/pgvector (020) y ClamAV (Q18-03 = Diferir, deuda `DEUDA-018-CLAMAV-UPLOADS`) quedan como no aplicables documentados — REQ-IAC18-009; Dep: T2510, T2500. · Agente: `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2518 [LOCAL] [GH:#98] `[LOCAL]` del bloque A: `terraform fmt -check`, `terraform validate`, `npx tsc --noEmit`, `npx vitest run` de los specs de T2512..T2515, `scan-secrets.mjs repo` — SC-018-002; Dep: T2516, T2517. · Agente: `/keymaker`, `/link` · **Linked PR:** _pendiente_
- [ ] T2519 [IMPL] [GH:#98] Runbook `terraform plan` limpio y checklist de smoke test (QR, `PETS`, Modo Cuidador, borde) en `quickstart.md` y `terraform/README.md`; sin ejecutar plan/apply — REQ-IAC18-008; Dep: T2516. · Agente: `/link` · **Linked PR:** _pendiente_
- [ ] T2520 [GOV] [GH:#98] Gates de etapa 1 del bloque A: `tsc`, `vitest` dirigido, `verify-oracles.sh`, `verify-traceability.sh --feature 018` — SC-018-001; Dep: T2518, T2519. · Agente: `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2521 [GOV] [GH:#98] Validación en disco del bloque A (acta `claude/oracle-018-bloqueA-*.md`); sin rondas por BAJA/INFO — NFR-018-002; Dep: T2520. · Agente: `/oracle` · **Linked PR:** _pendiente_
- [ ] T2522 [GOV] [GH:#98] `/morpheus` sincroniza GitHub Projects (inicio/cierre de bloque A) — NFR-018-002; Dep: T2521. · Agente: `/morpheus` · **Linked PR:** _pendiente_

## Bloque B `[GH:#30]` — Auditoría y endurecimiento Seguridad 2.0 (P1; remediación pre-autorizada)

> Continuidad inmediata desde A; no espera `terraform apply`. Hallazgos en `claude/audit-018-hallazgos.md` (ADR-018-04).

- [ ] T2530 [ARCH] [GH:#30] B0 Planificación NIST 800-115: alcance, ambientes (local; producción solo pasiva), reglas de compromiso, plantilla de hallazgos con CVSS/CWE/OWASP/ASVS/WSTG — REQ-SEC18-008; Dep: T2501, T2521. · Agente: `/trinity` · **Linked PR:** _pendiente_
- [ ] T2531 [AUDIT] [GH:#30] B1 SAST: `semgrep` con reglas propias de `tests/security/sast-rules/` y reglas CWE Top 25 — REQ-SEC18-007; Dep: T2530. · Agente: `/trinity` · **Linked PR:** _pendiente_
- [ ] T2532 [AUDIT] [GH:#30] B1 SCA: `npm audit --omit=dev` y `npm ls`; `osv-scanner` y `knip` (instalados, Q18-04) para SCA alterno y dependencias sin uso; sin red = no ejecutado (EDGE-018-006) — REQ-SEC18-007, NFR-018-004; Dep: T2530, T2502. · Agente: `/trinity` · **Linked PR:** _pendiente_
- [ ] T2533 [AUDIT] [GH:#30] B1 Secretos en historial Git completo (`gitleaks` y `trufflehog` sobre el historial, instalados por Q18-04; `scripts/scan-secrets.mjs` por commit como complemento); valores nunca impresos. **PARADA si hay secreto real** (EDGE-018-001) — REQ-SEC18-004; Dep: T2530. · Agente: `/trinity` · **Linked PR:** _pendiente_
- [ ] T2534 [AUDIT] [GH:#30] B1 IaC: IAM de mínimo privilegio, `prevent_destroy`, buckets y Dockerfile (`terraform validate` + `checkov` y `trivy` instalados por Q18-04 + revisión manual) — REQ-SEC18-002, REQ-IAC18-006; Dep: T2530, T2516. · Agente: `/link` + `/trinity` · **Linked PR:** _pendiente_
- [ ] T2535 [AUDIT] [GH:#30] B1 DAST local con puertos aislados (ZAP vía Docker `ghcr.io/zaproxy/zaproxy:stable`, instalado por Q18-04, más specs de `sentinels` y playwright) — REQ-SEC18-007, ADR-018-05; Dep: T2530. · Agente: `/sentinels` · **Linked PR:** _pendiente_
- [ ] T2536 [AUDIT] [GH:#30] B2 Matriz rol×acción documentada y contrastada con el registro central de rutas (prueba existente `tests/security/t1525-registro-central-rutas-h7-011.security.spec.ts`; ruta confirmada en disco): roles, co-propiedad, cuidador, admin — REQ-SEC18-001; Dep: T2530. · Agente: `/seraph` · **Linked PR:** _pendiente_
- [ ] T2537 [TEST] [GH:#30] B2 Escalamiento horizontal/vertical e IDOR (IDs en URL, query, cuerpo) como specs de regresión en `tests/security/` — REQ-SEC18-001, REQ-SEC18-003; Dep: T2536. · Agente: `/sentinels` · **Linked PR:** _pendiente_
- [ ] T2538 [TEST] [GH:#30] B2 Blindaje `/admin` y endpoints asociados: rol estricto, step-up/SSO, autorización en backend (no solo UI) — REQ-SEC18-001; Dep: T2536. · Agente: `/seraph` · **Linked PR:** _pendiente_
- [ ] T2539 [AUDIT] [GH:#30] B3 Inventario de endpoints y rutas públicas y reducción al mínimo; puertos/servicios abiertos (acceso directo a `*.run.app` = 403) — REQ-SEC18-002; Dep: T2530, T2515. · Agente: `/trinity` · **Linked PR:** _pendiente_
- [ ] T2540 [TEST] [GH:#30] B3 Archivos expuestos (`.env`, `.git`, backups, source maps, docs de API), errores sin trazas/versiones, `debug` apagado en producción — REQ-SEC18-002, REQ-SEC18-007; Dep: T2539. · Agente: `/sentinels` · **Linked PR:** _pendiente_
- [ ] T2541 [AUDIT] [GH:#30] B3 Cabeceras (CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy), CORS y TLS: pruebas locales + lectura PASIVA de producción (`curl -I`, `openssl s_client`) si 017 está desplegada; ajustes de consola → reporte — REQ-SEC18-002; Dep: T2539. · Agente: `/trinity` · **Linked PR:** _pendiente_
- [ ] T2542 [AUDIT] [GH:#30] B4 Sesión/SSO/OIDC (`iss`, `aud`, firma, expiración, `alg`), hashing de contraseñas, almacenamiento de tokens en cliente, rotación y revocación — REQ-SEC18-003; Dep: T2530. · Agente: `/trinity` + `/seraph` · **Linked PR:** _pendiente_
- [ ] T2543 [TEST] [GH:#30] B4 Cookies `Secure/HttpOnly/SameSite`, invalidación al logout/cambio de contraseña, sesiones concurrentes y revocación global — REQ-SEC18-003; Dep: T2542. · Agente: `/seraph` · **Linked PR:** _pendiente_
- [ ] T2544 [TEST] [GH:#30] B4 Un solo uso y expiración de enlaces: recuperación, invitación, compartir, cuidador/QR — REQ-SEC18-003; Dep: T2542. · Agente: `/sentinels` · **Linked PR:** _pendiente_
- [ ] T2545 [TEST] [GH:#30] B4 RLS/validación estricta de sesión: acceso a Tipis y mascotas ajenas cambiando IDs; 404 y no 403 (Constitución V.4) — REQ-SEC18-003, REQ-SEC18-001; Dep: T2537. · Agente: `/sentinels` · **Linked PR:** _pendiente_
- [ ] T2546 [AUDIT] [GH:#30] B5 Inventario de datos personales y sensibles (cuenta, hogar, mascotas, historial clínico, archivos, cuotas), cifrado en tránsito/reposo (configuración), consentimiento, política y cookies — REQ-SEC18-005; Dep: T2503. · Agente: `/rama` · **Linked PR:** _pendiente_
- [ ] T2547 [TEST] [GH:#30] B5 Logs sin PII ni tokens (contraseñas, documentos, historial clínico) y exclusiones de plataforma; `redactSecrets` y serializador de petición — REQ-SEC18-005; Dep: T2546, T2513. · Agente: `/rama` · **Linked PR:** _pendiente_
- [ ] T2548 [TEST] [GH:#30] B5 Minimización de datos en respuestas de API (campos innecesarios) — REQ-SEC18-005; Dep: T2546. · Agente: `/rama` + `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2549 [TEST] [GH:#30] B6 Rate limiting en login, registro, recuperación, APIs y generación de escenas; fuerza bruta/credential stuffing — SOLO local — REQ-SEC18-006, EDGE-018-005; Dep: T2504, T2530. · Agente: `/sentinels` · **Linked PR:** _pendiente_
- [ ] T2550 [TEST] [GH:#30] B6 Uploads: MIME/magic bytes, extensión, tamaño, archivos maliciosos — SOLO local — REQ-SEC18-006; Dep: T2504, T2530. · Agente: `/sentinels` · **Linked PR:** _pendiente_
- [ ] T2551 [TEST] [GH:#30] B6 Carga y estrés controlados con `k6` (instalado, Q18-04) para punto de quiebre — SOLO local, puertos aislados, duración acotada; WAF/CDN como recomendación de consola — REQ-SEC18-006; Dep: T2549. · Agente: `/sentinels` · **Linked PR:** _pendiente_
- [ ] T2552 [TEST] [GH:#30] B7 XSS (sanitización, escape, CSP) y CSRF (`X-Argos-Request`, `SameSite`, origen) — REQ-SEC18-007; Dep: T2530. · Agente: `/trinity` + `/sentinels` · **Linked PR:** _pendiente_
- [ ] T2553 [TEST] [GH:#30] B7 Inyección: consultas parametrizadas (SQLi/NoSQLi) en repositorios PG/SQLite — REQ-SEC18-007; Dep: T2530. · Agente: `/trinity` · **Linked PR:** _pendiente_
- [ ] T2554 [AUDIT] [GH:#30] B7 Variables de entorno: segregación por ambiente, sin defaults inseguros ni secretos hardcodeados (`src/infrastructure/config/app-config.ts`) — REQ-SEC18-007; Dep: T2510. · Agente: `/trinity` · **Linked PR:** _pendiente_
- [ ] T2555 [AUDIT] [GH:#30] B8 Reporte `claude/audit-018-hallazgos.md`: CVSS (Crítica/Alta/Media/Baja), CWE, OWASP Top 10/ASVS/WSTG, evidencia sin valores secretos, recomendación — REQ-SEC18-009, REQ-SEC18-008, NFR-018-003; Dep: T2531..T2554. · Agente: `/trinity` · **Linked PR:** _pendiente_
- [ ] T2556 [AUDIT] [GH:#30] B8 Checklist ASVS L2 diligenciado (cumple / excepción justificada) — REQ-SEC18-009, SC-018-005, NFR-018-003; Dep: T2555. · Agente: `/trinity` + `/seraph` · **Linked PR:** _pendiente_
- [ ] T2557 [HUM] [GH:#30] B8 Issues individuales para cada hallazgo Crítico/Alto (solo si existen y Neo autoriza `gh issue create`) — REQ-SEC18-009; Dep: T2555. · Agente: `/morpheus` + Neo · **Linked PR:** _pendiente_
- [ ] T2558 [TEST] [GH:#30] B9 Pruebas rojas de cada hallazgo Crítico/Alto/Medio (specs en `tests/security/`) — REQ-SEC18-009; Dep: T2555. · Agente: `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2559 [IMPL] [GH:#30] B9 Remediación directa de Críticos/Altos (pre-autorizada; `/merovingian` si toca dependencias; Caso B si exige contrato; parada si exige enmienda) — NFR-018-001, EDGE-018-002, SC-018-004; Dep: T2558. · Agente: `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2560 [IMPL] [GH:#30] B9 Remediación directa de Medios (pre-autorizada) — NFR-018-001; Dep: T2558. · Agente: `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2561 [TEST] [GH:#30] B9 Re-test de todos los hallazgos corregidos y `[LOCAL]` (`tsc`, `vitest` dirigido) — SC-018-004, EDGE-018-003; Dep: T2559, T2560. · Agente: `/sentinels` + `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2562 [GOV] [GH:#30] Gates de etapa 1 del bloque B: `tsc`, `vitest` dirigido, `verify-oracles.sh`, `verify-traceability.sh --feature 018` — SC-018-004; Dep: T2561. · Agente: `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2563 [GOV] [GH:#30] Validación en disco del bloque B (acta `claude/oracle-018-bloqueB-*.md`): 0 Críticos/Altos abiertos, Medios con re-test; Bajos y consola solo documentados — NFR-018-001; Dep: T2562. · Agente: `/oracle` · **Linked PR:** _pendiente_

## Bloque C `[GH:#30]` — Cobertura global de ramas ≥ 95 % (alcance adicional del inbox)

> Línea base: ramas 92,34 % (8549/9258) en `src/domain/**` + `src/application/**` (Q18-02 = A, RESUELTA: sin enmienda constitucional). Herramienta: `vitest run --coverage` (`@vitest/coverage-v8`). Sin excluir código funcional ni relajar aserciones.

- [ ] T2580 [AUDIT] [GH:#30] Medición base con `npx vitest run --coverage`; ranking de archivos por ramas sin cubrir; plan de pruebas por módulo — REQ-COV18-001; Dep: T2563, T2504. · Agente: `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2581 [TEST] [GH:#30] Pruebas de ramas en `src/domain/**` (solo especificaciones, producción intacta salvo hallazgo) — REQ-COV18-001, REQ-COV18-003; Dep: T2580. · Agente: `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2582 [TEST] [GH:#30] Pruebas de ramas en `src/application/use-cases/**` (primera mitad del ranking) — REQ-COV18-001; Dep: T2580. · Agente: `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2583 [TEST] [GH:#30] Pruebas de ramas en `src/application/**` restante (segunda mitad del ranking) — REQ-COV18-001; Dep: T2582. · Agente: `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2584 [LOCAL] [GH:#30] `[LOCAL]` de C (gates de etapa 1, CLAUDE.md §7.1): `npx tsc --noEmit`, `vitest` dirigido a lo añadido, `bash scripts/verify-oracles.sh` (cero oráculos débiles), `bash scripts/verify-traceability.sh --feature 018` — REQ-COV18-003; Dep: T2581, T2583. · Agente: `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2585 [IMPL] [GH:#30] **Se ejecuta DESPUÉS de T2586 (orden de ejecución T2584 → T2586 → T2585 → T2587).** Subir el umbral `branches` de `vite.config.ts` a 95 (local y CI) retirando la dispensa 90/92, solo con la medición de T2586 ≥ 95 % (Q18-05 = A, RESUELTA) — REQ-COV18-002; Dep: T2586. · Agente: `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2586 [AUDIT] [GH:#30] Medición final con `npx vitest run --coverage` (una corrida de cierre del bloque C; ramas ≥ 95 %) — SC-018-006; Dep: T2584. · Agente: `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2587 [GOV] [GH:#30] Gates de etapa 1 del bloque C (`npx tsc --noEmit`, `vitest` dirigido, `bash scripts/verify-oracles.sh`, `bash scripts/verify-traceability.sh --feature 018`) y validación en disco (acta `claude/oracle-018-bloqueC-*.md`) — SC-018-006; Dep: T2585. · Agente: `/keymaker` + `/oracle` · **Linked PR:** _pendiente_

## Cierre de feature `[GH:#98]` `[GH:#30]` (todos)

- [ ] T2590 [IMPL] Versión `0.18.0` en `package.json` (fuente única) y oráculos de conteo si cambia el catálogo; Dep: T2563, T2587, T2522. · Agente: `/keymaker` · **Linked PR:** _pendiente_
- [ ] T2591 [GOV] `npm run test:gate` completo UNA SOLA VEZ (cierre; `SDD_STRICT_EVIDENCE=1`), `verify-traceability --feature 018` estricta y `verify-ci-ready` — SC-018-007; Dep: T2590. · Agente: `/keymaker` · **Linked PR:** _pendiente_
- [x] T2592 [GOV] Validación estructural única de spec/plan/tasks 018 (se despacha ANTES de A; T2500 depende de ella) — NFR-018-002; Dep: —. · Agente: `/mouse` · **Linked PR:** _pendiente_
- [ ] T2593 [GOV] Auditoría final en disco del cierre (etapa 2, una sola vez) — SC-018-007; Dep: T2591. · Agente: `/oracle` · **Linked PR:** _pendiente_
- [ ] T2594 [AUDIT] Reporte final para Neo: Bajos, ajustes de consola GCP/Cloudflare (WAF, regla de origen, rate limit de borde, TLS mínimo, HSTS), riesgos residuales (límites ×2 por `max_instance_count = 2`) y la deuda `DEUDA-018-CLAMAV-UPLOADS` (Q18-03 = Diferir; riesgo residual y criterio de activación futura, ver `claude/deuda-018-clamav-uploads.md`) — SC-018-008; Dep: T2593. · Agente: `/oracle` + `/trinity` · **Linked PR:** _pendiente_
- [ ] T2595 [HUM] [GH:#98] Neo: `terraform plan`/`apply`, carga de `TF_VAR_ORIGIN_VERIFY_SECRET` (Q18-01 = A, obligatorio) y de `TF_VAR_scene_quota_hmac_secret` (Q18-06 = B) en GitHub Secrets y regla Cloudflare antes del deploy, verificación en Logs Explorer y smoke test real (checklist de `quickstart.md`) — REQ-IAC18-008, SC-018-003; Dep: T2594. · Agente: Neo · **Linked PR:** _pendiente_
- [ ] T2596 [HUM] Neo autoriza el PR; `/morpheus` completa `Linked PR`; Neo ejecuta `git push` — Dep: T2593. · Agente: Neo + `/morpheus` · **Linked PR:** _pendiente_
- [ ] T2597 [HUM] Neo firma `APPROVED`/`LOCKED` y marca `[x]` — Dep: T2595, T2596. · Agente: Neo · **Linked PR:** _pendiente_
