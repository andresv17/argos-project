# Dictamen de privacidad y ciclo de datos — R2 correos de cuenta (T3748)

- **Fecha**: 2026-12-11
- **Feature / sub-bloque**: 023, Bloque F, ampliación #76 (D23-26, Enmienda E4), sub-bloque R2 (T3745..T3747) con retención de R1 (T3738..T3741).
- **Agente**: `/rama` (subagente, modo auditoría). No se modificó código, contratos, `tasks.md`, `logos.json` ni se marcó ninguna tarea.
- **Commits revisados**: `6301c83` (R2 correos de cuenta) y `873f560` (R1, tabla `password_reset_tokens` y retención de 7 días).
- **Fuentes de contraste**: `specs/023-invitaciones-carne-novedades-pulido/spec.md` (D23-20, D23-26, REQ-INV23-012..017, INV-023-009..013, EDGE-023-023..025), `plan.md` (E4), `contracts/openapi/email-transactional-0.1.0.openapi.yaml`, `contracts/openapi/auth-password-reset-0.1.0.openapi.yaml`, `claude/log-keymaker.md` (entradas 2026-12-11 de R1 y R2), `claude/prototipos-023-r1r2/correos-cuenta.html` y `correos-restablecer.html`.

## Veredicto: APROBADO CON CONDICIÓN

No hay hallazgos CRIT ni BLOQUEO de código. El cumplimiento técnico de R2 es correcto en los cinco puntos pedidos. Las condiciones C1 y C2 no impiden el commit local de R2, pero sí deben cumplirse antes de activar el envío real (T3624) y antes de cerrar R2 hacia producción. C3 es una corrección de texto de baja prioridad que conviene cerrar en el mismo lote.

## Condiciones

**C1 — ALTA. La Política de Datos no describe los correos nuevos.**
- `src/presentation/web/content/legal/privacy-content.ts:291-308` (sección 12) solo describe el correo de invitaciones y de verificación (líneas 306-308).
- No dice nada de: el correo de restablecimiento de clave y el enlace; los avisos de cuenta (aprobación, rechazo, cambio de clave, vinculación de Google, eliminación de cuenta); el resumen a administradores; la retención de `password_reset_tokens` (7 días); ni la base legal de estos envíos.
- Requisito: añadir el texto a la sección 12 y validarlo con Neo antes de la primera activación real del proveedor (mismo patrón que T3808 para la Política de Datos).

**C2 — MEDIA. Marca «Tipi» frente a «ARGOS»: decisión pendiente de Neo.**
- El código usa «Tipi»: `src/domain/email/transactional-templates.ts:50` (`BRAND = 'Tipi'`), `privacy-content.ts` (título y cuerpo), `index.html` (título), y REQ-INV23-004 fija el dominio `tipi.pet`.
- Los prototipos R1/R2 que Neo aprobó (directiva 254) usan «ARGOS» como remitente y en todos los asuntos: `claude/prototipos-023-r1r2/correos-cuenta.html` (remitente `ARGOS <no-responder@argos.example>`, asuntos «Tu cuenta de ARGOS fue aprobada», «Eliminamos tu cuenta de ARGOS», etc.) y `correos-restablecer.html` (mismo patrón).
- Los prototipos de autenticación de `claude/prototipos-023-auth/` también están mezclados: `cambio-clave-temporal.html` dice ARGOS y `google.html`, `mi-cuenta.html` y `correo-en-uso.html` dicen Tipi.
- Ningún documento firmado registra la decisión de marca. El registro de keymaker también señala un fallo preexistente de `t3241` con los textos «Tipi».
- Si se confirma «Tipi», `/sati` debe corregir y volver a presentar los dos prototipos de correo antes del oracle de R2. Si se confirma «ARGOS», hay que cambiar `BRAND` y la Política. Ver decisión 1 para Neo.

**C3 — MEDIA. El aviso de cambio de clave afirma algo que no siempre pasa.**
- `src/domain/email/transactional-templates.ts:151` dice «Por seguridad cerramos tus sesiones abiertas».
- En el cambio desde «Mi cuenta» (`src/application/use-cases/account-use-cases.ts:184`) solo se revocan las OTRAS sesiones; la sesión actual sigue abierta. Solo el restablecimiento (`password-reset-use-cases.ts:123`) revoca todas.
- Corrección: texto distinto por origen (restablecimiento: «cerramos todas tus sesiones»; cambio desde Mi cuenta: «cerramos tus otras sesiones»), o pasar un campo `scope` en `fields`. No cambia la retención ni el destinatario.

## Verificado y conforme

1. **Baja: correo resuelto antes del borrado, dentro de la transacción, enviado tras el commit.** CUMPLE en los tres caminos:
   - Baja voluntaria con `DeleteAccountUseCase`: `src/application/use-cases/account-use-cases.ts:421-422` resuelve el aviso (`pendingForPrimaryEmail`) y después `users.delete`, dentro de `runOwnershipTransaction`; el envío está en la línea 268, después de `await`.
   - Baja voluntaria con Google (`account-google-deletion-use-cases.ts:155` y `:161`).
   - Baja administrativa (`admin-user-deactivation-use-case.ts:62` y `:65`).
   - Si la transacción revierte, el `await` lanza antes de la línea de envío y no sale ningún correo. El `deletionNotice` se reinicia dentro del reintento de la transacción (`deletionNotice = null`), así que no queda un destinatario obsoleto.
   - La dirección solo vive en memoria entre la resolución y el envío, como indica INV-023-013.
2. **Correos de cuenta solo al correo principal (D23-20).** CUMPLE para: cambio de clave (`account-use-cases.ts:186`; `password-reset-use-cases.ts:124`), vinculación de Google (`google-auth-use-cases.ts:326`), eliminación (`account-use-cases.ts:421`), aprobación y rechazo (`admin-registration-use-cases.ts:153`). La excepción está en R1 y se recoge en B1.
   - `primaryEmailOf` (`transactional-email.ts:35-40`) respeta `primary_email_source` y cae al otro correo si el elegido ya no existe (REQ-INV23-012).
3. **Resumen a administradores: solo conteo y enlace.** CUMPLE. `admin-pending-notice.ts:50-52` lleva `pendingCount` y la plantilla `ADMIN_PENDING_REQUESTS` (`transactional-templates.ts:190-199`) solo añade un enlace a `/admin`. No hay nombres, correos ni usuarios de los solicitantes (INV-023-011). Apagado por defecto (`admin-pending-notice.ts:44`) y con tope por instancia en memoria (líneas 19 y 47; regla S-3 documentada).
4. **Fallo cerrado y sin PII en logs.** CUMPLE en el envío: `transactional-email.ts:66` registra solo tipo, motivo y estado del proveedor. Las plantillas de baja, vinculación y rechazo solo reciben `deletedAt`, `linkedAt` o nada (`transactional-templates.ts:22-28`); el catálogo es cerrado y un tipo fuera de él no sale.
5. **Retención de tokens de reset (7 días).** CUMPLE como retención máxima. Detalle en B5.

## Hallazgos BAJA

**B1 — El enlace de restablecimiento va a la dirección tecleada, no al principal.** `password-reset-use-cases.ts:86` y `:89` usan `to: email`, que es la dirección que escribió la persona y puede ser la local o la de Google. Ambas son del titular y la dirección se contrasta con una cuenta existente, así que no hay fuga; pero la regla de D23-20 para correos de cuenta es el principal. Documentar en la Política (C1) o decidir expresamente.

**B2 — El correo de aprobación incluye el nombre de usuario.** `admin-registration-use-cases.ts:153` pasa `{ username }` y `transactional-templates.ts:177` lo imprime. REQ-INV23-015 pide «texto fijo». El nombre de usuario es el dato que la cuenta conserva tras la baja (D23-05), así que el riesgo es bajo; decidir si se quita o se acepta como saludo.

**B3 — Fallo silencioso al leer el modo de envío.** `transactional-email.ts:56-60`: si la lectura de `email.sending_mode` falla, se asigna `PAUSED` sin ningún registro. Un fallo de base de datos deja sin correo de baja o de cambio de clave y nadie lo ve en logs. Añadir un `warn` estructurado sin PII, igual que en la línea 66.

**B4 — Limitadores: memoria, clave en claro para la IP, dominio de clave compartido.**
- `keyed-hour-limiter.ts:13-27`: el estado está solo en memoria; no hay registros en disco ni en logs (conforme). La purga es por ventana al consumir y por tope de claves (`setBounded`); no hay purga temporal explícita. Se pierde al reiniciar (S-3 ya documentado).
- La IP se pasa en claro como clave: `password-reset-use-cases.ts:73` y `:100`, desde `password-reset.routes.ts:13` y `:18` (`request.ip`).
- El correo usa `emailHashOf` (`password-reset-use-cases.ts:78`), que reutiliza la clave HMAC de las invitaciones (`invite-key.ts:20-23`). Dos usos de una misma clave sin separación de dominio.
- Recomendación: HMAC de la IP con dominio propio (como `emergency-finder`), y clave propia para el contador por correo.

**B5 — Retención de tokens de reset: CUMPLE como máximo, con disparador distinto al literal.**
- Purga: `maintenance-use-cases.ts:522-523` (`PASSWORD_RESET_RETENTION_DAYS = 7`), `postgres-password-reset-repository.ts:37` y `sqlite-password-reset-repository.ts:25`.
- Vencidos sin usar: `expires_at <= ahora − 7 d` (cumple el literal de «7 días tras vencimiento»).
- Consumidos o invalidados: el corte es `created_at <= ahora − 7 d`, no la fecha de uso. Un token usado a los 59 minutos se borra 7 días desde su creación, es decir, unos minutos antes de 7 días desde el uso. Es más corto, no más largo, así que no hay exceso de retención. Documentar el criterio como «7 días desde la creación; nunca más de 7 días después del uso».
- `invalidateForUser` (`postgres-password-reset-repository.ts:28-31`) marca como consumidos los vencidos no usados; quedan dentro del mismo corte.
- Limitadores: ver B4 (sin disco, sin purga temporal explícita).

**B6 — Términos y Política de otros flujos.**
- `terms-content.ts` no menciona el correo en ningún punto; conviene una línea sobre comunicaciones transaccionales de cuenta.
- `privacy-content.ts:233` dice «no enviamos correos de marketing ni boletines». Sigue siendo cierto en R2, pero R4 (Novedades, REQ-INV23-021 y 028) lo vuelve falso. Revisar en R4, no bloquea R2.

## Base legal y avisos (para la validación de Neo)

- Los correos de R2 son transaccionales y de seguridad de la cuenta: finalidad de ejecución del servicio y de seguridad. No requieren consentimiento de marketing porque no lo son, pero la Política debe declarar esa finalidad (C1). Es el marco de la Ley 1581 de 2012 que aplica por la zona horaria y el idioma de la app; la valoración jurídica final corresponde a Neo.
- El resumen a administradores tiene como base la función administrativa del servicio. Debe constar en la Política (C1).
- El proveedor Resend conserva registros de entrega según su política (ya indicado en `privacy-content.ts:306`); hay que mantenerlo al añadir los correos nuevos.
- El plazo de 7 días de `password_reset_tokens` debe constar en la Política (C1); hoy solo aparecen las invitaciones (`privacy-content.ts:307`).

## Decisiones para Neo

TO: Neo (Andrés Vallejo — Level 2)

1. **Marca de los correos**: «Tipi» (código, Política, título) o «ARGOS» (prototipos R1/R2 aprobados). Hace falta una decisión firmada; el dictamen no la fija.
2. **Remitente**: REQ-INV23-004 y el contrato `email-transactional` (f) fijan `tipi.pet`; los prototipos usan `argos.example`. Confirmar el dominio que se configurará en T3637.
3. **Política y base legal**: validar el texto nuevo de la sección 12 (C1) antes de la activación real.

## Estado

- No se marcó ninguna tarea ni se cambió ningún estado normativo.
- Sin push. Sin cambios en `src/`, `contracts/**`, `logos.json` ni `tasks.md`.
