-- Canal de origen de la invitacion de hogar (Feature 021, Bloque B, D2; AD-21-08, REQ-CAD21-001, REQ-CAD21-002, EDGE-021-014; aprobada por Neo, Nivel 2).
-- @implements REQ-CAD21-001, REQ-CAD21-002, NFR-021-004
-- Migracion NUEVA y ADITIVA: una columna con DEFAULT y CHECK de dos valores. No edita ninguna anterior. Equivale a la 0046 de PostgreSQL.
-- El canal es un campo explicito, no la etiqueta de texto `por correo <8 hex>`; el relleno unico de las filas existentes con esa etiqueta a `EMAIL` ocurre solo aqui. Los nombres de usuario no
-- contienen espacios (REQ-LOG-002), asi que ninguna fila por username coincide con la etiqueta. No toca estados ni fechas.
ALTER TABLE household_invitations ADD COLUMN invite_channel TEXT NOT NULL DEFAULT 'USERNAME' CHECK (invite_channel IN ('EMAIL', 'USERNAME'));

UPDATE household_invitations
   SET invite_channel = 'EMAIL'
 WHERE invitee_username GLOB 'por correo [0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]';
