# Dictamen de revalidación 3 de la Política §12 «Lista de Novedades» (feature 023, commit 66c1a86)

- Fecha: 2026-12-11
- Autor: `/rama` (subagente), solo lectura. Sin editar textos, código, contratos, `tasks.md`, `logos.json` ni `src/` / `contracts/**`. Sin `[x]`, sin push.
- Texto revisado: `src/presentation/web/content/legal/privacy-content.ts:316` (§12 «Lista de Novedades») y comentario `:309` en 66c1a86.
- Referencias: `claude/dictamen-rama-R4-textos-revalidacion-2026-12-11.md` (H-1..H-8), `claude/log-keymaker.md` (directiva 270, commit 66c1a86).

## Veredicto: APROBADO CON CONDICIÓN

El texto de 66c1a86 es verdadero en sus afirmaciones de supresión, retención y borrado de cuenta. H-1, H-2, H-3 y H-5 quedan resueltos. Quedan tres condiciones, ninguna bloquea la revalidación de texto. Dos afectan a la precisión de la frase de queja y al emisor futuro de la lista; la tercera es el bump de versión legal pendiente de cierre.

## Verificación por hallazgo

### H-1 (queja y spam): CONFORME con precisión pendiente

- Queja no bloquea reset ni verificación: CONFORME.
  - Verificación: `src/application/use-cases/email-verification-use-cases.ts:79` usa `isSuppressed(pending.to, 'ALL')`.
  - Transaccional: `src/application/use-cases/transactional-email.ts:64` y `email-invitation-use-cases.ts:141` usan `'ALL'`.
  - `'ALL'` aplica `hardOnly = true` (`src/application/use-cases/email-lists.ts:64`), así que solo bloquea `HARD_BOUNCE`.
  - El reset de contraseña sale por la misma cola transaccional (`password-reset-use-cases.ts:132`, scope `ALL`); no lo he seguido hasta el envío.
- Queja suprime la lista: CONFORME. `'MARKETING'` no es `hardOnly` (`email-lists.ts:61-64`) y bloquea `HARD_BOUNCE` y `COMPLAINT`. El webhook persiste ambos (`email-lists.ts:184`).
- Rebote duro suprime la lista: CONFORME. `HARD_BOUNCE` entra en `'MARKETING'`.
- **Condición C-1 (MEDIA, texto de Neo):** la frase dice «deja de escribirle a esa dirección por la lista». Es literal y cierta, pero la misma supresión `'MARKETING'` también bloquea los correos de notificaciones de mascotas: `src/application/use-cases/notification-email-dispatch.ts:57` (`isSuppressed(plan.to, 'MARKETING')`). Un lector puede creer que la queja solo para la lista. Propuesta: añadir «y tampoco recibirá los avisos de mascotas por correo» o una frase equivalente. Si Neo prefiere el texto tal cual, queda aceptado como literal.
- **Condición C-2 (MEDIA, prospectiva):** hoy no existe emisor de NOVEDADES. Ningún proceso envía a la lista (`grep` de `NOVEDADES` en `src/application`: solo `email-lists.ts`, `auth-use-cases.ts` y `notification-email.port.ts`, sin llamada de envío). El efecto «deja de escribir» solo será cierto cuando el emisor de R5 (T3768) consulte `isSuppressed(..., 'MARKETING')`. Condición: el emisor de R5 debe usar `'MARKETING'`; si usa `'ALL'`, la frase sería falsa.

### H-2 (retención 730 días de la prueba de consentimiento): CONFORME

- Activa: `purgeUnsubscribedBefore` solo borra `subscribed = 0` (`src/infrastructure/persistence/postgres/postgres-email-lists-repository.ts:26`; `sqlite-email-lists-repository.ts:15` y `:24-26`). Una suscripción activa no se purga mientras exista la cuenta. CONFORME con «mientras esté activa».
- Baja: `updated_at` se fija en la baja (`email-lists.ts:106`, `set(..., false, 'UNSUBSCRIBE_LINK', now)`). La purga borra `updated_at <= now − EMAIL_LISTS_RETENTION_DAYS` (`src/domain/email/unsubscribe-token.ts:19`, valor `730`; `maintenance-use-cases.ts:541-557`). CONFORME con «hasta 730 días después de la baja».
- Pasada: `purgeEmailLists` se invoca desde `runMaintenance` (`maintenance-use-cases.ts:799`).
- Nota INFO (no es condición): las migraciones dicen «24 meses» (`0072` PG y `0076` SQLite, cabeceras). El código usa 730 días. Son equivalentes en la práctica, pero el comentario de la migración debería decir 730 días en una revisión futura.

### H-3 («o antes si eliminas tu cuenta»): CONFORME con excepción ya redactada

- Suscripción: `email_subscriptions` tiene FK con `ON DELETE CASCADE` (`0072` PG, `0076` SQLite). Borrar la cuenta (`DELETE FROM users`, `postgres-repositories.ts:247`, `sqlite-repositories.ts:313`) la elimina. CONFORME.
- Supresiones: `email_suppressions` no tiene FK (`0077` SQLite líneas 2-3; `0073` PG igual). Solo las toca `purgeBefore` por antigüedad (`postgres-email-lists-repository.ts:43`; `sqlite-email-lists-repository.ts:34`). Ninguna ruta de borrado de cuenta las elimina. El texto de 66c1a86 dice «se guardan hasta 730 días desde el último evento, aunque borres tu cuenta»: CONFORME. Para el purgado, el corte es `MAX(created_at) <= cutoff` por huella, es decir, desde el último evento.
- El texto de 66c1a86 separa las dos cosas («la prueba de tu suscripción… aunque borres tu cuenta» no aparece; la frase «o antes si eliminas tu cuenta» ya no se aplica a supresiones). CONFORME.

### H-5 (trazabilidad T3808 / T3624): RESUELTO

- `specs/023-invitaciones-carne-novedades-pulido/tasks.md:73` (T3808): dice «en esta misma tarea se retira el aviso «Borrador pendiente de revisión»».
- `tasks.md:168` (T3624): `Dep: T3623, T3808`.
- La cadena es correcta: T3808 retira el aviso antes de que T3624 active el proveedor.

### H-6 (bump de versión legal): PENDIENTE (condición de cierre)

- `src/domain/legal/legal-documents.ts:25` y `:33`: `version: '0.2.0'` para terms y privacy. El texto de §12 cambió en 66c1a86 y la versión sigue igual. Keymaker lo deja explícitamente para el cierre de 023 (`claude/log-keymaker.md`, directiva 270: «TERMS_VERSION 0.2.0 sin cambio»).
- **Condición C-3 (MEDIA, cierre):** el bump de la versión legal debe ir antes del `test:gate` final y del PR (CLAUDE.md §7.5). No bloquea el texto, sí el registro en producción.

### H-7 y H-8 (BAJA / INFO del dictamen anterior)

- H-7 («darse de baja con un clic»): el texto de 66c1a86 no lo repite en §12 con esa frase. §12 dice «Cada correo… enlace de baja y cabecera en un clic». La cabecera se exige al enviar (sin emisor hoy). Sin cambio.
- H-8 («eventos de entrega»): el texto de 66c1a86 usa «los eventos de entrega» de forma general. Solo se guardan `HARD_BOUNCE` y `COMPLAINT` (`email-lists.ts:184`). INFO, sin condición.

### Otros puntos verificados

- Casilla sin marcar y baja desde Mi cuenta: no re-verificados en este pase (se mantienen del dictamen de revalidación previo, CONFORME).
- Resend como proveedor y base del consentimiento: no re-verificados en este pase (mantenidos del dictamen previo).
- Comentario `:309` «seis puntos»: corregido en 66c1a86 (H-4).

## Resumen de condiciones

| ID | Sev. | Dónde | Condición | Quién |
|---|---|---|---|---|
| C-1 | MEDIA | `privacy-content.ts:316`; `notification-email-dispatch.ts:57` | La queja también bloquea los avisos de mascotas por correo; el texto solo menciona la lista | Neo (texto, opcional pero recomendable) |
| C-2 | MEDIA | emisor de R5 (T3768); `email-lists.ts:61-64` | El emisor de la lista debe usar `isSuppressed(..., 'MARKETING')`; si no, la frase de queja es falsa | keymaker en R5 |
| C-3 | MEDIA | `legal-documents.ts:25`, `:33` | Bump de versión legal antes del `test:gate` final y del PR | keymaker al cierre |
| INFO | INFO | `0072`/`0076` (cabeceras) | Comentarios dicen «24 meses»; código 730 días | keymaker (opcional) |

## Estado en disco

- Sin cambios en código, contratos, textos, `tasks.md` ni `logos.json`. Sin `[x]`, sin push.
- Commit local de este dictamen únicamente.
