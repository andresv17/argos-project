-- Feature 023, Bloque F (C-4, [GH:#76]; REQ-INV23-010, INV-023-003). Migracion ADITIVA: version de la clave que firmo `email_hash` en email_invitations y email_verification_tokens (ARGOS_INVITE_HMAC_VERSION).
-- Rotar la clave invalida los hashes pendientes (el correo en claro no se guarda, no se pueden recalcular): el mantenimiento retira las filas de otras versiones. DEFAULT 1 para las filas previas. Sin datos personales. PROPUESTA, sin aplicar contra bases reales. Equivale a la 0066 de PostgreSQL.
ALTER TABLE email_invitations ADD COLUMN email_hash_version INTEGER NOT NULL DEFAULT 1 CHECK (email_hash_version >= 1);
ALTER TABLE email_verification_tokens ADD COLUMN email_hash_version INTEGER NOT NULL DEFAULT 1 CHECK (email_hash_version >= 1);
