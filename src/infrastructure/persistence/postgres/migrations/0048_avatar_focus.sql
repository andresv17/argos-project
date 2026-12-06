-- Punto de encuadre de la foto de perfil sin recorte (Feature 021, Bloque N, [GH:#148]; contrato avatar-focus aprobado por Neo, Nivel 2, T3090; REQ-PRF21-007, REQ-PRF21-010, INV-021-007).
-- @implements REQ-PRF21-007, REQ-PRF21-010, INV-021-007
-- Equivale a la 0052 de SQLite. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion.
-- Migracion ADITIVA: columnas anulables SIN DEFAULT y SIN relleno (filas existentes NULL/NULL = centrado). CHECK de rango y de par con el MISMO texto que los CHECK de columna de la 0052
-- (la paridad estatica compara el texto de los CHECK de ambos motores; la condicion es equivalente a la del anexo: ambas NULL o ambas en 0..100). NOT VALID + VALIDATE, como 0028/0047.
ALTER TABLE pets ADD COLUMN avatar_focus_x SMALLINT;
ALTER TABLE pets ADD COLUMN avatar_focus_y SMALLINT;
ALTER TABLE pets ADD CONSTRAINT pets_avatar_focus_x_check CHECK (avatar_focus_x IS NULL OR avatar_focus_x BETWEEN 0 AND 100) NOT VALID;
ALTER TABLE pets ADD CONSTRAINT pets_avatar_focus_y_check CHECK ((avatar_focus_y IS NULL AND avatar_focus_x IS NULL) OR (avatar_focus_y IS NOT NULL AND avatar_focus_x IS NOT NULL AND avatar_focus_y BETWEEN 0 AND 100)) NOT VALID;
ALTER TABLE users ADD COLUMN avatar_focus_x SMALLINT;
ALTER TABLE users ADD COLUMN avatar_focus_y SMALLINT;
ALTER TABLE users ADD CONSTRAINT users_avatar_focus_x_check CHECK (avatar_focus_x IS NULL OR avatar_focus_x BETWEEN 0 AND 100) NOT VALID;
ALTER TABLE users ADD CONSTRAINT users_avatar_focus_y_check CHECK ((avatar_focus_y IS NULL AND avatar_focus_x IS NULL) OR (avatar_focus_y IS NOT NULL AND avatar_focus_x IS NOT NULL AND avatar_focus_y BETWEEN 0 AND 100)) NOT VALID;
ALTER TABLE pets VALIDATE CONSTRAINT pets_avatar_focus_x_check;
ALTER TABLE pets VALIDATE CONSTRAINT pets_avatar_focus_y_check;
ALTER TABLE users VALIDATE CONSTRAINT users_avatar_focus_x_check;
ALTER TABLE users VALIDATE CONSTRAINT users_avatar_focus_y_check;
