# Bitácora Incremental — The Oracle (`/oracle` — Auditor SDD en Disco)

> **Regla Write-Ahead Log:** Cada vez que `/oracle` inspeccione el disco, compruebe hashes, ejecute compuertas o emita un veredicto (`CONFORME`, `CONFORME CON OBSERVACIONES`, `NO CONFORME`), debe añadir una entrada fechada al final de este archivo antes de responder en el chat.
> **Rol de Portavoz:** `/oracle` es el filtro forense obligatorio antes de pedir cualquier firma de Nivel 2 a **Neo (`Andrés Vallejo`)**.


> Rotada el 2026-12-13 (cierre 023). Entradas completas en claude/archivo/log-oracle-hasta-023-2026-12-13.md. Esta bitácora conserva las últimas 200 líneas.

- Gates: tsc 0; vitest dirigido 3 archivos 21 pass 0 fallos (t2651* no existe); oraculos 1168 0 debiles; pureza 0; trazabilidad 023 CUMPLE. Fixture legal-013: diff = solo la frase nueva; huella t3519 actualizada. Frase = D23-10 enmendada (24 h, cambio obligatorio).
- Cambio de acceso seguro: login local 401 (hasPassword + hasher no parsea centinela, auth-use-cases.ts:194); sin ruta de reactivacion (ChangePassword exige verify, link exige hasPassword, admin reset da ERR-USR23-GOOGLE-ONLY admin-users-use-cases.ts:284); BAJA: sesion restringida previa pasa a normal al limpiar la marca (google-auth-use-cases.ts:153).

## 2026-12-10 oracle — revalidacion corta bb27d98 (revoca sesiones restringidas previas en login Google con marca vencida), etapa 1
bb27d98 CUMPLE. 0 hallazgos. Cierra la BAJA de c07e4ae. Sin test:gate, sin commit, sin [x].
- Gates: tsc 0; vitest t3579 4 pass 0 fallos; oraculos 1168 0 debiles; pureza 0; trazabilidad 023 CUMPLE. Revocacion google-auth-use-cases.ts:254 dentro de runInTransaction (:217), solo si sessionAccount !== account, por userId excluyendo el hash de la sesion Google; prueba (d) t3579:76-90 asevera revokedAt exacto, 401 de la previa y userId de la nueva.

## 2026-12-10 oracle — revalidacion corta bcc01db (vaciado solo SUPER_ADMIN) y 6537586 (inventario T3607, solo docs), etapa 1
CUMPLE, 0 hallazgos. SuggestionsCleanup solo con canSeeAdministrators(self) (SuggestionsPanel.tsx:462); self de AdminPortal (mismo origen que otras secciones); sin cambios en contratos/generated/servidor.
- Gates: tsc 0; t3313 20 pass; oraculos 1168 0 debiles; pureza 0; trazabilidad 023 CUMPLE. Sin test:gate, commit ni [x].

## 2026-12-10 oracle — validacion Bloque D (94c62fd T3615, ea51d7b T3616, 0df2ccc T3617, 69b8832 T3619, 5fb0eeb T3618 PARCIAL, 78b7f40 v45), etapa 1
94c62fd/ea51d7b/69b8832/78b7f40 CUMPLE; 0df2ccc CUMPLE CON HALLAZGO (MEDIA: scene-quota/reset sigue OPERATIONS, admin-role-registry.ts:58); 5fb0eeb PARCIAL. Sin test:gate, commit ni [x].
- Gates: tsc 0; vitest dirigido 9 archivos 71 pass 1 skip 1 fallo (t2538 password-reset 403, previo, ajeno a Bloque D); oraculos 1175 0 debiles; pureza 0; trazabilidad 023 CUMPLE. Cobro vet: consumeLinkTotal atomico (UPDATE count<max), rechazadas cuentan, 503 devuelve unidad.
- T3618 falta: rotulos campo por campo y campos sin clave en contrato; reinicio de Escena queda en ruta existente (OPERATIONS, solo oculto en UI).

## 2026-12-10 oracle — T3618 28c708b (etapa 1)
- CUMPLE CON HALLAZGO: tsc/oracles/trazabilidad verdes; vitest 3127/3128; fallo governance-parameter-015 PREVIO (verificado en 5fb0eeb). UI de reinicio/bandeja solo SUPER_ADMIN. Veredicto en claude/veredicto-oracle-T3618-28c708b-2026-12-10.md.

## 2026-12-10 oracle — T3618 5d5b4be (Parametros fila a fila, etapa 1)
- CUMPLE CON HALLAZGO: 0 CRIT/ALTA/MEDIA, 1 BAJA (codigo muerto LIMIT_BLOCKS/LimitBlock/LimitCard/SceneLimitsPanel/AI_GROUPS), 2 INFO (pending_cap sin fila; 6 filas pendientes de enmienda 1.15.1). Sin test:gate, commit ni [x].
- Gates: tsc 0; t3618 9/9 + t3313 + governance-parameter-015: 81 pass 0 fallos; oraculos 1176 0 debiles; trazabilidad 023 CUMPLE. `preload` aislado (undefined en produccion). Veredicto en claude/veredicto-oracle-T3618-5d5b4be-2026-12-10.md.

## 2026-12-10 oracle — T3618 64b5b45 + a78672e (cableado 1.15.1 + codigo muerto, etapa 1)
- CUMPLE CON HALLAZGO: 0 CRIT/ALTA, 2 MEDIA, 1 BAJA, 2 INFO. Catalogo igual al contrato 1.15.1 (7 claves, rangos, defectos, 39000/67000, respaldo daily_quota).
- H-1 MEDIA (funcionalidad no entregada): contador personal del asistente por dia (ownerKey sin periodStartDay), no respeta ai.global_quota_period. H-2 MEDIA (funcionalidad no entregada): 6 claves de limite sin contador ni aplicacion en runtime. H-3 BAJA (contrato): scene-cost.ts sigue 45000/75000.
- Gates: tsc 0; vitest 28 archivos/518 tests verdes; oraculos 0 debiles; trazabilidad 023 CUMPLE. Sin cambios en generated/tasks/package.json. Veredicto en claude/veredicto-oracle-T3618-64b5b45-a78672e-2026-12-10.md

- 2026-12-10 oracle: revalidación corta T3618 pasos 3 y 7 (7e043a8, bd44fb0, 80a788e). Gates etapa 1 verdes (tsc 0, vitest dirigido unit 22/22, oráculos y trazabilidad CUMPLE; integration no corrida por orden de Neo).
- Textos 0.2.4/0.5.2/1.15.2 (f) literales OK; /assistant/status acepta campos nuevos (sin esquema de respuesta); costo no cambió en estos commits.
- Hallazgo MEDIA-1: globalCapReached ignora el tope global mensual (contrato 0.5.2) y no hay ventana que bloqueó para el aviso. 1 BAJA, 3 INFO. Veredicto FAIL: claude/veredicto-oracle-T3618-pasos-3-7-2026-12-10.md

## 2026-12-10 — T3618 7629bf4 revalidacion corta
- PASS: MEDIA-1 (globalCapWindow 0.5.3, MONTH gana) y BAJA-1 (aviso por ventana) cerradas; costos 45000/75000 y defecto 66 sin restos 39000/67000/74 en src/.
- Gates etapa 1 verdes (tsc 0, vitest 16 specs/431, oraculos y trazabilidad CUMPLE). INFO: D-2 pendiente, 1.15.3 DRAFT, generated 0.5.1.
- Veredicto: claude/veredicto-oracle-T3618-7629bf4-2026-12-10.md

- 2026-12-10 oracle: T3618 20d3454+208e654 PASS (0 CRIT/ALTA/MEDIA/BAJA, 3 INFO). Migraciones 0066/0062 condicionales e idempotentes, listas coinciden, v45 coherente con 0.5.3/0.2.4, assistant-api.ts limpio. Gates etapa 1 verdes (tsc 0, 23 archivos vitest, oraculos, trazabilidad). Veredicto: claude/veredicto-oracle-T3618-20d3454-208e654-2026-12-10.md

## 2026-12-10 — T3563 Bloque E (dcc8c2c+71d0213): FAIL por 1 MEDIA
- Gates: tsc 0, oraculos y trazabilidad CUMPLE, vitest dirigido 146/147 (falla t2618-base-global-019:66).
- M-1: hex #1F3D36/#C4552D sueltos en SceneBlock.tsx:81-88 (regresion de T3555); corregir con clases fill-/stroke- de token y revalidar t2618+t3561+t875+tsc.
- Riesgo 404 en caliente = BAJA aceptable; e2e solo texto; T3559 y M-1 de sati OK. Veredicto: claude/veredicto-oracle-T3563-bloque-e-2026-12-10.md

## 2026-12-10 — T3563 revalidación corta a1c5c55
PASS. Solo SceneBlock.tsx cambiado; 0 hex sueltos; tokens forest/terracota/accent-soft existen; role img, aria-label y aria-hidden intactos. tsc 0, 48 tests verdes, oracles y trazabilidad CUMPLE. Sin push, sin [x].

## 2026-12-10 oracle: revalidación corta 1609e53 Bloque E PASS
- SceneBlock (estado vacío izq., sin img/descarga si falla, reinicio por src) y PetForm (solo layout) OK.
- tsc, 14 specs/187 tests, oracles, trazabilidad 023 OK; 1 INFO.
- Veredicto: claude/veredicto-oracle-bloque-e-1609e53-2026-12-10.md

## 2026-12-10 oracle: revalidación 324c7d0 (PetForm 1 columna)
- PASS: solo layout; tsc exit 0; t3561 17/17. 1 BAJA: ReviveConfirmation conserva sm:col-span-2 como hijo directo (crea columna implícita, ~24px). Veredicto: claude/veredicto-oracle-bloque-e-324c7d0-2026-12-10.md

## 2026-12-11 oracle: T3638 Bloque F (362a759..c89c37d)
- PASS con condiciones: 0 CRIT/ALTA, 2 MEDIA (código usa contratos DRAFT 0.1.2/1.15.5/1.8.1; .env local con EMAIL_DRIVER=resend), 3 BAJA, 3 INFO.
- Gates etapa 1: tsc 0, vitest 30 archivos/433 OK, oracles CUMPLE, trazabilidad 023 CUMPLE. H-01, H-02, H-07, H-08, H-10, T-3 cubiertas sin regresión.
- Veredicto: claude/veredicto-oracle-T3638-bloque-f-2026-12-11.md; sin [x] ni push.

## 2026-12-11 oracle: revalidacion cierre Bloque F (2bb8019..1d722aa, 231bd77)
- Gates etapa 1 OK (tsc, 19 specs 217 pasan, oracles, trazabilidad). 8 puntos de la orden de Neo cubiertos en codigo.
- FAIL: A-1 ALTA workflow inyecta HMAC solo con Resend pero NODE_ENV=production exige ARGOS_INVITE_HMAC_SECRET (revision no arranca). M-1 MEDIA firmas APPROVED sin commit. Veredicto: claude/veredicto-oracle-cierre-bloque-f-2026-12-11.md

## 2026-12-11 Revalidación A-1 (3bb3ac6)
- A-1 resuelta: HMAC por latest_version, abort si no numérica, inyectado fuera del if de Resend; Resend opcional y junto; sin secretos; comentarios corregidos; coherente con invite-hmac-config.ts.
- tsc OK; 21 specs/240 tests OK; traceability CUMPLE; verify-oracles FALLA: oráculo débil t3637 spec L17 (M-1 MEDIA).
- Veredicto: claude/veredicto-oracle-A1-3bb3ac6-2026-12-11.md (FAIL por M-1).

## 2026-12-11 oracle: Bloque G T3653..T3655 + b60c2b7 PASS
- Gates etapa 1: tsc 0; vitest 15 archivos/237 OK (35 PG omitidos); oracles y trazabilidad 023 CUMPLE. PG real no ejecutado.
- 0 CRIT/ALTA; 1 MEDIA documental (envoltorio {contacts} fuera de 0.1.1), 2 BAJA, 4 INFO. Excepcion h07 legitima.
- Veredicto: claude/veredicto-oracle-bloque-g-2026-12-11.md

## 2026-12-11 — Bloque G T3650..T3659 + T3656 (HEAD 4bb3e0e)
- Gates etapa 1: tsc 0; vitest dirigido 15 archivos 195 passed/19 skipped (PG real); verify-oracles CUMPLE; traceability 023 CUMPLE.
- Veredicto PASS con condiciones: 0 CRIT/ALTA, 2 MEDIA (contrato 0.2.0 con código DAILY-CAP/DRAFT residual y firmas sin commit; PG real no verificado), 3 BAJA, 5 INFO.
- Acta: claude/veredicto-oracle-bloque-g-T3656-2026-12-11.md. Sin [x], sin push, sin cambios en src/tests.

## 2026-12-11 oracle — revalidación R1/R2 (e42b7fe, fc4c5e7)
- PASS: 0 CRIT/ALTA/MEDIA de código; CAS mata mutación; gates verdes. Acta: claude/veredicto-oracle-R1-R2-revalidacion-2026-12-11.md

## 2026-12-11 — Revalidación corta S-R1-02 + Política §12 borrador (c0f3687, 6405690, cd4d88e)
- PASS (0 CRIT/ALTA/MEDIA, 1 BAJA: aviso sin referencia a T3808; 2 INFO). Mutación (quitar deleteFailures) mata t3738 api; restaurado sin cambios. Gates tsc/vitest dirigido/oracles/traceability verdes. Acta: claude/veredicto-oracle-S-R1-02-politica-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — T3780 validación R3 (6a6e690, a77a609, 5e45760, 7af2234)
- PASS (0 CRIT/ALTA/MEDIA, 2 BAJA, 4 INFO). Entrega tras commit con decorador withNotificationEmail/emitAfterResponse, orden de comprobaciones, reserva ON CONFLICT DO NOTHING, sin reintento, purga 45 d, GET sin escritura, PUT 422, correo mínimo sin datos del lector: conformes. Gates tsc/vitest dirigido 38+151/oracles/traceability 023 verdes. Falla preexistente ui-invitation-logs registrada fuera de R3. Acta: claude/veredicto-oracle-R3-T3780-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — T3781 validación R4 (5bb1bb3, ba5ca9d, 4bbf8ca, f04e0af, 8013ab4, f6f06ee)
- PASS (0 CRIT/ALTA/MEDIA, 2 BAJA, 4 INFO). M-R4-01 (límite IP solo en fallo, 404 uniforme), B-R4-02 (bodyLimit 4096), B-R4-03 (aviso sin PII), webhook Svix, token con clave propia y _VERSION, exención CSRF mínima y supresión HMAC conformes. M-R4-02 condición de R5; H-R4-A/B y H-R4-C condiciones de rotación/despliegue.
- Gates: tsc 0; vitest dirigido 6 archivos 69/69; oráculos CUMPLE; trazabilidad 023 CUMPLE. Sin contracts/generated tocados, sin claves. Acta: claude/veredicto-oracle-R4-T3781-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — Revalidación corta _PREV / Política §9 §12 / fallos preexistentes (6a2f71b, 4254a13, 0ffb779, 7b7bca6, cec3660)
- PASS (0 CRIT/ALTA/MEDIA/BAJA, 3 INFO). B-R4-ORA-01 (H-R4-A/B) cerrado en código: _PREV solo por entorno, versión distinta, clave >=32; verify acepta vigente y anterior; isSuppressed consulta ambas; firmado solo vigente.
- Política §9:233 y §12:316 sin «no enviamos boletines», versión legal 0.2.0, aviso retirado en T3808; fallos preexistentes corregidos.
- Gates: tsc 0; vitest dirigido 13 archivos 125/125; oráculos CUMPLE; trazabilidad 023 CUMPLE. Acta: claude/veredicto-oracle-PREV-politica-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — R6 control operativo (T3783; b047cb2, 41572d8, 6c265cb)
- Auditoría forense: catálogo 52 claves, modo efectivo, límites, UI, oráculos, generated y contracts. Todo conforme salvo un oráculo.
- Hallazgo MEDIA R6-ORA-01: `tests/unit/t3618-claves-admin-parameters-1151-023.spec.ts:28` slice(-13,-6) debe ser (-21,-14); falla. INFO R6-ORA-02.
- Gates: tsc 0; vitest dirigido 35/36 archivos (1 falla); oráculos CUMPLE; trazabilidad 023 CUMPLE; src/generated vacío.
- Acta: claude/veredicto-oracle-R6-T3783-2026-12-11.md. BLOQUEADO a /keymaker (MAX_RETRY=1). Sin [x], sin push.
- 2026-12-11 Revalidacion corta R6-T3783 sobre 531382f: PASS (R6-ORA-01 cerrada). tsc 0, vitest dirigido 24 archivos 269 verdes, oraculos y trazabilidad 023 CUMPLE. Acta: claude/veredicto-oracle-R6-T3783-revalidacion-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — R5 otras acciones con correo (T3782; 3cf297d, cbcc256, 42769e5, 737ae70, 476ba54, 152c326)
- PASS CON CONDICIONES (0 CRIT/ALTA/MEDIA nuevas). Plantillas y mapa conformes con email-transactional-0.1.3; dedupe 016 + ventana W:; CARE_LINK_EXPIRING falla cerrado; Novedades: ALL, relectura de modo (M-01 cerrada), capReached por escaneo (M-04 cerrada), consent_at, MARKETING, RFC 8058.
- Condiciones: M-05 ruta HTTP de Novedades sin montar (firma admin-novedades-notice 0.1.0 pendiente); M-02 y M-03 decisiones de Neo.
- Gates: tsc 0; vitest dirigido 15 archivos 206 verdes/17 omitidos; oráculos CUMPLE; trazabilidad 023 CUMPLE. Contratos y generated intactos. Acta: claude/veredicto-oracle-R5-T3782-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — R5 ruta Novedades y dedupe (ef33198, dab96aa)
- PASS CON CONDICIONES (0 CRIT/ALTA/MEDIA/BAJA, 2 INFO). Ruta conforme con admin-novedades-notice 0.1.0: SUPER_ONLY sin step-up, 400 confirm, 422 solo cuerpo, 503; M-02 día civil Bogotá y "Tipi" conformes; M-03 aceptado.
- Desviación conocida DEV-R5-SYNC: ruta síncrona vs preferencia de Neo de segundo plano (contrato fija 200 con conteos).
- Gates: tsc 0; vitest dirigido 7 archivos verdes; oráculos CUMPLE; trazabilidad 023 CUMPLE. Acta: claude/veredicto-oracle-R5-ruta-dedupe-ef33198-dab96aa-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — T3774 infra y Manada->Tipi en terms.ts (4b75b3a, 1c8965a)
- PASS CON CONDICIONES (0 CRIT/ALTA/MEDIA/BAJA, 3 INFO). Secretos sin versión, accessor solo run, viewer solo deployer, deploy sin latest ni _PREV, HMAC fail-closed con Resend; versión legal 0.2.0 intacta; Asistente sin tocar.
- INFO-1: PetsPage.tsx:560 «Sin Tipi asignada» a dejar en «asignado» cuando Neo suelte el archivo (no tocado).
- Gates: tsc 0; vitest dirigido 17 archivos 136/136; oráculos y trazabilidad 023 CUMPLE; terraform fmt OK. Acta: claude/veredicto-oracle-T3774-terms-4b75b3a-1c8965a-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — T3784 compilacion v46 (3ed47af) y T3776 R1..R6 consolidados
- T3784 PASS CON CONDICIONES: 21 OpenAPI APPROVED compilados, DRAFT fuera, v45 y api intactos, catalogo 0.2.1..0.2.6 cubierto. Desviaciones (a)(b)(c) aceptables; BAJA-1 estrechar 413. Riesgo: 19 src + 4 tests aun importan v45 (tarea separada).
- T3776 PASS CON CONDICIONES: tsc 0; vitest dirigido 13 archivos 95 verdes; oraculos y trazabilidad 023 CUMPLE. Actas T3780..T3783 existen; T3778/T3779 solo cubiertas por la revalidacion R1/R2 (BAJA-2). Sin [x] ajenas. Pendientes T3774 [HUM] y T3775.
- Acta: claude/veredicto-oracle-T3784-T3776-3ed47af-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — T3784 migración imports v45 -> v46 (dab1b7b)
- PASS CON CONDICIONES (0 CRIT/ALTA/MEDIA/BAJA, 3 INFO). Solo cambio de token V45->V46 en 23 archivos; problem-details aditivo (V45 conservado); DomainError idéntico; contracts, src/generated y v45 intactos; refs v45 restantes solo las 2 intencionales.
- Gates: tsc 0; vitest dirigido 15 archivos 87 verdes/1 omitido; oráculos 1233 CUMPLE; trazabilidad 023 CUMPLE. Retiro manual T3784 pendiente (documentado).
- Acta: claude/veredicto-oracle-T3784-migracion-dab1b7b-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — T3784 retiro de tipos manuales a alias v46 (461aa91)
- PASS CON CONDICIONES (0 CRIT/ALTA/MEDIA/BAJA, 3 INFO). Solo RETIRABLES de la lista 4caae5a (8 archivos src); N1..N12 intactos (FinderContactItem/View con H-T3784-A abierto); solo tipos con nombres exportados conservados; contracts, src/generated, PetsPage y archivos de Neo sin tocar.
- Gates: tsc 0; vitest dirigido 12 archivos 118 verdes; oraculos 1233 CUMPLE; trazabilidad 023 CUMPLE.
- Acta: claude/veredicto-oracle-T3784-retiro-461aa91-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — T3784 note omitido en listado finder-contacts (4a053e6)
- PASS (0 CRIT/ALTA/MEDIA/BAJA, 2 INFO). Solo proyeccion del listado omite note null/vacio; ruta, dominio, repositorios, contracts y generated sin diff; commit sin archivos de Neo ni settings.json; registro con 1 linea propia.
- Gates: tsc 0; vitest dirigido 4 archivos 45 verdes/17 omitidos; oraculos 1233 CUMPLE; trazabilidad 023 CUMPLE.
- Acta: claude/veredicto-oracle-T3784-note-4a053e6-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — T3677 Bloque H carné digital (408bfd2..6384e96, 587f247, 0332115)
- PASS CON CONDICIONES (0 CRIT/ALTA/MEDIA/BAJA, 3 INFO). Un solo carné (cardSlot + onIssued, issuedSlot retirado), QR-1 y D-H-01..04, PNG por fillRect/toDataURL/atob sin toBlob, sin PDF, M-01 con tope 10 s y reintento de foto, nombre maxLength 50 en contrato y validadores (sin ruta admin/pets), B-01..B-04 corregidos.
- Condiciones: M-02 (QR obsoleto) y M-04 (READER) son decisiones de Neo.
- Gates: tsc 0; vitest dirigido 13 archivos 153 verdes; oráculos 1236 CUMPLE; trazabilidad 023 CUMPLE. contracts/generated/archivos de Neo sin diff. Acta: claude/veredicto-oracle-T3677-bloque-h-587f247-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — M-02/M-04 aviso carné con tarjeta desactivada (e534b6e, 0971f0c)
- PASS CON CONDICIONES (0 CRIT/ALTA/MEDIA, 2 BAJA, 3 INFO). Aviso solo OWNER (BAJA-1) y dependiente de statusReason en ventana de retención (BAJA-2); cardOffNote no toca el PNG; contracts/generated sin diff; sin archivos de Neo en el commit; READER excluido documentado y coherente con el código.
- Gates: tsc 0; vitest dirigido 4 archivos 60 verdes; oraculos 1236 CUMPLE; trazabilidad 023 CUMPLE. [x] T3670..T3677: Neo debe confirmar autoría.
- Acta: claude/veredicto-oracle-M02-M04-e534b6e-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — Tres ajustes UX carné/edición (dd547e4, ccb777b, 0b8da9b)
- PASS CON CONDICIONES (0 CRIT/ALTA/MEDIA/BAJA, 3 INFO). Intro retirada, photoSlot en «Foto de perfil» (URL a la derecha, sin duplicado), pestaña «Carné» ?tab=carne tras QR con una sola instancia, visibilidad y QR-1/qrCardOff intactos; contracts/generated/archivos de Neo sin diff.
- Gates: tsc 0; vitest dirigido 19 archivos 407 verdes + 4 fallos (t2618 x2, t3014 x2) que fallan IGUAL en dd547e4^ (worktree limpio): preexistentes del Bloque H; oraculos 1237 CUMPLE; trazabilidad 023 CUMPLE.
- Acta: claude/veredicto-oracle-UX-dd547e4-ccb777b-0b8da9b-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — Revalidación 8641e46 (t2618/t3014 en verde)
- PASS CON CONDICIONES (0 CRIT/ALTA/MEDIA, 1 BAJA cambio de apariencia StatusBubble a decidir por Neo, 2 INFO). cardCaps equivalente en `es`; excepción hex por ruta exacta; sin archivos de Neo/contracts/generated; roles y aria-live adecuados.
- Gates: tsc 0; vitest dirigido 9 archivos 100 verdes; oráculos 1237 CUMPLE; trazabilidad 023 CUMPLE.
- Acta: claude/veredicto-oracle-8641e46-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — Bloque I foto del cuidador (d79c4b1, eebfc70, da6d1a6, 2860278, 3881e05)
- PASS CON CONDICIONES (0 CRIT/ALTA/MEDIA, 3 BAJA, 3 INFO). Orden de guardas del enlace, 404 uniforme apagado, purgeAfter min(90 d, fin de acceso) con recalculo, cuota 10 sin consumo en 409/413/415, saneo sin recompresion, clave care/ y paridad 0074/0078 conformes. BAJA: 415 por dimensiones (contrato mudo), sin prueba de limite por token/IP, PG real no corrido.
- Gates: tsc 0; vitest dirigido 9 archivos 178 verdes (2 omitidos PG); oraculos 1241 CUMPLE; trazabilidad 023 CUMPLE. contracts/generated/privacy-content sin diff. ui-invitation-logs.security preexistente (Bloque H), no ejecutado.
- Acta: claude/veredicto-oracle-T3693-T3697-bloque-i-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — T3700 cierre Bloque I foto del cuidador (d79c4b1..7e7c9e0, 44be073)
- PASS CON CONDICIONES (0 CRIT/ALTA/MEDIA, 1 BAJA H-ORC-FOT-01). ALTA-1, ALTA-2, MEDIA-1, B-3, B-4/BAJA-2 conformes; VIEW_ONLY purga también para el titular: intencional y coherente con x-sdd-derived (b) y REQ-FOT23-003. H-ORC-FOT-01: cascada de baja de hogar (cuenta y DeleteHouseholdUseCase) no acota fotos de cuidadores; BAJA, no bloquea, cerrar o aceptar antes de activar.
- Abiertas de Neo: MEDIA-2, ALTA-3, textos _PENDING, BAJA-1. Flags apagadas. Condición de activación: PG real (0074, bumpDay, listObjectKeysByUser, enqueueObjectsOfPet).
- Gates: tsc 0; vitest dirigido 16 archivos 301 verdes/9 omitidos; oráculos 1242 CUMPLE; trazabilidad 023 CUMPLE. Acta: claude/veredicto-oracle-T3700-bloque-i-cierre-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — Revalidación corta cierre Bloque I (64648b5, 5c9bb3d, 5108443, 8579974)
- PASS CON CONDICIONES (0 CRIT/ALTA/MEDIA, 1 BAJA sin prueba de deshacer por enlace, 2 INFO). MEDIA-2 atómica sin huérfanos; H-ORC-FOT-01 cerrado (cobertura real en DeleteHouseholdUseCase; prueba de cascada de cuenta defensiva = INFO); textos de cuenta y titular conformes, texto al dueño cambió frente al borrador de /rama («su acceso» en vez del nombre).
- Gates: tsc 0; vitest dirigido 27 archivos 479 verdes/59 omitidos; oráculos 1244 CUMPLE; trazabilidad 023 CUMPLE. privacy-content/contracts/generated sin diff; flags apagadas. Acta: claude/veredicto-oracle-cierre-bloque-i-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — T3717 Bloque J página pública de Novedades (efec0ee, 6761b6d, 508369c, 930fdb0, 2646ea2, 301282a)
- PASS CON CONDICIONES (0 CRIT/ALTA, 1 MEDIA contenido 1.3.0: asistente y sugerencias nacen apagados; 3 BAJA, 3 INFO). Decisiones de Neo conformes; clave tipi.novedades.visto sin envío al servidor; 422 con código del contrato; contrato 0.1.0, pines, legal y generated sin diff; WIP de Neo fuera. Sin acta de /mifune T3716 en claude/.
- Gates: tsc 0; vitest dirigido 21 archivos 214 verdes; oráculos 1249 CUMPLE; trazabilidad 023 CUMPLE.
- Acta: claude/veredicto-oracle-T3717-bloque-j-2646ea2-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — Revalidación corta lote de limpieza Bloque J (7051a6b, 21cf4a6, 873bfc2, 44b0751, 520c820)
- PASS (0 CRIT/ALTA/MEDIA, 1 BAJA historial: 7051a6b no compila aislado, 1 INFO landmark nav). B-1..B-9 y H-ORC-NOV-04 conformes; server.ts sigue con NOVEDADES, null explícito en 5 harnesses, bloque admin solo con canSeeAdministrators; contrato/generated/privacy/package sin diff; WIP de Neo fuera.
- Gates: tsc 0; vitest dirigido 26 archivos 244 verdes/4 omitidos; oráculos 1249 CUMPLE; trazabilidad 023 CUMPLE.
- Acta: claude/veredicto-oracle-T3717-limpieza-7051a6b-520c820-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — T3734 Bloque K caché de «Deja tu sugerencia» (c01a269, 2858b0b, 62dcfbc, d0bf1fd)
- PASS CON CONDICIONES (0 CRIT/ALTA/MEDIA, 2 BAJA, 4 INFO). INV-023-008 conforme (solo memoria; prueba estática real); aislamiento y época conformes; fallo de refresco no vacía lo pintado. EDGE-023-013 flash previo al 404 = BAJA (corrección mínima: AppShell descarta caché al ver 404; toca AppShell); invalidate(userId) borra Mascotas = INFO aceptable.
- WIP de Neo intacto (5 archivos), stash sin entradas nuevas, contratos/generated/package.json/privacy sin diff. Gates: tsc 0; vitest dirigido 6 archivos 91 verdes; oráculos 1250 CUMPLE; trazabilidad 023 CUMPLE. ui-invitation-logs.security preexistente, no ejecutado.
- Acta: claude/veredicto-oracle-T3734-bloque-k-d0bf1fd-2026-12-11.md. Sin [x], sin push.

## 2026-12-11 — Revalidación corta cierre trazabilidad (4ed13e5, 12c601e, 4acc055, 4959f20)
- PASS CON CONDICIONES (0 CRIT/ALTA/MEDIA, 1 BAJA anclas débiles REQ-INV23-030 y SC-023-006/007/008, 2 INFO). Copia de visibilidad idéntica al texto de Neo, sin tocar retención; exclusión NFR-023-001..004 acotada a 023; src/ y tests/ solo comentarios/títulos.
- Gates: tsc 0; vitest dirigido + muestreo 10/58 verdes (125); oráculos 1250 CUMPLE; trazabilidad 023 estricta y normal CUMPLE (201/201); 022 CUMPLE. contracts/generated/package.json/privacy sin diff; WIP de Neo fuera de commits.
- Acta: claude/veredicto-oracle-cierre-trazabilidad-4ed13e5-2026-12-11.md. Sin [x], sin push.
- 2026-12-12 Oracle: auditoria perf fase 1 (5 commits, base 3bcf6c5) solo lectura -> PASS CON CONDICIONES; 1 MEDIA (lazy SessionUnverifiedPage sin ErrorBoundary), 1 DECISION_NEO (TTL 7 d). Acta: claude/veredicto-oracle-perf-fase1-2026-12-12.md. Sin gates, sin [x], sin push.
- 2026-12-12 Oracle: regresiones paso 1 (worktree 023, 14 commits, 3bcf6c5..HEAD) -> PASS CON CONDICIONES; 1 MEDIA (paleta, /sati), 2 BAJA, 3 INFO. tsc 1 error preexistente PetsPage(669); vitest 31 archivos: 361 ok, 2 fallos = ítem 2b novedades; oráculos 0 débiles; trazab. 023 CUMPLE. Acta: claude/veredicto-oracle-regresiones-023-2026-12-12.md. Sin [x], sin push.
- 2026-12-13 ORACLE: validación forense lote 023 (da6c61c..436b89d) = PASS CON CONDICIONES (BAJA/INFO); 24 specs verdes, tsc solo error previo, oracles+traceability CUMPLE. Ver claude/veredicto-oracle-lote-023-2026-12-13.md

- 2026-12-13 [oracle] Lote manual 023 (68c84c0..0743734): PASS (0 CRIT/ALTA/MEDIA; BAJA H-3, INFO H-1,H-2,H-4). tsc, verify-oracles, trazabilidad 023 y 28 specs + t3694 verdes. Detalle en claude/veredicto-oracle-lote-manual-023-2026-12-13.md.
- 2026-12-13 [oracle] Rango 0743734..HEAD: PASS CON CONDICIONES (0 CRIT/ALTA, 2 MEDIA M-1,M-2 texto 36 meses, 2 BAJA, t2536 preexistente). Detalle en claude/veredicto-oracle-0743734-HEAD-2026-12-13.md.
- 2026-12-13 Oracle: etapa 2 cierre 023 (T3793) rango 7dd3c0e..a62f371 PASS CON CONDICIONES; test:gate 14576 pass/0 fail/738 skip (16:16-16:31). Ver claude/veredicto-oracle-etapa2-cierre-023-2026-12-13.md
- 2026-12-13 [oracle] Bloque G 21ec334: PASS CON CONDICIONES (0 CRIT/ALTA/MEDIA; BAJA H-1 fila 'Borrarlo antes' eliminada, INFO H-2/H-3). tsc, 5 specs (169), oracles y trazabilidad 023 verdes; sin contratos/generated. Ver claude/veredicto-oracle-bloque-g-21ec334-2026-12-13.md
- 2026-12-14 [oracle] T3915 Bloque A 024 (HEAD 3fbc67c): PASS (tsc, 41+67 tests, oracles, trazabilidad 024 verdes; 0 CRIT/ALTA/MEDIA). Ver claude/veredicto-oracle-bloqueA-024-2026-12-14.md
- 2026-12-14 [oracle] T3939 Bloque B 024 (HEAD 0119781): PASS (tsc 0; vitest 14 archivos 160 pass/5 skip/0 fail; oracles 0 debiles; trazabilidad 024 CUMPLE; legal/** intacto; 0 hallazgos). Ver claude/veredicto-oracle-bloqueB-024-2026-12-14.md
- 2026-12-14 [oracle] T3961 Bloque C 024 (HEAD f9eaad7): PASS CON CONDICIONES (tsc 0; 17 archivos 153/153; oracles 0 debiles; trazabilidad 024 CUMPLE; legal/contratos intactos; 0 [x]; 2 fallos preexistentes AccountPage/UsersPanel de Bloques A/B). Ver claude/veredicto-oracle-bloqueC-024-2026-12-14.md
- 2026-12-14 [oracle] T3981 Bloque D (#180) validado en Etapa 1: tsc OK, vitest 18 archivos/190 pass, oracles y traceability CUMPLE; PASS. Acta: claude/veredicto-oracle-bloqueD-024-2026-12-14.md
- 2026-12-14 [oracle] T3997 Bloque E (#190) HEAD e3127ba Etapa 1: tsc 0; vitest 11 archivos/115 pass; oracles 0 debiles; trazabilidad 024 CUMPLE; legal/contratos intactos; 0 [x]; PASS. Acta: claude/veredicto-oracle-bloqueE-024-2026-12-14.md
- 2026-12-14 [oracle] T4206 cierre 024: PASS CON CONDICIONES (tsc 0; oracles 0 debiles EXIT 0; trazabilidad 024 estricta EXIT 0; test:gate r3 EXIT=0, ramas 95.04 %; 1 MEDIA acta K/T4202/T4204, 2 BAJA). Acta: claude/veredicto-oracle-cierre-024-2026-12-14.md. Sin commit ni [x].
- 2026-12-15 [oracle] T4174 HKDF 9/9: PASS CON CONDICIONES (tsc 0; oracles 0 debiles; traza 024 CUMPLE 156/156; gate r2 acta EXIT=0, 14961 tests, 0 fallos, ramas 95.04%; 0 CRIT/ALTA/MEDIA, 2 BAJA, 2 INFO). Acta: claude/veredicto-oracle-T4174-2026-12-15.md. Sin commit ni [x].
