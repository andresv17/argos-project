-- Canal de origen de la invitacion de hogar (Feature 021, Bloque B, D2; AD-21-08, REQ-CAD21-001, REQ-CAD21-002, EDGE-021-014; aprobada por Neo, Nivel 2).
-- @implements REQ-CAD21-001, REQ-CAD21-002, NFR-021-004
-- Equivale a la 0050 de SQLite. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion.
-- Migracion ADITIVA: una columna con DEFAULT y CHECK de dos valores (en PostgreSQL 11+ un DEFAULT constante no reescribe la tabla). No edita ninguna anterior.
-- El canal es un campo explicito, no la etiqueta de texto `por correo <8 hex>`; el relleno unico de las filas existentes con esa etiqueta a `EMAIL` ocurre solo aqui.
ALTER TABLE household_invitations ADD COLUMN invite_channel TEXT NOT NULL DEFAULT 'USERNAME' CHECK (invite_channel IN ('EMAIL', 'USERNAME'));

UPDATE household_invitations SET invite_channel = 'EMAIL' WHERE invitee_username ~ '^por correo [0-9a-f]{8}$';
