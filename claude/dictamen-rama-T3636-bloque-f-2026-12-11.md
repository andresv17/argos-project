# Dictamen /rama — T3636: tratamiento del correo del invitado, `email_hash` y retención (Feature 023, Bloque F)

- Fecha: 2026-12-11 · Skill: /rama (subagente, modelo haiku) · Tarea: T3636 `[AUDIT]` (GH #76) · Dep: T3633
- Alcance: commits `362a759..b23b30a` (HEAD del momento de la auditoría puede tener commits posteriores; no revisados).
- Restricciones cumplidas: sin cambios en `src/`, `tests/` ni contratos; sin ejecutar suites; sin push; sin marcar `[x]`; sin escribir en `logos.json`.
- Estado: REVIEW. No es firma de Neo ni cierre de tarea. T3636 no se marca `[x]`.

## Veredicto: APROBADO CON CONDICIÓN

No hay hallazgos CRIT. Hay **1 ALTA** de gobierno (proveedor de correo decidido en código sin la decisión de Neo) y **5 MEDIA**. El código de tratamiento del correo (no persistencia en claro, no logs, no respuestas con el correo, migraciones sin columna de correo) cumple. Lo que falla es la retención (cutoff mal aplicado), la clave del HMAC (compartida, no rotable por separado), el borrado de cuenta (filas huérfanas que se apartan del diseño) y la exposición del token en la URL de la primera petición.

**No queda aprobada la activación de `EMAIL_DRIVER=resend` en ningún entorno** hasta cumplir las condiciones C-1 y C-2.

## Hechos verificados en disco (resumen)

| Requisito | Resultado | Evidencia |
|---|---|---|
| Correo en claro no persistido en `email_invitations` | PASS | Migraciones PG `0063_email_invitations_023.sql:5-20` y SQLite `0067_email_invitations_023.sql:5-20`: solo `email_hash CHECK length 64`; sin columna de correo |
| Correo en claro no persistido en `email_verification_tokens` | PASS | PG `0065_...sql:4-12` y SQLite `0069_...sql:4-12`: solo `email_hash` y `token_hash` |
| Sin `DEFAULT` que guarde datos personales | PASS | Único `DEFAULT` en 0063:17 y 0067:17: `resend_count INTEGER NOT NULL DEFAULT 0` |
| Migraciones 0064/0068 sin datos personales | PASS | Solo `ALTER TABLE oauth_flow_states ADD COLUMN invitation_id TEXT NULL` (0064:3, 0068:3) |
| Token guardado solo como hash | PASS | `email-invitation.ts:33` (`sha256Hex`); token de 32 bytes aleatorios (`SecureTokenPort`) |
| Correo en logs | PASS | Solo `reason` y `providerStatus`: `email-invitation-use-cases.ts:124`, `email-verification-use-cases.ts:76`; el adaptador no lee el cuerpo de respuesta (`resend-email-sender.adapter.ts:46`) |
| Correo en respuestas | PASS | `202 { received: true }` (`email-invitation-use-cases.ts:36`); listado con código de 8 caracteres (`:205`); validación devuelve solo nombre, usuario y vencimiento (`:277`) |
| Correo en auditoría | PASS | Ningún `recordAudit` en el código nuevo de invitaciones; la auditoría hashea la vista canónica sin `email` (`src/domain/audit/canonical-view.ts:11`) |
| Plantilla sin mascotas ni datos clínicos | PASS | `email-invitation-template.ts:36-47` y `:48-58`: solo invitador, enlace y vigencia |
| Remitente `no-reply@tipi.pet` | NO VERIFICABLE EN REPO / FALLA | No aparece en ningún archivo; `.env.example:93` deja `EMAIL_FROM=` vacío; `resend-email-sender.adapter.ts:13` pone de ejemplo `invitaciones@tipi.pet` |
| Clave HMAC separada y rotable | FALLA | Misma clave raíz `ARGOS_AUDIT_HMAC_SECRET` (ver M-2) |
| Retención conforme a lo documentado | FALLA parcial | Ver M-1 y B-2 |
| Secretos en el repo | PASS | Sin claves con prefijo `re_` en el código; `.env.example:89-93` solo placeholders |

---

## Hallazgos

### A-1 — ALTA · Proveedor de correo fijado en código sin decisión de Neo (T3624 pendiente)

- **Evidencia:**
  - `specs/023-invitaciones-carne-novedades-pulido/tasks.md:168`: `- [ ] T3624 [HUM] ... Neo decide el proveedor real después del veredicto de /merovingian (T3623)`. Sigue sin marcar.
  - `spec.md:36` (D23-03): "Hasta entonces solo adaptadores de prueba (nulo y memoria)".
  - `claude/veredicto-merovingian-T3623-proveedor-correo-2026-12-10.md:32`: Resend almacena datos en EE. UU.; línea 74: "Descartar por ahora para datos personales de la UE: Resend"; línea 72: recomienda Mailgun región UE.
  - `src/infrastructure/config/email-config.ts:4-5`: "No hay adaptador nulo en runtime"; `:10-27` solo admite `resend`.
  - `src/infrastructure/adapters/resend-email-sender.adapter.ts:9`: endpoint `https://api.resend.com/emails`.
- **Riesgo:** el código ya fija como único adaptador de runtime un proveedor que el veredicto de `/merovingian` descartó para datos de la UE, y que envía la dirección del invitado (dato personal de un tercero) a un proveedor de EE. UU. sin decisión registrada. Sin `EMAIL_DRIVER` no sale nada (fail-closed a 503), así que el riesgo es de decisión y no de fuga actual.
- **Condición:** ver C-1.

### M-1 — MEDIA · La purga de invitaciones conserva filas PENDING vencidas el doble del plazo

- **Evidencia:**
  - `src/application/use-cases/maintenance-use-cases.ts:487`: `purgeBefore(invitationCutoff, ...)` con `invitationCutoff = startedAt − ttlDays`.
  - PG `src/infrastructure/persistence/postgres/postgres-email-invitation-repository.ts:74`: `WHERE created_at <= $1 AND (status <> 'PENDING' OR expires_at <= $1)`. El mismo `$1` (el cutoff) sirve para `created_at` y para `expires_at`.
  - SQLite `sqlite-email-invitation-repository.ts:57` y `:99`: `purge.run(cutoff, cutoff, limit)`. Mismo problema.
  - En memoria `in-memory-email-invitation-repository.ts:68-69`: mismo criterio (tests).
  - Documentado en `maintenance-use-cases.ts:473`: "las PENDING ya vencidas con `created_at <= ahora − invitations.email.ttl_days`".
- **Efecto:** una PENDING emitida el día 0 con plazo de 7 días vence el día 7, pero solo se purga cuando `expires_at <= ahora − 7`, es decir, el día 14. El correo (`email_hash`) y la fila viven 7 días después del vencimiento, el doble del plazo que dice la documentación. Además, cada reenvío (`rotateToken`, que renueva `expires_at`) alarga la vida de la fila sin límite (ver B-3).
- **Corrección propuesta (keymaker, sin decisión de Neo):** en la purga, comparar `expires_at` con `now` (no con el cutoff): pasar `now` como segundo parámetro de `purgeBefore` o añadir un parámetro explícito. Alinear el comentario de `maintenance-use-cases.ts:473`. Añadir un caso de prueba de tres días sobre la PENDING vencida (no ejecutado aquí).

### M-2 — MEDIA · La clave del HMAC del correo no es separada ni rotable por separado

- **Evidencia:**
  - `src/application/use-cases/email-invitation-use-cases.ts:87-89`: `emailHash` usa `this.deps.auditHmacSecret`.
  - `email-verification-use-cases.ts:59` (hash al emitir) y `:99` (comparación al verificar); `email-invitation-signup.ts:27` y `:40` (comparación al registrarse).
  - `src/domain/invitations/email-invitation.ts:35-39`: la clave se deriva de `HMAC(secreto, 'email-invitation-v1')`. Es separación por etiqueta, no por secreto.
  - El mismo secreto alimenta los seudónimos de auditoría (`account-use-cases.ts:335`, `executorUserId: pseudonym` con `hmacUserId(..., auditHmacSecret)`) y el HMAC de IP por defecto (`src/infrastructure/http/app.ts:228`, `ipSecret: ... ?? deps.auditHmacSecret`).
  - No hay procedimiento de rotación para `ARGOS_AUDIT_HMAC_SECRET` que recalcule `email_hash` (a diferencia de `RotatePhoneHmacKeyUseCase`, `emergency-use-cases.ts:397`).
- **Riesgo:** un solo secreto protege tres usos. Si se compromete, un atacante con acceso a la base puede probar correos candidatos contra `email_hash`. Si se rota, las invitaciones PENDING y las verificaciones pendientes dejan de coincidir (404 en `email-verification-use-cases.ts:99` y en `signup.ts:27`) sin reparación posible.
- **Corrección propuesta:** un secreto propio (p. ej. `ARGOS_INVITE_HMAC_SECRET`) con versión en la fila (`hmac_key_version`) y barrido de recálculo, igual que la rotación de `PHONE_HMAC_KEY`. Requiere decisión de Neo (C-4).

### M-3 — MEDIA · La baja de cuenta deja filas con ids de ambas partes y el hash del correo, y se aparta del diseño

- **Evidencia:**
  - `src/application/use-cases/account-use-cases.ts:359`: al borrar la cuenta solo se hace `revokePendingByInviter(userId)`. Las filas CONSUMED y REVOKED no se tocan.
  - Las filas conservan `inviter_user_id` y `consumed_by_user_id` (ids de cuentas ya borradas) y `email_hash` del invitado. Ninguna FK las limpia: la migración dice "Sin clave foránea" (`0063_email_invitations_023.sql:3`).
  - `specs/023-invitaciones-carne-novedades-pulido/data-model.md:42` documenta `inviter_user_id` con `FK ON DELETE CASCADE`. La implementación no la tiene: diverge del diseño aprobado.
  - Lo que sí queda bien: `email_verification_tokens` sí cae en cascada (`0065:6` y `0069:6`), y SQLite tiene `foreign_keys` activo (`sqlite-database.ts:141`).
- **Riesgo:** tras la baja, durante hasta 7 días (ttl), un par de UUID que une invitador e invitado, y el `email_hash` del invitado sobreviven. Con M-1 el plazo puede ser mayor.
- **Corrección propuesta:** en `eraseAccountInTransaction` borrar en la misma transacción `WHERE inviter_user_id = ? OR consumed_by_user_id = ?` (o anular los ids y el hash). Alternativamente, restaurar la FK `ON DELETE CASCADE` que documenta `data-model.md`. La elección entre ambas es de Neo (C-5) porque cambia el diseño aprobado.

### M-4 — MEDIA · El token de invitación viaja en la consulta de la primera petición y queda en los registros de Cloud Run

- **Evidencia:**
  - `src/domain/invitations/email-invitation-template.ts:28`: `invitationLink` produce `/register?invite=<token>`.
  - `src/presentation/web/invite-link.ts:10-14` y `:2-3`: la SPA pasa el token a fragmento tras la carga, pero la petición inicial `GET /register?invite=...` llega al servidor con el token completo.
  - `terraform/logging.tf`: no hay exclusión para `/register`; las exclusiones existentes cubren `/invitees`, `/co-owner-invitees`, `/shared/`, etc.
  - Hallazgo independiente de `/trinity` (`claude/informe-trinity-T3634-bloque-f-2026-12-11.md`, T-1), que coincide con este.
- **Riesgo:** el token es una credencial de un solo uso que, junto con el correo del invitado, permite crear la cuenta. Quien lea los registros de Cloud Run (`httpRequest.requestUrl`) obtiene el token. Esto contradice la regla de 015 (token en fragmento, nunca en la ruta o en la consulta de una petición).
- **Corrección propuesta:** que la plantilla emita `/register#invite=<token>` (la SPA ya lee el fragmento) y, mientras existan correos antiguos, excluir `/register?invite=` en `terraform/logging.tf` (T3637, `/link`). Comprobar en el panel de Resend que el seguimiento de clics está desactivado: el repo no lo fija y un enlace redirigido expondría el token al proveedor (C-3).

### M-5 — MEDIA · Aviso de privacidad sin invitaciones por correo, sin proveedor y sin plazos

- **Evidencia:** `src/presentation/web/content/legal/privacy-content.ts` no menciona invitaciones por correo, verificación de correo, el proveedor de envío ni su transferencia a EE. UU. (búsqueda de «invitaci», «verificaci» y «Resend»: sin resultados relevantes). Los plazos de `email_invitations` (7 días por defecto) y de los tokens de verificación (30 días) tampoco aparecen.
- **Corrección propuesta:** añadir al bloque 12 (Privacidad) la finalidad, el destinatario (proveedor y su lugar de tratamiento), la retención y el derecho de supresión de estos datos. Revisar si el cambio exige bump de versión de consentimiento, como el aviso de IA (C-6).

### M-6 — MEDIA · El remitente `no-reply@tipi.pet` no está fijado en ninguna parte

- **Evidencia:** `.env.example:93` (`EMAIL_FROM=` vacío); `resend-email-sender.adapter.ts:13` (ejemplo `invitaciones@tipi.pet`); `email-config.ts:24-25` (sin valor por defecto). Ningún archivo del repo contiene `no-reply@tipi.pet`.
- **Riesgo:** un remitente distinto al pedido puede acabar en producción, y un remitente que responde a una persona sugiere un canal de contacto que no existe.
- **Corrección propuesta:** fijar `EMAIL_FROM=no-reply@tipi.pet` como secreto de Secret Manager en T3637 y corregir el ejemplo de `resend-email-sender.adapter.ts:13` (C-2).

### B-1 — BAJA · La plantilla incluye el usuario del invitador además del nombre

- **Evidencia:** `email-invitation-template.ts:32` (`username`), `:35` y `:39` (`who` = `nombre (@usuario)`).
- **Efecto:** la especificación pide solo el nombre del invitador y el enlace. El usuario es un identificador público de la cuenta, no es dato de mascota ni clínico. Se puede mantener si Neo lo acepta; si no, quitar `@usuario`.

### B-2 — BAJA · Los tokens de verificación se purgan con el mismo error de cutoff y su comentario no coincide

- **Evidencia:** `maintenance-use-cases.ts:492` usa `tokenCutoff` (30 días) como cutoff de `expires_at` (`postgres-email-verification-repository.ts:42`, `sqlite-email-verification-repository.ts:27`). Un token no consumido emitido el día 0 y vencido a las 24 h se purga el día 31, no el 30. El comentario de `:473-474` dice "consumidos o vencidos con más de 30 días", pero el criterio real es `created_at <= cutoff`.
- **Corrección propuesta:** la misma que M-1 (comparar `expires_at` con `now`) y alinear el comentario.

### B-3 — BAJA · Reenvíos sin tope por invitación: una PENDING puede seguir viva indefinidamente

- **Evidencia:** `email-invitation-use-cases.ts:217-235`: `ResendEmailInvitationUseCase` solo limita por IP y hora (`ipPerHour`); `resend_count` se incrementa pero nunca se comprueba. Cada reenvío renueva `expires_at` (`rotateToken`).
- **Efecto:** la retención de la fila y del `email_hash` no tiene techo. Coincide con el hallazgo T-2 de `/trinity` (abuso como relevo de correo). Recomendación: tope de `resend_count` (p. ej. 5) y enfriamiento por invitación. Es una decisión de producto de Neo si se quiere un tope distinto.

### B-4 — BAJA · Rango de `email.verification.ttl_hours` distinto del especificado

- **Evidencia:** `specs/023-invitaciones-carne-novedades-pulido/data-model.md:25` dice "entero 1..72". La implementación y el catálogo admiten 1..168 (`src/domain/platform/admin-parameter-catalog.ts:273`, `constraints: { min: 1, max: 168 }`; `email-verification-use-cases.ts:36`).
- **Corrección propuesta:** Neo decide cuál es el rango correcto y se alinea el otro lado (C-7). No afecta a la privacidad.

### I-1 a I-6 — INFO (verificado, sin acción)

- **I-1:** ninguna tabla nueva guarda el correo en claro (ver tabla de hechos).
- **I-2:** el registro de Fastify no registra cuerpos (`app.ts:104`), y el logger de producción oculta cookies (`server.ts:57`). Los errores de envío se registran sin correo ni token.
- **I-3:** los parámetros de `/admin` y las claves nuevas no contienen datos personales (`email-invitation-use-cases.ts:53-61`; el catálogo solo guarda números y el interruptor de pausa).
- **I-4:** `invitedBy` en `/admin` es el nombre de usuario del invitador, no el correo (`admin-registration-use-cases.ts`, diff de 5B). Solo existe mientras la fila no se haya purgado.
- **I-5:** la purga de invitaciones y de tokens lee el ttl en cada pasada (`maintenance-use-cases.ts:483`) y el rango 1..30 se valida (`email-invitation-use-cases.ts:56`).
- **I-6:** la plantilla de verificación no lleva datos de la cuenta ni del correo; el token va en fragmento (`email-invitation-template.ts:63`).

---

## Preguntas de la auditoría (respuesta breve)

1. **Qué datos guarda `email_invitations` y `email_verification_tokens`:** hashes (token SHA-256, correo HMAC), ids de invitador e invitado (sin FK), estado, fechas, contexto (hogar o mascota, sin dato personal). Ningún correo ni token en claro. La verificación de correo tiene además `user_id` con cascada.
2. **Retención:** ver M-1 (criterio que deja el doble del plazo) y B-2 (tokens). Plazo de `invitations.email.ttl_days` leído en cada pasada: correcto. Ventana de 30 días de tokens: coherente con REQ-APR9-007 (solicitudes de registro purgadas a 30 días, `specs/009-aprobacion-admin-correo/tasks.md:129`).
3. **Derecho de supresión:** la cuenta del invitador revoca sus PENDING (`:359`), pero conserva las CONSUMED y REVOKED con su id hasta la purga (M-3). La cuenta del invitado no limpia la fila que consumió (M-3). El vínculo `consumed_by_user_id` identifica a alguien solo mientras existan las dos cuentas o la fila; tras la baja queda un UUID sin persona asociada durante el plazo de purga.
4. **Auditoría de `/admin`:** ningún registro nuevo guarda el correo (I-4).
5. **Migraciones:** sin columna de correo en claro ni default que guarde datos personales (tabla de hechos).
6. **Resend:** el cuerpo lleva nombre, usuario, enlace y vigencia; sin mascotas ni datos clínicos (I-6). El remitente no está fijado (M-6). Resend almacena datos en EE. UU. (A-1).

## Condiciones (para dejar de ser "con condición")

| # | Condición | Responsable | Momento |
|---|---|---|---|
| C-1 | Decisión de Neo sobre el proveedor (T3624, D23-03): aceptar Resend con almacenamiento en EE. UU. y DPA/SCC, o cambiar a Mailgun región UE o SES UE según el veredicto de `/merovingian`. Hasta entonces, `EMAIL_DRIVER` no se define en ningún entorno. | Neo (Nivel 2) | Antes de cualquier `EMAIL_DRIVER=resend` |
| C-2 | Corregir M-1 (cutoff de `expires_at`), B-2 y M-6 (remitente `no-reply@tipi.pet` y ejemplo del adaptador). | `/keymaker` | Antes del PR de cierre |
| C-3 | Corregir M-4: plantilla a fragmento y exclusión de logs de `/register?invite=` en `terraform/logging.tf`; comprobar que el seguimiento de clics de Resend está desactivado. | `/keymaker` + `/link` (T3637) · Neo confirma la configuración del proveedor | Antes de producción |
| C-4 | Decidir si M-2 se corrige con un secreto propio y rotación (recomendado) o se acepta el secreto compartido por escrito. | Neo | Antes de producción |
| C-5 | Corregir M-3: borrado o anulación de filas en la baja de cuenta, o restaurar la FK `ON DELETE CASCADE` de `data-model.md:42`. | `/keymaker`; Neo decide si se aparta del diseño | Antes del PR de cierre |
| C-6 | Actualizar el aviso de privacidad (M-5) y decidir si exige bump de versión de consentimiento. | `/keymaker` (texto) · Neo firma el texto legal | Antes de producción |
| C-7 | Alinear el rango de `email.verification.ttl_hours` (B-4) y decidir sobre `@usuario` (B-1) y el tope de reenvíos (B-3). | Neo | Antes del PR de cierre (B-1 y B-3 pueden quedar como diferidos aceptados) |

## Requiere firma de Neo (TO: Neo (Andrés Vallejo — Level 2))

1. **Proveedor de correo (T3624, D23-03)** y aceptación de DPA/SCC y del almacenamiento en EE. UU. de Resend, o elección alternativa. Es dependencia externa de Nivel 2 y no la autoriza ningún agente.
2. **Estrategia de la clave HMAC** (M-2): secreto propio con rotación, o aceptación escrita del secreto compartido.
3. **Baja de cuenta** (M-3): diseño (FK cascada o borrado explícito).
4. **Aviso de privacidad** (M-5) y bump de consentimiento si procede.
5. **Remitente** `no-reply@tipi.pet` y su configuración DNS/Secret Manager (T3637).
6. **Configuración de seguimiento de clics** en Resend (M-4), que solo Neo puede comprobar en el panel.
7. Rangos y topes pendientes (B-1, B-3, B-4).

Ninguno de estos puntos se resuelve por código. T3636 no se marca `[x]`; lo decide Neo.

## Verificación de no-interferencia

- `git status --short src tests specs/023-invitaciones-carne-novedades-pulido/contracts` no muestra cambios hechos por esta auditoría.
- No se ejecutaron suites ni gates. No se escribió en `logos.json`. No hubo push.

## Hechos de referencia

- Commits auditados: `362a759` (T3625) a `b23b30a` (compilación v45 de 0.1.1 y 1.15.4).
- Migraciones: PG `0063`, `0064`, `0065`; SQLite `0067`, `0068`, `0069`.
- Veredicto de proveedor: `claude/veredicto-merovingian-T3623-proveedor-correo-2026-12-10.md`.
- Informe de `/trinity` que coincide en M-4: `claude/informe-trinity-T3634-bloque-f-2026-12-11.md`.
- Dictamen previo de referencia (formato): `claude/dictamen-rama-D2-escena-66-2026-12-10.md`.

RECOMMENDED NEXT STEP: Neo (Andrés Vallejo — Level 2) decide C-1 (proveedor, T3624) y C-4 (clave HMAC); después `/keymaker` aplica C-2, C-3, C-5 y C-6 antes del PR de cierre; T3636 queda en REVIEW hasta entonces.
