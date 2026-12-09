-- Historial del asistente del dueno EN SERVIDOR y consentimiento unico de IA (Feature 022, Bloque I, enmienda E1; T3435; D22-17, D22-19; REQ-IAD22-016, REQ-IAD22-017, REQ-IAD22-018, REQ-IAD22-020, INV-022-009, INV-022-012).
-- @implements REQ-IAD22-016, REQ-IAD22-017, REQ-IAD22-018, REQ-IAD22-020, INV-022-009, INV-022-012
-- Equivale a la 0060 de SQLite. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion. (1) Tabla NUEVA `ai_assistant_turns` con FK a la cuenta y a la mascota `ON DELETE CASCADE`. (2) `ai_consents.purpose`
-- admite ademas 'AI' (DROP/ADD del CHECK). (3) Orden de Neo (2026-12-09): al migrar, TODAS las cuentas existentes se consideran con consentimiento de IA aceptado (en dev, las cuentas de prueba de Neo; en produccion, los usuarios
-- de la beta cerrada, mientras exista la opcion de darse de baja y los terminos aceptados): se inserta una fila AI/ai-1 por cuenta (solo INSERT; ninguna cuenta se borra ni se modifica).
CREATE TABLE ai_assistant_turns (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  pet_id TEXT NOT NULL REFERENCES pets (id) ON DELETE CASCADE,
  question TEXT NOT NULL CHECK (length(question) BETWEEN 1 AND 500),
  answer TEXT NOT NULL CHECK (length(answer) BETWEEN 1 AND 4000),
  refused INTEGER NOT NULL CHECK (refused IN (0, 1)),
  created_at TEXT NOT NULL
);
CREATE INDEX ai_assistant_turns_user_pet ON ai_assistant_turns (user_id, pet_id, created_at);
CREATE INDEX ai_assistant_turns_created ON ai_assistant_turns (created_at);

ALTER TABLE ai_consents DROP CONSTRAINT ai_consents_purpose_check;
ALTER TABLE ai_consents ADD CONSTRAINT ai_consents_purpose_check CHECK (purpose IN ('ASSISTANT', 'SUGGESTIONS', 'AI'));

INSERT INTO ai_consents (user_id, purpose, notice_version, granted_at)
  SELECT id, 'AI', 'ai-1', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') FROM users
  ON CONFLICT (user_id, purpose, notice_version) DO NOTHING;
