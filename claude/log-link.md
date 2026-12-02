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
