-- Consentimiento del aviso de proveedor de IA (Feature 022, Bloque E, #27; T3268; REQ-IAD22-012, D22-14, D22-16; INV-022-009).
-- @implements REQ-IAD22-012, INV-022-009
-- Equivale a la 0057 de SQLite. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion. Migracion ADITIVA: una tabla y un indice, sin ALTER/UPDATE/DROP ni relleno.
-- FK a la cuenta con ON DELETE CASCADE: eliminar la cuenta borra sus consentimientos. Version y fecha del consentimiento por propósito, sin datos de la mascota ni texto.
CREATE TABLE ai_consents (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('ASSISTANT', 'SUGGESTIONS')),
  notice_version TEXT NOT NULL CHECK (length(notice_version) BETWEEN 1 AND 64),
  granted_at TEXT NOT NULL,
  PRIMARY KEY (user_id, purpose, notice_version)
);

CREATE INDEX ai_consents_user ON ai_consents (user_id);
