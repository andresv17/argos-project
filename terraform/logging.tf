# Exclusión de Cloud Logging para la ruta pública /shared/ (T793 (b), EDGE-005-32/P1, trinity-T792 A-01).
# El token del enlace compartido viaja en la URL; el registro de solicitudes de Cloud Run (httpRequest.requestUrl)
# lo guardaría en claro. La exclusión actúa sobre el sumidero _Default del proyecto y solo descarta las
# solicitudes de Cloud Run cuya URL contiene /shared/; el resto de los registros de la aplicación se conserva.
# Autorizada por Neo (Nivel 2). Aplicar solo tras revisar `terraform plan` (lo ejecuta Neo).
resource "google_logging_project_exclusion" "shared_token_requests" {
  project     = var.project_id
  name        = "${var.project_prefix}-exclude-shared-requests"
  description = "Excluye del sumidero _Default las solicitudes a /shared/ (el token del enlace no debe quedar en el registro)."
  filter      = "resource.type=\"cloud_run_revision\" AND httpRequest.requestUrl:\"/shared/\""

  depends_on = [google_project_service.apis]
}

# Búsqueda de colaboradores (008, H-RAMA-008-J-01, EDGE-008-044/NFR-008-004; 018 B5 H-03).
# La consulta de prefijo (`q`) viaja en la URL y el registro de solicitudes de Cloud Run la guardaría
# en claro en _Default. La exclusión descarta solo las solicitudes a /invitees con `q=` de Cloud Run,
# sea cual sea la posición de `q` entre los parámetros (independiente del orden).
# Pendiente de aplicación por Neo (Nivel 2) tras revisar `terraform plan`.
resource "google_logging_project_exclusion" "invitees_search_requests" {
  project     = var.project_id
  name        = "${var.project_prefix}-exclude-invitees-search-requests"
  description = "Excluye del sumidero _Default las solicitudes de búsqueda de colaboradores (el término de búsqueda no debe quedar en el registro)."
  filter      = "resource.type=\"cloud_run_revision\" AND httpRequest.requestUrl =~ \"/invitees[?]([^&]*&)?q=\""

  depends_on = [google_project_service.apis]
}

# Búsqueda de mascotas (018 B5, H-01; REQ-SEC18-005). GET /api/pets?q= lleva el término de búsqueda en la query.
# Se excluye solo el listado con `q=` (ancla de ruta y `[?]` obligatorio): el listado sin q y el detalle
# /api/pets/{id} se conservan en _Default.
resource "google_logging_project_exclusion" "pets_search_requests" {
  project     = var.project_id
  name        = "${var.project_prefix}-exclude-pets-search-requests"
  description = "Excluye del sumidero _Default las solicitudes de búsqueda de mascotas (/api/pets?q= no debe quedar en el registro)."
  filter      = "resource.type=\"cloud_run_revision\" AND httpRequest.requestUrl =~ \"^https?://[^/]+/api/pets[?]([^&]*&)?q=\""

  depends_on = [google_project_service.apis]
}

# Cursor de solicitudes de chip (018 B5, H-02; REQ-SEC18-005). GET /api/chip-requests?cursor= lleva el cursor en la query.
# Se excluye solo la lista con `cursor=`; la lista sin cursor se conserva en _Default.
resource "google_logging_project_exclusion" "chip_requests_cursor_requests" {
  project     = var.project_id
  name        = "${var.project_prefix}-exclude-chip-requests-cursor-requests"
  description = "Excluye del sumidero _Default la lista de solicitudes de chip con cursor (el cursor no debe quedar en el registro)."
  filter      = "resource.type=\"cloud_run_revision\" AND httpRequest.requestUrl =~ \"^https?://[^/]+/api/chip-requests[?]([^&]*&)?cursor=\""

  depends_on = [google_project_service.apis]
}

# Callback de Google (008, H-RAMA-008-J-02): la URL lleva `code` y `state` de OAuth; no deben quedar en _Default.
# Pendiente de aplicación por Neo (Nivel 2) tras revisar `terraform plan`.
resource "google_logging_project_exclusion" "google_auth_callback_requests" {
  project     = var.project_id
  name        = "${var.project_prefix}-exclude-google-callback-requests"
  description = "Excluye del sumidero _Default las solicitudes al callback de Google (code y state no deben quedar en el registro)."
  filter      = "resource.type=\"cloud_run_revision\" AND httpRequest.requestUrl:\"/api/auth/google/callback\""

  depends_on = [google_project_service.apis]
}

# Callback de Google del portal de administración (009, RAMA-01): la URL lleva `code` y `state` de OAuth, igual que el callback de 008
# (`/api/admin/auth/google/callback` no contiene la subcadena `/api/auth/google/callback`, así que necesita su propia exclusión).
# Pendiente de aplicación por Neo (Nivel 2) tras revisar `terraform plan`.
resource "google_logging_project_exclusion" "admin_google_auth_callback_requests" {
  project     = var.project_id
  name        = "${var.project_prefix}-exclude-admin-google-callback-requests"
  description = "Excluye del sumidero _Default las solicitudes al callback de Google del portal de administración (code y state no deben quedar en el registro)."
  filter      = "resource.type=\"cloud_run_revision\" AND httpRequest.requestUrl:\"/api/admin/auth/google/callback\""

  depends_on = [google_project_service.apis]
}

# Ficha QR de emergencia (Feature 012, Bloque D, DEUDA-012-TERRAFORM-LOGS-QR; REQ-QR12-008, SC-012-086/107). El token de la ficha viaja en la URL
# (/e/{token} y /api/emergency/{token}); el registro de solicitudes de Cloud Run lo guardaría en claro en _Default. La exclusión descarta la
# entrada entera de esas solicitudes. Precondición bloqueante de la activación del QR en producción (checklist de release de 012).
resource "google_logging_project_exclusion" "emergency_qr_page_requests" {
  project     = var.project_id
  name        = "${var.project_prefix}-exclude-emergency-qr-page-requests"
  description = "Excluye del sumidero _Default las solicitudes a la vista pública de la ficha QR (/e/{token}; el token no debe quedar en el registro)."
  filter      = "resource.type=\"cloud_run_revision\" AND httpRequest.requestUrl =~ \"^https?://[^/]+/e/\""

  depends_on = [google_project_service.apis]
}

resource "google_logging_project_exclusion" "emergency_qr_api_requests" {
  project     = var.project_id
  name        = "${var.project_prefix}-exclude-emergency-qr-api-requests"
  description = "Excluye del sumidero _Default las solicitudes a la API pública de la ficha QR (/api/emergency/{token}; el token no debe quedar en el registro)."
  filter      = "resource.type=\"cloud_run_revision\" AND httpRequest.requestUrl =~ \"^https?://[^/]+/api/emergency/\""

  depends_on = [google_project_service.apis]
}

# Vista previa de mascotas para un enlace PETS (Feature 012, Bloque E; anexo share-link-subset §8.6.1, Neo). La ruta
# GET /households/{householdId}/clinical-summary/pets lleva petIds en la query; el registro de solicitudes de Cloud Run guardaría
# httpRequest.requestUrl (con ?petIds=...). Una exclusión de Cloud Logging descarta la entrada entera: el filtro apunta a la ruta.
# Precondición bloqueante de la FASE 1 (lector desplegado con la bandera apagada), no solo de la Fase 2.
resource "google_logging_project_exclusion" "pets_preview_requests" {
  project     = var.project_id
  name        = "${var.project_prefix}-exclude-pets-preview-requests"
  description = "Excluye del sumidero _Default las solicitudes a la vista previa de mascotas de un enlace PETS (petIds no debe quedar en el registro)."
  filter      = "resource.type=\"cloud_run_revision\" AND httpRequest.requestUrl:\"/clinical-summary/pets\""

  depends_on = [google_project_service.apis]
}

# Búsqueda de co-propietarios por prefijo (Feature 015, Bloque C, GH #88, M-1 /rama, C5 de Neo).
# La consulta de prefijo (`q`) viaja en la URL (/api/pets/{petId}/co-owner-invitees?q=...); el registro de
# solicitudes de Cloud Run la guardaría en claro en _Default. Autorizada y aplicada por Neo (Nivel 2).
resource "google_logging_project_exclusion" "co_owner_invitees_search_requests" {
  project     = var.project_id
  name        = "${var.project_prefix}-exclude-co-owner-invitees-search-requests"
  description = "Excluye del sumidero _Default las solicitudes de búsqueda de co-propietarios (/co-owner-invitees?q= no debe quedar en el registro)."
  filter      = "resource.type=\"cloud_run_revision\" AND httpRequest.requestUrl:\"/co-owner-invitees\""

  depends_on = [google_project_service.apis]
}

# Métricas públicas y visitas por fuente (Feature 015, Bloque G, GH #111; VR-5 / ALTA-01, INV-PUB15-001).
# La landing de la campaña llega como `/?src=<fuente>` y el cuerpo del POST no viaja en la URL; aun así, `src=` identifica la
# fuente de la visita y no debe quedar en _Default. La exclusión descarta solo las solicitudes de Cloud Run con `src=` en la query
# (`?src=` o `&src=`) y las solicitudes a /api/public/visits. Precondición de activación en producción (no bloquea el merge).
# Precedente: exclusión de /co-owner-invitees de este mismo archivo. Aplicar solo tras revisar `terraform plan` (lo ejecuta Neo).
resource "google_logging_project_exclusion" "promo_visit_requests" {
  project     = var.project_id
  name        = "${var.project_prefix}-exclude-promo-visit-requests"
  description = "Excluye del sumidero _Default las solicitudes a /api/public/visits y la landing con src= (la fuente de campaña no debe quedar en el registro)."
  filter      = "resource.type=\"cloud_run_revision\" AND (httpRequest.requestUrl:\"/api/public/visits\" OR httpRequest.requestUrl =~ \"[?&]src=\")"

  depends_on = [google_project_service.apis]
}

# Bandeja de notificaciones (Feature 016, GH #87/#95/#96; NFR-016-005, sección «API de bandeja»; decisión de Neo (d)).
# Exclusión QUIRÚRGICA: solo descarta del registro automático de Cloud Run (a) las solicitudes a la ruta con id
# (/api/notifications/{id}/read: el id viaja en la ruta) y (b) las solicitudes a la lista /api/notifications con ?cursor=
# (el cursor viaja en la query). Se preserva la telemetría HTTP del resto: /api/notifications/summary,
# /api/notifications/preferences, /api/notifications/read-all y la lista sin cursor. Precedente: exclusiones de /api/public/visits y ?src=.
# Aplicar solo tras revisar `terraform plan` (lo ejecuta Neo).
resource "google_logging_project_exclusion" "notifications_id_cursor_requests" {
  project     = var.project_id
  name        = "${var.project_prefix}-exclude-notifications-id-cursor-requests"
  description = "Excluye del sumidero _Default las solicitudes a /api/notifications/{id}/... y la lista de notificaciones con cursor (el id y el cursor no deben quedar en el registro)."
  filter      = "resource.type=\"cloud_run_revision\" AND (httpRequest.requestUrl =~ \"^https?://[^/]+/api/notifications/[^/?]+/\" OR httpRequest.requestUrl =~ \"^https?://[^/]+/api/notifications[?]([^&]*&)?cursor=\")"

  depends_on = [google_project_service.apis]
}

# Enlace de verificación de invitación por correo (023, Bloque F, T3637; INV-023-003, hallazgo M-4 de /rama y T-1 de /trinity).
# El token viaja en la consulta de /register?invite=<token> en los correos ya enviados; el registro de solicitudes de Cloud Run lo guardaría
# en claro en _Default. TRANSICIÓN: la plantilla debe pasar a /register#invite=<token> (fragmento, nunca llega al servidor); mientras existan
# correos antiguos con la consulta, esta exclusión descarta esas solicitudes. Retirarla cuando no queden correos con `?invite=` (plazo de vencimiento).
# Pendiente de aplicación por Neo (Nivel 2) tras revisar `terraform plan`.
resource "google_logging_project_exclusion" "register_invite_requests" {
  project     = var.project_id
  name        = "${var.project_prefix}-exclude-register-invite-requests"
  description = "Excluye del sumidero _Default las solicitudes a /register?invite= (el token de invitación no debe quedar en el registro)."
  filter      = "resource.type=\"cloud_run_revision\" AND httpRequest.requestUrl =~ \"/register[?]([^&]*&)?invite=\""

  depends_on = [google_project_service.apis]
}

# Baja de correo en un clic (023, Bloque F, R4, T3774; D-R4-02, H-R4-01, REQ-INV23-022, INV-023-013). La cabecera List-Unsubscribe
# (RFC 8058) lleva el token en la CONSULTA de POST /api/email/unsubscribe?token=...; el registro de solicitudes de Cloud Run lo guardaría
# en claro en _Default. La exclusión descarta solo las solicitudes POST con consulta a esa ruta: el botón «Confirmar baja» envía el token
# en el cuerpo JSON (la URL no lleva consulta) y se conserva. Cloud Logging no redacta: descarta la entrada entera (riesgo residual asumido, contrato, nota (h)).
# Aplicar solo tras revisar `terraform plan` (lo ejecuta Neo).
resource "google_logging_project_exclusion" "email_unsubscribe_query_requests" {
  project     = var.project_id
  name        = "${var.project_prefix}-exclude-email-unsubscribe-query-requests"
  description = "Excluye del sumidero _Default las solicitudes POST a /api/email/unsubscribe con consulta (el token de baja no debe quedar en el registro)."
  filter      = "resource.type=\"cloud_run_revision\" AND httpRequest.requestMethod=\"POST\" AND httpRequest.requestUrl =~ \"^https?://[^/]+/api/email/unsubscribe[?]\""

  depends_on = [google_project_service.apis]
}

# Página de baja y de restablecimiento (023, R1 y R4; REQ-INV23-014, REQ-INV23-022). El token viaja en el fragmento (#token=), que el navegador
# nunca envía al servidor; esta exclusión cubre igualmente cualquier enlace malformado con ?token= o con ruta de token, para que no quede en _Default.
# Ruta de la SPA: /baja-correo y /restablecer-clave (ambas excluidas de los logs de acceso, contrato email-subscriptions nota (f)).
# Aplicar solo tras revisar `terraform plan` (lo ejecuta Neo).
resource "google_logging_project_exclusion" "baja_correo_restablecer_clave_requests" {
  project     = var.project_id
  name        = "${var.project_prefix}-exclude-baja-correo-restablecer-clave-requests"
  description = "Excluye del sumidero _Default las solicitudes a /baja-correo y /restablecer-clave (un token de baja o de restablecimiento no debe quedar en el registro)."
  filter      = "resource.type=\"cloud_run_revision\" AND httpRequest.requestUrl =~ \"^https?://[^/]+/(baja-correo|restablecer-clave)([?/]|$)\""

  depends_on = [google_project_service.apis]
}

# Retención explícita del sumidero _Default (018, resolución 7, T2516; REQ-IAC18-004). El valor se fija en código para que el plan
# no dependa de la retención por defecto del proyecto. retentionDays actual: verificar en T2595a (paso 2) antes del apply; no se aplica aquí.
resource "google_logging_project_bucket_config" "default_bucket_retention" {
  project        = var.project_id
  location       = "global"
  bucket_id      = "_Default"
  retention_days = 30

  depends_on = [google_project_service.apis]
}
