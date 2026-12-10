-- Traza minima de usuarios (Feature 023, Bloque C, [GH:#164]; T3573; contrato admin-users 0.1.0 APPROVED por Neo, Nivel 2; D23-05 a y b; REQ-USR23-004, REQ-USR23-005, REQ-USR23-013, INV-023-002, EDGE-023-006).
-- @implements REQ-USR23-004, REQ-USR23-005, REQ-USR23-013, INV-023-002, EDGE-023-006
-- Migracion NUEVA y ADITIVA (no edita ninguna anterior). Equivale a la 0059 de PostgreSQL. Corre en la transaccion de runMigrations (INV-ARCH-005).
-- Sin FK a `users` (sobrevive a la baja). SIN correo, fecha de nacimiento, edad, mascotas, IP ni id de la cuenta. `username_key` = minusculas y sin acentos (reserva del nombre, D23-05 b); indice unico mientras exista la fila.
-- `accepted_at` NULL = cuenta aceptada antes de la migracion 0020 (sin aprobacion registrada; no se inventa con la fecha de alta). `removed_at`, `deletion_channel` y `purge_after` (= baja + 36 meses) nacen juntos en la baja.
-- NOMBRE DE COLUMNA: `removed_at` y no `deleted_at` (D23-05 la llama «baja»): el guardia de retencion cero T542 (REQ-BOR-004) prohibe cualquier columna `deleted_at`, y la traza NO es un borrado logico (la cuenta si se borra).
-- Relleno: una fila por cuenta ACTIVE existente. Las solicitudes PENDING y REJECTED NO entran (decision de Neo 2026-12-10).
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
  SELECT lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-a' || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))),
         username, lower(username), COALESCE(json_extract(data, '$.createdAt'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), decided_at
    FROM users WHERE account_status = 'ACTIVE';
