-- Feature 023, Bloque F, T3810 (GH #76; D23-19, REQ-AUT23-010, INV-023-003). Migracion NUEVA y ADITIVA: una tabla. PROPUESTA, sin aplicar contra bases reales. Equivale a la 0069 de SQLite.
-- Solo hashes: `token_hash` = SHA-256 del token del enlace; `email_hash` = HMAC del correo local que se verifica (si cambia, el token ya no sirve). NUNCA el token ni el correo en claro. Un solo uso (`consumed_at`).
-- FK a users con ON DELETE CASCADE: al eliminar la cuenta desaparecen sus tokens. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion.
CREATE TABLE email_verification_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  email_hash TEXT NOT NULL CHECK (length(email_hash) = 64),
  token_hash TEXT NOT NULL CHECK (length(token_hash) = 64),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT NULL
);
CREATE UNIQUE INDEX email_verification_tokens_token_hash ON email_verification_tokens (token_hash);
CREATE INDEX email_verification_tokens_user ON email_verification_tokens (user_id);
CREATE INDEX email_verification_tokens_created ON email_verification_tokens (created_at);
