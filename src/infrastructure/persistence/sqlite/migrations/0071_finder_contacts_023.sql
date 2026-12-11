-- Feature 023, Bloque G, T3653 (GH #141; REQ-QRC23-001, REQ-QRC23-003, REQ-QRC23-004, INV-023-005, EDGE-023-008, EDGE-023-009; D23-14; decision /architect T3653 opcion (b)). Migracion NUEVA y ADITIVA: una tabla. PROPUESTA, sin aplicar contra bases reales. Equivale a la 0067 de PostgreSQL.
-- Datos de un TERCERO (el lector del QR): nombre o apodo, medio de contacto y nota; visibles solo a propietario y co-propietarios de la mascota. Retencion de 45 dias: `expires_at` = `created_at` + 45 d y la purga diaria borra las vencidas.
-- `limit_key` = HMAC-SHA256 hex de ("qrc23:" + IP normalizada + ":" + token_hash) con el secreto de IP existente: es la unica huella de la IP (nunca en claro), esta ligada al token y sirve solo al limitador de 3 envios por IP y token por hora.
-- El barrido la pone a NULL pasadas 2 h (la ventana es 1 h). Solo cuentan los envios aceptados (filas escritas). `read_at` queda para la vista del dueno (marcar como leido; contrato 0.2.0 pendiente de firma).
-- FK a pets con ON DELETE CASCADE: al borrar la mascota desaparecen sus contactos. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion y registra la version.
CREATE TABLE pet_finder_contacts (
  id TEXT PRIMARY KEY,
  pet_id TEXT NOT NULL REFERENCES pets (id) ON DELETE CASCADE,
  display_name TEXT NOT NULL CHECK (length(display_name) BETWEEN 1 AND 60),
  contact TEXT NOT NULL CHECK (length(contact) BETWEEN 3 AND 80),
  note TEXT NULL CHECK (note IS NULL OR length(note) BETWEEN 1 AND 300),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  read_at TEXT NULL,
  limit_key TEXT NULL CHECK (limit_key IS NULL OR length(limit_key) = 64)
) STRICT;
CREATE INDEX pet_finder_contacts_pet ON pet_finder_contacts (pet_id, created_at);
CREATE INDEX pet_finder_contacts_limit ON pet_finder_contacts (limit_key, created_at);
CREATE INDEX pet_finder_contacts_expires ON pet_finder_contacts (expires_at);
