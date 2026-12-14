# Veredicto /rama — Bloque C feature 024 (T3960)

- Fecha: 2026-12-14
- Rango auditado: `2ed100d..7b2c78a` (rama `024-pulido-ux-gestion-admin`, worktree `/Users/andresvalejo/argos-wt-024`, HEAD `c44fa4f` según encargo)
- Alcance: privacidad y ciclo de vida de datos del ticket «cuenta en revisión» (cookie HMAC, sin tabla) y del aviso de correo de confirmación (T3956, bandera `email.verification_required`).
- Restricciones aplicadas: solo lectura de `src`, `tests`, `specs` y `legal`; sin commit ni push; `privacy-content.ts` y `legal/**` no tocados. Hallazgos sobre la política van a la deuda `DEUDA-LEGAL-PRIVACIDAD-024`.

## Veredicto global

**PASS con condiciones.** El Bloque C no persiste datos personales nuevos ni hashes del ticket. La cookie contiene solo un id interno y una expiración, firmados. El estado se deriva de `users` y `sessions` sin escritura. Quedan dos hallazgos de transparencia de la política (cookie no declarada y retención de tokens de verificación no declarada, además de una frase inexacta sobre quién recibe el correo), que solo pueden corregirse en `legal/**` con orden de Neo. Ningún hallazgo CRIT ni ALTA de código.

## Verificación por punto

### (1) Ningún dato personal nuevo ni hash del ticket en BD — PASS
- `src/infrastructure/http/registration-ticket.ts` no tiene acceso a repositorios; el codec solo usa `node:crypto` (HKDF + HMAC). No hay escritura de ticket ni hash del ticket.
- `src/application/use-cases/auth-use-cases.ts:218-220` (`GetRegistrationStatusUseCase.execute`) solo lee `users.findById` y `sessions.findLastActivityOfUser`, dentro de `runInTransaction`, sin escritura.
- La lista de archivos del rango no incluye migraciones, ni puertos de persistencia nuevos, ni columnas nuevas.
- `RegisterUserUseCase.executeWithAccount` (`auth-use-cases.ts:138-200`) mantiene las mismas escrituras de registro que antes. Solo devuelve además el `userId` que ya existía, y ese dato no va al cuerpo de la respuesta.

### (2) Contenido de la cookie — PASS con nota INFO
- `registration-ticket.ts:116` emite `v1.<userId>.<exp>.<firma>`. No contiene correo, username, nombre ni IP.
- `userId` es el id interno de `users` generado con `this.deps.ids.nextId()` (`auth-use-cases.ts:173`). No he verificado que sea un UUID aleatorio y no derivado de datos. Recomiendo confirmarlo (INFO-1).
- La firma usa HKDF derivado de `ARGOS_AUDIT_HMAC_SECRET` (`registration-ticket.ts:106`) con `info` propio, `timingSafeEqual` (`:127`) y `ID_PATTERN` (`:100`). Correcto.
- Atributos: `HttpOnly`, `SameSite=Strict`, `Path=/api/auth/registration-status`, `Max-Age` 14 días, `Secure` según `cookieSecure` (`:135`). Correcto.
- El `userId` viaja en claro (base64 no aplica, va como texto). Quien tenga la cookie conoce el id interno, pero no nada más. Sin relevancia de privacidad salvo que el id fuera personal (ver INFO-1).
- Logs: `src/infrastructure/http/cloud-logging.ts:209` redacta `req.headers.cookie` y `set-cookie`. Correcto.

### (3) Mensaje de cuenta aprobada — PASS
- La respuesta `GET /api/auth/registration-status` (`auth.routes.ts:186-196`) devuelve solo `{ accountStatus }`. Con ticket ausente, inválido, vencido, consumido o de cuenta inexistente responde el mismo 404 de texto fijo, con `Set-Cookie` de borrado.
- `GetRegistrationStatusUseCase` no devuelve correo, username ni nombre. Mapea `ACTIVE` a `APPROVED`.
- `AccountStatusPage.tsx:36` redirige a `/login` con `state.reason = 'approved'`. El aviso «Tu cuenta ya fue aprobada» (`AuthPages.tsx`, `ApprovedNotice`) no incluye identidad. Es estado de navegación en memoria, no almacenamiento (`INV-024-009`).
- Revelación residual: quien tenga la cookie del dispositivo ve «aprobada» antes de iniciar sesión. Es el mismo estado que ya conoce el titular. Aceptable (INFO-2).
- Enumeración: un atacante sin cookie solo obtiene 404 indistinto. Correcto.

### (4) Retención del estado — PASS con nota
- No hay tabla ni purga propia. El estado vive en `users`, y su retención la rige la política existente (sección 5 y 36 meses tras la baja).
- La cookie expira a los 14 días (`REGISTRATION_TICKET_TTL_SECONDS`, `registration-ticket.ts:96`) y el servidor también rechaza `exp` vencido (`:129`).
- El consumo se deriva de `sessions.findLastActivityOfUser >= issuedAt` (`auth-use-cases.ts:221`). Es una regla de lectura, no escribe nada. Tras el inicio de sesión, `auth.routes.ts:205` borra la cookie.
- Limitador `statusLimiter` (`auth.routes.ts:185`): es un `LoginIpRateLimiter` en memoria, con tope `maxTracked` (`login-rate-limit.ts:28-30`). Guarda IP solo en RAM dentro de la ventana de 1 minuto. No es persistencia. Sin hallazgo, pero conviene documentarlo (INFO-3).
- Gap de política: la cookie `argos_reg_ticket` no aparece en la sección 8 (ver MEDIA-1).

### (5) Aviso de correo de confirmación (T3956, `email.verification_required`) — PASS de código, hallazgos de texto
- Commit `526f920` es solo documentación (`specs/024-.../research.md`, +2 líneas). El código de verificación es de la feature 023 Bloque F (`email-verification-use-cases.ts`). Bloque C no lo modifica.
- Token: `email-verification-use-cases.ts:65-72` guarda solo `hashInviteToken(token)` (SHA-256). El enlace viaja en fragmento `#token=` según contrato, así que no llega a logs del servidor. Correcto.
- Correo `email-invitation-template.ts:66-90`: contiene enlace de 24 h y texto genérico. No revela estado de cuenta ni datos de mascotas. Correcto.
- Hallazgos del texto frente a la política vigente (ver abajo MEDIA-2, BAJA-1 y MEDIA-3).

## Hallazgos

| ID | Sev. | Archivo:línea | Hallazgo | Acción sugerida |
|---|---|---|---|---|
| MEDIA-1 | MEDIA | `src/presentation/web/content/legal/privacy-content.ts:201-211` (sección 8 Cookies) | La cookie `argos_reg_ticket` (14 días, `Path=/api/auth/registration-status`, `HttpOnly`, `SameSite=Strict`) no está declarada. La lista solo nombra `argos_session`, `argos_oauth`, `argos_admin_session` y `argos_admin_oauth`. | Añadir la cookie a la sección 8 en la deuda `DEUDA-LEGAL-PRIVACIDAD-024`, indicando finalidad (estado de la solicitud), duración (14 días) y que es estrictamente necesaria. |
| MEDIA-2 | MEDIA | `privacy-content.ts:306` (punto «Correo electrónico (invitaciones y verificación)») | Dice que Resend recibe «el nombre y el usuario de quien te invita» también para el correo de verificación. El correo de verificación (`email-invitation-template.ts:66-90`) no tiene invitante. Dice también «cuando confirmas tu correo», pero con la bandera activa el correo sale solo al registrarte, sin acción previa del titular. | Corregir en la deuda: el correo de verificación se envía al registrarse, a la dirección de la cuenta, con el enlace; no incluye datos de quien invita. |
| MEDIA-3 | MEDIA | `privacy-content.ts:306-308` y `maintenance-use-cases.ts:480` | La política no declara la retención de `email_verification_tokens`. Maintenance purga los consumidos o vencidos con más de 30 días, y solo guarda el hash. La política solo menciona borrado de «enlaces de verificación» al eliminar la cuenta. | Declarar en la deuda: huella del token (SHA-256) de 24 h, borrado 30 días después de vencer o consumirse, y borrado inmediato al eliminar la cuenta; puede persistir en copias 14 días. Confirmar el plazo de 30 días con Neo antes de publicar. |
| BAJA-1 | BAJA | `privacy-content.ts:306` | La política usa «Tipi» como nombre del servicio. La app y el repositorio usan «ARGOS». El correo (`email-invitation-template.ts:68-77`) también dice «Tipi». No es un error de datos, pero el identificador del responsable debe coincidir. | Confirmar con Neo el nombre legal y de marca antes de cerrar la deuda. |
| INFO-1 | INFO | `auth-use-cases.ts:173` (`ids.nextId`), `registration-ticket.ts:116` | Confirmar que el id de `users` es opaco y no derivado de correo ni username. Si fuera derivado, la cookie llevaría un dato indirecto. | Verificar el generador de ids en la infraestructura. |
| INFO-2 | INFO | `AccountStatusPage.tsx:36`, `auth.routes.ts:191-196` | Con la cookie del dispositivo se ve «aprobada» antes de iniciar sesión. Es el mismo estado que ya conoce el titular. | Aceptar; documentar en la deuda. |
| INFO-3 | INFO | `auth.routes.ts:185-189` | El limitador de consultas de estado guarda IP en memoria (acotado por `maxTracked`), con tope de 60 por minuto. Un NAT compartido puede recibir 429, que el cliente degrada a «Iniciar sesión» (correcto). | Sin acción. |

## Notas sobre el encargo

- El encargo pedía «verificar la retención... cookie expira a los 14 días» y «no hay purga propia». Confirmado: no hay purga propia y la cookie expira a los 14 días.
- No se escribió nada en `claude/log-rama.md` ni en `claude/registro-proceso-argos.md`. El encargo indicaba «escribe solo tu acta». La regla de bitácora del rol (write-ahead) queda pendiente de decisión de Morpheus. Esta acta incluye el registro de la auditoría.
- Los hallazgos MEDIA-1 a MEDIA-3 y BAJA-1 afectan a `legal/**`. Según la orden de Neo (legal congelado en 024), no se editó nada. Van a `DEUDA-LEGAL-PRIVACIDAD-024`.

## Resultado por punto de encargo

| Punto | Resultado |
|---|---|
| (1) Sin datos personales nuevos ni hash del ticket en BD | PASS |
| (2) Cookie sin datos personales, solo userId y exp con HMAC | PASS (INFO-1 pendiente de confirmar el id) |
| (3) Mensaje de aprobada sin más que el estado | PASS (INFO-2) |
| (4) Retención: sin purga propia, expiración 14 días | PASS (MEDIA-1 sobre la cookie en la política) |
| (5) Aviso de verificación frente a la política | Código PASS; texto de política MEDIA-2, MEDIA-3, BAJA-1 |

Sin hallazgos CRIT ni ALTA.
