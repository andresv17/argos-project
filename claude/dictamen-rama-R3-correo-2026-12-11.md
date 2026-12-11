# Dictamen de privacidad y ciclo de datos: R3 correo de notificaciones (023, T3756)

- Fecha: 2026-12-11
- Autor: `/rama` (subagente), sobre el código y la Política de Privacidad en disco. Sin modificar código.
- Alcance: commits 6a6e690 (T3752), a77a609 (T3753), 5e45760 (T3754), 7af2234 (T3755). Referencias: D23-14, D23-20, D23-26, EDGE-023-026, REQ-INV23-018..020, INV-023-011, INV-023-013, data-model.md (`notification_email_preferences`, `notification_email_dispatch`).
- Nota de sección: la Política no tiene §8 para esto. La sección que describe el QR es la **§13** («Ficha QR de emergencia»); la de correo y IA es la **§12**.

## Veredicto: APROBADO CON CONDICIÓN

Cero CRIT y cero BLOQUEO. Los controles técnicos de R3 (defecto sin escritura masiva, verificación de correo, contenido mínimo, purga y cascada) están bien implementados. Lo que falta es de texto: la Política no describe el canal de correo de notificaciones y, en §13, contiene una afirmación que R3 hace falsa. Las condiciones C1 y C2 deben cerrarse antes de la activación del proveedor real (T3624) y antes de retirar el borrador (T3808). El código no tiene que cambiar para cumplirlas.

## Verificación por punto

**(1) Defecto `true` de QR_CONTACT_LEFT en cuentas existentes, sin escritura masiva, solo correo verificado o Google (H-R3-02): CONFORME**
- Valores por defecto en `src/domain/notifications/email-topics.ts:15-21`. Solo `QR_CONTACT_LEFT` vale `true`.
- Lectura sin escritura: `src/application/use-cases/notification-email-preferences.ts:35-40` (`viewOf`) solo lee; el `GET` (líneas 46-48) no escribe. Las migraciones 0070/0071 (PG) y 0074/0075 (SQLite) no contienen `INSERT` ni relleno (ver `…/postgres/migrations/0070_notification_email_preferences_023.sql:4-10`).
- Verificación: `src/application/use-cases/notification-email-dispatch.ts:50-51`. `primaryEmailTarget` (`notification-email-preferences.ts:24-31`) devuelve `VERIFIED` para correo de Google o correo local con `emailVerifiedAt`. Cualquier otro caso sale sin enviar. Google fija `emailVerifiedAt` al vincular (`src/application/use-cases/google-auth-use-cases.ts:404`).
- Observación (BAJA, B-1): el `PUT` acepta el interruptor sin correo verificado. Está documentado y la pantalla lo bloquea; el despachador es la barrera real.

**(2) Contenido de cada correo (QR_CONTACT_LEFT, QR_SCANNED, QR_AUTO_DEACTIVATED): CONFORME**
- Origen de los campos: `src/application/use-cases/qr-notifications.ts:93-101` (QR_CONTACT_LEFT) pasa solo `petName` y `occurredAt`. El contacto del lector (nombre, medio, nota, IP, token, hash) no entra en `emitNotifications`. El `dedupeKey` es el `contactId` (línea 100).
- Filtro del emisor: `notification-emitter.ts:100` pasa al candidato solo `petId`, `petName` y `occurredAt`. Lo que llega a la plantilla es lo que `validateNotificationDraft` ya aceptó.
- Plantillas: `src/domain/email/notification-templates.ts:13-15` define un catálogo cerrado de campos (`username`, `petName`, `petLink`, `occurredAt`). `requireFields` (líneas 54-58) falla cerrado ante cualquier campo fuera de la lista. No hay nombre, medio, nota, IP, token, hash ni microchip en ninguna plantilla.
- Enlace: `petLinkOf` (línea 47) apunta a `/?pet=<petId>`. Es el id interno de la mascota, no un token. Va a la ficha autenticada. Se valida que empiece por el origen de la app (línea 88).
- Saludo con `username` (línea 83, `Hola, ${username}.`): es dato de cuenta mínimo (el propio usuario lo eligió y el correo va a su dirección verificada). Aceptable. Nota: si el usuario eligió su nombre real como usuario, ese nombre sale a su propio correo. No es un tercero.
- `petName` en QR_SCANNED y QR_AUTO_DEACTIVATED: es dato de la mascota, no del lector ni del dueño. Aceptable.
- `occurredAt` en QR_SCANNED: hora del escaneo, sin identidad del lector. Aceptable.
- Asunto (líneas 81, 92, 102): no lleva nombre de mascota. Correcto.
- Pruebas: `tests/unit/email/t3755-correo-notificaciones-dominio-023.spec.ts:75-96` cubre el rechazo de campos del lector y el enlace fuera de origen.
- Observación (BAJA, B-2): el `petLink` lleva el id interno de la mascota. Es aceptable (la ruta exige sesión), pero conviene documentarlo como identificador interno.

**(3) Purga de `notification_email_dispatch` a 45 días por `sent_at`; cascada al borrar cuenta: CONFORME**
- Retención: `src/domain/notifications/email-topics.ts:47` (`EMAIL_DISPATCH_RETENTION_DAYS = 45`).
- Purga: `src/application/use-cases/maintenance-use-cases.ts:523-525` calcula `cutoff = now − 45 días` y borra por lotes con `sent_at <= cutoff`. Lote de 200 (línea 469), presupuesto de tiempo, sin identificadores en el error (`reportMaintenanceFailure`). Llamada en el mantenimiento diario: línea 774.
- Consultas: `postgres-notification-email-repository.ts:28-31` y `sqlite-notification-email-repository.ts:14,27-29`. Ambas filtran por `sent_at`.
- Cascada: FK `ON DELETE CASCADE` en las cuatro migraciones (PG 0070 línea 5, PG 0071 línea 5, SQLite 0074 línea 5, SQLite 0075 línea 5). SQLite tiene `foreign_keys = ON` (`sqlite-database.ts:141`). PG borra la cuenta con `DELETE FROM users WHERE id = $1` (`postgres-repositories.ts:246`). Al borrar la cuenta se van las dos tablas.
- Preferencias: no tienen purga propia. Se borran solo con la cuenta (cascada). Es correcto, porque son datos de configuración de la cuenta.
- Observación (BAJA, B-3): `sent_at` guarda el instante de la reserva, que se escribe antes del envío (`notification-email-dispatch.ts:62-64`). El nombre puede inducir a error. Documentarlo o renombrarlo en una migración futura.
- Observación (BAJA, B-4): el `dedupe_key` de QR_CONTACT_LEFT es el `contactId`. Ese id sigue en la tabla hasta 45 días después del envío, aunque el contacto se borre antes (por el dueño o por la purga de 45 días del contacto). No es dato del lector, pero sí un rastro de que hubo contacto. La política §13 dice «se borra». Recomendación: mencionarlo en §13 o alinear la purga con el borrado del contacto. Es la misma información que ya guarda la notificación in-app de 016, así que no añade exposición nueva.

**(4) Tabla de deduplicación sin contenido (solo `user_id`, `dedupe_key`, `sent_at`): CONFORME**
- Esquema: `…/postgres/migrations/0071_notification_email_dispatch_023.sql:4-9` y `…/sqlite/migrations/0075_notification_email_dispatch_023.sql:4-9`. Tres columnas: `user_id`, `dedupe_key` (1..200 caracteres) y `sent_at`. No hay correo, tipo, mascota ni contenido.
- Las claves de 016 (`dedupeKey` de `qr-notifications.ts:46,75`, `notification-sweep.ts`, `ownership-notifications.ts`) contienen ids y fechas, no contenido. Ejemplo: `QR_SCANNED:<petId>:<bucket>`.
- Reserva: `ON CONFLICT DO NOTHING` (`postgres-notification-email-repository.ts:25`, `sqlite-…:13,24-26`). Sin reintento.
- Riesgo de reenvío tras la purga: la clave de un envío que se purga a los 45 días no debería volver a emitirse. Las claves de 016 llevan fecha o id único (`care-notifications.ts:44`, `notification-sweep.ts:123,165`). No encontré un caso que reutilice la clave pasados 45 días.

**(5) El canal de correo sale aunque la categoría in-app esté apagada (H-R3-01): CONFORME en código; FALTA en Política**
- Código: `notification-emitter.ts:100` anota el candidato de correo ANTES de la comprobación de preferencia in-app (`optedOut`, línea 102). El despachador no mira la preferencia in-app (`notification-email-dispatch.ts:46-54`). Se comprueba el tema de correo, la cuenta, el correo verificado y el modo de envío.
- Lo que falta: ni la §12 ni la §13 de la Política dicen que el correo de notificaciones es independiente de los avisos in-app ni que se envía con la categoría in-app apagada. La pantalla sí lo dice (`NotificationEmailPreferences.tsx:14`: «Son correos adicionales a los avisos dentro de la app»), pero la Política es la declaración con efecto jurídico. Ver C2.
- El pie del correo (`notification-templates.ts:112-114`) explica el motivo («Recibes este correo porque tienes activado el tema…») y da la vía para apagarlo. Eso ayuda al usuario, pero no sustituye a la Política.

**(6) Base legal del correo de QR_CONTACT_LEFT frente a la Política: FALTA; hay una afirmación falsa**
- Afirmación falsa, §13, línea 327 (`src/presentation/web/content/legal/privacy-content.ts:327`): «No se envía por correo ni como notificación externa: el aviso que reciben es interno de Tipi y no lleva tus datos.» Con R3, el aviso de `QR_CONTACT_LEFT` sí sale por correo a titulares que tengan el tema activo (por defecto, activo). El dato del lector sigue sin salir, así que la frase es correcta solo en la mitad («tus datos»). La segunda mitad («el aviso… es interno») deja de ser cierta. Es C1.
- Base legal: la §12 de «Avisos de cuenta» (línea 312) dice «ejecutar el servicio y la seguridad de tu cuenta». Ese fundamento no cubre un aviso de actividad de la mascota. No hay texto para el canal de correo de notificaciones. Debe declararse la base (ejecución del servicio o interés legítimo, a decisión de Neo) para QR_CONTACT_LEFT y para los temas que se activen después. Ver C3.
- Activo por defecto en cuentas existentes (D23-26 (3)): el texto debe explicar que el tema viene activo, cómo apagarlo y que la baja es en un clic (R4). Hoy el enlace de baja no existe (`notification-templates.ts:50`), así que el pie remite a Mi cuenta. Ver C3.
- Proveedor: §12 línea 306 dice «el correo no lleva datos de mascotas» solo para invitaciones y verificación. Las notificaciones sí llevan nombre de mascota y enlace, y también pasan por Resend. Ningún párrafo de la Política lo dice. Ver C2.
- Supresión: `EmailSuppressionPort` no tiene implementación hasta R4 (T3761). Hasta entonces, una dirección con rebote duro puede recibir correos de notificación. Ver C4.
- Borrado: §12 línea 251 dice «La eliminación borra tu cuenta…». Las preferencias y las reservas caen por cascada, pero la lista no las menciona. Es B-5.

## Condiciones

- **C1 (ALTA), §13 línea 327:** corregir la frase «No se envía por correo ni como notificación externa…» para que describa el correo de `QR_CONTACT_LEFT` (aviso sin datos del lector, enlace a la ficha, pie de baja). Cerrar antes de T3624 y de retirar el borrador (T3808).
- **C2 (ALTA), §12:** añadir un párrafo «Correo de notificaciones de mascotas» que diga: (a) qué temas salen y con qué contenido (sin datos del lector, sin microchip, sin datos clínicos); (b) que es independiente de los avisos in-app y sale aunque la categoría in-app esté apagada (H-R3-01); (c) que el proveedor (Resend) recibe la dirección, el usuario, el nombre de la mascota y el enlace; (d) que las preferencias se guardan mientras exista la cuenta; (e) que las reservas de envío (solo identificador de la cuenta, clave de deduplicación y fecha) se borran a los 45 días; (f) que se borran al eliminar la cuenta. Cerrar antes de T3624.
- **C3 (MEDIA), base legal y default:** Neo debe decidir y documentar la base de QR_CONTACT_LEFT activo por defecto en cuentas existentes (D23-26 (3)). Recomiendo declararla en la §12 como ejecución del servicio o interés legítimo, con baja visible, y valorar si hace falta avisarla al usuario en su próximo acceso. Decisión de Neo (Nivel 2); no la tomo aquí.
- **C4 (MEDIA), supresión:** R4 (T3761) debe conectarse antes de activar el proveedor real, o documentar que hasta entonces las direcciones con rebote siguen recibiendo correo.

## Observaciones menores (no bloquean)

- **B-1** `PUT` acepta preferencia sin correo verificado; el despachador es la barrera. Documentado.
- **B-2** `petLink` lleva el id interno de la mascota; aceptable con sesión obligatoria.
- **B-3** `sent_at` es la hora de reserva, no de envío. Documentar o renombrar.
- **B-4** `dedupe_key` = `contactId` sobrevive hasta 45 días al borrado del contacto. Mencionar en §13 o alinear la purga.
- **B-5** §12 «Eliminar tu cuenta» no nombra las preferencias ni las reservas de correo (caen por cascada).

## Lo que queda conforme (resumen)

- Sin relleno masivo; defecto por lectura.
- Correo solo a correo verificado o de Google.
- Plantillas con campos cerrados, sin datos del lector, sin token, hash, microchip ni IP.
- Purga a 45 días por `sent_at`; cascada por FK en PG y SQLite.
- Reserva de envío con tres columnas, sin contenido.
- Preferencia in-app independiente del canal de correo (verificado en el código).

## Estado

Sin modificar código ni contratos. Sin `[x]`, sin push, sin tocar `logos.json`, `src/` ni `contracts/**`. Commit local solo de este archivo. Las condiciones C1-C4 quedan para Neo y para `/keymaker` (texto de Política, con firma de Neo en T3808).
