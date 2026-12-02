# Acta /merovingian — Fase 0, Feature 018 (gate T2502, causa-efecto antes de codear)

- Fecha: 2026-12-02. Rol: /merovingian (solo lectura sobre `src/` y `terraform/`; sin apply, sin plan, sin push).
- Fuentes leídas: `specs/018-seguridad-2-0/{spec,plan,tasks}.md` (Q18-01..06, ADR-018-02, ADR-018-03, ADR-018-07, T2512..T2519, T2595), `terraform/{secret_manager,variables,iam,provider,README}.tf|md`, `.github/workflows/{infraestructura,deploy-argos,code-quality}.yml`, `scripts/{terraform-plan-guard,validate-secrets}.mjs`, `src/infrastructure/config/app-config.ts` (líneas 103, 380-383, 571-578).
- Verificación local sin credenciales: `terraform version` = 1.17.2 (coincide con `provider.tf:5` y con `infraestructura.yml` `terraform_version: '1.17.2'`); herramientas en PATH (ver R9).

## Estado de partida (verificado en disco)

| Pieza | Estado | Ruta |
|---|---|---|
| Contenedor `argos-scene-quota-hmac-secret` | Existe, sin versión en TF | `terraform/secret_manager.tf:242-260` |
| Variable `scene_quota_hmac_secret` | NO existe | `terraform/variables.tf` (ausente) |
| Versión de cuota (carga manual `gcloud`) | Instrucción de carga manual, a retirar por Q18-06=B | `terraform/secret_manager.tf:240` |
| Versión origen `count = var.origin_verify_secret != "" ? 1 : 0` | Opcional (fail-open) | `terraform/secret_manager.tf:227-236` |
| Default `""` en `origin_verify_secret` | Opcional | `terraform/variables.tf:64-68` |
| IAM cuota (run + deployer) | Existe | `terraform/iam.tf:133-135`, `terraform/iam.tf:241-243` |
| `deploy-argos.yml` cuota obligatoria por versión numérica | Existe | `.github/workflows/deploy-argos.yml:178`, `:225` |
| `deploy-argos.yml` origen opcional (flag condicional) | Existe, a cambiar por Q18-01=A | `.github/workflows/deploy-argos.yml:211-223` |
| `infraestructura.yml` exige `TF_VAR_ORIGIN_VERIFY_SECRET` en el paso de validación | Ya exige no vacío | `.github/workflows/infraestructura.yml:117` |
| `scene_quota` en `infraestructura.yml` | No existe | (ausente) |
| `app-config.ts` exige origen en producción | No (opcional hoy) | `src/infrastructure/config/app-config.ts:103`, `:575` |

Dato clave: la CI de infraestructura ya falla si falta `TF_VAR_ORIGIN_VERIFY_SECRET`, pero `deploy-argos.yml` lo trata como opcional. La inconsistencia es el núcleo de Q18-01.

## Riesgos (ordenados por severidad)

### R1 — ALTA — Variable nueva sin valor rompe todos los pasos de Terraform en CI
- Causa: añadir `variable "scene_quota_hmac_secret"` sin `default` (Q18-06=B) hace que `plan`/`apply` fallen con "No value for required variable" en cada invocación que no reciba `TF_VAR_*`.
- Afectados: todos los pasos con `terraform plan` o `terraform apply` en `.github/workflows/infraestructura.yml`, en los bloques env de las líneas ~139-145, ~154-160, ~171-177, ~258-264, ~286-292 y ~300-306 (verificar uno por uno, cada job y step). Un paso omitido bloquea el PR (fallo ruidoso, no silencioso) o, si es el de `apply`, deja el apply a medias.
- Efecto en cadena: el PR de infraestructura queda rojo; nada se aplica; no hay daño de state, pero sí bloqueo de la entrega 018.
- Mitigación (sin apply): (a) `keymaker`/`link` añaden `TF_VAR_scene_quota_hmac_secret` a TODOS los bloques env de `infraestructura.yml` en el mismo commit que la variable; (b) el test de deriva IaC (T2512, ADR-018-01) falla si una `variable` de `terraform/variables.tf` sin default no aparece en cada bloque env de `infraestructura.yml`; (c) `terraform test` con `mock_provider` (local, sin credenciales) para afirmar que el plan falla sin el valor.

### R2 — ALTA — Q18-06=B puede rotar en silencio el secreto de cuota (la versión nueva se vuelve la "latest")
- Causa: `google_secret_manager_secret_version` nuevo crea una versión con el valor de GitHub Secret. Si ese valor no es idéntico a la versión cargada a mano (`secret_manager.tf:240`), Terraform crea una versión distinta. `deploy-argos.yml:178` toma la versión numérica ENABLED más alta, así que el siguiente deploy usa el secreto nuevo.
- Efecto en cadena: se reinicia la cuota de la ventana en curso para todos los correos (`terraform/README.md:232`) y las filas de `scene_email_quota_usage` (HMAC con el secreto viejo) quedan inservibles. Es un control de abuso que se debilita en silencio.
- Limitación: el proveedor no lee `secret_data` de vuelta desde GCP, así que Terraform no puede detectar que el valor no coincide con la versión viva.
- Mitigación (requiere Neo, Nivel 2, ANTES de cargar el GitHub Secret): comparar huellas fuera de banda, p. ej. `gcloud secrets versions access latest --secret=argos-scene-quota-hmac-secret | shasum -a 256` contra el hash del valor que se pondrá en GitHub. Solo si coinciden: cargar el GitHub Secret con ese valor y dejar la versión existente como la correcta. Alternativa estructural: añadir un bloque `moved`/`import` (proceso de estado, lo ejecuta Neo, no es apply de código). Verificar antes con el schema local del proveedor (`terraform providers schema -json` tras `init -backend=false`) si `secret_data` es ForceNew; si lo es, un `import` sin payload en el state genera reemplazo (R5).

### R3 — ALTA — Quitar el `count` de la versión de origen cambia la dirección y provoca delete+create
- Causa: Q18-01=A requiere hacer no condicional `google_secret_manager_secret_version.origin_verify_secret` (hoy `[0]`, `secret_manager.tf:227-236`). Sin un bloque `moved`, Terraform planea destruir `[0]` y crear la versión nueva.
- Efecto: `terraform-plan-guard.mjs:12` exige la etiqueta `rotacion-secreto` o `aprobacion-manual` para cualquier `delete` de `google_secret_manager_secret_version`. Sin etiqueta el plan queda bloqueado (falla cerrado). Con etiqueta, se crea una versión nueva con el valor de TF, que puede no coincidir con la que Cloud Run usa (R4).
- Mitigación: añadir `moved { from = google_secret_manager_secret_version.origin_verify_secret[0] to = google_secret_manager_secret_version.origin_verify_secret }` en `secret_manager.tf` (Terraform 1.17.2 lo soporta). Eliminar el `default = ""` de `variables.tf:64-68` y ajustar la validación para que vacío ya no sea válido (`variables.tf:70-73`). Cubrir con `terraform test` + `mock_provider` que la dirección se mueve sin `delete`.

### R4 — ALTA (operativa, no de Terraform) — Orden de activación de Q18-01 puede tirar todo el tráfico público
- Causa: con `ARGOS_ORIGIN_VERIFY_SECRET` obligatorio (`app-config.ts:575`, fail-closed en producción) cualquier petición sin cabecera `X-Origin-Verify` recibe 403. Si el deploy se promueve antes de que Cloudflare añada la cabecera, o si el valor de Cloud Run y el de Cloudflare difieren, el sitio cae.
- Red de seguridad existente: la revisión se despliega sin tráfico y hay retroceso (`deploy-argos.yml:344-345`). Si falta la versión, la revisión no arranca en producción y no se promueve. Esto falla bien, pero no evita el caso "arranca y el header no llega".
- Mitigación: orden duro y verificable, ya previsto en T2595: (1) versión del secreto de origen cargada con el mismo valor que GitHub; (2) regla Cloudflare que añade la cabecera; (3) deploy sin tráfico; (4) smoke test: con cabecera 200, sin cabecera 403 en la URL pública, `*.run.app` directo 403, `/healthz` y `/readyz` 200 sin cabecera. Rotación del secreto de origen = ventana de 403 porque `app-config.ts` acepta un solo valor; si se quiere rotación sin corte, se necesita doble clave (decisión de Neo, fuera de esta fase).

### R5 — MEDIA — Reemplazo de versiones y guardia de plan
- `terraform-plan-guard.mjs:12` exige etiqueta para cualquier `delete` de versión. Cualquier reemplazo (`create`+`delete`) de las versiones de cuota u origen queda bloqueado sin `rotacion-secreto`. Eso es deseable, pero debe documentarse en el runbook de T2519 para que Neo sepa la etiqueta que hace falta.
- `ABANDON` (`secret_manager.tf:71`, `:81`, `:91`, `:220`, `:231`, `:247`) deja las versiones viejas ENABLED en GCP. No se borran, así que el rollback sigue funcionando, pero se acumulan versiones activas con secretos anteriores. Recomendación de Neo, no de código: deshabilitar las versiones antiguas tras cada rotación.

### R6 — MEDIA — Validación de secretos incompleta para cuota y origen
- `scripts/validate-secrets.mjs` valida `database_url`, `audit_hmac`, `DATABASE_URL_DIRECT` y OAuth. No valida `scene_quota` (debe ser hex ≥ 64 caracteres, según `secret_manager.tf:239`) ni que sea distinto del de auditoría (AD-17-30). `terraform-plan-guard.mjs:17` (`SECRET_VARS`) tampoco lo incluye.
- Mitigación: añadir ambas reglas a `validate-secrets.mjs` y a `SECRET_VARS` (o a su prueba de paridad), con la comparación de huella (SHA-256), nunca el valor. Revisar que `::add-mask::` cubra el nuevo valor.

### R7 — MEDIA — Desacople TF ↔ despliegue (la revisión la despliega `gcloud`, no Terraform)
- `terraform/cloud_run.tf` no define el entorno ni los `--set-secrets` de la revisión; los fija `deploy-argos.yml`. Cambiar la versión en TF no cambia la revisión que sirve tráfico hasta el siguiente deploy, y ese deploy resuelve la "latest" numérica en ese momento (`deploy-argos.yml:166-170`).
- Efecto: el state de TF puede no reflejar la versión viva. Es un riesgo de auditoría, no de corrupción.
- Mitigación: registrar en el acta del deploy la versión numérica usada (ya se exporta a `GITHUB_ENV`, `deploy-argos.yml:225-240`) y verificar en la consola que la revisión viva usa esa versión.

### R8 — BAJA/MEDIA — Versiones pinadas: Terraform 1.17.2 y google 7.46.2
- Coinciden entre `provider.tf:5`, `infraestructura.yml` y el binario local. Cualquier actualización de Terraform o del proveedor es cambio de Nivel 2 y debe pasar por `/merovingian` de nuevo. No se propone ningún cambio.

### R9 — MEDIA — Herramientas de seguridad: dependencias de herramienta, no de npm
- Presentes en PATH: gitleaks (`/opt/homebrew/bin/gitleaks`), trufflehog, trivy, checkov, k6, osv-scanner (todas en `/opt/homebrew/bin`), terraform (`/Users/andresvalejo/.local/bin/terraform`). Ausentes: `zap` local (solo vía Docker `ghcr.io/zaproxy/zaproxy:stable`).
- `knip` está en `/Users/andresvalejo/.local/state/fnm_multishells/82760_1796182535833/bin/knip`. Es una ruta efímera de la sesión de fnm: no sobrevive a otra shell. Riesgo de reproducibilidad de la evidencia de T2532.
- Ninguna herramienta aparece en `package.json`, `.github/workflows/` ni `scripts/` (solo menciones en `code-quality.yml:5` que dice explícitamente que no se usan gitleaks-action ni trivy en CI). La evidencia es local, no de CI.
- Mitigación: (a) registrar en el acta de auditoría la versión exacta (ya en spec Q18-04) y la fecha de la base de datos de trivy/osv/checkov, porque cambian con el tiempo; (b) para knip, invocar la versión fija (`npx --yes knip@6.50.0`) o usar el binario de brew, no la ruta de fnm; (c) ZAP por digest de imagen, no por la etiqueta `stable` (mutable); (d) no añadir las herramientas a `package.json` (NFR-018-004, sin Nivel 2 no se añaden devDependencies); (e) trufflehog y gitleaks sobre historial: la evidencia no imprime valores (T2533).
- Nota: en Q18-04 se citó `tfsec`, pero no está instalado. Checkov y trivy cubren IaC; si se quiere `tfsec`, es decisión de Neo.

### R10 — MEDIA — Remediación SCA (B1) puede tocar `package-lock.json` y arrastrar transitivas
- Hoy `package.json` y `package-lock.json` están limpios (`git status`). Un `npm audit fix` o la eliminación de dependencias que `knip` marque como sin uso cambia el lock y puede cambiar versiones transitivas del bundle de producción y de la imagen Docker.
- Mitigación: un commit por cada actualización SCA; antes de cada commit, `npx tsc --noEmit`, `vitest` dirigido y build; no eliminar dependencias de producción sin confirmar en `src/` (knip puede dar falsos positivos con scripts y entrypoints). Cero dependencias npm de producción nuevas (NFR-018-004, Nivel 2).

### R11 — BAJA — Prevención de borrado de contenedores
- Los contenedores de secreto tienen `prevent_destroy = true`. Esta fase no los toca. Cualquier cambio que los recree queda bloqueado por la guardia (`aprobacion-manual`, `terraform-plan-guard.mjs:13`). Correcto, sin cambios.

## Mitigaciones consolidadas (ninguna requiere apply)

1. `keymaker`/`link`: añadir `scene_quota_hmac_secret` (variable sensible, sin default, validación hex ≥ 64 y distinta de la de auditoría) y `TF_VAR_scene_quota_hmac_secret` a todos los bloques env de `infraestructura.yml` (R1, R6).
2. `link`: reemplazar `count` de la versión de origen por la forma no condicional con bloque `moved`; quitar el `default = ""` del origen (R3).
3. `keymaker`: test de deriva IaC (T2512) que verifique que cada variable sin default aparece en cada bloque env de `infraestructura.yml`, y que la versión de cuota no se carga con `gcloud` (R1, R2).
4. `keymaker`/`trinity`: `terraform test` con `mock_provider` (sin credenciales) para plan sin valor y movimiento sin delete (R1, R3).
5. `link`: runbook de T2519 con el orden duro de activación de origen (R4) y la comprobación de huella fuera de banda de cuota (R2) ANTES de cargar el GitHub Secret.
6. `trinity`/`sentinels`: herramientas por versión fija; sin tocar `package.json` (R9, R10).
7. Neo (Nivel 2, fuera de este gate): cargar el GitHub Secret de cuota solo tras comparar huellas; autorizar el reemplazo/moved; decidir si `tfsec` se añade; decidir si la rotación del origen necesita doble clave.

## Veredicto de la fase 0 (para /morpheus)

- No hay bloqueo duro para empezar el Bloque A, siempre que las mitigaciones 1-4 se implementen en el mismo commit que la variable nueva y que `terraform fmt -check`, `init -backend=false`, `validate` y `terraform test` pasen en local.
- Riesgo que NO puede cerrarse sin Neo: R2 (coincidencia del valor de cuota) y R4 (orden de activación del origen). Son Nivel 2 y se ejecutan en T2595, no en el código.
- Ningún cambio propuesto ejecuta `terraform plan` o `apply` ni toca el state remoto.

## Cierre

- Esta acta no modifica `src/` ni `terraform/`. Sin `git push`. Sin cambios en `logos.json` ni `logos.py`.
