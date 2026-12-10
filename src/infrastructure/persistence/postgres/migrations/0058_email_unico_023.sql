-- Correo unico en todo el sistema y correo principal (Feature 023, Bloque A, enmienda E1, [GH:#169]; T3801/T3802/T3803; contrato auth-registration 0.2.0 APPROVED por Neo, Nivel 2; D23-19, D23-20; REQ-AUT23-009, REQ-AUT23-011, REQ-AUT23-012, INV-023-009, INV-023-010).
-- @implements REQ-AUT23-009, REQ-AUT23-011, REQ-AUT23-012, INV-023-009, INV-023-010, EDGE-023-005, EDGE-023-020
-- Equivale a la 0062 de SQLite. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion y registra la version.
-- CONSULTA PREVIA OBLIGATORIA (EDGE-023-005): si hay correos duplicados (sin distinguir mayusculas) la migracion se detiene con un error explicito y NO cambia nada; decide Neo cual cuenta conserva el correo.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM users WHERE email IS NOT NULL GROUP BY lower(email) HAVING COUNT(*) > 1) THEN
    RAISE EXCEPTION 'users.email tiene correos duplicados: la migracion 0058 se detiene (EDGE-023-005); decide Neo' USING ERRCODE = 'unique_violation';
  END IF;
END $$;
ALTER TABLE auth_identities ADD COLUMN email TEXT;
UPDATE auth_identities SET email = (SELECT lower(u.email) FROM users u WHERE u.id = auth_identities.user_id AND u.email IS NOT NULL AND u.email_verified_at IS NOT NULL);
CREATE UNIQUE INDEX auth_identities_email_unique ON auth_identities (lower(email)) WHERE email IS NOT NULL;
DROP INDEX users_email_verified_unique;
CREATE UNIQUE INDEX users_email_unique ON users (lower(email)) WHERE email IS NOT NULL;
ALTER TABLE users ADD COLUMN primary_email_source TEXT NOT NULL DEFAULT 'LOCAL';
ALTER TABLE users ADD CONSTRAINT users_primary_email_source_check CHECK (primary_email_source IN ('LOCAL', 'GOOGLE'));
