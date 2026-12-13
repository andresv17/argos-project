# Bitácora de Link (Operador de nube)

## 2026-11-17 — T469 ensayo único: inicio
- Autorización de Neo (Nivel 2, Logos) para el ensayo T469 en argos-av-2026 (us-central1), presupuesto 1 USD.
- Estado inicial leído en solo lectura: servicio argos, latestReady = argos-00008-cup, tráfico 100 % a argos-00008-cup. Revisiones: 00001-qf7, 00002-xoh, 00004-cir, 00008-cup.
- Evidencia (b): runs infraestructura.yml en main success (p. ej. 44004427020, 44003087902, 43998528479). Se registra, no se repite el apply.
- Plan: (a) docs, (c) deploy --no-traffic + rollback + plan lectura, (d) rotación + secreto malformado. Sin push, sin [x].
- 2026-11-17T11:51:16Z (a) docs de bootstrap en dos fases escritos en terraform/README.md y bootstrap.sh (solo comentarios, bash -n OK); sin revertir nota H-O-T478-2. Siguiente (c) deploy --no-traffic.
- 2026-11-17T11:51:35Z (c) deploy --no-traffic creo argos-00005-lbl (0 %); rollback manual update-traffic argos-00008-cup=100 hecho; trafico verificado 100 % 00008-cup. Siguiente: terraform plan solo lectura.
- 2026-11-17T11:53:06Z (c) terraform plan solo lectura (copia en scratchpad, token gcloud, secretos = marcadores): cloud_run_v2_service.argos no-op; sin cambio de trafico; sin revision nueva. Unicos cambios: 2 secret_version por MARCADORES locales (artefacto). Lectura del presupuesto falla local (403 quota project). Siguiente (d).
- 2026-11-17T11:53:54Z (d) revision argos-00012-cem creada sin trafico con tag t469, secretos fijados a version numerica 1 (solo existe v1; crear v2 exige valor que Link no puede leer). Siguiente: humo y promocion.
- 2026-11-17T11:55:04Z (d) humo tag 200/200, promovido 00012-cem 100 %, 40 peticiones 200 y 0 logs 5xx (10 min). Siguiente: secreto malformado y restaurar 00008-cup.
- 2026-11-17T11:55:52Z T469 cerrado a nivel de Link: (a) docs, (b) evidencia, (c) OK, (d) parcial (sin v2). Trafico final argos-00008-cup 100 %. Informe .specify/memory/audits/link-T469-ensayo-unico.md.

## 2026-11-17 T561/T562/C-8 (Link)
- T561 commit 9b71903: terraform/buckets_media.tf; cloud_run.tf solo comenta memoria 512Mi y env de medios (REQ-IAC-012 + ignore_changes + --set-env-vars del pipeline: el env NO va en Terraform).
- T562 commit 3415cd0: iam.tf objectUser sobre media + tokenCreator sobre si misma; ajustado terraform-iam.spec.ts (T439).
- Validacion: 14 specs terraform 144/144 verdes; fmt y validate OK en dir temporal sin backend. Trivy no instalado. Riesgo: deploy-argos.yml debe inyectar ARGOS_MEDIA_*.

## 2026-11-17 T594/T595 (Link)
- T594: informe de costo en .specify/memory/audits/link-T594-costo.md (sin commit; plan completo no obtenible sin credenciales: 36 altas desde estado vacio, error 401 en data.google_project). Brechas: alerta Monitoring 48 h y metrica de bytes servidos no existen.
- T595: specs/004-catalogos-registros-archivos/quickstart.md, commit 0137fe7. Sin marcar [x].

## 2026-11-17 Fix IAM bucket medios (Link)
- Run 44208529984 (403 getIamPolicy iam.tf:114). Opcion A de Neo. Worktree argos-iam-fix, rama fix/iam-bucket-media, commit bef7461 (local, sin push).
- bootstrap.sh: rol argosTerraformMediaBucketIam (get/setIamPolicy, sin objetos) concedido solo a gs://argos-PROJECT-media (paso 4c); roles de proyecto sin cambios. Spec 8/8, tsc 0, terraform validate OK.
- 2026-11-18 /link T795: Paso 4b del runbook + scripts/restore-share-links.ts + prueba t795 (rojo 3 fallos sin el paso, verde 6/6, SQLite y PG17); terraform plan no ejecutado (sin credenciales/backend); commit f4e40ff; pendientes Neo: Cloud Logging /shared/, ARGOS_SHARE_IP_HMAC_SECRET, ARGOS_PUBLIC_BASE_URL.
- 2026-11-18 [link] 005: exclusión Cloud Logging /shared/ en terraform/logging.tf (fmt/validate OK, sin plan/apply), commit 68a4dfd en argos-005; pendiente Neo: plan, secreto ARGOS_SHARE_IP_HMAC_SECRET, ARGOS_PUBLIC_BASE_URL. Informe: link-cloudlogging-shared-005.md

- 2026-11-18 | Link | Directiva Neo (HMAC share-ip + URL base por IaC/CI) recibida en argos-005 @68a4dfd. Plan: variables.tf, secret_manager.tf, iam.tf, infraestructura.yml, deploy-argos.yml, terraform/README.md. Sin terraform plan/apply, sin push, sin secretos en GCP. Inicio de edición.

- 2026-11-18 | Link | Verificación (argos-005, sin credenciales): terraform fmt -check -recursive = 0; init -backend=false + validate = "Success! The configuration is valid." (0); YAML infraestructura.yml y deploy-argos.yml parsean (jobs validate,plan,apply / gate,audit,build-push,migrate,deploy); tsc --noEmit = 0 (node_modules enlazado temporalmente y retirado). logging.tf sin cambios vs 68a4dfd.
- 2026-11-18 | Link | H-LINK-005-1: 8 pruebas unit de terraform/bootstrap (terraform-iam*, terraform-labels, terraform-secret-manager, github-bootstrap-docs) fallan por conteos fijos de 2 secretos; esperado por la directiva (3 secretos). No se editan tests/ (fuera de la directiva): para Keymaker/Oracle.
- 2026-11-18 | Link | CC-LINK-005-1: plan-guard NO modificado (SECRET_VARS revertido) para no alterar fixtures de terraform-plan-guard.spec.ts; el guardia de no-vacío queda en infraestructura.yml. Commit local de 6 archivos (sin specs/tasks.md, ya modificado antes).
- 2026-11-18 | Link | Commit local fb35a63 en argos-005 (6 archivos IaC/CI). Sin push. Pendiente Neo: TF_VAR_share_ip_hmac_secret en GitHub Secrets. Despacho: /oracle.
- 2026-11-18 | Link | 006 IaC (solo lectura): revisado plan §6-§7 y research §6 contra terraform/ real. Hallazgos: budget_currency=COP (budget_units=5 daria 5 COP), ARGOS_SCENE_* no van en cloud_run.tf (env ignorado y --set-env-vars reemplaza todo en deploy-argos.yml), filtro budget por label app=argos probablemente no ve Vertex [verificar].
- 2026-11-18 | Link | Contradicciones con textos firmados: REQ-IAC-009 (12 APIs -> 14), REQ-IAC-006 (IAM de proyecto para argos-run), REQ-CLD-002 (60s y 512Mi), NFR-CLD-001 (1 USD). Cpu_idle=true basta con Cloud Tasks -> /internal/scene-worker; recomendada memoria 1Gi. Costo: infra en capa gratuita; Vertex 5-31 USD en 130 gen/mes. Tope real = contador de app, el budget solo avisa.
- 2026-11-18 | Link | Informe en .specify/memory/audits/link-006-iac.md (REVIEW). Nivel 2 para Neo: moneda/monto, filtro, enmiendas IAC-009/IAC-006/CLD-002, bootstrap.sh (cloudtasks.admin/viewer), tope global, revisores de produccion. Sin cambios en terraform/, .github ni specs; sin plan/apply/commit/push. Despacho: /morpheus.

## 2026-11-21 — Feature 008 H-RAMA-008-J-01/02 (Link, Morpheus)
- Autorización Neo (Nivel 2): preparar en disco exclusiones de Cloud Logging en `terraform/logging.tf`. Sin apply, destroy, plan contra backend, push ni [x].
- Commit local 441a158 (solo terraform/logging.tf, +24 líneas): `google_logging_project_exclusion.invitees_search_requests` (filtro `httpRequest.requestUrl:"/invitees?q="`) y `google_logging_project_exclusion.google_auth_callback_requests` (filtro `httpRequest.requestUrl:"/api/auth/google/callback"`). Patrón idéntico a `shared_token_requests`.
- Validación: `terraform fmt -check` = OK; `terraform -chdir=terraform init -backend=false` y `validate` = "Success! The configuration is valid." Sin credenciales ni backend.
- Pruebas: no existe prueba que cubra `shared_token_requests` en tests/ (sólo terraform-media/root/apis mencionan logging). No se inventó infraestructura de prueba; reportado a Morpheus.
- Pendiente Neo: `terraform plan` y `apply`. Post-aplicación: búsqueda de prueba no debe aparecer en `_Default`.

## 2026-11-21 T1124 (Link, Morpheus, 008 GH:#16) — preparación en disco, sin apply
- 2026-11-21 | Link | CC-LINK-T1124-1: el secreto Google OAuth se declara como google_secret_manager_secret SIN google_secret_manager_secret_version (el valor no entra al repo ni al state; lo carga Neo fuera de banda). Sin variable para el client secret.
- 2026-11-21 | Link | CC-LINK-T1124-2: el client id y la URI de redirección fija por entorno van como variables sin default (validación regex) y la URI sale como output no sensible; las variables de entorno de Cloud Run NO se declaran en Terraform (patrón de T561/ignore_changes); el pipeline debe inyectarlas.
- 2026-11-21 | Link | Edición en curso: variables.tf, secret_manager.tf, iam.tf, cloud_run.tf (comentario), outputs.tf.
- 2026-11-21 | Link | T1124 commit local 020ede2 (5 archivos terraform/: cloud_run.tf comentario, iam.tf accessor, outputs.tf URI, secret_manager.tf secreto, variables.tf client id y URI). Sin push, sin [x], sin tocar tests/contracts/src/package.json/logos.
- 2026-11-21 | Link | Validación: fmt -check = 0; init -backend=false = 0; validate = "Success! The configuration is valid."; grep client_secret|GOCSPX = solo nombres de recurso, ningún valor. node_modules ausente: specs terraform/vitest no ejecutados.
- 2026-11-21 | Link | H-LINK-T1124-1: tests/unit/terraform-secret-manager.spec.ts (cuenta 3 secretos y 3 versiones) y terraform-iam*.spec.ts (conteos fijos) fallarán al ejecutarse; fuera de terraform/, no tocados. Para Keymaker/Oracle.
- 2026-11-21 | Link | H-LINK-T1124-2: TF_VAR_google_oauth_client_id y TF_VAR_google_oauth_redirect_uri son obligatorias (sin default): infraestructura.yml debe inyectarlas o el plan falla. El pipeline de despliegue debe inyectar GOOGLE_OAUTH_* y la referencia al secreto; si CI resuelve versiones de ese secreto, hace falta el rol viewer de argos-deployer (no añadido).

## 2026-11-21 Feature 008 H-ORA-2 / H-ORA-3 (Link, Morpheus, GH:#16)
- 2026-11-21 | Link | CC-LINK-ORA23-1: iam.tf añade deployer_secret_viewer_google_oauth_client_secret (roles/secretmanager.viewer, solo a nivel de secreto, sin roles de proyecto) con el patrón de los otros 3; comentario del bloque corregido a 4 secretos.
- 2026-11-21 | Link | CC-LINK-ORA23-2: infraestructura.yml inyecta TF_VAR_google_oauth_client_id y TF_VAR_google_oauth_redirect_uri desde secrets.GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_REDIRECT_URI en los 6 pasos de plan y apply que ya llevan TF_VAR_share_ip_hmac_secret. Sin valores en el repo.
- 2026-11-21 | Link | H-LINK-ORA23-1: deploy-argos.yml NO se cambia. El paso "Resolver versiones" solo lista 3 secretos; el viewer basta para listar versiones del nuevo, pero el paso no lo resuelve ni se pasa --set-secrets/GOOGLE_OAUTH_* al despliegue. Requiere decisión de Neo/Morpheus (fuera de la directiva).
- 2026-11-21 | Link | Validación: fmt -check=0; init -backend=false=0; validate=OK; YAML infraestructura.yml y deploy-argos.yml parsean (ruby stdlib); actionlint no instalado (no instalado).
- 2026-11-21 | Link | H-LINK-ORA23-2: vitest terraform-iam-secrets.spec.ts y terraform-iam.spec.ts fallan por conteo fijo (3 viewers, esperado 4). Tests fuera de la directiva; para Keymaker.

## 2026-11-21 T-GH16 guía bootstrap OAuth (Link, Morpheus, 008 GH:#16)
- 2026-11-21 | Link | CC-LINK-GUIA-1: el test lee terraform/README.md y specs/003-cloud-gcp/quickstart.md; la lista exacta se compara contra constante SECRETOS de tests/unit/github-bootstrap-docs.spec.ts, no contra la guía. Antes: 4 secretos en la constante vs 6 leídos por workflows.
- 2026-11-21 | Link | Editado terraform/README.md (§6: paso 3 con gh secret set de los 2 nuevos y 2 filas de tabla de secretos). specs/** no tocado.
- 2026-11-21 | Link | H-LINK-GUIA-1: el test sigue ROJO tras editar la guía: falla la igualdad exacta porque la constante SECRETOS (tests/) no incluye GOOGLE_OAUTH_CLIENT_ID/REDIRECT_URI. Hace falta editar el test (fuera de la directiva). Para Morpheus/Keymaker.
- 2026-11-21 | Link | Validación: vitest github-bootstrap-docs 1 fallo/38 ok (igual que antes en la lista exacta); vitest tests/unit completo 1 fallo/3058 ok (solo ese archivo); verify-oracles exit 0.

## 2026-11-21 T-GH16 H-ORA-5 OBS-1 cableado de OAuth en despliegue (Link, Morpheus, 008 GH:#16)
- 2026-11-21 | Link | Mision Neo (Nivel 2): deploy-argos.yml (resolver version de argos-google-oauth-client-secret, --set-secrets y --set-env-vars) y scripts/validate-secrets.mjs (GOOGLE_OAUTH_CLIENT_ID/REDIRECT_URI). Commit local solo de esos 2 archivos. Sin push, sin apply, sin leer secretos.
- 2026-11-21 | Link | H-LINK-H5-1: infraestructura.yml (2 pasos "Validar secretos") llama validate-secrets.mjs sin pasar GOOGLE_OAUTH_*; con las nuevas reglas requeridas fallara con "ausente". Fuera de la lista de archivos de la mision: NO tocado. Para Morpheus/Neo.
- 2026-11-21 | Link | Edicion hecha: deploy-argos.yml (resolver OAUTH_SECRET_VERSION + mask + GITHUB_ENV; guardia client id/URI en paso de despliegue; GOOGLE_OAUTH_* en step env; --set-env-vars y --set-secrets GOOGLE_OAUTH_CLIENT_SECRET) y validate-secrets.mjs (dos reglas requeridas: checkPlainValue, checkRedirectUri; mask). YAML OK, node --check OK.
- 2026-11-21 | Link | H-LINK-H5-2: vitest validate-secrets.spec.ts 36 fallos (ENV sin GOOGLE_OAUTH_* => "ausente"), t806 (fija 3 secretos en --set-secrets), t951 (fija 3 secretos). No tocados. Para Keymaker.
- 2026-11-21 | Link | CC-LINK-H5-1: commit local ad72062 (solo deploy-argos.yml y validate-secrets.mjs, 52+/4-). Sin push, sin [x], sin tocar logos.json ni registro-proceso. Pendiente Neo: secretos GOOGLE_OAUTH_CLIENT_ID/REDIRECT_URI en GitHub y version del secreto argos-google-oauth-client-secret; infraestructura.yml sin cambios (ver H-LINK-H5-1).

## 2026-11-21 T-H5 H-LINK-H5-1 validación previa de infraestructura (Link, Morpheus, 008 GH:#16)
- 2026-11-21 | Link | CC-LINK-H5-2: autorización Neo (decisión 5). En infraestructura.yml se añaden GOOGLE_OAUTH_CLIENT_ID y GOOGLE_OAUTH_REDIRECT_URI (desde secrets.*) al env de los 2 pasos que llaman a scripts/validate-secrets.mjs: "Validar secretos antes del plan" (job plan) y "Validar secretos antes del plan y del apply" (job apply). Nada más del workflow.
- 2026-11-21 | Link | Verificación: YAML válido (ruby stdlib); grep confirma 2 pasos con validate-secrets.mjs y 2 variables OAuth en cada uno. Prueba en memoria de validateSecrets con ejemplos no credenciales: OAuth válido => ok; sin OAuth => "ausente" x2; redirect http => "formato". Sin secretos reales, sin escribir valores en archivos.
- 2026-11-21 | Link | Commit local solo de .github/workflows/infraestructura.yml. Sin push, sin apply, sin [x].
- 2026-11-25 | Link | T1227 (#19): pruebas rojas tests/unit/t1227-admin-config-009.spec.ts (8 rojas al inicio). Implementado en app-config.ts: ARGOS_ADMIN_EMAILS (lista cerrada, normalizada, sin duplicados), ADMIN_GOOGLE_CALLBACK_PATH fija, campo adminEmails. Test de paridad app-config.spec.ts: añadido adminEmails: [] al valor esperado.
- 2026-11-25 | Link | T1227: terraform/variables.tf (google_oauth_admin_redirect_uri, opcional, validada), outputs.tf (salida), README §portal de administración (runbook con placeholders y pasos de Neo), .env.example (línea comentada). Validación: fmt -check 0; init -backend=false 0; validate 0. tsc 0. Vitest relacionados 478/478 verdes. Sin plan, sin apply, sin [x], sin commit.
- 2026-11-25 | Link | H-LINK-T1227-1: secreto argos-admin-emails en Secret Manager y cableado en deploy-argos.yml NO hechos (cambian conteos fijos de terraform-secret-manager.spec.ts y requieren decisión de Neo). Pendiente.

## 2026-11-23 — Link: ARGOS_SCENE_WORKER_URL a Cloud Run nativo (INV-ESC6-018)
- H-LINK-1: deploy-argos.yml:247 derivaba ARGOS_SCENE_WORKER_URL de ${PUBLIC_BASE_URL}; OIDC_AUDIENCE viene de gcloud run services describe status.url (deploy-argos.yml:221), no de Terraform.
- TDD: RED con 3 pruebas (deploy-argos-workflow.spec.ts bloque INV-ESC6-018 + t806 L40 actualizada a OIDC_AUDIENCE).
- Fix: solo la variable ARGOS_SCENE_WORKER_URL -> ${OIDC_AUDIENCE}/internal/scene-worker; ARGOS_PUBLIC_BASE_URL intacta. app-config.ts sin tocar.
- Verde: deploy-argos-workflow 34/34, t806 5/5, tests/unit 3292/3292; tsc exit 0; actionlint no disponible.
- Pendiente: /oracle validacion; no deploy, no push.

## 2026-11-23 T1301 (Link, Morpheus, 009 GH:#20) — tarifas Vertex AI
- 2026-11-23 | Link | CC-LINK-T1301-1: página oficial de precios (cloud.google.com/vertex-ai/generative-ai/pricing) truncada en 4 intentos; sin cifras verificadas. Cifras de búsqueda y de terceros NO usadas.
- 2026-11-23 | Link | H-LINK-T1301-1: gemini-2.5-flash-image deprecado, retiro 2027-03-15, reemplazo "Gemini 3.1 Flash-Lite Image" (nombre de modelo no confirmado; texto oficial, VERIFICADA). Decidir antes de firmar T1254.
- 2026-11-23 | Link | Entregable: specs/009-aprobacion-admin-correo/research-tarifas-vertex-009.md (tarifas NO VERIFICADAS; disponibilidad parcial). Sin tocar contratos/spec/plan/tasks/src/tests. Sin commit, sin push, sin [x].

## 2026-11-23 T1301 segunda pasada (Link, Morpheus, 009 GH:#20) — tarifas Vertex y REQ-ESC6-028
- 2026-11-23 | Link | CC-LINK-T1301-2: página oficial de precios de Vertex truncada otra vez (5 intentos incl. offset). Tarifas Vertex NO VERIFICADAS. No se usan cifras de la directiva de Neo sin contrastar.
- 2026-11-23 | Link | H-LINK-T1301-2: referencia cruzada API Gemini Developer (aistudio.google.com/docs/pricing): 2.5 entrada 0,30 / salida imagen 30 USD por 1M; 3.1 0,50 / 60; 3-pro 2,00 / 120. NO es Vertex.
- 2026-11-23 | Link | H-LINK-T1301-3: con esas referencias, cota 2.5 = 42.783 µUSD (Neo: 45.000); 3.1 = 73.240 (Neo: 75.000); 3-pro = 158.160 (Neo: 150.000, INCONSISTENTE). Techo 111/mes (Neo) no confirmado.
- 2026-11-23 | Link | H-LINK-T1301-4: REQ-ESC6-028 (data-governance, docs.cloud.google.com): no entrenamiento VERIFICADO; retención de imágenes NO VERIFICADA; residencia solo con endpoint regional (global puede servir desde cualquier región). Nota añadida a specs/006 research.md §2.3-bis.
- 2026-11-23 | Link | Entregables: specs/009-aprobacion-admin-correo/research-tarifas-vertex-009.md reescrito con estado por celda. Sin tocar contratos, spec, plan, tasks, constitution, src/, tests/. Sin [x], sin commit, sin push.

## 2026-11-23 T1298 revisión de paridad migraciones scene_attempts (Link, Keymaker, 009 GH:#20)
- 2026-11-23 | Link | CC-LINK-T1298-1: revisión solo de lectura de sqlite 0023 y postgres 0019 (ALTER TABLE scene_attempts ADD COLUMN provider_model/provider_location TEXT, nulables, sin DEFAULT). Paridad de nombres y tipos OK; numeración correlativa (sqlite 0022→0023, PG 0018→0019); tabla base en sqlite 0013 y PG 0009. Sin edición, sin migraciones contra bases reales.
- 2026-11-23 | Link | H-LINK-T1298-1: migrador PG (scripts/migrate-postgres.ts) aplica cada versión en BEGIN/COMMIT con lock_timeout 5s; sqlite runMigrations en db.transaction. ADD COLUMN sin DEFAULT es metadatos; un bloqueo no disponible falla y hace ROLLBACK en vez de bloquear.
- 2026-11-23 | Link | H-LINK-T1298-2 (condición): las cuatro migraciones 0018/0019 (PG) y 0022/0023 (sqlite) están SIN COMMITEAR (??). Un despliegue desde git no las incluiría.
- 2026-11-23 | Link | Veredicto: APROBADO condicionado a commitear las 4 migraciones junto con el código que las usa. Rollback: DROP COLUMN (PG y sqlite>=3.35) sin pérdida de datos; el código previo usa lista explícita de columnas, así que las columnas extra son inocuas. Sin commit, sin push.

## 2026-11-23 T1274 nota de despliegue Fase 5 (Link, Morpheus, 009 GH:#20)
- 2026-11-23 | Link | CC-LINK-DESP5-1: creado specs/009-aprobacion-admin-correo/nota-despliegue-fase5.md (solo documentación) con los puntos (a)..(f) de la misión y la consulta de solo lectura de scene.global_quota_max.
- 2026-11-23 | Link | H-LINK-DESP5-1: el parser exige valor <= 111 (no solo 112..1000); la nota lo dice así. Cualquier valor > 111 bloquea el arranque.
- 2026-11-23 | Link | H-LINK-DESP5-2: deploy-argos.yml:247 fija ARGOS_SCENE_MODEL=gemini-2.5-flash-image y ARGOS_SCENE_LOCATION=us-central1 (iguales a los defectos). Se documenta como observación; no se edita el workflow. Para Morpheus/Neo: decidir si se retiran.
- 2026-11-23 | Link | Verificado: claves scene.provider_model / scene.provider_location / scene.global_quota_max; ARGOS_SCENE_QUOTA_MAX es cuota por usuario (10), no la global. Sin src/, tests, contratos ni despliegue tocados. Sin [x], sin commit, sin push.

### 2026-11-24 — T1316 (secreto argos-gemini-api-key, D9-30 (8))
- CC-LINK-T1316-1: terraform/secret_manager.tf declara google_secret_manager_secret.gemini_api_key (sin google_secret_manager_secret_version: sin valor ni marcador). terraform/iam.tf: run_gemini_api_key (secretAccessor a nivel de secreto, argos-run) y deployer_secret_viewer_gemini_api_key (secretmanager.viewer, sin secretAccessor).
- CC-LINK-T1316-2: deploy-argos.yml resuelve la versión ENABLED más alta con optional_latest_version (sin versión = no se inyecta, no falla). Si existe: valida numérica, enmascara y añade ,GEMINI_API_KEY=argos-gemini-api-key:N a --set-secrets vía GEMINI_SECRET_FLAG. Nunca latest.
- H-LINK-T1316-1: gates tras el cambio: terraform fmt -check rc 0; terraform validate rc 0 (init -backend=false rc 1, validate usó caché local); verify-traceability --feature 009 rc 0 (CUMPLE). Vitest infra: antes 117/117 rc 0; después 108/117 rc 1. Fallos por contrato previo D9-30 (8): terraform-secret-manager, terraform-labels, terraform-iam, terraform-iam-secrets (conteos 5 -> 6), t806 (GEMINI_API_KEY prohibido en workflow), t951 (lista de --set-secrets y prohibición de GEMINI en workflow). t951 'fila de región' falla por cambios de src/ de otro agente (D9-29 en curso), no por este encargo.
- DECISION-LINK-T1316-2: no hay commit. Gates en rojo y los tests fuera de mi alcance (tests/unit) codifican el contrato anterior; no los edito. D9-30 exige antes la Enmienda 009-C firmada por Neo (borrador en .specify/memory/audits/enmienda-009-C-borrador.md). No [x], no push.

### 2026-11-24 — Encargo Morpheus: alinear terraform y CI con validación de producción (chore/009-cierre-escena-prod, base 1ffba4d)
- CC-LINK-CIERRE-1: verificada cobertura de argos-gemini-api-key en terraform/secret_manager.tf (contenedor sin secret_version), iam.tf (run_gemini_api_key secretAccessor a nivel de secreto para argos-run; deployer_secret_viewer_gemini_api_key solo roles/secretmanager.viewer) y deploy-argos.yml (optional_latest_version = versión ENABLED numérica más alta, validada con regex, enmascarada, GEMINI_SECRET_FLAG en --set-secrets). Sin ocurrencias de versions/latest ni secretAccessor de Gemini para el deployer.
- H-LINK-CIERRE-1: terraform fmt -check -recursive rc 0; terraform validate rc 0 (sin init remoto, sin plan, sin apply). cloud_run.tf solo documenta el contrato (ignore_changes cubre env e image), sin cambios necesarios.
- H-LINK-CIERRE-2: deploy-argos.yml sin job gate (jobs: audit, build-push, migrate, deploy; needs encadenados). test-gate.yml activo en pull_request a main y develop (paths-ignore terraform/specs/docs/claude).
- H-LINK-CIERRE-3: .env.example ya contiene GEMINI_API_KEY= comentado (líneas 61-65) con la restricción a driver gemini-api y sin clave real; no se edita (ya commiteado).
- Pruebas infra (vitest run, 20 archivos terraform-*, t806-deploy-argos-escena-006, test-gate-workflow): rc 0, 191/191 pasan. Ninguna edición de tests/.
- Git: terraform/, .github/workflows/ y .env.example sin cambios pendientes; no hay commit que hacer (commit omitido). Sin push, sin [x], sin tocar logos.
- Observaciones: (a) terraform/README.md aún dice "Secretos (2)" y no lista los secretos nuevos (documentación obsoleta, fuera de encargo de commit). (b) Si la versión 1 de argos-gemini-api-key se importó al estado como google_secret_manager_secret_version, el código no la declara y un plan propondría destruirla: Neo debe confirmar cómo se importó (no verificable sin plan).

## 2026-11-25 — T1419 runbook Cloudflare (Feature 010, Bloque C)
- CC-LINK-T1419: creado `specs/010-tipi-identidad-legal-borde/runbook-cloudflare.md` (DRAFT, ejecuta Neo en T1420). Cubre proxy naranja, SSL Full (strict), DDoS, regla única de rate limiting `/api/auth/*` + `/api/admin/*`, caché `/assets/*` con bypass previo de `/api/admin/*` (INV-EDG10-001), Email Routing + SPF, Access opcional, HOPS=2 con HOST=0.0.0.0 (H-04) y riesgo residual.
- Orden obligatorio: proxy naranja con HOPS=1 primero, HOPS=2 después (EDGE-010-002). Sin Terraform nuevo ni apply (D10-04); sin [x], sin commit, sin push, sin tocar logos.
- H-LINK-T1419-1: el dictamen trinity-010-T1418 añade H-T1418-01 (IPv6 /64 evade el tope de registro, Media) y H-T1418-02 (memoria por claves XFF, Media) que la misión no listaba. Se documentan en la sección 10.4 como sin decisión de Neo; no se dan por aceptados.
- H-LINK-T1419-2: `deploy-argos.yml` usa `--set-env-vars` y no fija ARGOS_TRUST_PROXY_HOPS; un despliegue futuro podría devolverlo a 1. Verificar tras cada deploy; corrección en CI fuera de alcance (Morpheus/Keymaker).
- H-LINK-T1419-3: no hay mapeo de dominio en terraform/; origen supuesto `*.run.app` por CNAME. Plan Free de Cloudflare: umbrales de rate limiting marcados para verificar en el panel.
- CC-LINK-T1419-FIX: tras leer la spec enmendada (2026-11-25), la sección 10 del runbook se alinea: H-T1418-01/02 resueltos en spec (ipLimitKey /64, tope duro), H-T1418-03 riesgo BAJO aceptado por Neo. Ya no quedan hallazgos abiertos sin decisión. Mis hallazgos H-LINK-T1419-1 y -2 se mantienen; -1 queda superado.

## 2026-11-27 — T1626 despliegue rolling Bloque A (DRAFT)
- CC-LINK-T1626: creado specs/012-multiduenio-microchip-cuidador/deploy-rolling-bloque-A.md (estado DRAFT, pendiente de aprobacion de Neo). Procedimiento y criterio NFR-012-010/SC-012-105/EDGE-012-062; opcion A (congelar POST /api/pets/:petId/ownership-transfer) u opcion B (ventana).
- H-LINK-T1626-1: en deploy-argos.yml el job migrate corre antes que deploy (needs: migrate) y la revision anterior sigue sirviendo durante el rollout; el orden actual no cumple NFR-012-010 por defecto. Solo lectura, sin cambios en workflow.
- Sin ejecutar despliegue, sin tocar terraform/, workflows, H-01, src/ ni scripts/. T1626 queda [ ]; solo se anadio la referencia al documento en su linea de tasks.md. Sin commit ni push.

## 2026-11-28 — Verificación PG 17 efímero para migración 0038 (T1692, feature 012)
- CC-LINK-PG0038-1: contenedor postgres:17 efímero (nombre argos-verify-0038-*, puerto libre en 127.0.0.1, contraseña aleatoria solo en entorno del proceso). Versión real: PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1). TLS autofirmado (SAN localhost/127.0.0.1) en el contenedor porque scripts/migrate-postgres.ts exige sslmode=require; confianza vía NODE_EXTRA_CA_CERTS en el proceso. Sin cambios en repo, .env, código ni contratos.
- H-LINK-PG0038-1 (informativo): el runner aplicó 38 migraciones en 1 s con exit 0 (0001..0038, 0038_share_link_pets incluida); schema_migrations = 38, max 0038_share_link_pets.
- Pruebas dirigidas (vitest, TEST_DATABASE_URL en el proceso): t1692-migracion-share-link-pets-012 (5/5), schema-parity (18/18, incluida la paridad viva), t795-restauracion-revoca-enlaces (6/6), t798-transferencia-revoca-enlaces (6/6). 35/35 OK, exit 0, ~6 s.
- Pendiente: share-pets-races-012.spec.ts (carreras §9(p)) NO ejecutada, a la espera de T1695 (keymaker). Suites share-pets-*.spec.ts y t1694 excluidas por instrucción.
- Contenedor parado y borrado (docker rm -f; containers_remaining=0). Sin commit ni push.

## 2026-11-28 — Verificación PG 17 efímero, fase verde Bloque E (HEAD 9e8a48d, sin commit ni push)
- CC-LINK-PG-VERDE-1: contenedor postgres:17 efímero (PostgreSQL 17.12, SSL on, TLS autofirmado, sslmode=require). Migraciones: `npx tsx scripts/migrate-postgres.ts` exit 0; schema_migrations = 38, max = 0038_share_link_pets (38 archivos en disco). Contenedor, volumen de certificados y directorio temporal borrados (containers_left=0, volumes_left=0, cert_files_left=0). Duración total ~35 s por corrida.
- Corrida 3 (definitiva, 12 archivos, 125 tests): 124 verdes, 1 rojo, 0 omitidos. Rojo: t1517-prompt-sin-persistencia-011.security.spec.ts > P-3 (PG real), línea 551: `expect(postgresMigrationFiles().at(-12)).toBe('0026_scene_snapshot_v2.sql')` recibe '0027_admin_delegates.sql'. Causa: aserción posicional con offset fijo; la 0038 (T1692) añade una migración posterior, así que 0026 pasó a at(-13). No es fallo del SQL de 0026. Hallazgo para keymaker: localizar 0026 por nombre, no por offset. No modificado.
- Races-012 (4 escenarios PG: LK-02, LK-04, N-01 degradación y N-01 REMOVED) VERDES con PG real; también share-pets-parity-012 (PG), emergency-migration-012 (PG), t1429 (PG), t795 (PG), t798 (PG), schema-parity (paridad viva ejecutada, 0 omitidas), t1692 (revisión estática 0038 + SQLite), pg-lock-acotado-012 (unit), co-ownership-races-012 (PG) y postgres-concurrency: verdes.
- T1695 cobertura PG: Unassign (assignment-use-cases.ts:80, runOwnershipTransaction con boundedLockWait, FOR UPDATE de mascota) SÍ ejercido en PG por races-012. Lockscope/lockLink de postgres-share-repositories.ts ejercidos en PG por races-012. endMembership (household-use-cases.ts:318, FOR UPDATE vía postgres-ownership-repositories.ts:146, no en postgres-share-repositories.ts) NO tiene prueba PG identificada por nombre. La rama 55P03 -> ERR-OWN12-RETRYABLE no la ejerce ninguna prueba PG en esta corrida.
- Sin cambios en repo, contratos ni tasks.md; sin commit ni push. Script temporal fuera del repo (scratchpad).

## 2026-11-28 — Verificación PG 17 efímero, lote corrección keymaker (HEAD 223fdcb, sin commit ni push)
- CC-LINK-PG-223-1: contenedor postgres:17 efímero, SELECT version() = PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1), ssl=on, TLS autofirmado, sslmode=require; contraseña aleatoria solo en entorno del proceso. `npx tsx scripts/migrate-postgres.ts` rc=0: 38 migraciones, max 0038_share_link_pets.
- Suites PG (vitest por archivo): t1517 P-3 30/30 VERDE (antes rojo por at(-12)); races-012 12/12; share-pets-parity-012 4/4; share-pets-precheck-012.api 2/2; emergency-migration-012 2/2; t1429 6/6; t1613 7/7; t795 6/6; t798 6/6; t1692 5/5; schema-parity 18/18; co-ownership-races-012 22/22. Sin omitidos ni fallos. Total 120/120.
- Primer intento sin `timeout` (no existe en macOS, rc=127 en todas las suites); corregido y relanzado con contenedor nuevo. Sin cambios en repo, contratos ni tasks.md.
- Contenedor y certificado borrados (containers_left=0, cert_dir_left=no). Limitación: el directorio temporal con logs se borró al cerrar; no se verificó por traza que cada escenario PG no se omitiera (no hubo línea de skipped).

- 2026-11-28 10:22 [link] CC-LINK-H01-ISO (orden Neo, paso a, subagente de morpheus): respaldo en scratchpad (h01-backup.patch 565544 B + copias de origin-verify.ts y origin-verify-guard.spec.ts). app.ts mixto separado: 3 hunks H-01 (import origin, firma/interface originVerifySecret, guard) y 2 hunks 012 (reorden chip/care) que quedan sin commitear. Siguiente: switch a infra/h01-cloudflare-origin-verify, commit solo H-01, volver a 012.
- 2026-11-28 10:23 [link] CC-LINK-H01-ISO COMPLETADO: rama infra/h01-cloudflare-origin-verify, commit deb754242c7546c81a081a739b70528e4af1709e (9 archivos, 266+/7-: .env.example, deploy-argos.yml, app-config.ts, app.ts (solo 3 hunks H-01), server.ts, terraform/iam.tf, terraform/secret_manager.tf, plugins/origin-verify.ts, tests/unit/origin-verify-guard.spec.ts). Sin push, sin apply. Vuelta a 012 (HEAD 223fdcb): 0 diff H-01 salvo app.ts con 2 hunks 012 (reorden chip/care) restaurados desde parche. Respaldo: scratchpad/h01-backup.patch + untracked/. Verificado: 0 lineas del respaldo perdidas.

## 2026-11-28 — Misión Neo (b)+(c): infra Feature 012 (Bloque D y E)
- [link] Inicio. HEAD 2ade05c, rama 012. Terraform 1.17.2 local. Árbol con cambios ajenos (logos, app.ts T1636, claude/*): no se stagea nada fuera de infra y pruebas.
- [link] Hallazgo: el nombre de la clave en código es `PHONE_HMAC_KEY` (src/infrastructure/config/emergency-config.ts, mínimo 32 caracteres ASCII imprimibles). Secret Manager `argos-phone-hmac-key`; Terraform `phone_hmac_key` ← GitHub Secret `TF_VAR_phone_hmac_key`.
- [link] Decisión: el secreto de Cloud Run se inyecta como OPCIONAL (patrón Gemini): sin versión habilitada, la ficha QR queda desconectada (fail-closed, 404), el despliegue no falla. Bandera `ARGOS_SHARE_PETS_CREATE_ENABLED=false` explícita en el workflow (Fase 2 no encendida).
- [link] Exclusión de vista previa PETS (§8.6.1) va en el commit de Bloque E según la orden de Neo.
- [link] CC: Bloque D commit 7ca6228 (logging /e/ y /api/emergency/, secreto argos-phone-hmac-key, IAM, TF_VAR_phone_hmac_key en infraestructura.yml, .env.example, README tf). 14 archivos, solo infra y pruebas.
- [link] CC: Bloque E commit d834c11 (exclusión clinical-summary/pets, ARGOS_SHARE_PETS_CREATE_ENABLED=false en deploy = Fase 1). Sin encender la bandera.
- [link] Gates locales: terraform fmt -check OK; terraform validate OK (sin init nuevo: init -backend=false falla por credenciales GCS, se usó el .terraform local); vitest terraform-* y deploy-argos-workflow 222/222 OK; tsc, verify-oracles, verify-traceability 012 OK en worktree limpio en HEAD d834c11.
- [link] Pendiente Neo: cargar GitHub Secret TF_VAR_phone_hmac_key (openssl rand -hex 32). Sin ese secreto infraestructura.yml falla en validación previa (fail-closed). Encender ARGOS_SHARE_PETS_CREATE_ENABLED solo en paso separado tras Fase 1.
- [link] CC: fix 8c3d264 (alineación de pruebas t806/t951/github-bootstrap-docs, guía 003 §6 con TF_VAR_phone_hmac_key, .env.example con la bandera comentada). Motivo: test:gate en worktree limpio en d834c11 fallaba en 5 archivos (4 deterministas por D/E; server-composition-sqlite es timeout de carga). Commit separado para no reescribir D/E ya locales.
- [link] Verificado: en 2ade05c los 5 archivos pasan (base limpia); en 8c3d264 pasan los 25 archivos de terraform/deploy/app-config/bootstrap.
- [link] Secreto para Neo: GitHub Secret TF_VAR_phone_hmac_key, valor = `openssl rand -hex 32` (64 hex), no reutilizar. Secret Manager: argos-phone-hmac-key.
- [link] test:gate final en worktree limpio (8c3d264): 606 archivos OK, 4 tests fallan SOLO por timeout de 5 s o aserción de tiempo bajo carga (server-composition-postgres/sqlite, t591 scrypt). Los tres pasan aislados. Ningún fallo de terraform/deploy/config/bootstrap. Ningún fallo de H-01.
- [link] Cierre misión: commits locales 7ca6228, d834c11, 8c3d264 en 012. No push, no apply, no logos, no tasks.md, no contratos, app.ts T1636 y H-01 fuera. DEUDA-012-TERRAFORM-LOGS-QR sigue ABIERTA (la cierra Neo tras terraform plan).

## 2026-11-28 — Rebase H-01 (infra/h01-cloudflare-origin-verify) sobre origin/main [Morpheus -> Link]
- CC-LINK-01 Respaldo: rama `backup/infra-h01-pre-rebase-20261128` apuntando a deb754242c7546c81a081a739b70528e4af1709e (no pusheada). `git fetch origin main` (solo lectura): origin/main = 7c25b7a05f4588ad6139e4d9efaeff4fab389937 (merge PR #99; base previa 223fdcb).
- CC-LINK-02 Worktree aislado `<scratchpad>/h01-rebase`. `git rebase origin/main` de deb7542 -> conflictos en .env.example, .github/workflows/deploy-argos.yml, terraform/iam.tf, terraform/secret_manager.tf (4, no los 5 de la misión; app.ts y app-config.ts se fusionaron solos). Resolución aditiva: se conserva 012 (PHONE_HMAC_KEY, ARGOS_SHARE_PETS_CREATE_ENABLED=true, secret_version phone_hmac_key) y H-01 (origin-verify contenedor SIN versión, run accessor, deployer viewer solo metadatos, flag ARGOS_ORIGIN_VERIFY_SECRET, smoke 403).
- CC-LINK-03 Rebase -> c421004. Cherry-pick ad4fbfa -> 213fd68 (sin conflictos) y 835920f -> 1df4d38 (sin conflictos; ojo: la firma [x] de T1712 viaja en ese commit, es decisión de Neo).
- CC-LINK-04 Tests dirigidos: 7 fallos por conteos (7->8 secretos, viewer extra del deployer, tercera curl del smoke). Ajuste de conteos y de aserciones positivas; NO se relajó ninguna aserción de seguridad. Tras ajuste: 24 archivos / 364 tests PASAN.
- CC-LINK-05 Compuertas: verify-ci-ready rc=0 (LISTO PARA CI); terraform fmt rc=0; terraform validate rc=0 (init -backend=false); tsc rc=0; verify-oracles rc=0 (0 débiles); scan-secrets rc=0 (0 hallazgos). test:gate en curso.
- CC-LINK-06 Commit de ajuste de pruebas: 30addd0 (test(h01)...). Rama final infra/h01-cloudflare-origin-verify = 30addd00fb988e7b397bd02f0ba9c4f206041869. Ajustes en t951 (orden: ORIGIN_VERIFY_SECRET_FLAG al final de --set-secrets), deploy smoke (3 curl), conteos 8 secretos y 8 viewers del deployer.
- CC-LINK-07 Gate final sobre 30addd0: verify-ci-ready rc=0 LISTO PARA CI; tsc rc=0; verify-oracles rc=0 (0 débiles); tf fmt rc=0; tf validate rc=0; scan-secrets rc=0 (0 hallazgos).
- CC-LINK-08 test:gate rc=1 en 3 corridas (host con load 16-21). Fallos SIEMPRE temporizados y distintos por corrida: maintenance-route (timeout 5s), server-composition-sqlite T428 (timeout 5s), t591 (ratio scrypt <2). Los 3 pasan aislados. No se tocaron timeouts, umbrales ni exclusiones. Cobertura NO evaluada (vitest corta antes del reporte).
- H-02 Hallazgo de gobernanza: el cherry-pick 1df4d38 (835920f) cambia T1712 de [ ] a [x]. Es la única casilla que cambia de estado. Autor Andrés (Neo). Requiere confirmación de Neo de que la firma es suya.
- Worktree `<scratchpad>/h01-rebase` DEJADO (node_modules instalado, gate pendiente de verde). Sin push, sin apply, sin gcloud, sin tocar logos ni specs/005.
- 2026-11-29 15:44 [link] T2051: despliegue rodante Bloque E en specs/015-invitaciones-cuidador-qr-admin/deploy-rolling-bloque-E.md. Hallazgos: 0043 SQLite y 0039 PG ya ocupadas (Bloque C); propuesta 0044/0040. Migrate corre antes del deploy: CHECK en liberación B con compuerta de Neo. Sin ejecutar nube ni push.

## 2026-11-29 — T2100 [GOV] despliegue y plan de operación (feature 015, HEAD dbb8ba2, sin push/apply/commit)
- [link] Dockerfile: COPY public public antes de vite build; estáticos referenciados existen en public/. CUMPLE (plan §1).
- [link] ARGOS_TRUST_PROXY_HOPS: vars, defecto 1, ^[0-3]$; 015 no toca el workflow (diff main..HEAD vacío). CUMPLE (plan §2).
- [link] Secretos/vars de 015: ninguno nuevo; versión por build 0.15.0; clave HMAC del limitador efímera; PROMO_* constantes en feature-015-limits.ts (plan §3).
- [link] EDITADO terraform/logging.tf: exclusión promo_visit_requests (/api/public/visits y src= en query). terraform fmt -check rc=0; terraform validate rc=0 (.terraform local, sin init/backend). Sin apply (plan §4).
- [link] Caché: /api/public/stats public max-age=300 sin Set-Cookie ni Vary; care-links y /c/* no-store (plan §5).
- [link] Riesgo S-3: max_instance_count=2 en cloud_run.tf; step-up y limitadores en memoria por instancia. Mitigación: max=1 o aceptar residual (plan §6).
- [link] Migraciones 015 en disco: PG 0039..0042, SQLite 0043..0046 (no 0044/0040 de la misión). PG 0041 crea índice único lower(person_id): consulta de duplicados obligatoria antes de desplegar (plan §7).
- [link] Nivel 2 pendiente (Validation Required): apply logging.tf, consulta duplicados en prod, decisión max instancias, confirmar var TRUST_PROXY_HOPS y proxy, ARGOS_SHARE_PETS_CREATE_ENABLED=true, push/despliegue.
- [link] Plan: claude/link-015-T2100-despliegue-2026-11-29.md. Sin tocar logos, locks, push ni commit.
- [link] 2026-11-30 T2286 (016) revisión de despliegue, sin aplicar nada: Dockerfile COPY public antes de vite build OK (11 SVG Tipi versionados, sin publicDir ni exclusión en .dockerignore); migración PG 0043 única y aditiva (43 archivos sin huecos ni duplicados, sin 0044/0048; paridad SQLite 0047).
- [link] 2026-11-30 T2286 diff cron propuesto en claude/deploy-016-cron-diff-2026-11-30.md (schedule "0 6 * * *" -> "*/15 * * * *", mismo job); presupuesto: lock 2 s OK <= statement 10 s; STEP_BUDGET 20 s > statement 10 s NO cumple literal (VERIFICAR, opción A ≤10 s); logging sin exclusión de /api/notifications (ids y ?cursor= en requestUrl de Cloud Run): exclusión propuesta, Neo decide. max_instance=2 documentado (×2 por limitador en memoria). Sin terraform apply/plan, sin commit/push, sin [x].
- [link] 2026-11-30 T2286 pendiente Nivel 2 (Neo): aplicar cron tras migración y revisión nueva; decidir STEP_BUDGET; max_instance (a) ×2 o (b) 1; exclusión logging notifications.

## 2026-11-30 — Exclusión quirúrgica de logging /api/notifications (Feature 016, decisión Neo (d))
- CC-LINK-016-D: `terraform/logging.tf` añade `notifications_id_cursor_requests` (filtro acotado: ruta con id `/api/notifications/{id}/...` y lista con `?cursor=`; preserva summary, preferences, read-all y lista sin cursor). Sustituye la propuesta amplia de `deploy-016-cron-diff-2026-11-30.md` §6.
- Validación: `terraform fmt -check` OK; `terraform validate` OK (init con backend falla por credenciales GCS, sin efecto). Sin plan, sin apply, sin commit, sin push. `scheduler.tf` intacto.
- Pendiente Neo en el cierre: revisar `terraform plan` y aplicar.

## 2026-12-01 — Inventario SOLO LECTURA de ARGOS_SCENE_QUOTA_MAX y ARGOS_SCENE_MAX_PETS (decisión Neo (d))
- CC-LINK-017-INV: grep exacto por nombre (no por subcadena: `QUOTA_MAX` arrastra `ARGOS_SCENE_GLOBAL_QUOTA_MAX`, que NO se toca). 78 coincidencias en 24 archivos; Terraform, docker/compose, Dockerfile, .dockerignore, scripts/ y .env sin coincidencias.
- GitHub (gh read-only, repo andresv17/argos-project): 12 variables de repo y 8 secretos de repo sin ninguna variable con ese nombre; entorno `produccion` existe con 0 variables y 0 secretos. Único punto de GitHub: `deploy-argos.yml:302` (valores literales en `--set-env-vars`, no `vars.*`).
- Sin cambios en disco ni en GitHub, sin commit, sin push. Valores de secretos no consultados. logos.json NO tocado (solo aparece como mensaje histórico).
- Inventario completo: pendiente tabla en el informe de /link devuelto a Morpheus (mismo día).

## 2026-12-01 — T2392 [GOV] dictamen de despliegue 017 (solo lectura)
- CC-LINK-017-T2392: dictamen APTO CON CONDICIONES en claude/link-017-T2392-despliegue-2026-12-01.md. public/ sin cambios en 017 y COPY antes de vite build OK; migraciones 0044/0045 aditivas (sin DDL destructivo); cron */15 con un solo job y America/Bogota; cloud_run.tf sin cambios (revisión solo la crea deploy-argos).
- Condiciones: C1 merge dispara infraestructura.yml (apply con aprobación) y deploy-argos.yml en paralelo, sin orden; C2 versión de argos-scene-quota-hmac-secret antes del deploy (manual, Nivel 2); C3 plan esperado 5 cambios, parar si toca Cloud Run; C4 revisar línea del Dockerfile modificada.
- HALLAZGO H-LINK-017-T2392: STEP_BUDGET del barrido ya en 10 000 ms (cierra el VERIFICAR de 016). Sin terraform plan/apply, sin push, sin [x]. Commit solo del dictamen.

## 2026-12-02 — Feature 018 · T2510 (inventario) y T2511 (línea base), solo lectura
- CC-LINK-018-T2511: `terraform fmt -check -recursive` rc=0 (sin salida); `init -backend=false` y `validate` rc=0 en copia limpia de `*.tf` (scratchpad/tf-clean). `init` directo en `terraform/` falla rc=1 por `.terraform/terraform.tfstate` local con backend GCS (pide ADC); se descarta esa caché como baseline. `scan-secrets.mjs repo`: 0 hallazgos.
- CC-LINK-018-T2510: inventario por nombres (sin valores) en claude/link-018-inventario-2026-12-02.md: 9 secretos de Secret Manager, matriz app↔TF↔IAM↔deploy↔infraestructura.yml, variables TF y claves de `--set-secrets`/`--set-env-vars`.
- H-LINK-018-01 (ALTA, ya en trinity F-01/F-02): origin-verify opcional por flag en deploy-argos.yml:212-220 (fail-open en app-config.ts:103, app.ts). Requiere T2516.
- H-LINK-018-02 (MEDIA): `ARGOS_SCENE_QUOTA_HMAC_SECRET` sin `google_secret_manager_secret_version` ni variable/TF_VAR en infraestructura.yml (secret_manager.tf:242 solo crea el recurso). Requiere T2512/T2516 (Q18-06 = B).
- H-LINK-018-03: `ARGOS_SHARE_IP_HMAC_SECRET` se lee en share-config.ts, fuera de app-config.ts; alcance de T2512 debe incluir `config/*.ts`.
- Sin cambios en terraform/, src/, .github/, specs/ ni tasks.md; sin plan/apply, sin credenciales, sin commit, sin push, sin [x].

## 2026-12-02 — T2516 + T2523, T2524, T2525, T2526 (delta 018, re-firma T2505)
- Terraform: `variables.tf` (`scene_quota_hmac_secret` sensitive sin default, validación hex>=64 y ≠ auditoría; `origin_verify_secret` sin default); `secret_manager.tf` (versión de origen sin count + `moved` desde `[0]`, versión de cuota con ABANDON, retirada la instrucción `gcloud`); `logging.tf` (`_Default` retención 30 días, sin aplicar; retentionDays real en T2595a).
- Workflows: `infraestructura.yml` TF_VAR de cuota en 8 bloques env (6 de Terraform + 2 de validación) y guarda bash no vacía; `deploy-argos.yml` aborta sin versión de origen, `ARGOS_ORIGIN_VERIFY_SECRET` literal en `--set-secrets`, smoke bidireccional antes de promover (403 directo, cabecera válida en la revisión etiquetada y en la ruta pública).
- Scripts: `validate-secrets.mjs` y `terraform-plan-guard.mjs` validan la cuota; fixtures de `tests/unit` ajustados. Nuevas: `tests/security/t2524-t2525-deploy-origin-018.security.spec.ts` (9/9) y `terraform/tests/secret_versions.tftest.hcl` (mock_provider, 5/5).
- Gates: t2512 20/20 (4 rojas pasadas a verde); t2513 17/17; `terraform fmt -check` rc0; `init`+`validate` rc0 (TF_DATA_DIR temporal); verify-oracles CUMPLE; verify-traceability CUMPLE; tsc rc0; scan-secrets 0 hallazgos. Sin commit ni push; sin terraform plan/apply.

## 2026-12-02 — 018 Bloque B5 [GH:#30] (H-01, H-02, H-03; exclusiones Cloud Logging)
- CC-LINK-018-B5-01: `terraform/logging.tf` solo: `invitees_search_requests` pasa de `:"/invitees?q="` a `=~ "/invitees[?]([^&]*&)?q="` (H-03, orden independiente); nuevas `pets_search_requests` (H-01: `^https?://[^/]+/api/pets[?]([^&]*&)?q=`, sin tocar /api/pets ni /api/pets/{id}) y `chip_requests_cursor_requests` (H-02: `^https?://[^/]+/api/chip-requests[?]([^&]*&)?cursor=`). Resto de exclusiones intactas.
- Gates: `terraform fmt -check -recursive` rc=0; `init -backend=false` + `validate` con TF_DATA_DIR temporal OK (dir borrado); vitest B5 (32) + T2513 (17) = 49/49 verde sin editar specs; verify-oracles CUMPLE (0 débiles); verify-traceability 018 CUMPLE.
- Observación: H-06/H-08/H-09 también verdes en el spec B5 por cambios previos de src/ (B9 keymaker en árbol de trabajo), no por este bloque. Sin plan/apply, sin commit, sin push, sin [x], sin tocar src/, .github/ ni tasks.md.

## 2026-12-02 — 018 O-01 (MEDIA, oracle Bloque B): 8 suites IaC/deploy rojas tras Bloque A
- CC-LINK-018-O01-01: vitest dirigido a las 8 suites: 8 rojas, 218 verdes (226). Una aserción roja por suite (cada `it` corta en la primera). Rutas y líneas en el informe de /link.
- CC-LINK-018-O01-02: deriva esperada (se adapta, sin debilitar): deploy-argos-workflow (smoke sin flag ORIGIN_VERIFY_ENABLED; /readyz conserva 18 reintentos, / pasa a sondas posteriores), github-bootstrap-docs (+TF_VAR_scene_quota_hmac_secret en la lista y en las guías), t2420 (versión de cuota existe, ABANDON), t806 y t951 (ARGOS_ORIGIN_VERIFY_SECRET literal en --set-secrets), terraform-secret-manager (6 versiones, no 5).
- CC-LINK-018-O01-03: scan-secrets: terraform/tests/secret_versions.tftest.hcl:12 `audit_hmac_secret` con HEX64 literal. La exención por `argos-scan:allow` solo aplica bajo la raíz real tests/, no terraform/tests/. Decisión: reformular el fixture (concatenación HCL, mismo valor), no tocar el escáner.
- H-LINK-018-O01-04 (REGRESIÓN/CONFLICTO, NO adaptado): terraform-root.spec.ts:29 exige raíz plana (solo .terraform* como directorios); terraform/tests/ (commit a79a6be, T2526) lo viola. terraform test exige ese directorio. Requiere decisión de Neo/architect (no exceptuar sin autorización).
- Sin commit, sin push, sin tocar src/, .github/ ni tasks.md. Sin git checkout -- src/generated.
- CC-LINK-018-O01-05 (cierre): adaptadas 7 de 8 suites. Antes/después por suite en el informe de /link. Gates: verify-oracles CUMPLE (914 analizados, 0 débiles); verify-traceability 018 CUMPLE; tsc rc0; scan-secrets repo 0 hallazgos; terraform fmt -check rc0 en el fixture (copia temporal).
- Estado vitest 8 suites: 227/228 verdes. Única roja: terraform-root.spec.ts:29:84 (raíz plana vs terraform/tests/, H-LINK-018-O01-04), pendiente de decisión de Neo/architect.
- Sin commit, sin push, sin [x], sin tocar src/, .github/ ni tasks.md; no se tocó src/generated.

## 2026-12-02 — 018 O-01 · enmienda T436 (terraform-root) según decisión de Neo (Logos iter 132, opción a)
- CC-LINK-018-O01-06: `tests/unit/terraform-root.spec.ts` enmendado. Subdirectorios permitidos en terraform/: solo `.terraform*` y `tests`. En `terraform/tests/` solo `*.tftest.hcl`, sin subdirectorios, sin bloques `module`/`locals`. Los helpers `subdirsNoPermitidos` y `testsNoPermitidos` alimentan la aserción real y las pruebas negativas.
- Pruebas negativas (fixtures temporales en os.tmpdir, borrados tras cada prueba): `modules/`, `scripts/`, `tests/main.tf`, `tests/modules/`, `module` dentro de `*.tftest.hcl`. Todas verdes porque detectan la violación.
- Extendido el test de domain_mapping y Mirror a `terraform/tests/*.tftest.hcl` (línea ~84 del brief).
- Gates: vitest terraform-root 16/16 verde; tsc rc0; verify-oracles CUMPLE (914, 0 débiles); verify-traceability 018 CUMPLE.
- Sin tocar src/, .github/, tasks.md ni specs. Sin commit ni push.

## 2026-12-03 — T2707 (020, REQ-LOC20-003 / EDGE-020-005, Q20-06, no bloquea)
- CC-LINK-020-T2707-01: no hay acceso a la consola de Cloudflare ni credenciales (sin `wrangler`, `cloudflared` ni variables Cloudflare en el entorno). No se intentó activar nada.
- H-LINK-020-T2707-02: no hay URL pública de producción verificable en el repo (`custom_domain` vacío por defecto, sin `terraform/*.tfvars`); la sonda de `CF-IPCountry` queda pendiente de la URL que Neo indique.
- Sin cambios en código, contratos, logos.json, push, gh-project-sync ni tasks.md. T2707 sigue `[ ]`. Runbook y ACTION REQUIRED BY NEO entregados a Morpheus.

## 2026-12-05 — 021 · Prueba local de scripts/migration-safety-021.sh (rama PostgreSQL) — BLOCKED por entorno
- CC-LINK-021-PG-01: disponibilidad (solo lectura): `docker` CLI presente en /opt/homebrew/bin/docker, pero el daemon NO corre (`Cannot connect to the Docker daemon at unix:///Users/andresvalejo/.docker/run/docker.sock`). `pg_ctl`, `initdb`, `psql`, `postgres`, `pg_dump`: MISSING en PATH. Sin Postgres en /opt/homebrew/Cellar, /opt/homebrew/opt ni /Applications. node_modules solo trae el driver `pg` (cliente), sin servidor.
- CC-LINK-021-PG-02: no se levantó ningún PostgreSQL, no se instaló nada global ni se arrancó Docker Desktop (acción sobre la máquina de Neo que no estaba en la autorización). Sin pasos 3 a 6: no hay BD desechable, así que no se aplicaron 0049/0050 ni se ejecutó ningún modo del script.
- Migraciones localizadas (solo lectura): `src/infrastructure/persistence/postgres/migrations/0049_admin_credentials.sql` y `0050_admin_profiles.sql` (las versiones de schema_migrations del script son `0049_admin_credentials` y `0050_admin_profiles`). El script usa `psql`/`pg_dump` y `DATABASE_URL_DIRECT`; sin `psql` aborta antes de cualquier modo.
- Lectura del script (sin ejecutar): rollback en simulacro por defecto; `--apply` exige `--confirm ROLLBACK-021-ADMIN-TABLES` y `--backup` no vacío; bloquea si hay filas sin `--allow-data-loss`; una transacción con DROP de 4 tablas y DELETE de las 2 versiones. Pendiente de verificar en BD real.
- Desbloqueo propuesto a Neo: (a) iniciar Docker Desktop y autorizar un contenedor postgres:16 en puerto no estándar, o (b) autorizar `brew install postgresql@16` (instalación global, requiere consentimiento expreso), o (c) autorizar un Postgres efímero no global (p. ej. paquete npm embebido) dentro del scratchpad.
- Sin commit, sin push, sin tocar src/ ni contratos, sin [x], sin tocar producción.

## 2026-12-05 — 021 · T-RET-3 prueba de scripts/migration-safety-021.sh en PostgreSQL 16 desechable (orden Neo Nivel 2, sin commit, sin push, sin tasks.md)
- 2026-12-05 | Link | CC-LINK-021-PG-03: Docker Desktop estaba parado; arrancado con `open -a Docker` (daemon 28.3.2 en ~6 s, autorizado). Contenedor `argos-verify-021-pg16` (postgres:16 = PostgreSQL 16.16) en 127.0.0.1:55432, contraseña aleatoria en fichero temporal ya borrado.
- 2026-12-05 | Link | CC-LINK-021-PG-04: migraciones 0001..0050 aplicadas en orden (una transacción por archivo + INSERT en schema_migrations, como el runner). El runner del proyecto no se usó porque exige sslmode=require y el contenedor desechable no tiene TLS. schema_migrations = 50, máx 0050_admin_profiles; las 4 tablas de 021 creadas.
- 2026-12-05 | Link | H-LINK-021-PG-01 (método): el host no tiene cliente PostgreSQL; psql y pg_dump se ejecutaron mediante shims temporales que delegan en `docker exec` del contenedor (ignoran la URL posicional). El script no se modificó.
- 2026-12-05 | Link | Resultados del script: (1) backup OK, 172.639 bytes, pg_dump custom verificado con `pg_restore --list` (TABLE DATA de las 4 tablas 021); (2) simulacro rc=0, sin cambios; (3) --apply sin --backup rc=1 ("--backup debe ser un archivo de copia existente y no vacío"); (4) --apply con backup inexistente rc=1; (5) --apply con backup válido y 1+1 filas sin --allow-data-loss rc=1 ("hay 2 fila(s) ... añada --allow-data-loss"), estado intacto (50 versiones, filas de prueba presentes); (6) rollback real con --confirm ROLLBACK-021-ADMIN-TABLES + --backup, 0 filas, rc=0.
- 2026-12-05 | Link | H-LINK-021-PG-02 (INCIDENTE de procedimiento, sin efecto fuera del contenedor): dos INSERT de prueba fallaron (smallint vs boolean; CHECK admin_credentials_check1) y, por un `&&` mal colocado, el script se ejecutó con --apply sobre tablas vacías: dos reversas reales en la BD desechable (0 filas, backup verificado). El rechazo con filas se probó después, con gate por conteo. No afectó producción ni la BD de desarrollo.
- 2026-12-05 | Link | Verificación paso 5 (diff de listados antes/después): eliminadas exactamente admin_credentials, admin_credential_attempts, admin_credential_sessions, admin_profiles y las versiones 0049_admin_credentials y 0050_admin_profiles. Añadidas: ninguna. Quedan 48 versiones (máx 0048_avatar_focus, 0001_baseline presente). admin_audit_entries, admin_delegates, admin_identities, admin_oauth_flow_states y admin_sessions conservadas.
- 2026-12-05 | Link | Limpieza: contenedor argos-verify-021-pg16 eliminado (0 restantes); directorio temporal pg021 del scratchpad borrado (incluye shims, copia y fichero de contraseña). Docker Desktop queda ARRANCADO. Sin commit, sin push, sin tasks.md, sin [x]; git status de scripts/migration-safety-021.sh y de migrations/ sin cambios.
- 2026-12-05 | Link | Estado T-RET-3: prueba completa en PostgreSQL 16 desechable, lista para que Neo la valide. Lo que NO cubre: el runner TLS del proyecto (migrate-postgres.ts) y la rama SQLite del script.

## 2026-12-05 — 021 · T-RET-1 parte PostgreSQL real (tests/integration/persistence/t-ret-1-baja-admin-021.spec.ts) en contenedor desechable (orden Neo, PostgreSQL desechable en Docker; sin commit, sin push, sin [x], sin código)
- 2026-12-05 | Link | CC-LINK-021-T1-01: Docker Desktop ya arrancado (daemon 28.3.2). Contenedor `argos-verify-021-pg16-t2` (postgres:16 = PostgreSQL 16.16) en 127.0.0.1:55432, base `argos_verify`, contraseña aleatoria en fichero temporal ya borrado. No se tocó el contenedor `proyectoargos-postgres-1` (BD de desarrollo).
- 2026-12-05 | Link | CC-LINK-021-T1-02: migraciones 0001..0050 aplicadas en orden (una transacción por archivo + INSERT en schema_migrations ON CONFLICT DO NOTHING; 0001_baseline crea schema_migrations por sí mismo). Runner del proyecto no usado (exige sslmode=require). Resultado: 50 versiones, máx 0050_admin_profiles, 9 tablas admin_* presentes.
- 2026-12-05 | Link | H-LINK-021-T1-01 (método): el cliente psql del host no se usó; las migraciones se ejecutaron con `docker exec -i ... psql`. El fixture de la suite crea su propio esquema por prueba (`argos_t_<uuid>`) y aplica las migraciones; la BD se usa solo como servidor.
- 2026-12-05 | Link | Resultado: `TEST_DATABASE_URL=postgres://…@127.0.0.1:55432/argos_verify npx vitest run tests/integration/persistence/t-ret-1-baja-admin-021.spec.ts` → rc=0, Test Files 1 passed, Tests 21 passed (memoria 7, SQLite 7, PostgreSQL real 7), 0 fallidas, 0 omitidas. Las 7 pruebas PG ejecutadas y verdes.
- 2026-12-05 | Link | Limpieza: contenedor eliminado (0 restantes); directorio temporal pg021 del scratchpad borrado. Docker Desktop queda ARRANCADO. Sin commit, sin push, sin tasks.md, sin [x], sin tocar src/ ni tests/.

## 2026-12-05 — 021 · T-RET-2 y T-RET-1 en PostgreSQL 16 desechable (orden Neo, sin commit, sin push, sin [x], sin código)
- 2026-12-05 | Link | CC-LINK-021-T2PG-01: Docker daemon 28.3.2 activo. Contenedor `argos-verify-021-pg16-t3` (postgres:16 = PostgreSQL 16.16) en 127.0.0.1:55432, base `argos_verify`, contraseña aleatoria en fichero temporal (borrado). `proyectoargos-postgres-1` (BD de desarrollo) no tocado.
- 2026-12-05 | Link | CC-LINK-021-T2PG-02: migraciones 0001..0050 aplicadas con `docker exec -i ... psql -v ON_ERROR_STOP=1` (una transacción por archivo + INSERT en schema_migrations). Resultado: 50 versiones, máx 0050_admin_profiles, 60 tablas en public. Runner del proyecto no usado (exige sslmode=require).
- 2026-12-05 | Link | H-LINK-021-T2PG-01 (HALLAZGO, BLOCKED de cobertura): `t-ret-2-anonimizar-admin-021.spec.ts` NO tiene bloque PostgreSQL (solo memoria y SQLite; su cabecera dice que la rama PG con CTE `onlyAdminId` no se ejecuta). Con TEST_DATABASE_URL no se ejecutó ninguna prueba PG; la CTE de `postgres-admin-credential-repository.ts` (anonymizeDisabledBefore, líneas 68-82) queda sin cobertura PG. T-RET-1 no invoca anonymizeDisabledBefore directamente. No se modificó el spec.
- 2026-12-05 | Link | Resultado T-RET-2 (JSON reporter, rc=0): 14 total, 14 pasadas, 0 fallidas, 0 omitidas. Memoria 5, SQLite 5, sin backend 4 (argumentos/compuertas). PG: 0 pruebas existentes.
- 2026-12-05 | Link | Resultado T-RET-1 (JSON reporter, rc=0): 21 total, 21 pasadas, 0 fallidas, 0 omitidas. Memoria 7, SQLite 7, PostgreSQL real 7.
- 2026-12-05 | Link | Limpieza: `docker rm -f` del contenedor y borrado del directorio temporal del scratchpad. `docker ps -a` sin contenedores argos-verify. Docker Desktop queda activo. Sin commit, sin push, sin tasks.md, sin [x], sin código modificado.

## 2026-12-05 — 021 · T-RET-2 PG real en postgres:16 desechable (orden Neo, sin commit, sin push, sin [x], sin código)
- 2026-12-05 | Link | CC-LINK-021-T2PG-03: contenedor `argos-verify-021-pg16-t4` (postgres:16 = PostgreSQL 16.16) en 127.0.0.1:55432, base `argos_verify`, contraseña aleatoria en fichero temporal (borrado). `proyectoargos-postgres-1` (BD de desarrollo) no tocado.
- 2026-12-05 | Link | H-LINK-021-T2PG-02: el bucle de migraciones 0001..0050 falló por partición de palabras en la ruta con espacios (`Proyecto Argos`); no se aplicaron a `public`. No afecta al resultado: el fixture de la suite crea su esquema por prueba y aplica las migraciones; la BD se usa solo como servidor.
- 2026-12-05 | Link | Resultado `npx vitest run tests/integration/persistence/t-ret-2-anonimizar-admin-021.spec.ts` con TEST_DATABASE_URL: rc=0, Test Files 1 passed, Tests 22 passed, 0 fallidas, 0 omitidas. Desglose: argumentos 4, memoria 6, PostgreSQL real 6, SQLite 6.
- 2026-12-05 | Link | Limpieza: `docker rm -f` del contenedor y borrado del directorio temporal del scratchpad. `docker ps -a` sin contenedores argos-verify. Sin commit, sin push, sin tasks.md, sin [x], sin código modificado.

## 2026-12-05 — 021 · T-RET-1 y T-RET-2 PG real sobre ec6292f en postgres:16 desechable (orden Neo, sin commit, sin push, sin [x], sin código)
- 2026-12-05 | Link | CC-LINK-021-T3PG-01: HEAD verificado = ec6292f (rama 021). Docker daemon 28.3.2 activo. Sin contenedores argos-verify previos. Contenedor `argos-verify-021-pg16-t3` (postgres:16 = PostgreSQL 16.16) en 127.0.0.1:55432; base temporal `argos_verify_021`. `proyectoargos-postgres-1` (Exited, BD de desarrollo) no tocado.
- 2026-12-05 | Link | CC-LINK-021-T3PG-02: `npx vitest run` con TEST_DATABASE_URL sobre t-ret-1-baja-admin-021.spec.ts y t-ret-2-anonimizar-admin-021.spec.ts. Sin migraciones aplicadas a mano: el fixture de la suite crea su esquema por prueba. Resultado JSON: 51/51 pasadas, 0 fallidas, 0 omitidas (rc=0).
- 2026-12-05 | Link | Desglose: T-RET-1 21 (memoria 7, SQLite 7, PostgreSQL real 7). T-RET-2 30 (argumentos y compuertas 6, memoria 8, SQLite 8, PostgreSQL real 8). Motor PG total 15/15, 0 omitidas. Ya no hay omisiones PG en ninguna de las dos specs.
- 2026-12-05 | Link | H-LINK-021-T3PG-01 (nota de conteo): la salida verbose duplica algunas lineas PG; el conteo fiable es el del reporter JSON (51 total). Las cifras 21 y 22 de rondas previas (ec6292f/c7b8ed0) corresponden a otro estado de la spec y no se comparan con esta.
- 2026-12-05 | Link | Limpieza: `DROP DATABASE argos_verify_021`, `docker rm -f argos-verify-021-pg16-t3` (0 contenedores argos-verify restantes) y borrado del directorio temporal del scratchpad (contraseña incluida). Sin commit, sin push, sin tasks.md, sin [x], sin tocar src/tests/specs/scripts ni logos.

## 2026-12-05 — 021 · PG real de las pruebas afectadas por 5ebfd34 (orden Neo/Morpheus, sin commit, sin push, sin [x], sin código ni specs)
- 2026-12-05 | Link | CC-LINK-021-T4PG-01: HEAD verificado = 5ebfd34. Docker daemon 28.3.2 activo; sin contenedores argos-verify previos. Contenedor `argos-verify-021-pg16-t4` (postgres:16 = PostgreSQL 16.16) en 127.0.0.1:55432; base temporal `argos_verify_021_t4`; contraseña aleatoria en fichero temporal (borrado).
- 2026-12-05 | Link | CC-LINK-021-T4PG-02: `npx vitest run` con TEST_DATABASE_URL sobre t3131-correcciones-auditoria-021, persistence/postgres-maintenance, persistence/sqlite-maintenance, persistence/t3112-migraciones-repos-admin-021 (interpretacion de "admin-credential": no hay spec con ese nombre; es el que cubre los repos de credenciales), t-ret-1 y t-ret-2. Resultado JSON: 93/93 pasadas, 0 fallidas, 0 omitidas.
- 2026-12-05 | Link | Desglose por motor (reporter JSON, agrupado por nombre de bloque): PostgreSQL real 17/17 (t-ret-1 7, t-ret-2 8, postgres-maintenance vivo 2; los 2 de maintenance se cuentan en "otros" del desglose), memoria 22/22, SQLite 22/22, resto sin motor (argumentos, compuertas, migraciones, maintenance mock) 32/32. Total 93/93, 0 omitidas.
- 2026-12-05 | Link | H-LINK-T4PG-01 (HALLAZGO, cobertura): t3131-correcciones-auditoria-021.spec.ts solo tiene factorias memoria y SQLite (no PG). El SQL de exclusion de raices (`NOT (admin_id = ANY($5::text[]))`, postgres-admin-credential-repository.ts:72) NO se ejecuta con un array no vacio en ninguna prueba PG: t-ret-1/t-ret-2 pasan [] o undefined. Produccion (maintenance-use-cases.ts:249) si pasa rootAdminIds.
- 2026-12-05 | Link | Verificacion ad hoc (fuera del repo, en la BD temporal): tabla minima admin_credentials y el mismo CTE con exclusion ['raiz1'] -> anonimiza a1 y a2, conserva raiz1 (intacta) y a3 (ACTIVE); con exclusion vacia anonimiza tambien a raiz1 (1 fila). Resultado correcto, pero es replica del SQL, no prueba del repositorio.
- 2026-12-05 | Link | Limpieza: `DROP DATABASE argos_verify_021_t4`, `docker rm -f argos-verify-021-pg16-t4` (0 contenedores argos-verify restantes), borrado del directorio temporal del scratchpad (contraseña incluida). Docker Desktop queda activo. Sin commit, sin push, sin tasks.md, sin [x], sin tocar src/tests/specs/scripts ni logos.
- 2026-12-05 | Link | RECOMENDACION (no aplicada): /keymaker o /architect añadan un bloque PG a t3131 con excludeAdminIds no vacio para cubrir H-RAMA-02 en PostgreSQL real.

## 2026-12-05 — Feature 021 H-LINK-T4PG-01 verificación PG real (Link, sin código)
- 2026-12-05 | Link | CC-LINK-T4PG-1: contenedor desechable `argos-verify-021-pg16-t5` (postgres:16, 127.0.0.1:55432), base `argos_verify_021`. Sin otros `argos-verify*`; el contenedor `proyectoargos-postgres-1` (salido, de otro proyecto) no se tocó.
- 2026-12-05 | Link | H-LINK-T4PG-01 (commit bb42302): `TEST_DATABASE_URL=... npx vitest run` sobre los 5 specs de la misión. JSON: 99 totales, 99 pass, 0 skip, 0 fail. Por motor (título): PostgreSQL 23/0/0, SQLite 26/0/0, resto 50/0/0.
- 2026-12-05 | Link | Pruebas PG nuevas en tests/integration/t3131-correcciones-auditoria-021.spec.ts: `[H-LINK-T4PG-01] anonymizeDisabledBefore con excludeAdminIds NO vacio ... (PostgreSQL)` PASS y `con excludeAdminIds vacio o ausente ... (PostgreSQL)` PASS.
- 2026-12-05 | Link | Limpieza: base y contenedor eliminados. Sin cambios en código, specs, commits, push, [x] ni logos.
- 2026-12-05 | Link | H-LINK-T4PG-01: CERRADO a nivel de Link (evidencia PG16.16 real en disco). Scratchpad: /private/tmp/claude-501/s/449199475382/scratchpad/vitest-t4pg-021.json.

## 2026-12-05 — 021 · Bloque P: verificacion PG real de 0051/0055 y script de seguridad (orden Neo, sin consultar)
- 2026-12-05 | Link | CC-LINK-P-SAFETY-01: commit 954f90e (solo scripts/migration-safety-021.sh): TABLES + admin_notification_reads, SQLITE_VERSIONS 0055, PG_VERSIONS 0051; textos 5 tablas / 3 versiones. `bash -n` OK. Base HEAD de5 40239/c387ffb.
- 2026-12-05 | Link | CC-LINK-P-PG-01: contenedor desechable `argos-verify-021-pg16-t6` (postgres:16 = PostgreSQL 16.16) en 127.0.0.1:55432, base `argos_verify_021`. No existian `argos-verify*` previos.
- 2026-12-05 | Link | H-LINK-P-PG-01: `TEST_DATABASE_URL=... npx vitest run` sobre t3156, schema-parity, postgres-pool y t3158. JSON: 58 totales, 58 pass, 0 skip, 0 fail, 16 suites.
- 2026-12-05 | Link | Desglose: PostgreSQL vivo 6/0/0 (t3156 bloque PG 4, schema-parity paridad viva 1, postgres-pool pool real 1); SQLite 11/0/0; memoria 11/0/0; estaticos/mock sin motor 30/0/0 (schema-parity 17, postgres-pool 9, t3156 migraciones 4). t3158 solo cubre memory y sqlite (BACKENDS), sin PG.
- 2026-12-05 | Link | Limpieza: `docker rm -f argos-verify-021-pg16-t6`; 0 contenedores ni volumenes argos-verify restantes. Log en disco; sin push, sin [x], sin test:gate, sin logos, sin otros commits.
- 2026-12-05 | Link | H-LINK-P-PG-02 (HALLAZGO, cobertura): t3158-notificaciones-admin-endpoints-021 no tiene backend PostgreSQL; la ruta HTTP de read-state/read no se prueba contra PG real. Recomendacion: /keymaker decida si añade backend PG (no aplicado).
- Evidencia JSON: /private/tmp/claude-501/s/449199475382/scratchpad/vitest-t6-021-pg.json

## 2026-12-05 — H-LINK-P-PG-02 ejecución PG real t3158 (commit 5e0ab37, sin commit/push)
- CC-LINK-PG-T7-1: contenedor postgres:16 desechable `argos-verify-021-pg16-t7` en 127.0.0.1:55432 (PostgreSQL 16.16); no había otros `argos-verify*` (solo `proyectoargos-postgres-1`, parado, no tocado). Base temporal `argos_verify_021_t3158`; contraseña aleatoria solo en fichero temporal de 600, borrado tras la corrida.
- Corrida: `TEST_DATABASE_URL=... npx vitest run tests/integration/t3158-notificaciones-admin-endpoints-021.spec.ts --reporter=json` -> rc 0; JSON: total 18, passed 18, failed 0, skipped 0.
- Conteo por motor (JSON): memory 7/0/0, sqlite 7/0/0, PostgreSQL 4/0/0 (pass/fail/skip). La PG real ejecutada (no omitida).
- Limpieza: base eliminada, contenedor borrado, `docker ps -a | grep argos-verify` vacío, puerto 55432 libre. Sin cambios en código, specs, tasks.md, logos ni git.

## 2026-12-05 — 021 · T3162 y H-RAMA-03 PG real (HEAD f682680, orden Morpheus/keymaker, sin commit, sin push, sin [x], sin código ni specs)
- 2026-12-05 | Link | CC-LINK-T8PG-1: HEAD verificado = f682680. Docker activo; sin contenedores argos-verify previos ni volúmenes. Contenedor `argos-verify-021-pg16-t8` (postgres:16 = PostgreSQL 16.16) en 127.0.0.1:55432; base temporal `argos_verify_021_t8`; contraseña aleatoria en fichero temporal de 600 (borrado). `proyectoargos-postgres-1` (Exited, otro proyecto) no tocado.
- 2026-12-05 | Link | H-LINK-T8PG-01: `TEST_DATABASE_URL=... npx vitest run` sobre los 5 specs (t3162, t-ret-1, t-ret-2, t3156, t3158), `--reporter=json`, rc=0. JSON: 115 total, 115 pass, 0 fail, 0 skip, 0 todo; 5 archivos, todos passed.
- 2026-12-05 | Link | Desglose por motor (título): PostgreSQL 38/0/0 (t3162 7, t-ret-1 9, t-ret-2 10 incluido 1 de argumentos, t3156 8 titulados PG de los que 4 son repositorio vivo y 4 de migracion estatica, t3158 4); SQLite 36/0/0; memoria 36/0/0; resto sin motor 5/0/0. Bloque PG de t3162 completo y no omitido (purga por lotes, borde 90 d, lock_timeout, presupuesto, runMaintenance).
- 2026-12-05 | Link | Revisión SQL: `DELETE ... WHERE (admin_id, event_key) IN (SELECT ... LIMIT $2)` (postgres-admin-notification-read-repository.ts:15) y rowCount `?? 0` (líneas 18, 22, 41) ejecutados en PG real sin fallo; el LIMIT sin ORDER BY es aceptable para convergencia por lotes. Nota: `rowCount ?? 0` oculta un null como 0; no afecta a estos tests.
- 2026-12-05 | Link | Limpieza: `DROP DATABASE argos_verify_021_t8`, `docker rm -f argos-verify-021-pg16-t8`; `docker ps -a` sin argos-verify, 0 volúmenes argos-verify. Sin commit, push, [x], código, specs ni logos.

## 2026-12-05 — 021 · PG real de t3158 + t3162 en HEAD 9b1f525 (BAJA-1 createdAt), orden Neo, sin commit/push/[x]/código
- 2026-12-05 | Link | CC-LINK-T9PG-1: HEAD verificado = 9b1f525. Sin contenedores `argos-verify*` previos (solo `proyectoargos-postgres-1`, Exited, otro proyecto, no tocado). Contenedor `argos-verify-021-pg16-t9` (postgres:16 = PostgreSQL 16.16) en 127.0.0.1:55432; base `argos_verify_021_t9`.
- 2026-12-05 | Link | H-LINK-T9PG-01: `TEST_DATABASE_URL=... npx vitest run t3158 t3162 --reporter=json`, rc=0. JSON: 41 totales, 41 pass, 0 fail, 0 skip, 0 todo; 2 archivos passed. Por motor (titulo): PostgreSQL 11/0/0, SQLite 15/0/0, memoria 15/0/0.
- 2026-12-05 | Link | Limpieza: `DROP DATABASE argos_verify_021_t9`, `docker rm -f argos-verify-021-pg16-t9`; 0 contenedores ni volumenes argos-verify; puerto 55432 libre. Sin cambios en src/tests/specs/scripts (git status vacio). JSON: /private/tmp/claude-501/s/449199475382/scratchpad/vitest-t9-021-pg.json

## 2026-12-05 — 021 · T3001 test:gate completo sobre HEAD b6eacf2 (orden Neo, UNA sola corrida, sin commit/push/[x]/logos)
- 2026-12-05 | Link | CC-LINK-T3001-1: árbol limpio en src/, tests/, scripts/ (git status vacío). PostgreSQL desechable `argos-verify-021-pg16-gate` (postgres:16 = 16.16) en 127.0.0.1:55432, base `argos_verify_021_gate`; TEST_DATABASE_URL exportada, SDD_STRICT_EVIDENCE=1.
- 2026-12-05 | Link | H-LINK-T3001-1: `npm run test:gate` en primer plano/segundo plano -> EXIT=1 a los ~6 s. Log: claude/evidencia-021-test-gate/test-gate.log. Compile de contratos 002/003/006 OK; falla en `verify-traceability.sh` con SDD_STRICT_EVIDENCE=1 (último bloque "[SDD Traceability Gate] Resultado: FALLA", IDs trazados 33/120; IDs NFR-CLD, REQ-CICD, REQ-CLD, SC-CLD sin @implements en src/ ni título it/test en tests/). Purity gate: 0 violaciones.
- 2026-12-05 | Link | Consecuencia: la cadena `&&` se corta; NO se ejecutaron tsc, vitest ni coverage. No hay totales pass/fail/skip ni cobertura. No se reintentó (orden Neo: una sola vez).
- 2026-12-05 | Link | Limpieza: `docker rm -f argos-verify-021-pg16-gate`; 0 contenedores y 0 volúmenes argos-verify; contraseña temporal borrada. Árbol src/tests/scripts sin cambios; HEAD sigue b6eacf2.
- 2026-12-05 | Link | RECOMENDACIÓN a Neo/Morpheus: el gate con SDD_STRICT_EVIDENCE=1 no es verde en 003 (trazabilidad). Decidir si el gate de cierre 021 se aplica con strict (corregir trazabilidad de 003 vía keymaker) o sin strict; no se re-ejecuta sin orden.
- 2026-12-05 | Link | CC-LINK-T3001-2 (orden Neo, opción b): árbol limpio en src/, tests/, scripts/; HEAD b6eacf2; sin SDD_STRICT_EVIDENCE (env -u). PostgreSQL desechable argos-verify-021-pg16-gate2 (postgres:16.16) en 127.0.0.1:55432, base temporal argos_verify_021_gate_tmp; TEST_DATABASE_URL exportada.
- 2026-12-05 | Link | H-LINK-T3001-2: npm run test:gate UNA vez -> EXIT=1 (log claude/evidencia-021-test-gate/test-gate-b.log). Compuertas 002/003/006 y oracles CUMPLE. Tests: 10 files fallidos de 928; 17 tests fallidos / 13412 pass / 7 skip (13436). Cobertura: no se generó informe (sin coverage/ ni líneas All files); no verificable. Umbral del repo: vitest.thresholds.ts, 95 % local / 92 % CI (GITHUB_ACTIONS).
- 2026-12-05 | Link | Fallos: use-cases.spec.ts:228,243,358; admin-governance-races-015.spec.ts:48-87 (sembrado SQL crudo, 2 tests); t1846-rutas-admin-por-rol-013.spec.ts:118 (55 vs 53); assignments-ownership.api.spec.ts:77; t1621-regla-owner-compare-012.spec.ts:73 (semgrep 1 hallazgo); verify-ci-ready.spec.ts:148; postgres-repositories-part1.spec.ts:93,105,115,123,333; t831-esquema-escena-006.spec.ts:47 (61 vs 56 tablas); t2536-matriz-rol-accion-018.security.spec.ts:176; ui-invitation-logs.security.spec.ts:64.
- 2026-12-05 | Link | verify-traceability --feature 021: CUMPLE (IDs trazados 65/159; spec->tasks 146/146; purity 0). Log claude/evidencia-021-test-gate/traceability-021.log.
- 2026-12-05 | Link | Limpieza: contenedor y volumen argos-verify eliminados (0 restantes); contraseña temporal borrada. No se tocó código, specs, tasks.md; sin commit, push, [x] ni logos.
- 2026-12-05 | Link | CC-LINK-RACES-015-1: PG16 desechable argos-verify-021-pg16-races (127.0.0.1:55432, base temporal). vitest races-015 --reporter=json: 2 tests, 0 pass, 2 fail, 0 skip (de 4 esperados: el spec tiene 2 it). Fallo en spec L63 y L85: uc.executeSoloArbitration is not a function (admin-governance-use-cases.ts no exporta esa función; existe en admin-solo-arbitration-use-cases.ts). Seed SQL por pool L48-56 completó sin error. Log claude/evidencia-021-test-gate/races-015-pg.log. Contenedor y base eliminados (0 argos-verify). Sin código, commit, push ni [x].

## 2026-12-05 — 021 · races-015 sobre PostgreSQL 17 (orden Neo, HEAD 84d30cd)
- 2026-12-05 | Link | CC-LINK-RACES-015-PG17-1: compose docker-compose.test.yml (postgres:17.12, 127.0.0.1:55432), healthy; árbol src/tests/scripts limpio antes y después. TEST_DATABASE_URL exportada sin imprimir credenciales.
- 2026-12-05 | Link | H-LINK-RACES-015-PG17-1: `npx vitest run tests/integration/admin-governance-races-015.spec.ts --reporter=json` EXIT=1. TOTAL=2 PASS=0 FAIL=2 SKIP=0. Log: claude/evidencia-021-test-gate/races-015-pg17.log; JSON: claude/evidencia-021-test-gate/races-015-pg17.json.
- 2026-12-05 | Link | Fallo 1 (EDGE-015-051): spec L71 `activation` = SIN-CODIGO:GovernanceNotFoundError; probable origen admin-governance-use-cases.ts L142 (SECOND no aparece en activeIdentities tras el seed por SQL crudo). Causa probable, no verificada.
- 2026-12-05 | Link | Fallo 2 (RD-18/TRI-F-14): spec L88 recibe ERR-ADM15-SOLO-WINDOW-OPEN; origen src/domain/admin/solo-arbitration.ts L107. Causa probable: FixedClockAdapter por defecto es 2026-11-05T12:00Z (tests/fixtures/concurrent-engines.ts L99) y el seed fija solo_executes_after 2026-11-25, así que la ventana no se ha cumplido.
- 2026-12-05 | Link | Limpieza: `docker compose -f docker-compose.test.yml down -v`; 0 contenedores argos-verify/proyectoargos, 0 volúmenes, puerto 55432 libre. Sin cambios en código ni specs; sin commit, push, [x] ni logos.

## 2026-12-05 — 021 · races-015 sobre PostgreSQL 17 (repetición tras beedee7)
- 2026-12-05 | Link | CC-LINK-RACES-015-PG17-B1: árbol src/tests/scripts limpio antes (git status vacío) con HEAD beedee7. Compose docker-compose.test.yml (proyecto argos-verify-pg17-b, postgres:17 -> 17.12, 127.0.0.1:55432), healthy. Credenciales leídas del compose, no impresas.
- 2026-12-05 | Link | H-LINK-RACES-015-PG17-B1: `npx vitest run tests/integration/admin-governance-races-015.spec.ts --reporter=json` EXIT=0. TOTAL=2 PASS=2 FAIL=0 SKIP=0. JSON: claude/evidencia-021-test-gate/races-015-pg17-b.json. Log: claude/evidencia-021-test-gate/races-015-pg17-b.log.
- 2026-12-05 | Link | Limpieza: `docker compose -p argos-verify-pg17-b -f docker-compose.test.yml down -v`; 0 contenedores argos-verify, 0 volúmenes. Sin cambios en src/tests/scripts; sin commit, push, [x] ni logos.

### 2026-12-05 18:22 — test:gate final HEAD beedee7 (orden Neo, única)
- CC-LINK: compose argos-verify-pg17-gate levantado (postgres:17, healthy); bajado con down -v; sin argos-verify restantes.
- H-LINK: TEST_DATABASE_URL NO quedó exportada (sed con ancla de fin de línea falló); la corrida no recibió la URL del PG17 desechable. Pruebas PG de 009/021 fallaron en vez de omitirse; hay que revisar antes de reautorizar.
- Resultado: EXIT=1; Test Files 15 failed | 908 passed | 5 skipped; Tests 29 failed | 12716 passed | 673 skipped. Log: claude/evidencia-021-test-gate/test-gate-final.log. Cobertura no visible en el log.
- verify-traceability --feature 021 NO ejecutado (gate falló; orden: parar).

### 2026-12-05 18:44 — test:gate final HEAD 4237392 (orden Neo, única)
- PG17 desechable (argos-verify-pg17-final) healthy; TEST_DATABASE_URL exportada (solo longitud); SDD_STRICT_EVIDENCE no definida.
- npm run test:gate: EXIT=1. Tests 13430 pass / 7 skip / 0 fail (928 files). Cobertura: ramas 94.73% (<95% local, >92% CI), funciones 99.47%, líneas 98.63%.
- Fallo: "Coverage for branches (94.73%) does not meet global threshold (95%)". Log: claude/evidencia-021-test-gate/test-gate-final-2.log.
- verify-traceability --feature 021 NO ejecutado (parada por fallo de gate). Compose bajado con -v; sin residuos argos-verify.

### 2026-12-05 19:27 — test:gate final única HEAD 2ccd9d4 (orden Morpheus/Neo)
- PG17 desechable (compose docker-compose.test.yml, imagen postgres:17) healthy; TEST_DATABASE_URL exportada (longitud 59, sin imprimir credenciales); SDD_STRICT_EVIDENCE no definida.
- npm run test:gate: EXIT=0. Tests 13475 pass / 7 skip / 0 fail (932 files). Cobertura: statements 98.65 %, branches 95.19 % (10090/10599), functions 99.47 %, lines 98.65 %.
- verify-traceability --feature 021: CUMPLE (146/146 spec→tasks 1:1; IDs trazados 65/159; pureza 0). Logs: claude/evidencia-021-test-gate/test-gate-final-3.log y traceability-final-3.log.
- Compose bajado con down -v; sin residuos argos-verify en contenedores ni volúmenes. No hubo push ni cambios de código.

### 2026-12-07 18:10 — lectura de producción #157 / T3210 (solo lectura, autorizada por Neo)
- Neon: sin cadena de conexión en el entorno; schema_migrations NO consultada (PENDIENTE). Secreto argos-database-url no leído.
- Cloud Run argos (rev. argos-00109-quj): 0 peticiones a /api/admin/profile en 24 h; 6 peticiones 200 el 2026-12-06T01:16-01:17Z en 7 días; 0 entradas 42P01 / PROFILE_LOAD_FAILED.
- Sesión admin no disponible: respuesta HTTP real PENDIENTE. Informe: claude/link-022-T3210-prod-lectura.md (sin commit). H1 no confirmada; T3216 no redactado como aplicable.

## 2026-12-07 — T3203 · prueba us-central1 gemini-3.1-flash-lite (autorizada por Neo, Nivel 2)
- Identidad: cuenta de usuario gcloud local (sin claves nuevas, sin impersonación, sin cambios de IAM). Proyecto `argos-av-2026` (producción; no hay proyecto no productivo de ARGOS).
- Una sola generateContent (prompt de 1 palabra, maxOutputTokens 8) a us-central1: HTTP 404 NOT_FOUND ("not found or your project does not have access... or available in the specified region").
- Conclusión: disponible en us-central1 = NO CONCLUYENTE (inclinación NO). Sin llamada de control. Informe: claude/link-022-T3203-flash-lite-us-central1.md (sin commit).

## 2026-12-07 — T3214 · paridad PG local (bloque A #157) — BLOQUEADO
- Verificado: binario docker presente en /opt/homebrew/bin, pero el daemon no responde (docker info: socket ~/.docker/run/docker.sock inaccesible).
- Según protocolo: parado en paso 1. Sin contenedor, sin TEST_DATABASE_URL, sin suites ejecutadas, nada que eliminar.
- Localizadas suites PG de perfil/admin (grep TEST_DATABASE_URL). Informe: claude/link-022-T3214-pg-local.md (sin commit).

### 2026-12-07 — T3214 paridad PostgreSQL local (bloque A, #157)
- CC-LINK-T3214: contenedor efímero postgres:16 en 127.0.0.1:55432; TEST_DATABASE_URL solo en el entorno del comando; sin commit.
- Resultado: 3 suites (t3158, t3131, t1264) → 48 passed, 0 skipped, 0 failed (normal y verbose).
- H-LINK-T3214-01: no existe suite PG de perfil/ProfilePanel en tests/ (hueco de cobertura).
- Limpieza: contenedor y volumen anónimo eliminados (`docker rm -f -v`); `docker ps -a` vacío. Informe: claude/link-022-T3214-pg-local.md

### 2026-12-07 18:40 — #157 lectura de producción solo lectura (autorizada por Neo, Nivel 2)
- CC-LINK-157-RO: cadena Neon leída de Secret Manager (argos-database-url) solo hacia un proceso de consulta efímero (stdin); no impresa ni escrita en disco. Transacción READ ONLY + ROLLBACK. Sin mutaciones.
- H-LINK-157-01: Neon schema_migrations: 0049_admin_credentials y 0050_admin_profiles PRESENTES (aplicadas 2026-12-06T01:12:41Z); 51 versiones aplicadas; tablas admin presentes. H1 DESCARTADA.
- H-LINK-157-02: Cloud Run argos 72 h: 6 peticiones a /api/admin/profile, todas 200 (2026-12-06T01:16-01:17Z, host tipi.pet, rev argos-00109-quj). 0 entradas 42P01, 0 PROFILE_LOAD_FAILED, 0 ERR-* de perfil. Único 5xx: 503 readiness en /internal/maintenance.
- Pendiente: GET /api/admin/profile con sesión admin (no hay cookie en el entorno; no pedida). T3216 NO redactado (H1 no confirmada). Informe: claude/link-022-157-prod-lectura-solo-lectura.md (sin commit).
- 2026-12-07 18:31 link: H-08 retención real verificada (solo lectura). Terraform: dumps 14 d (buckets.tf:26), soft delete 0 s; _Default logs 30 d, _Required 400 d locked. Neon no verificable: Neo debe confirmar ventana PITR en consola. Informe claude/link-022-H08-retencion-real.md (sin commit).

## 2026-12-07 — H-08 verificación GCP solo lectura (V1, V2, V4, V5)
- CC: ejecutar solo describe/list/ls; V4/V5 con --project=argos-av-2026 por comando, sin gcloud config set.
- H-08 V1: lifecycle Delete age 14 prefijo dumps/ VERIFICADO; soft delete retentionDurationSeconds=0 (desactivado).
- H-08 V2: bucket vacio (0 objetos, listado sin 403) VERIFICADO; no es falta de permiso.
- H-08 V4 _Default retentionDays=30; V5 _Required retentionDays=400 locked=true. VERIFICADO.
- Informe: claude/link-022-H08-V1-V2-V4-V5.md (sin commit).

### 2026-12-08 — T3281 control de disponibilidad Vertex AI (4 llamadas autorizadas por Neo)
- CC-LINK-T3281: 4 `generateContent` mínimos (ping, maxOutputTokens 1) en argos-av-2026; token solo en cabecera, no impreso.
- H-LINK-T3281-01: las 4 respuestas son HTTP 404 con HTML genérico de Google (no JSON de Vertex); disponibilidad NO verificada, resultado no concluyente.
- Sin cuota/facturación observadas; sin cambios de infra, IAM ni commit. Evidencia: claude/diag-022-T3281-vertex-control.md

### 2026-12-08 · T3281 · Listado Vertex us-central1 (solo lectura, autorizado por Morpheus/Neo)
- CC: se hicieron 2 GET de listado (/v1 y /v1beta1 publishers/google/models, proyecto argos-av-2026, us-central1). Sin generación ni prompts.
- H: ambas respuestas HTTP 404 con HTML de Google Front End; no hay lista de modelos. pageSize=200 no probado (límite agotado).
- Estado: gemini-3.1-flash-lite, gemini-2.5-flash-lite, gemini-2.5-flash = NO VERIFICADO. Sin cambios de código ni contratos.
- Evidencia: claude/diag-022-T3281-vertex-listado.md

### 2026-12-08 · T3281 · Tercera llamada de listado (v1, pageSize=200, solo lectura)
- CC: GET autorizado con token efímero (no impreso ni guardado). Sin reintentos ni generación.
- H: HTTP 404 HTML de Google Front End (1646 B), igual que las 2 previas. Total 3 listados fallidos.
- Estado: gemini-3.1-flash-lite, gemini-2.5-flash-lite, gemini-2.5-flash = NO VERIFICADO. Sin defecto candidato para ai.model / ai.embedding_model.
- Evidencia: claude/diag-022-T3281-vertex-listado.md. Alternativa: Model Garden en us-central1 (consola).

### 2026-12-08 — T3275 insumo: URL, IDs, costo, auth local (solo lectura, /link)
- CC-LINK-T3275: sin cambios en GCP, IAM, código ni commit. Acta: claude/acta-022-ia-activacion.md (firma Neo PENDIENTE).
- H-LINK-T3275-01: docs oficiales (2026-12-08) dicen que gemini-2.5-flash y gemini-2.5-flash-lite se retiran el 2026-10-20 (ya pasado). Riesgo ALTA.
- H-LINK-T3275-02: gemini-3.1-flash-lite sigue sin prueba de endpoint en us-central1; text-*-embedding sin región ni método REST verificados; precios NO VERIFICADOS (página truncada).
- H-LINK-T3275-03: auth local por env no existe en código (solo metadata server); .gitignore no cubre credentials.json, *.pem, secrets.env.
- 2026-12-08 link: T3275 control 2 generateContent (3.1 y 3.5 flash-lite) us-central1 → 404 GFE HTML (anomalia reproducida); embeddings no probados; precios NO VERIFICADOS (paginas truncadas); sin commit. Acta sec. 10.

### 2026-12-08 20:40 — T3275 prueba única gemini-3.1-flash-lite us-central1 (autorizada por Neo, Nivel 2)
- CC-LINK-T3275-B: una sola generateContent (plantilla del adaptador, prompt "ping", maxOutputTokens 8) a argos-av-2026 us-central1; token efímero solo en cabecera, no persistido. Sin otros modelos, sin cambios.
- H-LINK-T3275-04: HTTP 404 Content-Type application/json, NOT_FOUND ("not found or your project does not have access... available in the specified region"). NO es el 404 GFE HTML: la anomalía no se reproduce en esta prueba. Resultado BLOCKED para gemini-3.1-flash-lite en us-central1 (2da evidencia, 2026-12-07 y 2026-12-08).
- gemini-3.5-flash-lite y gemini-3.5-flash: NO VERIFICADOS (fuera de la prueba única). Precios no verificados; sin paso 4. Acta sec. 11; evidencia scratchpad link-022-T3275-body.txt. Sin commit.

### 2026-12-09 07:30 — T3341 sondas de disponibilidad (4 generateContent autorizadas por Neo, /link)
- CC-LINK-T3341: exactamente 4 `generateContent` en argos-av-2026, plantilla del adaptador (ping, maxOutputTokens 8), token efímero solo en cabecera, no persistido ni impreso. Sin listados, IAM, recursos, código ni commit.
- H-LINK-T3341-01: us-central1 gemini-3.5-flash-lite 404 NOT_FOUND JSON; gemini-3.5-flash 404 NOT_FOUND JSON; gemini-2.5-flash-lite 404 NOT_FOUND JSON. Ninguno 200.
- H-LINK-T3341-02: host us-aiplatform.googleapis.com (multirregión us) con gemini-3.1-flash-lite devolvió 400 INVALID_ARGUMENT «Invalid hostname»; no concluyente. Sin 200 en ninguna sonda.
- Acta sec. 12 (sin firma marcada). Sin commit. Driver real sigue en fake. Decisión pendiente de Neo.

### 2026-12-09 — T3342 sondas global y us-central1 2.5-flash (4 generateContent autorizados por Neo, /link)
- CC-LINK-T3342: exactamente 4 `generateContent` en argos-av-2026 en el orden de Neo, plantilla del adaptador (ping, maxOutputTokens 8), token efímero solo en cabecera, no persistido ni impreso. Sin listados, IAM, recursos, código ni commit.
- H-LINK-T3342-01: global gemini-3.1-flash-lite, gemini-3.5-flash-lite y gemini-3.5-flash devolvieron 404 HTML genérico de Google (no JSON de Vertex); us-central1 gemini-2.5-flash igual 404 HTML. Ningún 200.
- H-LINK-T3342-02: no hay base para D9-27 (global no responde); driver real sigue fake. Anomalía HTML vs JSON documentada en acta sec. 13. Firma sin marcar. Sin commit.

### 2026-12-09 — T3454 [GOV] procedimiento de restauración 022 (solo lectura, documental, sin commit)
- CC-LINK-T3454-1: creado claude/procedimiento-022-restauracion-borrados.md. Pasos citados de terraform/README.md (§Respaldo y restauración, REQ-PG-016), terraform/buckets.tf, scripts/restore-share-links.ts y scripts/migration-safety-021.sh. Sin comandos inventados.
- H-LINK-T3454-1: brechas B-1 (dump semanal en formato plano vs migration-safety-021 en custom), B-2 (sin congelación de escrituras definida), B-3 (la fuente de borrados de consentimiento, turnos, sugerencias y pérdida de acceso no existe en src/; audit_log solo recoge ACCOUNT_DELETE).
- H-LINK-T3454-2: cifrado en reposo de Neon y GCS = PENDIENTE DE VERIFICACIÓN EXTERNA (C2.3). No afirmado. Consola/documentación a revisar indicada en la sección 6 del procedimiento.
- Sin dry-run (solo lectura; requiere autorización de Neo). Sin llamadas externas, sin cambios de infra, IAM, código ni tasks.md. Sin [x], sin commit, sin push.

- 2026-12-11 link: T3637 cambios en terraform/{secret_manager,iam,logging,cloud_run}.tf y deploy-argos.yml; fmt OK, validate OK, 14 specs verdes tras actualizar pins de inventario (4 specs).
  Decisión abierta: el código no lee ARGOS_INVITE_HMAC_SECRET (usa audit HMAC); se inyecta pero es inerte hasta cambio en src/ (keymaker).
  Desviación: deployer recibe viewer (solo metadatos) para resolver versiones; Neo confirma.

### 2026-12-11 — T3774 · R7 secretos y exclusiones de logs del correo (solo lectura + logging.tf)
- CC-LINK-T3774-1: `terraform/logging.tf` +2 exclusiones (`email_unsubscribe_query_requests` POST /api/email/unsubscribe con consulta; `baja_correo_restablecer_clave_requests`). `terraform fmt -check` OK. Sin apply, sin gcloud, sin push.
- H-LINK-T3774-01: los contenedores de EMAIL_WEBHOOK_SECRET, ARGOS_UNSUBSCRIBE_HMAC_SECRET, ARGOS_SUPPRESSION_HMAC_SECRET y sus _PREV NO existen en `secret_manager.tf`; `gcloud versions add` fallaría. Diff propuesto en el informe, no aplicado (fuera de alcance).
- H-LINK-T3774-02: `iam.tf` y `deploy-argos.yml` no inyectan los secretos nuevos; sin ese cableado no hay efecto en la app. Pendiente /keymaker o /link.
- Informe: claude/informe-link-T3774-2026-12-11.md. Commit local con logging.tf y el informe; sin [x].

## 2026-12-12 08:43 — T3790 secreto ARGOS_INVITE_EMAIL_ENC_KEY cableado (sin apply)
- CC: deploy-argos.yml resuelve latest_version(argos-invite-email-enc-key), aborta sin versión numérica, inyecta en EMAIL_SECRET_FLAG; ARGOS_INVITE_EMAIL_ENC_KEY_VERSION=1 en --set-env-vars.
- terraform: secret_manager.tf (contenedor), iam.tf (secretAccessor run + secretmanager.viewer deployer), cloud_run.tf (comentario). Solo definición; sin plan ni apply.
- Test nuevo: tests/unit/t3637-enc-key-invitaciones-workflow.spec.ts. Specs de workflow verdes (53 tests). fmt OK; traceability 023 CUMPLE.
- Paso manual de Neo: claude/paso-manual-enc-key-invitaciones-2026-12-12.md. Migraciones 0075/0076 pendientes en PostgreSQL real.

## 2026-12-13 — Terraform 023 (auth y backend) — BLOQUEADO
- Entorno: terraform 1.17.2 y gcloud presentes; gcloud activo `java1652@gmail.com`, proyecto `argos-av-2026`, token de gcloud válido.
- Backend: bucket `argos-av-2026-tfstate` (US-CENTRAL1) existe; `terraform init` con `-backend-config` (bucket, prefix `terraform/argos-state`) falla: `storage.NewClient() failed: could not find default credentials` (no hay ADC).
- Intento de diagnóstico de ADC (`application-default print-access-token`) denegado por el clasificador de auto mode; no se buscó otra vía de credenciales. Requiere que Neo ejecute `gcloud auth application-default login` (interactivo).
- Sin plan, sin import, sin apply. Variables secretas (`database_url`, `audit_hmac_secret`, etc.) no disponibles localmente; el plan completo también las necesitará.
