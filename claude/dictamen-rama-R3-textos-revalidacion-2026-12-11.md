# Dictamen de revalidación: textos de Política tras R3 (023, C1 y C2)

- Fecha: 2026-12-11
- Autor: `/rama` (subagente), sobre el código y la Política en disco. Sin modificar código ni contratos.
- Commit revisado: 8743801 (HEAD al inicio de la revisión; `src/` limpio).
- Archivo revisado: `src/presentation/web/content/legal/privacy-content.ts`.
- Referencias: dictamen previo `claude/dictamen-rama-R3-correo-2026-12-11.md` (536b9e6), condiciones C1..C4; directiva 264 de Neo; D23-26, REQ-INV23-018..020, INV-023-011, INV-023-013, EDGE-023-026.

## Veredicto: BLOQUEADO

Cero CRIT. Un bloqueo de texto (ALTA, dos sitios): la Política dice que el correo de `QR_CONTACT_LEFT` es «solo si lo activas» y que los temas se activan por el usuario. El código hace que ese tema venga **activo por defecto** (`true`) en cuentas sin fila guardada. La frase es falsa frente al código de R3. El cambio es solo de texto, no de código. Hasta corregirlo, C1 y C2 no están cerradas.

## Verificación por punto

**C1. §13 («Ficha QR de emergencia»): CONFORME en la retirada, BLOQUEADA en el texto nuevo**
- La frase «No se envía por correo ni como notificación externa» ya no aparece en el archivo. Retirada correcta.
- Texto nuevo, línea 328: «Te avisamos por correo, aparte de las notificaciones de la app, **solo si lo activas** en Mi cuenta → Preferencias de correo.»
  - Falso en el defecto actual. `src/domain/notifications/email-topics.ts:16` fija `QR_CONTACT_LEFT: true`. `src/application/use-cases/notification-email-dispatch.ts:47` decide con `effectiveEmailTopics`, así que sin fila el tema está encendido. Con correo verificado, la cuenta recibe el aviso sin haber hecho nada.
  - Lo que sí es cierto: el envío exige tema activo (`dispatch:47`), cuenta ACTIVE (`:49`), correo principal verificado o de Google (`:51`) y modo `ALL` (`:52`). El texto no menciona la verificación del correo ni el modo, aunque no es obligatorio en §13.
  - Lo que falta frente a la condición C1 del dictamen previo: describir el enlace a la ficha y el pie con la vía de baja. El texto dice solo que avisa por correo.
- Corrección sugerida (solo texto): «Te avisamos por correo, aparte de las notificaciones de la app, a tu correo principal verificado. Este aviso viene activo por defecto; puedes apagarlo en Mi cuenta → Preferencias de correo, y el correo lleva un enlace a la ficha de tu mascota.»

**C2. §12, párrafo «Correo de notificaciones de mascotas» (línea 315): CONFORME en el fondo, BLOQUEADO en dos frases**
Puntos de la condición C2 contrastados una a una:
- (a) Temas y contenido sin datos del lector: CONFORME. El contenido sale de `notification-templates.ts:79-109` (campos cerrados `username`, `petName`, `petLink`, `occurredAt`). No hay microchip ni datos clínicos en las tres plantillas actuales.
  - Observación para R5: «no lleva datos clínicos» es una promesa de futuro. Los temas `HEALTH_REMINDERS` (vacuna y desparasitación, `email-topics.ts:28`) aún no tienen plantilla (T3767). Hay que revisar esta frase cuando R5 entre.
- (b) Independiente de la app y sale con la categoría in-app apagada: CONFORME. `notification-emitter.ts:100` anota el candidato antes de la preferencia in-app (`optedOut`, línea 102). `notification-email-dispatch.ts:46-54` no mira la preferencia in-app.
- (c) Proveedor Resend con dirección, usuario, nombre de mascota y enlace: CONFORME. Lo confirma `notification-email-dispatch.ts:53,57-60` y `notification-templates.ts:86`.
- (d) Preferencias mientras exista la cuenta y borrado con ella: CONFORME (cascada FK, según el dictamen previo, punto 3).
- (e) Registro de envío: solo identificador de cuenta, clave y fecha, 45 días: CONFORME. `email-topics.ts:47` (45 días), `maintenance-use-cases.ts:523-525` (purga por `sent_at`), tres columnas en `0071`/`0075`.
  - BAJA: «De cada envío» es inexacto en un caso. La reserva se escribe antes del envío (`dispatch:62-64`) y queda aunque el envío falle. Y «la fecha» es la hora de reserva (dictamen previo B-3).
- (f) Sin cuerpo del mensaje: CONFORME. Solo se guarda la reserva; el cuerpo no se persiste.
- (g) Sin promesa de supresión de rebotes (C4): CONFORME. §12 no menciona rebotes ni supresión para correos de notificación. La única «Supresión» (línea 308) trata de invitaciones al borrar la cuenta. C4 sigue pendiente de R4 (T3761), como debe.

Dos frases del mismo párrafo son falsas o prejuzgan la base:
- **ALTA, línea 315, «si activas un tema en Mi cuenta → Preferencias de correo»**: sugiere que todos los temas requieren activación. Falso para `QR_CONTACT_LEFT`, que viene activo (`email-topics.ts:16`). Corregir: «Los temas vienen apagados salvo el de contactos dejados en tu ficha QR, que viene activo.»
- **ALTA, línea 315, «Base: ejecutar el servicio, con tu activación.»**: «con tu activación» no se sostiene con el defecto `true`. Y la base es decisión de Neo (C3): el texto la fija sin que Neo la haya tomado. Corregir: «Base: pendiente de decisión de Neo (C3); para el tema de la ficha QR no se basa en tu activación, porque viene activo por defecto.»

**Base legal y coherencia con C3 (decisión de Neo, Nivel 2): ANOTADO, no decidido aquí**
- C3 deja a Neo elegir la base de `QR_CONTACT_LEFT` y si el defecto `true` se mantiene (D23-26 (3)).
- Si Neo mantiene el defecto `true`: el texto debe decir que viene activo y declarar la base (ejecución del servicio o interés legítimo). Es lo que pide la corrección anterior.
- Si Neo cambia el defecto a `false` en código: entonces «solo si lo activas» sería verdadero en §13 y §12, pero hace falta un cambio en `src/domain/notifications/email-topics.ts` y una nueva revalidación. Esa decisión la toma Neo; `/rama` no toca `src/`.
- En cualquier caso, la frase «con tu activación» de §12 y «solo si lo activas» de §13 no pueden quedar como están.

**Otros puntos**
- Aviso de borrador (línea 309): cuenta cinco puntos, incluido «correo de notificaciones de mascotas». Coherente con el párrafo de la línea 315.
- Pruebas pineadas: `tests/unit/t3519-terminos-fecha-nacimiento-023.spec.ts` y `tests/fixtures/legal-013/privacy-baseline.html` se actualizaron en 8743801. No recalculé el hash en esta revisión; el gate de texto debe repetirse tras la corrección.
- BAJA, B-4 del dictamen previo (sin cambio): el `dedupe_key` de `QR_CONTACT_LEFT` es el `contactId`, que sobrevive hasta 45 días tras el envío aunque el contacto se borre antes. §13 dice «se borra». Sigue pendiente de decisión.

## Condiciones para pasar a APROBADO

1. **Línea 328 (§13):** reemplazar «solo si lo activas» por la frase con defecto activo, verificación del correo y vía de baja (texto sugerido en C1).
2. **Línea 315 (§12):** corregir «si activas un tema» para reflejar que el tema de la ficha QR viene activo.
3. **Línea 315 (§12):** quitar «con tu activación» y dejar la base marcada como pendiente de la decisión de Neo (C3).
4. Tras corregir, repetir el gate de texto (fixture y hash en `t3519`) y mandar a `/rama` de nuevo solo esas dos frases. No hace falta una ronda completa de `/oracle`.

Ninguna de estas correcciones necesita cambio de código ni de contrato.

## Lo que queda conforme

- §13: la frase falsa de R3 retirada; el envío exige tema activo, correo verificado y modo `ALL` (en código).
- §12: canal independiente de la app; Resend con dirección, usuario, mascota y enlace; preferencias mientras viva la cuenta; registro de envío de 45 días con tres datos; sin cuerpo; sin promesa de supresión.

## Estado

Sin modificar código ni contratos. Sin `[x]`, sin push, sin tocar `logos.json`, `src/` ni `contracts/**`. Commit local solo de este archivo. Las condiciones 1-3 quedan para `/keymaker` (texto de Política, firma y decisión de base de Neo).
