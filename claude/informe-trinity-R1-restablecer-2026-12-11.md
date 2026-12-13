# Informe Trinity — R1 restablecimiento de contraseña por correo (T3742, ampliación #76, feature 023)

Fecha: 2026-12-11. Rol: /trinity (SAST y seguridad, solo lectura). Alcance: commits 873f560 y ca5b3c9 (HEAD d418c2d).
Archivos: `src/application/use-cases/password-reset-use-cases.ts`, `src/infrastructure/http/routes/password-reset.routes.ts`, `src/infrastructure/http/keyed-hour-limiter.ts`, `src/application/ports/password-reset.port.ts`, repositorios PG/SQLite de `password_reset_tokens`, migraciones PG 0069 y SQLite 0073, `src/presentation/web/pages/PasswordResetPage.tsx`, y el canal de correo (`transactional-email.ts`, `domain/email/transactional-templates.ts`).

## Resumen: 0 CRIT, 0 ALTA, 2 MEDIA, 4 BAJA, 6 INFO

SAST: `semgrep` 1.x disponible; `--config auto` no corre con métricas apagadas, así que se ejecutaron las 5 reglas propias del repo (`tests/security/sast-rules/`) sobre los 8 archivos de R1 y del canal de correo: 0 hallazgos, 0 errores. Sin sustituir revisión manual. No se midió la latencia (no se ejecutó código).

## Hallazgos

### MEDIA-1 — El token no se invalida por otros eventos de credencial ni queda ligado al correo (EDGE-023-024 incompleto)
`password-reset-use-cases.ts:109-112` valida solo existencia, consumo, vencimiento y cuenta ACTIVE; la fila (`password-reset.port.ts:7-14`) no guarda correo ni versión de credencial. `invalidateForUser` solo se llama en `:87` y `:120`: el cambio de contraseña normal, el cambio de correo, la vinculación/desvinculación de Google y la clave temporal del administrador (`admin-users-use-cases.ts:261,:304`) no consumen un token pendiente. El spec (EDGE-023-024) pide 404 para «un correo que el usuario ya cambió». Impacto: un enlace ya enviado (hasta 10–60 min) sigue cambiando la clave tras un cambio de correo o una rotación forzada por el administrador. Recomendación: guardar `email_hash` HMAC en la fila y compararlo en confirm, e invalidar tokens en los eventos citados (o comparar un `credential_version`).

### MEDIA-2 — El enlace se envía a un correo local no verificado
`password-reset-use-cases.ts:81-89`: `resolveLoginAccount` casa `account.email` sin exigir `emailVerifiedAt` (el campo existe, `self-emails.ts:16`). Si alguien registró su cuenta con una dirección mal escrita, el dueño del buzón equivocado puede restablecer la clave y tomar la cuenta. Recomendación: enviar el enlace solo a correos verificados (local con `emailVerifiedAt` o identidad de Google); para no verificados, comportarse como cuenta sin correo (misma respuesta 202). Confirmar con /architect si el contrato lo permite.

### BAJA-1 — Latencia no igualada en `request` (EDGE-023-023)
`:85-89`: la cuenta local ejecuta `invalidateForUser` + `insert` (dos escrituras) y las ramas «sin cuenta» y «solo-Google» no. El token se genera y se resume siempre (`:83-84`, bien), y el envío sale tras la respuesta, pero la diferencia de un par de viajes a la base es medible estadísticamente. Mitigación: escritura ficticia o piso de latencia; o aceptar y documentar como riesgo residual (el spec dice «latencia comparable»).

### BAJA-2 — Terceros pueden agotar el cupo por correo e invalidar el enlace vigente de la víctima
`:78` y `:87`: cualquiera puede pedir 3/h para un correo ajeno: bloquea a la persona (429) y cada solicitud consume el token anterior (solo vale el último). Es DoS selectivo de bajo costo; por diseño (D23-26) y acotado a 3/h. Mitigación opcional: no consumir el token vigente si fue emitido hace menos de N minutos (reenviar el mismo no es posible porque solo se guarda el hash).

### BAJA-3 — Limitadores en memoria (regla S-3) y expulsión FIFO
`keyed-hour-limiter.ts:13-27`, cableado `routes/use-cases.ts:173-174`: el tope por correo vale por instancia y se pierde en cada reinicio o escalado; con `max_instance_count = 2` el efectivo es ×2 (6/h por correo, 20/h por IP) y mayor con instancias efímeras. Además `bounded-map.ts` expulsa la clave más antigua al pasar 10 000 claves, así que una ráfaga distribuida de correos distintos reinicia el contador de la víctima. Riesgo: spam de correos de reset a una víctima; no hay riesgo de toma de cuenta. Está documentado en la cabecera (`:4`). Mitigación futura: contar `password_reset_tokens` por `user_id` en la última hora (persistente) para cuentas existentes.

### BAJA-4 — Trabajo de base de datos antes del limitador y scrypt dentro de la transacción
`:71-73`: se abre una transacción para leer parámetros ANTES de consumir el cupo por IP (una IP bloqueada igual cuesta una lectura por petición). En confirm `:113` el hash scrypt (≈100 ms) corre dentro de la transacción con el token ya localizado, reteniendo conexión; acotado por 30/h/IP (`:31`). Mitigación: consumir el limitador con el defecto antes de la lectura de parámetros y hacer el hash fuera de la transacción.

## INFO

- INFO-1 (correcto): hash SHA-256 del token (`hashInviteToken`), token de 32 bytes aleatorios base64url (`crypto-secure-token.adapter.ts:11,:20`), solo el hash en BD con `CHECK length = 64` y índice único (`0069` PG / `0073` SQLite, idénticas); FK con cascada; sin token en claro en el puerto.
- INFO-2 (correcto): reuso y carrera. `consume` es compare-and-set (`UPDATE … WHERE consumed_at IS NULL AND expires_at > $now`, PG `:33`, SQLite `:24`); el perdedor recibe 0 filas y el mismo 404 (`:115`) y su transacción se revierte. Vigencia comprobada dos veces (`:110` y en el UPDATE); TTL 10–60 con defecto 30 (`:50`).
- INFO-3 (correcto): sesiones. `revokeOthersByTokenHash(account.id, '')` (`:123`) revoca TODAS (`token_hash <> ''`); confirm no abre sesión ni cookie (sin fijación); `must_change_password` se limpia (`:119`); aviso PASSWORD_CHANGED al correo principal tras el commit.
- INFO-4 (correcto): enumeración por código. Request responde 202 vacío con `no-store` para cuenta local, solo-Google, inexistente y no ACTIVE; PENDING/REJECTED no reciben nada (`:85`); 429 por IP y por correo HMAC se cuentan igual exista o no la cuenta; solo el 422 de forma. Cuentas solo-Google reciben el correo «ingresa con Google» sin enlace (`transactional-templates.ts:138`). Un correo ambiguo (dos cuentas) cae en silencio (`resolveLoginAccount`).
- INFO-5 (correcto): logs y canal. `token`, `email`, `newpassword`, `password`, `identifier` están en `SENSITIVE_FIELDS` (`cloud-logging.ts:91-97`); el token viaja en el cuerpo, no en la URL; el fallo de envío registra solo tipo y motivo (`transactional-email.ts` bloque catch). Enlace con base pública de configuración (no de `Host`), token en fragmento, HTML escapado, `Referrer-Policy: no-referrer` (`security-headers.ts:38`), la página borra el hash con `replaceState` (`PasswordResetPage.tsx:221`) y valida la forma del token. Sin fuga de scrypt como oráculo útil: el token tiene 256 bits.
- INFO-6 (menores): (a) la política de contraseñas se valida antes del token (`:105`), sin oráculo de validez; (b) los textos de la UI fijan «30 minutos» (`PasswordResetPage.tsx:22,30`) aunque el parámetro admite 10–60; (c) confirm no limpia los fallos de login del identificador (un usuario bloqueado por intentos sigue bloqueado tras restablecer); (d) `users.update({...account, passwordHash})` (`:111,:116`) reescribe la fila leída (posible pérdida de una actualización concurrente de perfil); (e) verificar en el proveedor de correo (Resend) que el rastreo de clics esté apagado, o el enlace con token pasaría por su redirección.

## Veredicto
Sin CRIT ni ALTA: el núcleo (hash, un solo uso, vigencia, revocación de sesiones, 202 uniforme, no logs) es correcto. Recomendado antes del cierre de R1: MEDIA-1 y MEDIA-2 (corrección de código o decisión documentada de /architect y Neo); BAJA a criterio de /morpheus (regla de FinOps: sin nueva ronda de /oracle salvo que MEDIA cambie código o contrato).

FROM: Trinity / Security & SAST
TO: Morpheus (copia Oracle)
STATUS: Validation Required
DETAILS: 0 CRIT, 0 ALTA, 2 MEDIA, 4 BAJA, 6 INFO; semgrep (reglas del repo) 0 hallazgos; solo lectura de src.
RECOMMENDED NEXT STEP: Despachar a /keymaker MEDIA-1 y MEDIA-2 (consultar /architect si requieren cambio de contrato) y luego revalidación corta.
