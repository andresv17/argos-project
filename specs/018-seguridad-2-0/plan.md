# Implementation Plan: Seguridad 2.0 e Infraestructura de Producción Consolidada (Feature 018)

**Estado**: `LOCKED` (Firmado por Neo, Nivel 2, 2026-12-02 — T2500; Q18-01..06 resueltas; `/mouse` y `/oracle` PASS) · **Spec**: `spec.md` · **Rama**: `018-seguridad-2-0` (desde `origin/main`, la crea `/morpheus` localmente; sin `git push` de agentes) · **Input**: `claude/inbox-feature-018.md`
**Delta Fase 0 — pendiente re-firma Nivel 2** (2026-12-02, resoluciones 1–9 de Neo, Logos iter 128; el `LOCKED` previo no cubre el delta; T2505).
**Orden de bloques (mandato de Neo)**: `Fase 0 → A [GH:#98] → B [GH:#30] → C (cobertura ≥ 95 %) → Cierre`. Continuidad inmediata A→B→C sin esperar `terraform apply`, despliegues ni consola.

## Resumen técnico
Feature de **verificación, endurecimiento y cobertura**; sin capacidad nueva de dominio. La mayor parte de #98 ya está en el repositorio (ver spec, "Hallazgo de línea base"): el bloque A prueba la consistencia IaC↔código↔workflow y cierra brechas (principalmente `X-Origin-Verify` fail-open). El bloque B audita con metodología NIST 800-115, remedia Crítico/Alto/Medio con re-test (pre-autorizado) y documenta Bajos y consola. El bloque C sube la cobertura de ramas de 92,34 % a ≥ 95 % con la herramienta existente (Vitest + `@vitest/coverage-v8`, `vite.config.ts`, script `npm run test:coverage`).

## Verificación de la Constitución
| Principio | Cumplimiento |
|---|---|
| II Capas | Remediaciones en `infrastructure/http` y `application`; sin `node:`/reloj/entropía directa en `domain/`/`application/` |
| III Trazabilidad | Prefijos propios `IAC18|SEC18|COV18` + `NFR|EDGE|SC-018`; T2501 añade `--feature 018` a `verify-traceability.sh` y exige `contracts/` solo si la feature declara contratos (D-1 = A, precedente 013) |
| IV TDD y umbrales | Rojas antes de remediar; ramas ≥ 95 % (restaura el umbral constitucional; retira la dispensa 90/92); `test:gate` solo en T2591 |
| V Seguridad por defecto | Es el objeto de la feature; ninguna remediación relaja aserciones de `tests/security/` |
| VI Stack/Dependencias (Nivel 2) | Cero dependencias npm de producción nuevas; herramientas de auditoría ya instaladas (Q18-04 resuelta); devDependencies nuevas solo con Neo |
| Contratos | Sin editar 001..017 ni `src/generated/`; si un hallazgo exige contrato, uno propio `DRAFT 0.1.0` + Caso B |

## Decisiones de arquitectura (ADR)
- **ADR-018-01 — Prueba de deriva de IaC (REQ-IAC18-002).** Un spec vitest lee (solo texto, sin red) `src/infrastructure/config/app-config.ts`, `terraform/*.tf` y los workflows y verifica por tabla que cada secreto tenga recurso, IAM de `argos-run` y `--set-secrets`. Sin dependencias nuevas, en `tests/security/` o `tests/integration/`. No lee `claude/` (`verify-ci-ready.sh`).
- **ADR-018-02 — Validación Terraform solo local.** `terraform fmt -check -recursive` + `terraform init -backend=false` + `terraform validate`; prohibido `plan` con backend/credenciales y `apply`. `scripts/terraform-plan-guard.mjs` se reutiliza si aplica.
- **ADR-018-03 — `X-Origin-Verify` fail-closed (Q18-01 = A, RESUELTA por Neo 2026-12-02).** `src/infrastructure/config/app-config.ts` rechaza el arranque en producción sin `ARGOS_ORIGIN_VERIFY_SECRET`; `src/infrastructure/http/plugins/origin-verify.ts` conserva las exenciones (`/healthz`, `/readyz`, `/internal/maintenance`, `/internal/scene-worker`; lista real de `src/infrastructure/http/plugins/origin-verify.ts:13-17`). `deploy-argos.yml` deja de omitir el flag condicionalmente en producción y **aborta** si no hay versión del secreto (T2525/T2516). Delta F-03 (resolución 3): fail-closed también en `staging`; `development` y `test` opcional; prueba INV-11 en T2514. La versión de origen pasa a no condicional con bloque `moved` desde `[0]` (R3; T2526/T2516) sin default vacío. La carga del secreto en Secrets y la regla de Cloudflare quedan en el cierre `[HUM]` T2595a → T2595b (orden estricto).
- **ADR-018-04 — Auditoría reproducible por evidencia en disco.** Cada hallazgo `H18-NNN` se registra en `claude/audit-018-hallazgos.md` (severidad CVSS, CWE, OWASP/ASVS/WSTG, evidencia = archivo:línea o salida de comando sin valores secretos, remediación, re-test). Pruebas de explotación son specs vitest/playwright locales y permanentes (regresión).
- **ADR-018-05 — Pruebas activas solo local.** Puertos aislados, límite de duración, sin `pkill`; producción solo `curl -I`/`openssl s_client` (lectura pasiva).
- **ADR-018-06 — Cobertura (Q18-02 = A, Q18-05 = A; RESUELTAS).** Cobertura global ≥ 95 % sobre `src/domain/**` + `src/application/**`, sin enmienda; el umbral `branches` de `vite.config.ts` pasa a 95 en T2585 solo al final del bloque C, cuando la medición lo permite. Delta (M18-15/16): `branches: 95` directo; `v8 ignore` prohibido salvo lista explícita archivo:línea + motivo en el acta de T2587, verificada por grep; en `vite.config.ts` solo cambia la línea del umbral (T2585), nunca `coverage.include`/`exclude` (parada).

## Estructura del trabajo
| Bloque | Gate | Agente de ejecución |
|---|---|---|
| Fase 0 (T2500..T2505) | gates estratégicos antes de codear | `/morpheus` (convoca), `/trinity`, `/merovingian`, `/rama`, `/lock`, `/mifune`, `/keymaker`, `/link` |
| A `[GH:#98]` (T2510..T2526) | etapa 1 | `/link` (TF/CI/Secret Manager), `/keymaker` (código/tests), `/trinity` (origin-verify), `/oracle` |
| B `[GH:#30]` (T2530..T2569) | etapa 1 | `/trinity`, `/seraph`, `/sentinels`, `/rama`, `/keymaker` (remediación), `/oracle` |
| C (T2580..T2587; T2583 y T2584 retiradas) | etapa 1 | `/keymaker`, `/oracle` |
| Cierre (T2589..T2597; T2595a/T2595b) | etapa 2 (`test:gate` único) | `/keymaker`, `/mouse`, `/oracle`, `/morpheus`, Neo `[HUM]` |

## Gates estratégicos de Fase 0 (convoca `/morpheus`, no el Architect)
**Delta (resolución 4 de Neo):** `/trinity`, `/merovingian`, `/rama`, `/lock` y `/mifune` son un **gate único en Fase 0** (T2501..T2504), ya ejecutado antes de codear; no se repiten por bloque. Excepción acotada: `/rama` revalida solo H-01..H-10 al cierre de B5 (T2569).
| Agente | Tarea | Alcance |
|---|---|---|
| `/trinity` | T2501 | matriz de amenazas, fail-closed de `X-Origin-Verify` (INV-1..12), plan de pruebas de tokens/cookies/SSO; fija la lista cerrada de IDs solo-proceso (NFR-018-002) |
| `/merovingian` | T2502 | causa-efecto de Terraform (`prevent_destroy`, IAM, `moved`, R1..R7) y de dependencias |
| `/rama` | T2503 | baseline de privacidad y logs (acta `claude/rama-018-baseline-2026-12-02.md`); el inventario de datos personales se ejecuta en B5 (T2546); la baseline de cobertura pasa a T2580 |
| `/lock`, `/mifune` | T2504 | casos límite (EDGE-018-007..015) y anti-sobreingeniería (podas M18-01..18); gate único previo, no por bloque |
- **ADR-018-07 — Versión del secreto de cuota por Terraform (Q18-06 = B, RESUELTA por Neo 2026-12-02).** `variables.tf` declara `scene_quota_hmac_secret` (sensible), `secret_manager.tf` añade `google_secret_manager_secret_version` (con `count` condicional como el secreto de origen) e `infraestructura.yml` inyecta `TF_VAR_scene_quota_hmac_secret` desde GitHub Secrets; se elimina la instrucción de carga manual con `gcloud`. Sin tarea nueva: se prueba en T2512 y se implementa en T2516. Rotación solo por fuga (runbook REQ-PG-016).
- **ADR-018-08 — ClamAV diferido (Q18-03 = Diferir, RESUELTA).** Sin ClamAV real en producción; control vigente: validación determinista MIME/magic bytes. Deuda `DEUDA-018-CLAMAV-UPLOADS` en `claude/deuda-018-clamav-uploads.md`, reportada en T2594.
- **ADR-018-09 — Retención y IP en logs (resolución 7 de Neo, delta).** `terraform/logging.tf` declara `google_logging_project_bucket_config` de `_Default` con retención explícita de 30 días (implementa T2516, prueba T2513; `retentionDays` actual verificado en T2595a). La IP en `run.googleapis.com/requests` se acepta y documenta (Ley 1581/2012, 30 días, IAM restringido) sin duplicarla en logs de aplicación.
- **ADR-018-10 — Orden de activación (R2/R4, delta).** (1) huella SHA-256 del secreto de cuota fuera de banda; (2) cargar secretos y `terraform apply` que crea la versión de origen (T2595a); (3) regla `X-Origin-Verify` en Cloudflare, deploy sin tráfico con aborto si falta la versión, smoke bidireccional (con cabecera, sin cabecera, `/healthz`, `/readyz`) y rollback `gcloud run services update-traffic` (T2595b). Runbook solo en `quickstart.md`; `terraform/README.md` solo documenta variables (M18-08).

- **ADR-018-11 — Decisiones del Bloque B (Neo, iter 132; parte de la firma, sin nuevo APPROVED/LOCKED).** (1) scrypt N = 2^15 con rehash-on-login, sin enmienda constitucional (Constitución L338; hashes N = 16384 verifican y se recalculan al login). (2) T436 (terraform-root): enmienda aprobada (opción a), solo `terraform/tests/` con `*.tftest.hcl`; siguen prohibidos `modules/`, `locals.tf` y bloques `module`/`locals`. (3) T2546 y T2548 a `/rama` + `/keymaker`, cierre antes del cierre del Bloque B; «Tipis» = `/api/pets/{id}` + cobertura hogar/microchip/co-propiedad de `t2536`/`idor`. (4) H-018-T2545-01: 403 `ERR-ACC-FORBIDDEN` en hogar ajeno, 404 si inexistente. (5) Residuales aceptados registrados en T2594 (H-018-B6-01b, CORP ZAP 90004, `DEUDA-018-DEVDEPS-SCA`, residuales de `/sentinels` a–d, IP en logs de Cloud Run con 30 d). (6) T2595b añade `ARGOS_TRUST_PROXY_HOPS` y HSTS en Cloudflare.
