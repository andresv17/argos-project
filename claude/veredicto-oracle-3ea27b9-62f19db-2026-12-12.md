# Veredicto /oracle — commits 3ea27b9 (foto sin purga) y 62f19db (correo cifrado) — 2026-12-12

Etapa 1, MAX_RETRY = 1. Sin cambios de código, sin push, sin bump, sin [x], sin logos.json. Contratos 0.2.0 APPROVED leídos, no editados.

## Veredicto: PASS CON CONDICIONES (0 CRIT, 0 ALTA, 2 MEDIA como decisión/condición de Neo, 2 BAJA, 3 INFO)

## Verificación en disco
1. Alcance: 3ea27b9 (44 archivos) y 62f19db (31) no tocan .claude/settings.json, FinderContactsPanel.tsx, finder-contact-texts.ts, notification-routes.ts, t3656-contacto-lector-ui-023.spec.ts ni logos.json. OK.
2. Secretos: ningún hex de 64 caracteres ni `ENC_KEY=<valor>` en las líneas añadidas de ambos diffs. `.env.example` solo documenta variables. OK.
3. Migraciones (revisadas por lectura; NO ejecutadas contra PostgreSQL real):
   - 0076 (PG) y 0080 (SQLite): CHECK de ciclo de vida `email_ciphertext IS NULL OR (status='PENDING' AND length BETWEEN 29 AND 282)` y CHECK de par `(ciphertext IS NULL) = (key_version IS NULL)` + versión >= 1. Presentes y equivalentes. Aditivas.
   - 0075 (PG): DROP INDEX/COLUMN hard_purge_at; `DROP CONSTRAINT IF EXISTS care_action_photos_check` coincide con el nombre automático de PG para el único CHECK de tabla sin nombre de la 0074; las FK se recrean con SET NULL y se añade `care_action_photos_authorship_check` relajado. Los DROP son IF EXISTS (caen en caso seguro, ver BAJA-1).
   - 0079 (SQLite): reconstrucción de tabla con copia de filas, índices recreados (sin el de purga), FK SET NULL. Cubierta por sqlite-repositories y schema-parity (verdes).
4. Trinity M-1/M-2/M-3:
   - M-2: revoke, consume, revokePendingByInviter, anonymizeForUser, retireOtherKeyVersions y expireDue ponen status y `email_ciphertext = NULL, email_key_version = NULL` en la MISMA sentencia en SQLite y PG; en memoria `dropSeals` en la misma operación; además el CHECK lo impone por construcción en BD.
   - M-1: `expireDue` existe en los tres adaptadores y corre en el barrido de `maintenance-use-cases.ts` (l.495), dentro de la misma transacción que `retireOtherKeyVersions`.
   - M-3: `COLUMNS` (PG y SQLite) no incluye el ciphertext ni la versión; memoria lo guarda aparte del registro; la lectura es el método dedicado `listPendingSealedByInviter` con filtro SQL `inviter_user_id = ? AND status='PENDING' AND expires_at > ? AND ciphertext IS NOT NULL`. AAD incluye id, titular y versión de clave.
5. Fallo cerrado: `requireCipher` lanza error genérico (5xx por el manejador común, sin fila: se evalúa antes del insert); `loadInviteEmailEncConfig` lanza sin clave con `NODE_ENV=production` o con Resend conectado; rechaza clave de largo != 32 bytes y la igual (texto o bytes UTF-8) a cualquier HMAC (auditoría, invitación, baja, supresión, previas); mensajes sin el valor. `GET /api/invitations/email` responde `cache-control: no-store` exacto + `vary: Cookie` en éxito, 401 y 5xx (probado en t3790 api).
6. Foto: sin `purgeAfter`/`hard_purge_at`/`listDue` de fotos en src (las demás apariciones son user-existence-trace, care-link y chip-dispute, ajenas). Lectura y listado: `if (!ctx.titular) throw notFound()` (OWNER y CO_OWNER) con el mismo 404 que foto inexistente. Deshacer (`care-photo-revert.ts`, llamado desde care-log y care-link) BORRA fila y encola el objeto: ver MEDIA-1.
7. Textos de UI nuevos (`CARE_PHOTO_VISIBILITY` en care-photo-view.ts y la fila «Invitación por correo · <correo>» en EmailInvitations.tsx): pendientes de aprobación de Neo (condición, no fallo).
8. Gates etapa 1: `npx tsc --noEmit` 0; verify-oracles CUMPLE (1253 archivos, 0 débiles); `SDD_STRICT_EVIDENCE=1 verify-traceability --feature 023` CUMPLE (201/201); vitest dirigido 17 archivos / 257 pruebas verdes (t3790 unit, ciclo de vida, api; t3627, t3633, t3694, care-action-photo x2, baja-hogar, deshacer, retención, t3626, t3631, t3696, schema-parity, postgres-pool, sqlite-repositories).
   - Línea base (worktree temporal 4fd9396, eliminado y podado): los 4 fallos (ui-invitation-logs x2, t2536 x2) son PREEXISTENTES, idénticos en 4fd9396 y en HEAD, ajenos al alcance (finder-contact-api.ts/email-lists.routes.ts/pet-card-render, bloques G/H). Las 3 suites de persistencia (postgres-pool, schema-parity, sqlite-repositories) pasan en 4fd9396 Y en HEAD; no se reproduce la afirmación de que fallaran sin los cambios.

## Hallazgos
- MEDIA-1 (decisión pendiente de Neo): deshacer la acción borra la foto (`src/application/use-cases/care-photo-revert.ts`; usos en care-log-use-cases.ts l.151 y care-link-use-cases.ts l.363). Es coherente con «sin purga» solo si Neo lo confirma; el contrato 0.2.0 (g) regula el orden registro->foto y no dice expresamente que deshacer borre la foto. Código y pruebas (care-photo-deshacer-023) ya lo hacen; si Neo prefiere conservar, es un cambio acotado.
- MEDIA-2 (condición): migraciones 0075/0076 (PG) NO ejecutadas contra PostgreSQL real; solo SQLite y paridad textual. Ejecutarlas en una base PG de pruebas (o rama Neon) antes del despliegue.
- BAJA-1: 0075 depende del nombre automático `care_action_photos_check`; si en producción difiriera, el CHECK estricto viejo quedaría y la baja de cuenta/enlace (SET NULL) fallaría al violarlo (falla cerrado, sin pérdida de datos). Mitigado al ejecutar MEDIA-2.
- BAJA-2: sin cifrador (solo desarrollo) el reenvío continúa sin re-sellar; no es explotable (producción y Resend no arrancan sin clave).
- INFO-1: secreto `ARGOS_INVITE_EMAIL_ENC_KEY` aún sin crear/cablear en Secret Manager y deploy (/link).
- INFO-2: textos UI nuevos pendientes de Neo (punto 7).
- INFO-3: la rotación `_PREV` y el re-cifrado perezoso están probados en memoria/SQLite; nada que hacer.

## Condiciones para cerrar
(a) Neo decide MEDIA-1; (b) Neo aprueba los textos UI; (c) correr 0075/0076 en PG real; (d) crear el secreto antes del despliegue. Los 4 fallos preexistentes no bloquean estos commits pero deben tener dueño antes del test:gate final.
