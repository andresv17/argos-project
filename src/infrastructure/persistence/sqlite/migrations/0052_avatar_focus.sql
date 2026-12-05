-- Punto de encuadre de la foto de perfil sin recorte (Feature 021, Bloque N, [GH:#148]; contrato avatar-focus aprobado por Neo, Nivel 2, T3090; REQ-PRF21-007, REQ-PRF21-010, INV-021-007).
-- @implements REQ-PRF21-007, REQ-PRF21-010, INV-021-007
-- Migracion NUEVA y ADITIVA (no edita ninguna anterior; 0050/0051 son de otros bloques de 021). Equivale a la 0048 de PostgreSQL.
-- `avatar_focus_x/y`: porcentaje entero 0..100 de `object-position`. Anulables SIN DEFAULT y SIN relleno: toda fila existente queda NULL/NULL (= centrado 50/50, fotos anteriores a 021).
-- CHECK de par y de rango (SQLite no admite ADD CONSTRAINT: el CHECK es de columna). Corre en la transaccion de runMigrations (INV-ARCH-005).

ALTER TABLE pets ADD COLUMN avatar_focus_x INTEGER CHECK (avatar_focus_x IS NULL OR avatar_focus_x BETWEEN 0 AND 100);
ALTER TABLE pets ADD COLUMN avatar_focus_y INTEGER CHECK ((avatar_focus_y IS NULL AND avatar_focus_x IS NULL) OR (avatar_focus_y IS NOT NULL AND avatar_focus_x IS NOT NULL AND avatar_focus_y BETWEEN 0 AND 100));
ALTER TABLE users ADD COLUMN avatar_focus_x INTEGER CHECK (avatar_focus_x IS NULL OR avatar_focus_x BETWEEN 0 AND 100);
ALTER TABLE users ADD COLUMN avatar_focus_y INTEGER CHECK ((avatar_focus_y IS NULL AND avatar_focus_x IS NULL) OR (avatar_focus_y IS NOT NULL AND avatar_focus_x IS NOT NULL AND avatar_focus_y BETWEEN 0 AND 100));
