-- Cambio forzado de la clave temporal (Feature 023, Bloque C, [GH:#164]; T3579; contrato auth-registration 0.5.0 APPROVED por Neo, T3825; D23-10 A, D-2; REQ-USR23-009, INV-023-001).
-- @implements REQ-USR23-009, REQ-USR23-010, INV-023-001
-- Migracion NUEVA y ADITIVA (no edita ninguna anterior). Equivale a la 0060 de PostgreSQL.
-- `must_change_password`: 1 mientras la contrasena vigente sea una clave temporal emitida por un administrador (la sesion queda restringida al cambio de contrasena). DEFAULT 0: toda cuenta previa queda en 0.
-- `temporary_password_issued_at`: instante de emision de la clave temporal (caducidad de 24 h). Anulable, sin relleno. Ninguna vista, log ni auditoria lleva la clave (INV-023-001).

ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0, 1));
ALTER TABLE users ADD COLUMN temporary_password_issued_at TEXT;
