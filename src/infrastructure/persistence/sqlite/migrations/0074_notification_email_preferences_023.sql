-- Feature 023, Bloque F, R3 (T3752; GH #76; D23-26, REQ-INV23-018, EDGE-023-026). Migracion NUEVA y ADITIVA: una tabla. PROPUESTA, sin aplicar contra bases reales. Equivale a la 0070 de PostgreSQL (la numeracion de SQLite va 4 por delante).
-- Solo guarda lo que el usuario cambio: SIN relleno masivo. Fila ausente = defecto del tema (true solo QR_CONTACT_LEFT, aplicado por el codigo al leer). Independiente de notification_preferences de 016 (canal in-app).
-- FK a users con ON DELETE CASCADE. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion.
CREATE TABLE notification_email_preferences (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  topic TEXT NOT NULL CHECK (topic IN ('QR_CONTACT_LEFT', 'QR_SCANNED', 'ACTION_REQUIRED', 'HEALTH_REMINDERS', 'CAREGIVER')),
  enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, topic)
) STRICT;
