-- Costo vigente por intento de la escena (Feature 017, A2, T2413; Q17-A2-03 aprobada por Neo; REQ-BUG17-005, INV-BUG17-004, EDGE-017-011, SC-017-020).
-- @implements REQ-BUG17-005, INV-BUG17-004
-- Equivale a la 0048 de SQLite. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion.
-- Migracion ADITIVA: una columna INTEGER NULABLE, SIN DEFAULT y SIN backfill (fila previa o intento sin llamada = NULL).
ALTER TABLE scene_attempts ADD COLUMN IF NOT EXISTS provider_cost_micro_usd INTEGER;
