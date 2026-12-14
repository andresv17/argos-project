-- Feature 024, Bloque F (T4015; GH #188; D24-12 = A; REQ-PAR24-004, EDGE-024-014). Migracion NUEVA y ADITIVA. Equivale a la 0085 de SQLite.
-- `registration_summary_state`: UNA fila (id = 1). `next_due_at` = instante UTC en que vence el resumen de solicitudes retenidas (NULL = nada que avisar); `pending_count` = solicitudes retenidas (informativo).
-- Sin FK, sin correo, sin identificadores ni datos de los solicitantes (INV-023-011). La reserva del envio es una escritura condicional sobre `next_due_at`.
-- Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion.
CREATE TABLE registration_summary_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  next_due_at TEXT NULL,
  pending_count INTEGER NOT NULL DEFAULT 0 CHECK (pending_count >= 0)
);
