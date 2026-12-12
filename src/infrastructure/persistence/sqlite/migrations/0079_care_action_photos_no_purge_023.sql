-- Feature 023, Bloque I (GH #112; REQ-FOT23-003, INV-023-006; care-action-photo 0.2.0 APPROVED, firmado por Neo 2026-12-12). Equivale a la 0075 de PostgreSQL.
-- Retencion sin purga (D23-12 simplificada): se retira `hard_purge_at` y su indice y la autoria pasa de `CASCADE` a `SET NULL` (la foto sobrevive a la baja de la cuenta o del enlace; autoria generica «Cuidador»).
-- SQLite no cambia una FK en sitio: se reconstruye la tabla (sin tablas hijas; las filas se copian tal cual). El CHECK de autoria se relaja: ACCOUNT no lleva enlace y LINK no lleva cuenta; el id propio puede ser NULL tras la baja.
CREATE TABLE care_action_photos_v2 (
  id TEXT PRIMARY KEY,
  care_log_entry_id TEXT NOT NULL UNIQUE REFERENCES care_log_entries (id) ON DELETE CASCADE,
  pet_id TEXT NOT NULL REFERENCES pets (id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE,
  mime TEXT NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 2097152),
  uploaded_by_kind TEXT NOT NULL CHECK (uploaded_by_kind IN ('ACCOUNT', 'LINK')),
  care_access_ref TEXT NOT NULL CHECK (length(care_access_ref) BETWEEN 6 AND 60),
  uploaded_by_user_id TEXT NULL REFERENCES users (id) ON DELETE SET NULL,
  uploaded_by_link_id TEXT NULL REFERENCES care_links (id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  CHECK ((uploaded_by_kind = 'ACCOUNT' AND uploaded_by_link_id IS NULL) OR (uploaded_by_kind = 'LINK' AND uploaded_by_user_id IS NULL))
) STRICT;
INSERT INTO care_action_photos_v2 (id, care_log_entry_id, pet_id, object_key, mime, size_bytes, uploaded_by_kind, care_access_ref, uploaded_by_user_id, uploaded_by_link_id, created_at)
  SELECT id, care_log_entry_id, pet_id, object_key, mime, size_bytes, uploaded_by_kind, care_access_ref, uploaded_by_user_id, uploaded_by_link_id, created_at FROM care_action_photos;
DROP TABLE care_action_photos;
ALTER TABLE care_action_photos_v2 RENAME TO care_action_photos;
CREATE INDEX care_action_photos_pet ON care_action_photos (pet_id, created_at);
CREATE INDEX care_action_photos_user ON care_action_photos (uploaded_by_user_id, pet_id);
CREATE INDEX care_action_photos_link ON care_action_photos (uploaded_by_link_id);
