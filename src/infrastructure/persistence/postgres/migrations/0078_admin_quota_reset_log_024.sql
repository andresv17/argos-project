-- Feature 024, Bloque B (T3927; GH #179; contrato admin-users 0.2.0 APPROVED por Neo, Nivel 2, 2026-12-14, T3921; REQ-USR24-003, REQ-USR24-009, EDGE-024-003, INV-024-004). Migracion NUEVA y ADITIVA. Equivale a la 0082 de SQLite.
-- `admin_quota_reset_log`: una fila por reinicio de cuota exitoso de un usuario (misma unidad de trabajo que `resetUserQuota`). SIN FK a `users`: la fila sobrevive a la baja pero ANONIMIZADA (`target_ref` = NULL en la misma transaccion de la baja).
-- `target_ref` = `users.id` mientras la cuenta vive; `actor_ref` = referencia opaca del administrador (la misma de las demas vistas de /admin). Sin correo, nombre de usuario, texto libre ni IP. `purge_after` = `reset_at` + 36 meses (nunca se amplia por la baja).
-- Sin BEGIN/COMMIT: el migrador corre cada migracion en una transaccion.
CREATE TABLE admin_quota_reset_log (
  id TEXT PRIMARY KEY,
  target_ref TEXT NULL CHECK (target_ref IS NULL OR length(target_ref) = 36),
  actor_ref TEXT NOT NULL CHECK (length(actor_ref) BETWEEN 1 AND 64),
  feature TEXT NOT NULL CHECK (feature IN ('SCENES', 'ASSISTANT', 'SUGGESTIONS')),
  reset_at TEXT NOT NULL,
  value_before INTEGER NOT NULL CHECK (value_before >= 0),
  value_after INTEGER NOT NULL CHECK (value_after >= 0),
  purge_after TEXT NOT NULL
);
CREATE INDEX admin_quota_reset_log_target ON admin_quota_reset_log (target_ref, reset_at DESC);
CREATE INDEX admin_quota_reset_log_purge ON admin_quota_reset_log (purge_after);
