-- Costo vigente por intento de la escena (Feature 017, A2, T2413; Q17-A2-03 aprobada por Neo; REQ-BUG17-005, INV-BUG17-004, EDGE-017-011, SC-017-020).
-- @implements REQ-BUG17-005, INV-BUG17-004
-- Migracion NUEVA y ADITIVA: una columna INTEGER NULABLE, SIN DEFAULT y SIN backfill (un intento previo o sin llamada queda en NULL; el gasto de los previos usa la referencia del Anexo A).
-- Solo el costo vigente del modelo (microUSD) al marcar la llamada; nunca prompt ni inputs. Equivale a la 0044 de PostgreSQL.
ALTER TABLE scene_attempts ADD COLUMN provider_cost_micro_usd INTEGER;
