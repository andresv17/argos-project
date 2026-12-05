-- Acceso de administrador con usuario y contrasena (Feature 021, Bloque O, [GH:#139]; anexo admin-credentials-annex.md APPROVED por Neo, Nivel 2, T3110; REQ-ADM21-010..014, NFR-021-009).
-- @implements REQ-ADM21-010, REQ-ADM21-011, REQ-ADM21-012, INV-021-009, EDGE-021-027, EDGE-021-029
-- Migracion NUEVA y ADITIVA: solo CREATE TABLE / CREATE INDEX; ningun ALTER, UPDATE ni DROP y sin relleno de datos. No toca admin_identities ni admin_delegates (sus CHECK son solo-Google).
-- Equivale a la 0049 de PostgreSQL. Sin clave foranea (INV-ADM9-002): el admin_id puede venir de identidades, delegados o credenciales.
-- `password_hash` guarda SOLO la huella scrypt (`scrypt$N$r$p$sal$hash`); la contrasena (temporal o no) nunca se persiste. `admin_credential_sessions` guarda solo el SHA-256 del identificador.

CREATE TABLE admin_credentials (
  admin_id TEXT PRIMARY KEY CHECK (length(admin_id) = 36),
  username TEXT NOT NULL CHECK (length(username) BETWEEN 3 AND 64),
  username_lower TEXT NOT NULL CHECK (username_lower = lower(username)),
  password_hash TEXT NOT NULL,
  must_change_password INTEGER NOT NULL CHECK (must_change_password IN (0, 1)),
  password_changed_at TEXT,
  role TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN', 'OPERATOR', 'SUPPORT')),
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'DISABLED')),
  person_id TEXT,
  created_by_admin_id TEXT NOT NULL CHECK (length(created_by_admin_id) = 36),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (must_change_password = 1 OR password_changed_at IS NOT NULL)
) STRICT;
CREATE UNIQUE INDEX admin_credentials_username ON admin_credentials (username_lower);

CREATE TABLE admin_credential_sessions (
  token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
  admin_id TEXT NOT NULL CHECK (length(admin_id) = 36),
  created_at TEXT NOT NULL,
  last_activity_at TEXT NOT NULL,
  revoked_at TEXT,
  CHECK (last_activity_at >= created_at)
) STRICT;
CREATE INDEX admin_credential_sessions_admin ON admin_credential_sessions (admin_id);

CREATE TABLE admin_credential_attempts (
  username_lower TEXT NOT NULL,
  failed_at TEXT NOT NULL
) STRICT;
CREATE INDEX admin_credential_attempts_user ON admin_credential_attempts (username_lower, failed_at);
