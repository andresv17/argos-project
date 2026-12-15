# Bitácora Incremental — The Architect (`/architect` — Arquitecto SDD)

> **Regla Write-Ahead Log:** Cada vez que `/architect` tome una decisión (`CC-*`), modifique `spec.md`, `plan.md`, `.specify/memory/constitution.md` o `contracts/**`, debe añadir una entrada fechada al final de este archivo antes de responder en el chat.

---

> Rotada el 2026-12-13 (cierre 023). Entradas completas en claude/archivo/log-architect-hasta-023-2026-12-13.md. Esta bitácora conserva las últimas 200 líneas.

- Dos opciones para Neo (a: 0.5.1 alinea contrato al runtime; b: runtime a planos). Recomendada (a). Sin cambios en contratos/src/tests, sin firma, sin [x], sin commit.

## 2026-12-10 — ai-assistant 0.5.1 DRAFT (errata de 0.5.0; orden de Neo, opcion a)
- Creado `contracts/openapi/ai-assistant-0.5.1.openapi.yaml` DRAFT (approval null, previous_approval T3532, supersedes 0.5.0, PATCH): `AssistantStatusDelta` = base 0.1.0 (quota, consentRequired, noticeVersion, globalCapReached, limits) + monthlyQuota/monthlyRemaining required; descripcion «enmienda sobre 0.1.0». 0.5.0 sin editar.
- Duplicado getAssistantStatus: reemplazo explicito en x-sdd-derived (c) como ai-consent 0.2.0 vs 0.1.0; la rama 023 compila solo 0.5.1 para esa ruta; schema con nombre distinto de AssistantStatus.
- tasks.md: T3824 [CONTRACT] firma de Neo (sin [x]); T3534 Dep: T3533, T3824. README con fila 0.5.1 DRAFT. Sin src/tests/scripts/generated, sin commit.

## 2026-12-10 — /architect 023 Bloque C: resolucion propuesta de las 5 preguntas del diagnostico T3570 (sin firma)
- Propuestas: (1) bloquear con ERR-ACCOUNT-OWNS-SHARED-* (409); (2) accepted_at NULL en cuentas previas a 0020; (3) username_key = NFKD sin marcas, minusculas, sin espacios (el charset valido ya es [a-z0-9._-], asi que coincide con lower()); (4) REJECTED no entra a la traza; (5) baja admin: SUPER_ADMIN + step-up + confirmUsername + reason enum + auditoria opaca.
- admin-users 0.1.0 DRAFT ajustado (deactivateUser: confirmUsername, reason, 404/409/422; x-sdd-derived e,f; change_note). YAML parsea. Sin src/tests/otros contratos, sin firma, sin [x], sin commit. Requiere decision de Neo en T3572.

## 2026-12-10 — /architect 023 Bloque C: decisiones de Neo aplicadas a admin-users 0.1.0 DRAFT (sin firma)
- Contrato: status solo ACTIVE/INACTIVE/ALL; paginación por cursor con total; sin ageYears; revocar sesiones y desbloquear = dos operaciones (unlockUserAccount nueva); deactivateUser +stepUpGrantId, 403 genérico, 429; x-sdd-derived g (step-up) y h (REJECTED fuera).
- spec REQ-USR23-001/002/008/010/012, data-model (accepted_at NULL, REJECTED), tasks T3571/T3573/T3575/T3576/T3578/T3579/T3586 propagados; ningún [ ] cambia. YAML parsea; verify-traceability --feature 023 = 0. Sin src/tests/commit.
- Hallazgos: el step-up vigente (012 stepUpAdminDispute; 015 createGovernanceStepUp) no tiene acción deactivate_user (enum 015 cerrado); age_years_at_exit sigue en D23-05 (a).

## 2026-12-10 — Enmienda admin-governance 0.4.0 DRAFT + retiro age_years_at_exit (decisión de Neo, Nivel 2)
- Creado `specs/023-.../contracts/openapi/admin-governance-0.4.0.openapi.yaml` (DRAFT, sin firma): +`deactivate_user` en StepUpAction de createGovernanceStepUp; grant un solo uso, 5 min, 403 genérico sin código de catálogo. Versión 0.4.0 (no 0.2.0) porque 015 ya está en 0.3.0.
- `age_years_at_exit` retirado de spec.md (D23-05 a) y data-model.md (`user_existence_trace`); no estaba en admin-users-0.1.0 ni tasks.md. Persiste en research.md (líneas ~79-95, T3573): no tocado, pendiente de decisión.
- tasks.md T3578: nota con la referencia a la enmienda; ningún `[ ]` cambiado. YAML parsea (ruby); verify-traceability --feature 023 = 0.
- 2026-12-10 architect: governance-0.4.0 inline GovernanceStepUpGrant; research.md sin age_years_at_exit; T3573 ya sin edad (D23-23). Sin commit.

## 2026-12-10 — admin-users 0.1.1 DRAFT (tras informe keymaker bcef8a0)
- Creado `specs/023-.../contracts/openapi/admin-users-0.1.1.openapi.yaml` (DRAFT, approval null, amends 0.1.0): +userRef, +locked en AdminUserSummary; 403 de rol = ERR-ADM11-ROLE-NOT-AUTHORIZED; roles OPERATIONS/SUPER_ONLY; 409 unlock = ERR-ADM11-INVALID-TRANSITION (sin código nuevo, la spec no lo exige).
- Creado `contracts/decisiones-admin-users-0.1.1.md`: D-1 «ADMIN» inexistente en roles reales (= OPERATOR), D-2 cambio forzado de clave (flag + sesión restringida, enmienda de auth aparte), D-3 firma. YAML ok (ruby); verify-traceability --feature 023 ver registro. Sin commit.
## 2026-12-10 — T3583 fix ALTA documental `deleted_at` -> `removed_at`
- spec.md:59 (D23-05 a), data-model.md:21 y :23, research.md:86-87 corregidos a `removed_at` (alineado con migraciones 0059/0063 y guardia T542). Sin tocar contratos, src/ ni tests/.
- grep deleted_at en specs/023 = 0 resultados; verify-traceability --feature 023 exit 0. Sin commit.

## 2026-12-10 — Enmiendas DRAFT D-2 y step-up reset_password (ordenes de Neo via Logos)
- Creados `auth-registration-0.5.0.openapi.yaml` (loginLocal 200 + passwordChangeRequired, POST /account/password/temporary, sesion restringida 24 h, 403 ERR-ACC-FORBIDDEN) y `admin-governance-0.4.1.openapi.yaml` (+reset_password). Ambos DRAFT approval null; 0.4.0 APPROVED sin editar.
- spec D23-11: nota ADMIN = OPERATOR (D-1). tasks T3578/T3579/T3580: notas de dependencia, sin cambiar [ ]/[x]. README anotado. YAML ok; traceability 023 ver registro. Sin commit.

## 2026-12-10 — admin-users 0.1.2 DRAFT (step-up del reset de clave) + tareas de firma
- Creado `contracts/openapi/admin-users-0.1.2.openapi.yaml` (DRAFT, approval null, amenda 0.1.1 APPROVED): `adminResetUserPassword` exige `stepUpGrantId` (accion `reset_password` de governance 0.4.1); +403 generico y +429; respuesta 200/409 igual. YAML ok (ruby).
- tasks.md: nuevas T3825 (firma auth-registration 0.5.0), T3826 (governance 0.4.1), T3827 (admin-users 0.1.2), `[ ]`, al final del bloque C; README anotado. verify-traceability --feature 023 ver registro. Sin commit, sin firma.

## 2026-12-10 — data-model: columnas de clave temporal (H-RAMA-T3579-01)
- data-model.md: nueva seccion `users.must_change_password` y `temporary_password_issued_at` (SQLite 0064 / PG 0060, TTL 24 h). Verificado contra migraciones.
- Discrepancia D23-10 «de un solo uso» vs codigo (login repetible en 24 h): spec NO cambiada, reportada a Morpheus/Neo. Sin commit.

## 2026-12-10 — D23-10 enmendada (orden de Neo, opción 2b)
- spec.md D23-10 y tasks.md T3579: «de un solo uso» -> «válida hasta completar el cambio obligatorio o caducar a las 24 h, mostrada una vez». data-model.md ya coherente. Sin `[ ]`/`[x]` tocados, sin commit. Quedan «un solo uso» solo en tokens/grants no relacionados y en contratos (no tocados).

## 2026-12-10 — error-catalog 0.2.2 DRAFT («hora local», orden de Neo via Logos)
- Creado `contracts/errors/error-catalog-0.2.2.json` (DRAFT, approval null, amenda 0.2.1): `errors` identico; nuevo `textOverrides` con 4 plantillas (AI-QUOTA detail l.363 + global, SUG-DAILY-LIMIT l.1293, VET-QUOTA l.1341 de v45) «hora de Bogota» -> «hora local». Originales en OpenAPI 022 APPROVED (no editadas).
- Aviso keymaker: el compilador prohibe duplicados; requiere soporte de `textOverrides` tras firma. America/Bogota (error-codes.ts:520, nota 012) no tocado. README anotado. Sin commit.

## 2026-12-10 — Análisis de impacto Parámetros rediseñado (decisiones A-F de Neo), solo borradores
- Creado `contracts/openapi/admin-parameters-1.15.0.openapi.yaml` DRAFT (approval null; reinicio admin a todos los SUPER_ADMIN, `ai.global_quota_*`, `ai.vet.link_total_cap`, defecto vet diario 5) y `specs/023-.../bloque-d-replanificacion.md` (9 tareas nuevas T3613-T3619 y T3828-T3829; retira T3605/T3606/T3609; reemplaza T3603/T3604).
- Código: vet cuenta por token/día (`shared-assistant-use-cases.ts:60,132`), sin tope de vida; global del asistente solo diario (`ai-assistant-use-cases.ts:235-238`, `ai.global_daily_cap`); reinicio general = todas las personas (`admin-quota-reset-use-cases.ts:43`). YAML ok; sin src/tests/commit/firma.

## 2026-12-10 — Decisiones de Parámetros cerradas por Neo -> spec/data-model/replanificación
- spec.md: creada D23-25 (a-e) y REQ-ADM23-009..013; ajustadas D23-09, D23-11, D23-18 y REQ-ADM23-001..006 y 008. data-model.md: sección «Parámetros rediseñado» (contador de vida del enlace, período del asistente, migración de `ai.global_daily_cap`).
- bloque-d-replanificacion.md §5: orden T3613 > T3828 > T3829 > T3614 > T3619 > T3615/16/17 > T3618 > T3610-12. Contratos DRAFT sin firma, tasks.md intacto, sin commit; verify-traceability --feature 023 exit 0.
- 2026-12-10 [architect] tasks.md bloque D: añadidas T3613-T3619 ([ ]) y nota «retirada por replanificación» en T3605/T3606/T3609; mapeo REQ-ADM23-009→T3618, 010→T3617, 011→T3615, 012→T3616, 013→T3618. Sin cambios de estado.
- verify-traceability --feature 023 sale 0 (147/147); [x] sin cambios (22). Nada firmado ni commiteado.

## 2026-12-10 — error-catalog 0.2.3 DRAFT + tareas T3828/T3829 (orden de Neo)
- Creado `contracts/errors/error-catalog-0.2.3.json` (DRAFT, approval null, amenda 0.2.2): +`ERR-VET-LINK-CAP-REACHED` 429 («Este enlace ya llegó a su límite de consultas.»); sin colisión en v45 ni specs 004-022. README anota 0.2.3 y admin-parameters 1.15.0 como DRAFT.
- tasks.md: añadidas T3828 y T3829 ([ ], Agente Neo, Dep T3613 y T3615) tras T3619; [x]=22 sin cambio; verify-traceability 023 exit 0. Nada firmado ni commiteado.

## 2026-12-10 — Borrador admin-parameters 1.15.1 (claves nuevas del prototipo T3614)
- Creado `contracts/openapi/admin-parameters-1.15.1.openapi.yaml` DRAFT (sin firma, sin src/generated): 6 claves nuevas (scene.global_period_quota_max, scene.user_monthly_quota_max, scene.usd_alert_threshold, ai.global_monthly_quota_max, suggestions.global_monthly_quota_max, suggestions.user_monthly_limit).
- Verificado: ai.usd_alert_threshold ya existe (AI, 1..100, def 80); Escena no tiene alerta propia. Sin codigos de error nuevos. Decisiones D1-D3 pendientes de Neo (periodo personal AI, valores del prototipo vs semillas, claves sin fila).

## 2026-12-10 — admin-parameters 1.15.1 FIRMADA por Neo (orden soberana, decisiones 1-6)
- Contrato 1.15.1: DRAFT -> APPROVED (firma Neo 2026-12-10) y registrada en contracts/README.md. 7 claves nuevas (6 del prototipo + ai.owner.period_quota_max INTEGER 1..150 def 20, periodo = ai.global_quota_period). ai.owner.daily_quota DEPRECATED sin romper API; plan de retiro en x-sdd-derived (c2) (propuesta 1.16.0).
- INV-BUG17-006 enmendada de 11 a 14 claves de Escena en el propio contrato (x-sdd-derived d); docs de 017 no editados. Costos imagen 0,039/0,067 USD; claves sin fila no se muestran ni se borran. src/generated intacto (catalogo, no compilable). verify-traceability 023: CUMPLE.

## 2026-12-10 — T3618 sin deuda: admin-parameters 1.15.2 DRAFT + plan H-1/H-2 (orden soberana de Neo)
- Creado `contracts/openapi/admin-parameters-1.15.2.openapi.yaml` DRAFT (approval null; YAML valido): defecto `scene.global_quota_max` 80->74, referencia Anexo A 39000/67000, respaldo `ai.owner.daily_quota` 1..150, comportamiento normativo de las 7 claves (ventana personal por periodo, contadores `M`+YYYY-MM / `m:ai` / `m:sug` / `sm:`+user sin migracion de esquema), orden de bloqueo, cobertura del reinicio y texto de pantalla fijado.
- Plan de tarea en `bloque-d-replanificacion.md` §6 (8 pasos, tabla de pruebas, 11 criterios); T3618 en tasks.md anotada como reabierta, sigue `[ ]`. Constitucion (Anexo A 45_000/75_000) no tocada (Nivel 2). traceability 023 CUMPLE.
- Hallazgos propios: fila `scene.global_quota_max='80'` ya sembrada por migracion 0049/0045 (D-2); textos «hoy/mañana» del Asistente falsos con WEEK/MONTH (D-4). Pendiente de firma de Neo: 1.15.2 y D-1..D-4. Sin commit.

## 2026-12-10 — D-4 de T3618: ai-assistant 0.5.2 DRAFT + error-catalog 0.2.4 DRAFT (textos por periodo)
- Creados `contracts/openapi/ai-assistant-0.5.2.openapi.yaml` (DRAFT, approval null; YAML valido) y `contracts/errors/error-catalog-0.2.4.json` (DRAFT, JSON valido); README anota ambos. 0.5.1 y 0.2.3 (firmados) NO se editaron; src/ intacto.
- 0.5.2: `quota.period` (DAY|WEEK|MONTH) y `monthlyResetsAt` requeridos; `dailyLimit` no se renombra (ahora = limite del periodo); textos por periodo en x-sdd-derived (f). 0.2.4: ERR-AI-QUOTA-EXCEEDED por ventana (USER = periodo; GLOBAL = ventana que bloqueo). DAY identico al texto vigente.
- Hallazgo: el cliente deriva «el 1 de <mes>» de quota.resetsAt diario; con WEEK/MONTH eso es falso, de ahi `monthlyResetsAt`. ERR-VET-QUOTA-EXCEEDED («hoy») se deja: es cuota diaria por enlace/IP, no del periodo. Decisiones D-a/D-b/D-c pendientes de Neo. verify-traceability 023 CUMPLE. Sin commit.

## 2026-12-10 MEDIA-1 T3618 (globalCapReached sin tope mensual)
- Redactado specs/023-.../contracts/openapi/ai-assistant-0.5.3.openapi.yaml (DRAFT, copia de 0.5.2 + globalCapWindow).
- Regla: MONTH si el global mensual esta agotado; si no, quota.period si el global del periodo lo esta; si no, null. Reinicio: MONTH->monthlyResetsAt, otro->quota.resetsAt.
- Alternativa minima sin campo: ninguna limpia; keymaker no debe inferir. Sin firma, sin commit, src/ intacto.

## 2026-12-10 Enmienda admin-parameters 1.15.3 (costos 45000/75000, defecto 66)
- Redactado specs/023-.../contracts/openapi/admin-parameters-1.15.3.openapi.yaml (DRAFT, aditivo sobre 1.15.2; sin firma).
- Cambios: costos 39000/67000 -> 45000/75000; defecto 74 -> 66; nota de guardado (66 pasa, 67 falla con modelo 3.1); D-2 80->66 aprobada.
- bloque-d-replanificacion.md §6 y criterios actualizados a 66 y 45_000/75_000 (solo texto del plan). 1.15.2 intacta, src/ intacto.

## 2026-12-10 · Bloque F: borradores DRAFT email-invitations 0.1.1 y admin-parameters 1.15.4
- email-invitations 0.1.1 (DRAFT, approval null): resend con cuerpo {email} comparado contra HMAC y 404 uniforme; validate documentado sin correo (solo invitador y vencimiento); contextKind/contextRef se dejan en el esquema como reservados e ignorados (menos invasivo que eliminarlos).
- admin-parameters 1.15.4 (DRAFT, approval null): 4 claves (ttl_days 1..30 def 7; max_active_per_user 1..100 def 10; ip_limit_per_hour 1..1000 def 20; email.sending_paused bool def false); catalogo 38 -> 42 verificado contra src y c4559d4.
- 0.1.0 y 1.15.3 intactos; README marca ambos DRAFT pendientes de firma de Neo. Sin src/tests/generated, sin push, sin [x].

## 2026-12-11 — Borradores DRAFT de enmiendas del Bloque F (punto 1 de /keymaker)
- Redactados sin firma (approval null): email-invitations 0.1.2 (POST /auth/google/start-invite, token en cuerpo, 404 uniforme, sin precarga), admin-parameters 1.15.5 (email.verification_required false y email.verification.ttl_hours 24 [1..168] leídos del catálogo; 42 -> 44) y admin-registrations 1.8.1 (AdminRegistrationItem +invitedBy +emailVerified, sin correo; amenda admin 1.8.0 de 011).
- README de contratos actualizado con 3 filas DRAFT; ningún APPROVED editado; sin src/tests/generated. Commit local, sin push ni [x].

## 2026-12-11 · T3653 decisión del limitador del contacto QR
- Elegida opción (b): conteo sobre `pet_finder_contacts` con `limit_key` HMAC (ip/64 + token_hash, dominio `qrc23:`), anulable a las 2 h; misma UoW con `FOR UPDATE` de la ficha (atomicidad y EDGE-023-008).
- Una sola migración 0067; sin tocar `ip_rate_events`; constante de dominio de 3/h, sin catálogo.
- Enmienda: borrador DRAFT `emergency-finder-contact-0.1.1` (429 con Retry-After, 404 uniforme, 413), `approval: null`, README actualizado. Decisión en claude/decision-architect-T3653-limitador-qr-2026-12-11.md. Sin src/tests, sin push ni [x].

## 2026-12-11 · Bloque G borrador DRAFT emergency-finder-contact 0.2.0
- Creado `contracts/openapi/emergency-finder-contact-0.2.0.openapi.yaml` (DRAFT, approval null, supersedes 0.1.1): POST `.../finder-contacts/{contactId}/read` (200, idempotente) y DELETE `.../{contactId}` (204), sesión y CSRF, 401/403 CSRF, 404 uniforme ERR-PET-NOT-FOUND.
- Listado aditivo: items con `id` y `readAt` (null = nuevo; compartido entre titulares). Decisiones de Neo: leído compartido, cualquier titular ACTIVE borra.
- README con fila 0.2.0 DRAFT; 0.1.0/0.1.1 intactos; sin src/tests, sin push ni [x].

## 2026-12-11 · emergency-finder-contact 0.2.0 ajustado y plan de ampliación de #76
- 0.2.0 (DRAFT, approval null): listado `{contacts:[...]}` con ejemplo; 429 de barrera general por IP antes del 404 y «nunca 429» solo para límites de contactos; borrado por cualquier titular ACTIVE, 404 uniforme a no titulares y canal de supresión del lector (contacto del titular y contacto@tipi.pet) en x-sdd-derived; tope 10/mascota/día natural (America/Bogota) con Retry-After.
- No hay código adecuado (ERR-INV23-LIMIT-REACHED es de invitaciones): propuesto aditivo ERR-QRC23-DAILY-CAP-REACHED (catálogo 0.2.5, firma de Neo).
- Plan #76 completo en claude/plan-ampliacion-76-2026-12-11.md: T3735..T3789, 5 contratos nuevos y 4 enmiendas por versión; spec.md y tasks.md sin tocar; sin src/tests, sin push ni [x].

## 2026-12-11 · Enmienda E4 (D23-26): ampliación de #76 aplicada a spec/plan/tasks y contratos DRAFT
- Neo aprobó las seis decisiones de §4. spec.md: D23-26 (+detalle: equivalencia de rutas, mapa tema→tipos de 016, correo mínimo de QR), D23-01/D23-15/«Sin correo» de D23-14 anuladas, no-alcance ajustado, REQ-INV23-012..030, INV-023-011..013, EDGE-023-023..030, SC-023-013/014. backlog-futuro.md (resumen periódico FUERA).
- tasks.md: sub-bloques R1..R7 (T3735..T3784; T3785..T3789 reservadas; oracle por sub-bloque T3778..T3783 y consolidado T3776), mapa GH, T3716, deps de T3638/T3790; plan.md y data-model.md con E4.
- Contratos DRAFT (approval null): auth-password-reset 0.1.0, email-transactional 0.1.0, notification-email-preferences 0.1.0, email-subscriptions 0.1.0, email-provider-webhooks 0.1.0, auth-registration 0.6.0, admin-parameters 1.16.0 (44→52 claves), error-catalog 0.2.6 (0.2.5 no se emite). README renumerado (se retiró la fila DRAFT obsoleta de email-invitations 0.1.1). verify-traceability: spec→tasks 179/179; el gate falla solo por pureza en src/domain/emergency/finder-contact.ts:20 (edición paralela de keymaker, no mía). Sin src/tests, push, firmas ni [x].

## 2026-12-11 · emergency-finder-contact 0.2.1 DRAFT (orden de Neo, iteración 253)
- Creado `contracts/openapi/emergency-finder-contact-0.2.1.openapi.yaml` (DRAFT, `approval: null`, supersedes 0.2.0, PATCH): el tope de 10 contactos/mascota/día (Bogotá) responde `ERR-RATE-LIMITED` (429, Retry-After hasta 00:00 Bogotá); se quita `ERR-QRC23-DAILY-CAP-REACHED` del enum de RateLimitedProblem y de la causa 3 del 429; borrar/purgar no devuelve cupo (reafirmado).
- Resto idéntico a 0.2.0 (rutas, esquemas, 202/404/413/422). 0.2.0 y 0.1.x intactos. README: fila 0.2.1 DRAFT y nota «corregido por 0.2.1» en 0.2.0. YAML validado con ruby. Sin src/tests, sin compilar, sin push ni [x].

## 2026-12-11 · email-transactional 0.1.1 DRAFT (BAJA-1 oracle R1/R2)
- Creado `contracts/openapi/email-transactional-0.1.1.openapi.yaml` (DRAFT, `approval: null`, supersedes 0.1.0, PATCH): PASSWORD_CHANGED `fields: [changedAt, scope]` (nuevo schema `PasswordChangedScope` ALL|OTHERS), se retira `supportHint` (el código no lo usa). Resto idéntico; 0.1.0 intacto.
- README: fila DRAFT 0.1.1. YAML validado con ruby. Sin src/tests, sin push, sin firma ni [x].

## 2026-12-11 · T3749 diagnóstico R3 (directiva 258, canal de correo con opt-in)
- Sección «T3749 diagnóstico R3» añadida a `specs/023-invitaciones-carne-novedades-pulido/research.md` (commit f7aab42): emisor único `notification-emitter.ts:62`, regímenes de UoW, mapa tema→tipos, sin cola ni reintentos, enganche antes de la preferencia in-app y envío tras commit, defecto por fila ausente.
- Hallazgos: H-R3-01 (dedupe con in-app apagado; propuesta tabla `notification_email_dispatch`, decide Neo en T3751), H-R3-02 (defecto true de QR casi vacío en cuentas previas por regla de correo verificado), H-R3-03 (drift de plantilla INVITE_EXISTING_USER, R5).
- Sin cambios en src/tests/contratos/tasks.md; sin [x]; sin firma ni push.

## 2026-12-11 · R3 decisiones H-R3-01/02 (directiva 260): tabla de despacho y contrato DRAFT
- data-model.md: `notification_email_dispatch (user_id, dedupe_key, sent_at)`, único `(user_id, dedupe_key)`, purga 45 días; numeración propuesta: preferencias PG 0070/SQLite 0074, despacho PG 0071/SQLite 0075 (últimos aplicados PG 0069, SQLite 0073).
- notification-email-preferences 0.1.0 sigue DRAFT (`approval: null`): +`emailStatus`, PUT parcial idempotente, sin ACTIVITY, notas (g)(h)(i). README y research.md (nota de decisión) actualizados. YAML validado con ruby. Sin src/tests/tasks.md, sin firma ni [x].

## 2026-12-11 · email-transactional 0.1.2 DRAFT (drift P1 R3: username en QR_*)
- Creado `contracts/openapi/email-transactional-0.1.2.openapi.yaml` (DRAFT, `approval: null`, supersedes 0.1.1, PATCH): `username` (titular de la cuenta, saludo; no dato del lector) añadido a QR_CONTACT_LEFT [username, petName, petLink], QR_SCANNED [username, petName, occurredAt] y QR_AUTO_DEACTIVATED [username, petName]; nota (h) en x-sdd-derived. Resto idéntico a 0.1.1.
- 0.1.0 y 0.1.1 intactos. README: fila DRAFT 0.1.2. YAML validado con ruby. Sin src/tests/tasks.md/logos, sin firma ni [x].

## 2026-12-11 · T3757 diagnóstico R4 (directiva 264, listas, baja RFC 8058 y supresión)
- Sección «T3757 diagnóstico R4» añadida a `specs/023-invitaciones-carne-novedades-pulido/research.md`: adaptador Resend sin `headers` (`resend-email-sender.adapter.ts:40`, `email-sender.port.ts:8-14`), firma Svix «a confirmar», tablas `email_subscriptions` y `email_suppressions`, token HMAC con clave propia, migraciones PG 0072/0073 y SQLite 0076/0077, orden T3761..T3766.
- Hallazgos: H-R4-01 ALTA (token solo en cuerpo no sirve para RFC 8058; corregir contrato DRAFT antes de T3759), H-R4-02 (T3761 debe cubrir los 3 envíos transaccionales), H-R4-03 (secretos y exclusión de logs para T3774), H-R4-04 (veredicto descarta Resend). Decisiones D-R4-01..05 para Neo.
- Sin cambios en src/tests/contratos/tasks.md/logos; sin [x], sin firma ni push.

## 2026-12-11 · R4 contratos DRAFT corregidos (directiva 266, D-R4-01..05, H-R4-01/02)
- email-subscriptions 0.1.0 (DRAFT, approval null, sin cambio de versión): POST /email/unsubscribe con token en la consulta del URL de List-Unsubscribe (RFC 8058, cuerpo fijo List-Unsubscribe=One-Click) o en el cuerpo JSON del botón «Confirmar baja»; todo fallo = 404 uniforme; solo https sin mailto; sin enlace no sale con Resend; nota (h) exclusión de logs para T3774 (terraform sin tocar); nota (i) consent_at: se conserva tras la baja 24 meses desde updated_at y luego se purga (propuesta para /rama T3766).
- email-provider-webhooks 0.1.0 (DRAFT): solo Resend (enum [resend]), firma Svix (svix-id, svix-timestamp, svix-signature, tolerancia 5 min, «a confirmar en T3763»), retención de supresión 24 meses desde el último evento. auth-registration 0.6.0: solo precisión del texto del checkbox (newsletterOptIn, default false).
- README y tasks.md (texto de T3759, T3761 con los 3 envíos transaccionales H-R4-02, T3762, T3763 sin dep T3624, T3774) actualizados. YAML validado con ruby. Sin src/tests/terraform/logos, sin firma ni [x].

## 2026-12-11 · Decisión 7 (directiva 270): spec.md alineado a POST /validate
- REQ-INV23-023 (spec.md línea 197): `GET /api/email/unsubscribe/validate` -> `POST /api/email/unsubscribe/validate`, igual al contrato email-subscriptions 0.1.0 y al código. Sin cambio de requisitos. plan.md y tasks.md sin menciones GET de /validate. Sin tocar src/tests/contracts/logos, sin [x].

## 2026-12-11 · email-transactional 0.1.3 DRAFT (R5 de #76, prerrequisito de T3767/T3768)
- Creado `contracts/openapi/email-transactional-0.1.3.openapi.yaml` (DRAFT, `approval: null`, supersedes 0.1.2, MINOR): cierra campos de los 11 tipos de R5 y mapa tipo 016 -> plantilla en x-sdd-derived (i)(j)(k). Corrige drift: CARE_ROUTINE_OVERDUE sin `routineName` (016 solo lo admite en CARE_ROUTINE_DONE), `expiresAt` -> `occurredAt`; `username` en todas las NOTIFICATION y NEWS_PUBLISHED; INVITE_EXISTING_USER con `inviteKind` HOUSEHOLD|CO_OWNER.
- Enum sin cambios (22 tipos; se conserva NEWS_PUBLISHED). Dudas para Neo: cuidador existente sin tipo 016, nombre de hogar/mascota en invitaciones (016 params NONE), nombre NEWS_PUBLISHED. README fila DRAFT. YAML validado con ruby. Sin src/tests/tasks.md/logos, sin firma ni [x].

## 2026-12-11 · R5 desviaciones del keymaker (737ae70): endpoint de Novedades y reserva NEWS_PUBLISHED
- Creado `contracts/openapi/admin-novedades-notice-0.1.0.openapi.yaml` (DRAFT, `approval: null`): `POST /admin/email/novedades-notice`, solo SUPER_ADMIN; cuerpo {version, headline<=120, confirm}; 200 {sent, cap, capReached, failed}; 400 CONFIRM-REQUIRED (el catalogo lo fija en 400, no 422: se separa de 422 de cuerpo invalido para calzar con el codigo); 401/403/422/503 SENDING-PAUSED; auditoria ADMIN_NEWS_NOTICE_SENT sin PII. Sin step-up (decision para Neo).
- Creado `email-transactional-0.1.4.openapi.yaml` (DRAFT, PATCH sobre 0.1.3 APPROVED sin editar): (k)(4) corregido y (l) nuevo: NEWS_PUBLISHED usa `notification_email_dispatch`, clave `NEWS_PUBLISHED:<version>`, reserva antes de enviar, at-most-once, para reanudar sin duplicar. Alternativa descartada: tabla propia (migracion PG+SQLite extra para lo mismo que ya resuelve la tabla con purga de 45 dias).
- README actualizado (2 filas DRAFT). YAML validado con ruby. Sin src/tests/tasks.md/logos, sin firma ni [x].

## 2026-12-11 · T3784 lista de retiro de declaraciones manuales (v46)
- Creado `claude/lista-retiro-declaraciones-manuales-T3784-2026-12-11.md`: 11 candidatos retirables (solo tipos de `components['schemas']`, alias que conservan el nombre) y 12 no retirables con motivo.
- Hecho clave: v46 solo difiere de v45 en `api/openapi-types.ts`; no hay validadores ni tipos nuevos que dupliquen. Hallazgo H-T3784-A: `FinderContactItem.note` (contrato 0.2.1: string opcional) vs servidor `note: null` (drift contrato-código) -> N1/N2 no retirables.
- Sin cambios en src/tests/contratos/generated/tasks.md; los 5 archivos de Neo intactos; sin [x], sin firma, sin push.

## 2026-12-11 · T3692 care-action-photo 0.1.0 DRAFT ajustado para la firma (B1..B4 de Neo)
- Contrato (sigue DRAFT, `approval: null`): B1 cliente reduce y servidor valida y sanea (sin recomprimir ni libreria, 2 MiB, 64..4096 px, 8 MP); B2a regla de fin = menor entre revocacion/fin del acceso de cuidador (enlace; o acceso de cuenta a la mascota con `care_until`) y creacion + 90 dias, sin fecha solo 90 dias; B2b cuota 10/dia por cuenta o enlace (`ERR-FOT23-DAILY-LIMIT` 429; 409/413/415 no consumen cupo); B3 multipart acotado solo en `POST /care-links/photo`, clave `care/<petId>/photo/<objectId>`.
- B2d: no se edita `care.openapi.yaml` (012 APPROVED): nuevo `GET /pets/{petId}/care-photos` (metadatos sin URL) en lugar de `hasPhoto`; `hasPhoto` queda pendiente de version futura de `care`. Esquemas de respuesta, 401/404 uniformes, lectura solo dueno/hogar y cuenta que subio (no VIEW_ONLY).
- B4: orden registro->foto (actionId = id del registro), ventana de adjuntar = `canRevertUntil`; fallo = Reintentar / Marcar sin foto / Cancelar (revierte); texto de retencion de cuenta como `[TEXTO-RAMA]`; sin borrado del dueño (backlog). Texto de T3693 en tasks.md alineado (sin «recompresion»). README fila actualizada. YAML validado con ruby. Sin src/tests/generated/logos, sin firma, sin [x], sin push.

## 2026-12-11 · Commits firmas T3692 y correccion editorial D23-12
- Commit local ea1868d: YAML care-action-photo 0.1.0 APPROVED (firma de Neo en disco), README y [x] T3692 (puesta por Neo). YAML parsea con ruby. No firme ni marque nada.
- Commit local de D23-12 en spec.md: «2 MB tras recompresion» -> tope 2 MiB, validacion de cliente (cliente reduce, servidor valida y sanea sin recompresion). Solo editorial. Sin push, sin src/tests/generated.

## 2026-12-11 · Bloque I: definición de «acceso de cuidador» (/rama T3699 ALTA-1, ALTA-2, MEDIA-2..4)
- Definición única: acceso EFECTIVO (CAREGIVER ACTIVE + mascota asignada al hogar + nivel BASIC_LOG o superior sin care_until vencido), no solo la fila caregiver_access. Razón: computeMyCareAccess (care-permissions.ts:44-50) niega acceso sin membresía y asignación; el contrato (b) dice «acceso de cuidador a esa mascota», no «fila». Escrita en spec.md REQ-FOT23-003 (con «enlace o acceso», MEDIA-4) y nota en README de contratos; YAML APPROVED intacto.
- ALTA-1 confirmada: ACCOUNT_DELETED revoca enlaces y sus fotos caen al vencimiento de la revocación (recordRevoked). ALTA-2 confirmada: salida/expulsión, desasignación, pérdida de co-propiedad y baja de nivel recalculan purgeAfter de la cuenta cuidadora. Ambas son código (keymaker). MEDIA-2 queda para Neo, recomendación: purgar al deshacer. Sin src/tests, sin firma, sin [x], sin push.

## 2026-12-11 · M-1 (T3716, Bloque J): nota de titular con catalogo en admin-novedades-notice 0.1.0
- Decision de Neo: documentar, sin cambio funcional. Con catalogo (content/novedades.json) el servidor toma el titular del catalogo e ignora el headline del cuerpo (solo se valida). Nota en contracts/README.md (notas de 0.1.0) y una frase en REQ-INV23-028 del spec.md.
- YAML APPROVED sin tocar (ruby parsea). Sin src/tests/generated, sin firmas, sin [x], sin push.

## 2026-12-11 — Regla simplificada de la foto de la acción de cuidado (D23-12, orden de Neo)
- Editados: spec.md (D23-12, REQ-FOT23-003, INV-023-006, EDGE-023-011, SC-023-009), data-model.md (`care_action_photos`), plan.md (privacidad), contracts/README.md (nota de retención, YAML 0.1.0 intacto), tasks.md (nota en Bloque I, nada marcado).
- Regla: sin purga ni 90 días; visible para dueño y quien la subió; sin EXIF. Requiere nueva firma de Neo del contrato.
- Contradicciones reportadas a Morpheus (ver respuesta). Sin tocar src/, tests/ ni push.

### 2026-12-11 — Architect: D23-27 correo cifrado visible + care-action-photo 0.2.0 sin geografia
- email-invitations-0.2.0 DRAFT creado (firma pendiente Neo); spec D23-27, REQ-INV23-005/010, INV-023-003/004 anotados; data-model, README, tasks nota Bloque I alineados. Sin src/tests/commit.

### 2026-12-13 — Architect: TEST_ACCOUNT y reserva de username 30 días (orden de Neo vía Morpheus)
- admin-users-0.1.3 DRAFT creado (enum + TEST_ACCOUNT, reserva 30 d, filas históricas múltiples; firma pendiente de Neo, T3831). spec (D23-05 b/c, REQ-USR23-008/013, EDGE-023-017), data-model, plan y tasks (T3586 reescrita; T3830-T3833 nuevas) editados con reemplazos acotados. Acta: claude/diseno-motivo-baja-reserva-username-2026-12-13.md. Migración propuesta PG 0077 / SQLite 0081. Sin src/tests/commit.

### 2026-12-13 — Architect: verificación de correo bajo demanda y copy «Olvidé mi contraseña» (órdenes 1 y 4 de Neo vía Morpheus)
- account-email-verification-0.1.0 DRAFT (POST /account/email/verification, sesión+CSRF, 202 uniforme, InvitationIpLimiter + enfriamiento 60 s) y auth-password-reset-0.1.1 DRAFT (solo copy). spec (REQ-AUT23-010 enmendado, REQ-AUT23-015, EDGE-023-031, SC-023-015), tasks (T3834-T3838), plan y README editados con reemplazos acotados. MEDIA-2 no se reabre. Firmas pendientes: T3834, T3838 (y T3831). Acta: claude/diseno-verificacion-bajo-demanda-copy-2026-12-13.md. Sin commit.

### 2026-12-13 — Architect: deletionReason en admin-users-0.1.3 DRAFT
- Anadido `deletionReason` nullable a AdminUserSummary (enum = deactivateUser.reason + null); (b)/(d) y change_note actualizados; README del contrato al dia. YAML parsea. Sin commit. Pendiente firma de Neo (T3831).

### 2026-12-14 — Architect: paquete SDD de la Feature 024 (Pulido UX/UI y gestión /admin), DRAFT
- Creado `specs/024-pulido-ux-gestion-admin/{spec,plan,tasks,data-model,research,quickstart}.md` y `contracts/` (README, 5 OpenAPI DRAFT: admin-users-0.2.0, admin-usage-stats-0.1.0, account-credentials-0.1.0, email-transactional-0.1.5, auth-registration-status-0.1.0 condicional; `errors/error-catalog.json` 0.1.0 DRAFT). 154 tareas T3900..T4210 en 15 bloques (A..O) más gobierno y cierre; cada una con «Prueba local», agente y `Linked PR: pendiente`; ninguna `[x]`; nada APPROVED/LOCKED.
- Hallazgo de entrada: el inbox regenerado de la carpeta principal (13 `[GH:#N]`, incluye #188..#191) descartó los 5 `[SIN-GH:024-NN]` que sí estaban en la versión commiteada; se incluyeron 024-01..04, y 024-05 queda como alias duplicado de #191. 16 decisiones D24-01..16 pendientes de Neo con recomendación (spec.md). Hallazgos de código: #179 ya tiene paginación por cursor, selector de motivo y `deletionReason` (023); #188 es defecto de presentación (`writable: true` ya en el catálogo); la causa probable de 024-01 es `disabled={... token === null}` (respaldo del paso 1); `ai-parameters-view.ts:64-65` muestra micro-USD.
- Marcas: [RAMA] en #179, #181, 024-02/03; [TRINITY] en #180, #190, 024-01/02/03 y DEUDA-024. `verify-traceability.sh --feature 024` corre en modo genérico (81 IDs) y falla solo por evidencia de código ausente: falta la rama `OWNED_024` (T3901, `/keymaker`). Sin tocar `src/`, `tests/`, scripts ni la carpeta principal. Commit local por orden expresa de Morpheus (el skill lo prohíbe por defecto); sin push.

### 2026-12-14 — Architect: enmiendas no decisivas [ENMIENDA-024-A] al paquete 024 (tras actas de /mifune, /lock, /rama, /trinity)
- Aplicadas 12 enmiendas en `spec.md`, `tasks.md`, `data-model.md`, `research.md` y `contracts/` (account-credentials, auth-registration-status, admin-users-0.2.0, admin-usage-stats, README); cada cambio de spec/tasks lleva `[ENMIENDA-024-A]`. Sigue `DRAFT`, sin `[x]`, sin `APPROVED`, sin push.
- Trinity: roles reales `SUPER_ADMIN`/`OPERATOR` y `SUPPORT` 403 (`OPERATIONS` es grupo real, `admin-role-registry.ts:28`); `reauthGrantId` fuera del cuerpo (intención `CREATE_PASSWORD`, `UPDATE ... WHERE password_hash IS NULL` en la misma transacción); `registration-status` ya no consume con GET; 422/429/no-store/Set-Cookie de borrado/bodyLimit; INV-024-008 reescrito (límite del log de plataforma, CSP sin `unsafe-inline`); `actorRef` = referencia opaca de /admin; INV-024-004 reconoce el 409 de D23-19.
- Rama: REQ-USR24-009 habla de la fila de traza; respaldo solo exporta mascotas (brecha previa a 024). Mifune: inbox canónico = carpeta principal (13 GH) + 024-01..04 `[sin GH]`; Bloque O en 024 solo T4170..T4172, T4173..T4176 movidas a «Fuera de alcance 024 — deuda propia» (T4177 queda con Dep T4172). Lock: EDGE-024-019/020/022/023/025/026/027/029/031/033/035/036 con prueba en T3913, T3936, T3978, T4138; 021/024/028/030/032/034 como «pendiente de decisión».
- No tocado (decisión de Neo): D24-04, historial de cuotas tras baja, rol de `last_active_at`, finalidad de política, jurisdicción, solo-Google, HKDF/D24-14, D24-08/09, costo, estadísticas de QR/activos, zona horaria, EDGE-021/024/028/030/032/034.

### 2026-12-14 — Architect: cierre del paquete 024 con las decisiones de Neo [DECISION-NEO-2026-12-14]
- Aplicadas las 20 decisiones de Neo (Nivel 2) a `spec.md` (nueva sección «Decisiones de Neo» en lugar de «pendientes»), `tasks.md`, `plan.md`, `data-model.md`, `research.md`, `quickstart.md` y `contracts/`. Retirados `email_blocklist`, EDGE-024-006 y EDGE-024-024 (N/A), estado `PENDING_EMAIL` (T3957 y T3958 NO APLICA; T3956 pasa a verificación local con `email.verification_required`).
- Historial de cuotas: anonimizado en la baja (T3931, `target_ref` anulable). `lastActiveAt` solo SUPER_ADMIN/OPERATOR. Escritura de `last_active_at` conciliada: 1/hora UTC + escritura al cambiar el día civil Bogotá; activos diario y mensual se cuentan al escribir (T3933, T4135). MVP de estadísticas sin QR_SCANS.
- HKDF dentro de 024: T4170..T4177 (T4173..T4176 revertidos de «Fuera de alcance»); maestra 32 bytes, falla cerrada, enum cerrado, `argos|v1|<propósito>|k<N>`, doble cálculo `IN (h_nueva, h_prev)`. T4175 Terraform solo con orden de Neo y sin retirar secretos legados. Nuevas EDGE-024-037; nuevas tareas T3916 (EDGE-021), T3940 (política: frase genérica + Colombia, sin tocar T3808). Bloque L desbloqueado (T4120 prototipo /sati, T4121 validación de Neo). `DEUDA-024-RESPALDO-CUENTA` registrada como deuda propia.
- Issues #192..#195 (024-01..04) sustituyen las marcas `[sin GH]`; solo Bloque O y la deuda del respaldo quedan sin Issue. Marcas `[ENMIENDA-024-A]` eliminadas. Sin `[x]`, sin APPROVED/LOCKED, sin push. Contratos siguen DRAFT (firma de Neo). `verify-traceability.sh --feature 024` falla solo por evidencia de código ausente (igual que antes).

## 2026-12-14 — [ENMIENDA-MOUSE-024] correcciones estructurales del acta de /mouse
- REQ-CTA24-004 -> T3917 (Bloque A, #192). INV-024-009 -> T3963 (Bloque C, #193, por la bandera de aviso). EDGE-024-028 -> T3962 (Bloque C, #193). T3957/T3958 retiradas del listado (nota en tasks.md y spec.md); sin renumerar.
- Dep ampliadas: T3915 (+T3917), T3961 (+T3962, T3963). Total de tareas: 157. Sin [x], sin contratos, sin push.

## 2026-12-14 — [DECISION-NEO-2026-12-14] EDGE-024-021 = B (Architect)
- Neo (Nivel 2) eligió la opción B: se mantiene la sucesión de REQ-OWN12-008(c); 409 solo por hogar compartido ACTIVE.
- spec.md: nota PENDIENTE sustituida por «EDGE-024-021 = B»; líneas 78, 99 (REQ-CTA24-004) y 229-ss (EDGE-024-021) reescritas a la regla B. Tabla D24 sin fila sobre este tema (nada que corregir).
- tasks.md: T3916 desbloqueada (regla B + prueba); T3917 alineada. Sin [x], sin APPROVED.
- Gate verify-traceability --feature 024: CUMPLE (136/136).

## 2026-12-14 — [ENMIENDA-NEO-2026-12-14] 024 Bloque B: EDGE-024-026, Cargar más, baja admin con transferencia (Architect)
- EDGE-024-026 = ARCHITECT: verificado que 023 no lo cubre. Código `ERR-USR24-LAST-SUPER-ADMIN` (409) en `contracts/errors/error-catalog-0.2.1.json` (DRAFT, approval null, [PENDIENTE-FIRMA-NEO]); 0.1.0 APPROVED intacto. Nuevas: REQ-USR24-010, T3941 (Neo firma), T3942 (guarda + prueba local).
- T3923/T3924: «Cargar más» acumulativo (sin pila de cursores ni Anterior/Siguiente); T3926: copy de revocar sesiones; T3930: historial con «Cargar más». spec REQ-USR24-001/002/004, EDGE-024-002, plan ADR-024-01 alineados.
- Baja admin forzada con transferencia sin 409 (Neo): REQ-USR24-009, EDGE-024-004, T3931(d), T3936 (ya no aserta 409), T3937 y nueva T3943. Sin [x], sin APPROVED. verify-traceability 024: CUMPLE.

## 2026-12-14 — [ENMIENDA-RAMA-R2-024] 024 Bloque B: decisiones del veredicto /rama R2 (Architect)
- MEDIA-1: sucesor propio por hogar; asignaciones de terceros se conservan solo si el nuevo propietario es miembro ACTIVE del hogar, si no se retiran. spec REQ-USR24-009/EDGE-024-004; T3943 (prueba dos hogares).
- BAJA-1: la guarda cuenta personas (identidad SUPER_ADMIN vinculada a cuenta activa); autobaja por vinculación; rol no se retira. H-1 sigue pendiente de Neo. spec EDGE-024-026; T3942.
- MEDIA-4: nueva T3944 (keymaker): previous mínimo sin id/username y HMAC con clave; no bloquea 024. BAJA-4: notifyPromoted en rama forzada y hook idempotente (T3943). BAJA-3 comparador en T3943.
- ALTA-1/ALTA-2 (legal) intactas, de Neo/abogado. Sin [x] ni APPROVED. verify-traceability 024: CUMPLE.
## 2026-12-14 — [ENMIENDA-H1-R3-024] 024: H-1 = A (Architect)
- spec EDGE-024-026: quitado «H-1 pendiente»; regla H-1 = A (delegado SUPER pasa a DISABLED y se borran sesiones admin en la misma transacción; raíz intacta; última SUPER_ADMIN protegida); guarda por identidad.
- tasks T3942: guarda por identidad + H-1 = A, cita t3942-guarda-identidad-baja-admin-024.api.spec.ts. T3943: prueba de dos hogares citada en ese archivo. T3944: se firma en 024 (implementada en 9dd5d73), sin [x].
- Sin APPROVED ni [x]. Sin tocar src/tests/legal.

## 2026-12-14 — [ENMIENDA-BLOQUE-C-024] D24-09 = B sin tabla (Architect)
- data-model: retirada registration_tickets (tabla, migracion, purga); cookie firmada v1.<userId>.<exp>.<HMAC> + regla de sesion; registration_summary_state se conserva (no existe en src), pasa a 0081/0085.
- tasks T3950 (pendiente aprobacion visual de Neo), T3952, T3960, T4171, T4172; spec EDGE-024-038 (riesgo aceptado purga de sesiones). Clave HKDF interina desde auditHmacSecret. Sin [x] ni APPROVED. verify-traceability 024: CUMPLE.

## 2026-12-14 — [ENMIENDA-BLOQUE-D-024] Contratos DRAFT del Bloque D (024)
- Creados `account-credentials-0.1.1.openapi.yaml` (+`POST /account/password/create/reauth`, intención `CREATE_PASSWORD`, 409 GOOGLE-NOT-LINKED documentado) y `error-catalog-0.2.2.json` (+`ERR-CRD24-GOOGLE-NOT-LINKED` 409). Ambos DRAFT, `approval: null`; 0.1.0 y 0.2.1 intactos.
- 413 de cuerpo >1024 B: se confirma el genérico `ERR-SCHEMA-VALIDATION-FAILED` con status 413 (precedente emergency/email-lists); sin código nuevo.
- spec.md (EDGE-024-031) y tasks.md (T3974, T3975, T3977, T3981) citan 0.1.1/0.2.2 con `[PENDIENTE-FIRMA-NEO]`. Gates: ruby yaml/json OK; `verify-traceability --feature 024` CUMPLE.

## 2026-12-14 — Bloque D: alineación [DECISION-NEO-2026-12-14-D]
- H1=(a) aviso GOOGLE_UNLINKED único best-effort post-commit sin reintento/outbox; H3=(a) solo correo local. Firmas account-credentials-0.1.1 y error-catalog-0.2.2 APPROVED.
- spec.md (EDGE-024-032, REQ-CRD24-004, línea 80, EDGE-024-031) y tasks.md (T3974, T3975, T3977, T3978, T3981, nota de bloque) alineados; T3978 declara fallo de auditoría, no «fallo de resolución».
- Gates: ruby yaml/json OK; verify-traceability --feature 024 CUMPLE. Sin [x] marcados.

## 2026-12-14 — Reverso del carné (D24-17, orden de Neo iter 45)
- spec.md: D24-17, REQ-CAR24-003..005, INV-024-010 (enmienda de REQ-CAR23-003/INV-023-005 solo para el PNG). research.md: R-CAR24-DATOS (mapa de origen, contratos, riesgo).
- Sin enmienda de contratos APPROVED (basta DTO interno); sin DRAFT; dirección y condición no existen (decisión D24-17-a de Neo); DEUDA-LEGAL-PRIVACIDAD-024 extendida (anotación en entorno-y-lecciones a cargo de morpheus).
