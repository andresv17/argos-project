# Bitácora Incremental — Rama (`/rama` — Privacidad, Habeas Data y Respaldos Atómicos)

> Regla Write-Ahead Log: cada micro-hito se registra aquí y en `claude/registro-proceso-argos.md` antes de responder.

## `[2026-11-10 | F4: insumo de privacidad y atomicidad, Feature 002]`

> Rotada el 2026-12-13 (cierre 023). Entradas completas en claude/archivo/log-rama-hasta-023-2026-12-13.md. Esta bitácora conserva las últimas 200 líneas.


### 2026-12-05 — Feature 021 · T3131 (commit 77888ff) · datos y retención de admin-profile 0.2.0 (solo lectura, sin commit)
- CC-RAMA-T3131-01: lectura de admin-profile 0.2.0 (schema + OpenAPI), anexo admin-data-retention-annex.md §7.1 aprobado, DD-21-31..37, INV-021-015, EDGE-021-036/037, y código: admin-profile-use-cases.ts, maintenance-use-cases.ts (purga unificada), admin-credential-use-cases.ts, admin-use-cases.ts (sesiones), repos PG/SQLite/memoria. Sin cambios en código ni contratos; sin [x]; sin commit; sin push.
- H-RAMA-T3131-01 MEDIA (ESCALA NEO): `email` del perfil contradice la minimización declarada. admin-profile.openapi.yaml:10 dice "sin correo en ninguna respuesta"; :84 y el código (admin-profile-use-cases.ts:139, viewOf) lo devuelven en GET /admin/profile. Decidir: quitar `email` o corregir la frase.
- H-RAMA-T3131-02 MEDIA: el raíz no queda fuera de la purga programada de credenciales. maintenance-use-cases.ts:245-248 asume que el raíz no tiene fila DISABLED; con dos correos en ARGOS_ADMIN_EMAILS, un raíz puede deshabilitar la credencial del otro (admin-credential-use-cases.ts:323, checkGrant pasa para actor raíz) y a los 365 días se anonimiza y se borra su perfil. Contradice DD-21-35. Corrección de código (excluir rootEmails en la purga), no normativa.
- H-RAMA-T3131-03 MEDIA (pendiente de implementar): admin_notification_reads (T3156/T3157) no está en eraseAdminProfile (maintenance-use-cases.ts:266-271). Hoy no existe la tabla, así que INV-021-015 se cumple; al implementarla hay que incluirla en la purga, o se incumple el invariante.
- H-RAMA-T3131-04 BAJA: reactivar una cuenta anonimizada es posible. SetPasswordAdminStatus (admin-credential-use-cases.ts:326) no comprueba NO_PASSWORD_SENTINEL; EDGE-021-036 dice "no se puede reactivar". Sin acceso útil (el hash nunca verifica; no hay ruta para fijar contraseña a esa fila), pero el estado queda ACTIVE con alias.
- H-RAMA-T3131-05 BAJA: longitud del nombre. schema AdminDisplayName maxLength 60 cuenta unidades UTF-16 (schema:15-16); el servidor cuenta code points (admin-profile.ts:40). Un nombre de 31+ emoji pasa el servidor y falla el contrato.
- Verificado OK: la baja encola la foto en la misma transacción (maintenance-use-cases.ts:266-271, 252); el reemplazo y el borrado de foto encolan la clave anterior (admin-profile-use-cases.ts:247, 290); el auditado no lleva valores (:204, :249, :292; :309 solo conteo); sesiones revocadas al deshabilitar (admin-credential-use-cases.ts:327) y cada petición exige cuenta ACTIVE (admin-use-cases.ts:252, 256); idempotencia por centinela en PG/SQLite/memoria; bucket de medios con soft delete 0 s (terraform/buckets_media.tf:18).
- Veredicto: CUMPLE CON ESCALADA (sin CRIT/ALTA). Escalar a Neo: H-RAMA-T3131-01 (email). H-02 y H-03 se corrigen en código antes de cerrar T3131 o T3157.

### 2026-12-07 — rama T3205 (Feature 022, datos del asistente y sugerencias) — solo lectura, sin commit
- CC-RAMA-T3205-01: lectura de data-model.md, spec.md (REQ-SUG22-012, REQ-IAD22-012, INV-022-001/004/008, EDGE-022-013..016), plan.md (AD-22-04..10), tasks.md (T3203, T3205, T3266, T3268, T3269, T3272, T3316) y precedentes en código (FK ON DELETE CASCADE en PG 0001/0009/0022, foreign_keys=ON en sqlite-database.ts:141, deleteAccount account-use-cases.ts:264-270, scheduler argos-maintenance cada 15 min). Sin cambios en specs ni src/; sin [x]; sin commit; sin push.
- H-RAMA-T3205-01 ALTA: REQ-SUG22-012 pide "borrado en cascada" y "desvinculación del autor"; data-model usa ON DELETE CASCADE sobre suggestions.user_id. Son incompatibles; decisión de Neo.
- H-RAMA-T3205-02 ALTA: el vector (suggestion_groups.embedding, REAL[] en Neon) y el título generado por IA sobreviven al borrado del texto y de la cuenta. Hay que decidir su borrado o recálculo. Corrección de premisa: sí hay vectores en Neon (arreglo numérico, no pgvector).
- H-RAMA-T3205-03 ALTA: ai_consents no tiene FK ni plazo; ai_usage OWNER guarda user_id sin FK; deleteAccount no los toca. H-04 MEDIA (ai_usage 35 días). H-05 ALTA: no-entrenamiento, región y régimen del proveedor no están fijados como invariante (el repo tiene también ruta Gemini API).
- Veredicto: NO CUMPLE en el diseño actual (0 CRIT, 4 ALTA, 8 MEDIA, 2 BAJA, 2 INFO). Requiere decisiones de Neo D22-14..16 antes de APPROVED. Informe completo en claude/rama-022-T3205-datos.md.

### 2026-12-07 — revalidación corta T3205 (Feature 022, HEAD 46f2432) — solo lectura, sin commit
- CC-RAMA-T3205-REV-01: contraste de H-01..H-05 (ALTA) y H-04, H-06, H-07 (MEDIA) contra spec (D22-14..16, REQ-SUG22-012, REQ-IAD22-010/012, INV-022-001/008/009, NFR-022-006), data-model, plan (AD-22-06/08/10) y tasks (T3203, T3266, T3268, T3281, T3316, T3331). Informe claude/rama-022-T3205-revalidacion.md.
- Veredictos: H-01, H-02, H-03 CERRADAS; H-05 ABIERTA (no entrenamiento y retención del proveedor sin invariante; Gemini API sí cerrada); H-04 PARCIAL (falta dónde guardar rechazos); H-06 y H-07 CERRADAS en diseño.
- Huecos nuevos: N-1 merged_into sin regla de borrado (MEDIA), N-2 título recortado no anulado (MEDIA), N-3 rechazos sin clave en ai_usage (MEDIA), N-4 invariante de proveedor (MEDIA), N-5 almacenamiento (Neon) no declarado en aviso (MEDIA), N-6/N-7 BAJA.
- Sin cambios en specs ni src, sin [x], sin commit.

## 2026-12-07 · Feature 022 · H-08 copias, registros y exportación (Neo, Nivel 2) · solo lectura, sin commit
- CC-RAMA-H08-01: lectura de H-08 (rama-022-T3205-datos.md), revalidación y ai-notice-retention-DRAFT.md §3. Verificado en disco: terraform/buckets.tf (dumps/ 14 d, soft delete 0 s), logging.tf (_Default 30 d en código), scheduler.tf (argos-maintenance */15), vacuum-argos.yml (cron semanal), terraform/README.md:129-139 (runbook manual).
- H-RAMA-H08-01 MEDIA: la exportación del usuario (backup-use-cases.ts:205-215, RECORD_MODULES) NO incluye sugerencias ni ai_consents/ai_usage. Decisión de Neo: si el derecho de acceso debe incluirlas.
- H-RAMA-H08-02 MEDIA: plazos de copias (14 d) y registros (30 d) solo verificados en código; valor real en GCP y plan PITR 6 h de Neon sin verificar. Delegado a /link en solo lectura (V1-V7).
- Entregable: claude/rama-022-H08-copias-logs.md (tabla C1-C12, §2 exportación, §3 pendientes, §5 texto de copias con marcas PENDIENTE /link). Sin tocar specs, src ni terraform.

## 2026-12-09 · Feature 022 · T3432 revisión de retención, borrado y datos personales de la Enmienda E1 · solo lectura · sin commit
- CC-RAMA-T3432-01: lectura de la Enmienda E1 (spec 022), data-model §E1, ai-notice-unified, ai-notice-retention §3 (H-08), contratos DRAFT (ai-assistant 0.4.0, admin 1.13.0, suggestions 0.6.0, ai-consent 0.1.0), D6-17 y REQ-ESC6-025 (006), gate-003 H-RAMA-004.
- Veredictos: 1 REQUIERE REVISIÓN JURÍDICA (casilla única para tres finalidades; datos de salud en texto libre; Ley 1581 probable, a confirmar por abogado); 2 APROBADO CON CONDICIONES (sin cifrado de columna en esta entrega); 3 APROBADO CON CONDICIONES (nota exacta de copias: 14 d tras el borrado, PITR 6 h; corregir la línea actual de §3.2; reaplicar borrados al restaurar); 4 APROBADO CON CONDICIONES (recomiendo borrado inmediato al perder acceso); 5 APROBADO CON CONDICIONES (anular vector y título al retirar; decir que las sugerencias se conservan); 6 APROBADO CON CONDICIONES menor (sin fila de auditoría de IA en la matriz ni prueba de canario); 7 APROBADO CON CONDICIONES (la referencia debe ser REQ-ESC6-025, no D6-17; EDGE-022-020 contradice el retiro total y debe revocar el consentimiento de 006).
- Acta: claude/acta-022-T3432-rama.md. Sin commit, sin edición de specs, contratos ni src, sin marcar T3432.

## 2026-12-09 · Feature 023 · T3523 auditoría fecha de nacimiento, correo y Términos/Política · solo lectura · sin commit
- CC-RAMA-T3523-01: lectura de spec (D23-04/05/06, REQ-AUT23-001..005, INV-023-001/004), tasks T3523, delta auth-registration 0.1.0, src (birth-date.ts, auth/google use cases, sqlite/postgres repos y migraciones 0061/0057, audit-support.ts, cloud-logging.ts, use-case-support.ts) y textos legales (terms-content.ts, privacy-content.ts, legal-documents.ts, test t3519).
- H-RAMA-T3523-01 CRIT: privacy-content.ts:55 y :265 dicen «No pedimos fecha de nacimiento» / «No pedimos ni verificamos fecha de nacimiento»; el código persiste birth_date (auth-use-cases.ts:142, google-auth-use-cases.ts:341). Confirma H-A1. Además privacy-content.ts:43 «correo si lo indicas» contradice REQ-AUT23-001. Requiere decisión de Neo y revisión jurídica; no se toca el texto.
- Verificado PASS: no devolución (toPublicProfile/toSelfProfile sin birthDate), no logs (cloud-logging.ts:97 birthdate/birth_date/email; audit-support.ts:53 quita birthDate de USER), backup de usuario solo mascotas y registros, borrado de cuenta elimina la columna (sqlite-repositories.ts:293). Sin cambios en src/ ni tests/.
- Pendientes: traza D23-05 (user_existence_trace) sin código en disco; /admin «edad» (REQ-AUT23-005) sin llamador de ageInYears; Política no describe la traza de 36 meses. Veredicto completo en el informe de /rama para /morpheus.

## 2026-12-09 · Feature 023 · T3806 revalidación privacy-content.ts / terms-content.ts · solo lectura · sin commit · sin [x]
- CC-RAMA-T3806-01: H-A1/H-RAMA-T3523-01 CERRADA en disco (privacy-content.ts:43, :55, :265 ya dicen correo obligatorio, fecha 18+ y edad en /admin; birth_date en 0061/0057). Pendientes: correo único y «dos correos + principal» no aparecen en la Política (grep sin resultados).
- H-RAMA-01 ABIERTA en disco (no cerrada como indica log-rama.md:499, que es veredicto de diseño 022): scene-notice.ts:88 y :102 siguen diciendo «clave del propietario» y «tu propia clave», contra privacy-content.ts:115-117.
- H-RAMA-02 ABIERTA: scene-notice.ts:53 afirma «no se usan para entrenar»; privacy-content.ts:288 lo dice sin matiz, y :169-171 lo deja pendiente de validación legal. H-RAMA-03 no localizada en este log (solo «eliminado» en :296, sin definición).
- Hallazgos: ALTA (H-01 abierta); MEDIA (texto /admin edad sin llamador de ageInYears, birth-date.ts:50; «se eliminan junto con tu cuenta» sin plazo de copias 14 d/6 h; H-02; Política sin correo único ni dos correos); BAJA (terms-content.ts:45 comentario obsoleto). H-04 y H-05 (36 meses, T3809) quedan explícitas como pendientes con abogado.
- Verificado PASS: birth_date no sale en logs (cloud-logging.ts:93), auditoría (audit-support.ts:53, canonical-view.ts:11), respaldo (backup-use-cases sin email ni fecha); correo de Google en auth_identities con ON DELETE CASCADE. git status src/ tests/ vacío.

### 2026-12-10 — rama T3806 revalidación 649992a · solo lectura · sin commit · sin [x]
- CC-RAMA-T3806-02: revalidación de scene-notice.ts (:53, :88, :102), privacy-content.ts (:43, :55, :265, :169-170, :288), postgres-maintenance.ts (:56, :58), maintenance-use-cases.ts (:42-48 AUDIT_RETENTION_MONTHS=24), sqlite-unit-of-work.ts:107 y terraform/buckets.tf:26 (dumps/ 14 d).
- H-RAMA-01 CERRADA (scene-notice.ts:88 y :102 hablan de clave operada por Tipi, sin clave propia). H-RAMA-02 ABIERTA PARCIAL: scene-notice.ts:53-55 y privacy-content.ts:288 afirman como hecho que Google no entrena con los datos de Vertex; privacy-content.ts:169-170 lo deja pendiente de validación legal. MEDIA.
- Plazos verificados: audit_log y admin_audit_entries 24 meses (PG y SQLite, mismo cutoff); copias de dumps 14 d (Terraform). Sin ALTA ni CRIT. PITR 6 h de Neon sin verificar en disco (/link).
- Pendientes de abogado (no tocados): minimización, traza de 36 meses (ARBITER_AUDIT_RETENTION_DAYS=1095 no citado en Política), verificación de correo.

### 2026-12-10 — rama T3806 auditoría D23-23/D23-24 (HEAD 5b25104) · solo lectura · sin commit · sin [x]
- CC-RAMA-T3806-03: verificado (a) registro sin fecha (auth-use-cases.ts:133, google-auth-use-cases.ts:290 rejectBirthDateAtSignup tras 18+ y Términos), (b) birthDateSet (use-case-support.ts:341, self-emails.ts:20, account-use-cases.ts:130/151) y no-store (auth.routes.ts:60, account.routes.ts:23/26/29), audit-support.ts:53, /admin sin frase de edad (src/presentation/admin sin hits).
- H-RAMA-T3806-01 ALTA: terms-content.ts:47 y privacy-content.ts:54 y :265 dicen que el registro pide fecha de nacimiento (contra D23-23/REQ-AUT23-003). Privacy :54/:265 además dan finalidad «solo validar 18+» (D23-22/REQ-AUT23-013: solo estadísticas). Test t3519:32 y :35 fijan el texto viejo: cambio de texto exige tocar el test (keymaker).
- H-RAMA-T3806-02 MEDIA: privacy-content.ts:43 y :265 no dicen «opcional en Mi cuenta» ni «nunca pública ni en /admin» (REQ-AUT23-013). BAJA: terms-content.ts:45 y AuthPages.tsx:4 comentarios obsoletos. Pendientes de abogado sin tocar: minimización, 36 meses (T3809), Vertex (privacy:288 vs :169).

### 2026-12-10 — rama T3806 revalidación 926f6be (D23-23/D23-24) · solo lectura · sin commit · sin [x]
- CC-RAMA-T3806-04: registro sin fecha verificado (AuthPages.tsx y ChooseUsernamePage.tsx sin campo birthDate; auth-use-cases.ts:133 y google-auth-use-cases.ts:290 rejectBirthDateAtSignup). Política :43, :46 (fecha opcional, nunca pública ni en /admin), :269 y Términos :47 alineados a D23-23. /admin sin edad (ageInYears solo en domain/auth/birth-date.ts:50).
- H-RAMA-T3806-03 MEDIA: auditoría 24 meses ausente del texto de la Política (privacy:54 sin plazo; el 24 m solo en código, maintenance-use-cases.ts:42). Copias 14 d sí presentes (privacy:295).
- H-RAMA-T3806-04 MEDIA (pendiente abogado): Vertex «no entrenamiento» afirmado sin matiz en privacy:292 y scene-notice.ts:53 frente a privacy:174 («pendientes de validación legal»). Sin cambio, a decisión de Neo/abogado. BAJA: comentarios obsoletos AuthPages.tsx:4 y t3519 spec:16 («SI se pide»).
- Pendientes abogado (no tocados): minimización de fecha completa, 36 meses (T3809, ARBITER_AUDIT_RETENTION_DAYS=1095 sin citar en Política), re-aceptación si aplica. Sin CRIT ni ALTA nuevas.

## 2026-12-10 · Feature 023 · T3539 validación retención ai_usage (62/65 d) · solo lectura · sin commit · sin [x]
- CC-RAMA-T3539-01: lectura de ai-limits.ts:25, ai-maintenance.ts:26, ai-usage.port.ts:8-33, sqlite/postgres-ai-repositories (purgeBefore `day < cutoff`, costOfMonth sobre filas COST), account-use-cases.ts:361, maintenance-use-cases.ts:624, terraform/scheduler.tf:9 (*/15), privacy-content.ts:290/294/296/297, data-model.md:26 (023) y ai-notice-retention.md:83-84, 99.
- H-RAMA-T3539-01 MEDIA: el mes civil necesita 30 días hacia atrás como máximo; 35 ya lo cubre (no es necesario 62 para el contador mensual). 62 retiene además el mes anterior completo (máx. 61 días atrás). Recomiendo 62 por la orden de Neo; 65 solo añade 3 días sin función.
- H-RAMA-T3539-02 MEDIA: Política privacy-content.ts:290 dice «cuenta cuántas preguntas haces por día; se borra a los 35 días»; debe decir por día y por mes y el nuevo plazo. Privacy:294 promete volver a pedir consentimiento si el aviso cambia: decidir Neo/abogado.
- H-RAMA-T3539-03 INFO: costOfMonth (USD) y GLOBAL usan ai_usage con el mismo barrido (sin dato personal). Escena (quotaWindow, global_quota_used.YYYY-MM) no depende de ai_usage; su retención no verificada. Sin CRIT/ALTA. Sin cambios en src/tests/textos.

## 2026-12-10 · Feature 023 · T3583 auditoría de datos del Bloque C (4a6fe9f, bcef8a0) · solo lectura · sin commit · sin [x]
- CC-RAMA-T3583-01: lectura de spec D23-05/D23-23 y REQ-USR23-004/005/013, data-model `user_existence_trace`, migraciones 0063/0059, port, sqlite/pg repos, account-use-cases:369, admin-registration:119, auth/google reserva, admin-user-deactivation, auditUserAction, maintenance y privacy-content §10 (:250-262), T542 y terraform/bootstrap+buckets (dumps/ 14 d).
- H-RAMA-T3583-01 ALTA (documental): `removed_at` (código y migración) frente a `deleted_at` (spec D23-05 a y data-model:21,23). Verdad = `removed_at`: T542 (REQ-BOR-004) prohíbe «deleted» en columnas y SQL. Data-model y D23-05 deben corregirse antes de firmar.
- H-RAMA-T3583-02 MEDIA: copias fuera del purgado (dumps/ 14 d manual, PITR 6 h sin verificar, DIR local de migration-safety-021) no citadas para la traza en §10; :262 es genérico.
- Verificado PASS: solo columnas de D23-05 (sin correo, nacimiento, IP, mascotas, id de cuenta), sin edad, no exportado en backup, reserva uniforme (ERR-AUTH-USERNAME-TAKEN), usernames ASCII `^[A-Za-z0-9._-]+$` (la normalización de acentos no altera nada), baja ADMIN_BAJA con auditoría sin username. Sin CRIT. Bloqueo de cierre: solo corregir documentación de `removed_at`.

## 2026-12-10 · Feature 023 · Bloque C cierre: datos de clave temporal (05f0e76, 7b94724) · solo lectura · sin commit · sin [x]
- CC-RAMA-T3579-01: lectura de migraciones PG 0060 y SQLite 0064, setTemporaryPasswordState (sqlite:402, pg:217), admin-users-use-cases.ts:276-289 (reset), account-use-cases.ts:181-200 (cambio), auth-use-cases.ts:194, audit-support.ts, canonical-view.ts:14-16, cloud-logging.ts:95, admin-governance.routes.ts:103-106, :161-173, DELETE users (sqlite:307, pg:241), data-model.md y privacy-content.ts:43.
- H-RAMA-T3579-01 MEDIA (documental): data-model.md no lista must_change_password ni temporary_password_issued_at (0 coincidencias); D23-10 «de un solo uso» tampoco se refleja. H-RAMA-T3579-02 MEDIA: Política (privacy-content.ts) no describe la clave temporal emitida por admin, hash, caducidad 24 h ni los dos campos.
- Verificado PASS: clave temporal y nueva solo como hash (admin-users:286, account:186-199); auditoría reset sin estados ni clave; canonical-view excluye passwordHash; logs redactan temporarypassword/newpassword; respuesta reset no-store; borrado de cuenta elimina ambas columnas; PG 0060 aditiva (ADD COLUMN, sin relleno), paridad con SQLite 0064, TEXT como el resto. Sin CRIT/ALTA. BAJA: expirada la clave, su hash persiste hasta cambio o baja; «de un solo uso» no se impone (login repetible en 24 h).

- 2026-12-10 rama D-2 (023): validación de migración UPDATE condicional scene.global_quota_max 80→66. CC-D2: criterio `updated_by_user_id IS NULL` DESCARTADO (admin también deja NULL, MER-09); se usa `updated_at <= applied_at` de 0049 (SQLite) / 0045 (PG) en schema_migrations.
- H-D2: auditoría (admin_audit_entries) tiene purga por antigüedad; NO se usa NOT EXISTS como prueba.
- Archivos propuestos en claude/migraciones-propuestas-023-D2/ (0066 SQLite, 0062 PG), NO en carpetas de migraciones (el migrador aplica pendientes al arrancar). Dictamen en claude/dictamen-rama-D2-escena-66-2026-12-10.md. Sin commit, sin push, sin tests, nada aplicado.

- 2026-12-11 rama T3636 (023 Bloque F, commits 362a759..b23b30a): dictamen APROBADO CON CONDICIÓN en claude/dictamen-rama-T3636-bloque-f-2026-12-11.md. 0 CRIT, 1 ALTA (A-1 proveedor Resend fijado en código sin decisión de Neo, T3624 [ ]), 5 MEDIA (M-1 purga PENDING vencidas al doble del plazo por cutoff en expires_at; M-2 HMAC del correo con el mismo secreto de auditoría, no rotable; M-3 baja de cuenta deja ids y email_hash, diverge de FK CASCADE de data-model; M-4 token en consulta de /register en logs de Cloud Run, coincide con T-1 de trinity; M-5 aviso de privacidad sin invitaciones ni proveedor; M-6 remitente no-reply@tipi.pet no fijado).
- H-T3636: sin cambios en src/, tests/ ni contratos; sin suites; sin push; T3636 no marcada [x]. Verificado: migraciones sin columna de correo ni default con datos personales; logs solo reason/providerStatus; 202 neutro; plantilla sin mascotas ni clínicos.

## 2026-12-11 — T3659 auditoría de datos y privacidad del contacto QR
- CC: dictamen APROBADO CON CONDICIÓN escrito en claude/dictamen-rama-T3659-qr-2026-12-11.md (commits 6d7611e, 3165683, a9aaa55).
- H: aviso del formulario sin implementar en src/presentation (ALTA); política de privacidad sin mención QR/lector (ALTA).
- H: purga corre en runMaintenance cada 15 min (terraform/scheduler.tf:11), no diaria; tras pasos sin catch (maintenance-use-cases.ts:697-716).
- Sin cambios en src/, tests/, contratos; sin push; sin [x].

## 2026-12-11 — T3748 dictamen R2 cuenta (6301c83, retención de 873f560)
- Veredicto APROBADO CON CONDICIÓN: 0 CRIT, 0 BLOQUEO; C1 ALTA (Política §12 no describe correos de reset, avisos de cuenta, resumen admin ni retención de 7 días); C2 MEDIA (marca Tipi en código frente a ARGOS en prototipos R1/R2 aprobados, decisión de Neo); C3 MEDIA (texto «cerramos tus sesiones» falso en cambio desde Mi cuenta).
- Verificado conforme: baja resuelta antes del borrado dentro de la transacción y enviada tras commit (3 caminos), correos de cuenta solo al principal, resumen admin con conteo y enlace, sin PII en logs, retención de tokens como máximo (purga por creación).
- BAJA: B1 reset a dirección tecleada; B2 usuario en aprobación; B3 fallo silencioso del modo de envío (transactional-email.ts:56-60); B4 IP en claro y clave HMAC compartida con invitaciones; B5 criterio de purga por creación; B6 Términos sin correo.
- Dictamen claude/dictamen-rama-R2-cuenta-2026-12-11.md; commit local solo de ese archivo; sin push, sin [x], sin tocar src ni contratos.

## 2026-12-11 — T3756 dictamen R3 correo de notificaciones (6a6e690..7af2234)
- Veredicto APROBADO CON CONDICIÓN: 0 CRIT, 0 BLOQUEO; C1 ALTA (§13 línea 327 afirma que el aviso del QR «no se envía por correo»: falso tras R3); C2 ALTA (§12 no describe el canal de correo, H-R3-01, Resend ni retención de 45 días); C3 MEDIA (base legal y default de QR_CONTACT_LEFT, decisión de Neo); C4 MEDIA (supresión R4 pendiente).
- Verificado conforme en código: defecto sin escritura masiva, correo verificado o Google, plantillas con campos cerrados sin datos del lector, purga a 45 días por sent_at, cascada FK PG y SQLite, reserva con user_id, dedupe_key y sent_at, canal de correo anotado antes de la preferencia in-app.
- BAJA: B-1 PUT sin verificación; B-2 petLink con id interno; B-3 sent_at es reserva; B-4 contactId sobrevive al borrado del contacto; B-5 §12 no nombra preferencias ni reservas en el borrado.
- Dictamen claude/dictamen-rama-R3-correo-2026-12-11.md; commit local solo de ese archivo; sin push, sin [x], sin tocar src ni contratos.

## 2026-12-11 — revalidación textos Política R3 (8743801, C1/C2)
- Veredicto BLOQUEADO: §13 línea 328 y §12 línea 315 dicen «solo si lo activas» y «con tu activación», pero QR_CONTACT_LEFT viene activo por defecto (email-topics.ts:16; dispatch:47). C2 cumple (a)..(g) salvo esas frases; C4 sin promesa de supresión.
- BAJA: «de cada envío» inexacto (reserva antes del envío); «datos clínicos» es promesa de futuro para R5. Base legal queda para decisión de Neo (C3).
- Dictamen claude/dictamen-rama-R3-textos-revalidacion-2026-12-11.md; commit local solo de ese archivo; sin push, sin [x], sin tocar src ni contratos.

## 2026-12-11 · Feature 023 · Revalidación 2 de textos de Política (886ce71), hallazgos 1, 2 y 4 · solo lectura de código · sin [x]
- CC-RAMA-REVAL2-01: revisión de `privacy-content.ts` en 886ce71: §13 línea 328 y §12 línea 315. Se contrastó con `email-topics.ts:16` (QR_CONTACT_LEFT true) y `notification-email-dispatch.ts:47-64` (defecto, requisitos de envío, reserva antes de enviar).
- Hallazgo 1 (§13): CONFORME. «solo si lo activas» retirado; texto nuevo verdadero con defecto true. Observación BAJA opcional: no dice que viene activo por defecto ni la exigencia de correo verificado y modo ALL.
- Hallazgo 2 (§12 «si un tema está activo»): CONFORME. Admite el defecto true. Observación BAJA opcional: no nombra qué tema viene activo.
- Hallazgo 4 (registro «Al preparar un envío» y «fecha de preparación»): CONFORME con `dispatch:62-64`, la reserva precede a `send` y queda aunque falle.
- Pendiente C3 («Base: ... con tu activación», línea 315): no revalidado, sigue abierto para decisión de Neo.
- H-RAMA-REVAL2-01 BAJA (opcional): precisar en §13 el defecto activo y la condición de correo verificado. No bloqueante.
- Veredicto: APROBADO CON CONDICIÓN (solo C3). Dictamen: claude/dictamen-rama-R3-textos-revalidacion2-2026-12-11.md. Sin código, sin contratos, sin push, sin logos.json.

## 2026-12-11 · Feature 023 · T3766 dictamen R4 (listas Novedades, baja RFC 8058, supresión y webhook) · solo lectura de código · sin [x]
- CC-RAMA-R4-01: revisado 5bb1bb3, ba5ca9d y 4bbf8ca contra spec REQ-INV23-021..024, EDGE-023-027/028, data-model y research T3757. Alta atómica en auth-use-cases.ts:156-188 (decisión de Neo: reportada tal cual).
- H-RAMA-R4-C ALTA (operación): no hay exclusión en terraform/logging.tf para /api/email/unsubscribe?token=; el registro de Cloud Run guarda la query. Condición antes de desplegar (T3774).
- H-RAMA-R4-A MEDIA: isSuppressed solo consulta hash_version vigente; sin _PREV, rotar la clave de supresión reactiva direcciones que rebotaron. Condición antes de rotar.
- H-RAMA-R4-B MEDIA: verifyUnsubscribeToken solo acepta la versión vigente; tras rotar, los enlaces de correos previos no dan de baja. Condición antes de rotar o de R5.
- Textos: Política §9:233 («no enviamos ... boletines») ALTA y §12 sin lista, baja, supresión ni retención 24 meses ALTA; pendientes de Neo, sin editar.
- Veredicto: APROBADO CON CONDICIÓN. Dictamen: claude/dictamen-rama-R4-2026-12-11.md. Sin push, sin logos.json, sin src/ ni contracts/**.

## 2026-12-11 — Revalidación de textos Política §9/§12 Novedades (0ffb779) · solo lectura · sin [x]
- CC-RAMA-TXT-01: diff 0ffb779 de privacy-content.ts (§9:233, §12:310 y :316) contrastado con AuthPages.tsx:375, email-lists.ts:6/:61-64/:84, postgres/sqlite-email-lists-repository, maintenance-use-cases.ts:541-557, migraciones 0072/0076 (FK cascade) y 0073/0077 (sin FK), tasks.md T3808 (:73) y T3624 (:168).
- §9: CONFORME. Casilla sin premarcar verificada.
- H-RAMA-TXT-01 ALTA: §12:316 dice que solo el rebote duro suprime; el código suprime también por queja para la lista (scope MARKETING).
- H-RAMA-TXT-02 ALTA: §12:316 promete borrado a 730 días del consentimiento; las suscripciones activas no se purgan.
- H-RAMA-TXT-03 ALTA: «o antes si eliminas tu cuenta» cierto solo para email_subscriptions; email_suppressions no tiene FK a users (0077:2-3).
- H-RAMA-TXT-04 MEDIA: T3808 no dice que retire el aviso BORRADOR y T3624 no depende de T3808; comentario :309 dice «cinco» (son seis).
- Veredicto: BLOQUEADO. Dictamen: claude/dictamen-rama-R4-textos-revalidacion-2026-12-11.md; commit local solo de ese archivo. Textos pendientes de Neo; sin editar.

## 2026-12-11 — Revalidacion 3 de textos §12 Novedades (commit 66c1a86), solo lectura
- Verificado en codigo: queja suprime lista (MARKETING) y no reset/verificacion (ALL = solo rebote duro); suscripcion activa no se purga; baja se purga a 730 dias desde updated_at; supresiones sin FK y sin borrado al eliminar cuenta; H-5 resuelto (T3808 retira aviso; T3624 Dep T3808).
- Condiciones: C-1 texto de queja omite avisos de mascotas (MARKETING en notification-email-dispatch:57); C-2 emisor R5 debe usar MARKETING; C-3 bump de version legal (0.2.0) antes del cierre.
- Veredicto: APROBADO CON CONDICION. Dictamen: claude/dictamen-rama-R4-textos-revalidacion3-2026-12-11.md. Sin editar codigo, textos ni tasks.md; sin [x], sin push.

## 2026-12-11 · Feature 023 · Cierre R5: revalidación corta de C-1 y verificación de correos de R5 · solo lectura · sin [x]
- CC-RAMA-R5-01: C-1 (R4) cerrado: §12 «Correo de notificaciones de mascotas» (privacy-content.ts:315) dice que queja o rebote duro bloquean avisos de mascotas por correo sin afectar clave ni verificación; coincide con notification-email-dispatch.ts:69 (MARKETING) y transactional-email.ts:64 / email-verification-use-cases.ts:79 (ALL). Nota: la brief citaba :57; la supresión está en :69.
- CC-RAMA-R5-02: C-2 (R4) conforme: novedades-notice.ts:115 usa MARKETING; subscribed=1 con consent_at (listSubscribed, postgres-email-lists-repository.ts:26), ACTIVE (:109), correo principal VERIFIED (:110-111), modo ALL (:67-68).
- CC-RAMA-R5-03: RFC 8058 conforme: novedades-notice.ts:116-122, list-email-footer.ts:19-21, resend-email-sender.adapter.ts:36, requireUnsubscribe en server.ts:273. Pie buildListFooter en news-template.ts:42.
- CC-RAMA-R5-04: recordatorios R5 sin datos clínicos, microchip ni contraparte: catálogo cerrado notification-templates.ts:13-25, despachador rellena solo claves del catálogo (dispatch:70-77), emisor pasa solo petName/occurredAt/careLinkId (notification-emitter.ts:102).
- Hallazgos: N-1 BAJA (novedades-notice.ts:107 no relee consent_at); N-2/N-3/N-4 INFO. Condición abierta C-3 de R4: legal-documents.ts:25/:33 siguen en 0.2.0 (bump antes del test:gate final y PR).
- Veredicto: APROBADO CON CONDICIÓN (solo C-3 de cierre). Dictamen: claude/dictamen-rama-R5-cierre-2026-12-11.md. Sin código, sin contratos, sin push, sin logos.json.

## 2026-12-11 · Feature 023 · Bloque I (#112) · texto de retención del cuidador con cuenta · solo documentación · sin [x]
- CC-RAMA-FOT-01: redactado `claude/texto-retencion-foto-cuidador-cuenta-2026-12-11.md`. Texto de cuenta (2 frases, sin «enlace», sin hora concreta): regla `purgeAfter` = min(fin de acceso de cuidador, 90 días), igual que contrato (b).
- H-RAMA-FOT-01 MEDIA: REQ-FOT23-003 nombra solo «enlace de cuidador»; la cuenta no tiene enlace. Propuesta a /architect: «enlace o acceso de cuidador». No editado.
- H-RAMA-FOT-02 MEDIA: `foto.html` no contiene el literal [TEXTO-RAMA] (solo contract:153); el prototipo solo tiene la variante de enlace. Propuesta de copia para /sati.
- H-RAMA-FOT-03 ALTA (legal, Nivel 2): privacy-content.ts no menciona al cuidador ni la foto del cuidador; la Política debe describirla antes de activar el Bloque I (bump + abogado).
- H-RAMA-FOT-04 BAJA: el prototipo muestra nombres de cuenta en el historial («Camilo (cuenta)») y listCareActionPhotos dice «sin nombres de cuentas ajenas»; decisión pendiente de Neo.
- Sin edición de src/, tests/, contracts/, spec ni tasks; no se tocan los archivos sin commitear de Neo; sin [x], sin push.

## 2026-12-11 · Feature 023 · T3699 · Auditoría de retención y purga de la foto del cuidador (Bloque I, commits d79c4b1..3881e05) · solo lectura · sin [x]
- CC-RAMA-T3699-01: regla `purgeAfter` (domain:34-38), recálculo por revocación de enlace (care-link-support:27) y de acceso a la mascota (care-routine:258), purga fila+cola en la misma transacción (maintenance:35-40): conforme.
- H-RAMA-T3699-01 ALTA: la baja de cuenta revoca enlaces con ACCOUNT_DELETED sin recordRevoked (account-use-cases:404-407); las fotos por enlace conservan el vencimiento original.
- H-RAMA-T3699-02 ALTA: membresía, asignación o co-propiedad perdidas no recalculan la foto de la cuenta cuidadora (household:402-411, assignment:134, co-ownership:57); es el límite de keymaker. Depende de definir «acceso de cuidador» (fila vs efectivo): pedir a /architect.
- H-RAMA-T3699-03 ALTA (Nivel 2, confirmado H-RAMA-FOT-03): la Política no describe la foto del cuidador; privacy-content:166 dice que la ven los miembros del hogar, lo que no es cierto para esta categoría. No editada.
- Hallazgos MEDIA: objeto care/ no encolado en la baja de mascota/cuenta/respaldo (postgres-repositories:623-634; conciliación 15 min); foto de acción deshecha visible hasta 90 días (use-case:204, :241); REQ-FOT23-003 solo nombra enlace.
- Texto propuesto: no aprobar el de cuenta ni el de enlace tal cual hasta corregir ALTA-1 y ALTA-2.
- Informe: claude/informe-rama-T3699-retencion-bloque-i-2026-12-11.md. Sin cambios en src/, tests/, contracts/ ni tasks.md.

## 2026-12-11 · Feature 023 · ALTA-3 · borrador de texto de Política para la foto del cuidador · solo documentación · sin [x]
- CC-RAMA-ALTA3-01: redactado `claude/borrador-politica-foto-cuidador-2026-12-11.md`: §3 tres elementos nuevos (datos y base, quién la ve, plazo y derechos), §6 línea 166 corregida (la foto del cuidador no la ven los miembros del hogar), §10 opcional.
- H-RAMA-ALTA3-01: el deshacer no purga la foto (MEDIA-2 T3699); la frase «si deshaces» depende de implementarlo o se quita. Bloqueante para esa frase.
- H-RAMA-ALTA3-02: borrado al eliminar cuenta depende de encolar care/ (MEDIA-1); §10 opcional hasta corregir.
- Verificado: la foto del cuidador no entra en rutas de IA (grep) y la sanitización conserva solo orientación EXIF (user-avatar-image.ts:93). Pendiente de Neo y abogado; no es dictamen jurídico.
- Sin edición de privacy-content.ts ni legal-documents.ts; sin push, sin [x].

## 2026-12-11 · Feature 023 · Bloque J · nota de localStorage del indicador de Novedades · solo documentación · sin [x]
- CC-RAMA-NOV-01: clave `tipi.novedades.visto` (solo MAYOR.MENOR.PARCHE vista) no es dato personal por sí mismo; sin identificador ni envío al servidor según diseño de T3710 §4 (verificar en T3714).
- H-RAMA-NOV-01 MEDIA: §8 Cookies de privacy-content.ts dice «solo cookies técnicas» y no menciona el almacenamiento local; recomendada una frase nueva. Si no es «estrictamente necesario», el abogado puede exigir consentimiento previo.
- Texto propuesto en la nota, para el bump legal único de cierre (no editado: privacy-content.ts y legal-documents.ts intactos).
- Nota: claude/nota-rama-localstorage-novedades-2026-12-11.md. Sin src/, tests/, contracts/, push.

## 2026-12-11 · Feature 023 · T3808 · borrador consolidado único de Términos y Política (bump de cierre) · solo documentación · sin [x]
- CC-RAMA-T3808-01: redactado `claude/borrador-terminos-politica-consolidado-2026-12-11.md` con cuatro apartados: (a) foto del cuidador (Política §3 tres elementos, §10 opcional, Términos §5), (b) lector QR y teléfono de la ficha pública (§3 y §13 ítem 6), (c) correo, invitaciones y RFC 8058 (sin cambio de texto; retirar aviso de borrador §12 líneas 309-310), (d) localStorage `tipi.novedades.visto` (§8). Sin editar privacy-content.ts, terms-content.ts, legal-documents.ts ni TERMS_VERSION.
- H-CONS-01 ALTA: la frase aprobada de UI «solo la ven quienes tienen acceso» no coincide con el código (titular ALL; cuenta cuidadora con BASIC_LOG solo las suyas; resto ninguna) (care-action-photo-use-cases.ts:188-191, :236-241).
- H-CONS-02 MEDIA: corrijo mi borrador anterior: §6 línea 166 habla de la imagen de la escena, no de la foto del cuidador; no se cambia.
- H-CONS-03 ALTA: el teléfono de la cuenta sale en la ficha pública (emergency-support.ts:110-122, MAX 2) y no aparece en la Política (ni §3 ni §13). Dato del titular, distinto del contacto del lector (que solo ve el dueño).
- Veredicto de texto: pendiente de Neo (versión, seis puntos de borrador, teléfono, base de la foto) y del abogado (bases de consentimiento, cookies/localStorage, plazos marcados como sujetos a revisión, referencias geográficas ya vigentes, que no se repiten aquí).
- Commit local solo del borrador y de esta bitácora; sin push, sin [x], sin firmas, sin tocar src/ ni tests/. Registro de bus no comiteado.

## 2026-12-11 · Feature 023 · T3808 · actualización del borrador consolidado con decisiones de Neo · solo documentación · sin [x]
- CC-RAMA-T3808-02: reescrito `claude/borrador-terminos-politica-consolidado-2026-12-11.md`: frase de «quién la ve» igual a la UI (H-CONS-01 resuelto); retención de cuenta igual a `5c9bb3d`; teléfono de la ficha en §3 y §13 con base de consentimiento; C3 ya coincide con §12:315; localStorage en §8 sin cambio de texto.
- H-CONS-12 ALTA: `legal-documents.ts` ya está en 0.2.0; el bump a 0.2.0 no cambia la versión ni fuerza nueva aceptación. Neo confirma 0.2.0 u otra antes de tocar src/.
- Lista final «para abogado» (A1–A10) con bases de consentimiento, excepción localStorage, plazos y jurisdicción. Sin lugares geográficos. Sin editar privacy-content.ts, terms-content.ts, legal-documents.ts, src/, tests/ ni contracts/.

## 2026-12-13 · Feature 023 · T3833 · revisión de privacidad y retención de la traza y de la reserva de username · SOLO LECTURA
- CC-RAMA-T3833-01: revisados 4b45e6e y 2f1ecde (0743734..HEAD): domain/account/user-existence-trace.ts, repos memory/sqlite/postgres, port, account-use-cases.ts (eraseAccountInTransaction), admin-user-deactivation-use-case.ts, audit-support.ts, migraciones PG 0077 y SQLite 0081.
- H-RAMA-T3833-01 ALTA: privacy-content.ts:258-259 dice que la reserva del nombre dura 36 meses y se libera al purgar; código y spec (D23-05 b/c, REQ-USR23-013, EDGE-023-017) dicen 30 días (`reserved_until`). Texto publicado en la app contradice la regla.
- H-RAMA-T3833-02 MEDIA: la traza guarda `deletion_reason` (motivo de baja) y no aparece en D23-05 (a) ni en privacy-content.ts:255. Enum cerrado, sin texto libre (PASS en INV-023-001), pero falta documentarlo.
- H-RAMA-T3833-03 MEDIA (preexistente): la auditoría ACCOUNT_DELETE guarda previousStateHash = SHA-256 sin clave del perfil completo (incluye `id` UUID, username, timestamps). audit-support.ts:69, state-hash.ts:12, canonical-view.ts (solo excluye email/displayName/microchipId y secretos).
- Veredicto: APROBADO CON CONDICIONES (reserva e historial separados PASS; tres repos en paridad PASS; sin correo en traza PASS; baja sin texto libre PASS). Informe completo en el mensaje de devolución; no se escribió archivo .md de informe por regla del rol.
