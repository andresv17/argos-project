# Quickstart: Feature 018 (Seguridad 2.0)

**Estado**: `DRAFT` · **Delta Fase 0 — pendiente re-firma Nivel 2**. Todo lo local lo ejecuta el crew; lo marcado `[HUM]` solo Neo.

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
## Runbook de activación `[HUM]` (T2595a → T2595b, orden estricto; único lugar del runbook, M18-08)
Solo Neo ejecuta estos pasos; el crew no lanza `terraform plan`/`apply` ni usa credenciales. Cada paso tiene criterio de salida: si un paso falla, se detiene, no se avanza y se escala a Neo (`TO: Neo (Andrés Vallejo — Level 2)`).

### T2595a — secretos y apply
- **Paso 0 — R2 huella (obligatorio, fuera de banda, ANTES de cargar nada).** Comparar huellas, nunca valores: `gcloud secrets versions access latest --secret=argos-scene-quota-hmac-secret --project=<proyecto> | shasum -a 256` frente a `printf %s "$VALOR_A_CARGAR" | shasum -a 256`. Salida: huellas iguales. Si difieren, NO cargar el GitHub Secret (rotaría la cuota en silencio) y escalar.
- **Paso 1 — secretos y retención.** Cargar GitHub Secrets `TF_VAR_ORIGIN_VERIFY_SECRET` (obligatorio, Q18-01 = A) y `TF_VAR_scene_quota_hmac_secret` (Q18-06 = B; sin `gcloud` manual). Anotar `retentionDays` actual de `_Default` con `gcloud logging buckets describe _Default --location=global --project=<proyecto>` (el plan fija 30 días en `logging.tf`; no se aplica nada aquí). Salida: ambos secretos presentes en GitHub Secrets y `retentionDays` anotado.
- **Paso 2 — apply crea la versión de origen.** Revisar `terraform plan`: el bloque `moved` de origen no debe mostrar `delete`; la etiqueta `rotacion-secreto`/`aprobacion-manual` solo aplica si hay `delete` de versiones. `apply` aprobado en entorno `produccion`. Salida: existe una versión habilitada de `argos-origin-verify-secret` y la versión de `argos-scene-quota-hmac-secret` coincide con la huella del paso 0.

### T2595b — Cloudflare, deploy y smoke (solo tras T2595a)
- **Paso 3 — regla de Cloudflare en preview/log.** Regla de transformación que añade `X-Origin-Verify` en modo preview/log o zona de pruebas primero. Salida: la cabecera llega al origen en los logs y no aparecen 403 en tráfico legítimo.
- **Paso 4 — deploy sin tráfico.** `deploy-argos.yml` aborta si no hay versión de `argos-origin-verify-secret` (no omite el flag, ni en production ni en staging) y despliega la revisión con `--no-traffic` y etiqueta. Salida: revisión etiquetada creada; el servicio sigue sirviendo el 100 % con la revisión previa.
- **Paso 5 — smoke bidireccional ANTES de promover.** El workflow comprueba: `/readyz` = 200; `*.run.app` directo sin cabecera = 403; revisión etiquetada con cabecera válida = 2xx; ruta pública con cabecera válida no 403. Salida: los cuatro criterios pasan; si uno falla, el tráfico no se mueve.
- **Paso 6 — promover.** Solo si el paso 5 pasó, el workflow mueve el 100 % a la revisión nueva. Salida: `gcloud run services describe` muestra la revisión nueva con 100 %.
- **Rollback (si algo falla tras el paso 4).** Manual: `gcloud run services update-traffic <servicio> --to-revisions=<revisión-previa>=100 --region=<región>` (el workflow ya lo intenta en `failure()`). Salida: la revisión previa vuelve a tener el 100 %.
- **Rotación del origen (solo por fuga; sin secreto dual).** No hay dos versiones válidas a la vez: durante el cambio puede haber una ventana de 403 si la regla de Cloudflare y la versión de Cloud Run no cambian en el mismo momento; planificarla en ventana de baja actividad. Salida: smoke del paso 5 en verde con la nueva cabecera. Deshabilitar versiones viejas es un paso manual de Neo (nota de runbook, R5); Terraform no lo hace.
- **Logs Explorer.** Confirmar que `/e/`, `/api/emergency/`, `/clinical-summary/pets?petIds=`, `/api/pets?q=` y `/api/chip-requests?cursor=` no aparecen en `_Default`. Salida: sin coincidencias en las solicitudes recientes.
- **Proxy y HSTS (decisión Neo, iter 132).** Verificar `vars.ARGOS_TRUST_PROXY_HOPS` en GitHub: 2 con Cloudflare Proxy activo delante de Cloud Run; 1 si es DNS-only. Habilitar HSTS en Cloudflare para `tipi.pet` (sin alterar `security-headers.ts`). Salida: valor verificado y HSTS activo.
- **Smoke real.** QR de emergencia, enlace veterinario `PETS`, Modo Cuidador y acceso directo a `*.run.app` = 403. Salida: checklist completo sin fallos.
