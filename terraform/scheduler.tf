# Job de mantenimiento cada 15 min (REQ-CLD-007, NFR-CLD-001, ADR-003-06; 016 Q16-13 = B). UN solo job: 1 de 3 gratis (cupo de
# la cuenta de facturación). Cadencia */15 America/Bogota (016 REQ-EMI16-008; antes 06:00 diario). Llama por OIDC a
# POST /internal/maintenance con la cuenta argos-scheduler (run.invoker en iam.tf). La audiencia es la URL del
# servicio sin ruta: la misma que la app recibe en ARGOS_OIDC_AUDIENCE (REQ-SEC-007). Sin cuerpo ni cabeceras.

resource "google_cloud_scheduler_job" "maintenance" {
  project     = var.project_id
  region      = var.region
  name        = "argos-maintenance"
  description = "Mantenimiento diario de Argos (ADR-002-14)"
  schedule    = "*/15 * * * *"
  time_zone   = "America/Bogota"

  http_target {
    http_method = "POST"
    uri         = "${google_cloud_run_v2_service.argos.uri}/internal/maintenance"

    oidc_token {
      service_account_email = google_service_account.scheduler.email
      audience              = google_cloud_run_v2_service.argos.uri
    }
  }

  depends_on = [google_project_service.apis, google_cloud_run_v2_service_iam_member.scheduler_invoker]
}
