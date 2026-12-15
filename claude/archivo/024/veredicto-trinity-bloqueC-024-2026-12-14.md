# Veredicto /trinity — Bloque C feature 024 (T3959) — 2026-12-14

Alcance: commits 2ed100d..7b2c78a (HEAD c44fa4f), rama 024-pulido-ux-gestion-admin. Revisión estática de código (SAST manual); no se ejecutaron tests ni se editó src/tests/specs.

Archivos revisados: `src/infrastructure/http/registration-ticket.ts`, `src/infrastructure/http/routes/auth.routes.ts`, `src/application/use-cases/auth-use-cases.ts` (`RegisterUserUseCase.executeWithAccount`, `GetRegistrationStatusUseCase`), `src/infrastructure/http/app.ts:153`, `findLastActivityOfUser` (sqlite:500, postgres:326), `src/infrastructure/config/app-config.ts:377-380`.

## Dictamen global: APROBADO sin CRIT/ALTA. 0 CRIT, 0 ALTA, 1 MEDIA (deuda ya planificada), 2 BAJA, 3 INFO.

## Verificación por punto

1. Ausencia de enumeración — CUMPLE. `auth.routes.ts:50-55`: toda causa de fallo (cookie ausente, alterada, otra firma, versión errónea, vencida, cuenta inexistente, estado no de solicitud, consumida) converge en `accountStatus === null` y la MISMA rama: `clearRegistrationTicketCookie` + 404 `text/plain` con cuerpo fijo `Not Found`; las cabeceras `cache-control: no-store` y `vary: Cookie` se fijan antes de la bifurcación. El `Set-Cookie` de borrado es constante (Expires de época). `verify` devuelve `null` sin distinguir causa (registration-ticket.ts:42-49). Diferencia residual de latencia: el 404 con firma válida pero cuenta inexistente/consumida hace consulta a BD y el de firma inválida no; solo la observa quien ya posee un ticket firmado válido (ver INFO-1). La suite t3955 (línea 71) cubre ausente/alterada/otra firma/basura; no revisé la igualdad byte a byte de cabeceras en ejecución.
2. Atributos de cookie — CUMPLE. registration-ticket.ts:56: `httpOnly: true`, `sameSite: 'strict'`, `path: '/api/auth/registration-status'`, `maxAge` 14 d, `secure` = `cookieSecure` de la config (true en producción según el contrato de `RouteContext`; el valor concreto por entorno no se auditó aquí). El borrado repite path/sameSite/secure/httpOnly, por lo que el navegador lo casa con la cookie emitida. Path estrecho: el navegador no envía la cookie a ninguna otra ruta (reduce superficie CSRF/fuga); el borrado desde la respuesta de `/api/auth/login` funciona igual porque la cookie se identifica por nombre+path del Set-Cookie, no por la ruta de la petición.
3. Valor y HMAC — CUMPLE. `v1.<userId>.<exp>.<firma>`. La firma se recalcula siempre (incluso con valor ausente) y se compara con `timingSafeEqual` tras comprobar longitud (solo filtra longitud, pública). Se exigen 4 partes exactas, versión `v1`, `ID_PATTERN` `^[A-Za-z0-9_-]{1,64}$` (el id no puede contener `.`, sin ambigüedad de delimitador ni extensión de longitud), `exp` entero y vigente. La comparación es sobre la cadena base64url, por lo que variantes no canónicas no se aceptan. No es forjable sin la clave; un ticket de otra cuenta no sirve para esta: el `userId` va dentro del cuerpo firmado y el estado se consulta SIEMPRE por ese `userId` (no hay parámetro de cliente que lo sustituya; el GET no recibe query/body). Alterar userId invalida la firma. El 409 EMAIL-IN-USE no firma nada (punto 7).
4. Clave HKDF — ver abajo (MEDIA-1). La derivación es correcta: HKDF-SHA256, salt fija `argos-registration-ticket`, `info = argos|v1|registration-ticket`, 32 bytes, desde el hex de `ARGOS_AUDIT_HMAC_SECRET` (validado >= 32 bytes hex en `app-config.ts:379`, arranque cerrado). La clave queda no enumerable en el objeto.
5. Límite de purga — ver BAJA-1.
6. Rate limit — CUMPLE. `LoginIpRateLimiter` con 60/min por IP efectiva (`request.ip`, respeta el trust proxy configurado), consulta y registra ANTES de verificar y de tocar BD, de modo que también frena sondeos con cookie inválida; 429 con `Retry-After` (verificado por t3955 línea 113, no ejecutado por mí). Ver INFO-2.
7. 409 sin ticket — CUMPLE. `executeWithAccount` lanza `EmailInUseError` dentro de la transacción antes de devolver `userId` (auth-use-cases.ts:171); en la ruta, `setRegistrationTicketCookie` está después del `try/catch` que relanza (auth.routes.ts:30-39). Igual ocurre con 422/404 de invitación/USERNAME-TAKEN. El `userId` nunca viaja en el cuerpo (201 solo `accountStatus`). Cubierto por t3955 línea 40.

## Hallazgos

### MEDIA-1 — Clave del ticket derivada de `ARGOS_AUDIT_HMAC_SECRET` (interino) — NO es ALTA
Dictamen solicitado: la separación por propósito (HKDF con salt e info propios, `argos|v1|registration-ticket`) BASTA para no marcar ALTA mientras no exista `argos-master-key`. Razones: (a) el HMAC derivado es criptográficamente independiente del que usa la auditoría; un oráculo `hmacUserId(x, secret)` de la auditoría no permite producir firmas de ticket; (b) comprometer el secreto de auditoría ya compromete mucho más que este ticket (seudónimos de auditoría), y el ticket forjado solo concede lectura del estado (PENDING/APPROVED/REJECTED) de un id de cuenta que el atacante debería además conocer: no es sesión, no escribe, no devuelve datos personales (INV-024-004); (c) el secreto se valida con >= 32 bytes y falla cerrado. Se deja MEDIA (no BAJA) porque comparte secreto con otro propósito, contra la política de secretos dedicados (cf. el precedente 017 de la cuota por correo). Condiciones para cerrarla: Bloque O (T4170..T4176) debe migrar este ticket a la maestra. Observación: el enum cerrado de propósitos del Bloque O (`audit, share-ip, phone, scene-quota, invite, invite-email-enc, unsubscribe, suppression`) NO incluye `registration-ticket`, y su formato `argos|v1|<propósito>|k<N>` difiere del `info` actual; hay que añadirlo al enum (o fijarlo conscientemente). Al rotar, los tickets vigentes dejan de validar y responden el 404 uniforme: aceptable (solo implica reiniciar la espera en pantalla), sin necesidad de doble cálculo `_PREV`. Si se quisiera cerrar ya sin esperar, bastaría un secreto dedicado, pero no lo exijo.

### BAJA-1 — Ventana de reutilización de un valor copiado tras purga de sesiones
El consumo se deriva de `findLastActivityOfUser(userId) >= issuedAt` (auth-use-cases.ts:218-220; `MAX(last_activity_at)` de `sessions`). Si la política de retención elimina las filas de sesión de esa cuenta (o `deleteByUser`), un valor de cookie copiado vuelve a servir el estado hasta el vencimiento de 14 días. Impacto real bajo: requiere posesión previa del valor de una cookie HttpOnly/SameSite=Strict (XSS ya implicaría peor, acceso al dispositivo idem) y solo revela el estado de la propia solicitud, cuando ya fue consumida por un login legítimo. Además, la ventana solo existe si la retención de sesiones borra filas dentro de los 14 días posteriores al login; no verifiqué el plazo real de purga de `sessions` (no encontré job de purga de `sessions` de usuario en `maintenance-use-cases.ts` con el grep realizado; solo `deleteByUser` en baja de cuenta, tras la cual `findById` ya devuelve `null` y el 404 se mantiene). Mitigación sugerida si Neo la quiere (no bloqueante): garantizar que la purga de sesiones de usuario retiene >= 14 días, o dejar la propiedad documentada como riesgo aceptado. Veredicto: riesgo aceptable, documentarlo.

### BAJA-2 — Borrado de la cookie en cualquier login exitoso
`auth.routes.ts:72` borra la cookie del ticket en cualquier login con sesión, aunque sea de otra cuenta del mismo navegador. Solo efecto de UX (el ticket de «en revisión» de otra solicitud se pierde, recibiría 404). No es de seguridad; se menciona por completitud.

### INFO-1 — Canal lateral de latencia entre «firma válida, cuenta ausente» y «firma inválida»
Solo es observable con un ticket firmado válido (poseedor legítimo): no es un oráculo de enumeración para terceros. Sin acción.

### INFO-2 — El limitador cuenta TODAS las peticiones (también las 200)
60/min por IP efectiva incluye sondeos legítimos de la pantalla «en revisión»; en NAT compartido (oficinas, CGNAT) podrían producir 429 a usuarios legítimos. Sin acción de seguridad; Morpheus/Sati deben comprobar que el polling de la SPA queda holgado (< 60/min por IP) y que degrada bien con 429.

### INFO-3 — No hay revocación activa del ticket
Mientras la cuenta esté PENDING/REJECTED/APPROVED y sin login, la cookie sirve hasta 14 días. Es el diseño aceptado por Neo (D24-09 = B, sin tabla). Sin acción.

## Qué NO se verificó
- Ejecución real de las suites t3952/t3955/t3962 (no se corrieron tests por regla de la tarea) ni la igualdad byte a byte de cabeceras en tiempo de ejecución.
- Que `cookieSecure` sea true en el despliegue productivo (config/entorno, fuera del diff del bloque).
- La política y el plazo reales de retención de la tabla `sessions` de usuario (ver BAJA-1).
- Comportamiento de `@fastify/cookie` con cookies duplicadas del mismo nombre (se toma el primer valor; si es inválido responde 404 uniforme, sin impacto de seguridad).
- La capa SPA (T3954, T3963) y el alta con Google (fuera del alcance indicado).

FROM: /trinity
TO: Morpheus
STATUS: Validation Required
