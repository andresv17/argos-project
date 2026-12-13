-- Feature 023, Bloque F (4B, [GH:#76]; REQ-INV23-006, EDGE-023-003). Migracion ADITIVA: oauth_flow_states.invitation_id (id opaco de email_invitations con el que se inicio un alta con Google; NULL = flujo normal).
-- Sin clave foranea (la invitacion puede purgarse antes que el estado de flujo, que dura 15 min) y sin datos personales: ni correo ni token. PROPUESTA, sin aplicar contra bases reales. Equivale a la 0064 de PostgreSQL.
ALTER TABLE oauth_flow_states ADD COLUMN invitation_id TEXT NULL;
