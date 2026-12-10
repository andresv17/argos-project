-- Correo unico en todo el sistema y correo principal (Feature 023, Bloque A, enmienda E1, [GH:#169]; T3801/T3802/T3803; contrato auth-registration 0.2.0 APPROVED por Neo, Nivel 2; D23-19, D23-20; REQ-AUT23-009, REQ-AUT23-011, REQ-AUT23-012, INV-023-009, INV-023-010).
-- @implements REQ-AUT23-009, REQ-AUT23-011, REQ-AUT23-012, INV-023-009, INV-023-010, EDGE-023-005, EDGE-023-020
-- Migracion NUEVA y ADITIVA (no edita ninguna anterior). Equivale a la 0058 de PostgreSQL. Corre en la transaccion de runMigrations (INV-ARCH-005).
-- 1) `auth_identities.email`: correo que entrego Google al vincular o crear la cuenta (anulable; solo cuentas con Google lo traen). Relleno de las identidades YA existentes: el correo VERIFICADO de su cuenta (las cuentas nacidas con Google lo traen).
-- 2) Unicidad por columna: un correo normalizado (lower) tiene un solo titular en `auth_identities.email` y otro en `users.email`; la comprobacion cruzada local/Google la hace el caso de uso en la misma transaccion (INV-023-010).
-- 3) El indice solo-verificados `users_email_verified_unique` (0017) se reemplaza por `users_email_unique` sobre TODO correo no nulo. CONSULTA PREVIA: si hubiera correos duplicados la creacion del indice falla y la migracion se detiene entera (decide Neo cual conserva el correo, EDGE-023-005).
-- 4) `users.primary_email_source`: fuente del correo principal elegido por el titular (LOCAL por defecto); si la elegida no existe, la efectiva es la otra (`resolvePrimaryEmail`).

ALTER TABLE auth_identities ADD COLUMN email TEXT;
UPDATE auth_identities SET email = (SELECT lower(u.email) FROM users u WHERE u.id = auth_identities.user_id AND u.email IS NOT NULL AND u.email_verified_at IS NOT NULL);
CREATE UNIQUE INDEX auth_identities_email_unique ON auth_identities (lower(email)) WHERE email IS NOT NULL;
DROP INDEX users_email_verified_unique;
CREATE UNIQUE INDEX users_email_unique ON users (lower(email)) WHERE email IS NOT NULL;
ALTER TABLE users ADD COLUMN primary_email_source TEXT NOT NULL DEFAULT 'LOCAL' CHECK (primary_email_source IN ('LOCAL', 'GOOGLE'));
