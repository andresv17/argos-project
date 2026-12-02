# Quickstart: Feature 018 (Seguridad 2.0)

**Estado**: `DRAFT`. Todo lo local lo ejecuta el crew; lo marcado `[HUM]` solo Neo.

## Validación local de IaC (sin apply)
```bash
cd terraform && terraform fmt -check -recursive && terraform init -backend=false -input=false && terraform validate
node scripts/scan-secrets.mjs repo
```
Herramientas instaladas (Q18-04): `gitleaks`, `trufflehog`, `trivy`, `checkov`, `k6`, `osv-scanner`, `knip` y ZAP por Docker (`ghcr.io/zaproxy/zaproxy:stable`); solo contra local.
## Gates de etapa 1 (bloques intermedios)
```bash
npx tsc --noEmit && npx vitest run <specs del bloque> && bash scripts/verify-oracles.sh && bash scripts/verify-traceability.sh --feature 018
```
## Cobertura (bloque C)
```bash
npx vitest run --coverage   # lee coverage/coverage-summary.json; ramas objetivo >= 95 %
```
## Lectura pasiva de producción (solo si Neo confirma que 017 está desplegada)
```bash
curl -sSI https://tipi.pet | head -30
curl -sSI http://tipi.pet | head -5          # redirección a HTTPS
openssl s_client -connect tipi.pet:443 -tls1_2 </dev/null 2>&1 | grep -E "Protocol|Cipher"
```
## Checklist `[HUM]` (T2595)
1. Cargar `TF_VAR_ORIGIN_VERIFY_SECRET` (GitHub Secret, obligatorio en producción por Q18-01 = A) y la regla de cabecera en Cloudflare ANTES del deploy; cargar también el GitHub Secret del secreto de cuota (`TF_VAR_scene_quota_hmac_secret`, Q18-06 = B; sin `gcloud` manual).
2. `terraform plan` revisado y `apply` aprobado en entorno `produccion` (exclusiones de logs, secretos, IAM).
3. Logs Explorer: confirmar que `/e/`, `/api/emergency/` y `/clinical-summary/pets?petIds=` no aparecen en `_Default`.
4. Smoke test real: QR de emergencia, enlace veterinario `PETS`, Modo Cuidador, acceso directo a `*.run.app` = 403.
