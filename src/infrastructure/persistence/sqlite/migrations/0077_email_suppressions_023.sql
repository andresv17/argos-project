-- Feature 023, Bloque F, R4 (T3761/T3763; GH #76; REQ-INV23-024, INV-023-013, EDGE-023-028, D-R4-05). Migracion NUEVA y ADITIVA: una tabla. PROPUESTA, sin aplicar contra bases reales. Equivale a la 0073 de PostgreSQL (la numeracion de SQLite va 4 por delante).
-- Direcciones suprimidas por rebote duro o queja: SOLO el HMAC de la direccion (clave propia), nunca el correo. provider_event_id es unico (idempotencia: svix-id mas indice de destinatario). Sin FK a users: se suprime la direccion aunque no haya cuenta.
-- Retencion: 24 meses desde el ultimo evento de esa direccion (un evento nuevo reinicia el plazo). Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion.
CREATE TABLE email_suppressions (
  provider_event_id TEXT PRIMARY KEY CHECK (length(provider_event_id) BETWEEN 1 AND 200),
  email_hash TEXT NOT NULL CHECK (length(email_hash) = 64),
  hash_version INTEGER NOT NULL CHECK (hash_version >= 1),
  reason TEXT NOT NULL CHECK (reason IN ('HARD_BOUNCE', 'COMPLAINT', 'MANUAL')),
  created_at TEXT NOT NULL
) STRICT;
CREATE INDEX email_suppressions_hash ON email_suppressions (email_hash);
CREATE INDEX email_suppressions_created ON email_suppressions (created_at);
