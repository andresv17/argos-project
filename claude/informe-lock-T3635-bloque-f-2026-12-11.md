# Informe de lock — T3635 (feature 023, Bloque F): casos límite de invitaciones por correo

- **Rol:** `/lock` (Commander Lock, Anti-Bias Lens) · **Fecha:** 2026-12-11 · **Tarea:** T3635 `[AUDIT] [GH:#76]`
- **Alcance:** commits `362a759..b23b30a` (Bloque F: T3625 a T3633, 4B, 5B, T3810..T3812, retención, compilación v45).
- **Restricciones respetadas:** sin cambios en `src/`, `tests/` ni contratos; sin push; sin `[x]` en `tasks.md`; sin escritura en `logos.json`; sin ejecución de suites de tests (solo lectura de código con `git`, `grep` y `sed`).
- **Fuentes leídas:** `claude/registro-proceso-argos.md`, `claude/entorno-y-lecciones.md`, línea T3635 de `tasks.md`, `spec.md` (EDGE-023-001..022, INV-023-003..010, REQ-INV23-*), y el código citado abajo.

## 1. Resumen por severidad

| Severidad | Cantidad | Hallazgos |
|---|---|---|
| CRIT | 0 | — |
| **ALTA** | **1** | H-01 (reenvío revive invitaciones vencidas y salta el tope por persona) |
| MEDIA | 4 | H-02, H-03, H-04, H-05 |
| BAJA | 4 | H-06, H-07, H-08, H-10 |
| INFO | 1 | H-09 |

**Hay un caso ALTA (H-01) y ningún CRIT.** Los casos de consumo concurrente, baja del invitador y cambio de correo durante la verificación están cubiertos por el código (sección 3).

## 2. Hallazgos

### H-01 — ALTA — El reenvío revive invitaciones vencidas y salta el tope por persona

- **Escenario (entrada y estado):** el invitador `U` tiene `invitations.email.max_active_per_user = 10` (defecto) con 10 invitaciones `PENDING` vigentes. Su invitación `A` (correo `x@dominio.com`) se creó hace 8 días con `ttl_days = 7`, así que está `PENDING` con `expires_at` en el pasado. Se pulsa «Reenviar» sobre `A`, se escribe `x@dominio.com`.
- **Resultado esperado:** `404 ERR-INV23-NOT-FOUND` (EDGE-023-002: token vencido = mensaje uniforme; EDGE-023-021: reenvío «con límite»). Tope por persona de 10 activas (REQ-INV23-009). No se envía correo.
- **Resultado real:**
  - `ResendEmailInvitationUseCase.execute` (`src/application/use-cases/email-invitation-use-cases.ts:224-226`) comprueba solo `status === 'PENDING'`, `inviterUserId` y el hash del correo. **No comprueba `expiresAt > now`.**
  - No aplica el tope de activas: `countActiveByInviter` solo aparece en el envío (`email-invitation-use-cases.ts:179`), no en el reenvío (líneas 217-235).
  - `rotateToken` (`src/infrastructure/persistence/postgres/postgres-email-invitation-repository.ts:53`) hace `UPDATE … WHERE id = $4 AND status = 'PENDING'`, sin `expires_at`. Renueva `expires_at = now + ttl` y el token queda vivo otra vez. La sentencia de SQLite (`sqlite-email-invitation-repository.ts:80-82`) sigue el mismo criterio (no releí la sentencia SQL completa).
  - La UI no filtra el botón por estado: «Reenviar» se muestra también en «Vencida» (`src/presentation/web/components/EmailInvitations.tsx:144-146`; ningún filtro por `EXPIRED` en las líneas 114-122).
  - Consecuencia: `A` vuelve a ser activa (el conteo sube a 11 con 10 vigentes), y el invitador puede repetir la operación con cada invitación vencida. El único límite que queda es el limitador por IP compartido con el envío (20/h por defecto, `email-invitation-use-cases.ts:223`), que no es un tope por invitación (`resendCount` se incrementa en el repositorio y nunca se compara).
- **Mitigación determinista propuesta:** en el reenvío, exigir `row.expiresAt > now` (si no, el mismo 404) y comprobar `countActiveByInviter < maxActive` antes de rotar, dentro de la misma transacción. Añadir un límite explícito de `resendCount` por invitación si EDGE-023-021 lo exige. Ocultar «Reenviar» en estado «Vencida».
- **Para `/architect`:** la regla de vigencia del reenvío no está en `spec.md` con esa precisión; conviene formalizarla como EDGE nuevo antes del arreglo.

### H-02 — MEDIA — La verificación de correo falla abierta si no hay remitente

- **Escenario:** `email.verification_required = true`, y `deps.email` no está conectado (remitente ausente o mal configurado). Alta con contraseña.
- **Resultado esperado:** el registro emite un token de verificación y la cuenta no se aprueba sin verificar (D23-19; REQ-AUT23-010; ERR-AUTH23-EMAIL-NOT-VERIFIED en `/admin`).
- **Resultado real:** `issueEmailVerification` devuelve `null` en cuanto `deps.email === undefined` (`src/application/use-cases/email-verification-use-cases.ts:52`). El alta sigue adelante sin fila en `email_verification_tokens` (llamada desde `RegisterUserUseCase`, `src/application/use-cases/auth-use-cases.ts:184`). La puerta de aprobación exige `hasAny(account.id)` (`src/application/use-cases/admin-registration-use-cases.ts:134`): sin filas, no bloquea. Resultado: cuenta aprobable sin verificar, con el interruptor encendido.
- **Notas:** el riesgo depende de configuración (T3637 dice que Neo enciende el interruptor solo con envío real), pero el código no cierra la vía. Mitigación: si `required` está activo y no hay remitente, rechazar el alta con un error de servicio, o marcar la cuenta como «verificación pendiente» en lugar de depender de la existencia de filas.

### H-03 — MEDIA — La purga borra invitaciones consumidas por `created_at`, y se pierde «Invitado por X» de un alta pendiente de aprobación

- **Escenario:** invitación `B` creada el día 0 (`ttl = 7`). Se reenvía el día 6 (`rotateToken` renueva `expires_at` a día 13; `created_at` no cambia). El invitado se registra el día 10 → `B` queda `CONSUMED` y la cuenta espera aprobación. Mantenimiento el día 11.
- **Resultado esperado:** la fila de consumo se conserva mientras la cuenta siga en Solicitudes (REQ-INV23-008: «Invitado por X»).
- **Resultado real:** la purga borra filas terminales con `created_at <= ahora − ttl_days` (`src/infrastructure/persistence/postgres/postgres-email-invitation-repository.ts:74`; cálculo del corte en `src/application/use-cases/maintenance-use-cases.ts:484`, con la función en la línea 478). Con `created_at` del día 0 y corte del día 4, `B` se borra el día 11 aunque se consumió el día 10. El rótulo «Invitado por X» (`listInvitersOfConsumers`, repositorio líneas 68-72; commit 0eb4ab2) desaparece antes de la aprobación. Es la clase «purga mientras alguien la usa»: no hay corrupción de datos, pero sí pérdida de contexto de un alta en curso.
- **Mitigación:** retener la terminal según `consumed_at`/fecha de cierre (p. ej. `COALESCE(consumed_at, created_at) <= corte`), o bien ligar el rótulo a la cuenta antes de purgar. Para `/architect`: la retención de REQ-INV23-010 dice «createdAt»; confirmar si Neo quiere esa semántica.
- **Lo que no es fallo:** la purga nunca borra una `PENDING` vigente (el corte es ≤ ahora y la condición exige `expires_at <= corte` para `PENDING`, línea 74). Ver caso (2).

### H-04 — MEDIA — La pausa de envíos no cubre los correos de verificación

- **Escenario:** `email.sending_paused = true` (interruptor de emergencia por abuso) y `email.verification_required = true`. Se registran cuentas con correos ajenos.
- **Resultado esperado:** la pausa detiene los envíos del módulo (REQ-INV23-009: «interruptor de pausa de envíos en caliente»; D23-01 lo fija como límite de alcance).
- **Resultado real:** `sending_paused` se lee solo en `readEmailInvitationParameters` (`src/application/use-cases/email-invitation-use-cases.ts:59`) y en `assertSendingAllowed` (líneas 149-151). `readEmailVerificationParameters` (`email-verification-use-cases.ts:31-38`), `issueEmailVerification` (líneas 50-66) y `deliverEmailVerification` (líneas 69-81) no lo consultan. El alta sigue enviando verificaciones a cualquier correo, y el reenvío de verificación solo tiene un límite por IP de 10/h (`email-verification-use-cases.ts:112`), sin tope por cuenta.
- **Caveat de alcance:** si la pausa se define solo para invitaciones (D23-01), esto es decisión de Neo y no fallo de implementación. Se marca MEDIA porque la pausa es el único freno en caliente del correo y hoy no frena la vía más abierta (el alta anónima con verificación activa). Pendiente de decisión de Neo.

### H-05 — MEDIA — Co-propiedad con un solo titular: la invitación de 7 días corre desde el alta, no desde la aprobación

- **Escenario:** la mascota tiene un solo titular (el invitador). Invitación por correo como co-propietario el día 0. El invitado se registra el día 0 y la cuenta queda `PENDING_APPROVAL`. El administrador la aprueba el día 8.
- **Resultado esperado:** la invitación de co-propiedad sigue disponible tras la aprobación (la cuenta no puede aceptar nada antes de aprobarse).
- **Resultado real:** `linkCoOwner` fija `expiresAt = now + CO_OWNER_INVITE_TTL_DAYS` (`src/application/use-cases/email-invitation-context.ts:59`) con `now` del alta. `CO_OWNER_INVITE_TTL_DAYS = 7` (`src/domain/platform/feature-012-limits.ts:11`). Si la aprobación tarda más de 7 días, la invitación nace ya vencida. Pendiente de confirmar: no he verificado la comprobación de `expiresAt` en la aceptación de co-propiedad (no lo he leído fuera de este alcance); si esa comprobación no existe, el efecto es el mismo.
- **Mitigación:** fijar `expiresAt` en la aprobación, o no vencer mientras la cuenta esté `PENDING_APPROVAL`. Decisión de producto para Neo si la aprobación puede tardar más de 7 días (REQ-APR9-007 conserva `PENDING` 30 días).

### H-06 — BAJA — Co-propiedad con varios titulares: la invitación se consume y nada se crea, sin aviso

- **Escenario:** la mascota tiene dos titulares `ACTIVE`. El invitado con invitación de co-propiedad se registra.
- **Resultado esperado:** según EDGE del contexto (`email-invitation-context.ts` cabecera: «si el contexto ya no es válido… no se crea nada, la cuenta nace igual»): la cuenta nace y no se crea co-propiedad. Esto es el comportamiento previsto.
- **Resultado real:** la invitación se consume en la misma transacción del alta (`email-invitation-signup.ts:32-35`), y `linkCoOwner` retorna en silencio porque hay un titular `ACTIVE` (`email-invitation-context.ts:44-45`). Ni el invitado ni el invitador reciben señal; el invitador ve `CONSUMED`, igual que un éxito.
- **Severidad BAJA:** comportamiento según spec, pero con token gastado y sin rastro visible. Mitigación: registrar en Solicitudes del titular un aviso «invitación aceptada sin efecto» o no consumir hasta resolver.

### H-07 — BAJA — La pausa no se reevalúa en el envío diferido (ventana en vuelo)

- **Escenario:** la invitación se acepta con la pausa apagada; el correo queda programado y el interruptor se enciende antes de que corra la tarea.
- **Resultado esperado:** un envío posterior a la pausa no sale.
- **Resultado real:** `deliverAfterResponse` no vuelve a comprobar `sendingPaused` (`src/application/use-cases/email-invitation-use-cases.ts:116-129`). La tarea corre en `setImmediate` con un plazo de 2 s (`src/infrastructure/http/server.ts:216-221`). Ventana: un turno del bucle de eventos más la latencia del proveedor ya iniciada.
- **Severidad BAJA:** ventana de milisegundos a segundos. Mitigación opcional: volver a leer la pausa dentro de la tarea justo antes de `send`.

### H-08 — BAJA — `now` se fija antes del candado: la vigencia se evalúa con un reloj anterior a la espera

- **Escenario:** un token vence durante la espera del candado global de escritura en el alta.
- **Resultado esperado:** el alta rechaza un token vencido en el momento de consumirlo.
- **Resultado real:** `RegisterUserUseCase` fija `now` antes de `runInTransaction` (`src/application/use-cases/auth-use-cases.ts:150`). El `UPDATE` de consumo compara `expires_at > $1` con ese `now` antiguo (`src/infrastructure/persistence/postgres/postgres-email-invitation-repository.ts:61`). Si la espera del candado (`pg_advisory_xact_lock`, `postgres-unit-of-work.ts:99`) dura lo suficiente, se acepta un token ya vencido.
- **Severidad BAJA:** la ventana es la espera del candado (acotada por `lock_timeout`). Mitigación: tomar `now` dentro de la transacción tras el candado.

### H-09 — INFO — Límites por usuario y por IP (tope a 0 o a 1000)

- **Tope 0:** el catálogo lo rechaza (`src/domain/platform/admin-parameter-catalog.ts:264`, `min: 1`). Si una fila llegara a tener 0 por otra vía, `canonicalInt` (`email-invitation-use-cases.ts:50`) cae en silencio al defecto 20 (línea 58). Sin efecto práctico si el catálogo se respeta.
- **Tope 1000:** aceptado (`admin-parameter-catalog.ts:264`). Cada consumo filtra la lista de eventos de la IP (`src/infrastructure/http/email-invitation-rate-limit.ts:34`), que está acotada a 1000 entradas: coste aceptable.
- **Por instancia:** el limitador vive en memoria por proceso (`email-invitation-rate-limit.ts:26-41`). Con `max_instance_count = 2` el tope efectivo es ×2. Es la regla S-3 ya registrada en `claude/entorno-y-lecciones.md`; sin cambio.
- **Caso de tope por persona a 0 o 1000:** el tope de activas se aplica solo en el envío; el bypass del reenvío es H-01.

### H-10 — BAJA — Ventana de purga de tokens de verificación frente a la aprobación

- **Escenario:** cuenta `PENDING` registrada el día 0 con verificación pendiente, que sigue sin aprobarse el día 30.
- **Resultado real:** la purga de `email_verification_tokens` borra tokens con `created_at <= corte` y consumidos o vencidos (`postgres-email-verification-repository.ts:41-44`, ventana 30 días). Tras esa purga, `hasAny` deja de bloquear la aprobación (`admin-registration-use-cases.ts:134`). Hoy coincide con la purga de `PENDING` a los 30 días (REQ-APR9-007), pero si el orden de mantenimiento deja la cuenta viva un ciclo más, la aprobación no queda bloqueada.
- **Severidad BAJA.** Mitigación: bloquear la aprobación por `emailVerifiedAt` y no por la existencia de tokens.

## 3. Casos del encargo (1) a (9)

| # | Caso | Estado | Evidencia (archivo:línea) |
|---|---|---|---|
| 1a | Dos reenvíos seguidos: el token anterior queda muerto | **Cubierto** | `postgres-email-invitation-repository.ts:53` sustituye `token_hash`; `email-invitation-use-cases.ts:258-262` no lo encuentra → 404 |
| 1b | Token viejo que sigue vivo tras reenvío | **Cubierto** | Mismo punto; el hash anterior no se conserva |
| 1c | Carrera reenvío frente a consumo | **Cubierto** | Escrituras serializadas (`postgres-unit-of-work.ts:99`); `consume` (repo:61) y `rotateToken` (repo:53) exigen `PENDING`; el perdedor recibe 404 (`email-invitation-use-cases.ts:228`) |
| 1d | Reenvío de una invitación vencida | **Fallo** | H-01 (ALTA) |
| 2a | Vence durante el registro | **Cubierto** en lo principal | Mismo `now` en la búsqueda y el consumo (`auth-use-cases.ts:150`, `email-invitation-signup.ts:26`, `:33`); el margen residual es H-08 (BAJA) |
| 2b | Purga mientras alguien la usa | **Cubierto** | `postgres-email-invitation-repository.ts:74` borra solo terminales o `PENDING` con `expires_at <= corte <= ahora`; una `PENDING` vigente no se borra; el consumo posterior da 0 filas → 404 |
| 2c | Purga de terminales que aún importan a la cuenta | **Fallo** | H-03 (MEDIA) |
| 3 | Baja del invitador con invitaciones en curso | **Cubierto** | `account-use-cases.ts:359` revoca las `PENDING` en la misma transacción, antes de `users.delete` (línea 408). Única ruta de baja encontrada (`grep`). Una consumida antes de la baja queda `CONSUMED` (no se revoca) y su contexto falla sin efecto (`email-invitation-context.ts:42`, invitador ya no principal). Residual sin fallo |
| 4a | Co-propiedad con varios titulares | **Cubierto con aviso** | `email-invitation-context.ts:42, 44-45, 47`: no crea nada; H-06 (BAJA) por el consumo silencioso |
| 4b | Titular único tras el alta | **Fallo** | H-05 (MEDIA): vencimiento de 7 días desde el alta |
| 5 | Doble consumo concurrente del mismo token | **Cubierto** | `UPDATE … WHERE status = 'PENDING' AND expires_at > $1` (repo:61); SQLite con `changes === 1` (`sqlite-email-invitation-repository.ts:86-88`); el perdedor lanza 404 dentro de la transacción (`email-invitation-signup.ts:33`) y revierte la cuenta |
| 6 | Correo que cambia durante la verificación | **Cubierto** | `account-use-cases.ts:91-104` limpia la verificación e invalida los tokens (también con la verificación apagada, líneas 103-104). El enlace del correo anterior falla por hash (`email-verification-use-cases.ts:99`) → 404 |
| 7 | Límites por usuario y por IP (0 o 1000) | **Cubierto con INFO** | H-09. El bypass por reenvío es H-01 |
| 8 | `sending_paused` con envíos en curso | **Fallo parcial** | H-07 (BAJA, ventana en vuelo) y H-04 (MEDIA, la verificación no lo respeta) |
| 9a | Google con correo distinto al invitado | **Cubierto** | `requireInvitationById` compara el hash (`email-invitation-signup.ts:38-41`) en el paso de login y en `ChooseGoogleUsername`; 404 uniforme |
| 9b | Google con correo sin verificar | **Cubierto** | `google-oidc-verify.ts:177` exige `email_verified === true` |
| 9c | Consumo del alta Google y cambio de correo | **Cubierto** | El consumo va en la misma transacción que el alta (`google-auth-use-cases.ts`, `ChooseGoogleUsername`) |

## 4. Límites de este informe

- No ejecuté suites ni gates (encargo explícito). Los hallazgos son de lectura del código en el alcance indicado.
- No releí la sentencia SQL completa de `rotate` y `consume` en SQLite (`sqlite-email-invitation-repository.ts`); la conclusión sobre SQLite se apoya en el `changes === 1` que sí leí.
- No verifiqué la comprobación de `expiresAt` en la aceptación de co-propiedad (H-05).
- H-04 depende de si Neo quiere que la pausa cubra la verificación (alcance D23-01).

## 5. Recomendación

- **H-01 es ALTA:** corregir antes de que `/oracle` valide el bloque F. Es un cambio de código en `src/application/use-cases/email-invitation-use-cases.ts` (reenvío) y de UI en `EmailInvitations.tsx`; lo ejecuta `/keymaker`, no este informe.
- Las MEDIA (H-02, H-03, H-04, H-05) requieren decisión de Neo en dos casos (H-04 alcance de pausa; H-05 duración de la aprobación) y corrección directa en otros (H-02 fail-open; H-03 retención).
- Las BAJA e INFO no bloquean.
