# Informe /trinity T3634 — Auditoria de seguridad del Bloque F (invitaciones por correo y verificacion de correo)

Fecha: 2026-12-11. Alcance: commits 362a759..b23b30a (rama 023-invitaciones-carne-novedades). Solo lectura: no se toco src/, tests/ ni contratos; no se ejecutaron suites.
Informes por `file:line` sobre el HEAD b23b30a.

## Resumen por severidad
| Severidad | Cantidad |
|---|---|
| CRIT | 0 |
| ALTA | 0 |
| MEDIA | 2 (T-1, T-2) |
| BAJA | 4 (T-3..T-6) |
| INFO | 5 (T-7..T-11) |

Nada bloquea a /oracle (T3638). Las 2 MEDIA son de decision/endurecimiento; proponer correccion o aceptacion de Neo antes del PR.

## Resultado por punto solicitado
1. Tokens (INV-023-003): CUMPLE. `nextConfirmationToken` (32 bytes aleatorios) y solo `sha256Hex` se persiste (`email-invitation.ts:33`; `email-invitation-use-cases.ts:100`; `email-verification-use-cases.ts:60`). Migraciones 0063/0065 (PG) y 0067/0069 (SQLite): CHECK length=64 en `token_hash`/`email_hash`, indice unico en `token_hash`, sin columna en claro. Un solo uso: `consume` es `UPDATE ... WHERE status='PENDING' AND expires_at > now` y se verifica `changes === 1` (`sqlite-email-invitation-repository.ts:55,86-88`; verificacion `postgres-email-verification-repository.ts:33-36`); la carrera pierde con 404 y revierte la transaccion (`email-invitation-signup.ts:33`). Vencimiento comprobado en la lectura (`email-invitation-use-cases.ts:261`, `email-verification-use-cases.ts:96`) y en el UPDATE. Rotar en reenviar invalida el hash anterior (`rotateToken`). El token se busca por hash indexado (no se compara el secreto): la comparacion en tiempo constante del token no aplica; ver T-4 para la de HMAC de correo.
2. Enumeracion (INV-023-004): CUMPLE con matices. Invitar y reenviar responden `202 {received:true}` exista o no la cuenta: la fila se escribe siempre y la entrega va tras la respuesta (`email-invitation-use-cases.ts:96-112,184,233`); duplicado vigente = mismo 202 sin segunda fila. Validate, registro y Google devuelven `ERR-INV23-NOT-FOUND` para token invalido/vencido/usado/revocado/correo distinto (`email-invitation-signup.ts:27,40`; `email-invitation-use-cases.ts:276`). Verificacion: 404 uniforme (`email-verification.routes.ts:14`); reenvio de verificacion con 202 vacio identico y scrypt contra `dummyPasswordHash` si la cuenta no existe (`email-verification-use-cases.ts:123`). Matices: T-7, T-8.
3. HMAC del correo: CUMPLE. `hashInviteEmail` deriva `key = HMAC(secreto,'email-invitation-v1')` y luego `HMAC(key, email)` (`email-invitation.ts:36-39`); el correo normalizado (NFC, trim, minusculas) nunca se guarda. Matiz de separacion de dominio: T-9.
4. Google SSO con invitacion: CUMPLE. Token solo en el cuerpo de `POST /api/auth/google/start-invite` (`google-auth.routes.ts` diff +77..+83; `google-auth-use-cases.ts` StartGoogleInviteUseCase), esquema cerrado (solo `inviteToken`), respuesta `no-store`; el estado OAuth guarda solo `invitationId` (`insertUsernameStep(..., invitationId)`); el correo de Google se compara con el HMAC en el callback y de nuevo al elegir usuario (`requireInvitationById`, `email-invitation-signup.ts:38-41`), consumo en la misma transaccion del alta. Los logs de la app solo emiten metodo y ruta con plantilla (`cloud-logging.ts` `serializeRequest`), por lo que la consulta/cuerpo no salen.
5. Fragmento `#invite=`: CUMPLE en cliente, con una brecha en el primer GET (T-1). `readInviteToken` mueve el token de la consulta al fragmento con `navigate(..., {replace:true})` y vive solo en memoria (`invite-link.ts:10-18`; `AuthPages.tsx:361-378`); el fragmento no se envia al servidor. El enlace de verificacion del correo ya usa fragmento `#token=` y lo borra con `history.replaceState` (`email-invitation-template.ts:63`; `VerifyEmailPage.tsx:35-41`).
6. Rate limit por IP: CUMPLE con matices. Ventana deslizante de 1 h en memoria, clave `ipLimitKey` (IPv6 /64), mapa acotado con `setBounded`, y el tope por hora se lee en cada peticion desde `invitations.email.ip_limit_per_hour` (`email-invitation-use-cases.ts:56-58,178`): cambio en caliente efectivo. Limitadores separados para enviar/reenviar, validar, verificar y reenviar verificacion (`routes/use-cases.ts`). Matices: T-5, T-2.
7. no-store: CUMPLE en exito. `validate` 200 (`email-invitations-public.routes.ts:15`), `verify` 200 y `resend` 202 (`email-verification.routes.ts:15,20`), `start-invite` 200. La lectura autenticada de `/api/*` ya recibe no-store por `app.ts:133`. Las respuestas 404 de validate/verify no fijan `no-store` (T-10, INFO).
8. Inyeccion/XSS en el correo: CUMPLE. Plantilla sin mascotas, hogares ni motivo; `name` y `username` pasan por `clean` (control, saltos, 60/40 caracteres) y `escapeHtml` en HTML; el enlace se escapa y el token es base64url; `to` va como arreglo JSON al API de Resend (sin cabeceras SMTP crudas) y la regex `EMAIL_SHAPE` excluye espacios, comillas, comas y `<>` (`email-invitation-template.ts:22-34,50-55`; `email-invitation.ts:18`). `EMAIL_FROM` rechaza CR/LF (`email-config.ts:16`). La clave de Resend solo vive en la clausura del adaptador y los fallos no llevan cuerpo ni destinatario (`resend-email-sender.adapter.ts:41-46`). Matiz: T-3.

## Hallazgos

### T-1 MEDIA — Token de invitacion en la consulta del primer GET del enlace del correo
- Archivo: `src/domain/invitations/email-invitation-template.ts:28` (`/register?invite=<token>`); `terraform/logging.tf` (sin exclusion para `/register`, solo `/invitees` L17-24 y `/co-owner-invitees` L110-116); `src/infrastructure/http/cloud-logging.ts` (`redactSecrets` no cubre `invite=`; el serializador de la app ya evita la URL).
- Criterio: CWE-598 (informacion sensible en consulta GET) / CWE-532; OWASP A09:2021 y A02:2021.
- Detalle: el correo lleva el token en la consulta. La SPA lo pasa a fragmento y limpia el historial, pero la solicitud inicial `GET /register?invite=...` ya llego al servidor: el registro de peticiones de Cloud Run (`httpRequest.requestUrl`, lo escribe la plataforma) y cualquier proxy o escaner de enlaces del proveedor de correo lo ven. Mitigantes: el token no basta (el registro exige escribir el correo que coincide con el HMAC), es de un solo uso y vence a los 7 dias (ajustable hasta 30).
- Correccion propuesta: que la plantilla emita `/register#invite=<token>` (la SPA ya lee el fragmento en `readInviteToken`; la consulta queda como compatibilidad con correos ya enviados) y, mientras haya correos antiguos, agregar a `terraform/logging.tf` una exclusion `httpRequest.requestUrl =~ "/register[?]([^&]*&)?invite="` (precedente de `/co-owner-invitees`; `terraform plan` lo ejecuta Neo). La nota (a) del contrato `email-invitations` documenta el flujo con consulta: si cambia a fragmento, es enmienda de contrato (Nivel 3, via /architect).

### T-2 MEDIA — Abuso como relevo de correo: sin tope por destinatario ni enfriamiento en el reenvio
- Archivo: `src/application/use-cases/email-invitation-use-cases.ts:179-182` (duplicado solo por invitador+correo), `:217-234` (reenvio sin enfriamiento ni tope de `resendCount`), `src/infrastructure/http/email-invitation-rate-limit.ts:26-40` (solo por IP).
- Criterio: CWE-799 (control insuficiente de frecuencia de interaccion) / CWE-400; OWASP API4:2023 (consumo irrestringido de recursos) y A04:2021.
- Detalle: la unica barrera es 20 envios/hora/IP y 10 invitaciones activas por invitador. Un invitador puede reenviar la misma invitacion repetidamente (cada reenvio rota el token y manda un correo; `resendCount` crece sin limite) y varias cuentas pueden invitar al mismo destinatario sin tope compartido. El texto del invitador (nombre visible, 60 caracteres) aparece en asunto y cuerpo del dominio oficial: sirve para spam o suplantacion hacia terceros. Reputacion de dominio y costo de Resend en riesgo; no hay exposicion de datos.
- Correccion propuesta: (a) enfriamiento por invitacion (p. ej. un reenvio por hora) y tope de `resend_count` (p. ej. 5); (b) tope diario de envios por cuenta invitadora; (c) tope por destinatario (conteo por `email_hash` en 24 h, sin revelar nada: se aplica en silencio como el duplicado). Parametros nuevos requieren catalogo `/admin` (contrato admin-parameters: /architect).

### T-3 BAJA — Caracteres bidireccionales y de ancho cero no se filtran en el nombre del invitador
- Archivo: `src/domain/invitations/email-invitation-template.ts:23-24` (`CONTROL` cubre C0/C1 y U+2028/2029 pero no U+200B..U+200F, U+202A..U+202E, U+2066..U+2069, U+FEFF).
- Criterio: CWE-451 (tergiversacion de informacion critica de la interfaz) / CWE-176; OWASP A03:2021.
- Detalle: permite alterar visualmente el asunto y el cuerpo (inversion de texto, nombres indistinguibles). No hay inyeccion de cabeceras ni HTML (escapado correcto). Riesgo de suplantacion junto con T-2.
- Correccion propuesta: agregar esos rangos a `CONTROL` y cubrirlo en la suite de la plantilla.

### T-4 BAJA — Comparacion de hashes de correo no es de tiempo constante
- Archivo: `src/application/use-cases/email-invitation-signup.ts:27,40`; `src/application/use-cases/email-invitation-use-cases.ts:226`; `src/application/use-cases/email-verification-use-cases.ts:99` (`!==` sobre cadenas hexadecimales).
- Criterio: CWE-208 (discrepancia de temporizacion observable).
- Detalle: lo que se compara es un HMAC del correo candidato escrito por quien tiene el token, no un secreto reutilizable; sin la clave del servidor no se puede construir un valor para recorrer byte a byte, y la ruta ya exige un token valido. Explotabilidad practicamente nula; se anota por completitud.
- Correccion propuesta: helper `timingSafeEqualHex` (en infraestructura; el dominio no importa `node:crypto`) o aceptar como riesgo bajo.

### T-5 BAJA — Limitadores: memoria acotada solo por numero de IP y topes de validar/verificar fijos en codigo
- Archivo: `src/infrastructure/http/email-invitation-rate-limit.ts:29,34-39` (hasta 10.000 claves por arreglo de hasta `maxPerHour` <= 1000 marcas de tiempo), `email-invitation-use-cases.ts:269` (60), `email-verification-use-cases.ts:89` (60) y `:112` (10).
- Criterio: CWE-770 (asignacion sin limites) / CWE-1286; OWASP API4:2023.
- Detalle: con tope 1000 el peor caso es ~10^7 marcas por limitador (cientos de MB con 4 limitadores) si un atacante dispone de muchisimas /64 distintas; improbable pero acota mal. Ademas, por instancia: con `max_instance_count = 2` el tope efectivo es x2 (ya documentado S-3). Los topes 60/60/10 no son editables en caliente (solo `ip_limit_per_hour`).
- Correccion propuesta: conservar solo la cuenta y el primer instante por ventana, o acotar `maxPerHour` efectivo a 100 en el limitador; documentar los topes fijos como hechos de la feature.

### T-6 BAJA — Sin revocacion al cambiar la contrasena o el correo del invitador sobre invitaciones ya emitidas
- Archivo: `src/application/use-cases/email-invitation-use-cases.ts:243-247` (solo revocacion manual) y `account-use-cases.ts` (revoca al eliminar la cuenta, T3632).
- Criterio: CWE-613 (vencimiento insuficiente de sesion/credencial).
- Detalle: si la cuenta del invitador se compromete, las invitaciones pendientes siguen vigentes hasta 7 dias; el contexto (Manada/co-propiedad) se revalida al consumir (`linkInvitationContext` exige potestad), con lo que el impacto es el alta de una cuenta PENDING, que ademas requiere aprobacion de admin. Riesgo residual bajo.
- Correccion propuesta: opcional, `revokePendingByInviter` al restablecer contrasena/cerrar todas las sesiones.

### T-7 INFO — Oraculo de coincidencia de correo para quien posee el token
- Archivo: `src/application/use-cases/email-invitation-signup.ts:27`; `google-auth-use-cases.ts` (callback).
- Criterio: CWE-204 (discrepancia de respuesta observable), aceptado por diseno.
- Detalle: quien tiene el token puede probar correos y saber si el alta procede (exito frente a 404). Es el modelo de REQ-INV23-006 (sin precarga) y el unico que tiene el token es el destinatario o quien interceptara el correo; no se detecta fuga hacia terceros. Un 404 no distingue token malo de correo malo.

### T-8 INFO — Diferencia de forma 422/404 en entradas mal formadas
- Archivo: `src/application/use-cases/email-verification-use-cases.ts:91,94`; `src/application/use-cases/email-invitation-signup.ts:20`.
- Detalle: un token de 257+ caracteres o ausente da 422; uno de 1..256 con forma invalida da 404. Solo revela la regla de longitud, no la existencia de datos. Tambien `register` (pre-existente D23-20) responde 409 por correo en uso cuando no hay invitacion; no es del Bloque F.

### T-9 INFO — Separacion de dominio HMAC compartida entre invitaciones y verificacion
- Archivo: `src/domain/invitations/email-invitation.ts:36-39`; `email-verification-use-cases.ts:59`.
- Detalle: ambas tablas usan la etiqueta `email-invitation-v1`, de modo que un mismo correo da el mismo HMAC en las dos. No es explotable (tablas distintas, sin cruce), pero una etiqueta propia (`email-verification-v1`) seria mas limpia. Ademas la clave base es `auditHmacSecret`: rotarla invalida invitaciones y verificaciones pendientes (hecho a documentar en `entorno-y-lecciones.md`).

### T-10 INFO — 404 de validate y verify sin `Cache-Control: no-store`
- Archivo: `src/infrastructure/http/routes/email-verification.routes.ts:14` (`callNotFound`), `email-invitations-public.routes.ts:14` (la excepcion pasa por el manejador comun).
- Detalle: las respuestas 404 no llevan token ni dato; los POST no se almacenan en cache de forma habitual. Cumple el contrato en los exitos; anotado por si se quiere uniformidad con `/api/care-links/**`.

### T-11 INFO — Seguimiento de enlaces del proveedor y cuenta de Resend
- Archivo: configuracion externa (Resend) / `resend-email-sender.adapter.ts`.
- Detalle: si el panel de Resend activa el seguimiento de clics para el dominio, los enlaces del correo pasarian por el redirector del proveedor y el token quedaria en su traza. Verificar que el seguimiento de aperturas y clics este APAGADO en el dominio de envio. Tambien: la clave `RESEND_API_KEY` esta bien tratada (patron `[\x21-\x7e]{8,512}`, sin eco en errores, arranque fail-closed).

## Comprobaciones puntuales sin hallazgo
- Registro de estado: `git status --short src tests` sin cambios por esta auditoria.
- Ni el correo ni el token se guardan en `audit`, logs ni respuestas: `structuredLog.warn` solo lleva `reason` y `providerStatus` (`email-invitation-use-cases.ts:124`, `email-verification-use-cases.ts:76`); `identifier`, `token` y `email` estan en la lista de campos redactados (`cloud-logging.ts`).
- Alta con Google con identidad ya existente: la invitacion no se consume y no hay efecto (INFO sin riesgo, `google-auth-use-cases.ts` rama `identity !== null`).
- Verificacion de correo: un token queda inservible si la cuenta cambio de correo (comparacion por HMAC, `email-verification-use-cases.ts:99`) y emitir uno nuevo consume los anteriores (`invalidateForUser`).
- Plantilla sin datos de mascotas ni hogares (REQ-INV23-004): confirmado.

## Recomendacion
0 CRIT, 0 ALTA: no bloquea /oracle T3638. Antes del PR: decision de Neo sobre T-1 (mover el enlace a fragmento o excluir en terraform) y T-2 (tope por destinatario y enfriamiento de reenvio); las BAJA/INFO pueden quedar como diferidos aceptados.
