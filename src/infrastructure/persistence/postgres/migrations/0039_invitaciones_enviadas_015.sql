-- Invitaciones enviadas y autocompletado de co-propiedad (Feature 015, Bloque C, T2033, GH #88; REQ-INV15-002, REQ-INV15-004, INV-INV15-001, EDGE-015-055, EDGE-015-056, NFR-015-002; data-model.md Bloque C).
-- @implements REQ-INV15-002, REQ-INV15-004, INV-INV15-001, EDGE-015-055, EDGE-015-056, NFR-015-002
-- Migracion NUEVA y aditiva. Equivale a la 0043 de SQLite (ver su encabezado). Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion y registra la version.
-- COMPROBACION PREVIA: si hay eventos con un ambito fuera de los siete vigentes, o si falta la restriccion rate_limit_events_scope_check, la migracion ABORTA antes de tocar el esquema; el mensaje solo trae el conteo o el nombre.
DO $$
DECLARE
  unknown_scopes INTEGER;
BEGIN
  SELECT count(*) INTO unknown_scopes FROM rate_limit_events WHERE scope NOT IN ('EXPORT', 'INVITE', 'MICROCHIP_DUPLICATE', 'CO_OWNER_INVITE', 'OWNER_REQUEST', 'QR_CARD_MUTATION', 'QR_PRIVATE_WRITE');
  IF unknown_scopes > 0 THEN
    RAISE EXCEPTION 'Migracion 0039 abortada: % evento(s) con un ambito desconocido en rate_limit_events; Neo debe resolverlos antes de migrar', unknown_scopes;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'rate_limit_events'::regclass AND conname = 'rate_limit_events_scope_check' AND contype = 'c') THEN
    RAISE EXCEPTION 'Migracion 0039 abortada: falta la restriccion rate_limit_events_scope_check en rate_limit_events';
  END IF;
END
$$;

CREATE TABLE co_owner_invitation_unresolved (
  id TEXT PRIMARY KEY,
  pet_id TEXT NOT NULL REFERENCES pets (id) ON DELETE CASCADE,
  inviter_user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  username_typed TEXT NOT NULL CHECK (length(username_typed) BETWEEN 3 AND 32),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  cancelled_at TEXT
);
CREATE INDEX co_owner_invitation_unresolved_pet ON co_owner_invitation_unresolved (pet_id, inviter_user_id, created_at);
CREATE INDEX co_owner_invitation_unresolved_purge ON co_owner_invitation_unresolved (cancelled_at, expires_at);

ALTER TABLE rate_limit_events DROP CONSTRAINT rate_limit_events_scope_check;
ALTER TABLE rate_limit_events ADD CONSTRAINT rate_limit_events_scope_check CHECK (scope IN ('EXPORT', 'INVITE', 'MICROCHIP_DUPLICATE', 'CO_OWNER_INVITE', 'OWNER_REQUEST', 'QR_CARD_MUTATION', 'QR_PRIVATE_WRITE', 'INVITEE_SEARCH_DAILY_USER', 'INVITEE_SEARCH_DAILY_IP'));
ALTER TABLE rate_limit_events ALTER COLUMN subject_user_id DROP NOT NULL;
ALTER TABLE rate_limit_events ADD COLUMN subject_ip_hmac TEXT CHECK (subject_ip_hmac IS NULL OR length(subject_ip_hmac) = 64);
ALTER TABLE rate_limit_events ADD CONSTRAINT rate_limit_events_subject_xor CHECK ((subject_user_id IS NULL) <> (subject_ip_hmac IS NULL));
ALTER TABLE rate_limit_events ADD CONSTRAINT rate_limit_events_ip_scope CHECK ((scope = 'INVITEE_SEARCH_DAILY_IP') = (subject_ip_hmac IS NOT NULL));
CREATE INDEX rate_limit_events_ip ON rate_limit_events (scope, subject_ip_hmac, occurred_at);
