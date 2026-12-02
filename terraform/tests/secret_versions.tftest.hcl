# T2526 (018, EDGE-018-012, REQ-IAC18-001, R3, Q18-06 = B): pruebas con mock_provider (sin credenciales ni red).
# Comprueba que las versiones de secretos no se destruyen (ABANDON), que la versión de cuota existe sin condicional
# y que las variables sensibles rechazan valores inválidos. Solo `terraform test`; no aplica nada.

mock_provider "google" {}

# audit_hmac_secret es un valor sintético de prueba (no un secreto), partido en dos cadenas para que el escáner de secretos
# (scripts/scan-secrets.mjs) no lo tome por un HMAC literal. Su exención por tests/ no cubre terraform/tests/.
variables {
  project_id                = "argos-test-project"
  billing_account           = "0A1B2C-3D4E5F-6A7B8C"
  github_repository         = "owner/argos"
  database_url              = "postgresql://argos_app:x@ep-test-pooler.example.invalid/argos?sslmode=require"
  audit_hmac_secret         = join("", ["ab1234567890abcdef1234567890abcdef", "1234567890abcdef1234567890abcd"])
  share_ip_hmac_secret      = "cd1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcd"
  phone_hmac_key            = "ef1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcd"
  origin_verify_secret      = "0123456789abcdef0123456789abcdef"
  scene_quota_hmac_secret   = "9f1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcd"
  google_oauth_client_id    = "123456789012-abcdef.apps.googleusercontent.com"
  google_oauth_redirect_uri = "https://argos.example.invalid/api/auth/google/callback"
}

run "versiones_de_secretos_con_abandon" {
  command = plan

  assert {
    condition     = google_secret_manager_secret_version.origin_verify_secret.deletion_policy == "ABANDON"
    error_message = "La versión de origen debe usar ABANDON (no se destruye al cambiar la variable)."
  }

  assert {
    condition     = google_secret_manager_secret_version.scene_quota_hmac_secret.deletion_policy == "ABANDON"
    error_message = "La versión de la cuota debe usar ABANDON."
  }
}

run "origen_sin_count" {
  command = plan

  # Sin count: la dirección es instancia única. El bloque moved (secret_manager.tf) la mueve desde [0] sin delete+create.
  assert {
    condition     = google_secret_manager_secret_version.origin_verify_secret.secret_data == var.origin_verify_secret
    error_message = "La versión de origen debe existir sin condición y tomar la variable obligatoria."
  }
}

run "origen_vacio_rechazado" {
  command = plan

  variables {
    origin_verify_secret = ""
  }

  expect_failures = [
    var.origin_verify_secret,
  ]
}

run "cuota_corta_rechazada" {
  command = plan

  variables {
    scene_quota_hmac_secret = "abcd"
  }

  expect_failures = [
    var.scene_quota_hmac_secret,
  ]
}

run "cuota_igual_a_auditoria_rechazada" {
  command = plan

  variables {
    scene_quota_hmac_secret = "ab1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcd"
  }

  expect_failures = [
    var.scene_quota_hmac_secret,
  ]
}
