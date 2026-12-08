-- Sugerencias con clasificacion por IA (Feature 022, Bloque F, #34; T3311; REQ-SUG22-003, REQ-SUG22-008, REQ-SUG22-009, REQ-SUG22-012; INV-022-008, INV-022-009).
-- @implements REQ-SUG22-003, REQ-SUG22-008, REQ-SUG22-009, REQ-SUG22-012, INV-022-008
-- Migracion NUEVA y ADITIVA: tres tablas y sus indices; ningun ALTER, UPDATE, DROP ni relleno. Equivale a la 0054 de PostgreSQL. (La numeracion 0053/0057 del texto de T3311 ya la usan ai_consents.)
-- suggestion_groups: `merged_into` ON DELETE SET NULL (un destino borrado no arrastra al origen); `embedding` JSON en TEXT (NULL si no se calculo o se anulo); `title` derivado del autor y `public_title` curado.
-- suggestions: FK a la cuenta con ON DELETE CASCADE (el borrado de la cuenta borra el texto, sin desvinculacion); SIN operator_id: la BD no asocia al usuario con el personaje de presentacion mostrado.
-- suggestion_operators: SOLO nombre de presentacion, mensaje y foto (prefijo suggestions/ del almacen de medios); texto de cara al usuario, sin identidad, correo ni dato personal de ningun operador.
CREATE TABLE suggestion_groups (
  id TEXT NOT NULL PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 64),
  status TEXT NOT NULL CHECK (status IN ('Pending Review', 'Duplicate / Grouped', 'Planned', 'In Progress', 'Done', 'Declined')),
  priority TEXT CHECK (priority IS NULL OR priority IN ('P0', 'P1', 'P2', 'P3')),
  category TEXT NOT NULL CHECK (category IN ('Nueva funcionalidad', 'Mejora UX/UI', 'Error / Falla', 'Seguridad / Privacidad', 'Otro')),
  title TEXT CHECK (title IS NULL OR length(title) <= 200),
  public_title TEXT CHECK (public_title IS NULL OR length(public_title) BETWEEN 1 AND 120),
  merged_into TEXT REFERENCES suggestion_groups (id) ON DELETE SET NULL,
  embedding TEXT,
  classification_status TEXT NOT NULL CHECK (classification_status IN ('DONE', 'UNCLASSIFIED')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

CREATE INDEX suggestion_groups_status ON suggestion_groups (status);
CREATE INDEX suggestion_groups_merged_into ON suggestion_groups (merged_into);

CREATE TABLE suggestions (
  id TEXT NOT NULL PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 64),
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  group_id TEXT NOT NULL REFERENCES suggestion_groups (id),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 1000),
  created_at TEXT NOT NULL
) STRICT;

CREATE INDEX suggestions_user_created ON suggestions (user_id, created_at);
CREATE INDEX suggestions_group ON suggestions (group_id);

CREATE TABLE suggestion_operators (
  id TEXT NOT NULL PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 64),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  message TEXT NOT NULL CHECK (length(message) BETWEEN 1 AND 600),
  photo_object_id TEXT CHECK (photo_object_id IS NULL OR length(photo_object_id) <= 512),
  position INTEGER NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 1000),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL
) STRICT;
