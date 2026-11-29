-- Gobernanza de /admin (Feature 015, Bloque F, T2076, GH #91; REQ-ADM15-003, ADR-015-10, NFR-015-002; data-model.md Bloque F; RD-11, RD-12, RD-17, RD-18, M-4).
-- Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion y registra la version.
-- @implements REQ-ADM15-003, NFR-015-002
-- Migracion NUEVA y ADITIVA: solo ADD COLUMN nulo (salvo `solo_enable_count` DEFAULT 0) sobre la fila del expediente de disputa y un indice; SIN UPDATE, SIN backfill, SIN reconstruir tablas y SIN columnas que referencien al usuario (RD-12). Equivale a la 0045 de SQLite.
-- CHECK por columna (SQLite no admite un CHECK cruzado al anadir columnas); los invariantes cruzados viven en dominio bajo el bloqueo por mascota y el de gobernanza (RD-18).
-- `solo_enabled_by_admin_id`: FK a `admin_identities(admin_id)` con RESTRICT (como 0037; el administrador que habilito no se borra fisicamente, RD-14).
-- Indice `lower(person_id)` (M-4): unicidad canonica de `person_id`; el indice sensible a mayusculas de 0037 se CONSERVA. Si existieran dos filas que difieren solo en mayusculas, la creacion falla y la transaccion de migracion se revierte (falla cerrada); riesgo declarado para la nota de despliegue de T2100.
ALTER TABLE owner_requests ADD COLUMN solo_enabled_at TEXT;
ALTER TABLE owner_requests ADD COLUMN solo_executes_after TEXT;
ALTER TABLE owner_requests ADD COLUMN solo_enabled_by_admin_id TEXT REFERENCES admin_identities (admin_id) ON DELETE RESTRICT;
ALTER TABLE owner_requests ADD COLUMN solo_enable_count INTEGER NOT NULL DEFAULT 0 CHECK (solo_enable_count BETWEEN 0 AND 2);
ALTER TABLE owner_requests ADD COLUMN solo_cancelled_at TEXT;
ALTER TABLE owner_requests ADD COLUMN solo_state TEXT CHECK (solo_state IS NULL OR solo_state IN ('BLOCKED', 'SOLO_ENABLED', 'SOLO_EXECUTABLE', 'EXECUTED', 'CANCELLED', 'SUPERSEDED_BY_DUAL', 'MOOT'));
ALTER TABLE owner_requests ADD COLUMN solo_outcome TEXT CHECK (solo_outcome IS NULL OR solo_outcome IN ('REJECT', 'ADD_CO_OWNER', 'REQUEST_CHANGE_PRINCIPAL'));

CREATE UNIQUE INDEX admin_identities_person_id_lower ON admin_identities (lower(person_id)) WHERE person_id IS NOT NULL;
