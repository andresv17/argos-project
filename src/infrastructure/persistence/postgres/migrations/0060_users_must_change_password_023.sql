-- Cambio forzado de la clave temporal (Feature 023, Bloque C, [GH:#164]; T3579; contrato auth-registration 0.5.0 APPROVED por Neo, T3825; D23-10 A, D-2; REQ-USR23-009, INV-023-001).
-- @implements REQ-USR23-009, REQ-USR23-010, INV-023-001
-- Equivale a la 0064 de SQLite. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion y registra la version.
-- Migracion ADITIVA: SMALLINT NOT NULL DEFAULT 0 con CHECK (0, 1) (paridad con SQLite y con la convencion de banderas del repo; con DEFAULT constante no reescribe la tabla en PG >= 11) y una columna anulable sin relleno.
ALTER TABLE users ADD COLUMN must_change_password SMALLINT NOT NULL DEFAULT 0 CHECK (must_change_password IN (0, 1));
ALTER TABLE users ADD COLUMN temporary_password_issued_at TEXT;
