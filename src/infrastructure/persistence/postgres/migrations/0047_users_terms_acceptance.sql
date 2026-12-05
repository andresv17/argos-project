-- Aceptacion de Terminos y Condiciones en el registro (Feature 021, Bloque L, [GH:#149]; contrato terms-acceptance aprobado por Neo, Nivel 2; REQ-REG21-003, INV-021-006, NFR-021-004).
-- @implements REQ-REG21-003, INV-021-006, NFR-021-004
-- Equivale a la 0051 de SQLite. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion.
-- Migracion ADITIVA: dos columnas anulables SIN DEFAULT y SIN relleno (cuentas anteriores con NULL y NULL) y un CHECK de par (H-RAMA-T3068-03): ambas NULL o ambas presentes.
ALTER TABLE users ADD COLUMN terms_accepted_at TEXT;
ALTER TABLE users ADD COLUMN terms_version TEXT;
ALTER TABLE users ADD CONSTRAINT users_terms_accepted_at_check CHECK (terms_accepted_at IS NULL OR length(terms_accepted_at) BETWEEN 20 AND 40) NOT VALID;
ALTER TABLE users ADD CONSTRAINT users_terms_version_check CHECK ((terms_version IS NULL AND terms_accepted_at IS NULL) OR (terms_version IS NOT NULL AND terms_accepted_at IS NOT NULL AND length(terms_version) BETWEEN 1 AND 32)) NOT VALID;
ALTER TABLE users VALIDATE CONSTRAINT users_terms_accepted_at_check;
ALTER TABLE users VALIDATE CONSTRAINT users_terms_version_check;
