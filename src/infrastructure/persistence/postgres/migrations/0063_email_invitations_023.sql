-- Feature 023, Bloque F, T3626 (GH #76; REQ-INV23-003, REQ-INV23-005, REQ-INV23-010, INV-023-003). Migracion NUEVA y ADITIVA: una tabla. PROPUESTA, sin aplicar contra bases reales. Equivale a la 0067 de SQLite.
-- Solo hashes: `token_hash` = SHA-256 del token opaco de un solo uso; `email_hash` = HMAC del correo normalizado (deduplicar y validar la coincidencia). NUNCA el correo ni el token en claro.
-- Sin clave foranea al invitador ni al invitado: al eliminar la cuenta del invitador la fila queda `REVOKED` (T3632, EDGE-023-007) sin dato personal; la purga por retencion la hace el mantenimiento.
-- Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion y registra la version.
CREATE TABLE email_invitations (
  id TEXT PRIMARY KEY,
  inviter_user_id TEXT NOT NULL,
  email_hash TEXT NOT NULL CHECK (length(email_hash) = 64),
  token_hash TEXT NOT NULL CHECK (length(token_hash) = 64),
  expires_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'CONSUMED', 'REVOKED', 'EXPIRED')),
  context_kind TEXT NULL CHECK (context_kind IS NULL OR context_kind IN ('HOUSEHOLD', 'CO_OWNER', 'CAREGIVER')),
  context_ref TEXT NULL,
  context_role TEXT NULL,
  created_at TEXT NOT NULL,
  last_sent_at TEXT NOT NULL,
  resend_count INTEGER NOT NULL DEFAULT 0 CHECK (resend_count >= 0),
  consumed_at TEXT NULL,
  consumed_by_user_id TEXT NULL
);
CREATE UNIQUE INDEX email_invitations_token_hash ON email_invitations (token_hash);
CREATE INDEX email_invitations_inviter ON email_invitations (inviter_user_id, status);
CREATE INDEX email_invitations_created ON email_invitations (created_at);
