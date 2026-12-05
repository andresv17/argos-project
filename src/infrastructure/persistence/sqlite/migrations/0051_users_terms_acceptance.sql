-- Aceptacion de Terminos y Condiciones en el registro (Feature 021, Bloque L, [GH:#149]; contrato terms-acceptance aprobado por Neo, Nivel 2; REQ-REG21-003, INV-021-006, NFR-021-004).
-- @implements REQ-REG21-003, INV-021-006, NFR-021-004
-- Migracion NUEVA y ADITIVA (no edita ninguna anterior; 0050 es de invite_channel). Equivale a la 0047 de PostgreSQL.
-- `terms_accepted_at`: instante (texto ISO, reloj del servidor) en que se acepto el paquete legal. `terms_version`: version SemVer del paquete (valor del servidor, nunca de la peticion).
-- Ambas columnas son anulables SIN DEFAULT y SIN relleno: toda cuenta previa queda con NULL y NULL (sin aceptacion retroactiva); el codigo las escribe al crear una cuenta NUEVA.
-- CHECK de par (H-RAMA-T3068-03): ambas NULL (cuenta anterior) o ambas presentes (SQLite no admite ADD CONSTRAINT: el CHECK es de columna, como la 0028). Sin IP ni agente de usuario.
-- Corre en la transaccion de runMigrations (INV-ARCH-005); schema_migrations impide aplicarla dos veces.

ALTER TABLE users ADD COLUMN terms_accepted_at TEXT CHECK (terms_accepted_at IS NULL OR length(terms_accepted_at) BETWEEN 20 AND 40);
ALTER TABLE users ADD COLUMN terms_version TEXT CHECK ((terms_version IS NULL AND terms_accepted_at IS NULL) OR (terms_version IS NOT NULL AND terms_accepted_at IS NOT NULL AND length(terms_version) BETWEEN 1 AND 32));
