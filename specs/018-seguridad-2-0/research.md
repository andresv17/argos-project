# Research: Seguridad 2.0 (Feature 018)

**Estado**: `DRAFT` · **Delta Fase 0 — pendiente re-firma Nivel 2** (2026-12-02) · Fecha de verificación: 2026-12-02. Q18-04 RESUELTA por Neo (2026-12-02): herramientas instaladas por Neo; el crew las usa directamente.

## Herramientas locales (`command -v` + `--version`)

| Herramienta | Estado | Uso en 018 | Si falta: instalación sugerida (la ejecuta Neo) |
|---|---|---|---|
| semgrep | DISPONIBLE 1.186.0 (`/opt/homebrew/bin`) | SAST (T2531); reglas propias en `tests/security/sast-rules/` | — |
| npm / node | 10.9.9 / v22.23.4 | `npm audit` (requiere red), `npm ls` | — |
| terraform | DISPONIBLE v1.17.2 (`~/.local/bin`) | `fmt -check`, `init -backend=false`, `validate` | — |
| vitest + coverage-v8 | DISPONIBLE (vitest 2.1.9, `@vitest/coverage-v8` 2.1.9) | línea base y umbral de ramas | — |
| playwright | DISPONIBLE en `node_modules` (1.65.0); no global | e2e de cabeceras/uploads locales | navegadores: `npx playwright install` si faltan |
| gh, docker, openssl, curl | DISPONIBLES | issues, build local de imagen, TLS/cabeceras pasivas | — |
| gitleaks | DISPONIBLE 8.30.1 (Q18-04) | historial Git completo (T2533) | — |
| trufflehog | DISPONIBLE 3.100.1 (Q18-04) | historial Git, secretos verificados (T2533) | — |
| checkov / trivy | DISPONIBLES checkov 3.4.12, trivy 0.76.2 (Q18-04) | SAST de Terraform, imagen y SCA (T2534) | — |
| OWASP ZAP | DISPONIBLE vía Docker `ghcr.io/zaproxy/zaproxy:stable` (Q18-04) | DAST local con puertos aislados (T2535) | — |
| k6 | DISPONIBLE 2.4.0 (Q18-04) | carga local controlada (T2551) | — |
| osv-scanner / knip | DISPONIBLES osv-scanner 2.7.1, knip 6.50.0 (Q18-04) | SCA alterno (T2532), dependencias sin uso (T2532) | — |

Complementos (siempre disponibles): `node scripts/scan-secrets.mjs repo` (solo archivos versionados; **no** recorre historial → T2533 usa gitleaks/trufflehog sobre el historial y, como complemento, `scan-secrets.mjs` por commit con `git archive`/`git show`), `terraform validate`, `semgrep --config tests/security/sast-rules`, vitest y playwright locales.

## Pruebas adicionales recomendadas ANTES de implementar
1. Baseline de cobertura por módulo (`vitest run --coverage` + `coverage/coverage-summary.json`): ramas 92,34 %; listar los 30 archivos con más ramas sin cubrir (T2580; M18-03/12, ya no en T2503).
2. Escaneo de historial Git por secretos (T2533), con parada si hay un hallazgo real.
3. Inventario de secretos/variables TF↔app↔workflow (T2510).
4. `terraform fmt -check -recursive` y `validate` como línea base (T2511).
5. Inventario de rutas públicas desde el registro central de rutas (T2539).
6. Test pasivo de cabeceras locales (`curl -I` contra la API local) y, tras Neo, pasivo en `https://tipi.pet` (T2541).
7. `npm audit --omit=dev` (T2532).

## Inventario IaC (se rellena en T2510)
Columnas: variable/secreto · `app-config.ts` · `terraform/secret_manager.tf` · `iam.tf` · `deploy-argos.yml` · `infraestructura.yml` · obligatorio/opcional. Nota BAJA-1: `infraestructura.yml:117` YA aborta si `TF_VAR_ORIGIN_VERIFY_SECRET` está vacío; la brecha fail-open está en `app-config.ts:103,575`, `app.ts:98-99` y `deploy-argos.yml:211-221` (T2516 no debe duplicar el pipeline de IaC). Cierre Q18-06 = B: la versión de `ARGOS_SCENE_QUOTA_HMAC_SECRET` pasa a `TF_VAR` (T2512/T2516). Semilla verificada: `PHONE_HMAC_KEY` (opcional por flag), `ARGOS_ORIGIN_VERIFY_SECRET` (opcional), `ARGOS_SCENE_QUOTA_HMAC_SECRET` (obligatorio en deploy), `DATABASE_URL`, `ARGOS_AUDIT_HMAC_SECRET`, `ARGOS_SHARE_IP_HMAC_SECRET`, `GOOGLE_OAUTH_CLIENT_SECRET`, `ARGOS_ADMIN_EMAILS`, `GEMINI_API_KEY`.

## Delta Fase 0 (pendiente re-firma Nivel 2)
- **Staging (F-03, INV-11)**: decisión de Neo = `ARGOS_ORIGIN_VERIFY_SECRET` fail-closed en `production` y `staging`; opcional en `development` y `test`. Sin excepción para staging. Prueba en T2514.
- **Retención/IP (H-04/H-05)**: `_Default` con retención explícita de 30 días vía Terraform (`logging.tf`, T2516); `retentionDays` actual se verifica en T2595a (`gcloud logging buckets describe _Default --location=global --project=<p>`). La IP en `run.googleapis.com/requests` se acepta y documenta: Ley 1581/2012, 30 días, IAM restringido; no se duplica en logs de aplicación.
- **R2**: la versión del secreto de cuota cargada a mano no puede leerse de vuelta por Terraform; la huella SHA-256 se compara fuera de banda antes de T2595a.
- **Uso mínimo de herramientas (M18-11)**: historial Git `gitleaks` primero y `trufflehog` solo si hay candidatos; IaC `checkov` para Terraform y `trivy` solo Dockerfile/imagen/SCA; SCA `npm audit --omit=dev` primario y `osv-scanner` alterno; DAST una sola corrida ZAP local.
- **Riesgos residuales declarados en T2594 (T2589)**: límites ×2 por `max_instance_count = 2`, sobreconteo por `refund` (EDGE-009-042), ausencia de secreto dual en rotación, dependencia de consola de Cloudflare.

## Decisiones del Bloque B (Neo, iter 132; parte de la firma)
- **scrypt**: N = 2^15 con rehash-on-login; no requiere enmienda constitucional (Constitución L338). Hashes antiguos N = 16384 siguen verificando y se recalculan al iniciar sesión.
- **T436 (terraform-root)**: enmienda aprobada por Neo (opción a): se permite únicamente `terraform/tests/` con `*.tftest.hcl` (introducido en a79a6be, T2526); siguen prohibidos `modules/`, `locals.tf` y bloques `module`/`locals`.
- **Residuales aceptados** (reporte T2594): H-018-B6-01b (riesgo de spec 001 L280 mitigado por `LoginIpRateLimiter`), CORP ZAP 90004 (evita romper T1228 y SC-005-041), dependencias dev diferidas a `DEUDA-018-DEVDEPS-SCA`, residuales `/sentinels` (a)–(d), IP en logs de Cloud Run con retención 30 d (`logging.tf:128-135`).
- **H-018-T2545-01**: 403 `ERR-ACC-FORBIDDEN` en hogar ajeno, 404 si inexistente (REQ-HOUSE2-003/REQ-OWN12-007).
