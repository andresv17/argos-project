# Implementation Plan: Seguridad 2.0 e Infraestructura de Producción Consolidada (Feature 018)

**Estado**: `LOCKED` (Firmado por Neo, Nivel 2, 2026-12-02 — T2500; Q18-01..06 resueltas; `/mouse` y `/oracle` PASS) · **Spec**: `spec.md` · **Rama**: `018-seguridad-2-0` (desde `origin/main`, la crea `/morpheus` localmente; sin `git push` de agentes) · **Input**: `claude/inbox-feature-018.md`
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
- **ADR-018-03 — `X-Origin-Verify` fail-closed (Q18-01 = A, RESUELTA por Neo 2026-12-02).** `src/infrastructure/config/app-config.ts` rechaza el arranque en producción sin `ARGOS_ORIGIN_VERIFY_SECRET`; `src/infrastructure/http/plugins/origin-verify.ts` conserva las exenciones (`/healthz`, `/readyz`, `/internal/maintenance`, `/internal/scene-worker`; lista real de `src/infrastructure/http/plugins/origin-verify.ts:13-17`). `deploy-argos.yml` deja de omitir el flag condicionalmente en producción. La carga del secreto en Secrets/Cloudflare queda en el cierre `[HUM]` T2595.
- **ADR-018-04 — Auditoría reproducible por evidencia en disco.** Cada hallazgo `H18-NNN` se registra en `claude/audit-018-hallazgos.md` (severidad CVSS, CWE, OWASP/ASVS/WSTG, evidencia = archivo:línea o salida de comando sin valores secretos, remediación, re-test). Pruebas de explotación son specs vitest/playwright locales y permanentes (regresión).
- **ADR-018-05 — Pruebas activas solo local.** Puertos aislados, límite de duración, sin `pkill`; producción solo `curl -I`/`openssl s_client` (lectura pasiva).
- **ADR-018-06 — Cobertura (Q18-02 = A, Q18-05 = A; RESUELTAS).** Cobertura global ≥ 95 % sobre `src/domain/**` + `src/application/**`, sin enmienda; el umbral `branches` de `vite.config.ts` pasa a 95 en T2585 solo al final del bloque C, cuando la medición lo permite. Sin `v8 ignore` salvo ramas defensivas inalcanzables justificadas y listadas.

## Estructura del trabajo
| Bloque | Gate | Agente de ejecución |
|---|---|---|
| Fase 0 (T2500..T2504) | gates estratégicos antes de codear | `/morpheus` (convoca), `/trinity`, `/merovingian`, `/rama`, `/lock`, `/mifune`, `/keymaker`, `/link` |
| A `[GH:#98]` (T2510..T2522) | etapa 1 | `/link` (TF/CI/Secret Manager), `/keymaker` (código/tests), `/trinity` (origin-verify), `/oracle` |
| B `[GH:#30]` (T2530..T2563) | etapa 1 | `/trinity`, `/seraph`, `/sentinels`, `/rama`, `/keymaker` (remediación), `/oracle` |
| C (T2580..T2587) | etapa 1 | `/keymaker`, `/oracle` |
| Cierre (T2590..T2597) | etapa 2 (`test:gate` único) | `/keymaker`, `/mouse`, `/oracle`, `/morpheus`, Neo `[HUM]` |

## Gates estratégicos ANTES de codear (convoca `/morpheus`, no el Architect)
| Agente | Cuándo | Por qué |
|---|---|---|
| `/trinity` (T2501) | antes de A (origin-verify) y de B (endpoints/auth/tokens) | define la matriz de amenazas, el fail-closed de `X-Origin-Verify` y el plan de pruebas de tokens/cookies/SSO |
| `/merovingian` (T2502) | antes de A y de remediar SCA | efecto causa-raíz de cambios en Terraform (`prevent_destroy`, IAM) y de actualizar/eliminar dependencias |
| `/rama` (T2503) | antes de B5 | inventario de datos personales (Ley 1581/2012), retención y PII en logs/exclusiones |
| `/lock` (T2504) | antes de B6 | casos límite de rate limit, uploads y orden de rollout del secreto de origen |
| `/mifune` (T2504) | antes de C | anti-sobreingeniería: no inflar pruebas ni excluir código para llegar al 95 % |
- **ADR-018-07 — Versión del secreto de cuota por Terraform (Q18-06 = B, RESUELTA por Neo 2026-12-02).** `variables.tf` declara `scene_quota_hmac_secret` (sensible), `secret_manager.tf` añade `google_secret_manager_secret_version` (con `count` condicional como el secreto de origen) e `infraestructura.yml` inyecta `TF_VAR_scene_quota_hmac_secret` desde GitHub Secrets; se elimina la instrucción de carga manual con `gcloud`. Sin tarea nueva: se prueba en T2512 y se implementa en T2516. Rotación solo por fuga (runbook REQ-PG-016).
- **ADR-018-08 — ClamAV diferido (Q18-03 = Diferir, RESUELTA).** Sin ClamAV real en producción; control vigente: validación determinista MIME/magic bytes. Deuda `DEUDA-018-CLAMAV-UPLOADS` en `claude/deuda-018-clamav-uploads.md`, reportada en T2594.
