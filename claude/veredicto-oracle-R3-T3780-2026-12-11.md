# Veredicto /oracle — R3 (T3752..T3755), validación T3780 — 2026-12-11

Commits auditados: 6a6e690 (T3752), a77a609 (T3753), 5e45760 (T3754), 7af2234 (T3755). Auditoría forense en disco, sin modificar código.

## Veredicto: PASS (0 CRIT, 0 ALTA, 0 MEDIA, 2 BAJA, 4 INFO)

## Gates de la etapa 1
- `npx tsc --noEmit`: rc 0.
- vitest dirigido (t3752 api 7, t3753 api 12, t3754 UI 8, t3755 dominio 11): 38/38. Más schema-parity, sqlite-repositories, notifications-016, notification-preferences-016, notification-policy-016: 151 passed, 1 skipped. Sin `test:gate`.
- `bash scripts/verify-oracles.sh`: CUMPLE (1222 archivos, 0 oráculos débiles).
- `bash scripts/verify-traceability.sh --feature 023`: CUMPLE (pureza 0 violaciones).
- Preexistente, NO de R3: `tests/security/exploits/ui-invitation-logs.security.spec.ts` (finder-contact-api.ts fuera de la lista blanca). No se ejecutó ni se cuenta como hallazgo.

## Commits
`git show --stat` de los cuatro: ninguno toca `contracts/**`, `specs/**` ni `src/generated/**` (`git diff --stat 6a6e690~1 7af2234 -- specs src/generated` vacío). Los commits llevan solo src, migraciones, tests y log-keymaker.

## Verificación en código (todo CONFORME)
1. Entrega tras el commit, fuera de la UoW: `notification-emitter.ts:99-100` solo anota (`collectEmailCandidate`, sin E/S, WeakMap por RepositorySet); `withNotificationEmail` (`notification-email-dispatch.ts:~95-108`) entrega solo tras `runInTransaction` confirmado vía `deliverNotificationEmails` -> `emitAfterResponse` (`:~64-78`); un reintento de UoW limpia candidatos; si la UoW lanza no se entrega. Cableado en `server.ts:206-207`; único composition root (`grep ApplicationDeps = {` solo server.ts y use-cases.ts). Prueba "si la UoW revierte no sale ningún correo" (t3753).
2. Orden en `deliverOne` (`:~42-62`): tema (recargado, defecto del dominio) -> cuenta ACTIVE -> principal VERIFIED (H-R3-02) -> modo ALL (`readEmailSendingMode`) -> supresión (puerto) -> `buildNotificationEmail` (falla cerrado ANTES de reservar) -> `reserveDispatch` (INSERT ... ON CONFLICT DO NOTHING, PG y SQLite) -> envío solo si insertó. Un solo envío.
3. Sin reintento: fallo del envío se registra (`type` + `reason`, sin correo) y se descarta; la fila queda reservada (test "un fallo del proveedor no reintenta").
4. Purga 45 días: `EMAIL_DISPATCH_RETENTION_DAYS = 45` (`email-topics.ts`), `purgeNotificationEmailDispatch` (`maintenance-use-cases.ts:~515-533`) por lotes con lock_timeout y presupuesto, enganchada en `runMaintenance`; test borra >45 d y conserva el resto. Índice `notification_email_dispatch_sent`.
5. Lectura sin escritura: `viewOf` (`notification-email-preferences.ts:35-39`) solo lee `listStored` y sobrepone `EMAIL_TOPIC_DEFAULTS`; GET usa `runReadOnly`; migraciones 0070/0074 solo `CREATE TABLE` (sin INSERT/relleno); test cuenta filas = 0 antes y después del GET.
6. PUT parcial e idempotente (`:~52-72`): cuerpo no objeto/array, clave distinta de `topics`, `topics` vacío/array, tema fuera del enum (incluye ACTIVITY) o valor no booleano => `ERR-SCHEMA-VALIDATION-FAILED` (422); upsert solo de los temas enviados; repetir deja el mismo estado; el test cubre 9 cuerpos inválidos y 0 filas escritas. Volver al defecto conserva fila (contrato derivado b).
7. CSRF y limitadores: `notifications.routes.ts:122-131` usa `options` (misma onRequest que preferencias in-app), `limiter.consume('READ'|'MUTATE')`; `no-store` por hook global `app.ts:131-135`; test PUT sin CSRF = 403 y 401 sin sesión.
8. Correo mínimo QR_CONTACT_LEFT: campos permitidos `username, petName, petLink` (`notification-templates.ts` catálogo, `requireFields` falla cerrado ante campo extra); `qr-notifications.ts` solo pasa `petName` y `occurredAt`; el enlace debe empezar por `${origin}/?pet=`; sin nombre, medio, nota del lector, IP, token, hash ni microchip; el test rechaza esos campos. El candidato no lleva correo (se resuelve al entregar).
9. Defecto: `true` solo QR_CONTACT_LEFT; ACTIVITY no existe en el enum, la UI ni la migración (CHECK de 5 temas); coincide con el `x-sdd-catalog` del contrato (test t3755).
10. Sin plantilla ACTION_REQUIRED/HEALTH_REMINDERS/CAREGIVER: `NOTIFICATION_TEMPLATE_CATALOG` solo QR_CONTACT_LEFT, QR_SCANNED y QR_AUTO_DEACTIVATED (los dos últimos del tema QR_SCANNED, defecto false, dentro del mapa del contrato); `deliverOne` sale antes de reservar para tipos sin plantilla (`isNotificationTemplateType`); test con VACCINE_DUE_SOON y OWNER_REQUEST_PENDING: no envía ni reserva.
11. Contrato `notification-email-preferences-0.1.0` APPROVED: GET/PUT, `emailStatus` en ambos, sin correos en la respuesta, 401/422/429 conformes.

## Hallazgos
- BAJA-1 `src/presentation/web/components/NotificationEmailPreferences.tsx:~160-175` (`onToggle`): con dos interruptores activados casi a la vez, el segundo parte de `confirmed.current` sin el optimismo del primero y el estado mostrado puede parpadear hasta la última respuesta; converge con el servidor (PUT parcial por tema). Sin pérdida de datos ni defecto de seguridad.
- BAJA-2 `notification-email-dispatch.ts:~72-76`: cualquier error que no sea `EmailSendError` (p. ej. `NotificationTemplateError` por `petName` ausente) se registra con `reason: 'UNKNOWN'`; dificulta el diagnóstico operativo. No hay fuga ni reserva errónea (la plantilla falla antes de reservar).
- INFO-1 Entrega best-effort por diseño (H-R3-01): un fallo entre `reserveDispatch` y `send` pierde el correo; el respaldo es la notificación in-app. Es la decisión aprobada.
- INFO-2 La retención de 45 días de `notification_email_dispatch` iguala la de los contactos del lector; si una dedupeKey se reemitiera pasados 45 días podría reenviarse. Las claves de 016 (`contactId`, `${type}:${entryId}`) no se reutilizan; sin acción.
- INFO-3 `EMAIL_PREF_FOOT` fija el remitente `no-responder@tipi.pet` en la UI; debe seguir alineado con la configuración real del proveedor (T3624). Sin acción en R3.
- INFO-4 No hay prueba contra PostgreSQL real de `postgres-notification-email-repository.ts` (solo paridad de esquema y SQLite); el SQL (`ON CONFLICT DO NOTHING`, borrado por tupla con LIMIT) es estándar. La prueba de recorrido a 320 y 1280 px de T3754 es manual/Neo; la suite UI es de render estático.

## Estado
Sin `[x]` (potestad de Neo), sin push. T3756 (/rama) y T3780 siguen pendientes de cierre formal por Neo.
