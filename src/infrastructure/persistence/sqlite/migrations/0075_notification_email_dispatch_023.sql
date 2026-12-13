-- Feature 023, Bloque F, R3 (T3753; GH #76; REQ-INV23-019, INV-023-013, H-R3-01 aprobada por Neo 2026-12-11). Migracion NUEVA y ADITIVA: una tabla. PROPUESTA, sin aplicar contra bases reales. Equivale a la 0071 de PostgreSQL.
-- Reserva de envio unico: el despachador hace INSERT ... ON CONFLICT DO NOTHING ANTES de enviar y solo envia si inserto. Sin correo, contenido, tipo ni mascota. Sin reintento. Purga: filas con sent_at de mas de 45 dias.
-- FK a users con ON DELETE CASCADE. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion.
CREATE TABLE notification_email_dispatch (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  dedupe_key TEXT NOT NULL CHECK (length(dedupe_key) BETWEEN 1 AND 200),
  sent_at TEXT NOT NULL,
  PRIMARY KEY (user_id, dedupe_key)
) STRICT;
CREATE INDEX notification_email_dispatch_sent ON notification_email_dispatch (sent_at);
