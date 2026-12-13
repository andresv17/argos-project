# Dictamen de privacidad y ciclo de datos: R4 listas Novedades, baja y supresión (023, T3766)

- Fecha: 2026-12-11
- Autor: `/rama` (subagente), sobre el código y los textos legales en disco. Sin modificar código, contratos, `tasks.md`, `logos.json` ni textos legales.
- Alcance: commits 5bb1bb3 (T3761..T3763), ba5ca9d (T3764 UI) y 4bbf8ca (T3765 suites); base de referencia f04e0af. Referencias: REQ-INV23-021, REQ-INV23-022, REQ-INV23-023, REQ-INV23-024, INV-023-013, EDGE-023-027, EDGE-023-028, SC-023-014, `data-model.md` (`email_subscriptions`, `email_suppressions`), `research.md` T3757 (§4, §5, §6, §7, §9).

## Veredicto: APROBADO CON CONDICIÓN

Cero CRIT y cero BLOQUEADO. Los controles técnicos de R4 (consentimiento no premarcado, alta en la misma transacción, consent_at, baja sin borrar la prueba de consentimiento, cascada, supresión solo con HMAC, webhook mínimo) están bien implementados y corresponden al diseño.

Tres condiciones antes de llevar R4 a producción o de activar el envío de Novedades (R5):

1. **Logs (H-R4-C, ALTA, operación):** no hay exclusión de Cloud Logging para `POST /api/email/unsubscribe?token=…`. Debe añadirse antes de desplegar el endpoint (T3774).
2. **Textos de Política §9 y §12 (ALTA, texto pendiente de Neo):** hoy el texto dice que no se envían boletines y no describe la lista, la baja, la supresión ni la retención de 24 meses. Detalle en el punto 7.
3. **Rotación de claves (H-R4-A y H-R4-B, MEDIA, código y runbook):** la supresión y la baja no aceptan la versión previa de la clave. Hay que resolverlo antes de la primera rotación y antes de R5.

Hallazgos sin condición (INFO o BAJA) al final.

## Verificación por punto

### (1) Consentimiento en el registro: CONFORME

- La casilla nace sin marcar: `src/presentation/web/pages/AuthPages.tsx:375` (`useState(false)`). Solo viaja `newsletterOptIn: true` cuando se marca: `AuthPages.tsx:408`. Casilla en `AuthPages.tsx:470`.
- Texto exacto: `AuthPages.tsx:306` «Quiero recibir las novedades de Tipi». Coincide con REQ-INV23-021.
- Un valor no booleano responde 422 uniforme: `src/application/use-cases/email-lists-signup.ts:9-13`.
- **Alta atómica (decisión pendiente de Neo, reportada tal cual):** el código implementa alta **atómica**. `src/application/use-cases/auth-use-cases.ts:156` abre una única `runInTransaction`; la cuenta se inserta en su línea de `users.insert` y la suscripción en `auth-use-cases.ts:188` (`emailSubscriptions.set(account.id, 'NOVEDADES', true, 'REGISTRATION', now)`). Si el guardado de la suscripción falla, falla también el alta (error interno, no 422). Lectura de privacidad: es la opción más segura, porque nunca existe una cuenta con un alta de lista sin su registro de consentimiento. Coste: un fallo de la tabla de listas tumba el registro. Si Neo elige best-effort, el fallo dejaría al usuario sin suscripción (no hay consentimiento sin prueba; el defecto es «no suscrito»). Cambio de código necesario en ese caso: sacar `auth-use-cases.ts:188` de la transacción.
- `consent_at` en el alta: `auth-use-cases.ts:188` (`now`). En la activación posterior, `PutEmailSubscriptionsUseCase` (`src/application/use-cases/email-lists.ts:145`) escribe `consent_at` nuevo al pasar a `subscribed = 1` (`postgres-email-lists-repository.ts:18`, `ON CONFLICT … consent_at = EXCLUDED.consent_at`; SQLite `sqlite-email-lists-repository.ts:11-13`). El registro de auditoría no guarda la bandera (`auth-use-cases.ts:187`, comentario INV-023-013).

### (2) Baja, retención y cascada: CONFORME

- Baja: `email-lists.ts:96` → `set(…, false, 'UNSUBSCRIBE_LINK', now)`. El UPDATE solo cambia `subscribed`, `source` y `updated_at` (`postgres-email-lists-repository.ts:22`; SQLite `sqlite-email-lists-repository.ts:14`). **`consent_at` se conserva.** Correcto.
- Purga: `purgeEmailLists` (`src/application/use-cases/maintenance-use-cases.ts:541`, llamada en `:799`) borra filas con `subscribed = 0` y `updated_at <= ahora − 730 días` (`src/domain/email/unsubscribe-token.ts:19`, `EMAIL_LISTS_RETENTION_DAYS`). 730 días ≈ 24 meses desde `updated_at`, como pide D-R4-05. Las filas activas no se purgan. PG `postgres-email-lists-repository.ts:25-28`; SQLite `sqlite-email-lists-repository.ts:15`.
- Ausencia de fila = `false` (sin relleno masivo): `postgres-email-lists-repository.ts:13`.
- Cascada al borrar la cuenta: `ON DELETE CASCADE` en `postgres/migrations/0072_email_subscriptions_023.sql:5` y `sqlite/migrations/0076_email_subscriptions_023.sql:5`. SQLite con `foreign_keys = ON` (`sqlite-database.ts:141`). Borrado físico de la cuenta: `postgres-repositories.ts:247` y `sqlite-repositories.ts:313` (`DELETE FROM users`). Paridad en memoria: `in-memory-unit-of-work.ts:336`.
- Pendiente de texto: 24 meses también significa que la prueba de consentimiento de una baja se borra a los 24 meses. Política §12 debe decirlo (punto 7).

### (3) `email_suppressions`: solo HMAC, retención 24 meses: CONFORME con H-R4-A

- Sin dirección en claro: la tabla guarda `email_hash` (64 hex), `hash_version`, `reason`, `provider_event_id`, `created_at` (`postgres/migrations/0073_email_suppressions_023.sql:4-10`; SQLite `0077` igual). Ninguna columna de correo.
- El hash es HMAC-SHA-256 con clave propia (`ARGOS_SUPPRESSION_HMAC_SECRET`, `src/infrastructure/config/email-lists-config.ts:15`), prefijo de dominio `email-suppression-v<n>` y dirección normalizada (`unsubscribe-token.ts:72-76`). Clave distinta de baja, invitaciones y auditoría (`email-lists-config.ts:47-48`).
- Retención: purga por `HAVING MAX(created_at) <= corte` por dirección (`postgres-email-lists-repository.ts:43`; SQLite `sqlite-email-lists-repository.ts:34`), con corte de 730 días. Es «24 meses desde el último evento» como pide la tabla. Correcto.
- **H-R4-A (MEDIA, código; condición):** `isSuppressed` consulta solo `hash_version = <versión vigente>` (`postgres-email-lists-repository.ts:38-40`; SQLite `sqlite-email-lists-repository.ts:32-33` y `:39`). `research.md` §5 pedía consultar también la versión anterior (`_PREV`). `email-lists-config.ts` no implementa `_PREV`. Efecto: al rotar `ARGOS_SUPPRESSION_HMAC_SECRET` (o su versión), todas las direcciones que rebotaron o se quejaron vuelven a ser enviables. Es un fallo de consentimiento y de reputación de envío. Condición: implementar la versión previa antes de la primera rotación, o documentar en el runbook que rotar equivale a borrar supresiones y prohibirlo.
- Webhook: la supresión se escribe solo para `HARD_BOUNCE` y `COMPLAINT` (`src/application/use-cases/email-lists.ts:162`). Los eventos `SOFT_BOUNCE`, `DELIVERED` y `OTHER` no se guardan.

### (4) Token de baja: CONFORME (basta con el userId tal como está)

- Forma: `v<versión>.<base64url(userId)>.<TEMA>.<HMAC-SHA-256 hex>` (`src/domain/email/unsubscribe-token.ts:55-57`). No contiene correo, nombre, mascota ni dato clínico.
- El `userId` es un UUID v4 aleatorio (`src/infrastructure/adapters/crypto-uuid.adapter.ts:12`, `randomUUID`), no derivado del correo y no secuencial. Es un identificador interno opaco. **Recomendación: basta. No hace falta meterlo en HMAC.** Hacerlo exigiría una búsqueda inversa en tabla, contra el diseño sin tabla. El HMAC ya impide falsificar un token.
- Riesgo residual: el token es una credencial sin caducidad para apagar un tema (`unsubscribe-token.ts:4`). Si aparece en un registro, expone el UUID interno y permite apagar ese tema. Lo mitiga la condición 1 (logs).
- **H-R4-B (MEDIA; condición antes de rotar o de R5):** `verifyUnsubscribeToken` acepta solo la versión vigente (`unsubscribe-token.ts:65`: `version !== 'v' + key.version` → `null`). Tras rotar `ARGOS_UNSUBSCRIBE_HMAC_VERSION`, los enlaces ya enviados en correos previos dejan de funcionar y responden 404. `research.md` §6 pedía que la versión anterior siguiera válida mientras exista `_PREV`. Es un incumplimiento de la baja en un clic (RFC 8058, REQ-INV23-022) desde el primer correo de lista.

### (5) Webhook: solo el mínimo: CONFORME

- Firma sobre el cuerpo crudo y ventana de 5 minutos antes de leer nada: `src/infrastructure/adapters/resend-webhook-verifier.adapter.ts:50-65`. Sin firma válida, 401 uniforme (`email-lists.ts:160`).
- Lo que se persiste: `providerEventId` (`svix-id` más índice), `emailHash`, `hashVersion`, `reason`, `createdAt` (`email-lists.ts:165-170`). No se guardan `to`, `email_id`, cuerpo, asunto ni `occurredAt`.
- No hay registro de direcciones ni de cuerpo en logs: `email-lists.ts:155` lo declara y el manejador de errores devuelve el 401 sin detalle. La ruta sirve solo `routeOptions.url`, sin query (`src/infrastructure/http/cloud-logging.ts:166-167`).
- El proveedor sigue pendiente: T3624 (decisión de Neo). `/merovingian` (T3623) descarta Resend para datos personales de la UE. El esquema Svix es la implementación actual. Si cambia el proveedor, cambia el verificador, no los datos que se guardan. Ver D-R4-01.

### (6) Novedades a cuentas sin consentimiento: CONFORME hoy, condición para R5

- Hoy ningún proceso envía a `NOVEDADES`. La única lectura es el GET de la cuenta (`email-lists.ts:125`). Por tanto no se envía nada a cuentas sin consentimiento.
- Condición para T3768 (R5), antes de su primer envío: el emisor debe filtrar `subscribed = 1` **y** correo principal verificado (`resolvePrimaryEmail`, como en R3) **y** supresión `'MARKETING'` (`email-lists.ts:55`) **y** cuenta activa. Hoy `PutEmailSubscriptionsUseCase` (`email-lists.ts:134-148`) no exige correo verificado; el emisor tendrá que exigirlo. Registrar en `tasks.md` de R5 como criterio de aceptación; no se marca nada aquí.

### (7) Textos legales: FALTA TEXTO (pendiente de Neo, sin editar)

**Política de privacidad (`src/presentation/web/content/legal/privacy-content.ts`):**

- **ALTA, §9 línea 233:** «No vendemos ni cedemos tus datos con fines comerciales. No procesamos pagos ni suscripciones y no enviamos correos de marketing ni boletines.» Con la casilla de Novedades ya visible en el registro (`AuthPages.tsx:306`), y con R5 después, la frase es falsa para una lista de novedades que el usuario acepta. Neo decide la redacción; la frase debe cambiar antes de publicar el registro.
- **ALTA, §12 líneas 291-315:** no existe ninguna mención a:
  - (a) la lista de Novedades: qué es, base (consentimiento explícito, casilla no premarcada, retirable en Mi cuenta → Preferencias de correo);
  - (b) la baja en un clic: enlace de la cabecera, pie de cada correo de lista, y que la baja actúa sin confirmación en el cliente de correo;
  - (c) la supresión tras rebote duro o queja: se guarda solo una huella HMAC de la dirección, que es **seudonimizada y no anónima** (la clave la controla Tipi);
  - (d) la retención: baja registrada 24 meses desde la última actualización (se conserva la fecha de consentimiento hasta entonces); supresiones 24 meses desde el último evento;
  - (e) el proveedor de Novedades (Resend, o el que decida T3624) y las transferencias (§12 línea 306 describe solo invitaciones y verificación);
  - (f) el webhook de eventos del proveedor (tipo de evento y huella; nada más).
- **ALTA, §12 línea 308 «Supresión»:** solo habla de invitaciones. Debe añadir la supresión de correos de lista y de rebotes.
- **MEDIA, exportación (§12 línea 305 y `src/application/use-cases/backup-use-cases.ts`):** la exportación no incluye `email_subscriptions` ni `notification_email_preferences`. Política dice que no incluye el consentimiento de IA, pero no dice nada de la lista. Neo decide: incluir el estado de Novedades en la exportación, o decir expresamente que no está incluido.
- **BAJA, línea 306 y siguientes:** cuando se active R5 debe indicarse que el mensaje lleva el correo y el usuario de la cuenta y el texto de la lista.

**Registro (`AuthPages.tsx:306-307`):**

- Texto de la casilla: «Quiero recibir las novedades de Tipi». Correcto.
- Pista: «Opcional. Te escribiremos desde tipi.pet. Puedes darte de baja cuando quieras desde cualquier correo o en Mi cuenta.» **BAJA:** «desde cualquier correo» solo será cierto cuando R5 emita correos con pie de baja. Hoy no se emite ningún correo de lista.

**Términos (`src/presentation/web/content/legal/terms-content.ts`):** no mencionan correos ni listas (sección 4 «Tu cuenta», sin referencias). **INFO:** Neo decide si la sección 4 remite a la Política para el correo de Novedades.

**Versión legal:** cualquier cambio del texto de la Política exige bump de versión de consentimiento (`src/domain/auth/terms-acceptance.ts:17`, `TERMS_VERSION`; regla de `claude/entorno-y-lecciones.md` sobre el aviso). Keymaker anotó la versión como pendiente al cierre de 023. No se toca aquí.

## Hallazgo de operación (condición 1)

- **H-R4-C (ALTA, operación, antes de desplegar):** la URL de `List-Unsubscribe` lleva el token en la consulta (`src/application/use-cases/email-lists.ts:74`, `oneClickUrl = …/api/email/unsubscribe?token=…`; la ruta lo lee de la consulta en `src/infrastructure/http/routes/email-lists.routes.ts:22-24`). El registro de solicitudes de Cloud Run guarda `httpRequest.requestUrl` **con la query**. `terraform/logging.tf` no tiene ninguna exclusión para `/api/email/unsubscribe` (la búsqueda de `unsubscribe` no devuelve nada). Los equivalentes para `/shared/` (`logging.tf:6-10`) y `/e/` (`logging.tf:78-82`) sí existen. El logger de la aplicación no lo registra (`cloud-logging.ts:166-167` usa `routeOptions.url`), pero eso no cubre el registro de la plataforma.
  - Condición: añadir la exclusión (`httpRequest.requestUrl =~ "/api/email/unsubscribe[?]"`) antes de desplegar, o pasar el token en el cuerpo para el one-click (lo que incumple RFC 8058). Asignar a T3774 y verificar en un despliegue de prueba que no aparece en `_Default`.
  - Mitigación ya presente: `Referrer-Policy: no-referrer` y `Cache-Control: no-store` (`email-lists.routes.ts:46-49`); la página `/baja-correo` lee el token del fragmento y lo borra de la URL (`UnsubscribePage.tsx:3, 99-103`) y exige «Confirmar baja» (protección frente a escáneres).

## Hallazgos adicionales

- **H-R4-A (MEDIA):** rotación de la clave de supresión (ver punto 3).
- **H-R4-B (MEDIA):** rotación de la versión de la clave de baja (ver punto 4).
- **BAJA-1:** `UnsubscribePage` (`UnsubscribePage.tsx`) y el POST de cabecera son correctos. No hay bug de privacidad en el cliente.
- **INFO-1:** la supresión y la baja son seudonimizadas, no anónimas. El texto de Política debe decir «huella» y no «dato anónimo».
- **INFO-2:** el consentimiento de Novedades no se audita (INV-023-013): la auditoría no guarda la bandera del registro. Correcto.
- **INFO-3:** `user_existence_trace` y la reserva de nombre de usuario no se ven afectados por R4.

## Decisiones pendientes de Neo

1. Alta atómica frente a best-effort (punto 1). Código actual: atómica.
2. Redacción de Política §9 (línea 233) y §12 (puntos a-f y línea 308). Ver punto 7.
3. Si la exportación incluye el estado de Novedades (punto 7).
4. Proveedor real para listas (T3624) y, con él, el texto de transferencias (§12).
5. Política de rotación de claves: implementar `_PREV` (H-R4-A y H-R4-B) o prohibir la rotación en el runbook.

## Estado en disco

- No se modificó código, contratos, `tasks.md`, `logos.json`, textos legales ni `src/`/`contracts/**`. Sin `[x]`, sin push.
- Este dictamen se registra en `claude/log-rama.md` y en `claude/registro-proceso-argos.md`.
