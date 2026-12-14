# Servicio Cloud Run "carcasa" (REQ-CLD-002, REQ-IAC-010, REQ-IAC-012, ADR-003-11). Terraform posee escala,
# recursos, cuenta de ejecución e ingress. Imagen, env, sondas /healthz, secretos (versión numérica) y tráfico
# los fija y mueve el pipeline de aplicación (deploy-argos.yml); por eso ignore_changes los cubre.
# Primer apply: imagen marcadora pública SIN sondas propias (sonda TCP por defecto) y SIN referencias a
# secretos ni env (REQ-CLD-005 los inyecta CI). Los nombres de atributo de ignore_changes son [verificar] en T469.

# Medios (T561, ADR-004-01, E3-05): el entorno de medios NO se declara aquí (REQ-IAC-012; ignore_changes lo
# cubre y --set-env-vars de deploy-argos.yml reemplaza todo el entorno). Valores que debe inyectar el pipeline:
# ARGOS_MEDIA_DRIVER=gcs, ARGOS_MEDIA_BUCKET=<project_prefix>-<project_id>-media (google_storage_bucket.media),
# ARGOS_MEDIA_SIGNED_URL_TTL_SECONDS=300, ARGOS_MEDIA_MAX_BYTES=10485760,
# ARGOS_MEDIA_MAX_BYTES_PER_OWNER=1073741824, ARGOS_MEDIA_MAX_CONCURRENT_UPLOADS=4.
# Memoria y tiempo (enmienda 006, N2-05 y N2-11; REQ-CLD-002): 1Gi y timeout de 120 s. El worker de la escena (POST /internal/scene-worker) es una
# solicitud real que espera la generación (T_GEN 90 s por defecto, máximo 105 s) y la tarea de Cloud Tasks lleva dispatchDeadline de 130 s; las
# 4 subidas simultáneas de 10 MiB de 004 (40 MiB en vuelo) caben de sobra. La concurrencia 20 por instancia no cambia: el tope de subidas lo impone la app.
# El cambio crea una revisión nueva que puede recibir tráfico sin pasar el smoke test (traffic ignorado): aplicar fuera de un despliegue --no-traffic.

# Google OAuth (008, REQ-SSO8-007): el entorno NO se declara aquí (mismo patrón que los medios; env ignorado y --set-env-vars de
# deploy-argos.yml reemplaza todo el entorno). Contrato que debe inyectar el pipeline en el despliegue:
# GOOGLE_OAUTH_CLIENT_ID=<var.google_oauth_client_id>, GOOGLE_OAUTH_REDIRECT_URI=<output google_oauth_redirect_uri>,
# GOOGLE_OAUTH_CLIENT_SECRET desde Secret Manager (secreto argos-google-oauth-client-secret, versión numérica resuelta por CI, nunca el valor).
# El secreto solo lo lee argos-run (secretAccessor, iam.tf). Mientras no exista versión, el despliegue con la referencia falla.
# Portal /admin (009, REQ-ADM9-003): ARGOS_ADMIN_EMAILS desde Secret Manager (secreto argos-admin-emails, versión numérica resuelta por CI).
# Correo de invitaciones (023, Bloque F, T3637; decisión de Neo: Resend, remitente no-reply@tipi.pet). Contrato que inyecta deploy-argos.yml
# (Terraform no fija el entorno ni los secretos del servicio: ignore_changes los cubre):
#   ARGOS_INVITE_HMAC_SECRET desde argos-invite-hmac-secret:<versión numérica>. OBLIGATORIO: sin su versión el despliegue se aborta
#   (NODE_ENV=production exige la clave; sin ella la app no arranca).
#   ARGOS_INVITE_EMAIL_ENC_KEY desde argos-invite-email-enc-key:<versión numérica> (cifrado del correo pendiente, T3790). OBLIGATORIO: sin su
#   versión el despliegue se aborta. ARGOS_INVITE_EMAIL_ENC_KEY_VERSION=1 es variable normal (no secreto) y va fijo en --set-env-vars.
#   ARGOS_MASTER_KEY desde argos-master-key:<versión numérica> (clave maestra HKDF, 024 T4172). OBLIGATORIO: sin su versión el despliegue se aborta.
#   EMAIL_DRIVER=resend, EMAIL_FROM=no-reply@tipi.pet y RESEND_API_KEY desde argos-resend-api-key:<versión numérica>: solo si existe esa
#   versión. Sin ella, EMAIL_DRIVER no se define: la app arranca con el correo DESCONECTADO (503 en invitaciones). EMAIL_DRIVER=resend sin
#   clave o remitente NO arranca (email-config.ts, fail-closed), por eso la clave y EMAIL_DRIVER van juntos. Neo enciende
#   email.verification_required aparte, con el envío probado.

resource "google_cloud_run_v2_service" "argos" {
  project  = var.project_id
  name     = "argos"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_ALL"

  deletion_protection = true

  labels = {
    app        = "argos"
    managed-by = "terraform"
  }

  template {
    service_account                  = google_service_account.run.email
    timeout                          = "120s"
    max_instance_request_concurrency = 20

    scaling {
      min_instance_count = 0
      max_instance_count = 2
    }

    containers {
      image = "us-docker.pkg.dev/cloudrun/container/hello"

      resources {
        limits = {
          cpu    = "1"
          memory = "1Gi"
        }
        cpu_idle          = true
        startup_cpu_boost = true
      }
    }
  }

  lifecycle {
    # DEUDA-INFRA-CLOUDRUN-409: `template[0].revision` NO se ignora (el nombre de revision lo fija Terraform, no el despliegue de la aplicacion);
    # ignorarlo provocaba el 409 de revision ya existente. tests/unit/terraform-cloud-run.spec.ts blinda que no vuelva a la lista.
    ignore_changes = [
      traffic,
      client,
      client_version,
      template[0].labels,
      template[0].annotations,
      template[0].containers[0].image,
      template[0].containers[0].env,
      template[0].containers[0].startup_probe,
      template[0].containers[0].liveness_probe,
    ]
  }

  depends_on = [google_project_service.apis]
}
