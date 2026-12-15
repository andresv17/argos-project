-- Feature 024, Bloque B (T3933; GH #179; contrato admin-users 0.2.0 APPROVED, D24-16, REQ-USR24-007, REQ-USR24-008, INV-024-002, EDGE-024-005). Migracion NUEVA y ADITIVA. Equivale a la 0079 de PostgreSQL.
-- `users.last_active_at`: instante UTC (ISO, precision de minuto) de la ultima actividad; NULL = «Sin dato» (sin relleno de cuentas existentes). Escritura condicional y atomica (a lo sumo una por hora UTC y una al cambiar el dia civil de America/Bogota). Solo visible en /admin para SUPER_ADMIN y OPERATOR; se purga con la cuenta.
ALTER TABLE users ADD COLUMN last_active_at TEXT NULL;
