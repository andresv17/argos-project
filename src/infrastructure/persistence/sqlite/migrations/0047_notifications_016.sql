-- Centro de Notificaciones Tipi (Feature 016, Bloque B, T2222, GH #95; REQ-NOT16-001, REQ-NOT16-002, NFR-016-002, NFR-016-004, SC-016-003, SC-016-025; data-model.md Bloques B y E).
-- @implements REQ-NOT16-001, REQ-NOT16-002, REQ-NOT16-010, NFR-016-002, NFR-016-004, INV-NOT16-007
-- UNA sola migracion por motor (Q16-15 = A, firmada por Neo): crea `notifications` Y `notification_preferences`. No existen 0048 ni 0044. Equivale a la 0043 de PostgreSQL (mismos CHECK y mismos indices).
-- Migracion NUEVA y ADITIVA: dos tablas nuevas, sin tocar ninguna existente; sin UPDATE masivo, DROP ni reconstruccion de tablas; sin siembra (fila ausente de preferencias = las tres activas).
-- Marcas de tiempo como TEXT ISO-8601 UTC (YYYY-MM-DDTHH:mm:ss.sssZ), como 012/015. Sin CHECK con regex (SQLite no tiene REGEXP): los formatos se validan en dominio (`notification-policy.ts`).
-- `type` NO lleva CHECK IN de catalogo (/mifune P5): el catalogo vive solo en el dominio y falla cerrado; la unica cota es su longitud. La pareja (type, category) y la tabla de params por type las valida el dominio.
-- `params` es TEXT (no se consulta su contenido) con tope de 512; sin IP, agente, microchip, telefono, correo, token ni su hash, ni id del enlace temporal (sin `care_link_id`, Q16-10 = B).
-- `actor_user_id` (Q16-16 = B) queda en NULL al borrar la cuenta del actor (ON DELETE SET NULL); `resolved_at` (Q16-05 = C): NULL = la fuente sigue abierta.
-- Indices: bandeja (data-model); parcial de pendientes abiertas; de `source_id` para `resolveBySource`; (recipient, pet_id) y (recipient, household_id) para el borrado por perdida de acceso y para el predicado de
--   acceso (/mifune P6: se mantienen hasta que el EXPLAIN de T2225 demuestre lo contrario; PostgreSQL no indexa las FK); y created_at / read_at para el borrado por lotes de la purga (T2281), porque el predicado
--   de vigencia es un OR de dos columnas y cada rama necesita su indice.
CREATE TABLE notifications (
  id TEXT PRIMARY KEY CHECK (length(id) = 36),
  recipient_user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('ACTION_REQUIRED', 'CAREGIVER', 'ACTIVITY', 'HEALTH_QR')),
  type TEXT NOT NULL CHECK (length(type) BETWEEN 1 AND 40),
  target_kind TEXT NOT NULL CHECK (target_kind IN ('SOLICITUDES', 'PET', 'PET_CARE', 'PET_RECORDS', 'PET_ALBUM', 'PET_QR', 'HOUSEHOLD', 'ACCOUNT_NOTIFICATIONS')),
  target_ref TEXT CHECK (target_ref IS NULL OR length(target_ref) BETWEEN 1 AND 36),
  pet_id TEXT REFERENCES pets (id) ON DELETE CASCADE,
  household_id TEXT REFERENCES households (id) ON DELETE CASCADE,
  source_id TEXT CHECK (source_id IS NULL OR length(source_id) BETWEEN 1 AND 64),
  params TEXT NOT NULL CHECK (length(params) <= 512),
  dedupe_key TEXT NOT NULL CHECK (length(dedupe_key) BETWEEN 1 AND 128),
  created_at TEXT NOT NULL,
  read_at TEXT,
  resolved_at TEXT,
  actor_user_id TEXT REFERENCES users (id) ON DELETE SET NULL,
  UNIQUE (recipient_user_id, dedupe_key),
  CHECK (target_kind NOT IN ('PET', 'PET_CARE', 'PET_RECORDS', 'PET_ALBUM', 'PET_QR') OR pet_id IS NOT NULL),
  CHECK (target_kind <> 'HOUSEHOLD' OR household_id IS NOT NULL)
) STRICT;
CREATE INDEX notifications_inbox ON notifications (recipient_user_id, read_at, created_at DESC, id);
CREATE INDEX notifications_pending ON notifications (recipient_user_id, created_at DESC) WHERE category = 'ACTION_REQUIRED' AND resolved_at IS NULL;
CREATE INDEX notifications_source ON notifications (source_id) WHERE source_id IS NOT NULL;
CREATE INDEX notifications_recipient_pet ON notifications (recipient_user_id, pet_id);
CREATE INDEX notifications_recipient_household ON notifications (recipient_user_id, household_id);
CREATE INDEX notifications_created_at ON notifications (created_at);
CREATE INDEX notifications_read_at ON notifications (read_at) WHERE read_at IS NOT NULL;

-- Preferencias por categoria (Bloque E, T2252; sin migracion propia, Q16-15 = A). No existe columna para ACTION_REQUIRED: no es configurable (INV-NOT16-005). Booleanos como INTEGER 0/1.
CREATE TABLE notification_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  caregiver INTEGER NOT NULL CHECK (caregiver IN (0, 1)),
  activity INTEGER NOT NULL CHECK (activity IN (0, 1)),
  health_qr INTEGER NOT NULL CHECK (health_qr IN (0, 1)),
  updated_at TEXT NOT NULL
) STRICT;
