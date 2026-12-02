# Variables de entrada. Valores por TF_VAR_* (D-05); los secretos nunca llevan default (REQ-SEC-001).

variable "project_id" {
  description = "ID del proyecto GCP de ARGOS (D-01)."
  type        = string
}

variable "region" {
  description = "Región de los recursos (D-02)."
  type        = string
  default     = "us-central1"
}

variable "project_prefix" {
  description = "Prefijo de todos los recursos (REQ-IAC-003)."
  type        = string
  default     = "argos"
}

variable "custom_domain" {
  description = "Dominio propio opcional (F3). Vacío = sin mapeo de dominio (T481)."
  type        = string
  default     = ""

  validation {
    condition     = var.custom_domain == "" || can(regex("^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,}$", var.custom_domain))
    error_message = "custom_domain debe ser vacío o un nombre de dominio en minúsculas (por ejemplo app.ejemplo.org)."
  }
}

variable "audit_hmac_secret" {
  description = "Secreto HMAC de auditoría (>= 32 bytes hex, REQ-SEC-002). Llega por TF_VAR_audit_hmac_secret."
  type        = string
  sensitive   = true

  validation {
    condition     = length(trimspace(var.audit_hmac_secret)) > 0 && !can(regex("[\\r\\n]", var.audit_hmac_secret))
    error_message = "audit_hmac_secret no puede estar vacío ni contener saltos de línea (REQ-IAC-013)."
  }
}

variable "share_ip_hmac_secret" {
  description = "Secreto HMAC de la IP en la auditoría de accesos a enlaces compartidos (>= 32 bytes hex, REQ-SEC-002). Llega por TF_VAR_share_ip_hmac_secret."
  type        = string
  sensitive   = true

  validation {
    condition     = length(trimspace(var.share_ip_hmac_secret)) > 0 && !can(regex("[\\r\\n]", var.share_ip_hmac_secret))
    error_message = "share_ip_hmac_secret no puede estar vacío ni contener saltos de línea (REQ-IAC-013)."
  }
}

variable "phone_hmac_key" {
  description = "Clave HMAC dedicada del teléfono de la ficha QR de emergencia (Feature 012, PHONE_HMAC_KEY, T-05; >= 32 caracteres ASCII imprimibles, sin espacios). Distinta de la de sesión y de la de IP. Llega por TF_VAR_phone_hmac_key."
  type        = string
  sensitive   = true

  validation {
    condition     = length(var.phone_hmac_key) >= 32 && can(regex("^[!-~]+$", var.phone_hmac_key))
    error_message = "phone_hmac_key debe tener al menos 32 caracteres ASCII imprimibles, sin espacios ni saltos de línea (PHONE_HMAC_KEY, Feature 012)."
  }
}

variable "origin_verify_secret" {
  description = "Secreto de verificación de origen Cloudflare (H-01, ORIGIN_VERIFY; 32..256 caracteres, sin comas). Obligatorio sin default (018, R3, T2516): la versión de Secret Manager siempre existe y deploy-argos.yml aborta si no la hay. Llega por TF_VAR_origin_verify_secret."
  type        = string
  sensitive   = true

  validation {
    condition     = length(var.origin_verify_secret) >= 32 && length(var.origin_verify_secret) <= 256 && !can(regex(",", var.origin_verify_secret))
    error_message = "origin_verify_secret debe tener entre 32 y 256 caracteres, sin comas (H-01)."
  }
}

# Cuota de escenas por correo (017, AD-17-30; 018, Q18-06 = B, T2516). Obligatorio sin default: Terraform gestiona la versión
# de argos-scene-quota-hmac-secret. Hex de 64 o más caracteres y distinto del secreto de auditoría (scripts/validate-secrets.mjs).
# Llega por TF_VAR_scene_quota_hmac_secret.
variable "scene_quota_hmac_secret" {
  description = "Secreto HMAC de la cuota de escenas por correo (017, AD-17-30; hex >= 64 caracteres, distinto de audit_hmac_secret). Llega por TF_VAR_scene_quota_hmac_secret."
  type        = string
  sensitive   = true

  validation {
    condition     = can(regex("^[0-9a-fA-F]{64,}$", var.scene_quota_hmac_secret)) && var.scene_quota_hmac_secret != var.audit_hmac_secret
    error_message = "scene_quota_hmac_secret debe ser hexadecimal de 64 o más caracteres y distinto de audit_hmac_secret (017, AD-17-30)."
  }
}

variable "database_url" {
  description = "URL de Postgres con -pooler y sslmode=require (REQ-SEC-002). Llega por TF_VAR_database_url."
  type        = string
  sensitive   = true

  validation {
    condition     = length(trimspace(var.database_url)) > 0 && !can(regex("[\\r\\n]", var.database_url))
    error_message = "database_url no puede estar vacía ni contener saltos de línea (REQ-IAC-013)."
  }
}

variable "billing_account" {
  description = "ID de la cuenta de facturación (formato AAAAAA-BBBBBB-CCCCCC) a la que se asocia el presupuesto preventivo (5 USD equivalentes, D-13 y enmienda 006). No es un secreto. Llega por TF_VAR_billing_account."
  type        = string

  validation {
    condition     = can(regex("^[0-9A-F]{6}-[0-9A-F]{6}-[0-9A-F]{6}$", var.billing_account))
    error_message = "billing_account debe tener el formato AAAAAA-BBBBBB-CCCCCC (hexadecimal en mayúsculas)."
  }
}

variable "budget_currency" {
  description = "Código ISO de moneda de la cuenta de facturación (p. ej. COP o USD). GCP exige que coincida con la moneda de la cuenta."
  type        = string
  default     = "COP"

  validation {
    condition     = can(regex("^[A-Z]{3}$", var.budget_currency))
    error_message = "budget_currency debe ser un código ISO-4217 de 3 letras en mayúsculas (p. ej. COP, USD)."
  }
}

variable "budget_units" {
  description = "Monto entero del presupuesto preventivo en la moneda de budget_currency: 5 USD equivalentes (22500 si es COP a 4500 COP/USD; 5 si es USD). Enmienda 006, N2-05 y N2-04: Neo verifica la moneda real antes del apply."
  type        = string
  default     = "22500"

  validation {
    condition     = can(regex("^[1-9][0-9]*$", var.budget_units))
    error_message = "budget_units debe ser un entero positivo en texto (p. ej. 22500)."
  }
}

variable "github_repository" {
  description = "Repositorio de GitHub (owner/name) cuyo flujo deploy-argos.yml puede usar argos-deployer@ por WIF (T489, D-30). Llega por TF_VAR_github_repository."
  type        = string

  validation {
    condition     = can(regex("^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$", var.github_repository))
    error_message = "github_repository debe tener la forma owner/name (por ejemplo dueno/argos)."
  }
}

# Google OAuth (008, REQ-SSO8-007). El client secret NO es variable: nunca pasa por Terraform ni por el state; lo carga Neo
# en Secret Manager fuera de banda (ver secret_manager.tf). El client id no es secreto, pero se trata como configuración por entorno.
variable "google_oauth_client_id" {
  description = "Client ID de OAuth 2.0 de Google (no es secreto). Lo inyecta el pipeline como GOOGLE_OAUTH_CLIENT_ID. Llega por TF_VAR_google_oauth_client_id."
  type        = string

  validation {
    condition     = can(regex("^[0-9]+-[a-z0-9]+\\.apps\\.googleusercontent\\.com$", var.google_oauth_client_id))
    error_message = "google_oauth_client_id debe tener la forma NUMERO-XXXX.apps.googleusercontent.com."
  }
}

# URI de redirección autorizada en la consola de Google, FIJA por entorno (REQ-SSO8-007): nunca se deriva del encabezado Host.
variable "google_oauth_redirect_uri" {
  description = "URI de redirección OAuth fija de este entorno (REQ-SSO8-007). Debe coincidir exactamente con la registrada en la consola de Google. Llega por TF_VAR_google_oauth_redirect_uri."
  type        = string

  validation {
    condition     = can(regex("^https://([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,}/api/auth/google/callback$", var.google_oauth_redirect_uri))
    error_message = "google_oauth_redirect_uri debe ser https://<host-del-entorno>/api/auth/google/callback (REQ-SSO8-007)."
  }
}

# URI de redirección del portal de administración de este entorno (feature 009, T1227; 009-A (c)). Ruta fija, nunca derivada de Host.
# Opcional: vacía = sin alta de la URI de administración en Google. No es secreta. Llega por TF_VAR_google_oauth_admin_redirect_uri.
variable "google_oauth_admin_redirect_uri" {
  description = "URI de redirección OAuth del portal de administración de este entorno (ruta fija /api/admin/auth/google/callback). Vacía = no registrada. Debe estar registrada en la consola de Google por Neo."
  type        = string
  default     = ""

  validation {
    condition     = var.google_oauth_admin_redirect_uri == "" || can(regex("^https://([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,}/api/admin/auth/google/callback$", var.google_oauth_admin_redirect_uri))
    error_message = "google_oauth_admin_redirect_uri debe ser vacía o https://<host-del-entorno>/api/admin/auth/google/callback (feature 009, 009-A (c))."
  }
}
