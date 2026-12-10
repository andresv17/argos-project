-- Traza minima de usuarios (Feature 023, Bloque C, [GH:#164]; T3573; contrato admin-users 0.1.0 APPROVED por Neo, Nivel 2; D23-05 a y b; REQ-USR23-004, REQ-USR23-005, REQ-USR23-013, INV-023-002, EDGE-023-006).
-- @implements REQ-USR23-004, REQ-USR23-005, REQ-USR23-013, INV-023-002, EDGE-023-006
-- Equivale a la 0063 de SQLite. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion y registra la version. Sin FK a `users`; sin correo, fecha de nacimiento, edad, mascotas, IP ni id de la cuenta.
-- `accepted_at` NULL = cuenta previa a la migracion 0020. `removed_at`, `deletion_channel` y `purge_after` (= baja + 36 meses) nacen juntos. Relleno: una fila por cuenta ACTIVE existente (PENDING y REJECTED no entran).
CREATE TABLE user_existence_trace (
  id TEXT PRIMARY KEY CHECK (length(id) = 36),
  username_pseudonym TEXT NOT NULL CHECK (length(username_pseudonym) BETWEEN 1 AND 64),
  username_key TEXT NOT NULL CHECK (length(username_key) BETWEEN 1 AND 64),
  requested_at TEXT NOT NULL,
  accepted_at TEXT,
  removed_at TEXT,
  deletion_channel TEXT CHECK (deletion_channel IN ('ADMIN_BAJA', 'SELF_PORTAL')),
  purge_after TEXT,
  CHECK ((removed_at IS NULL AND deletion_channel IS NULL AND purge_after IS NULL) OR (removed_at IS NOT NULL AND deletion_channel IS NOT NULL AND purge_after IS NOT NULL))
);
CREATE UNIQUE INDEX user_existence_trace_username_key ON user_existence_trace (username_key);
CREATE INDEX user_existence_trace_purge_after ON user_existence_trace (purge_after) WHERE purge_after IS NOT NULL;
INSERT INTO user_existence_trace (id, username_pseudonym, username_key, requested_at, accepted_at)
  SELECT gen_random_uuid()::text, username, lower(username), COALESCE(data->>'createdAt', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')), decided_at
    FROM users WHERE account_status = 'ACTIVE';
