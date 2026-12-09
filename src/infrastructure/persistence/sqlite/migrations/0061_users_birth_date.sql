-- Fecha de nacimiento de la cuenta (Feature 023, Bloque A, [GH:#169]; T3515; contrato auth-registration 0.1.0 aprobado por Neo, Nivel 2; D23-04; REQ-AUT23-003, REQ-AUT23-005, INV-023-001).
-- @implements REQ-AUT23-003, REQ-AUT23-005, INV-023-001
-- Migracion NUEVA y ADITIVA (no edita ninguna anterior; 0060 es de ai_assistant_turns). Equivale a la 0057 de PostgreSQL.
-- `birth_date`: fecha `YYYY-MM-DD` declarada al registrarse (registro local o eleccion de usuario con Google); solo para confirmar la edad y calcularla en `/admin`. Columna propia de `users`:
-- NO vive en `users.data` y ninguna vista, log ni auditoria la lleva (INV-023-001). Anulable SIN DEFAULT y SIN relleno: toda cuenta previa queda con NULL (sin dato retroactivo, D23-08).
-- CHECK de longitud (10 = `YYYY-MM-DD`; la validez de calendario y la mayoria de edad las valida el dominio; mismo texto en ambos motores para la paridad; SQLite no admite ADD CONSTRAINT: es de columna, como la 0028). Corre en la transaccion de runMigrations (INV-ARCH-005); schema_migrations impide aplicarla dos veces.

ALTER TABLE users ADD COLUMN birth_date TEXT CHECK (birth_date IS NULL OR length(birth_date) = 10);
