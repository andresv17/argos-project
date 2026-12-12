-- Feature 023, Bloque F (GH #76; REQ-INV23-005, REQ-INV23-010, INV-023-003; email-invitations 0.2.0 APPROVED, D23-27, firmado por Neo 2026-12-12; veredicto /trinity 2026-12-12). Migracion ADITIVA. Equivale a la 0080 de SQLite.
-- `email_ciphertext` = correo normalizado cifrado con AES-256-GCM (`nonce(12) || ciphertext || tag(16)`; 29..282 bytes; `length()` sobre bytea cuenta bytes y el texto del CHECK es el mismo que el de SQLite) y `email_key_version` = version de la clave que lo cifro (tambien va en el AAD).
-- La clave NO esta en la base ni en el repositorio (Secret Manager, `ARGOS_INVITE_EMAIL_ENC_KEY`). `email_hash` se conserva (deduplicar, limitar, comparar).
-- M-1/M-2 (trinity): el CHECK impide por construccion que una fila fuera de PENDING conserve el ciphertext; ambas columnas van juntas o ambas NULL.
-- Sin migracion de datos: las filas previas quedan sin ciphertext (NULL) y no se listan hasta reenviarlas (decision (a) de Neo). Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion.
ALTER TABLE email_invitations ADD COLUMN email_ciphertext BYTEA NULL;
ALTER TABLE email_invitations ADD COLUMN email_key_version INTEGER NULL;
ALTER TABLE email_invitations ADD CONSTRAINT email_invitations_ciphertext_lifecycle_check CHECK (email_ciphertext IS NULL OR (status = 'PENDING' AND length(email_ciphertext) BETWEEN 29 AND 282));
ALTER TABLE email_invitations ADD CONSTRAINT email_invitations_ciphertext_version_check CHECK ((email_ciphertext IS NULL) = (email_key_version IS NULL) AND (email_key_version IS NULL OR email_key_version >= 1));
