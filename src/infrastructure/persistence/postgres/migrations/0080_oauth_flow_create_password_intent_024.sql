-- Feature 024, Bloque D (T3974; GH #180; contrato account-credentials 0.1.0 APPROVED, T24-01, REQ-CRD24-002, EDGE-024-029): intencion `CREATE_PASSWORD` de `oauth_flow_states` (re-autenticacion reciente con Google
-- para fijar la primera contrasena local de una cuenta solo-Google; distinta de `DELETE`: una prueba no sirve para la otra intencion). Misma reconstruccion que la 0014 (tabla temporal y recreacion dentro de la transaccion del ejecutor); conserva
-- `invitation_id` (0064). CREATE_PASSWORD lleva `user_id` y `origin_session_hash` como LINK/DELETE y admite `pending_subject` (marca de la prueba). Equivale a la 0084 de SQLite.

CREATE TEMPORARY TABLE oauth_flow_states_old AS SELECT * FROM oauth_flow_states;
DROP TABLE oauth_flow_states;

CREATE TABLE oauth_flow_states (
  token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
  phase TEXT NOT NULL CHECK (phase IN ('AUTHORIZATION', 'USERNAME')),
  intent TEXT NOT NULL CHECK (intent IN ('LOGIN', 'LINK', 'DELETE', 'CREATE_PASSWORD')),
  state TEXT,
  nonce TEXT,
  code_verifier TEXT,
  user_id TEXT REFERENCES users (id) ON DELETE CASCADE,
  origin_session_hash TEXT,
  pending_subject TEXT,
  pending_email TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  invitation_id TEXT NULL,
  CHECK (expires_at > created_at),
  CHECK ((phase = 'AUTHORIZATION' AND state IS NOT NULL AND nonce IS NOT NULL AND code_verifier IS NOT NULL AND (pending_subject IS NULL OR intent IN ('DELETE', 'CREATE_PASSWORD')) AND pending_email IS NULL) OR (phase = 'USERNAME' AND intent = 'LOGIN' AND state IS NULL AND nonce IS NULL AND code_verifier IS NULL AND pending_subject IS NOT NULL AND pending_email IS NOT NULL)),
  CHECK ((intent IN ('LINK', 'DELETE', 'CREATE_PASSWORD')) = (user_id IS NOT NULL)),
  CHECK ((intent IN ('LINK', 'DELETE', 'CREATE_PASSWORD')) = (origin_session_hash IS NOT NULL)),
  CHECK (origin_session_hash IS NULL OR length(origin_session_hash) = 64)
);

INSERT INTO oauth_flow_states (token_hash, phase, intent, state, nonce, code_verifier, user_id, origin_session_hash, pending_subject, pending_email, created_at, expires_at, consumed_at, invitation_id)
  SELECT token_hash, phase, intent, state, nonce, code_verifier, user_id, origin_session_hash, pending_subject, pending_email, created_at, expires_at, consumed_at, invitation_id FROM oauth_flow_states_old;

DROP TABLE oauth_flow_states_old;

CREATE INDEX oauth_flow_states_expires ON oauth_flow_states (expires_at);
CREATE INDEX oauth_flow_states_user_id ON oauth_flow_states (user_id);
