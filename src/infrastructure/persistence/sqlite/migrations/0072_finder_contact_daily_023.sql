-- Feature 023, Bloque G, T3656 (GH #141; REQ-QRC23-005, EDGE-023-008; emergency-finder-contact 0.2.0 APPROVED). Migracion NUEVA y ADITIVA: una tabla. Equivale a la 0068 de PostgreSQL.
-- Contador propio por mascota y dia natural (America/Bogota) de contactos ACEPTADOS del lector: tope de 10 por dia. Es un contador, no un COUNT de filas vivas: borrar o leer un contacto NO devuelve cupo.
-- Sin datos personales (solo id de mascota, dia y conteo). FK a pets con ON DELETE CASCADE; el barrido borra los dias de mas de 2 dias de antiguedad. Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion.
CREATE TABLE pet_finder_contact_daily (
  pet_id TEXT NOT NULL REFERENCES pets (id) ON DELETE CASCADE,
  day TEXT NOT NULL CHECK (length(day) = 10),
  accepted INTEGER NOT NULL CHECK (accepted >= 0),
  PRIMARY KEY (pet_id, day)
) STRICT;
CREATE INDEX pet_finder_contact_daily_day ON pet_finder_contact_daily (day);
