-- Perfil propio del administrador en /admin (Feature 021, Bloque I-bis, [GH:#139]; DD-21-14..DD-21-18; T3130 firmada por Neo; REQ-ADM21-005, REQ-ADM21-006, NFR-021-008).
-- @implements REQ-ADM21-005, REQ-ADM21-006, INV-021-012, INV-021-013, EDGE-021-031
-- Migracion NUEVA y ADITIVA: una tabla; ningun ALTER, UPDATE ni DROP y sin relleno (administrador sin fila = valores por defecto, EDGE-021-031). Equivale a la 0050 de PostgreSQL.
-- Sin clave foranea (INV-ADM9-002). `version` alimenta el ETag y empieza en 1; `avatar_version` no baja al quitar la foto; la clave del objeto se DERIVA (`admins/<admin_id>/avatar/<avatar_object_id>`).

CREATE TABLE admin_profiles (
  admin_id TEXT PRIMARY KEY CHECK (length(admin_id) = 36),
  display_name TEXT CHECK (display_name IS NULL OR length(display_name) BETWEEN 1 AND 60),
  language TEXT NOT NULL CHECK (language = 'es'),
  time_zone TEXT CHECK (time_zone IS NULL OR length(time_zone) BETWEEN 1 AND 64),
  notify_pending_registrations INTEGER NOT NULL CHECK (notify_pending_registrations IN (0, 1)),
  notify_open_disputes INTEGER NOT NULL CHECK (notify_open_disputes IN (0, 1)),
  avatar_version INTEGER NOT NULL CHECK (avatar_version >= 0),
  avatar_object_id TEXT CHECK (avatar_object_id IS NULL OR length(avatar_object_id) = 36),
  version INTEGER NOT NULL CHECK (version >= 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (avatar_object_id IS NULL OR avatar_version >= 1)
) STRICT;
