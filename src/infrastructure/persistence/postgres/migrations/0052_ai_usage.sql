-- Contadores y costo del asistente de IA (Feature 022, Bloque E, #27; T3268; REQ-IAD22-004, REQ-IAD22-007, REQ-IAD22-010, REQ-IAD22-011; INV-022-004, INV-022-009).
-- @implements REQ-IAD22-004, REQ-IAD22-007, REQ-IAD22-010, REQ-IAD22-011, INV-022-004, INV-022-009
-- Equivale a la 0056 de SQLite. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion. Migracion ADITIVA: una tabla y un indice, sin ALTER/UPDATE/DROP ni relleno.
-- SOLO contadores y costo, NUNCA texto de preguntas ni respuestas. Sin clave foranea: la clave OWNER es el `user_id` en texto y se borra de forma EXPLICITA al eliminar la cuenta; el barrido de
-- retencion de 35 dias lo hace el mantenimiento. `kind='REFUSAL'` cuenta los rechazos del dominio con llamada al modelo (tope 3x la cuota diaria). `day` es el dia civil America/Bogota como TEXT `YYYY-MM-DD` (paridad exacta con SQLite; el data-model dice DATE: desviacion declarada).
CREATE TABLE ai_usage (
  scope TEXT NOT NULL CHECK (scope IN ('OWNER', 'GLOBAL', 'COST')),
  subject_key TEXT NOT NULL CHECK (length(subject_key) <= 64),
  day TEXT NOT NULL CHECK (length(day) = 10),
  kind TEXT NOT NULL DEFAULT 'CALL' CHECK (kind IN ('CALL', 'REFUSAL')),
  count INTEGER NOT NULL CHECK (count >= 0),
  cost_micros INTEGER NOT NULL DEFAULT 0 CHECK (cost_micros >= 0),
  PRIMARY KEY (scope, subject_key, day, kind)
);

CREATE INDEX ai_usage_day ON ai_usage (day);
