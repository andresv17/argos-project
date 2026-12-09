-- Descripcion publica de los grupos de sugerencias (Feature 022, Bloque H, #34; T3418; REQ-SUG22-016, INV-022-003). Contrato `suggestions` 0.4.0.
-- @implements REQ-SUG22-016, INV-022-003
-- Migracion NUEVA y ADITIVA: una sola columna nullable; ningun UPDATE, DROP ni relleno (las filas existentes quedan en NULL = sin descripcion). Equivale a la 0055 de PostgreSQL.
-- `public_description`: texto curado POR EL ADMINISTRADOR (una linea, 1..300), nunca derivado del texto del autor ni generado por IA; se borra con el grupo.
ALTER TABLE suggestion_groups ADD COLUMN public_description TEXT CHECK (public_description IS NULL OR length(public_description) BETWEEN 1 AND 300);
