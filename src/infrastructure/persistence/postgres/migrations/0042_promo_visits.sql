-- Visitas por fuente (Feature 015, Bloque G, T2093, GH #111; REQ-PUB15-003, INV-PUB15-001, NFR-015-002, NFR-015-004; data-model.md Bloque G).
-- @implements REQ-PUB15-003, INV-PUB15-001, NFR-015-002, NFR-015-004
-- Migracion NUEVA y ADITIVA: una tabla nueva, sin tocar ninguna existente. SOLO (src, day) -> count: SIN IP, agente, cookie, huella ni referencia por visita (INV-PUB15-001). `day` = dia civil de America/Bogota (YYYY-MM-DD) con el reloj del servidor (NFR-015-004).
-- `src` es una fuente de la lista blanca vigente o la cubeta reservada OTRAS (las invalidas se cuentan alli SIN guardar su valor). El contador sube por UPSERT atomico. Retencion de 400 dias: purga diaria de filas con day < hoy_Bogota - 400.
-- CHECK de `day` portable (igual texto en ambos motores, paridad); el formato real lo garantiza el codigo (dia civil de Bogota).
-- Sin siembra: public.stats_threshold y public.promo_sources son claves del catalogo de /admin cuya fila ausente rige como el defecto del codigo (INV-CFG9-003).
-- Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion y registra la version. Equivale a la 0046 de SQLite.
CREATE TABLE promo_visits (
  src TEXT NOT NULL CHECK (length(src) BETWEEN 1 AND 24),
  day TEXT NOT NULL CHECK (length(day) = 10 AND substr(day, 5, 1) = '-' AND substr(day, 8, 1) = '-'),
  count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
  PRIMARY KEY (src, day)
);
CREATE INDEX promo_visits_day ON promo_visits (day);
