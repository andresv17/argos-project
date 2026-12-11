-- Feature 023, Bloque D, D-2 (dictamen /rama 2026-12-10: claude/dictamen-rama-D2-escena-66-2026-12-10.md). PROPUESTA, sin aplicar.
-- Migracion de DATOS aditiva (sin DDL). Cambia scene.global_quota_max de '80' a '66' SOLO si la fila conserva el valor sembrado por 0049 y no fue editada despues de la siembra.
-- Criterio de "sin edicion de administrador": `updated_by_user_id IS NULL` NO discrimina (las escrituras de administrador tambien dejan NULL, MER-09; el autor vive en admin_audit_entries).
-- Se usa `updated_at <= applied_at` de la migracion 0049 en schema_migrations: la siembra ocurre antes de que el ledger registre 0049 y toda edicion posterior tiene updated_at mayor.
-- Si la fila no existe, o si el ledger no tiene 0049, la subconsulta es NULL y no se actualiza nada (cierre por fallo).
-- Idempotente: tras aplicarla value = '66' y la condicion ya no se cumple; schema_migrations impide reaplicarla.
-- Sin datos personales: solo lee y escribe key, value y updated_at de platform_parameters. No toca admin_audit_entries ni updated_by_user_id.
UPDATE platform_parameters
   SET value = '66',
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE key = 'scene.global_quota_max'
   AND value = '80'
   AND updated_by_user_id IS NULL
   AND updated_at <= (SELECT applied_at FROM schema_migrations WHERE version IN ('0049_scene_email_quota_usage.sql'));
