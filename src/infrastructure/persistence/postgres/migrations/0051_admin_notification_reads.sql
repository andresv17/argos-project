-- Estado «leido» persistente de la campana de /admin (Feature 021, Bloque P, [GH:#139]; DD-21-26..DD-21-28; T3153 firmada por Neo; REQ-ADM21-015, INV-021-014, NFR-021-010).
-- @implements REQ-ADM21-015, INV-021-014, EDGE-021-033, EDGE-021-034, EDGE-021-035
-- Equivale a la 0055 de SQLite. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion. Migracion ADITIVA: una tabla y un indice, sin ALTER/UPDATE/DROP ni relleno (fila ausente = no leido).
-- Sin clave foranea (INV-ADM9-002): `admin_id` puede venir de identidades, delegados o credenciales. La clave del evento es `REGISTRATION:<id>` o `DISPUTE:<id>`; el dominio valida prefijo y forma.
-- Fechas ISO-8601 UTC como TEXT (igual que admin_profiles); `event_created_at` es la base de la retencion de 90 dias (DD-21-28).

CREATE TABLE admin_notification_reads (
  admin_id TEXT NOT NULL CHECK (length(admin_id) = 36),
  event_key TEXT NOT NULL CHECK (length(event_key) BETWEEN 3 AND 80),
  event_created_at TEXT NOT NULL,
  read_at TEXT NOT NULL,
  PRIMARY KEY (admin_id, event_key)
);

CREATE INDEX admin_notification_reads_event_created_at ON admin_notification_reads (event_created_at);
