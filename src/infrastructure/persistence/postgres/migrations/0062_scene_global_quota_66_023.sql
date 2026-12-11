-- Feature 023, Bloque D, D-2 (dictamen /rama 2026-12-10: claude/dictamen-rama-D2-escena-66-2026-12-10.md). PROPUESTA, sin aplicar. Equivale a la 0066 de SQLite.
-- Migracion de DATOS aditiva (sin DDL). Cambia scene.global_quota_max de '80' a '66' SOLO si la fila conserva el valor sembrado por 0045 y no fue editada despues de la siembra.
-- Criterio: `updated_by_user_id IS NULL` NO discrimina (las escrituras de administrador tambien dejan NULL, MER-09). Se usa `updated_at <= applied_at` de la 0045 en schema_migrations.
-- En PostgreSQL la siembra (now() de la transaccion de 0045) y applied_at (default de la misma transaccion) coinciden, por lo que la comparacion es exacta y no depende de reloj.
-- Sin transaccion propia: el migrador de scripts/migrate-postgres.ts ejecuta cada migracion en BEGIN/COMMIT y registra la version despues del SQL.
-- Idempotente y sin datos personales (solo key, value y updated_at de platform_parameters).
UPDATE platform_parameters
   SET value = '66',
       updated_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
 WHERE key = 'scene.global_quota_max'
   AND value = '80'
   AND updated_by_user_id IS NULL
   AND updated_at <= (SELECT applied_at FROM schema_migrations WHERE version IN ('0045_scene_email_quota_usage', '0045_scene_email_quota_usage.sql'));
