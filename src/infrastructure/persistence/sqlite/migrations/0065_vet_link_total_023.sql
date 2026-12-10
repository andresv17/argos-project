-- Parametros rediseñado (Feature 023, Bloque D, T3619; D23-25 a/b; REQ-ADM23-011, REQ-ADM23-012; admin-parameters 1.15.0 y error-catalog 0.2.3 APPROVED por Neo, T3828/T3829).
-- @implements REQ-ADM23-011, REQ-ADM23-012
-- Equivale a la 0061 de PostgreSQL. (1) Tabla NUEVA `share_link_ai_usage`: contador de VIDA del enlace del veterinario (cuenta TODAS las consultas, incluidas las rechazadas por fuera de tema); FK `ON DELETE CASCADE`
-- a `share_links`, de modo que desaparece SOLO con el enlace y no se purga a los 35/62 dias de `ai_usage`. Solo un entero: nunca texto ni IP. (2) Migra `ai.global_daily_cap` a `ai.global_quota_max` (periodo DAY por defecto:
-- no se escribe fila de periodo) y retira la clave vieja; si no habia valor guardado no se crea fila (rige el defecto 150). INSERT ... ON CONFLICT DO NOTHING: un valor ya escrito en la clave nueva no se pisa.
CREATE TABLE share_link_ai_usage (
  link_id TEXT PRIMARY KEY REFERENCES share_links (id) ON DELETE CASCADE,
  count INTEGER NOT NULL CHECK (count >= 0)
) STRICT, WITHOUT ROWID;

INSERT INTO platform_parameters (key, value, description, updated_at, updated_by_user_id)
  SELECT 'ai.global_quota_max', value, 'Consultas globales al asistente por período', updated_at, updated_by_user_id FROM platform_parameters WHERE key = 'ai.global_daily_cap'
  ON CONFLICT (key) DO NOTHING;
DELETE FROM platform_parameters WHERE key = 'ai.global_daily_cap';
