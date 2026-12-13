-- Feature 023, Bloque F, R4 (T3761; GH #76; REQ-INV23-021, REQ-INV23-023, INV-023-013, D-R4-05). Migracion NUEVA y ADITIVA: una tabla. PROPUESTA, sin aplicar contra bases reales. Equivale a la 0072 de PostgreSQL (la numeracion de SQLite va 4 por delante).
-- Lista opt-in de Novedades. Fila ausente = NOVEDADES false (sin relleno masivo). El alta escribe subscribed = 1 con consent_at; la baja escribe subscribed = 0 y CONSERVA consent_at como prueba 24 meses desde updated_at (despues la fila se purga).
-- FK a users con ON DELETE CASCADE (borrar la cuenta elimina la fila). Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion.
CREATE TABLE email_subscriptions (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  list TEXT NOT NULL CHECK (list IN ('NOVEDADES')),
  subscribed INTEGER NOT NULL CHECK (subscribed IN (0, 1)),
  source TEXT NOT NULL CHECK (source IN ('REGISTRATION', 'ACCOUNT', 'UNSUBSCRIBE_LINK')),
  consent_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, list)
) STRICT;
CREATE INDEX email_subscriptions_updated ON email_subscriptions (updated_at);
