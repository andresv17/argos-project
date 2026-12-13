# Dictamen de revalidación de textos legales: Política §9 y §12 (lista de Novedades, 023, commit 0ffb779)

- Fecha: 2026-12-11
- Autor: `/rama` (subagente), solo lectura. Sin editar textos, código, contratos, `tasks.md`, `logos.json` ni `src/` / `contracts/**`. Sin `[x]`, sin push.
- Referencias: `claude/dictamen-rama-R4-2026-12-11.md` (condiciones §9 línea 233, §12 y retención de 730 días), `claude/registro-proceso-argos.md`, `claude/log-keymaker.md` (entrada directiva 270, commit 0ffb779).
- Texto revisado: `src/presentation/web/content/legal/privacy-content.ts` en 0ffb779 (diff contra 0ffb779~1: solo §9 línea 233 y §12 líneas 310 y 316).

## Veredicto: BLOQUEADO

Motivo: tres afirmaciones de §12 «Lista de Novedades» no coinciden con el código (dos de ellas son promesas de retención o de supresión que el usuario lee como garantía). El punto (1) de §9 es conforme. El aviso BORRADOR y su retirada en T3808 tienen un hueco de trazabilidad (punto 4). Ninguna corrección requiere tocar código; los textos son de Neo.

## Verificación por punto

### (1) §9 línea 233: CONFORME

- Antes: «no enviamos correos de marketing ni boletines». Ahora: «Existe una lista opcional de Novedades: solo recibe sus correos quien la activa al registrarse o en Mi cuenta, y puedes darte de baja con un clic.» (`privacy-content.ts:233`).
- La frase ya no es falsa: la casilla existe (`src/presentation/web/pages/AuthPages.tsx:375`, `useState(false)`, sin premarcar; `:470` la renderiza) y la lista solo recibe a quien se suscribe (`email-lists.ts` `PutEmailSubscriptionsUseCase`).
- Observación BAJA: «puedes darte de baja con un clic» es cierto para el enlace de cabecera (`email-lists.ts:84`, `oneClickUrl`), pero la página `/baja-correo` exige «Confirmar baja» (dictamen R4). Aceptable; Neo puede decidir si lo dice.
- Observación INFO: hoy ningún proceso envía a NOVEDADES (no hay emisor hasta R5/T3768). El texto es prospectivo y correcto como diseño.

### (2) §12 «Lista de Novedades» (`privacy-content.ts:316`): NO CONFORME en tres puntos

| Afirmación del texto | Código | Veredicto |
|---|---|---|
| Casilla sin premarcar | `AuthPages.tsx:375` (`useState(false)`), `:408` solo envía `newsletterOptIn: true` si se marca | CONFORME |
| Baja con enlace y cabecera en un clic; también desde Mi cuenta | `email-lists.ts:84` (`pageUrl` y `oneClickUrl`); `requireUnsubscribe` en el adaptador Resend (dictamen R4). Baja desde Mi cuenta: «Preferencias de correo», grupo «Lista de correo» (dictamen R4) | CONFORME (la cabecera solo se exige al enviar; hoy no hay envíos) |
| Supresión tras rebote duro, **no tras queja** | `email-lists.ts:6` y `:61-64`: el scope `'MARKETING'` (listas y notificaciones) bloquea **rebote duro y queja**; `'ALL'` (transaccionales) solo el rebote duro. El esquema admite `reason` `COMPLAINT` (SQLite `0077:7`) y el webhook guarda ambos (dictamen R4, `email-lists.ts:162`) | **NO CONFORME** (ver H-1) |
| Huella HMAC, sin dirección | `0077` (SQLite) y `0073` (PG): solo `email_hash` (64 hex) y `hash_version`; clave propia | CONFORME |
| Retención 730 días desde último evento o consentimiento | Supresiones: `purgeBefore` por `MAX(created_at)` por dirección, corte 730 días (`postgres-email-lists-repository.ts:43`, SQLite `:34`). Suscripciones: solo se borran las bajas (`subscribed = 0`, `updated_at <= corte`; `postgres-email-lists-repository.ts:26`, SQLite `:15`) | **NO CONFORME** para suscripciones activas (ver H-2) |
| Resend y base de consentimiento | Resend (`notification-email`/adaptador); «Base: tu consentimiento» coincide con el alta (`auth-use-cases.ts:188`, `consent_at`) | CONFORME |

**H-1 (ALTA, texto, Neo):** `privacy-content.ts:316`, frase «Si la dirección rebota de forma definitiva (rebote duro), Tipi la suprime y deja de escribirle; una queja del destinatario no bloquea el restablecimiento de clave ni la verificación del correo.»
- Lo que dice el código: una queja también suprime la dirección para la lista de Novedades (`'MARKETING'` incluye `COMPLAINT`, `email-lists.ts:6`, `:61-64`). Lo que no bloquea la queja es el correo transaccional (`'ALL'`), y eso sí es cierto.
- Como está redactado, el lector entiende que una queja no detiene la lista. Es falso.
- Corrección sugerida para Neo: «Si la dirección rebota de forma definitiva, Tipi la suprime y no vuelve a escribirle. Una queja del destinatario también detiene la lista de Novedades; no bloquea el restablecimiento de clave ni la verificación del correo.» Si Neo prefiere el comportamiento del dictamen de R4 («no tras queja»), el cambio es de código (`email-lists.ts:6` y `:61-64`) y no de texto; hasta que se decida, el texto debe describir lo que hace el código.

**H-2 (ALTA, texto o código, decisión de Neo):** `privacy-content.ts:316`, «Tipi conserva la prueba de tu suscripción o baja y los eventos de entrega 730 días desde el último evento o consentimiento, y luego los borra, o antes si eliminas tu cuenta.»
- Suscripciones activas: `purgeUnsubscribedBefore` solo borra `subscribed = 0` (`postgres-email-lists-repository.ts:26`; `sqlite-email-lists-repository.ts:15`; `maintenance-use-cases.ts:541-557`). Una fila activa con `consent_at` de hace más de 730 días **no se borra** mientras la cuenta exista. El texto promete que se borra a los 730 días desde el consentimiento. No se cumple para quien sigue suscrito.
- Opciones: (a) el texto dice «la prueba de tu baja se borra a los 730 días; mientras estés suscrito, la prueba de tu consentimiento se conserva mientras tengas cuenta»; o (b) el código purga también las filas activas por `consent_at` (cambio de código, con decisión de Neo y revalidación de rama).

**H-3 (ALTA, texto, Neo): «o antes si eliminas tu cuenta» es falso para las supresiones y los eventos de entrega.**
- Borrar la cuenta borra `email_subscriptions` por cascada (`0072:5` PG y `0076:5` SQLite, `ON DELETE CASCADE`). Eso sí es cierto.
- `email_suppressions` **no tiene FK a users**: `0077` (SQLite, líneas 2-3) lo dice expresamente: «Sin FK a users: se suprime la direccion aunque no haya cuenta». Sus columnas son `provider_event_id`, `email_hash`, `hash_version`, `reason`, `created_at` (`0077:4-8`). No hay ninguna vía en el borrado de cuenta que las toque (búsqueda de `DELETE` sobre `email_suppressions`: solo la purga por antigüedad en `sqlite-email-lists-repository.ts:34` y `postgres-email-lists-repository.ts:43`).
- Los eventos de entrega que Tipi guarda son esas mismas filas (el webhook solo persiste HARD_BOUNCE y COMPLAINT, dictamen R4). Por tanto, eliminar la cuenta **no** los borra antes de los 730 días desde el último evento.
- Esto es una excepción a la frase de retención, no un fallo de código: la supresión debe sobrevivir al borrado de la cuenta para no volver a escribir a esa dirección. Lo que hay que corregir es el texto: «Las supresiones (huella del correo) no se vinculan a tu cuenta y no se borran al eliminarla; se conservan 730 días desde el último evento.»

### (3) Verificación del borrado de cuenta: CONFIRMADA CON EXCEPCIÓN

- `email_subscriptions` (0072 PG, 0076 SQLite): FK `user_id REFERENCES users (id) ON DELETE CASCADE`. SQLite con `foreign_keys = ON` (dictamen R4, `sqlite-database.ts:141`). Borrado físico de la cuenta: `DELETE FROM users` (dictamen R4, `postgres-repositories.ts:247`, `sqlite-repositories.ts:313`). **Las filas de suscripción se borran de verdad.**
- `email_suppressions` y los eventos de entrega: **no se borran** al eliminar la cuenta (sin FK, sin búsqueda por usuario). Excepción: H-3.
- Resultado: «o antes si eliminas tu cuenta» solo es cierto para la suscripción. Hallazgo H-3 (ALTA, texto).

### (4) Aviso BORRADOR (`privacy-content.ts:309-310`): PARCIALMENTE CONFORME

- Conteo: tras el aviso hay seis puntos: restablecimiento de clave (311), avisos de cuenta (312), resumen a administradores (313), plazo de los enlaces (314), correo de notificaciones de mascotas (315) y lista de Novedades (316). El texto «Los seis puntos siguientes» es correcto.
- **H-4 (MEDIA, código de comentario, BAJA):** el comentario de la línea 309 todavía dice «los cinco puntos siguientes». Es comentario de fuente, no texto visible; corregir al mismo tiempo que el texto.
- **H-5 (MEDIA, trazabilidad, Neo):** el aviso se retira «en la tarea T3808, antes de activar el proveedor real (T3624)». Pero `specs/023-invitaciones-carne-novedades-pulido/tasks.md:73` (T3808) describe una validación HUM del texto final («Neo valida el texto final de Términos y Política… Prueba local: git diff… muestra solo los cambios de T3519 y T3807»). No dice que T3808 retire el aviso. Además, T3624 (`tasks.md:168`) depende solo de T3623: **no depende de T3808**, así que nada obliga a retirar el aviso antes de activar el proveedor. Hace falta que T3808 incluya explícitamente «retirar el aviso BORRADOR de §12» y que T3624 declare Dep: T3808 (o un criterio equivalente). No se edita `tasks.md` (potestad de Neo).

### (5) Versión legal: PENDIENTE (condición de cierre)

- El texto cambió en 0ffb779 y `TERMS_VERSION` (`src/domain/auth/terms-acceptance.ts:17`) sigue igual. `claude/entorno-y-lecciones.md` exige bump de versión cuando cambia el aviso. Keymaker lo dejó pendiente para el cierre de 023 (log-keymaker, directiva 270). MEDIA, condición antes del cierre de 023 y del test:gate final (CLAUDE.md §7.5). No bloquea la revalidación de texto, pero sí el registro en producción.

## Resumen de hallazgos (archivo:línea)

| ID | Sev. | Dónde | Hallazgo | Quién |
|---|---|---|---|---|
| H-1 | ALTA | `privacy-content.ts:316`; código `email-lists.ts:6`, `:61-64` | La queja suprime la lista de Novedades; el texto dice lo contrario por omisión | Neo (texto) o keymaker (código) |
| H-2 | ALTA | `privacy-content.ts:316`; `postgres-email-lists-repository.ts:26`; `sqlite-email-lists-repository.ts:15`; `maintenance-use-cases.ts:541-557` | «730 días… y luego los borra» no vale para suscripciones activas | Neo (texto) o keymaker (código) |
| H-3 | ALTA | `privacy-content.ts:316`; `0077` SQLite líneas 2-3 (sin FK); PG `0073` equivalente | «o antes si eliminas tu cuenta» falso para supresiones y eventos de entrega | Neo (texto) |
| H-4 | MEDIA | `privacy-content.ts:309` | Comentario dice «cinco puntos»; son seis | keymaker (comentario) |
| H-5 | MEDIA | `tasks.md:73` (T3808), `:168` (T3624) | T3808 no dice que retire el aviso; T3624 no depende de T3808 | Neo (tasks.md) |
| H-6 | MEDIA | `terms-acceptance.ts:17` | Cambio de texto sin bump de versión legal (pendiente de cierre) | keymaker al cierre |
| H-7 | BAJA | `privacy-content.ts:233`; `AuthPages.tsx:306` | «puedes darte de baja con un clic» con confirmación en la página; las frases sobre «cada correo de la lista» son prospectivas (sin emisor hasta R5) | Neo (opcional) |
| H-8 | INFO | `privacy-content.ts:316` | «eventos de entrega» solo son las supresiones; SOFT_BOUNCE, DELIVERED y OTHER no se guardan. Podría decirse con precisión | Neo (opcional) |

## Texto pendiente de Neo (sin editar)

1. §12 línea 316: reescribir la frase de rebote y queja (H-1).
2. §12 línea 316: decidir si la prueba de consentimiento de una suscripción activa se borra a los 730 días o se conserva mientras exista la cuenta (H-2). Si se cambia el código, el texto espera.
3. §12 línea 316: «o antes si eliminas tu cuenta» solo para la suscripción; las supresiones no se vinculan a la cuenta (H-3).
4. Decisión de Neo sobre la supresión tras queja: texto (H-1) o código (`email-lists.ts:6`), con su revalidación.

## Estado en disco

- Sin cambios en código, contratos, textos, `tasks.md` ni `logos.json`. Sin `[x]`, sin push.
- Commit local de este dictamen únicamente (sin `git add -A`).
