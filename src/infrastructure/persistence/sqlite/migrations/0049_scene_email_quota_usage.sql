-- Cuota propia de escenas ligada al CORREO (Feature 017, A2, T2421; AD-17-30, REQ-BUG17-014, EDGE-017-020, EDGE-017-021; dictamen /rama 2026-12-01 firmado por Neo, Nivel 2).
-- @implements REQ-BUG17-014, REQ-BUG17-006
-- Migracion NUEVA y ADITIVA: una tabla y un indice, mas la fila sembrada del cupo global. No edita 0013, 0048 ni ninguna anterior. Equivale a la 0045 de PostgreSQL.
-- La clave `email_key` es el HMAC-SHA256 en hex minusculas de 64 caracteres (prefijos de dominio mail: o user:); el CHECK impide guardar un correo en claro. Sin llaves foraneas ni cascada: borrar
-- y recrear el hogar no reinicia la cuota. SIN backfill: el calculo de la clave necesita la clave dedicada de la aplicacion, que nunca entra en SQL ni en migraciones; el consumo previo por hogar no
-- se migra y, al desplegar, la cuota de la ventana en curso vuelve a su valor inicial (nota de version).
CREATE TABLE scene_email_quota_usage (
  email_key TEXT NOT NULL CHECK (length(email_key) = 64 AND email_key NOT GLOB '*[^0-9a-f]*'),
  window_key TEXT NOT NULL CHECK (length(window_key) BETWEEN 7 AND 10),
  consumed_generations INTEGER NOT NULL CHECK (consumed_generations >= 0),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (email_key, window_key)
) STRICT;

-- Indice para la purga de ventanas vencidas del mantenimiento.
CREATE INDEX scene_email_quota_usage_window ON scene_email_quota_usage (window_key);

-- Cupo global sembrado en 80 (AD-17-29): sin sobrescribir una fila existente; lo que muestra /admin es lo que aplica el servidor.
INSERT INTO platform_parameters (key, value, description, updated_at, updated_by_user_id)
VALUES ('scene.global_quota_max', '80', 'Cuota global mensual de imágenes de escena', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL)
ON CONFLICT (key) DO NOTHING;
