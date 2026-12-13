# Dictamen de cierre de R5 (feature 023): revalidación corta de C-1 y verificación de correos de R5

- Fecha: 2026-12-11
- Autor: `/rama` (subagente), solo lectura. Sin modificar código, textos, contratos, `tasks.md`, `logos.json` ni `src/` / `contracts/**`. Sin `[x]`, sin push.
- Referencias: `claude/dictamen-rama-R3-correo-2026-12-11.md` (C-1, C-2), `claude/dictamen-rama-R4-textos-revalidacion3-2026-12-11.md` (C-1, C-2, C-3), `claude/log-keymaker.md` (directiva 273, commit 42769e5).
- Commits revisados: 737ae70 (bitácora), 42769e5 (C-1 Política §12), cbcc256 y 3cf297d (R5).

## Veredicto: APROBADO CON CONDICIÓN

- **C-1 (R4): CERRADO.** El texto de §12 ya dice que la queja o el rebote duro bloquean también los avisos de mascotas por correo, sin afectar a restablecer clave ni verificación. El código coincide.
- **C-2 (R4, emisor de R5): CONFORME.** El aviso de Novedades consulta `MARKETING` (`novedades-notice.ts:115`), igual que el despachador de notificaciones.
- **Condición abierta (C-3 de R4, bump de versión legal):** `src/domain/legal/legal-documents.ts:25` y `:33` siguen en `0.2.0`. El cambio de §12 de 42769e5 (y de 66c1a86) exige el bump antes del `test:gate` final y del PR (CLAUDE.md §7.5). No bloquea este dictamen, pero queda como condición de cierre.

## Verificación por punto

### (1) Queja o rebote duro bloquean avisos de mascotas por correo; el texto no afecta a clave ni verificación: CONFORME

- El despachador usa `MARKETING` en `src/application/use-cases/notification-email-dispatch.ts:69` (no en :57 como indicaba la brief; :57 es `primaryEmailTarget`). Para cada candidato, la supresión va después de la comprobación de tema, cuenta, correo verificado y modo `ALL`, y antes de la reserva (:69 → :84).
- `MARKETING` no es `hardOnly` (`src/application/use-cases/email-lists.ts:61-67`), así que bloquea `HARD_BOUNCE` y `COMPLAINT`. El ámbito `ALL` solo bloquea `HARD_BOUNCE`.
- Restablecer clave y verificación usan `ALL`: `src/application/use-cases/transactional-email.ts:64` (cola transaccional, incluido el reset) y `src/application/use-cases/email-verification-use-cases.ts:79`. Una queja no los bloquea. El texto es correcto en ambos puntos.
- Texto: `src/presentation/web/content/legal/privacy-content.ts:315`. Dice «Si tu dirección rebota de forma definitiva (rebote duro) o marcas un correo como spam (queja), Tipi deja de escribirte estos avisos de mascotas por correo (la misma supresión que aplica a la lista de Novedades); no afecta a restablecer clave ni verificación.» Coincide con el código.
- Los cinco puntos de contenido que pidió C-2 de R3 (a)..(f) siguen presentes en :315. El texto nombra el proveedor, la retención de 45 días y el borrado con la cuenta.

### (2) Envío manual de Novedades: subscribed=1 con consent_at, cuenta ACTIVE, correo principal verificado y supresión MARKETING: CONFORME

Archivo: `src/application/use-cases/novedades-notice.ts`.
- Solo `SUPER_ADMIN` (`:62`) y modo `ALL` al inicio (`:67-68`).
- Página de suscritos: `listSubscribed('NOVEDADES', …)` (`:79`). El SQL exige `subscribed = 1 AND consent_at <> ''`: `src/infrastructure/persistence/postgres/postgres-email-lists-repository.ts:26`; `sqlite-email-lists-repository.ts:15`.
- Comprobación por destinatario en `deliver` (`:106-113`): suscripción activa (`:107`), cuenta `ACTIVE` (`:109`), correo principal `VERIFIED` (`:110-111`).
- Supresión con `MARKETING` (`:115`).
- Nota BAJA (N-1, no bloquea): `deliver` relee `subscribed` con `get` (`postgres-email-lists-repository.ts:13`, que no mira `consent_at`). La exigencia de `consent_at` se aplica solo en la consulta de la página. La aplicación siempre escribe `consent_at` al suscribir (`:18`), así que no hay caso real que falle. Se puede endurecer en una revisión futura.
- Nota INFO (N-2): el modo `ALL` se comprueba una sola vez al inicio (`:67-68`), no por destinatario. Un cambio a `PAUSED` a mitad de un envío no detiene el resto. El tope y la reserva limitan el daño; se anota para el registro de operación.

### (3) Envío de Novedades: cabecera RFC 8058 y pie de baja: CONFORME

- Enlace: `email.unsubscribe?.linkForList?.(userId, 'NOVEDADES')` (`novedades-notice.ts:116`), implementado en `src/application/use-cases/email-lists.ts:81`.
- Cabeceras: `listUnsubscribeHeaders` (`src/domain/email/list-email-footer.ts:19-21`) devuelve `List-Unsubscribe: <https…>` y `List-Unsubscribe-Post: List-Unsubscribe=One-Click`. Solo acepta `https://` sin espacios.
- Sin cabecera válida el correo no sale: `novedades-notice.ts:118` (con `requireUnsubscribe`). La composición de producción fija `requireUnsubscribe: true` (`src/infrastructure/http/server.ts:273`).
- Barrera en el adaptador: `src/infrastructure/adapters/resend-email-sender.adapter.ts:36` lanza `MISSING_UNSUBSCRIBE` para las categorías `NOTIFICATION` y `LIST` sin cabeceras. Línea :42 envía las cabeceras a Resend.
- Pie: `buildNewsPublishedEmail` (`src/domain/email/news-template.ts:42`) usa `buildListFooter` (`list-email-footer.ts:9-15`), con «Darte de baja» y enlace a `/baja-correo`.
- Nota INFO (N-3): si `links` es nulo, el pie cae a `…/baja-correo` sin token (`novedades-notice.ts:119`). Con `requireUnsubscribe: true` nunca sale ese caso, porque el envío se corta antes (`:118`). Solo es visible si alguien arranca sin esa bandera.

### (4) Recordatorios de R5 sin datos clínicos, microchip ni contraparte: CONFORME

- Catálogo cerrado: `src/domain/email/notification-templates.ts:13-25`. Los campos son `username`, `petName`, `occurredAt`, `petLink`, `inviteKind` o `appLink`. No hay microchip, datos clínicos, contraparte, invitador ni hogar.
- El despachador rellena solo esas claves (`src/application/use-cases/notification-email-dispatch.ts:70-77`). `actorLabel`, `careLinkId`, `id` y `token` no llegan nunca a la plantilla. Además, `requireFields` (`notification-templates.ts:103-107`) rechaza cualquier campo fuera del catálogo.
- El emisor pasa al candidato solo `petName`, `occurredAt` y `careLinkId` (`src/application/use-cases/notification-emitter.ts:102`). El `actorLabel` de `care-notifications.ts:45,64,82` y de `ownership-notifications.ts` no entra en el correo.
- Textos de recordatorio: `VACCINE_DUE_SOON` y `DEWORMING_DUE_SOON` (`notification-templates.ts:188-197`) dicen «A ${petName} le toca un control de salud pronto, el <día>». Es un aviso genérico, sin dato clínico ni resultado. `CARE_ROUTINE_OVERDUE` y `CARE_LINK_EXPIRING` tampoco llevan contraparte.
- ACTION_REQUIRED: `INVITE_EXISTING_USER` (:159-172) usa texto fijo y `appLink` a Solicitudes. `CHIP_CLAIM_RECEIVED`, `DISPUTE_OPENED` y `DISPUTE_RESOLVED` (:173-185) usan `petName` y `appLink`, sin microchip ni identidad de la otra parte. El `petName` de la disputa es el de la mascota, no el de la contraparte.
- Nota INFO (N-4): el texto de vacuna y desparasitación dice «control de salud» y da fecha. Revela que hay un recordatorio sanitario de esa mascota, pero no dato clínico. La Política §12 dice «no lleva datos clínicos», y eso es verdadero. Si Neo quiere ser más estricto, puede generalizar la frase a «un recordatorio de tu mascota».

## Hallazgos y archivo:línea

| ID | Sev. | Archivo:línea | Hallazgo | Acción |
|---|---|---|---|---|
| C-1 (R4) | cerrado | `privacy-content.ts:315` | Texto de queja o rebote duro para avisos de mascotas: conforme con `notification-email-dispatch.ts:69` | Ninguna |
| C-2 (R4) | cerrado | `novedades-notice.ts:115` | Emisor de Novedades usa `MARKETING` | Ninguna |
| C-3 (R4) | abierta | `src/domain/legal/legal-documents.ts:25`, `:33` | Versión legal sigue en `0.2.0` | Bump antes del `test:gate` final y del PR (keymaker) |
| N-1 | BAJA | `novedades-notice.ts:107`; `postgres-email-lists-repository.ts:13` | `deliver` no relee `consent_at` (solo la página) | Endurecer en revisión futura |
| N-2 | INFO | `novedades-notice.ts:67-68` | Modo de envío comprobado solo al inicio | Anotar para operación |
| N-3 | INFO | `novedades-notice.ts:119` | Pie de respaldo sin token si `requireUnsubscribe` no está activo | Ninguna mientras `server.ts:273` lo fije |
| N-4 | INFO | `notification-templates.ts:188-197` | Recordatorio de vacuna con «control de salud» | Opcional: frase más genérica |

## Condiciones

- **C-3 (cierre):** subir `legal-documents.ts` (`terms` y `privacy`) a la versión que corresponda antes del `test:gate` final y del PR (CLAUDE.md §7.5), y actualizar la fixture y el sha de t3519 si cambia el texto. Lo ejecuta keymaker.

## Lo que queda conforme (resumen)

- C-1 de R4 cerrado en el texto y en el código.
- Novedades exige suscripción con `consent_at`, cuenta `ACTIVE`, correo principal verificado y supresión `MARKETING`.
- Novedades y notificaciones salen con `List-Unsubscribe` y `List-Unsubscribe-Post` RFC 8058 y con pie de baja. El adaptador y la composición lo fuerzan.
- Los recordatorios y los avisos de R5 no llevan microchip, datos clínicos, contraparte ni datos del lector: el catálogo cerrado y el despachador lo garantizan en estructura.

## Estado

Sin modificar código, textos, contratos ni `tasks.md`. Sin `[x]`, sin push, sin `logos.json`. Commit local solo de este archivo.
