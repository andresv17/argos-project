-- Invitaciones enviadas y autocompletado de co-propiedad (Feature 015, Bloque C, T2033, GH #88; REQ-INV15-002, REQ-INV15-004, INV-INV15-001, EDGE-015-055, EDGE-015-056, NFR-015-002; data-model.md Bloque C).
-- @implements REQ-INV15-002, REQ-INV15-004, INV-INV15-001, EDGE-015-055, EDGE-015-056, NFR-015-002
-- Migracion NUEVA y aditiva: no muta ninguna migracion ya versionada. Equivale a la 0039 de PostgreSQL.
-- 1) co_owner_invitation_unresolved: fila saliente uniforme (D2) de toda invitacion de co-propiedad aceptada con 202 cuyo destino no se resuelve. Solo referencia al INVITADOR (FK ON DELETE CASCADE:
--    al borrar su cuenta desaparecen sus filas, C7); nunca guarda relacion con la cuenta del destinatario. `username_typed` va en minusculas (NFC, recorte y minusculas, C4); formato validado en dominio.
-- 2) rate_limit_events: ambitos INVITEE_SEARCH_DAILY_USER (tope diario por usuario) e INVITEE_SEARCH_DAILY_IP (tope diario por IP, C6) y columna subject_ip_hmac (HMAC-SHA-256, 64 hex; la IP NUNCA va en claro).
--    subject_user_id pasa a admitir NULL solo en el ambito por IP: exactamente una de las dos columnas no nula (CHECK). Retencion de las filas por IP: 2 dias (purga dentro de purgeOwnershipData).
-- COMPROBACION PREVIA (sqlite-database.ts, MIGRATION_PRECHECKS): eventos de limite sin usuario abortan antes de reconstruir rate_limit_events; el mensaje solo trae el conteo.
-- SQLite no admite ALTER de un CHECK: rate_limit_events se reconstruye (crear, copiar, borrar, renombrar, recrear el indice), precedentes 0035 y 0041; las filas se conservan.
CREATE TABLE co_owner_invitation_unresolved (
  id TEXT PRIMARY KEY,
  pet_id TEXT NOT NULL REFERENCES pets (id) ON DELETE CASCADE,
  inviter_user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  username_typed TEXT NOT NULL CHECK (length(username_typed) BETWEEN 3 AND 32),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  cancelled_at TEXT
) STRICT;
CREATE INDEX co_owner_invitation_unresolved_pet ON co_owner_invitation_unresolved (pet_id, inviter_user_id, created_at);
CREATE INDEX co_owner_invitation_unresolved_purge ON co_owner_invitation_unresolved (cancelled_at, expires_at);

CREATE TABLE rate_limit_events_new (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('EXPORT', 'INVITE', 'MICROCHIP_DUPLICATE', 'CO_OWNER_INVITE', 'OWNER_REQUEST', 'QR_CARD_MUTATION', 'QR_PRIVATE_WRITE', 'INVITEE_SEARCH_DAILY_USER', 'INVITEE_SEARCH_DAILY_IP')),
  subject_user_id TEXT REFERENCES users (id) ON DELETE CASCADE,
  subject_ip_hmac TEXT CHECK (subject_ip_hmac IS NULL OR length(subject_ip_hmac) = 64),
  occurred_at TEXT NOT NULL,
  CHECK ((subject_user_id IS NULL) <> (subject_ip_hmac IS NULL)),
  CHECK ((scope = 'INVITEE_SEARCH_DAILY_IP') = (subject_ip_hmac IS NOT NULL))
) STRICT;
INSERT INTO rate_limit_events_new (id, scope, subject_user_id, occurred_at) SELECT id, scope, subject_user_id, occurred_at FROM rate_limit_events;
DROP TABLE rate_limit_events;
ALTER TABLE rate_limit_events_new RENAME TO rate_limit_events;
CREATE INDEX rate_limit_events_subject ON rate_limit_events (scope, subject_user_id, occurred_at);
CREATE INDEX rate_limit_events_ip ON rate_limit_events (scope, subject_ip_hmac, occurred_at);
