# Bitácora Incremental — Rama (`/rama` — Privacidad, Habeas Data y Respaldos Atómicos)

> Regla Write-Ahead Log: cada micro-hito se registra aquí y en `claude/registro-proceso-argos.md` antes de responder.

## `[2026-11-10 | F4: insumo de privacidad y atomicidad, Feature 002]`
- Checkpoint: entregado `.specify/memory/audits/f4-insumo-rama-privacidad.md` (datos por entidad, secuencia de eliminación A1-A4 y B1-B11, atomicidad de importación, 11 riesgos R-01..R-11, 7 decisiones D-1..D-7).
- Todo lo fuera de la spec 002 va marcado PROPUESTA. Fase B de la eliminación es 100 % atómica; los pasos no atómicos (NA-1..NA-6) son externos y tienen compensación.
- Solo documentación; sin edición de specs, contratos, src, tests, tasks ni constitución; sin commit ni push; nada marcado COMPLETED.

## 2026-11-11 · T224 verificación de privacidad (rebanada 1) · checkpoint
- credentials.security.spec.ts (11) y log-redaction.security.spec.ts (3): 14/14 pasan; buscan correo, contraseñas, token, cookie, hash, userId y username en logs, respuestas y volcado de la base.
- Mutation check: hook temporal en src/infrastructure/http/app.ts que registraba el cuerpo de la petición; las 3 pruebas de log-redaction fallaron; archivo restaurado (shasum OK, git diff vacío en src/). Primer intento con Buffer sin convertir no filtraba texto y no valía como mutante.
- Pendiente de cobertura: displayName en logs sin aserción; correo ausente en respuestas de export/hogar sin aserción. T224 no marcada (techo REVIEW); informe rebanada-1-rama.md sin escribir por restricción.

## 2026-11-11 · T224 informe · checkpoint (inicio)
- Escribo .specify/memory/audits/rebanada-1-rama.md con la evidencia ya registrada arriba.
- Solo ese archivo; sin tocar src/tests/tasks; T224 no se marca.

## 2026-11-11 · T224 informe · checkpoint (fin)
- Entregado .specify/memory/audits/rebanada-1-rama.md (5 secciones, 4 brechas B1-B4 hacia T225).
- T224 no marcada; sin commit ni push.

## 2026-11-13 · T269 revisión de la rebanada 4 · checkpoint (inicio)
- Revisión de privacidad de T265-T267 en HEAD 14a9b3d: ACCOUNT_DELETE con HMAC, pseudonymizeUser, secure_delete + checkpoint WAL, purga ADR-002-14, fila MIGRATION.
- Solo se escribe .specify/memory/audits/rebanada-4-rama.md; sin tocar src/tests/tasks/logos; T269 no se marca; sin commit ni push.

## 2026-11-13 · T269 · checkpoint (fin)
- Pruebas del alcance: 6 archivos, 68/68 pasan (incluye log-redaction 3/3). Prueba física propia (script en scratchpad): userId 20 apariciones en db tras commit, 0 tras wal_checkpoint(TRUNCATE).
- Hallazgos: H-1 baja (ARGOS_AUDIT_RETENTION_DAYS configurada pero ignorada: purga fija en 24 meses); D-1 y D-2 decisiones para Neo (clave de desarrollo fija si NODE_ENV != production; secure_delete/UPDATE sin prueba de bytes en la suite). Fuera de alcance: 4 pruebas rojas en sqlite-backup-import.spec.ts (US7).
- Informe entregado: .specify/memory/audits/rebanada-4-rama.md.

## 2026-11-13 · T281 auditoría de exportación/respaldo (Rebanada 5) · checkpoint (inicio)
- Auditoría de privacidad HEAD 304ed41: exportación sin datos ajenos, token solo en cabecera/hash, vista previa genérica, auditoría sin PII. Solo se escribe .specify/memory/audits/rebanada-5-rama.md; sin tocar src/tests/tasks/logos; T281 no se marca; sin commit ni push.

## 2026-11-13 · T281 · checkpoint (fin)
- 4 archivos, 76/76 en verde. 0 logs en archivos de respaldo. Token solo cabecera y SHA-256 en base. Vista previa sin oráculo de IDs ajenos.
- H-1 baja: access-control.security.spec.ts:86-98 compara ownerUserId/exportedByUserId inexistentes (undefined=undefined, aserción vacua). O-1: 409 de importación confirma existencia de UUID ajeno (diseño de spec).
- Informe entregado: .specify/memory/audits/rebanada-5-rama.md; sin commit, push ni [x].

## 2026-11-15 · gate 003 · checkpoint (fin)
- Veredicto D-06: ACEPTABLE CON CONDICIONES (C1..C6); ventana real = max(PITR 6 h, VACUUM semanal, dumps 7 d) y soft delete de GCS la alarga a ~14 d. Ratificación de Neo PENDIENTE.
- 14 hallazgos (6 altos, 5 medios, 3 bajos): logs con url/IP/detail de pg, restauración que resucita cuentas, respaldo v3 que no trae hogares ni auditoría, tfplan con secretos.
- Informe: .specify/memory/audits/gate-rama-003.md; sin ediciones de specs ni commit.

## 2026-11-18 · spec 006 (escena hogar pixel art) · revisión de privacidad
- Revisados 7 puntos de la spec 006 DRAFT contra 002 (HOUSE2-002, ACC-002) y 004 (GCS-004, ARC-001, D-13, NFR-ALM-002).
- Veredicto: PASA CON CONDICIONES (C1..C11); hallazgos altos: consentimiento por dueño de datos, EXIF solo en cliente, términos del proveedor sin fijar, imagen persiste tras salida de miembro.
- Informe: .specify/memory/audits/rama-006-privacidad.md; sin ediciones de specs/src ni commit. Nuevas D6-16/D6-17 para Neo.

## 2026-11-19 · Fase 12 (feature 006) · auditoría de privacidad del reenvío de fotos KEEP · solo lectura
- Alcance: decide-mode.ts:91-98, scene-run-use-case.ts:94-139 y 266-336, scene-use-cases.ts:82-108, scene-consent-use-cases.ts (revoke), scene-payload.ts / scene-spec.ts (ids excluidos), scene-audit.ts, postgres-scene-repositories.ts:110, select-visible-pets.ts:27, gemini-api-wire.ts:16-19, app-config.ts:32, notice (scene-notice.ts:36, 96; notice.ts:15 `gemini-api-draft-1`). Spec: REQ-ESC6-024..028, INV-ESC6-010, INV-ESC6-017, D6-20, N2-16.
- Veredicto: sin bloqueante de código. Consentimiento y retiro se aplican en la carga de entradas, en el claim y en T2. Ids, nombres y biografía no llegan al proveedor. Logs sin foto ni prompt. Cota 1+N cumplida. Descarte de KEEP primero sin fuga (la KEEP descartada sale de `sent`).
- Hallazgo ALTO: minimización. INV-ESC6-010 sigue diciendo «necesarias»; la enmienda D6-20 lo reinterpreta sin texto propio. Cada incremental reenvía fotos de mascotas ya incorporadas (decide-mode.ts:96). Decisión de Nivel 2 de Neo.
- Hallazgo ALTO: aviso (REQ-ESC6-026). Scene-notice.ts:36 cubre «avatar de cada mascota si consentiste» pero no declara el reenvío en cada actualización. El aviso gemini-api (scene-notice.ts:96) pide «solo imágenes de prueba» mientras la prueba en vivo usa fotos reales. Cambiar texto exige bump de noticeVersion y reconsentimiento. Decisión de Nivel 2 de Neo.
- Hallazgo MEDIO: el consentimiento por foto depende de `svc.realDriver` (scene-use-cases.ts:98, scene-run-use-case.ts:323). Acoplamiento a un flag: si un generador real se compusiera con realDriver=false, las KEEP sin consentimiento se enviarían. Recomendar prueba de guarda.
- Nota: el tope inline 18 MiB (gemini-api-wire.ts:16-19) deja ~0,67 MiB de holgura sobre 13 MiB base64. El fallo por tope de cuerpo es cerrado (adapter:80) pero no respeta el orden KEEP-primero. Sin fuga.
- Nota: no verifiqué un test específico de KEEP sin consentimiento (t855:304..346 cubren consentimiento retirado en ADD/REPLACE genérico).
- Dependencia REQ-ESC6-028: la producción rechaza gemini-api (app-config.ts:32). Exposición ampliada solo local/privada. Vertex no activo hasta T885.
- No modifiqué nada fuera de este log. Entrada en bus delegada a Morpheus.

## 2026-11-19 · Fase 13 (feature 006, T943 adelantado) · auditoría de privacidad y ciclo de datos del botón único · solo lectura
- Alcance: scene-use-cases.ts:98,104,159-183,331; scene-run-use-case.ts:236,258,314,323,331,118,123-129; decide-mode.ts:91,96-97; gemini-api-wire.ts:19; scene-consent-use-cases.ts (revoke, cancelInFlight); scene-audit.ts:51; scene-notice.ts:36,96; app-config.ts:32; 0009_home_scenes.sql:69-72; diff sin commit de build-image-prompt, pet-phrases, SceneBlock, scene-view. Pruebas leídas: t855:536 y :545. Sin ejecución de pruebas.
- Consentimiento: PASS con condiciones. Foto de mascota solo si el dueño tiene PET_PHOTOS vigente (carga de entradas y claim/T2 por mascota). Revocación purga imagen y cancela en vuelo (t855:545). Hallazgos M1 (acoplamiento a realDriver) y M2 (sin prueba negativa KEEP/REGENERATE sin consentimiento).
- Minimización: ALTO. REGENERATE (decide-mode:91) envía foto del hogar y todas las fotos vigentes (hasta N+1). REQ-ESC6-007 ya lo autoriza, pero D-1 cubre solo KEEP y INV-ESC6-010 dice «necesarias». Decisión de Nivel 2 sin resolver.
- Costo: sin duplicados automáticos. Adaptador sin reintento interno (gemini-api-wire:4), claim CAS PENDING→RUNNING (run:236, redelivery = NOOP), Idempotency-Key nueva por clic (SceneBlock:185), cooldown 60 s y 12/24 h (REQ-034). MEDIO M3: un fallo cuesta 0 de cuota ARGOS pero sí llamada al proveedor. MEDIO M4: en REGENERATE el tope de 13 MiB descarta fotos no-KEEP, marca degraded (run:118,124-129) y el mismo set se reenvía en cada clic.
- Retención y logs: PASS. Sin console ni logger en los 4 archivos nuevos; audit (scene-audit:51) solo householdRef HMAC, modo, número y resultado. scene_image_sources guarda owner_user_id (PK scene_id+owner_user_id, 0009:69-72): ids de usuario por diseño (REQ-ESC6-022/030), no fotos ni ids de mascota ni claves. Nota.
- Proveedor (REQ-028): sin cambio de política. Producción rechaza gemini-api (app-config:32). ALTO A2: aviso scene-notice:96 dice «usa solo imágenes de prueba» mientras D-3 autoriza fotos reales en la repetición local; scene-notice:36 no declara el reenvío en cada regeneración. Cambiar texto exige bump de noticeVersion (D-2, antes de T885).
- Veredicto: sin bloqueante de código. Decisiones N2 pendientes: minimización (A1), aviso y noticeVersion (A2). Prueba negativa y guarda (M1, M2) recomendadas antes de T943.
- No modifiqué nada fuera de este log. Bus central delegado a Morpheus.

## 2026-11-19 · Fase 13 · T943 (parte privacidad) tras N2-18 · verificación de la enmienda y del botón único · solo lectura
- Alcance: decide-mode.ts:76,88-96; scene-use-cases.ts:92,98,104,314,323,331; scene-run-use-case.ts:94-99,107-129,202-203,204,267,314; app-config.ts:361; scene-composition.ts:71,83; t855:536-589 (M2 en :557-589); gemini-api-composicion:45-53; tasks.md:189-190; spec.md:631 (N2-18). Diff ea2c0f7 de presentation/domain sin console, localStorage ni persistencia nueva. Sin ejecución de pruebas.
- Consentimiento: PASS. Foto de mascota solo con PET_PHOTOS vigente de su dueño (snapshot :98, claim y T2 :323). Retiro en vuelo: T2 CANCELLED (run:202-203, t855:545). M2 cubre REGENERATE sin consentimiento (t855:563) y revocación entre regeneraciones (t855:575). Nota: el segundo título dice «foto KEEP» y el escenario es REGENERATE.
- Minimización (N2-18): PASS, coincide con la enmienda. REGENERATE: scratch=true (decide-mode:76), sin escena previa (run:88), sin KEEP (decide-mode:91), RENDER con foto (:95); foto del hogar solo con HOUSEHOLD_PHOTO (scene-use-cases:104,331); acotado por maxPets (:92) y por fit de bytes (run:123). Ninguna otra imagen viaja.
- Costo: PASS. Cuota +1 solo en T2 publicado (run:204, quota-window.ts:66-69); fallos y cancelaciones no descuentan. Adaptador sin reintento (gemini-api-wire:4). Sin duplicados: generating rechaza (scene-use-cases:365), cooldown 60 s (:371). Nota: el reintento de lectura de almacenamiento (run:107) no es de proveedor.
- Retención y logs: PASS. Auditoría sin ids de mascota ni fotos (scene-use-cases:393). Sin console ni logger en los archivos nuevos. Sin migración nueva en el diff.
- Proveedor (REQ-028): PASS. Producción rechaza gemini-api (app-config:361) y real (scene-composition:71). Sin cambio de política.
- M1: el candado (gemini-api-composicion:45-53) basta para el alcance actual; las dos compuertas de producción ya lo cubren. Guarda de producción recomendable antes de T885, no bloqueante.
- Deudas: DEUDA-006-AVISO-REGENERACION (tasks.md:189) y DEUDA-006-M4-TOPE-REGENERATE (tasks.md:190) registradas.
- Veredicto: sin bloqueante ni alto de código. T943 privacidad puede cerrarse; la marca COMPLETED es de Neo. Bus central no tocado (misión: solo log-rama.md).

## 2026-11-19 · Fase 13 · T943 (privacidad) revalidación al cierre · HEAD ea2c0f7 + cambios sin commit · solo lectura
- Alcance revisado: build-image-prompt.ts (frase del hogar y PIXEL_REDRAW_RULE :27-29, :38-40 contador :48-51 y :75), pet-phrases.ts (animalCountLine :31-38, petSpeciesLabel :28), scene-view.ts (cooldownStep :72-76, startCooldownCountdown :81-101, sceneGenerateState :177-198), SceneBlock.tsx (contador vía remaining/startCooldownCountdown), scene.schema.json 1.1.1 (solo descripciones, sin propiedades nuevas). Sin ejecución de pruebas.
- Cambios sin datos nuevos: el conteo usa solo `species` (enum o speciesOther ya saneado, INV-ESC6-011) y excluye REMOVE; la frase del hogar usa el `photoRef` opaco ya existente. Ningún campo nuevo viaja a la IA respecto a la revisión T943.
- Contador: grep sobre scene-view.ts, SceneBlock.tsx, build-image-prompt.ts y pet-phrases.ts sin hits de localStorage, sessionStorage, indexedDB, console, fetch ni logger. Solo timers vía scheduler inyectado y estado de React en memoria. No se revisó browser-scheduler.ts por separado.
- Backend (application/infrastructure y decide-mode, scene-use-cases, scene-run-use-case, app-config, scene-composition): sin diff vs HEAD. Consentimiento y minimización N2-18 se mantienen tal como en la revisión T943.
- INV-ESC6-010/017: PASS. Prosa del prompt sin id, nombre, biography ni fallbackContext; scene-spec.ts excluye household.id y pets[].id por construcción.
- REQ-ESC6-028: PASS, sin cambio de política (app-config y composición siguen rechazando gemini-api y real en producción). D-3 acotado a repetición local privada (REQ-ESC6-037).
- Arrastre (no nuevo): scene-notice.ts:96 dice «usa solo imágenes de prueba y no fotos con datos reales» para gemini-api, lo que contradice D-3. Diferido por Neo (D-2 «no ahora», N2-18 A2). Clasificado alto, no bloqueante: el driver no existe en producción.
- Veredicto: PASS sin hallazgos nuevos. T943 (parte privacidad) sigue válida; tasks.md:309 sigue `[ ]` y la marca COMPLETED es de Neo. Bus central no tocado (misión: solo log-rama.md).

## 2026-11-19 · Feature 007 · T1012 privacidad (Bloque C, #13) · solo lectura
- Veredicto: BLOQUEADO parcial (solo carril #13). #11/#12/#14/#15/#51 PASS.
- Bloqueos: C1 enlace veterinario/ClinicalSummary (T1026); C2 respaldo por reemplazo revierte DECEASED->ALIVE sin aviso; C3 compatibilidad backup (T1013).
- deceasedAt: dato personal asociado al titular, no sensible segun artefactos; sin causa de muerte ni nota libre (C4).
- Acta: .specify/memory/audits/rama-007-privacidad.md. Sin edicion de specs/src, sin commit, sin [x].
2026-11-19 | rama | Fase 14 privacidad: PASS CON OBS. Acta rama-006-fase14-privacidad.md. T949 19/19. Condiciones C1 (Neo verifica fuentes DPA), C2 (retencion sin cifra), C3 (region us-central1 vs platform_parameters), C4 (T885), C5 (borrador en spec). Sin commit, sin [x].

## 2026-11-19 · Feature 007 · revalidación de privacidad de includeDeceasedAt (T1012/T1026) · solo lectura
- Alcance: 005 share-link 1.1.0 (schemas/share-link.schema.json:86-89, :164-167), clinical-summary (:54-57 deceasedAtIncluded, :107-118 lifeStatus/deceasedAt), share-links.openapi 3.4.0 (:5, :418-424, :223, :251), machine :154; src/domain/summary/clinical-summary.ts:41,72,136; shared-view-use-cases.ts sin cableado; audit-support.ts:41. Worktree argos-007 @ a63e285.
- Veredicto: PASS CON OBSERVACIONES. Default false y gate único en clinical-summary.ts:72; fail-closed porque el flag no está cableado en aplicación.
- Observaciones: O1 el esquema no liga deceasedAt a deceasedAtIncluded (sin if/then); O2 disclosure no emite deceasedAtIncluded (clinical-summary.ts:136); O3 cableado pendiente, repetir revalidación tras T1026. Sin fuga, sin logs con fecha.
- Acta: .specify/memory/audits/rama-007-revalidacion-includeDeceasedAt.md (worktree argos-007). Sin ediciones de contratos, src ni tests; sin commit, push ni [x].

## 2026-11-19 · Feature 007 · REVALIDACIÓN T1026 (cableado includeDeceasedAt) · HEAD 94e0865 · solo lectura
- Cableado verificado en commit 2e099b5: default false en CreateShareLinkUseCase, sameCreation con inmutabilidad (otro valor = ERR-SCHEMA-VALIDATION-FAILED/422), gate único clinical-summary.ts:72, deceasedAtIncluded condicional en :136.
- Migraciones: SQLite 0015 y Postgres 0011 con CHECK IN (0,1), DEFAULT 0 y sin fuga; paridad schema-parity 15 pasan (1 omitida: Postgres en vivo sin TEST_DATABASE_URL).
- Pruebas ejecutadas sin editar: UI 5/5, integración 8/8, API 4/4, con afirmaciones de valor. O2 y O3 cerradas. O1 abierta (contrato sin if/then, es de /architect). Obs: respaldo del propietario exporta deceasedAt por diseño (REQ-FAL7-009).
- Veredicto: PASS CON OBSERVACIONES. Acta actualizada en argos-007 (.specify/memory/audits/rama-007-revalidacion-includeDeceasedAt.md). Sin commit, push ni [x].

## 2026-11-21 · T1193 (Feature 008, #24) · auditoría de privacidad de searchInvitees · HEAD 6965d52 · solo lectura
- CC: alcance = SearchInviteesUseCase (household-use-cases.ts:223-234), ruta households.routes.ts:54-57, cloud-logging.ts:119-138,154-168, problem-details.ts:29,59-67, use-case-support.ts:165-172, repos PG/SQLite searchUsernamesByPrefix, rate limiter, terraform/logging.tf:6-13, contrato identity 004 (InviteeSearchResult) y openapi 004 (:1171-1205).
- Pruebas: t1188 unit+api 15/15 verdes; ops/logging + cloud-logging 19/19 verdes. Sin instalación, sin código modificado.
- H-RAMA-008-J-01 (ALTO): la URL con `?q=` llega al log de solicitudes de la plataforma Cloud Run. terraform/logging.tf solo excluye `/shared/`, no `/invitees`. Propuesta a /link.
- H-RAMA-008-J-02 (MEDIO, relacionado): NFR-008-004 afirma que el `code`/`state` del callback de Google se redacta en el registro de peticiones, pero la exclusión de plataforma tampoco lo cubre. Verificar a /link.
- Sin escritura ni recordAudit en la búsqueda; sin logger ni console en el caso de uso; respuesta solo `username`.
- Próximo paso: redactar .specify/memory/audits/rama-008-T1193-privacidad.md y cerrar la bitácora.
- Acta escrita: .specify/memory/audits/rama-008-T1193-privacidad.md. Pruebas T1188 15/15 y logging 19/19 verdes.
- Veredicto: PUNTOS 1-4 PASS (con obs. BAJO), 5 FAIL ALTO (registro de plataforma Cloud Run con ?q=, sin exclusion en terraform/logging.tf), 6 PARCIAL (sin base juridica ni retencion documentadas; Neo decide). Mitigacion recomendada: exclusion tipo T793 para /invitees?q= (a), aplicada por Neo tras terraform plan.
- Hallazgo relacionado H-RAMA-008-J-02 (MEDIO): NFR-008-004 dice que el code/state del callback de Google se redacta en el registro de peticiones; solo es cierto en la app, no en plataforma.
- Corregido en el acta: ventana del limitador = 1 minuto (invitee-search-config.ts:12).
- T1193 NO se marca. Sin commit, push, [x], ni toque a logos.json o al bus central. Bus delegado a Morpheus.

## 2026-11-21 · Feature 008 · T1134 [GOV] privacidad (NFR-008-004, REQ-VIN8-004, SC-008-063) · HEAD d1369af · en curso
- CC: alcance leído: google-auth-use-cases.ts, google-auth.routes.ts, cloud-logging.ts, audit-support/canonical-view, account-use-cases.ts (DeleteAccount), repos SQLite/PG, migraciones 0013/0017, maintenance-use-cases, terraform/logging.tf.
- Hipótesis a probar: (a) filas oauth_flow_states consumidas conservan pending_email/pending_subject hasta que arranque otro flujo (purga solo en beginAuthorization; mantenimiento no la incluye); (b) redactSecrets no cubre code/JWT/sub; (c) borrado en cascada de auth_identities y oauth_flow_states.
- Pruebas nuevas: tests/unit/t1134-*.spec.ts y tests/security/t1134-*.security.spec.ts. Sin tocar src, spec, tasks ni contratos.
- Pruebas nuevas: tests/unit/t1134-privacidad-retencion-cascada-008.spec.ts (11) y tests/security/t1134-privacidad-logs-callback-008.security.spec.ts (7). 18/18 verdes; 3 defectos reales como it.fails (H-RAMA-008-T1134-01 MEDIO, -02 BAJO, -03 BAJO). Verificado que fallan por la aserción esperada.
- H-RAMA-008-T1134-01 (MEDIO): oauth_flow_states solo se purga al iniciar un flujo (google-auth-use-cases.ts:87). La purga de mantenimiento (SQLite y PG) no la incluye. Una fila USERNAME consumida conserva pending_email y pending_subject tras vencer, sin límite si no hay tráfico de Google. Propuesta a /keymaker: incluir oauth_flow_states en purgeExpired (ambos motores) y/o anular pending_* al consumir.
- Logs: el registro de la app solo guarda método y ruta con plantilla (cloud-logging.ts serializeRequest); code/state/error del callback no salen por la app. El registro de plataforma de Cloud Run sigue pendiente: exclusiones en terraform/logging.tf para /api/auth/google/callback y /invitees?q= existen, sin aplicar (Neo, Nivel 2, tras terraform plan). No se ha tocado terraform.
- Auditoría: la vista canónica excluye email/displayName/passwordHash; el hash no depende del correo; el alta por Google y la vinculación no escriben correo ni sub. Borrado: auth_identities y oauth_flow_states con ON DELETE CASCADE (verificado en SQLite con PRAGMA y en vivo; PG solo por DDL, sin base en esta ejecución).
- tsc PASS, verify-oracles CUMPLE (450 archivos, 0 oráculos débiles), t1117/t1120/t1125/t1126/t1114/cloud-logging/account-deletion/t582/t1116 verdes (137 antes de añadir las nuevas).
- Veredicto T1134: PASS CON OBSERVACIONES. Bloqueo de cierre por H-RAMA-008-T1134-01 (MEDIO). Sin commit, sin [x], sin push, sin tocar spec/tasks/contracts/src/terraform.

## 2026-11-21 · Feature 008 · H-RAMA-008-T1134-01 · retirada del it.fails (parte a) y pendiente (b) · sin commit
- CC: convertida la prueba de purga en `it` normal en tests/unit/t1134-privacidad-retencion-cascada-008.spec.ts. Verifica que la fila USERNAME consumida y vencida (con pending_email/pending_subject) desaparece tras maintenanceCutoffs. Pasa con la purga de keymaker (sqlite-unit-of-work.ts). Sin tocar src/**, spec, tasks, contracts, generated, migraciones, terraform ni logos.
- Parte (b) NO CUBIERTA: anular pending_* al consumir choca con el CHECK de 0017 (SQLite) y 0013 (PG). Decisión de esquema de Neo/architect. No hay prueba ejecutable: it.skip/it.todo lo marca verify-oracles como oráculo débil (FALLA), así que queda un bloque de comentario "PENDIENTE DE DECISIÓN DE ESQUEMA".
- Gates: vitest 3 archivos 20/20 verdes (11 + 2 + 7). tsc 0. verify-oracles CUMPLE (451 archivos, 0 débiles).
- Veredicto: (a) CERRADO con prueba en verde; (b) ABIERTO. -02 y -03 sin cambios. Sin commit, sin [x], sin push.

## 2026-11-21 · Feature 008 · T1134 parte (b) · nota de privacidad (opción B de Neo) · solo documentación
- CC: decisión de Neo (Nivel 2, opción B): conservar CHECK de 0017 (SQLite) y 0013 (PG); aceptar retención transitoria acotada de pending_email/pending_subject/state en oauth_flow_states.
- Verificado: CHECK en ambas migraciones exige pending_* en fase USERNAME; purga de mantenimiento en commit 95b5a08; TTL 900 s según plan ADR-008-03 y cookie argos_oauth (no localicé la constante en código).
- Acción: addendum en .specify/memory/audits/rama-008-T1193-privacidad.md (único documento de privacidad de 008 en disco; no se creó archivo nuevo). Sin cambios en src, tests, migraciones, contracts, generated, terraform ni tasks.md. Sin commit, sin push, sin [x].

## 2026-11-21 · Feature 008 · T1185 [GOV] privacidad de la biografía (#21, REQ-BIO8-002/003/004, NFR-008-004) · HEAD 2359021 · sin commit
- CC: D8-12 = A verificado en spec.md:173 y :125-128, plan.md:36 (ADR-008-11) y contrato pet 3.2.0 (Biography con pattern sin control de caracteres). El envío a proveedor de IA NO aplica: no hay dictamen de B que emitir. buildImagePrompt, scene-spec, scene-payload y pet-phrases no leen biography; snapshot de escena con lista blanca de campos (inputs-snapshot.ts:41-50, scene-use-cases.ts:106).
- Prueba nueva: tests/unit/t1185-privacidad-biografia-008.spec.ts (10 tests, verdes). Cubre (a) errores de dominio y auditoría sin el texto, (b) respaldo: el dueño la lleva, la de otra cuenta no; sobre 3.3.0 rechaza control de caracteres, salto de línea y 281; resumen veterinario sin biografía; (c) ficha como texto escapado; guarda estática sin console ni logger en los archivos que mencionan biography.
- Centinela de escena: no duplicado en T1185 (un snapshot sin el texto daría prueba vacía). Cobertura end-to-end en t1182 (2/2 verdes).
- Verificado en disco: pet-invariants.ts:221-226,319; use-case-support.ts:338-352; audit-support.ts:44-60 y state-hash.ts:12-14 (solo huella); clinical-summary.ts:67-80 (campos explícitos); backup-use-cases.ts:228,300; backup-migration.ts:202-205.
- Hallazgos: ninguno ALTO ni MEDIO de producción. BAJO-T1185-01: la auditoría guarda sha256 sin clave del estado de la mascota, que incluye la biografía. Es el diseño de AUD-001 para todos los campos; un texto corto y conocido se podría verificar por fuerza bruta. Propuesta a /architect: valorar HMAC como HmacAuditPseudonymAdapter.
- Gate: tsc 0. vitest T1185 10/10, t1182 2/2, t1179, t1183, backup-use-cases 82/82 verdes. verify-oracles FALLA por un archivo ajeno: tests/security/t1185-biografia-texto-libre-008.security.spec.ts:77 (not.toBeNull, untracked, creado 15:34 durante esta ejecución, no es mío; 45/45 verdes). Hay que pedir a quien lo escribió que reemplace esa aserción. Tampoco es mío tests/e2e/visual/biografia-008.spec.ts.
- No toqué src, spec, tasks, contracts, generated, migraciones, terraform, logos ni el bus central. Sin commit, sin [x], sin push.

## 2026-11-23 — T1222 (009): privacidad del borrado con Google y supresión manual
- Acta: `.specify/memory/audits/rama-009-T1222-privacidad.md`. Veredicto PASS CON CAMBIOS; 1 ALTO (RAMA-01), 3 MEDIO bloqueantes según fase (RAMA-02..04), resto MEDIO/BAJO.
- Verificado en disco: cascada `eraseAccountInTransaction` (account-use-cases.ts:179-240), migraciones 0018 SQLite y 0014 PG, purga `oauth_flow_states` (SQLite diaria; PG fuera de STEPS), `terraform/logging.tf` (filtro del callback sin prefijo /admin).
- Sin cambios en src/tests, sin commit, sin `[x]`. Dictamen sobre TRI-05, TRI-06 y el 409 con nombres de hogares incluido en el acta.

## 2026-11-23 · Feature 009 · T1239 [GOV] privacidad y retención del portal /admin (REQ-ADM9-004, NFR-009-004, SC-009-013) · HEAD 4e56270 · sin commit
- CC: correo en claro y en minúsculas en admin_identities respetado (decisión de Neo, no reabierta). Sin fuga de correo, sub, código, state, nonce, verificador ni tokens en logs (cloud-logging.ts:120, admin.routes.ts:86-94), audit (0019:44-50) ni errores (problem-details.ts:31).
- Hallazgos: RAMA-T1239-01 (MEDIO) admin_oauth_flow_states sin purga de mantenimiento; RAMA-T1239-02 (MEDIO) admin_sessions purgadas solo al iniciar sesión; RAMA-T1239-03 (MEDIO) admin_audit_entries sin plazo de retención ni purga. Tres BAJO/OBS. Acta: .specify/memory/audits/rama-009-T1239.md.
- Prueba nueva: tests/security/t1239-retencion-privacidad-admin-009.security.spec.ts (12/12; 2 it.fails = hallazgos -01/-02). Afectadas 73/73 verdes; tsc 0; verify-oracles FALLA por sentinels-009-T1238 (ajeno).
- Sin tocar src/**, specs/**, generated, MER-11, 008, playwright. Sin commit, sin push, sin [x]. Owners: keymaker (-01, -02), architect + Neo (-03).

## 2026-11-23 · Feature 009 · T1252 [GOV] auditoría /rama (GH:#18; REQ-APR9-001/007, NFR-009-004, EDGE-009-033; SC-009-001/049) · HEAD 82a9cdc · solo lectura
- Veredicto global: FAIL. 1 minimización PASS CON OBS (REJECTED conserva correo y hash 30 d). 2 purga PASS CON OBS (código SQLite y PG correcto; pruebas solo SQLite). 3 evasión PASS (obs. BAJO: GetCurrentSession y borrados sin guarda ACTIVE). 4 cola PASS CON OBS (límite en memoria por instancia, sin tope global). 5 admin_audit_entries 24 m FAIL: sin purga ni prueba.
- Pruebas: vitest 7 archivos 66/66 verdes (t1245, t1246, t1247, t1288, t1239). PG no ejecutado (sin TEST_DATABASE_URL).
- Acta: .specify/memory/audits/rama-009-T1252.md. Sin código, contratos ni generated tocados; sin [x], commit ni push.

## 2026-11-23 · Feature 009 · T1252 reauditoría punto 5 (RAMA-T1239-03) · HEAD 82a9cdc · solo lectura
- Verificado en disco: SQLite sqlite-unit-of-work.ts:107 y PG postgres-maintenance.ts:57 suman admin_audit_entries (occurred_at < auditBefore, <, frontera conservada) a auditRowsPurged; sin FK; ACTIVE/PENDING no tocados por este paso.
- Pruebas con TEST_DATABASE_URL: postgres-maintenance.spec.ts + t1239 security: 30/30 verdes; la prueba PG real se ejecuto (no omitida). Fase roja no repetida (sin cambio de codigo).
- Contrato 003 MaintenanceResult sigue 5 claves. Logs sin datos personales (solo conteos).
- Veredicto punto 5: PASS CON OBS (OBS-5.1..5.4 BAJO). Acta audits/rama-009-T1252.md: veredicto global pasa a PASS CON OBS. Sin [x], commit ni push.

## 2026-11-23 · Feature 009 · T1294 [GOV] ubicación del tratamiento (REQ-CFG9-004, EDGE-009-018, EDGE-009-046, D9-22/D9-23) · HEAD dc535bd · solo lectura
- CC: lectura de 006 spec (INV-ESC6-010, REQ-ESC6-017/021/024/026/027/028/031, N2-11), research §2.2-2.3-bis, rama-006-fase14-privacidad.md, data-model §2.5, provider-parameters.ts, adapter Vertex (host por región), 003 spec D-28, 009 spec (EDGE-009-018/036/045/046, REQ-CFG9-004/005, INV-CFG9-002).
- Hallazgo: `global` puede cambiar la ubicación de procesamiento (fuente externa, no verificada). El aviso vigente (SCENE_NOTICE_VERSION '2') declara us-central1. Veredicto (b) FAIL: `global` sigue oculta.
- Hallazgo: scene_attempts.provider_model/provider_location son códigos, no datos personales; la fila sí los tiene (inputs_snapshot, actor_user_id). Veredicto (a) PASS CON OBS (O-1, O-2).
- Hallazgo: REQ-CFG9-005 (prompt editable) viaja al proveedor y no controla texto libre (O-3, MEDIO para T1261/T1271). Lista cerrada: cita de residencia necesaria por región seleccionada (O-4).
- Acta: .specify/memory/audits/rama-009-T1294-ubicacion.md. Sin edición de código, contratos, tasks.md; sin [x], commit ni push. Sin red: todo lo externo marcado [fuente externa].

## 2026-11-23 · Feature 009 · T1271 parte /rama (privacidad y retención Fase 5b, #20) · solo lectura · sin commit
- CC: lectura de migraciones 0023 SQLite / 0019 PG, repos de escena y admin, maintenance (30 d), scene-lifecycle-hooks (cuenta), admin-parameter-use-cases (auditoría y reinicio), scene-notice.ts, provider-parameters.ts y catálogo (global oculta). Acta: .specify/memory/audits/rama-009-T1271-fase5b.md.
- Veredictos: (1) provider_* PASS; (2) prompt.blocks PASS CON OBS (no llega al proveedor hoy; aviso sin texto editable, O-3 de T1294 abierto); (3) filtro mensual y quota_window PASS; (4) reinicio opción A PASS; (5) global oculta y SCENE_GLOBAL_LOCATION_ENABLED = false, T1294 vigente.
- Grep: 0 log.*/logger.*/console.* en escena y parámetros de 5b; auditoría admin_audit_entries sin columna de valor, objectRef = clave.
- Test: tests/security/t1239-retencion-privacidad-admin-009.security.spec.ts 13/13 verde en serie (salida real en el acta). No marcado [x]; sin commit, push ni cambios en src/tests.
- Hallazgos: RAMA-T1271-01 (MEDIO, condición para cablear prompt.blocks), -02 (BAJO, acta de Trinity desactualizada), -03 (BAJO, falta prueba de «sin log» en 5b).

## 2026-11-24 · Feature 010 · T1414 adelantado (coherencia de legal-texts.md con el código) · HEAD 0afc98d · solo lectura
- Acta: .specify/memory/audits/rama-010-legal-texts-coherencia-2026-11-24.md. Veredictos: (1) datos a IA INCUMPLE parcial (foto del hogar solo en desde cero; falta especie «otra»); (2) proveedores CUMPLE en draft, aviso gemini-api INCUMPLE (describe uso local, contrario a D9-30); (3) biografía: código aplica PET_PHOTOS (T968), texto INCUMPLE; (4) eliminación INCUMPLE en 4 frases (Google sin contraseña, respaldo opcional, cascada solo propietario) y menores INCUMPLE (sin acción admin de bloqueo ni correo); (5) 18+ INCUMPLE hasta T1424; (6) draft CUMPLE, aviso Vertex INCUMPLE en 2 frases.
- Hallazgos extra: cookies argos_admin_session y argos_admin_oauth omitidas (INCUMPLE); identificador sub de Google omitido; enlaces compartidos resolubles (caducidad 1/7/30 d, revocación, casillas microchip y archivos).
- Sin cambios en código, specs ni legal-texts.md; sin commit, sin [x].

## 2026-11-24 · Feature 010 · T1414 /rama (texto publicado vs código, HEAD 8e635c6) · solo lectura
- Verificado en disco: decide-mode, provider-parameters, account-deletion-guards, cookies admin/sesión, app-config (Gemini), scene-notice, share-link, ShareLinks; PP/TP sin ocurrencias de 18+ funcional ni de uso local.
- Veredictos: 1 CUMPLE con matiz (PP:75 «cada vez»); 2 CUMPLE en páginas, Aviso INCUMPLE (scene-notice.ts:87,101); 3 CUMPLE en páginas, Aviso INCUMPLE (:52,:54); 4 CUMPLE; 5 CUMPLE; 6 CUMPLE; 7 CUMPLE con pendiente operativo; respaldo/avatarUrl PENDIENTE.
- Acta: .specify/memory/audits/rama-010-T1414-texto-publicado-2026-11-24.md. Sin código, specs ni texto tocados; sin commit, sin [x].

## 2026-11-25 · Feature 010 · T1426 [GOV] dictamen de datos de menores (REQ-MEN10-001..004, D10-05) · HEAD 8c01cdf · solo lectura
- Verificado en disco: solo casilla booleana (schema cerrado), versión fijada por servidor (0.1.0), declaración en fila users (se borra con la cuenta y con la purga PENDING/REJECTED), fuera del respaldo, sin logs; estado OAuth abandonado se purga. vitest t1422+t1424: 37 pass, 15 skip (PG sin TEST_DATABASE_URL).
- Veredictos: minimización PASS, cuentas anteriores PASS, retención PASS CON OBS, procedimiento menor PASS CON OBS. Puntos legales: 1 aceptable con cambio, 2 aceptable, 3 aceptable con cambio, 4 aceptable con cambio menor, 5 aceptable. Jurisdicción: no evaluable por /rama (abogado).
- Hallazgos: RAMA-T1426-01 (MEDIO) supresión sin acción de admin no operable sin romper cascada atómica (runbook o deuda, decide Neo); -02 (BAJO) no pedir documentos al confirmar; -03 (BAJO) Términos §3 sin remisión a condiciones de §10.
- Acta: .specify/memory/audits/rama-010-T1426-menores-2026-11-25.md. Sin código, specs ni tasks.md; sin [x], sin push. Falta parte /lock (flujo Google).

## 2026-11-25 · Feature 010 · T1432 parte /rama (privacidad de la foto de «Acerca de», #33) · HEAD 3fbc04b · solo lectura
- CC: EXIF PASS (stripImageMetadata antes de storage.put, about-use-cases.ts; lista blanca JPEG/PNG/WebP, image-metadata-stripper.ts:105,131,181). Retención PASS CON OBS (sustitución con DELETE en la misma petición; conciliación about/ protege la foto viva por clave exacta, 15 min; GCS media sin soft delete ni versionado).
- Pública PASS CON OBS: sin clave ni ruta de almacenamiento; Cache-Control public max-age=60 sin prueba; Cloudflare no cachea /api/*. Auditoría PASS (ABOUT_UPDATE y ABOUT_PHOTO_UPDATE solo con objectRef=about, sin texto, alt, clave ni bytes).
- Consentimiento FAIL de cobertura: legal-texts.md sin mención de /acerca-de ni de publicación del operador (0 coincidencias). Sin sustitutos legales: pendiente de abogado (P4-a..e). Hallazgo RAMA-T1432-01 MEDIO: no hay retirada de la foto.
- Pruebas: vitest 5 archivos, 75 pasan, 21 omitidas (PG sin TEST_DATABASE_URL). Acta: .specify/memory/audits/rama-010-T1432-about-2026-11-25.md. Sin cambios en código, pruebas, specs ni tasks; sin [x], sin push.
- 2026-11-25 [rama] T1513 (lectura, sin cambios): texto «Imagen generada con inteligencia artificial» veraz como etiqueta; no cambia lo enviado ni el consentimiento (no requiere noticeVersion nueva).
  H-RAMA-01 ALTA (para Neo, Nivel 2): scene-notice.ts gemini-api (l.87 y l.101) dice «clave del propietario de esta instalacion» y «uso local con tu propia clave», contra /privacidad §6 y 010 (clave de Tipi; sin clave propia). D9-30 permite gemini-api en produccion desde /admin: el aviso vivo es falso. Deuda DEUDA-010-NOTICE con prioridad sube.
  H-RAMA-02 MEDIA: aviso Vertex §4 afirma como hecho «no se usan para entrenar» y «30 dias»; /privacidad lo deja pendiente de validacion legal. Sin fuente en disco. Acta .specify/memory/audits/rama-011-T1513-etiqueta-ia-2026-11-25.md. Sin commit, sin [x].
- 2026-11-25 [rama] T1518 dictamen prompt (011 Bloque C): PASS CON OBS. Prompt no persistido ni hasheado en produccion; echo no alcanzable (scene-composition:167). OBS-1 ALTA: REQ-IA11-004 'solo conteos' no implementable (diff necesita ids opacos) -> decision Neo; T1519 = saneado con migracion (no 'sin migracion'), recalcular huella. OBS-2: retencion copias/logs sin evidencia (sin IaC). OBS-5: plantilla editable sin control de datos personales. Acta .specify/memory/audits/rama-011-T1518-prompt-2026-11-25.md. Sin codigo, sin [x], sin commit.

## 2026-11-25 · Feature 011 · T1530 /rama (Bloque D #63, delegados y roles) · solo lectura
- Acta: .specify/memory/audits/rama-011-T1530-delegados-2026-11-25.md. Verificado en código: auditoría de 7 acciones con objectRef=admin_id sin correo ni sub; logs solo method+routeOptions.url; registro de rol SUPER_ONLY; alta 202 uniforme sin consultar users.
- Veredicto: PASS CON OBS. OBS-1 MEDIA sub/correo de DISABLED retenidos en admin_identities sin plazo; OBS-2 MEDIA servidor devuelve correos de otros SUPER_ADMIN delegados (filtro solo en UI); OBS-5 ALTA aviso no describe a administradores delegados (decisión Neo, Nivel 2); sin plazo de retención para DISABLED ni INVITED caducadas.
- T1531: no-fuga en auditoría PG y memoria (hoy solo SQLite), canario en logs, byte a byte del 202. Sin commit, sin [x], sin cambios de código.

## 2026-11-25 · Feature 011 · T1534 parte /rama (avatar compartido, #31) · HEAD 1486eaf · solo lectura
- Acta: .specify/memory/audits/rama-011-T1534-avatar-2026-11-25.md. Verificado en disco: PutAvatarUseCase guarda sin stripImageMetadata (la premisa "avatar saneado" del contrato no se cumple); strip solo en about y scene; t750/t770/t778 leídos sin cambios.
- Veredicto: FAIL en estado actual (RAMA-T1534-01 ALTA: strip al servir obligatorio fail-closed; RAMA-T1534-02 ALTA: la nota ENM no basta, INV-005-002 y REQ-VET-006 requieren enmienda decidida por Neo). PASS CON OBS si se cumplen ambas y se actualiza la sección 7 de legal-texts.
- Sin commit, sin [x], sin código.
- 2026-11-25 [rama] Dictamen final T1534 (A+C+TR-1): CUMPLE CON RESERVAS. Cierra RAMA-T1534-01/02 en contrato; RES-1 bloqueante para T1535 (OpenAPI getSharedPetAvatar 500 por fallo de almacenamiento contradice TR-1; faltan nosniff y CSP en 5xx). Sec.7 legal-texts = deuda Neo/abogado, no bloquea T1535. Acta .specify/memory/audits/rama-011-T1534-avatar-A-C-2026-11-25.md. Sin ediciones de specs/código.
- 2026-11-25 [rama] CC-RES1 Cierre RES-1 T1534: CERRADA tras verificacion linea a linea (OpenAPI L379, L411, L416-417; spec L120 reglas 4 y 6). Solo lectura salvo acta y registro. Sin commit ni cambios de estado.

## 2026-11-25 — T1555 (dictamen de privacidad, foto de perfil de usuario, #78)
- CC-RAMA-T1555-01: lectura completa de tasks T1553/T1555, spec REQ-PRF11-001/002, INV-PRF11-001, SC-011-057..062, EDGE-011-007, anexo user-avatar, OpenAPI 3.2.0, schema 1.0.0, acta D11-13 y enmienda Logos iter 244/246.
- H-RAMA-T1555-01..08: hallazgos de cache privada de larga duracion, texto legal 010 sin foto de perfil, excepcion INV-ARC-003 sin enmienda en 004 ni regex de listado para users/, sin tarea legal en tasks.md, falta registrar iter 246 en el acta de decisiones.
- Veredicto: CUMPLE CON RESERVAS. Sin edicion de codigo ni contratos. Acta en .specify/memory/audits/rama-011-T1555-avatar-usuario-2026-11-25.md.

## 2026-11-26 · Feature 012 · Fase 0 (T1605) auditoría de privacidad del data-model · solo lectura
- Veredicto: NO CUMPLE (sellable tras correcciones). 7 ALTA: F-01 premisa falsa (unicidad global de microchip ya existe en 004: SQLite 0008, PG 0004); F-02 índice con chip_conflict/deceased_at deja huecos; F-03 token QR en logs de plataforma sin exclusión; F-04 consentimiento del teléfono por cuenta, no por mascota; F-05 borrado de cuenta del principal sin bloqueo por co-propietarios (account-use-cases.ts:181-240); F-06 IDs de usuario sin FK ni pseudonimización; F-07 evidencias sin ciclo de vida.
- Retención y borrado propuestos por dato nuevo en el acta (sección 4). Decisiones para Neo: D-P1..D-P5 (sección 7).
- Acta: .specify/memory/audits/rama-012-fase0-2026-11-26.md. Sin ediciones de specs, contratos, código ni tasks; sin [x], commit ni push.

## 2026-11-26 · Feature 012 · Re-auditoría dirigida Fase 0 (F-01..F-14) · solo lectura
- Veredicto: CUMPLE CON RESERVAS. F-01..F-14 cerrados en el texto nuevo; 10 residuales (R-01..R-10). Sucesión del principal (Nivel 1 §D.4) confirmada con condición de ratificación de Neo (R-09, R-10).
- Acta: .specify/memory/audits/rama-012-reauditoria-2026-11-26.md. Sin ediciones de specs, contratos, código ni tasks; sin [x], commit, push ni git add.

## 2026-11-26 21:30 · Feature 012 · Revisión dirigida (N2-R2, N2-R2 cascadas, rejected_by, R-08, R-06, I.1, I.3) · solo lectura
- Veredicto: CUMPLE CON RESERVAS. Cerrados: cascadas (R-05), rejected_by/approver_set (R-04 parcial), ficha OFF al fallecer (R-08a), ip_rate_events (R-06), supresión del reclamante no adelanta borrado. Abiertos: share_links vs 005 (NOT NULL + CASCADE, R-A3), retención de disputas por ausencia (R-A6), plazo máximo de UNDER_REVIEW (R-A1), aviso de alergias en activación (R-A5).
- Acta: .specify/memory/audits/rama-012-dirigida-2026-11-26.md. Sin ediciones de specs, contratos, código ni tasks; sin [x], commit, push ni git add. Decisiones pendientes para Neo: plazo UNDER_REVIEW, retención ausencias, PRINCIPAL_ABSENT, preferencia del reclamante.

## 2026-11-27 · Feature 012 · Bloque B DRAFT (T1630-T1632) revision dirigida privacidad · solo lectura
- CC-RAMA-BB-01: lectura de chip-claim (openapi/schema), catalogo 0.2.0, anexos T1631/T1632, spec REQ-CHP12-004/007/008/010, REQ-OWN12-008, data-model (retencion por dato, dispute_evidence, owner_requests) y acta R-A1..R-A6.
- H-RAMA-BB-01..14: hueco de purga EXPIRED (delete_after=resolved_at), contradiccion L136 data-model, evidencia sin redaccion tras borrado, APPROVED indebido en catalogo, auditoria del arbitro sin valor propio (002 provisional 730), copias sin ventana, trigger_request_ids sin FK, seudonimizacion 'cuando proceda', avisos de resolucion sin contrato, 503 posible oraculo (a trinity), saneo PDF, regex chip_last4, ambiguedad 4 digitos en auditoria.
- Veredicto: NO CUMPLE (sellable tras correcciones). Premisa corregida: P-2 regula expedientes, no auditoria del arbitro. Acta .specify/memory/audits/rama-012-bloqueB-DRAFT-2026-11-27.md. Sin ediciones normativas, sin commit, sin [x].

## 2026-11-27 · Feature 012 · Bloque B DRAFT 0.3 segunda revision · solo lectura
- CC-RAMA-BB3-01: verificacion de F-01..F-13 contra data-model (63,71,135,136,141,142,150), annex (33,37,39,50,61,71,75), error-catalog (6), openapi (24-25,97,112-119,167-168), schema (126,222), spec (85,95,96,174,297), tasks (84,87).
- H-RAMA-BB3-01..08: N-01 ALTO reserva EXPIRED (data-model:150); N-02 ALTO ancla RESOLVED residual en spec/tasks; N-03 oraculo SC-012-118 debil; N-04 borrado fisico vs deleted_at; N-05 restauracion sin prueba; N-06 APPROVED en cabecera con bloque DRAFT; N-07 residual E-B3; N-08 sin cambio.
- Veredicto: NO CUMPLE (sellable tras correcciones textuales). Acta .specify/memory/audits/rama-012-bloqueB-v03-2026-11-27.md. Sin ediciones normativas, sin commit, sin [x].

## 2026-11-27 — re-auditoria dirigida v0.6 Bloque B
- Veredicto NO CUMPLE (N-A ALTO: fuente de person_id sin definir). Cerrados en texto: N-07, F-03 (condicionado), F-05, F-08, BACKUP_MAX=30, SC-012-118/119. Parciales: F-09, STAGING (sin tarea). Acta: .specify/memory/audits/rama-012-bloqueB-v06-2026-11-27.md. Sin commits ni cambios fuera de la acta.

## 2026-11-27 — T1644 re-auditoria ciclo de vida y privacidad (Bloque B)
- Veredicto NO CUMPLE. A-01 ALTO: person_id sin NULL tras 1095 d; purga de delegados borra admin_identities con FK RESTRICT de owner_requests y falla en silencio (maintenance-use-cases.ts:213-217). M-01..M-05, B-01, B-02. Retencion admin_audit 24 m (R-1) CUMPLE; metadata solo resolve/confirm CUMPLE. Acta: .specify/memory/audits/rama-012-bloqueB-T1644-2026-11-27.md. Sin cambios en src ni commits.

## 2026-11-27 — T1644 re-auditoria con D8 (solo lectura)
- Veredicto NO CUMPLE. D8 no implementado: purgeDelegateData borra admin_identities con expedientes (RESTRICT) y person_id nunca pasa a NULL. Texto data-model.md:149-151 CUMPLE. M-02, M-04 cerrados por texto; A-01, M-01, M-03 abiertos. Acta rama-012-bloqueB-T1644-D8-2026-11-27.md.

## 2026-11-27 — T1644 re-auditoria con D8 sobre f96e16d (solo lectura)
- Veredicto CUMPLE CON RESERVAS. A-01, A-01b, M-01, M-03 cerrados en codigo. Prueba t1580 D8: 14 OK en memoria/SQLite, PG omitida (R-PG-1). Nota PG: ruta ACTIVE hace COMMIT sobre tx abortada (ROLLBACK, DENIED correcto); riesgo fragil BAJO. Acta: .specify/memory/audits/rama-012-bloqueB-T1644-D8-reaudit-f96e16d-2026-11-27.md. Sin commits, sin [x].

## 2026-11-27 — T1647 pase /rama: supresión con disputa, retención, rejected_by (solo lectura, HEAD 348faa3)
- Veredicto CUMPLE CON RESERVAS en (a), (b) y (c). Sin prueba de SC-012-096/EDGE-012-053 ni del límite 1095 d. Vitest 4 ficheros: 49 OK, 22 omitidas PG. Acta rama-012-bloqueB-T1647-supresion-retencion-rejected-2026-11-27.md.

## 2026-11-27 — T1671 privacidad Ficha QR (solo lectura)
- Veredicto CUMPLE CON RESERVAS. P-01 (retencion consentimiento tras OFF/fallecimiento) y P-02 (alcance ADMIN) ALTA; P-03..P-09 MEDIA. Huecos 1,6,7,8 decididos; 2 y 3 piden Neo. Sin edicion de contratos ni codigo. Acta: .specify/memory/audits/rama-012-T1671-2026-11-27.md.

## 2026-11-27 — T1671 r2 (Bloque D, DRAFT 0.2.0)
- Re-auditoria de privacidad y retencion sobre contratos 0.2.0. Veredicto CUMPLE CON RESERVAS, sin ALTA nueva.
- P-01, P-02, D-R1 y D-R3 cerrados; N-01 (rotacion PHONE_HMAC_KEY) y N-02 (en espera sin plazo) son las reservas principales.
- Acta: .specify/memory/audits/rama-012-T1671-r2-2026-11-27.md (no commiteado).

## 2026-11-28 07:52 — T1683 re-auditoria dirigida privacidad QR (Bloque D, HEAD 6581ea2) · solo lectura
- CC-RAMA-T1683-01: lectura de anexo §1/§4/§7/§9, data-model 125-134/145-147/161, código emergency-*, chip-dispute-admin, co-ownership, account-use-cases, repos 3 motores, maintenance y scheduler (0 6 * * *).
- H-RAMA-T1683-01 MEDIA: purga 90 d incluye PET_CRITICAL_ALLERGIES_UPDATED (emergency-use-cases.ts:332; test audit-purge-012 la fija a 100 d) vs anexo §7 «no se acorta» y data-model:161 (730 d). Decisión Neo.
- H-RAMA-T1683-02 MEDIA: fallecimiento no dispara reconcileCard; OFF y borrado de consentimientos perezosos (barrido diario); público cerrado por state.deceased → 404. Decisión Neo (hook o excepción escrita).
- H-RAMA-T1683-03 BAJA: guardSatisfied cuenta STALE (phones.length + stale) no documentado en data-model:134.
- Veredicto: CUMPLE CON RESERVAS (0 ALTA). LEFT/ENDED, historial 90 d en 3 motores, purga EMERGENCY_* 90 d, ADMIN (requireOwner 404; alergias EDIT_PET_BASICS) y rotación HMAC: CUMPLE.
- Acta: .specify/memory/audits/rama-012-T1683-2026-11-28.md. Sin ediciones de código, contratos, specs ni tasks; sin commit, [x] ni push.

## 2026-11-28 · Feature 012 · T1691 revision privacidad y retencion del anexo PETS (DRAFT 0.1.0, Bloque E) · solo lectura
- CC-RAMA-T1691-01: lectura de share-link-subset-annex (§2-§8), share-links-pets.openapi.yaml, share-link-pets.schema.json, 012 data-model (retencion y auditoria), 012 spec (REQ-VET12, SC-012-053..066, SC-012-108), enm-005-a-annex §2 y 005 (data-model §3-§6, spec EDGE-005-20-bis, SC-005-052).
- H-RAMA-T1691-01 ALTA: enlaces PETS no se revocan en traspaso ni salida del creador (anexo §5), a diferencia de PN-08/B-1 de 005: A->B->A resucita el enlace hasta expires_at (<=30 d). Decision de Neo (Nivel 2).
- H-RAMA-T1691-02..04 MEDIA: borrado de mascota deja PETS vivo con cero filas; PET_WITHDRAWN sin tabla, CHECK ni retencion; householdId visible a co-propietarios no miembros. H-05..08 BAJA.
- Veredicto: NO CUMPLE (1 ALTA). Acta .specify/memory/audits/rama-012-T1691-2026-11-28.md. Sin ediciones de contratos ni codigo, sin commit, sin [x] ni push.

## 2026-11-28 · Feature 012 · T1691 r2 re-auditoria privacidad y retencion ENM-005-E DRAFT 0.2.0 (PETS) · solo lectura
- CC-RAMA-T1691-R2-01: lectura de share-link-subset-annex 0.2.0 (§1-§10), openapi y schema PETS 0.2.0, data-model (retencion, auditoria, matriz de borrado), enm-005-a-annex §2, spec REQ-VET12-007, deuda-012-withdraw-audit y terraform/logging.tf (exclusiones de Cloud Logging).
- Verificado H-RAMA-01 (cerrado en §5.1 + §9(i)), H-02 (cerrado), H-03 (eliminado; deuda existe), H-04 (quitado de schema), H-05 (cerrado), H-06 (abierto parcial: infra), H-07 (cerrado con nota), H-08 (cerrado con reserva, stub).
- H-RAMA-T1691-R2-01 MEDIA: petIds de la vista previa van en la query y terraform/logging.tf solo excluye /shared/; Cloud Run guarda requestUrl+remoteIp. Precondicion de publicar la ruta; aplicacion por Neo.
- H-RAMA-T1691-R2-02 MEDIA: la deuda y §5.2 dicen que la retirada solo desaparece para el retirador; desaparece para todos los co-propietarios. Neo debe reconfirmar la aceptacion.
- H-RAMA-T1691-R2-03..06 BAJA (activeCount, minimizacion de la fila de la mascota que sale, disparadores de principal incompletos, data-model desalineado), R2-07/08 INFO.
- Veredicto: CUMPLE CON RESERVAS (0 ALTA). Acta .specify/memory/audits/rama-012-T1691-r2-2026-11-28.md. Sin ediciones de contratos ni codigo, sin commit, sin [x] ni push.

## 2026-11-28 · Feature 012 · T1691 r3 re-auditoria privacidad y retencion ENM-005-E DRAFT 0.2.1 (PETS) · solo lectura
- CC-RAMA-T1691-R3-01: lectura de share-link-subset-annex 0.2.1 (§2, §3.7, §4.7, §5.1-§5.5, §8.2, §8.6, §10.2), openapi y schema PETS 0.2.1, data-model 138, deuda-012-withdraw-audit, spec REQ-VET12-003..007, terraform/logging.tf, src/infrastructure/http/cloud-logging.ts (serializeRequest usa routeOptions.url, sin query), tasks/quickstart (trazabilidad de R2-01).
- H-RAMA-T1691-R3-01 MEDIA: R2-01 no escrito sin ambiguedad. Las exclusiones de Cloud Logging descartan entradas completas, no redactan la query; la precondicion va «antes de activar»; pero la ruta de vista previa existe desde la Fase 1 (flag OFF responde 404) y Cloud Run registra requestUrl con petIds. Ademas no tiene deuda propia, tarea ni entrada en quickstart (DEUDA-012-TERRAFORM-LOGS-QR solo cubre /e/ y /api/emergency/). §3.7, §4.7 y OpenAPI afirman «los registros de acceso NO guardan la query»: cierto solo para los logs de la app.
- H-RAMA-T1691-R3-02 BAJA: R2-04 abierta, ambas opciones escritas, pero §10.2 dice «Opcion A (vigente)» y «Se aplica A hasta que Neo decida»: default provisional sin marcar como no vinculante. Cruce roto en §2 (apunta a §5.2 en vez de §10.2).
- H-RAMA-T1691-R3-03 BAJA: R2-03 (activeCount cuenta PETS ajenos visibles a owners/ADMIN) aceptado por architect sin decision de Neo registrada.
- H-RAMA-T1691-R3-04 BAJA: §5.1 disparadores ajenos a ENM-005-A solo citan REQUEST_CHANGE_PRINCIPAL y supresion; END_CO_OWNERSHIP por arbitraje (spec REQ-OWN12-009) no aparece nombrado. Verificar cobertura en ENM-005-A.
- H-RAMA-T1691-R3-05 BAJA: EDGE-012-076 (≤300 s) depende del valor desplegado (app-config admite 30-900, defecto 300); no esta en §8.6. R2-01 ausente de la cabecera de trazabilidad.
- Cerrados: R2-02 (§5.2, deuda y data-model 138 consistentes), R2-05 (disparadores en §5.1), R2-06 (data-model alineado). D-1 (a) aceptable en privacidad con reservas (aviso solo al actor; revocacion por cualquier co-propietario = disponibilidad).
- Veredicto: CUMPLE CON RESERVAS (0 ALTA; 1 MEDIA; 4 BAJA; INFO). Acta .specify/memory/audits/rama-012-T1691-r3-2026-11-28.md. Sin ediciones de contratos ni codigo, sin commit, sin [x] ni push.
- 2026-11-29 [rama] T2003 (015, HEAD 5143c12): dictamen CONDICIONADO. ALTA A-1 (CHECK autoria vs purga SET NULL), A-2 (performed_by_label 365/1095 d tras purga = dato de tercero), A-3 (sent list revela existencia de username, anula 202 uniforme). MEDIA M-1..M-6. Acta: claude/rama-015-2026-11-29.md. Sin [x], sin commit, specs/contracts intactos.

## 2026-11-29 — Revalidación corta 015 (A-1, A-2, A-3, M-2, M-5 y retención; HEAD 5143c12 + architect sin commit) · solo lectura
- CC-RAMA-REV015-01: lectura de data-model, spec (REQ-ENL15-008/009, REQ-INV15-002, REQ-ADM15-002, INV-ADM15-006, constantes L179, Q15-11), tasks (T2033, T2054..T2055, T2071), schema y openapi de admin-governance, decisiones D1..D9, migraciones 0039/0035 (performed_by_user_id ON DELETE SET NULL) y mantenimiento (household_invitations 90 d).
- H-RAMA-REV015-01 ALTA: A-1 NO resuelto. Borrar la cuenta del autor deja user NULL, link NULL, label NULL: ningún caso válido del CHECK. Confirmado por esquema, no hipótesis.
- H-RAMA-REV015-02 ALTA: N-1, hash SHA-256 sin clave del label en la traza 365 d reintroduce el nombre que D1 purga a 30 d. Recomendar UUID sin hash o HMAC.
- H-RAMA-REV015-03..04 MEDIA: N-2 (username_typed visible a todos los co-propietarios), N-3 (purga 30 d no existe en mantenimiento; existente = 90 d household_invitations).
- A-2 y A-3 cerrados en diseño; M-5 cerrado (18 B -> 24 chars, máscara >=24 coherente en spec/data-model/schema). M-2 retención cerrada; hash = N-1.
- Retención: CARE_LINK_PURGE_DAYS 30 y audit 365 coherentes; ARBITER 1095 solo en T2071 (no en spec L179); promo 400 sin fijar en spec.
- Veredicto: CONDICIONADO. Acta: claude/rama-015-revalidacion-2026-11-29.md. Sin edición de specs/contracts/src/tests, sin [x], sin commit ni push.
- 2026-11-29 09:13 [rama] REVAL FINAL 015: A-1 CERRADO en diseño (3 casos + marcador 'Usuario eliminado' en eraseAccountInTransaction, account-use-cases.ts:186, ambos caminos de borrado); N-1 CERRADO (traza solo care_links.id, sin hash del label en 015). D1/D2 coherentes. Hallazgo MEDIA M-1: plan.md:27 y research.md:30 dicen 'exactamente una autoria', contradicen el CHECK de 3 casos. Veredicto CONDICIONADO (solo texto). Acta: claude/rama-015-revalidacion-final-2026-11-29.md

## 2026-11-29 · Feature 015 · T2030 (Bloque C, GH #88, HEAD e090388) · solo lectura
- CC-RAMA-T2030-01: lectura de tasks T2030..T2039, spec REQ-INV15-001..004, INV-INV15-001..002, EDGE-015-055..059, Q15-03/Q15-04; data-model Bloque C; invitations-sent.schema.json 0.2.0; openapi invitations.
- H-RAMA-T2030-A1 ALTA: oráculo temporal. No resueltas purgan a 30 d desde min(expires_at, cancelled_at) (data-model.md:18); reales a 90 d con COALESCE(left_at, expires_at) (maintenance-use-cases.ts:289, sqlite-ownership-repositories.ts:27).
- H-RAMA-T2030-A2 ALTA: oráculo por caja. auth-policies.ts:4 guarda username tal cual; data-model.md:13 normaliza a minúsculas en no resueltas.
- H-RAMA-T2030-A3 ALTA (contrato): marcador de 35 caracteres vs maxLength 32 en invitations-sent.schema.json; x-sdd-metadata.status APPROVED con change_note DRAFT.
- M-1 (logs: filtro /invitees?q= no cubre co-owner-invitees?q=), M-2 (sin prueba de purga en T2032), M-3 (IP sin almacenamiento: rate_limit_events sin IP), M-4 (base legal), M-5 (exportación).
- Veredicto: BLOQUEADO para T2033 (spec). Acta claude/rama-015-blocC-2026-11-29.md. Sin [x], sin commit, sin push.

## 2026-11-29 · Feature 015 · Revalidación corta T2030 tras Caso B C1..C8 (HEAD 3ca237e) · solo lectura
- CC-RAMA-REVBLOCC-01: verificación en disco de A-1, A-2, A-3, M-1..M-5 y C10 (data-model, spec, tasks, schema 0.3.0, terraform/logging.tf, co-ownership, purga, rate_limit).
- H-RAMA-REVBLOCC-R1 MEDIA (nuevo): la purga de pet_co_owners filtra por estado almacenado; INVITED vencida sin materializar (co-ownership-support.ts:100-108) escapa a 30 d y 90 d.
- A-1, A-2, A-3, M-1, M-2, M-3 (clave existente ARGOS_AUDIT_HMAC_SECRET, sin secreto nuevo), M-4 (nota a validar por Neo), M-5: cerrados en diseño. C10: impacto de privacidad SI (getPetOwnership entrega username y userId de INVITED a titulares que no invitaron).
- Veredicto: CONDICIONADO. Acta claude/rama-015-blocC-reval-2026-11-29.md. Sin [x], sin commit, sin push.

## 2026-11-29 · T2071 (Bloque F, #91) · dictamen de datos y privacidad
- CC: ratificar ARBITER_AUDIT_RETENTION_DAYS=1095 solo para la fila del expediente (ya en código 012); la auditoría solitaria sigue a 24 meses (AUDIT_RETENTION_MONTHS). Decisión N2-A pendiente de Neo.
- H-1 MEDIA: spec/INV-ADM15-006 pide lectura del person_id completo al raíz, pero no existe operación en admin-governance.openapi.yaml (RD-02).
- H-2 MEDIA: motivos libres (reason) sin regla de logs ni de borrado de cuenta (RD-06, RD-13).
- Migraciones: siguientes libres SQLite 0045, PostgreSQL 0041 (últimas 0044/0040 verificadas en disco). Solo ADD COLUMN nulo, sin riesgo de datos (RD-17).
- Acta: claude/rama-015-blocF-2026-11-29.md. Veredicto CONDICIONADO, sin ALTA. Sin git de escritura, sin tocar src/tests/contracts/logos.

## 2026-11-29 · Feature 015 · T2090 (Bloque G, GH #111, HEAD 9095ec0) · dictamen de datos de métricas públicas, visitas ?src= y sin PII · solo lectura
- CC-RAMA-T2090-01: lectura de spec REQ/INV-PUB15-001..004, public-metrics openapi 0.2.0 y schema 0.1.0, data-model Bloque G (promo_visits), decisiones Q15-12..14, terraform/logging.tf, cloud-logging.ts (serializeRequest). Acta: .specify/memory/audits/rama-015-bloqueG-2026-11-29.md.
- CC-RAMA-T2090-02: retención propuesta por data-model (400 d) dictaminada como tope aceptado; purga diaria; rango admin ≤400 d. Umbral sobre bruto; redondeo a la baja (paso propuesto 10, VR-1).
- H-RAMA-T2090-01 ALTA (precondición): Cloud Run _Default guarda requestUrl (incluye ?src= crudo), remoteIp y userAgent del POST visitas y de la landing; contradice INV-PUB15-001 en producción. Exclusión en terraform/logging.tf (precedente invitees L19-23). Bloqueante para activar, no para merge.
- H-RAMA-T2090-02 MEDIA: limitador «hash efímero» sin clave revierte IPv4 por fuerza bruta; exigir HMAC con clave aleatoria de arranque.
- H-RAMA-T2090-03 MEDIA: paso de redondeo no definido (VR-1). H-RAMA-T2090-04 MEDIA: admin permite fuente con nombre de persona y rango abierto; tope 400 d y copy de campaña.
- H-RAMA-T2090-05..08 BAJA (dueño/fallecidas, diferencial caché, Referer, tope 20 vs OTRAS); H-RAMA-T2090-09..11 INFO.
- Veredicto: CONDICIONADO. Validation Required VR-1..VR-6 (Neo: VR-1..VR-5; Architect: VR-6). Sin edición de src/tests/contracts/specs/tasks, sin [x], sin commit, sin push.

## 2026-11-30 — Feature 016, dictamen de datos, retención y privacidad (T2203, T2220, T2240, T2280) · solo lectura
- CC-RAMA-016-01: lectura de skill /rama, entorno-y-lecciones, spec/plan/data-model/tasks 016 (Q16-01, Q16-08, Q16-10, Q16-13, REQ-RET16-*, INV-NOT16-*). Sin edición de código, contratos ni spec.
- H-16-01 ALTA: Q16-10 opción A (actorLabel «María» en la notificación) contradice D1 de 015: la purga del enlace (CARE_LINK_PURGE_DAYS = 30) sustituye la etiqueta por «Cuidador temporal»; la notificación la conservaría hasta 60 d desde created_at. Recomendación: Q16-10 = B.
- H-16-02 MEDIA: la regla de retención no fija tope absoluto. Leída el día 59 vive hasta el día 89. Predicado propuesto: created_at < now-60d OR (read_at NOT NULL AND read_at < now-30d).
- H-16-03 MEDIA: el barrido (T2234) no tiene ventana. Tras la purga, una rutina vencida sin resolver puede reemitirse (dedupe_key ya borrada). Exigir ventana o tombstone.
- Resto: H-16-04 MEDIA (medicationName/doseText duplican dato clínico), H-16-05 BAJA (CHECK de params/dedupe_key solo en SQLite), H-16-06 BAJA (<tarjeta> sin definir, nunca token ni hash), H-16-07 BAJA (T2283 cubre solo co-propiedad y hogares), H-16-08 BAJA (cadencia Q16-13, sin objeción de privacidad).
- Verificado: migraciones libres (SQLite 0047/0048, PG 0043/0044) en main, origin y ramas; foreign_keys = ON y secure_delete = ON en sqlite-database.ts. Veredicto: CONDICIONADO. Acta: .specify/memory/audits/rama-016-dictamen-2026-11-30.md.
- 2026-11-30 rama T2240 (verificación ligera, sin acta): QR_SCANNED solo P y O, clave con id interno de ficha y bucket fijo; sin IP/agente; Actividad y vacuna (fecha en clave) sin datos clínicos nuevos; sin tablas ni columnas nuevas en D (0047/0043 ya cubren). Vigente para lo verificado.
- T2240 hallazgos a Caso B (no tocados): (a) REQ-EMI16-008 ventana 14 d no cubre CHIP_CLAIM_RECEIVED reconciliado por el barrido (purga + reconciliación = reemisión); (b) REQ-EMI16-010 descarta informativas no leídas que aún están en ventana; el barrido las reemite cada 15 min (churn); (c) ancla de la ventana para ocurrencias futuras (vacuna due-soon) sin definir. Estado: Validation Required.
- 2026-11-30 rama reval T2240 (corta, solo lectura): (a) CHIP reconciliación created_at>=now-14d cerrado; (b) tope 500 protege sweep<29d cerrado (ancla<=created en OVERDUE/CHIP, created>=anclа-15 en DUE_SOON); (c) ancla por ocurrencia cerrada; retención min 30d > 29d; purga→barrido=0. Observación MEDIA nueva: DUE_SOON acepta ancla en [now-14,now) pero evaluador exige daysRemaining>=0 (sanitary-alert-evaluator.ts L35); corregir texto en REQ-EMI16-008 sin romper invariante. Sin acta, sin edición.
- [2026-11-30] /rama T2303 (ARCH, dictamen sin código): ver claude/rama-017-T2303-2026-11-30.md. Hallazgos: occurredTime cabe en columna data JSON (sin DDL obligatorio); numeración libre SQLite 0048 / PG 0044 solo si hay DDL; sobre de respaldo 3.3.0 requiere elevación a 3.4.0 con null; sin logs de registros hoy (mantener).

## 2026-12-01 — /rama AD-17-30 (cuota por correo, T2420/T2421)
- CC-RAMA-017-AD30-01: lectura de skill, bus, entorno, log, decisiones Neo (c), spec/data-model/tasks/plan 017 (REQ-BUG17-014, EDGE-017-020/021, SC-017-022). Sin código, contratos ni specs.
- Dictamen 1: HMAC-SHA256 con secreto DEDICADO (no ARGOS_AUDIT_HMAC_SECRET, cuyo contrato lo reserva a auditoría), prefijo `mail:`/`user:`, CHECK hex en SQLite y PG. Hash sin secreto RECHAZADO (espacio de correos enumerable). Rotación = reinicio de cuota del periodo en curso (Nivel 2).
- Dictamen 2: opción A para clave por correo (fila hasta fin de ventana, purga mantenimiento); B solo para `user:` (borrar con la cuenta, userId no reutilizable). B para correo anula (c) y EDGE-017-021.
- Dictamen 3: `user:<userId>` es dato personal seudonimizado (RGPD art. 4.1, cdo. 26): mismo tratamiento. Dictamen 4: 0049/0045 aprobables como aditivas sin backfill (el backfill exigiría secreto en migración); sobre de respaldo intacto (tabla no exportable); firma Neo requerida.
- Acta: claude/rama-017-AD30-privacidad-2026-12-01.md (commit local, sin push). Decisiones Nivel 2 pendientes: firma 0049/0045, secreto nuevo en Terraform, procedimiento de rotación, plazo en política de privacidad.

## 2026-12-01 · Feature 017 · T2446 · dictamen de migración: retirada de scene.monthly_cap_absolute_micro_usd
- CC-RAMA-T2446-01: lectura de bus, log, data-model (fila Parámetros) y contrato scene-limits 11 claves (3a529e3). Sin cambios en src/, migraciones ni contratos.
- Verificado: platform_parameters sin CHECK ni enumeración de claves (SQLite 0011, PG 0007); ninguna migración siembra la clave; todas las lecturas filtran por clave; tabla fuera del respaldo exportable (RAMA-005-008); sin dato personal (updated_by_user_id NULL).
- H-RAMA-T2446-01 BAJA: HEAD aún lee la clave (scene-limits-use-cases.ts, scene-limits-runtime.ts, platform-parameters.ts:23). Se resuelve en T2447.
- H-RAMA-T2446-02 BAJA: riesgo de reversión a código previo (R2) que reaplicaría un techo absoluto oculto.
- Dictamen: SIN MIGRACIÓN (condicionado a T2447 y a no reversiones sin revisar la fila). Acta claude/rama-017-T2446-dictamen-2026-12-01.md.

## 2026-12-02 · Feature 018 · T2503 Fase 0 · baseline de privacidad y logs (solo lectura)
- CC-RAMA-018-01: lectura de skill, bus, entorno, spec/tasks/plan 018 (REQ-SEC18-005, NFR-018-003, REQ-IAC18-004). Sin código ni terraform.
- H-RAMA-018-01 MEDIA: GET /api/pets?q= (pets.routes.ts:35) sin exclusión en logging.tf; chip cursor (chip.routes.ts:89) con userId decodificable sin exclusión. H-01/H-02.
- H-RAMA-018-02 MEDIA: SENSITIVE_FIELDS (cloud-logging.ts:91) incompleto (email, password, ip, cookie, petIds, cursor, q); console.error server.ts:341 sin redactSecrets. H-06/H-08.
- H-RAMA-018-03 MEDIA: IP en run.googleapis.com/requests sin retención declarada en Terraform (decisión Neo). H-04/H-05.
- Veredicto: APTO CONDICIONADO para B5. Acta claude/rama-018-baseline-2026-12-02.md. Sin edición de src/terraform/specs, sin [x], sin push.

## 2026-12-02 · Feature 018 · Bloque B5 (T2546, T2547, T2548, T2569) · pruebas de privacidad y logs
- CC-RAMA-018-B5-01: escritura solo en tests/security/rama-018-b5-privacidad-logs.security.spec.ts (nuevo). Sin cambios en src/, terraform/, .github/ ni tasks.md. Sin [x], sin commit, sin push.
- H-05 corregido: retención de _Default YA declarada en terraform/logging.tf:128-135 (retention_days=30); el baseline decía lo contrario. Valor real pendiente T2595a [HUM].
- Rojas por hallazgo real (21): H-01 (pets?q=), H-02 (chip cursor), H-03 (invitees orden, x2), H-06 (server.ts:341), H-08 (14 claves), H-09 (medicationName, doseText). Verdes: H-04 (documentado), H-05, H-10. H-07 sin prueba (pendiente).
- Gates: tsc RC=0; vitest dirigido 56 verdes / 21 rojas; verify-oracles CUMPLE 0 débiles; verify-traceability 018 CUMPLE.
- T2546 parcial (Validation Required, sin inventario de producto); T2548 no ejecutada (sin criterio de minimización); T2569 ejecutada sin remediar. Acta: claude/rama-018-B5-2026-12-02.md

## 2026-12-02 · Feature 018 · T2546 (inventario) + T2548 (criterio de minimización) · solo lectura, sin commit
- CC-RAMA-018-T2546-01: inventario técnico desde migraciones SQLite 0001..0049 (esquema reconstruido en memoria), contratos, puertos y casos de uso. Entregable: claude/privacidad-018-inventario-2026-12-02.md (9 decisiones D-1..D-9, H-INV-01 ALTA alergias a READER, H-INV-02 ALTA política con placeholders).
- CC-RAMA-018-T2548-01: criterio de minimización con reglas R1..R4, 8 candidatos MIN-01..08 y 3 pruebas verificables. Entregable: claude/privacidad-018-minimizacion-criterio-2026-12-02.md. Sin implementar.
- Gates: verify-oracles CUMPLE (916 archivos, 0 débiles); verify-traceability 018 CUMPLE (pureza 0). Sin [x], sin commit, sin push.

## 2026-12-03 · Feature 020 · T2758 (parte rama) · ciclo de vida de la foto pública (solo lectura)
- CC-RAMA-T2758-01: lectura de 761d5ba/3082658, diag T2755a, REQ-QRF20-002, INV-020-003, emergency-use-cases (lookupPhotoByTokenHash), stripImageMetadata, avatar-use-cases, rutas públicas. Sin código, sin [x], sin commit.
- Verificado: (1) minimización OK (solo bytes saneados de la principal; sin álbum ni campos del dueño). (2) sin copia persistente: lookupPhotoByTokenHash solo lee (findByTokenHash, findAvatar, storage.get). (3) borrado: misma clave pets/{id}/avatar/{uuid} que el avatar; DeleteAvatar encola en media_deletion_queue y pet delete la incluye (sqlite-repositories:887, postgres:562). (4) no-store: applyPublicHeaders en onRequest del prefijo, cubre /photo. (5) Q-B1 riesgo residual MEDIA-BAJA: GET /api/pets/:id/avatar (avatar-use-cases:95) sirve el original con GPS a READ_MEDIA; la vía pública y la de vet sí sanean.
- (6) Q-B2: stripImageMetadata no recodifica y descarta APP1/EXIF, incluida la orientación; una foto de móvil subida por API puede verse girada. La UI (canvas) no tiene el problema.
- Gates: tsc RC=0; vitest t2755-emergency-photo.spec.ts 12/12 verdes.
- Veredicto: CUMPLE CON ESCALADA (Q-B1 a Neo como aceptado con tarea futura; Q-B2 aceptar con residual documentado).

## 2026-12-03 — Auditoría T2782 (borrado de fotos, bloque C) y T2798 (country-hint y occurredTimeZone, bloque D)
- Alcance c6f3c0e..HEAD. T2782: DeleteAboutPhotoUseCase (about-use-cases.ts): If-Match, una transacción (anula referencia, enqueue DELETE, auditoría ABOUT_PHOTO_DELETE con objectRef constante «about», sin valores), purga tras commit vía purgeObjects (reintento por mediaQueue.recordFailure, sin tope). Sin foto: idempotente sin cola ni auditoría. Tests t2776 api (5) verdes. Sin persistencia nueva, sin logs de valores en el caso de uso.
- T2782 fuera de rango (no tocado en el bloque): borrado de avatar de mascota y cuenta y del álbum ya existentes; no re-auditados aquí.
- T2798 country-hint: lee solo cf-ipcountry (parse ^[A-Z]{2}$, descarta XX/T1); no-store; sesión + CSRF; limitador por userId (30/h). Logs: cloud-logging serializeRequest solo method+url (sin IP). Tests t2795 api (7) verdes. Confianza de la cabecera depende de origin-verify en producción (server.ts fail-closed).
- T2798 occurredTimeZone: checkOccurredTimeZone y effectiveOccurredTimeZone son puros, sin eco (tests t2801 4 verdes). NO cableados: ningún endpoint ni caso de uso de registros los invoca; SYMPTOM_TIME_ZONE_ACTIVE=false; sin 422 de servidor; respaldo 3.5.0 DRAFT (T2708 sin firma). Pendiente marcado, no verificable como respaldo/lectura tolerante en código.
- Hallazgo residual: decisión S1/S4/S5 de Neo (saneo EXIF al guardar, migrar existentes) no implementada en el rango; la foto original con GPS sigue en almacenamiento vía rutas autenticadas.
- No marqué [x], sin commits, sin push, sin tocar logos.json ni gh-project-sync.

## 2026-12-03 · Feature 020 · T2907 (parte rama) · ciclo de vida del saneo y migración (solo lectura, sin commit)
- CC-RAMA-T2907-01: lectura de bus, log, enmienda ENM-004-AVA-SANEO, architect-020 §1-7, tasks T2907, saneador, use case SanitizeStoredMedia, script, diffs 1962d5c/569431b/84a6a90/5400e78 y adaptadores (put GCS, media/avatar/scene routes). Sin edición de código, sin [x], sin commit, sin push, sin tocar logos.json ni gh-project-sync. Sin ejecutar script ni test:gate.
- Verificado: minimización OK en escritura (PutAvatar, hogar, álbum guardan solo bytes saneados; GCS put sin metadata personalizada). Migración: --apply exige --confirm-irreversible; dry-run por defecto; registro solo contadores y UUID; ids TEXT (cursor '' válido); purgeObjects nunca lanza. Sin FK a pet_media.
- H-RAMA-T2907-01 MEDIA: hogar y álbum NO suben versión ni cambian clave: sin invalidación de caché (la versión +1 vale solo para mascota y perfil). Copias en navegador bajo URL firmada anterior no se invalidan explícitamente; la caché 300 s es solo del avatar de perfil y la 60 s es de «about» (fuera de alcance). Requiere documentarlo en la enmienda o en el cierre.
- H-RAMA-T2907-02 BAJA: rewriteInPlace escribe el objeto antes de la transacción sin try/catch; si la transacción lanza, queda el objeto saneado con sizeBytes obsoleto (sin fuga de privacidad; se corrige al reejecutar).
- H-RAMA-T2907-03 BAJA: la guarda de PDF en execute devuelve UNREADABLE (rótulo engañoso; inalcanzable porque el catálogo filtra kind PHOTO).
- Ilegibles hoy: siguen con GPS en bucket; servidas por GET /api/pets/:id/avatar (original, READ_MEDIA), URL firmada de álbum y de hogar. Públicas (QR, compartida) fallan cerradas (404). Riesgo residual MEDIO hasta decisión de Neo sobre la lista del dry-run.
- Fuera de saneo: 5400e78 (T2801) añade occurredTimeZone en respaldo 3.5.0 (dato de localización aproximada, sin cablear, flag false). Pendiente clasificarlo.
- Veredicto: CUMPLE CON ESCALADA (decisión Neo: ilegibles; firma ENM; aceptar H-01 o documentarlo).

## 2026-12-03 · Feature 020 · T2821 (parte rama) · ciclo de vida de la invitación por correo y edición de históricos (solo lectura)
- CC-RAMA-T2821-01: lectura de 0140142 (T2815), c9cc147 (T2816), 08cb969/b9cdec7 (T2812), REQ-CLI20-004, INV-020-005, REQ-CLI20-001, INV-REG-002 (004), invite-by-email.schema.json. Sin código, sin [x], sin commit, sin push, sin tocar logos.json ni gh-project-sync. Gate: tsc RC=0.
- Minimización OK: el correo no entra en ninguna fila, auditoría (solo hashes de estado en audit_log) ni notificación; la fila «por correo» guarda la etiqueta «por correo <8 car. del id>» y, solo si la cuenta es elegible, el id del titular (mismo dato que por username).
- Retención: fila inerte de co-propiedad purgada por maintenance (CO_OWNER_UNRESOLVED_RETENTION_DAYS, 30 d). Fila inerte de HOGAR (inviteeUserId null, status INVITED) NO tiene caducidad ni purga: solo sqlite-unit-of-work:104 borra terminales. Pendiente indefinidamente hasta cancelar/borrar hogar o cuenta del invitador. (El camino por username ya tenía esta filas; el correo las multiplica.)
- Cuenta creada después: sin efecto. La fila nunca guarda el correo y la etiqueta con espacios no coincide con ningún username válido; el enlace solo se fija al crear la fila.
- Respaldo 3.5.0: solo pets y records; ni invitaciones ni co_owner_invitation_unresolved se exportan. Sin fuga.
- H-RAMA-T2821-01 ALTA (INV-020-005): «Invitaciones enviadas» de co-propiedad (invitations-sent-use-cases.ts:124-133) muestra al invitador el username REAL cuando la fila tiene userId (cuenta elegible por correo); la inerte muestra la etiqueta. Hay oráculo correo→cuenta y username tras el 202 neutro. Hogar no (etiqueta fija).
- H-RAMA-T2821-02 MEDIA-ALTA (INV-REG-002 / REQ-BOR-002, cadena de reemplazo): UpdateRecordUseCase omite la guarda cuando el registro es SUPERSEDED (record-use-cases.ts:235-237). Editar un histórico con fecha posterior a la vigente lo convierte en vigente y deja SUPERSEDED a la vigente sin borrarla, vía que REQ-BOR-002 excluye (solo borrar el posterior). Deducido del código (supersededStatus derivado por fecha); NO reproducido. T2812 solo cubre la edición del histórico que no altera la cadena y el 409 de la vigente.
- H-RAMA-T2821-03 BAJA: auditoría UPDATE registra hashes de estado (sha256 sin secreto) y no valores; hashes de registros de baja entropía (fechas, dosis) son reversibles por diccionario. Preexistente (005), no atribuible a 08cb969.
- Contrato (P5): InviteCoOwnerByEmail sin role; InviteMemberByEmail exige role (mismo campo que roleOnJoin en username). Con additionalProperties:false, enviar roleOnJoin en el cuerpo por correo da 422 (no se pierde en silencio). Impacto en datos nulo: el valor se guarda en roleOnJoin.
- Veredicto: CUMPLE CON ESCALADA (H-01 ALTA a Neo/trinity antes de T2704; H-02 a verificar con prueba antes de T2823).

## 2026-12-04 · Feature 021 · T2912 (parte rama) · retención D2, fotos ilegibles y D3 (solo lectura, sin commit)
- CC-RAMA-T2912-01: lectura de spec/plan/data-model/research, machine household-invite-expiry (0.1.0), schema stored-media-migration-report (0.1.0), inbox y entorno. Código: household_invitations (PG/SQLite, columna created_at existente), maintenance purge co-propiedad (30 d), sanitize-stored-images.ts, sanitize-stored-media-use-cases.ts, terraform/buckets_media.tf. Sin edición, sin [x], sin commit.
- H-RAMA-T2912-01 MEDIA: el schema 0.1.0 tiene counters con additionalProperties:false y no declara otros_errores, que el script sí emite (zero() en sanitize-stored-images.ts). Un acta real no valida contra el contrato.
- H-RAMA-T2912-02 MEDIA: criterio D2 R1 (INVITED + inviteeUserId nulo) no discrimina filas «por correo» de otras; el contrato no fija el discriminador. Pendiente en T2930.
- H-RAMA-T2912-03 MEDIA-ALTA: D3 apply sobrescribe in situ el objeto (rewriteInPlace) sin copia previa; buckets_media.tf no muestra versioning. Irreversible sin respaldo: requiere aceptación explícita de Neo. T2950 usa GCP_DEPLOY_SA: dar lectura de objetos personales a la identidad de despliegue es ampliar acceso (Nivel 2).
- H-RAMA-T2912-04 MEDIA (ya conocido H-RAMA-T2907-01/02): ilegibles intactas conservan GPS en origen y siguen servibles por rutas autenticadas; riesgo residual hasta acta de Neo.
- Veredicto: CUMPLE CON ESCALADA.

## 2026-12-04 · Feature 021 · T2938 (parte rama) · revisión solo lectura del Bloque B (commit 64401d4)
- CC-RAMA-T2938-01: lectura de spec (REQ-CAD21-001..005, EDGE-021-001/002/014, F-21-06), plan, tasks (T2930..T2940), diff 64401d4, purga en maintenance-use-cases.ts, repos PG/SQLite/memoria, migraciones SQLite 0050 y PG 0046, resolveBySource (notification-sql.ts), emisor de notificaciones. Sin edición de código ni specs, sin [x], sin push, sin conexión a bases.
- H-RAMA-T2938-01 MEDIA: la notificación HOUSEHOLD_INVITE_RECEIVED se persiste con actor_user_id = invitador (notification-emitter.ts: storeActor no fijado) y recipient_user_id; resolveBySource no la borra, solo fija resolved_at/read_at. Persiste hasta NOTIFICATION_RETENTION_READ_DAYS (30 d) tras la purga: el invitado con cuenta conserva una fila ligada al id del invitador y a una invitación ya inexistente. Contradice «sin diferencia observable» (EDGE-021-002) y «sin datos personales» en sentido estricto. Params vacíos (NONE): el texto no lleva nombres.
- H-RAMA-T2938-02 MEDIA: primera pasada tras desplegar borra en bloque todas las INVITED/EMAIL con más de 30 d (backlog) en una sola transacción, sin lotes ni presupuesto; tamaño desconocido hasta T2930 (pendiente de Neo).
- H-RAMA-T2938-03 MEDIA (PG 0046): ALTER TABLE ... ADD COLUMN ... CHECK toma ACCESS EXCLUSIVE; el CHECK puede validarse con escaneo; el UPDATE por regex no usa índice; sin lock_timeout explícito. Verificar el envoltorio transaccional del migrador (no leído en esta pasada).
- H-RAMA-T2938-04 BAJA: el relleno depende de que nextId() genere hex minúscula sin guiones; si no, la etiqueta no casa con la regex y el relleno omite filas. Verificar.
- H-RAMA-T2938-05 BAJA: T2935 pide auditoría que solo cuente; el diff no escribe ninguna auditoría en el barrido. Confirmar si es requisito.
- H-RAMA-T2938-06 BAJA: PG purga usa created_at::timestamptz sin índice sobre created_at ni invite_channel: escaneo completo en cada pasada de mantenimiento.
- Verificado OK: alcance INVITED+EMAIL, corte inclusivo <=, aceptadas/declinadas/canceladas intactas y sin borrado, logs solo cuentan (reportMaintenanceFailure sin identificadores), la etiqueta es derivada del id y no del correo ni de un hash, migraciones aditivas, 0 migraciones de rollback en el repo (reversión manual; el DEFAULT USERNAME mantiene compatible el código previo).
- Veredicto: CUMPLE CON ESCALADA.

### 2026-12-04 — rama T3068 (#149 T&C), solo lectura
- CC-RAMA-T3068-01: auditoría de datos/privacidad de aceptación T&C sobre contrato DRAFT `terms-acceptance` (0.1.0) y delta 021-bis (DD-21-03/04, REQ-REG21-002/005, EDGE-021-015/016). Sin cambios en código ni specs; sin [x]; sin push.
- H-RAMA-T3068-01 ALTA (escalar a Neo): `legal-documents.ts` está en `PENDING_LEGAL_VALIDATION` con placeholders (`[NOMBRE DEL RESPONSABLE…]`, `[PAÍS…]`, `[FECHA…]`). `terms_version` 0.1.0 registraría aceptación de texto no validado.
- H-RAMA-T3068-02 MEDIA: una sola `terms_version` cubre `/terminos` y `/privacidad` (ambos 0.1.0); no hay archivo de texto por versión ni regla de bump: la evidencia de "qué se aceptó" depende de disciplina manual.
- H-RAMA-T3068-03 MEDIA: la migración del contrato no incluye CHECK de par (`terms_accepted_at` y `terms_version` ambos NULL o ambos presentes), a diferencia de 0028/0024 (`adult_declared_at`).
- H-RAMA-T3068-04 BAJA: orden de validación y 422 uniforme verificados en código (`requireAdultDeclaration` precede a `findByUsername`); en Google, la validación precede al consumo de `argos_oauth` y el 422 no limpia cookie. Falta prueba de cadenas `"true"` (sin `coerceTypes` en `src`, OK hoy).
- Verificado: solo 2 INSERT de usuarios (auth-use-cases, google-auth-use-cases); logger de petición serializa solo method/url; auditoría guarda hash de estado (sin email en claro). Veredicto: CUMPLE CON ESCALADA.

## 2026-12-04 · Feature 021 · Bloque N (773cc1b servidor, 01790d7 cliente) · privacidad y migraciones (solo lectura, sin commit)
- CC-RAMA-021N-01: lectura de anexo avatar-focus §3-§4, migraciones PG 0048 y SQLite 0052 (paridad de numeración: PG 0045-0048 ↔ SQLite 0049-0052), sanitize-keeping-orientation, avatar-image, avatar-framing, AvatarFramer, rutas media/user-avatar, repos PG/SQLite/memoria (replaceAvatar, setAvatarFocus, findAvatarFocuses), backup 3.5.0, buildSharedView. Sin ejecución de suites, sin [x], sin logos.json, sin commit.
- H-RAMA-021N-01 MEDIA (integridad de la paridad y de la migración PG): 0048 hace ALTER TABLE pets/users (ADD COLUMN y ADD CONSTRAINT) sin `lock_timeout`; ACCESS EXCLUSIVE en `users`, tabla caliente, puede encolar el arranque tras transacciones largas. Mismo patrón que H-RAMA-T2938-03. Recomendación: lock_timeout en el migrador o documentarlo en el acta de despliegue.
- H-RAMA-021N-02 BAJA: `replaceAvatar(…, focus = null)` (repositories.port.ts:113/252; PG 212/480, SQLite 386/587, memoria 301/546) borra el foco en silencio si un llamador omite el argumento. Hoy todos los llamadores lo pasan (avatar-use-cases:71, user-avatar-use-cases:68, sanitize-stored-media-use-cases:124-125 con current.focus leído dentro del candado). Recomendación: hacerlo obligatorio.
- H-RAMA-021N-03 BAJA (informativo, decisión 020 vigente): JPEG/PNG conservan un APP1/eXIf mínimo con solo la orientación; WebP sale sin metadatos. Verificado por lectura: sin GPS ni EXIF residual (lista blanca reescrita desde cero; COM, APP13, ICC, tEXt/iTXt/zTXt y XMP descartados). El cliente reencoda por canvas (sin metadatos) y no sube el original en ningún modo.
- Verificado OK: límites 2 MiB (bodyLimit = límite+1, 413 antes de decodificar), 64..4096 px, 8 MP sobre cabeceras de entrada y salida; foco validado antes de leer el cuerpo; PATCH de foco no cambia versión, objeto ni cola; sin relleno en migraciones (NULL = centrado); CHECK de rango y de par idénticos en texto entre PG y SQLite (paridad estática); backup 3.5.0 no exporta foco (listByOwners devuelve PetProfile sin foco); buildSharedView no incluye foco; logs solo con códigos fijos (AvatarProblemError, DomainError), sin bytes, sin foco ni rutas de objeto.
- Veredicto: CUMPLE (sin hallazgos CRIT/ALTA). Pendiente de Neo: decidir H-RAMA-021N-01 (lock_timeout o aceptación).

## 2026-12-04 — Auditoria de privacidad y migraciones del commit a0c0551 (Bloques O e I-bis, servidor) — /rama (solo lectura)
- Alcance: migraciones PG 0049/0050 y SQLite 0053/0054, repos PG/SQLite de credenciales y perfil, casos de uso admin-credential y admin-profile, rutas, redaccion de logs (cloud-logging.ts), copia avatar-crop y prefijo admins/. No se ejecutaron suites ni gates; no se toco codigo, contratos, logos.json ni tasks.md.
- Migraciones: las cuatro solo contienen CREATE TABLE / CREATE INDEX (sin ALTER, UPDATE, DROP ni relleno). Paridad estatica PG/SQLite de columnas, CHECK e indices; SMALLINT en PG frente a INTEGER en SQLite cubierto por SMALLINT_FLAGS del schema-parity. Numeracion PG y SQLite difiere (PG 0046 household, SQLite 0050): preexistente, INFO.
- Hash y secretos: viewOf y las vistas de perfil excluyen passwordHash; la temporal solo sale en 200/201 con cache-control no-store; los errores llevan codigo y campo, nunca valor; la auditoria guarda ids y acciones, no valores. Hallazgo BAJA: SENSITIVE_FIELDS de cloud-logging.ts no incluye temporarypassword, currentpassword, newpassword ni sessiontoken (defensa en profundidad).
- Retencion: admin_credential_sessions y admin_credential_attempts solo se purgan al entrar un administrador (no hay job). Los intentos se guardan con el usuario tal cual llega (hasta 254 caracteres, sin validar formato) incluso si la cuenta no existe. Hallazgo MEDIA.
- Retencion de admin_credentials y admin_profiles: ni el anexo ni la spec fijan plazo ni supresion; deshabilitar no borra nada. Hallazgo MEDIA, requiere decision de Neo y /architect.
- Avatar: el commit NO copia el avatar de cuenta a admins/. No hay migracion de datos de foto: /me/avatar lee users/ en solo lectura y la foto propia se escribe solo al subirla. No hay perdida posible. avatar-crop.ts es copia de codigo (cuerpo identico, verificado por t3140), no de archivo de datos.
- Plan de migracion: el anexo remite a una "copia de seguridad habitual de /rama" que no existe en el repo (no hay script de snapshot previo a migrar). El rollback descrito (borrar tres tablas) no esta escrito ni incluye limpiar schema_migrations. Hallazgo MEDIA para el despliegue.
- Veredicto: CUMPLE CON ESCALADA (sin CRIT/ALTA). Escalar a Neo: retencion de admin_* y procedimiento de copia previa.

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
