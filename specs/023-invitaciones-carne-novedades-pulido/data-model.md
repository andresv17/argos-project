# Data Model — Feature 023
Migraciones aditivas por motor; sin cambios destructivos. Todo propuesto hasta la firma de Neo. Números de migración a confirmar por `/keymaker` (la 022 cerró en PG `0056`, SQLite `0060` aprox.).

## `users.birth_date` (A, D23-04)
`birth_date DATE NULL` (NULL para cuentas previas). Dato personal; solo se lee para validar 18+ y calcular edad (`age_years`). Nunca en logs, auditoría, telemetría ni respuesta pública; `/admin` recibe solo `ageYears`. Se borra con la cuenta. Correo: columna existente pasa a obligatoria **solo en el alta** (validación de aplicación; las filas previas sin correo no se alteran, D23-08). Índice único parcial sobre correo normalizado: verificar duplicados históricos antes (consulta previa obligatoria en producción).

## `user_existence_trace` (C, D23-05)
`id` (propio de la traza; no es el id de la cuenta), `username_pseudonym` (copia del username; único identificador conservado), `username_key` (forma normalizada: minúsculas y sin acentos; índice único parcial mientras la fila exista), `requested_at`, `accepted_at NULL`, `deleted_at NULL`, `deletion_channel CHECK IN ('ADMIN_BAJA','SELF_PORTAL') NULL`, `age_years_at_exit INT NULL`, `purge_after` (= `deleted_at` + **36 meses**, D23-05). Se crea al aceptar la cuenta y se completa en la baja (misma transacción de eliminación; `purge_after` solo existe tras la baja). Sin FK a `users` (sobrevive a la baja). Barrido de purga en el mantenimiento diario. Sin correo, fecha de nacimiento, contraseña, mascotas, hogares ni IP.

**Reserva del nombre de usuario (D23-05 b):** mientras exista una fila con `deleted_at` no nulo, el registro y la elección de usuario con Google rechazan cualquier nombre cuyo `username_key` coincida (error uniforme de usuario no disponible, sin revelar la causa). Al purgar la fila se libera el nombre. No hay segundo reloj: la reserva y la traza comparten `purge_after`.

## `ai_usage` (B)
Nuevo `kind`/ventana mensual del asistente: contador por persona y mes civil `America/Bogota` (misma convención que escena), 35 días de barrido ampliados a ≥ 62 días para el mes en curso (a validar por `/rama`). Clave de catálogo `ai.owner.monthly_quota` (entero ≥ 0; valor por defecto **200**, D23-09).

## `email_invitations` (F)
`id`, `inviter_user_id` (FK `ON DELETE CASCADE`), `email_hash` (hash del correo normalizado, para deduplicar y limitar sin guardar el correo en claro tras el envío), `token_hash` (SHA-256), `expires_at`, `status CHECK IN ('PENDING','CONSUMED','REVOKED','EXPIRED')`, `context_kind NULL` (`HOUSEHOLD|CO_OWNER|CAREGIVER`), `context_ref NULL`, `created_at`, `consumed_at NULL`. El correo en claro solo existe en memoria durante el envío y en la vista del invitador mientras la invitación está `PENDING` (columna `email_display` cifrada o enmascarada; decisión técnica a `/trinity`). Catálogo: `invitations.email.ttl_days` (7), `invitations.email.max_active_per_user`, `email.sending_paused`.

## `emergency_finder_contacts` (G, D23-14)
`id`, `pet_id` (FK `ON DELETE CASCADE`), `display_name` (≤ 60), `contact` (≤ 80), `note` (≤ 300), `created_at`, `purge_after` (**45 días**), `ip_key_hash` (HMAC con clave efímera, como 015; solo para limitar). Dato personal de un tercero: visible solo a propietarios y co-propietarios de esa mascota.

## `care_action_photos` (I, D23-12)
`id`, `care_action_id` (FK; una sola foto por acción: índice único), `care_access_ref` (referencia al enlace de cuidador o concesión de cuidador que originó la acción; sin FK dura para sobrevivir a su revocación hasta el barrido), `object_id` (medios, prefijo `care/`), `created_at`, `hard_purge_at` (= `created_at` + **90 días**), `size_bytes` (≤ 2 MB tras recompresión). Retención efectiva (D23-12): lo que ocurra **primero** entre el fin del enlace de cuidador, su revocación y `hard_purge_at`. Al terminar o revocarse el enlace, se marca `purge_after = ahora` en la misma transacción; el barrido diario purga también las huérfanas. Purga: cola de borrado de medios (`media_deletion_queue`); la fila y el objeto desaparecen juntos. Sin EXIF.

## Notificaciones (G)
Tipo nuevo `QR_CONTACT_LEFT` en el centro de la 016 (enmienda aditiva; vive en `emergency-finder-contact` 0.1.0). Sin datos del lector en el título; el detalle se abre dentro de la ficha.

## Sin tabla
Novedades (J): `content/novedades.json` versionado en Git. Carné (H): sin persistencia. Caché de «Deja tu sugerencia» (K, sin GH): solo memoria del módulo en el cliente (`swr-cache`); sin migración, sin API nueva y **sin `localStorage` ni `sessionStorage`** para texto de preguntas o sugerencias (INV-023-008).
