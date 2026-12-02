# /link — Feature 018 · T2510 (inventario) y T2511 (línea base)

- Fecha: 2026-12-02 · Agente: /link (haiku) · Rama: 018-seguridad-2-0
- Alcance: solo lectura sobre `terraform/`, `src/`, `.github/`, `specs/`. Escritura únicamente en `claude/`. Sin `terraform plan/apply`, sin credenciales, sin valores de secretos (solo nombres), sin commit, sin push, sin tocar `tasks.md`.
- Referencias: T2510 (REQ-IAC18-001, Dep T2502); T2511 (REQ-IAC18-006, REQ-IAC18-003, Dep T2510).

## 1. T2511 — Línea base

| Comando | Resultado |
|---|---|
| `terraform fmt -check -recursive` (en `terraform/`) | rc=0, sin salida (formato limpio) |
| `terraform init -backend=false` (en copia limpia de `*.tf`) | rc=0, "Terraform has been successfully initialized" |
| `terraform validate` (en copia limpia de `*.tf`) | rc=0, "Success! The configuration is valid." |
| `node scripts/scan-secrets.mjs repo` | rc=0, "0 hallazgos" |

Notas de la línea base:
- Ejecutar `init -backend=false` directamente en `terraform/` FALLA (rc=1): `storage.NewClient() failed ... could not find default credentials`. Causa: `terraform/.terraform/terraform.tfstate` local (fechado 2026-11-24) apunta al backend GCS y `init` intenta leerlo. Ese `validate` previo sobre la caché no es válido como baseline; se descarta.
- Por ello la baseline se ejecutó en una copia limpia de los `*.tf` en `/private/tmp/claude-501/-Users-andresvalejo-Documents-Tecnica-Proyecto-Argos/ab27f6f2-048e-4265-9c8c-7cce682d6f3d/scratchpad/tf-clean`. Salidas completas: `scratchpad/link-init-clean.txt`, `scratchpad/link-validate-clean.txt`, `scratchpad/link-fmt.txt`, `scratchpad/link-scan.txt`.
- Decisión pendiente (no tomada por /link): limpiar o reinicializar `terraform/.terraform/` local es una acción sobre estado local; se deja a Morpheus/Neo. `git status -- terraform .github` sin cambios por este trabajo.

## 2. T2510 — Inventario de secretos y variables (solo nombres)

Fuentes: `src/infrastructure/config/app-config.ts`, `src/infrastructure/config/share-config.ts`, `src/infrastructure/config/emergency-config.ts`, `terraform/secret_manager.tf`, `terraform/iam.tf`, `terraform/variables.tf`, `terraform/cloud_run.tf`, `.github/workflows/deploy-argos.yml`, `.github/workflows/infraestructura.yml`.

### 2.1 Secretos (matriz)

Columnas: secreto · lectura en app · recurso TF (`secret_manager.tf`) · IAM `argos-run` (`iam.tf`) · inyección en `deploy-argos.yml` (`--set-secrets`) · entrada en `infraestructura.yml` · obligatorio/opcional.

| Secreto (nombre Secret Manager) | App (env var) | Recurso TF | IAM run | deploy-argos | infraestructura.yml | Estado |
|---|---|---|---|---|---|---|
| argos-database-url | `DATABASE_URL` (app-config.ts:20) | secret + version | sí | sí (`--set-secrets`) | `TF_VAR_database_url` (l.104), `secrets.TF_VAR_database_url` | Obligatorio |
| argos-audit-hmac-secret | `ARGOS_AUDIT_HMAC_SECRET` (app-config.ts:12) | secret + version | sí | sí | `TF_VAR_audit_hmac_secret` (l.105) | Obligatorio |
| argos-share-ip-hmac-secret | `ARGOS_SHARE_IP_HMAC_SECRET` (leído en share-config.ts, no en app-config) | secret + version | sí | sí | `TF_VAR_share_ip_hmac_secret` (l.106) | Obligatorio |
| argos-google-oauth-client-secret | `GOOGLE_OAUTH_CLIENT_SECRET` (app-config.ts:356) | secret (sin version) | sí | sí | no | Obligatorio (OAuth) |
| argos-admin-emails | `ARGOS_ADMIN_EMAILS` (app-config.ts:389) | secret (sin version) | sí | sí | no | Obligatorio (no es secreto puro; ver 3.4) |
| argos-gemini-api-key | `GEMINI_API_KEY` (app-config.ts:313) | secret (sin version) | sí | condicional (`GEMINI_SECRET_FLAG`, deploy-argos.yml:185-192) | no | Opcional en deploy |
| argos-phone-hmac-key | `PHONE_HMAC_KEY` (emergency-config.ts, use-case-support.ts) | secret + version | sí | condicional (`PHONE_SECRET_FLAG`, l.199-206) | `TF_VAR_phone_hmac_key` (l.107) | Opcional por flag |
| argos-origin-verify-secret | `ARGOS_ORIGIN_VERIFY_SECRET` (app-config.ts:103, 381) | secret + version | sí | condicional (`ORIGIN_VERIFY_SECRET_FLAG`, l.212-220) | `TF_VAR_origin_verify_secret` (l.108); abort si vacío (l.117) | Opcional por flag (**fail-open**, ver 3.1) |
| argos-scene-quota-hmac-secret | `ARGOS_SCENE_QUOTA_HMAC_SECRET` (app-config.ts:380) | secret SÍ (secret_manager.tf:242), **sin version** | sí (iam.tf:241) | sí (obligatorio, l.178 `latest_version`; l.307) | **no** | Obligatorio en deploy (**hueco TF**, ver 3.2) |

### 2.2 Variables Terraform y CI (nombres)

- `terraform/variables.tf`: `project_id`, `region`, `project_prefix`, `custom_domain`, `audit_hmac_secret`, `share_ip_hmac_secret`, `phone_hmac_key`, `origin_verify_secret`, `database_url`, `billing_account`, `budget_currency`, `budget_units`, `github_repository`, `google_oauth_client_id`, `google_oauth_redirect_uri`, `google_oauth_admin_redirect_uri`. **No existe** `scene_quota_hmac_secret` (ver 3.2).
- `infraestructura.yml`: `TF_VAR_*` (`project_id`, `region`, `custom_domain`, `billing_account`, `github_repository`, `google_oauth_client_id`, `google_oauth_redirect_uri`, `audit_hmac_secret`, `share_ip_hmac_secret`, `phone_hmac_key`, `origin_verify_secret`, `database_url`); `TF_VAR_ORIGIN_VERIFY_SECRET` (l.117, validación de vacío); `vars.TF_STATE_BUCKET`, `vars.GCP_WIF_PROVIDER`, `vars.GCP_TERRAFORM_SA`, `vars.GCP_TERRAFORM_PLAN_SA`, `vars.TF_VAR_*`; `secrets.TF_VAR_*` (secrets de repo con el mismo prefijo, l.104-108).
- `deploy-argos.yml`: `vars.GCP_WIF_PROVIDER`, `vars.GCP_DEPLOY_SA`, `vars.TF_VAR_project_id`, `vars.TF_VAR_region`, `vars.ARGOS_PUBLIC_BASE_URL` (l.263), `vars.ARGOS_TRUST_PROXY_HOPS` (l.265); `secrets.DATABASE_URL_DIRECT` (l.133), `secrets.GOOGLE_OAUTH_CLIENT_ID` (l.267), `secrets.GOOGLE_OAUTH_REDIRECT_URI` (l.268).
- Claves en `--set-env-vars` (l.270-300, valores no transcritos): `ARGOS_SCENE_DRIVER`, `ARGOS_SHARE_PETS_CREATE_ENABLED`, `IMAGE`, `OIDC_AUDIENCE`, `PUBLIC_BASE_URL`, `TAG`, `TRUST_PROXY_HOPS`. Según la bitácora de 017 (`claude/log-link.md`), algunos valores son literales en el workflow (no `vars.*`).
- Claves en `--set-secrets` (l.307): `DATABASE_URL`, `ARGOS_AUDIT_HMAC_SECRET`, `ARGOS_SHARE_IP_HMAC_SECRET`, `GOOGLE_OAUTH_CLIENT_SECRET`, `ARGOS_ADMIN_EMAILS`, `ARGOS_SCENE_QUOTA_HMAC_SECRET`, más los flags condicionales `GEMINI_API_KEY`, `PHONE_HMAC_KEY`, `ARGOS_ORIGIN_VERIFY_SECRET`.
- Otros workflows con `secrets.`: `code-quality.yml`, `auto-pr.yml`, `vacuum-argos.yml` (no inventariados en detalle; fuera del alcance de T2510 salvo que se pida).

### 2.3 Lista de huecos (entrada para T2512, T2516, T2517)

1. **Origin-verify fail-open (ALTA, Trinity F-01/F-02):** el secreto es opcional por flag en deploy (`deploy-argos.yml:212-220`), la app lo lee como opcional (`app-config.ts:103`, `app.ts`, `origin-verify.ts`). `infraestructura.yml:117` aborta si `TF_VAR_ORIGIN_VERIFY_SECRET` está vacío, pero la brecha permanece en app y deploy. Corresponde a T2516/T2512 y a la tarea de rollout de `lock`.
2. **Versión de `argos-scene-quota-hmac-secret` sin gestionar por Terraform (Q18-06 = B):** existe el recurso `secret` (`secret_manager.tf:242`) y el IAM (`iam.tf:133`, `iam.tf:241`), pero no hay `google_secret_manager_secret_version`, ni variable `scene_quota_hmac_secret` en `variables.tf`, ni `TF_VAR_` en `infraestructura.yml`. `deploy-argos.yml:178` resuelve la versión con `latest_version`. Corresponde a T2512/T2516.
3. **Secretos sin version en TF:** `google_oauth_client_secret`, `admin_emails`, `gemini_api_key`, `scene_quota_hmac_secret` (y no se valida la existencia de versión antes del deploy). Ver `cloud_run.tf:20-22` (comentario: el despliegue falla sin versión). Revisar en T2516.
4. **Lectura de `ARGOS_SHARE_IP_HMAC_SECRET` fuera de `app-config.ts`:** T2512 dice "cada secreto de `app-config.ts`"; este secreto se lee en `share-config.ts`. Ajustar el alcance de la prueba de deriva (T2512) para cubrir todos los `config/*.ts`.
5. **`ARGOS_ADMIN_EMAILS` tratado como secreto:** se inyecta vía Secret Manager (`iam.tf:233`, `--set-secrets`); confirmar con Neo si es secreto o configuración (decisión de clasificación, no de /link).
6. **Variables de entorno literales en `--set-env-vars`:** `ARGOS_SCENE_DRIVER` y otras claves de la lista 2.2 pueden tener valores literales en el workflow (bitácora 017 lo confirma para `deploy-argos.yml:302`). Revisar en T2513/T2516 que no haya datos sensibles en claro.
7. **Dos sitios para el mismo nombre:** `PHONE_HMAC_KEY` y `ARGOS_ORIGIN_VERIFY_SECRET` aparecen en `TF_VAR_` y en flags condicionales; la divergencia entre la rama condicional y el recurso TF es el origen del fail-open (punto 1).

### 2.4 Lo que NO se verificó (por alcance)

- No se leyeron valores de secretos ni de `.env`; no se consultó GitHub ni GCP.
- No se verificó `sensitive = true` en `variables.tf` (queda para T2512/T2513).
- No se abrió `terraform/.terraform/terraform.tfstate` (estado local; no se requiere para el inventario).

## 3. Riesgos resumidos para Morpheus

- Baseline IaC: `fmt` OK, `validate` OK en copia limpia, `scan-secrets` 0 hallazgos. El directorio `terraform/` original no puede inicializarse sin credenciales por el `.terraform` local previo; no bloquea la baseline pero conviene documentarlo en T2511.
- Huecos de IaC: ver 2.3 (1 y 2 son las brechas que bloquean T2516).

## 4. Archivos

- Este informe: `claude/link-018-inventario-2026-12-02.md`
- Bitácora: `claude/log-link.md`
- Bus: `claude/registro-proceso-argos.md`
- Salidas: `/private/tmp/claude-501/-Users-andresvalejo-Documents-Tecnica-Proyecto-Argos/ab27f6f2-048e-4265-9c8c-7cce682d6f3d/scratchpad/link-fmt.txt`, `.../link-init-clean.txt`, `.../link-validate-clean.txt`, `.../link-scan.txt`
