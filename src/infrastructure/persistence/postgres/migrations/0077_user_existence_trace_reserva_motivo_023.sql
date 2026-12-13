-- Feature 023, Bloque C (T3830/T3832; contrato admin-users 0.1.3 APPROVED por Neo, Nivel 2, 2026-12-13, T3831; D23-05 b; REQ-USR23-004, REQ-USR23-005, INV-023-001, INV-023-002). Migracion ADITIVA. Equivale a la 0081 de SQLite.
-- Separa la RESERVA del nombre (30 dias desde la baja) del HISTORIAL de la traza (36 meses, `purge_after`, sin cambio): `reserved_until` = `removed_at` + 30 dias; la reserva activa es `reserved_until > now`.
-- `deletion_reason` = codigo de la baja administrativa (enum cerrado, sin texto libre); NULL en SELF_PORTAL y en bajas historicas sin dato.
-- El indice unico de `username_key` pasa a PARCIAL sobre filas VIVAS (`removed_at IS NULL`): un mismo nombre puede tener varias filas historicas (una por alta y baja), cada una con su id, todas consultables desde /admin.
-- Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion. Sin datos personales (INV-023-002).
ALTER TABLE user_existence_trace ADD COLUMN reserved_until TEXT;
ALTER TABLE user_existence_trace ADD COLUMN deletion_reason TEXT CHECK (deletion_reason IS NULL OR deletion_reason IN ('ABUSE', 'DUPLICATE_ACCOUNT', 'OWNER_REQUEST', 'LEGAL_REQUEST', 'TEST_ACCOUNT', 'OTHER'));
UPDATE user_existence_trace
   SET reserved_until = to_char((removed_at::timestamptz + interval '30 days') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
 WHERE removed_at IS NOT NULL AND reserved_until IS NULL;
DROP INDEX user_existence_trace_username_key;
CREATE UNIQUE INDEX user_existence_trace_username_key ON user_existence_trace (username_key) WHERE removed_at IS NULL;
CREATE INDEX user_existence_trace_reserved ON user_existence_trace (username_key, reserved_until) WHERE removed_at IS NOT NULL;
