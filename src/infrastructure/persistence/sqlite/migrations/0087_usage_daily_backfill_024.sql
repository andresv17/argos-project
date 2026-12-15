-- Feature 024, Bloque M (HUM de Neo, Nivel 2; GH #181; REQ-EST24-001, REQ-EST24-005, INV-024-003). Migracion NUEVA y ADITIVA. Equivale a la 0083 de PostgreSQL. Corre en la transaccion de runMigrations (INV-ARCH-005).
-- Relleno HISTORICO de `usage_daily_counters` con los registros que ya existen, por dia civil de America/Bogota (UTC-5, sin horario de verano) a partir de la fecha de creacion de cada registro.
-- Solo agrega numeros por dia y metrica (ningun identificador de persona). `ON CONFLICT DO NOTHING`: si el dia y la metrica ya traen un conteo en vivo, se respeta (sin doble conteo) y la migracion es repetible.
-- Metricas SIN origen historico (no se rellenan, arrancan en 0): ACTIVE_USERS_DAILY, ACTIVE_USERS_MONTHLY, EMAILS_TRANSACTIONAL, EMAILS_LIST, ASSISTANT_QUERIES_OWNER, ASSISTANT_QUERIES_VET (las claves de `ai_usage` mezclan ventanas y otros usos).
INSERT INTO usage_daily_counters (day, metric, total)
SELECT date(json_extract(data, '$.createdAt'), '-5 hours'), 'HOUSEHOLDS_CREATED', count(*) FROM households WHERE date(json_extract(data, '$.createdAt'), '-5 hours') IS NOT NULL GROUP BY 1
ON CONFLICT (day, metric) DO NOTHING;
INSERT INTO usage_daily_counters (day, metric, total)
SELECT date(json_extract(data, '$.createdAt'), '-5 hours'), 'PETS_CREATED', count(*) FROM pets WHERE date(json_extract(data, '$.createdAt'), '-5 hours') IS NOT NULL GROUP BY 1
ON CONFLICT (day, metric) DO NOTHING;
INSERT INTO usage_daily_counters (day, metric, total)
SELECT date(created_at, '-5 hours'), 'LINKS_VET', count(*) FROM share_links WHERE date(created_at, '-5 hours') IS NOT NULL GROUP BY 1
ON CONFLICT (day, metric) DO NOTHING;
INSERT INTO usage_daily_counters (day, metric, total)
SELECT date(created_at, '-5 hours'), 'LINKS_CARE', count(*) FROM care_links WHERE date(created_at, '-5 hours') IS NOT NULL GROUP BY 1
ON CONFLICT (day, metric) DO NOTHING;
INSERT INTO usage_daily_counters (day, metric, total)
SELECT date(performed_at, '-5 hours'), 'CARE_ACTIONS', count(*) FROM care_log_entries WHERE date(performed_at, '-5 hours') IS NOT NULL GROUP BY 1
ON CONFLICT (day, metric) DO NOTHING;
INSERT INTO usage_daily_counters (day, metric, total)
SELECT date(finished_at, '-5 hours'), 'SCENES_GENERATED', count(*) FROM scene_attempts WHERE outcome = 'SUCCEEDED' AND date(finished_at, '-5 hours') IS NOT NULL GROUP BY 1
ON CONFLICT (day, metric) DO NOTHING;
INSERT INTO usage_daily_counters (day, metric, total)
SELECT date(activated_at, '-5 hours'), 'LINKS_QR', count(*) FROM pet_emergency_cards WHERE date(activated_at, '-5 hours') IS NOT NULL GROUP BY 1
ON CONFLICT (day, metric) DO NOTHING;
INSERT INTO usage_daily_counters (day, metric, total)
SELECT date(created_at, '-5 hours'), 'LOGINS', count(*) FROM sessions WHERE date(created_at, '-5 hours') IS NOT NULL GROUP BY 1
ON CONFLICT (day, metric) DO NOTHING;
INSERT INTO usage_daily_counters (day, metric, total)
SELECT date(sent_at, '-5 hours'), 'EMAILS_NOTIFICATION', count(*) FROM notification_email_dispatch WHERE date(sent_at, '-5 hours') IS NOT NULL GROUP BY 1
ON CONFLICT (day, metric) DO NOTHING;
