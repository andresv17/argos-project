-- Feature 024, Bloque M (HUM de Neo, Nivel 2; GH #181; REQ-EST24-001, REQ-EST24-005, INV-024-003). Migracion NUEVA y ADITIVA. Equivale a la 0087 de SQLite.
-- Relleno HISTORICO de `usage_daily_counters` con los registros que ya existen, por dia civil de America/Bogota a partir de la fecha de creacion de cada registro (las marcas de tiempo son texto ISO 8601 UTC).
-- Solo agrega numeros por dia y metrica (ningun identificador de persona). `ON CONFLICT DO NOTHING`: si el dia y la metrica ya traen un conteo en vivo, se respeta (sin doble conteo) y la migracion es repetible.
-- Metricas SIN origen historico (no se rellenan, arrancan en 0): ACTIVE_USERS_DAILY, ACTIVE_USERS_MONTHLY, EMAILS_TRANSACTIONAL, EMAILS_LIST, ASSISTANT_QUERIES_OWNER, ASSISTANT_QUERIES_VET (las claves de `ai_usage` mezclan ventanas y otros usos).
-- Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion.
INSERT INTO usage_daily_counters (day, metric, total)
SELECT to_char((data->>'createdAt')::timestamptz AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD'), 'HOUSEHOLDS_CREATED', count(*) FROM households WHERE (data->>'createdAt') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' GROUP BY 1
ON CONFLICT (day, metric) DO NOTHING;
INSERT INTO usage_daily_counters (day, metric, total)
SELECT to_char((data->>'createdAt')::timestamptz AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD'), 'PETS_CREATED', count(*) FROM pets WHERE (data->>'createdAt') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' GROUP BY 1
ON CONFLICT (day, metric) DO NOTHING;
INSERT INTO usage_daily_counters (day, metric, total)
SELECT to_char((created_at)::timestamptz AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD'), 'LINKS_VET', count(*) FROM share_links WHERE (created_at) ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' GROUP BY 1
ON CONFLICT (day, metric) DO NOTHING;
INSERT INTO usage_daily_counters (day, metric, total)
SELECT to_char((created_at)::timestamptz AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD'), 'LINKS_CARE', count(*) FROM care_links WHERE (created_at) ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' GROUP BY 1
ON CONFLICT (day, metric) DO NOTHING;
INSERT INTO usage_daily_counters (day, metric, total)
SELECT to_char((performed_at)::timestamptz AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD'), 'CARE_ACTIONS', count(*) FROM care_log_entries WHERE (performed_at) ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' GROUP BY 1
ON CONFLICT (day, metric) DO NOTHING;
INSERT INTO usage_daily_counters (day, metric, total)
SELECT to_char((finished_at)::timestamptz AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD'), 'SCENES_GENERATED', count(*) FROM scene_attempts WHERE outcome = 'SUCCEEDED' AND (finished_at) ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' GROUP BY 1
ON CONFLICT (day, metric) DO NOTHING;
INSERT INTO usage_daily_counters (day, metric, total)
SELECT to_char((activated_at)::timestamptz AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD'), 'LINKS_QR', count(*) FROM pet_emergency_cards WHERE (activated_at) ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' GROUP BY 1
ON CONFLICT (day, metric) DO NOTHING;
INSERT INTO usage_daily_counters (day, metric, total)
SELECT to_char((created_at)::timestamptz AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD'), 'LOGINS', count(*) FROM sessions WHERE (created_at) ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' GROUP BY 1
ON CONFLICT (day, metric) DO NOTHING;
INSERT INTO usage_daily_counters (day, metric, total)
SELECT to_char((sent_at)::timestamptz AT TIME ZONE 'America/Bogota', 'YYYY-MM-DD'), 'EMAILS_NOTIFICATION', count(*) FROM notification_email_dispatch WHERE (sent_at) ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' GROUP BY 1
ON CONFLICT (day, metric) DO NOTHING;
