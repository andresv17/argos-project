-- Feature 023, Bloque F, R1 (T3738; GH #76; D23-26, REQ-INV23-012/013, INV-023-012/013). Migracion NUEVA y ADITIVA: una tabla. PROPUESTA, sin aplicar contra bases reales. Equivale a la 0069 de PostgreSQL (la numeracion de SQLite va 4 por delante).
-- Solo hash: `token_hash` = SHA-256 del token del enlace /restablecer-clave#token=... NUNCA el token ni el correo en claro. Un solo uso (`consumed_at`); solo el ultimo token de cada cuenta vale (el repositorio consume los previos al emitir).
-- FK a users con ON DELETE CASCADE: al eliminar la cuenta desaparecen sus tokens. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion.
CREATE TABLE password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL CHECK (length(token_hash) = 64),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT NULL
);
CREATE UNIQUE INDEX password_reset_tokens_token_hash ON password_reset_tokens (token_hash);
CREATE INDEX password_reset_tokens_user ON password_reset_tokens (user_id);
CREATE INDEX password_reset_tokens_created ON password_reset_tokens (created_at);
