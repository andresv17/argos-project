# Dictamen de revalidación 2: textos de Política tras R3 (023, hallazgos 1, 2 y 4)

- Fecha: 2026-12-11
- Autor: `/rama` (subagente), sobre el código y la Política en disco. Sin modificar código ni contratos.
- Commit revisado: 886ce71 («docs(023): correccion de textos de Politica tras revalidacion de rama»).
- Dictamen de referencia: `claude/dictamen-rama-R3-textos-revalidacion-2026-12-11.md` (hallazgos 1, 2 y 4).
- Archivos revisados: `src/presentation/web/content/legal/privacy-content.ts` (en 886ce71), `src/domain/notifications/email-topics.ts`, `src/application/use-cases/notification-email-dispatch.ts`, entrada de 886ce71 en `claude/log-keymaker.md`.
- Fuera de alcance (no revalidado): la frase «Base: ejecutar el servicio, con tu activación.» (línea 315), pendiente de la decisión C3 de Neo.

## Veredicto: APROBADO CON CONDICIÓN (solo C3)

Cero CRIT, cero ALTA, cero MEDIA. Los tres hallazgos de texto quedan cerrados: las frases falsas de R3 ya no están y los textos nuevos son verdaderos con el defecto actual `QR_CONTACT_LEFT: true`. La única condición abierta es C3: la frase «Base: ... con tu activación» de la línea 315 sigue en el archivo y su redacción depende de la decisión de Neo sobre la base legal y el defecto. Esa condición no bloquea los hallazgos 1, 2 y 4.

## Verificación por hallazgo

**Hallazgo 1. §13 («Para qué», Ficha QR): CONFORME**
- `privacy-content.ts:328` en 886ce71: «Te avisamos por correo, aparte de las notificaciones de la app. Puedes ver y cambiar qué correos recibes en Mi cuenta → Preferencias de correo, donde también puedes desactivarlos cuando quieras.»
- «solo si lo activas» ya no aparece en el archivo. Verificado con `git show 886ce71:...`.
- Verdadero con el defecto `true`: `src/domain/notifications/email-topics.ts:16` (`QR_CONTACT_LEFT: true`) y `notification-email-dispatch.ts:47` (`effectiveEmailTopics`, fila ausente = defecto). Un aviso de contacto se envía si el tema está activo, la cuenta está ACTIVE (`:49`), el correo principal está verificado o es de Google (`:50-51`) y el modo es `ALL` (`:52`). El texto afirma que el aviso existe y que se puede gestionar o apagar en Mi cuenta, y eso es cierto.
- Observación BAJA (no bloquea, sin cambio obligatorio): el párrafo no dice que el aviso viene activo por defecto ni que exige correo verificado y modo `ALL`. No es falso, pero la sugerencia de C1 del dictamen previo pedía esa precisión. Si Neo quiere cerrar C1 del todo, puede añadirse en la misma frase.

**Hallazgo 2. §12 («Correo de notificaciones de mascotas», línea 315): CONFORME**
- `privacy-content.ts:315` en 886ce71: «si un tema está activo en Mi cuenta → Preferencias de correo (puedes activarlo o desactivarlo cuando quieras)». Ya no dice «si activas un tema».
- La frase describe el estado del tema y no supone que el usuario lo haya activado, así que admite el defecto `true` del tema de contactos QR (`email-topics.ts:16`).
- Observación BAJA (no bloquea): la frase no nombra qué tema viene activo por defecto. Es neutra y verdadera; si se quiere precisión, bastaría con «el de contactos dejados en tu ficha QR viene activo por defecto».

**Hallazgo 4. Registro de envío (línea 315): CONFORME**
- Texto de 886ce71: «Al preparar un envío guarda solo un registro mínimo (el identificador de tu cuenta, una clave para no repetir el aviso y la fecha de preparación) que se borra a los 45 días, o antes si eliminas tu cuenta; no guarda el cuerpo del mensaje.»
- Código: `notification-email-dispatch.ts:62-63` fija `now` y reserva con `reserveDispatch(...)` antes de `email.sender.send(...)` (`:64`). La reserva queda aunque el envío falle, así que «al preparar un envío» y «la fecha de preparación» describen bien el momento real.
- Retención de 45 días: `email-topics.ts:47` (`EMAIL_DISPATCH_RETENTION_DAYS = 45`), purga por `sent_at` (ya revisada en el dictamen previo, `maintenance-use-cases.ts:523-525`).
- Sin cuerpo del mensaje: se reserva la clave, no el contenido. Conforme.
- La entrada de 886ce71 en `claude/log-keymaker.md` describe el mismo cambio y su alcance. Coherente con el diff.

## Pendiente (no es hallazgo nuevo)

- Línea 315, «Base: ejecutar el servicio, con tu activación.»: queda como está hasta la decisión C3 de Neo (Nivel 2). Con el defecto `true` de `QR_CONTACT_LEFT`, «con tu activación» no se sostiene para ese tema. Cuando Neo decida, la frase se reescribe según la opción elegida: mantener `true` con base declarada, o cambiar el defecto en `email-topics.ts` (cambio de código que exigiría nueva revalidación de `/rama`).

## Otros puntos vigentes (sin cambio de este dictamen)

- B-4 del dictamen previo (BAJA): `dedupe_key` de `QR_CONTACT_LEFT` es el `contactId`, que dura hasta 45 días tras el envío aunque el contacto se borre antes; §13 dice «se borra». Sigue sin decidir.
- C4 (promesa de supresión de rebotes): sigue pendiente de R4 (T3761), como corresponde.

## Estado

Sin modificar código, contratos ni `logos.json`. Sin `[x]`, sin push. Commit local solo de este archivo.
