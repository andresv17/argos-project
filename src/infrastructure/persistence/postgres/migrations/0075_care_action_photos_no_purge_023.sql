-- Feature 023, Bloque I (GH #112; REQ-FOT23-003, INV-023-006; care-action-photo 0.2.0 APPROVED, firmado por Neo 2026-12-12). Equivale a la 0079 de SQLite.
-- Retencion sin purga (D23-12 simplificada): se retira `hard_purge_at` y su indice (la foto no caduca) y la autoria deja de ser una cascada: al borrar la cuenta o el enlace que la subio, la FK pasa a `SET NULL`
-- y la foto se conserva asociada a la accion (autoria generica «Cuidador»). Solo la cascada de la accion o de la mascota (`care_log_entry_id`, `pet_id`) la elimina.
-- El CHECK de autoria se relaja en consecuencia: ACCOUNT no lleva enlace y LINK no lleva cuenta; el id propio puede ser NULL tras la baja. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion.
DROP INDEX IF EXISTS care_action_photos_purge;
ALTER TABLE care_action_photos DROP COLUMN hard_purge_at;
ALTER TABLE care_action_photos DROP CONSTRAINT IF EXISTS care_action_photos_check;
ALTER TABLE care_action_photos DROP CONSTRAINT IF EXISTS care_action_photos_uploaded_by_user_id_fkey;
ALTER TABLE care_action_photos DROP CONSTRAINT IF EXISTS care_action_photos_uploaded_by_link_id_fkey;
ALTER TABLE care_action_photos ADD CONSTRAINT care_action_photos_uploaded_by_user_id_fkey FOREIGN KEY (uploaded_by_user_id) REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE care_action_photos ADD CONSTRAINT care_action_photos_uploaded_by_link_id_fkey FOREIGN KEY (uploaded_by_link_id) REFERENCES care_links (id) ON DELETE SET NULL;
ALTER TABLE care_action_photos ADD CONSTRAINT care_action_photos_authorship_check CHECK ((uploaded_by_kind = 'ACCOUNT' AND uploaded_by_link_id IS NULL) OR (uploaded_by_kind = 'LINK' AND uploaded_by_user_id IS NULL));
