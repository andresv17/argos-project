-- Enlace temporal de cuidador (Feature 015, Bloque E, T2055, GH #90; REQ-ENL15-004, REQ-ENL15-005, REQ-ENL15-008, REQ-ENL15-009, NFR-015-002, NFR-015-004, ADR-015-06, MAG-E-01, MAG-E-03, N-1, A-1; data-model.md Bloque E; deploy-rolling-bloque-E.md fase A).
-- @implements REQ-ENL15-004, REQ-ENL15-005, REQ-ENL15-008, REQ-ENL15-009, NFR-015-002, NFR-015-004
-- Migracion NUEVA y ADITIVA (FASE A del despliegue rodante): tres tablas nuevas y tres columnas NULLables en `care_log_entries`; ni UPDATE masivo ni DROP ni reconstruccion de tablas existentes. Equivale a la 0044 de SQLite. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion y registra la version.
-- SIN CHECK/trigger de autoria ni backfill (FASE B, migracion posterior bajo compuerta de Neo; ver deploy-rolling-bloque-E.md): la revision anterior sigue escribiendo filas validas con las tres columnas de autoria a NULL.
-- 1) care_links: estado DERIVADO (ADR-015-07: ACTIVE <=> revoked_at IS NULL AND now < expires_at), sin columna de estado. `token_hash` = SHA-256 hex (64); NUNCA el token. FK a pets CASCADE (el enlace muere con la mascota); FK a users SET NULL (el borrado de cuenta revoca antes, EDGE-015-023).
-- 2) care_link_routine_optins: opt-in por rutina MEDICATION (MAG-E-01); sin fila = no habilitada. Solo MEDICATION lo valida el dominio. CASCADE con la rutina: una version nueva nace deshabilitada.
-- 3) care_link_audit: traza interna (REQ-ENL15-008, N-1) SOLO con `care_links.id` (UUID) y `pet_id`: SIN FK a care_links ni a pets (sobrevive a la purga) y SIN label ni derivado del label ni token ni hash. Una fila por (enlace, evento): CREATED, REVOKED, EXPIRED.
-- 4) care_log_entries: autoria por enlace (`performed_by_link_id`, FK SET NULL), etiqueta-instantanea (`performed_by_label`, la purga la sustituye por «Cuidador temporal», D1; el borrado de cuenta escribe «Usuario eliminado», A-1) y reversion por enlace (`reverted_by_link_id`, FK SET NULL).
CREATE TABLE care_links (
  id TEXT PRIMARY KEY CHECK (length(id) = 36),
  pet_id TEXT NOT NULL REFERENCES pets (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  label TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 60),
  created_by_user_id TEXT REFERENCES users (id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  revoked_by_user_id TEXT REFERENCES users (id) ON DELETE SET NULL,
  revoke_reason TEXT CHECK (revoke_reason IS NULL OR revoke_reason IN ('OWNER', 'CREATOR_LEFT', 'ACCOUNT_DELETED', 'PET_DECEASED')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  CHECK (expires_at > created_at),
  CHECK ((revoked_at IS NULL) = (revoke_reason IS NULL))
);
CREATE INDEX care_links_pet_expires ON care_links (pet_id, expires_at);
CREATE INDEX care_links_creator ON care_links (created_by_user_id);

CREATE TABLE care_link_routine_optins (
  routine_id TEXT PRIMARY KEY REFERENCES care_routines (id) ON DELETE CASCADE,
  enabled_by_user_id TEXT REFERENCES users (id) ON DELETE SET NULL,
  enabled_at TEXT NOT NULL
);

CREATE TABLE care_link_audit (
  link_id TEXT NOT NULL CHECK (length(link_id) = 36),
  event TEXT NOT NULL CHECK (event IN ('CREATED', 'REVOKED', 'EXPIRED')),
  pet_id TEXT NOT NULL CHECK (length(pet_id) = 36),
  actor_user_id TEXT REFERENCES users (id) ON DELETE SET NULL,
  occurred_at TEXT NOT NULL,
  expires_at TEXT,
  revoke_reason TEXT CHECK (revoke_reason IS NULL OR revoke_reason IN ('OWNER', 'CREATOR_LEFT', 'ACCOUNT_DELETED', 'PET_DECEASED')),
  PRIMARY KEY (link_id, event)
);
CREATE INDEX care_link_audit_occurred ON care_link_audit (occurred_at);

ALTER TABLE care_log_entries ADD COLUMN performed_by_link_id TEXT REFERENCES care_links (id) ON DELETE SET NULL;
ALTER TABLE care_log_entries ADD COLUMN performed_by_label TEXT;
ALTER TABLE care_log_entries ADD COLUMN reverted_by_link_id TEXT REFERENCES care_links (id) ON DELETE SET NULL;
CREATE INDEX care_log_entries_performed_link ON care_log_entries (performed_by_link_id) WHERE performed_by_link_id IS NOT NULL;
CREATE INDEX care_log_entries_reverted_link ON care_log_entries (reverted_by_link_id) WHERE reverted_by_link_id IS NOT NULL;
