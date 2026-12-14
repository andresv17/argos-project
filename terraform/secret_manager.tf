# Secret Manager (REQ-IAC-005, REQ-IAC-007, REQ-IAC-013, REQ-SEC-001).
# Los valores llegan por TF_VAR_database_url y TF_VAR_audit_hmac_secret (variables sensitive con validation en
# variables.tf); nunca se escriben aquí. La versión se crea siempre: sin count condicional, una variable nula o
# vacía hace fallar el plan en vez de destruir la versión vigente.

resource "google_secret_manager_secret" "database_url" {
  project   = var.project_id
  secret_id = "${var.project_prefix}-database-url"

  labels = {
    app        = "argos"
    managed-by = "terraform"
  }

  replication {
    auto {}
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.apis]
}

resource "google_secret_manager_secret" "audit_hmac_secret" {
  project   = var.project_id
  secret_id = "${var.project_prefix}-audit-hmac-secret"

  labels = {
    app        = "argos"
    managed-by = "terraform"
  }

  replication {
    auto {}
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.apis]
}

resource "google_secret_manager_secret" "share_ip_hmac_secret" {
  project   = var.project_id
  secret_id = "${var.project_prefix}-share-ip-hmac-secret"

  labels = {
    app        = "argos"
    managed-by = "terraform"
  }

  replication {
    auto {}
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.apis]
}

# ABANDON: Terraform nunca destruye una versión que una revisión de Cloud Run conserva (rollback de tráfico
# recupera su secreto, REQ-CICD-009). create_before_destroy: la versión nueva existe antes de soltar la anterior.
resource "google_secret_manager_secret_version" "database_url" {
  secret          = google_secret_manager_secret.database_url.id
  secret_data     = var.database_url
  deletion_policy = "ABANDON"

  lifecycle {
    create_before_destroy = true
  }
}

resource "google_secret_manager_secret_version" "audit_hmac_secret" {
  secret          = google_secret_manager_secret.audit_hmac_secret.id
  secret_data     = var.audit_hmac_secret
  deletion_policy = "ABANDON"

  lifecycle {
    create_before_destroy = true
  }
}

resource "google_secret_manager_secret_version" "share_ip_hmac_secret" {
  secret          = google_secret_manager_secret.share_ip_hmac_secret.id
  secret_data     = var.share_ip_hmac_secret
  deletion_policy = "ABANDON"

  lifecycle {
    create_before_destroy = true
  }
}

# Google OAuth (008, REQ-SSO8-007). Solo el contenedor del secreto: NO hay google_secret_manager_secret_version, así que ni el
# valor ni un marcador entran al repositorio ni al state. Carga inicial (decisión de Neo, fuera de Terraform):
#   printf '%s' "$VALOR" | gcloud secrets versions add argos-google-oauth-client-secret --data-file=- --project=<project_id>
# Hasta que exista una versión, Cloud Run no puede arrancar una revisión que referencie este secreto.
resource "google_secret_manager_secret" "google_oauth_client_secret" {
  project   = var.project_id
  secret_id = "${var.project_prefix}-google-oauth-client-secret"

  labels = {
    app        = "argos"
    managed-by = "terraform"
  }

  replication {
    auto {}
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.apis]
}

# Portal /admin (009, REQ-ADM9-003). Solo el contenedor del secreto: NO hay google_secret_manager_secret_version, así que ni
# los correos ni un marcador entran al repositorio ni al state. Carga inicial (fuera de Terraform):
#   printf '%s' "$CORREOS" | gcloud secrets versions add argos-admin-emails --data-file=- --project=<project_id>
resource "google_secret_manager_secret" "admin_emails" {
  project   = var.project_id
  secret_id = "${var.project_prefix}-admin-emails"

  labels = {
    app        = "argos"
    managed-by = "terraform"
  }

  replication {
    auto {}
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.apis]
}

# Gemini API (009, D9-30 (8), T1316). Solo el contenedor del secreto: NO hay google_secret_manager_secret_version, así que ni la clave
# ni un marcador entran al repositorio ni al state. La carga inicial la hace Neo fuera de Terraform y de GitHub Actions:
#   printf '%s' "$CLAVE" | gcloud secrets versions add argos-gemini-api-key --data-file=- --project=<project_id>
# Opcional: sin versión creada, deploy-argos.yml no referencia GEMINI_API_KEY y el despliegue no falla (el proveedor gemini-api queda
# no disponible y falla cerrado, D9-30 (2) y (4)). Cuando existe, deploy-argos.yml la referencia por versión numérica, nunca latest.
resource "google_secret_manager_secret" "gemini_api_key" {
  project   = var.project_id
  secret_id = "${var.project_prefix}-gemini-api-key"

  labels = {
    app        = "argos"
    managed-by = "terraform"
  }

  replication {
    auto {}
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.apis]
}

# Ficha QR de emergencia (Feature 012, Bloque D, PHONE_HMAC_KEY, T-05; anexo emergency-additive-annex.md §9). Clave HMAC dedicada del
# teléfono: no es la de sesión ni la de IP. El valor llega por TF_VAR_phone_hmac_key (GitHub Secret) y nunca se escribe aquí.
# Sin versión habilitada, la ficha no se conecta en la aplicación (fail-closed); deploy-argos.yml la referencia solo si existe.
resource "google_secret_manager_secret" "phone_hmac_key" {
  project   = var.project_id
  secret_id = "${var.project_prefix}-phone-hmac-key"

  labels = {
    app        = "argos"
    managed-by = "terraform"
  }

  replication {
    auto {}
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.apis]
}

# Verificación de origen Cloudflare (bloqueo de acceso directo a *.run.app, mitigación H-01 a costo $0).
# El valor llega por TF_VAR_origin_verify_secret (GitHub Secret) y nunca se escribe aquí. La versión es NO condicional (018, R3, T2516):
# la variable es obligatoria y deploy-argos.yml aborta sin versión habilitada. La dirección venía de `[0]` (count); el bloque `moved`
# la mueve sin destruir ni recrear la versión (ABANDON conserva la versión que una revisión de Cloud Run aún referencia).
resource "google_secret_manager_secret" "origin_verify_secret" {
  project   = var.project_id
  secret_id = "${var.project_prefix}-origin-verify-secret"

  labels = {
    app        = "argos"
    managed-by = "terraform"
  }

  replication {
    auto {}
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.apis]
}

resource "google_secret_manager_secret_version" "phone_hmac_key" {
  secret          = google_secret_manager_secret.phone_hmac_key.id
  secret_data     = var.phone_hmac_key
  deletion_policy = "ABANDON"

  lifecycle {
    create_before_destroy = true
  }
}

resource "google_secret_manager_secret_version" "origin_verify_secret" {
  secret          = google_secret_manager_secret.origin_verify_secret.id
  secret_data     = var.origin_verify_secret
  deletion_policy = "ABANDON"

  lifecycle {
    create_before_destroy = true
  }
}

# R3 (018, merovingian, T2526): la versión pasó de count a instancia única. El bloque moved conserva la versión de origen
# (state `[0]`) sin delete+create; si el state no tiene esa instancia, Terraform no hace nada.
moved {
  from = google_secret_manager_secret_version.origin_verify_secret[0]
  to   = google_secret_manager_secret_version.origin_verify_secret
}

# Cuota de escenas por correo (017, AD-17-30, dictamen /rama 2026-12-01; 018, Q18-06 = B, T2516). Terraform gestiona la versión
# desde TF_VAR_scene_quota_hmac_secret (hex de 64 o más caracteres, DISTINTO del de auditoría; validado en variables.tf y en
# scripts/validate-secrets.mjs). No hay carga manual con gcloud. Rotarlo reinicia la cuota de la ventana en curso: solo por fuga
# (runbook REQ-PG-016; deshabilitar versiones viejas solo como nota del runbook de quickstart.md, R5).
resource "google_secret_manager_secret" "scene_quota_hmac_secret" {
  project   = var.project_id
  secret_id = "${var.project_prefix}-scene-quota-hmac-secret"

  labels = {
    app        = "argos"
    managed-by = "terraform"
  }

  replication {
    auto {}
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.apis]
}

# Versión de la cuota (018, Q18-06 = B, T2516). ABANDON y create_before_destroy como el resto de versiones: Terraform nunca destruye una
# versión que una revisión de Cloud Run conserva (rollback, REQ-CICD-009). La variable es obligatoria, así que nunca se crea con valor vacío.
resource "google_secret_manager_secret_version" "scene_quota_hmac_secret" {
  secret          = google_secret_manager_secret.scene_quota_hmac_secret.id
  secret_data     = var.scene_quota_hmac_secret
  deletion_policy = "ABANDON"

  lifecycle {
    create_before_destroy = true
  }
}

# Correo de invitaciones (023, Bloque F, T3637; REQ-INV23-001, decisión de Neo: proveedor Resend, dominio tipi.pet verificado).
# Solo los contenedores: NO hay google_secret_manager_secret_version, así que ni la clave de Resend ni el secreto HMAC entran al
# repositorio ni al state. Carga inicial (fuera de Terraform, por Neo):
#   printf '%s' "$RESEND_API_KEY" | gcloud secrets versions add argos-resend-api-key --data-file=- --project=<project_id>
#   printf '%s' "$INVITE_HMAC_SECRET" | gcloud secrets versions add argos-invite-hmac-secret --data-file=- --project=<project_id>
# En el despliegue: argos-invite-hmac-secret es OBLIGATORIO (sin versión, deploy-argos.yml aborta). argos-resend-api-key es opcional: sin
# versión habilitada, no se define EMAIL_DRIVER y el correo queda desconectado (503 en invitaciones). Nunca latest: solo la versión numérica más alta.
resource "google_secret_manager_secret" "resend_api_key" {
  project   = var.project_id
  secret_id = "${var.project_prefix}-resend-api-key"

  labels = {
    app        = "argos"
    managed-by = "terraform"
  }

  replication {
    auto {}
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.apis]
}

resource "google_secret_manager_secret" "invite_hmac_secret" {
  project   = var.project_id
  secret_id = "${var.project_prefix}-invite-hmac-secret"

  labels = {
    app        = "argos"
    managed-by = "terraform"
  }

  replication {
    auto {}
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.apis]
}

# Clave de CIFRADO del correo de invitaciones pendientes (023, Bloque F, T3790; email-invitations 0.2.0 APPROVED, D23-27). Secreto NUEVO,
# independiente de todos los HMAC. Solo el contenedor: NO hay google_secret_manager_secret_version, así que la clave no entra al repositorio ni al state.
# Carga inicial (fuera de Terraform, por Neo; 32 bytes en base64 o 64 hex, versión 1):
#   printf '%s' "$ENC_KEY" | gcloud secrets versions add argos-invite-email-enc-key --data-file=- --project=<project_id>
# En el despliegue: argos-invite-email-enc-key es OBLIGATORIO (sin versión, deploy-argos.yml aborta). Nunca latest: solo la versión numérica más alta.
resource "google_secret_manager_secret" "invite_email_enc_key" {
  project   = var.project_id
  secret_id = "${var.project_prefix}-invite-email-enc-key"

  labels = {
    app        = "argos"
    managed-by = "terraform"
  }

  replication {
    auto {}
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.apis]
}

# Clave maestra HKDF (024, T4172; DEUDA-024-CONSOLIDAR-SECRETS-GCP; acta /trinity T4171 C1..C8). De ella el servicio DERIVA (HKDF-SHA256, enum cerrado de propósitos) las claves de auditoría,
# baja, supresión, invitaciones, teléfono, cifrado del correo y ticket de registro. Solo el contenedor: NO hay google_secret_manager_secret_version, así que la clave no entra al repositorio ni al state.
# Carga inicial (fuera de Terraform, por Neo; 32 bytes aleatorios en base64url SIN relleno = 43 caracteres, versión 1):
#   printf '%s' "$(openssl rand -base64 32 | tr '+/' '-_' | tr -d '=\n')" | gcloud secrets versions add argos-master-key --data-file=- --project=<project_id>
# En el despliegue: argos-master-key es OBLIGATORIO (sin versión, deploy-argos.yml aborta; en producción la app no arranca sin ARGOS_MASTER_KEY). Nunca latest: solo la versión numérica más alta.
# Mientras la ventana de migración esté abierta, las variables legadas (argos-*-hmac-secret, argos-phone-hmac-key, argos-invite-email-enc-key) siguen inyectadas y son obligatorias junto a la maestra.
resource "google_secret_manager_secret" "master_key" {
  project   = var.project_id
  secret_id = "${var.project_prefix}-master-key"

  labels = {
    app        = "argos"
    managed-by = "terraform"
  }

  replication {
    auto {}
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.apis]
}

# Correo de listas y baja (023, R1..R6, T3774; contratos email-subscriptions y email-provider-webhooks). Solo los contenedores: NO hay
# google_secret_manager_secret_version, así que ni el secreto de firma del webhook ni las claves HMAC entran al repositorio ni al state.
# Carga inicial (fuera de Terraform, por Neo; ver claude/informe-link-T3774-2026-12-11.md §3.2):
#   printf '%s' "$WHSEC" | gcloud secrets versions add argos-email-webhook-secret --data-file=- --project=<project_id>
#   printf '%s' "$(openssl rand -hex 32)" | gcloud secrets versions add argos-unsubscribe-hmac-secret --data-file=- --project=<project_id>
#   printf '%s' "$(openssl rand -hex 32)" | gcloud secrets versions add argos-suppression-hmac-secret --data-file=- --project=<project_id>
# Las claves de baja y de supresión deben ser distintas entre sí y de las demás (invitaciones, auditoría). Rotación (_PREV): fuera de este
# cambio; los contenedores _PREV se crearán solo cuando se rote. Nunca latest: deploy-argos.yml resuelve la versión numérica más alta.
resource "google_secret_manager_secret" "email_webhook_secret" {
  project   = var.project_id
  secret_id = "${var.project_prefix}-email-webhook-secret"

  labels = {
    app        = "argos"
    managed-by = "terraform"
  }

  replication {
    auto {}
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.apis]
}

resource "google_secret_manager_secret" "unsubscribe_hmac_secret" {
  project   = var.project_id
  secret_id = "${var.project_prefix}-unsubscribe-hmac-secret"

  labels = {
    app        = "argos"
    managed-by = "terraform"
  }

  replication {
    auto {}
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.apis]
}

resource "google_secret_manager_secret" "suppression_hmac_secret" {
  project   = var.project_id
  secret_id = "${var.project_prefix}-suppression-hmac-secret"

  labels = {
    app        = "argos"
    managed-by = "terraform"
  }

  replication {
    auto {}
  }

  lifecycle {
    prevent_destroy = true
  }

  depends_on = [google_project_service.apis]
}
