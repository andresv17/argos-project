-- Feature 024, Bloque M (T4132; GH #181; D24-06; REQ-EST24-001, REQ-EST24-005, INV-024-003). Migracion NUEVA y ADITIVA. Equivale a la 0086 de SQLite.
-- `usage_daily_counters`: totales agregados por dia civil (America/Bogota, formato YYYY-MM-DD) y metrica. Solo numeros: SIN FK, sin identificador de persona, sin correo ni IP. Retencion 24 meses (purga en el barrido, T4137).
-- Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion.
CREATE TABLE usage_daily_counters (
  day TEXT NOT NULL CHECK (length(day) = 10),
  metric TEXT NOT NULL CHECK (metric IN ('LOGINS', 'EMAILS_TRANSACTIONAL', 'EMAILS_NOTIFICATION', 'EMAILS_LIST', 'SCENES_GENERATED', 'ASSISTANT_QUERIES_OWNER', 'ASSISTANT_QUERIES_VET', 'LINKS_VET', 'LINKS_CARE', 'LINKS_QR', 'PETS_CREATED', 'HOUSEHOLDS_CREATED', 'CARE_ACTIONS', 'ACTIVE_USERS_DAILY', 'ACTIVE_USERS_MONTHLY')),
  total INTEGER NOT NULL DEFAULT 0 CHECK (total >= 0),
  PRIMARY KEY (day, metric)
);
