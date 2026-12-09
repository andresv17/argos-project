-- Fecha de nacimiento de la cuenta (Feature 023, Bloque A, [GH:#169]; T3515; contrato auth-registration 0.1.0 aprobado por Neo, Nivel 2; D23-04; REQ-AUT23-003, REQ-AUT23-005, INV-023-001).
-- @implements REQ-AUT23-003, REQ-AUT23-005, INV-023-001
-- Equivale a la 0061 de SQLite. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion y registra la version.
-- Migracion ADITIVA: una columna anulable SIN DEFAULT y SIN relleno (no reescribe la tabla; toda cuenta previa queda con NULL) y un CHECK de longitud (mismo texto que SQLite) agregado NOT VALID y validado despues.
-- `birth_date` es TEXT `YYYY-MM-DD` (paridad con SQLite); no vive en `users.data` y ninguna vista, log ni auditoria la lleva (INV-023-001).
ALTER TABLE users ADD COLUMN birth_date TEXT;
ALTER TABLE users ADD CONSTRAINT users_birth_date_check CHECK (birth_date IS NULL OR length(birth_date) = 10) NOT VALID;
ALTER TABLE users VALIDATE CONSTRAINT users_birth_date_check;
