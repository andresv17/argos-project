-- Feature 023, Bloque I, T3693 (GH #112; REQ-FOT23-001..005, INV-023-006, EDGE-023-011; care-action-photo 0.1.0 APPROVED, B1..B4 de Neo). Migracion NUEVA y ADITIVA: dos tablas. Equivale a la 0074 de PostgreSQL.
-- `care_action_photos`: 1 foto por accion de cuidado (UNIQUE care_log_entry_id), tabla PROPIA (no pet_media: no cuenta en el album ni en la cuota del dueno). `object_key` = care/<petId>/photo/<objectId>.
-- `care_access_ref` = `user:<id>` | `link:<id>` (acceso de cuidador que autorizo la subida; tambien es el ambito del contador diario). `hard_purge_at` = menor entre creacion + 90 dias y el fin del acceso (D23-12); al revocar se recalcula.
-- FK CASCADE con la accion, la mascota, la cuenta autora y el enlace: la baja o el borrado quitan la fila; el objeto lo recoge la conciliacion (prefijo care/). Sin datos personales.
-- `care_action_photo_daily`: contador propio por ambito y dia civil de America/Bogota (10 fotos aceptadas; 409/413/415 no consumen). Sin PII; el barrido borra los dias de mas de 2 dias. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion.
CREATE TABLE care_action_photos (
  id TEXT PRIMARY KEY,
  care_log_entry_id TEXT NOT NULL UNIQUE REFERENCES care_log_entries (id) ON DELETE CASCADE,
  pet_id TEXT NOT NULL REFERENCES pets (id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE,
  mime TEXT NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 2097152),
  uploaded_by_kind TEXT NOT NULL CHECK (uploaded_by_kind IN ('ACCOUNT', 'LINK')),
  care_access_ref TEXT NOT NULL CHECK (length(care_access_ref) BETWEEN 6 AND 60),
  uploaded_by_user_id TEXT NULL REFERENCES users (id) ON DELETE CASCADE,
  uploaded_by_link_id TEXT NULL REFERENCES care_links (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  hard_purge_at TEXT NOT NULL,
  CHECK ((uploaded_by_kind = 'ACCOUNT' AND uploaded_by_user_id IS NOT NULL AND uploaded_by_link_id IS NULL) OR (uploaded_by_kind = 'LINK' AND uploaded_by_link_id IS NOT NULL AND uploaded_by_user_id IS NULL))
) STRICT;
CREATE INDEX care_action_photos_pet ON care_action_photos (pet_id, created_at);
CREATE INDEX care_action_photos_purge ON care_action_photos (hard_purge_at);
CREATE INDEX care_action_photos_user ON care_action_photos (uploaded_by_user_id, pet_id);
CREATE INDEX care_action_photos_link ON care_action_photos (uploaded_by_link_id);
CREATE TABLE care_action_photo_daily (
  scope TEXT NOT NULL CHECK (length(scope) BETWEEN 6 AND 60),
  day TEXT NOT NULL CHECK (length(day) = 10),
  uploaded INTEGER NOT NULL CHECK (uploaded >= 0),
  PRIMARY KEY (scope, day)
) STRICT;
CREATE INDEX care_action_photo_daily_day ON care_action_photo_daily (day);
