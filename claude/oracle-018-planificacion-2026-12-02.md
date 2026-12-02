# Acta /oracle — Auditoría del paquete de planificación Feature 018 (2026-12-02)

Alcance: `claude/inbox-feature-018.md`, `specs/018-seguridad-2-0/{spec,plan,tasks,research,quickstart}.md`, `CLAUDE.md`, estado real de `terraform/`, `.github/workflows/`, `src/`, `vite.config.ts`, `coverage/coverage-summary.json`. Solo lectura; no se ejecutó `tsc` ni `test:gate`.

**Veredicto: CUMPLE CON ESCALADA** (0 CRIT, 0 ALTA, 1 MEDIA, 3 BAJA, varias INFO; 5 decisiones Q18-01..05 de Neo).

## 1. Cobertura del inbox
- #98: PHONE_HMAC_KEY, exclusiones de logs, SHARE_PETS, X-Origin-Verify, BASE_URL/TRUST_PROXY, higiene 012-017: cubiertos (REQ-IAC18-001..009; T2510..T2522). Criterios de aceptación humanos (plan aprobado, Logs Explorer, smoke) en T2519/T2595 `[HUM]`. CUMPLE.
- #30: RBAC (T2536..T2538, T2545), superficies públicas (T2539..T2541), tokens/sesiones/secretos/RLS (T2533, T2542..T2545), privacidad (T2546..T2548), DDoS/abuso/uploads/WAF (T2549..T2551, T2594), XSS/CSRF/inyección/env/debug/SCA (T2552..T2554, T2532), marcos OWASP Top 10/ASVS/WSTG/CWE/NIST (T2530, T2555, T2556), entregables (T2555..T2557, T2561). CUMPLE; no se hallaron ítems del inbox sin tarea.
- Cobertura ≥ 95 % (bloque C) y exclusión de la 020 (spec "Fuera de alcance"): CUMPLE.

## 2. Orden #98 → #30
`T2530` depende de `T2521` (cierre A); ninguna tarea de A o B depende de `terraform apply`; `T2595` (apply/Cloudflare, `[HUM]`) está al final, tras `T2594`. T2592 (`/mouse`) se despacha antes de A y T2500 depende de ella: coherente. CUMPLE.

## 3. Pre-autorizaciones
Tabla de política en spec.md (líneas ~37-47) y banner en tasks.md (línea 7-8): remediación Crit/Alto/Medio con re-test, Bajos y consola al reporte T2594, pruebas activas solo local, producción solo pasiva (`curl -I`/TLS), paradas únicas (secreto expuesto, enmienda constitucional, apply/consola/push). Reflejado. Ver INFO-2 sobre herramientas.

## 4. Cobertura y exclusión de 020
Criterio ≥ 95 % ramas explícito (REQ-COV18-001/002, SC-018-006, T2585/T2586). 020 excluida explícitamente. CUMPLE.

## 5. Potestad Nivel 2 (§1)
`grep` de `[x]`/APPROVED/LOCKED en `specs/018-seguridad-2-0/`: todas las tareas `[ ]`; las únicas menciones de APPROVED/LOCKED son prohibiciones o tareas de Neo (T2597). Estado `DRAFT`. CUMPLE.

## 6. Afirmaciones del architect contra disco
- `PHONE_HMAC_KEY`: confirmado (`terraform/secret_manager.tf:173,217`, `iam.tf:257,265`, `variables.tf:53`, `deploy-argos.yml:196-206`).
- `ARGOS_ORIGIN_VERIFY_SECRET`: confirmado (`secret_manager.tf:197,227` con `count`, `iam.tf:149,273`, `deploy-argos.yml:211-221`, `infraestructura.yml:108,117`).
- `ARGOS_SCENE_QUOTA_HMAC_SECRET`: confirmado (`secret_manager.tf:242`, `iam.tf:133,241`, `deploy-argos.yml:178,307`).
- Exclusiones de logs: confirmadas (`terraform/logging.tf:54,63,80`, regex anclado `^https?://[^/]+/api/emergency/`).
- `ARGOS_SHARE_PETS_CREATE_ENABLED=true`: confirmado (`deploy-argos.yml:306`).
- Brecha fail-open REAL: `src/infrastructure/config/app-config.ts:103,575` (secreto opcional, `null` si falta), `src/infrastructure/http/app.ts:98-99` (guard solo si hay secreto), `deploy-argos.yml:211-221` (flag condicional). `origin-verify.ts:13-17` exenciones `/healthz`, `/readyz`, `/internal/maintenance`, `/internal/scene-worker` coinciden con T2514 (T2514 dice `/internal/*`; ver BAJA-3).
- `terraform/` y `.github/` sin cambios locales (`git status` limpio; el inbox #98 habla de cambios pendientes que ya no existen).

## 7. Cobertura
`vite.config.ts:84`: `thresholds: { lines: 95, branches: GITHUB_ACTIONS ? 90 : 92 }`; `include` `src/domain/**`, `src/application/**`, `exclude` `src/application/ports/**` (líneas 77-79). `coverage-summary.json`: ramas 92,34 % (8549/9258), líneas 98,25 %. Coincide con spec. Ramas faltantes para 95 %: 0,95×9258 = 8795,1 → 8796 − 8549 = 247 (spec dice ≈ 246; diferencia trivial, INFO).

## Hallazgos
- **MEDIA-1** — `specs/018-seguridad-2-0/spec.md` (tabla de línea base, fila `feature-012-limits.ts`), `REQ-IAC18-009` y `tasks.md:50` (T2517) afirman que `feature-012-limits.ts` "ya no existe en `src/`". FALSO: existe `src/domain/platform/feature-012-limits.ts` (147 líneas) y lo importan múltiples casos de uso (`src/application/use-cases/*`, `sharing/shared-access-limiter.ts` no) y `src/generated/v38..v41/errors/error-codes.ts`. T2517 ("confirmar que no existe") fallaría o se cerraría con evidencia falsa. Además, mover constantes de `domain/` a `app-config.ts` (infraestructura) violaría Constitución II (capas). Acción: corregir spec/T2517 (verificar ubicación real; decidir si el ítem del inbox se cierra como "no aplicable por capas" con justificación, decisión de Neo si se quiere reubicar).
- **BAJA-1** — spec línea base y plan describen el secreto de origen como "opcional" sin matizar que `infraestructura.yml:117` ya aborta si `TF_VAR_ORIGIN_VERIFY_SECRET` está vacío. La brecha fail-open está en app y en `deploy-argos.yml`, no en el pipeline de IaC. Precisar en research.md para que T2516 no duplique.
- **BAJA-2** — T2512 exige "versión del secreto de cuota en `infraestructura.yml`", pero `secret_manager.tf:~240` documenta que esa versión se carga a mano con `gcloud` y no existe `TF_VAR` en `variables.tf`/`infraestructura.yml` (grep sin coincidencias). La prueba de deriva no puede exigirlo tal cual; debe ser una decisión explícita (mantener manual y documentar, o añadir `TF_VAR`). Esto choca con el criterio de #98 "sin pasos manuales en la consola de GCP": se sugiere elevarlo a Q18 o resolverlo en T2510.
- **BAJA-3** — T2514 usa `/internal/*` pero el código exime solo `/internal/maintenance` y `/internal/scene-worker` (`origin-verify.ts:13-17`); precisar para no ampliar la exención.
- **INFO-1** — T2514 depende de T2500 (Q18-01): A no codifica hasta la firma de Neo. Coherente con el flujo de firma; no es una "parada" extra.
- **INFO-2** — Q18-04 (herramientas) se escala a Neo como Nivel 2; si el mandato de pre-autorización incluye instalar herramientas, la pregunta sobra. La spec ya prevé sustitutos locales, por lo que no bloquea.
- **INFO-3** — Ramas faltantes ≈ 247, no 246.
- **INFO-4** — `verify-traceability.sh` aún no soporta `--feature 018` (línea 57 lista hasta 017); T2501 lo cubre. T2512..T2520 invocan el gate antes de que exista solo si T2501 no se ejecuta primero: respetado por dependencias (T2514 depende de T2501; T2520 depende de todo).

## Decisiones de Neo (escaladas, no decididas)
- Q18-01: `ARGOS_ORIGIN_VERIFY_SECRET` obligatorio en producción (fail-closed); rollout exige cargar secreto y regla Cloudflare antes del deploy. Recomendación del architect: A.
- Q18-02: alcance de "cobertura global" (Constitución IV actual vs ampliar con infrastructure/presentation, lo que sería enmienda). Recomendación: A (alcance actual).
- Q18-03: ClamAV real (recomendación: diferir, riesgo residual documentado).
- Q18-04: instalación de herramientas (gitleaks, trufflehog, tfsec/checkov/trivy, ZAP, k6/autocannon, osv-scanner/knip).
- Q18-05: umbral CI 95 % desde el primer PR (tras T2585).
- Adicional por MEDIA-1/BAJA-2: destino de `feature-012-limits.ts` y política de la versión manual del secreto de cuota.

## Revalidación corta (2026-12-02, /oracle)
- MEDIA-1 CERRADO: `src/domain/platform/feature-012-limits.ts` existe (147 líneas); spec.md (fila línea base, REQ-IAC18-009) y tasks.md T2517 lo tratan como INFO sin mover (Constitución II).
- BAJA-1 CERRADO: research.md cita `infraestructura.yml:117` (aborta si falta `TF_VAR_origin_verify_secret`) y la brecha real en `app-config.ts:103,575`, `app.ts:98-99`, `deploy-argos.yml:211-221`; todas coinciden con disco.
- BAJA-2 CERRADO: T2512 condiciona la versión del secreto de cuota a Q18-06 (A/B); `secret_manager.tf` ~240 confirma la carga manual con `gcloud`.
- BAJA-3 CERRADO: T2514 lista exactamente `/healthz`, `/readyz`, `/internal/maintenance`, `/internal/scene-worker` (`origin-verify.ts:13-17` coincide).
- Q18-06 presente en spec.md:103, "DECISIÓN PENDIENTE DE NEO, no decidida".
- "246" ya no aparece en spec/plan/tasks/research/quickstart (solo en este acta como cita histórica de INFO-3).
- Estado: 68 tareas `[ ]`, ninguna `[x]`; spec/tasks `DRAFT`; sin APPROVED/LOCKED.
- Veredicto: CUMPLE CON ESCALADA (Q18-01..Q18-06 pendientes de Neo). Sin nuevas rondas por BAJA/INFO.
