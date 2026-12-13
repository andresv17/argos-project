# Bitácora Incremental — The Architect (`/architect` — Arquitecto SDD)

> **Regla Write-Ahead Log:** Cada vez que `/architect` tome una decisión (`CC-*`), modifique `spec.md`, `plan.md`, `.specify/memory/constitution.md` o `contracts/**`, debe añadir una entrada fechada al final de este archivo antes de responder en el chat.

---

## `[2026-11-09 | Bootstrap Inicial desde Commit 329c392]`
- **Estado Normativo Vigente:**
  - `.specify/memory/constitution.md` v2.4.0 (`REVIEW` — §1–§6 intactos, §7 añadido para estructura Spec Kit).
  - `specs/001-pet-health-tracker/spec.md` v2.4.0 (Aprobada por Arquitecto con hash `2eef58a2fc8944fe`; 63 IDs normativos intactos).
  - `specs/001-pet-health-tracker/plan.md` v2.3.0 (`REVIEW`).
  - `specs/001-pet-health-tracker/tasks.md` v2.3.0 (`REVIEW`; líneas `T001..T016` con alias `TASK-100..TASK-115`).
  - `contracts/**`: 12 contratos formales intactos en la raíz del proyecto (96 IDs vigentes verificados por `scripts/verify-traceability.sh`).
- **Decisiones Recientes Registradas:**
  - Ratificadas las 6 decisiones de migración Spec Kit en `.specify/memory/speckit-migration-2026-11-09.md` (líneas 190–197).
  - Re-ubicado `spec-review.md` en `.specify/memory/audits/spec-review.md` como checklist de gobernanza ARGOS fuera de la carpeta de la feature.
- **Pendiente para `/architect`:**
  - Acompañar a `/oracle` y a **Neo** en el cierre formal de `spec-review.md` y `TASK-115` (`T016`).

## 2026-11-10 — Migración real a Spec Kit
- Contratos reubicados en la feature; scripts y tests actualizados; spec-system.md, README y CLAUDE.md con rutas nuevas.
- Historia no canónica preservada en .specify/memory/history-001-pet-health-tracker.md.
- Verificado: verify-traceability 96/96, verify-oracles OK, tsc limpio, vitest 580/580, src/generated idéntico.

## 2026-11-10 — Hallazgo 6 y backlog Feature 002 (checkpoint)
- Escrito `.specify/memory/audits/hallazgo-6-traduccion-errores.md`: diagnóstico, diseño solo en presentación (nuevo schema-messages.ts), archivos, REQ-UI-*, criterios. Decisiones para Neo: D1 (solo presentación vs cambio de contrato para 422 de servidor) y D2 (REQ-UI-005 dice "mensajes del catálogo").
- Escrito `.specify/memory/backlog-feature-002.md` con hallazgos 2, 5 y 7 y preguntas abiertas. No se creó specs/002-*.
- Sin cambios en specs/**, contracts/**, src/**, tests/**, tasks.md. Sin commit.

## 2026-11-10 — Fase 2: análisis v2.1 contra 001 (checkpoint)
- Escrito `.specify/memory/audits/fase-2-analisis-v21.md`: A (24 filas de brecha + 19 pantallas + 10 incoherencias internas de la v2.1), B (timeout de sesión, especies, cuenta/perfil, hogares), C (Ruta 1 enmienda vs Ruta 2 Feature 002), D (hoja de ruta F0..F8, marcas Nivel 2).
- Recomendación: Ruta 2 (Feature 002 tras cerrar 001), implementación por rebanadas; SSO, recuperación por correo y adjuntos PDF diferidos. Pendiente decisión Nivel 2 de Neo.
- Numeración de hallazgos inconsistente entre la orden de Fase 2 y los archivos previos (nota en el documento). Sin cambios en specs/**, contracts/**, src/**, tests/**, tasks.md. Sin commit ni push.

## 2026-11-10 — Hoja de ruta Feature 002 (checkpoint)
- Escrito `.specify/memory/audits/hoja-de-ruta-feature-002.md`: A decisiones de Neo con impacto en contratos/RBAC, B fases F0–F8 con [N2], C tabla de sustitución de pruebas 001→002, D seis rebanadas con criterio verificable, E fuera de alcance (003), F correcciones previas en la 001, G pendientes (6-A/6-B sin confirmar).
- Sin cambios en specs/**, contracts/**, src/**, tests/**, tasks.md, constitución. Sin commit ni push. `specs/002-*` requiere autorización aparte (F3).

## 2026-11-10 — Hallazgo 6-A: alta de T058 en tasks.md (checkpoint)
- Decisión de Neo (opción A de REQ-UI-005, confirmada dos veces): traducir errores de esquema solo en presentación; el código ERR-SCHEMA-VALIDATION-FAILED no cambia; spec 001 sin enmienda.
- Se añade T058 (`[ ]`) al final de la Fase 9 de `tasks.md` y se cita en Dependencies. Sin tocar contratos, src, tests, constitución, spec ni package.json. Sin commit ni push.

## 2026-11-10 — F3: rama 002-plataforma-v21 y spec.md DRAFT (checkpoint previo)
- Autorizado por Neo (N2): crear la rama `002-plataforma-v21` desde `001-pet-health-tracker` (3ae0847) y `specs/002-plataforma-v21/{spec.md,contracts/README.md}`. Decisiones 1A-7B aplicadas; `supersedesId` se decide: calculado, no persistido (coherente con C-16).
- Sin commit ni push; sin tocar 001, src, tests, tasks.md ni constitución.

## 2026-11-10 — F3 entregada: spec.md DRAFT (checkpoint)
- Rama `002-plataforma-v21` creada. `specs/002-plataforma-v21/spec.md` (DRAFT, 8 historias, requisitos REQ/INV/STATE, SC-001..015) y `contracts/README.md`. `supersedesId`: calculado, no persistido (C-16).
- Sin commit ni push; 001, src, tests, tasks.md y constitución intactos. Siguiente: revisión de Neo y `/mouse` (F5).

## `[2026-11-10 | F5-fix Cambios de la auditoría de Mouse que no dependen de Neo]`
- Checkpoint: aplico a `specs/002-plataforma-v21/spec.md` los cambios 7-10, 12-17 y la poda del 6 (decisión del arquitecto). Solo spec (DRAFT).
- Dejo `[PENDIENTE N-x]` en 1, 2, 3, 5, 6/11 (hash con sal): dependen de Neo. Sin commit, sin push; 001, src, tests y constitución intactos.
- Hecho: cambios 7-10,12-17 y poda aplicados en spec.md; marcados [PENDIENTE N-1..N-5]. Esperando respuestas de Neo y repetir F5.

## `[2026-11-10 | Architect aplica N-1..N-5 y prepara borrador de enmienda]`
- Checkpoint: aplico en spec 002 las decisiones de Neo (N-1 A HMAC, N-2 A token efimero, N-3 A enmienda, N-4 B, N-5 A) y cierro hallazgos Mouse 1, 2, 3, 5 y H-F5-02.
- Escribo borrador `.specify/memory/audits/enmienda-constitucion-002-borrador.md` (no toca constitution.md). Spec sigue DRAFT; sin commit ni push.
- 2026-11-10 architect: spec 002 sin `[PENDIENTE]` (N-1..N-5 aplicados; token 10 min, ARGOS_AUDIT_HMAC_SECRET provisional). Borrador de enmienda 3.1.0 MINOR escrito; constitution.md intacta. Sin commit ni push.

## `[2026-11-10 | Architect cierra huecos de reauditoria Mouse: N-B, N-C, N-A, H-F5-05, N-E]`
- Checkpoint: voy a (1) anadir el parrafo Sistema (roles 002) a la enmienda, (2) corregir la cita de versionado (MINOR = "nuevos"), (3) fijar en REQ-AUD-001 entityId de ACCOUNT_DELETE, filas por mutacion compuesta y enums, (4) corregir citas de orden en REQ-PET2-002 y REQ-HOUSE2-004.
- Solo toco spec.md de la 002 y el borrador de enmienda. Spec sigue DRAFT; sin commit ni push.

## `[2026-11-10 | Architect aplica aprobación de Neo: spec APPROVED + constitución 3.1.0]`
- Checkpoint: voy a (1) pasar Status de la spec 002 a APPROVED, (2) aplicar la enmienda 3.1.0 a constitution.md (Sistema, Autenticación, Principio IV, Sync Impact Report, línea de versión), (3) revisar spec-system.md y plantillas por valores antiguos.
- No toco specs/001-*, src/, tests/, tasks.md. Sin commit ni push; nada COMPLETED.
- Cierre: spec APPROVED, constitución 3.1.0 aplicada (hallazgo: la cabecera no debe contener la frase literal del marcador de IDs retirados; el script toma la primera línea que la contenga). Trazabilidad CUMPLE, tsc OK.

## `[2026-11-10 | Architect F4 | Inicio: plan y contratos de la Feature 002]`
- Checkpoint: leídos spec APPROVED, constitución 3.1.0, insumos de Maggie/Trinity/Rama y decisiones de Neo (M1, T1-T8, R1-R7). Voy a redactar plan.md, data-model.md, quickstart.md y contracts/{schemas,openapi,state-machines,errors} en specs/002-plataforma-v21/.
- Alcance: solo documentación y contratos. No toco specs/001-*, src/, tests/, tasks.md, constitución ni insumos. Sin commit ni push; nada COMPLETED.

## `[2026-11-10 | Architect F4 | Cierre: plan y contratos de la Feature 002 redactados]`
- Entregados en specs/002-plataforma-v21/: plan.md (17 ADR-002-NN, check de constitución), data-model.md, quickstart.md, contracts/README.md, 6 esquemas JSON, OpenAPI 3.0.0 (40 operaciones), 5 máquinas de estado, catálogo de 35 errores. Esquemas verificados con Ajv estricto; OpenAPI sin $ref rotos ni códigos de error desconocidos.
- Pendientes de Neo: autorizar scripts de compilación hacia la 002 (Nivel 2); aprobar IDs sin equivalente en la spec (STATE-ACCOUNT-DELETE-001, ERR-PET-MICROCHIP-DUPLICATE, ERR-RATE-LIMITED); retiro de ERR-AUTH-USER-NOT-FOUND y ERR-HOUSE-MEMBER-ALREADY-EXISTS.
- Sin commit ni push; nada COMPLETED; contratos en REVIEW; no se tocó 001, src/, tests/, constitución ni insumos.

## `[2026-11-10 | Architect F4-fix | Inicio]`
- Corrige hallazgos F4-A1..A3, M1..M4, B1..B5 de /mouse (autorizado por Neo vía Morpheus). Contratos siguen en REVIEW.
- Solo specs/002-plataforma-v21/ (más L380 de spec.md). F4-M5 y 3 IDs quedan pendientes de Neo.
- Sin commit ni push; nada COMPLETED.

## `[2026-11-10 | Architect F4-fix | Cierre]`
- Aplicados F4-A1..A3, M1..M4, B1..B5 en specs/002-plataforma-v21/ (esquemas identity, audit, medical-records; máquinas de eliminación y alerta; catálogo; OpenAPI; plan; data-model; spec L380). A3: reasignar al nuevo dueño en transferencia y seudonimizar en B8. M3: HMAC de petId:householdId. M4: SUPERSEDED, a validar por Maggie.
- Verificación: 6 esquemas Ajv 2020 strict OK, 5 máquinas y catálogo parsean, OpenAPI 345 $ref y 0 rotos.
- Pendiente de Neo: F4-M5 (POST de exportación, X-Argos-Import-Confirm, fileDigest) y 3 IDs. Sin commit ni push; contratos en REVIEW; nada COMPLETED.

## `[2026-11-10 | Architect F6 | Inicio: tasks.md de la 002 y borrador del Principio III]`
- Checkpoint: leídos spec APPROVED, plan, data-model, quickstart, contratos, hoja de ruta (F8 y sección C) y tasks.md de la 001 (formato). Voy a crear specs/002-plataforma-v21/tasks.md, checklists/sustitucion-pruebas-001.md y .specify/memory/audits/enmienda-principio-iii-002-borrador.md.
- Alcance: solo documentos nuevos. No toco specs/001-*, src/, tests/, constitución ni artefactos de F4. Sin commit ni push; todas las tareas nacen [ ].

## `[2026-11-10 | Architect F6 | Cierre de tasks.md y sustitución]`
- Creados specs/002-plataforma-v21/tasks.md (110 tareas T201-T310, fases 1-8) y checklists/sustitucion-pruebas-001.md (22 filas de sustitución + 24 IDs reemplazados). Todo [ ]; nada COMPLETED.
- Cobertura de IDs de spec.md (117): 93 vigentes con tarea; los 24 restantes son IDs de la 001 reemplazados, cubiertos por la tabla.
- Falta la tarea B (borrador del Principio III). Sin commit ni push.

## `[2026-11-10 | Architect F6 | Cierre total: tasks.md + sustitución + borrador Principio III]`
- Creado .specify/memory/audits/enmienda-principio-iii-002-borrador.md (3.1.0 -> 3.2.0 MINOR, pendiente de firma Nivel 2 de Neo). Constitución intacta.
- tasks.md: 110 tareas (F1 6, F2 19, F3 10, F4 17, F5 18, F6 12, F7 14, F8 14). Tabla de sustitución: 22 filas, 0 pruebas borradas.
- Sin commit ni push; nada COMPLETED; no se ejecutaron compile-contracts ni codegen.

## `[2026-11-10 | Architect F6-fix | INICIO correcciones tasks.md (auditoría Mouse)]`
- Aplicando 7 correcciones autorizadas por Neo a specs/002-plataforma-v21/tasks.md.
- Solo ese archivo; sin renumerar, sin commit ni push, nada COMPLETED.
- Firma de enmienda III: nueva T204a [N2].

## `[2026-11-10 | Architect F6-fix | FIN]`
- tasks.md corregido (7 puntos): decisiones cerradas, firma T204a [N2], marcas [N2], refs T265/T276, [P] quitado en T223/T251/T289-T292, T293 movida antes de T289.
- Sin commit/push; todo sigue [ ]; sin scripts ejecutados.

## `[2026-11-10 | Architect F7-doc-fix | INICIO]`
- Tres correcciones documentales por hallazgo de Keymaker: T220 (IDs retirados), T202 (12 a 13 contratos), README contratos 002 (palabras registradas).
- Solo se editan tasks.md y contracts/README.md de la 002; sin commit/push; todo sigue [ ].

## `[2026-11-10 | Architect F7-doc-fix | FIN]`
- T220: sin IDs retirados en la línea de trazabilidad (quedan REQ-HOUSE2-001, INV-HOUSE-003, ERR-RATE-LIMITED, ERR-HOUSE-INVITATION-NOT-FOUND); T202: 13 contratos; README: $anchor registrado en la lista.
- Sin commit/push; todo [ ]. Siguiente: /oracle revalida compuerta de T220.

## `[2026-11-11 | Architect T207-fixtures | INICIO]`
- Despachado por Morpheus (decisión Neo): fixtures NATIVOS 002 en specs/002-plataforma-v21/contracts/examples/ (canonical-fixtures.json + README.md).
- Fuentes: contratos 002 y spec aprobada; fixtures 001 solo como referencia de formato. Verificación con script en scratchpad contra src/generated/schemas/validators.mjs.
- Sin editar src/, tests/, scripts/, contratos ni tasks.md; sin commit/push.

## `[2026-11-11 | Architect T207-fixtures | FIN]`
- Entregados canonical-fixtures.json (v1.0.0, REVIEW) y README en specs/002-plataforma-v21/contracts/examples/; 226 casos válidos y 181 inválidos; verificación contra validators.mjs: 0 fallas, 10 casos bloqueados.
- Discrepancia D-F8-01: pet.schema SpeciesOther (allOf type string + null) rechaza speciesOther nulo; PetProfile/BackupPetProfileV3 de las 7 especies no OTHER no pueden validar. Contrato sin tocar; escala a Morpheus.
- Sin commit/push; todo [ ].

## `[2026-11-11 | Architect D-F8-01 PATCH | INICIO]`
- Corrección de SpeciesOther en specs/002-plataforma-v21/contracts/schemas/pet.schema.json (oneOf null | texto 1-60), autorizada por Neo.
- Solo ese archivo; sin recompilar, sin commit.

## `[2026-11-11 | Architect D-F8-01 PATCH | FIN]`
- SpeciesOther reescrito (pet.schema.json líneas 52-69): oneOf [null | string 1-60 trimmed]; x-sdd-error conservado. Regla OTHER ya aplicada por if/then/else en PetProfile, CreatePetInput y BackupPetProfileV3.
- Verificación Ajv 2020 strict+strictTypes: 5 comprobaciones OK en PetProfile y BackupPetProfileV3. Sin recompilar, sin commit.

## `[2026-11-11 | Architect T219 texto | INICIO]`
- Contrato OpenAPI 3.0.0 (/account/deletion) y account.routes.ts (POST /api/account/deletion) confirmados; tasks.md T219 dice `DELETE /users/me`.
- Se corregira solo la ruta en la linea de T219; estado `[ ]` y demas palabras intactos. Sin commit.

## `[2026-11-11 | Architect T219 texto | FIN]`
- tasks.md linea 82: `DELETE /users/me` -> `POST /api/account/deletion` (servers base /api + path /account/deletion). Estado `[ ]` intacto.
- Solo ese archivo editado; sin commit.
## `[2026-11-11 | Architect fila 33 sustitucion-pruebas-001 | INICIO]`
- Oracle: la redaccion de la fila 33 sugiere que DRAGON es una especie equivalente y omite `?species=BIR` -> `?species=DRA`.
- Se reescribe solo la columna de cambio de la fila 33; sin commit.
## `[2026-11-11 | Architect Hoja de ruta: filas tabla C, diferimiento D-10, 32→44 | CIERRE]`
- Tabla C: añadidas filas `tests/unit/use-cases.households.spec.ts` (verificado en disco: ADMIN/CAREGIVER/READER, `roleOnJoin`; residuo `role: 'MEMBER'` línea 78) y `tests/integration/persistence/roles-migration.spec.ts` (nuevo, sin seguimiento en git; complementa, no sustituye).
- Nota D-10 añadida bajo la tabla C (diferimiento de `tests/unit/presentation/` a T284, verificado `presentation-fixtures.ts:5`). Corrección 32→44 en la fila de `permissions-matrix` (SC-008: 11 filas × 4 roles). Pendiente: filas A.4 y D.3(a) siguen diciendo 32.
- Solo se editó `.specify/memory/audits/hoja-de-ruta-feature-002.md`; sin commit, sin push, sin marcar tareas.
- 2026-11-11 Architect (T236, doc-only): corrección 32→44 celdas en .specify/memory/audits/hoja-de-ruta-feature-002.md, líneas 18 y 96. Cifra verificada en spec.md: REQ-RBAC-001 tiene 11 filas de acción × 4 roles = 44 (SC-008). Sin commit, sin push, sin tocar contratos/specs/src/tests/tasks.md.

### 2026-11-14 — Architect: inventario funcional para rediseño UI (architecture_spec.md)
- Generado `architecture_spec.md` en la raíz (4 secciones pedidas por Neo). Solo lectura de src/, contratos y tests; sin cambios de código.
- Brechas verificadas (sec. 4.3): B-1 invitación imposible (falta roleOnJoin en UI; 422 verificado en vivo), B-3 formularios de registros solo con editPetBasics (CAREGIVER no los ve), B-4 species vs filter, B-5 T284 (2 de 8 especies), B-7 sin manejo de 401, B-10 dos textos E2E desfasados y selector INVITED obsoleto, B-11 15 pruebas por fixtures 001, B-12 playwright sin ARGOS_AUDIT_HMAC_SECRET.
- No ejecutado: E2E de Playwright.

### 2026-11-14 — Architect: enmienda de redacción REQ-UI2-001 y T287 (decisión de Neo H-BP2-12)
- Decisión soberana de Neo: "Perfil" (/cuenta) como cuarto enlace directo en `<nav aria-label="Principal">`; sin menú del avatar; sin barra inferior móvil (WCAG 2.4.3).
- Editados solo `specs/002-plataforma-v21/spec.md` (REQ-UI2-001) y `tasks.md` (T287). IDs, requisitos funcionales y contratos intactos; sin estados COMPLETED/APPROVED/LOCKED tocados.

### 2026-11-14 — Architect: armonización de T288 con Opción A (orden de Neo, Nivel 2)
- Orden de Neo: el riel de mascotas en `/` es flex con scroll (listbox/option), no grilla de 1, 2 o 3 columnas.
- Editada solo la línea T288 de `specs/002-plataforma-v21/tasks.md`: reemplazado el fragmento de grilla por riel flex con scroll, flechas, Home, End, Enter, Espacio y desbordamiento a 320/768/1024/1280 px. ID, casilla y REQ intactos.
- Sin estados COMPLETED/APPROVED/LOCKED; sin commits; spec, constitución, contratos, src/ y tests/ intactos.

### 2026-11-14 — Architect: armonización de spec.md con navegación de cuatro enlaces (H-V22-4)
- Editadas 3 referencias en `specs/002-plataforma-v21/spec.md`: US8 escenarios 1 y 2 (L154-155) y nota de consistencia clase b (L361). Eliminadas las menciones a menú del avatar y barra inferior; alineadas con REQ-UI2-001 enmendado.
- IDs, requisitos y escenarios ajenos intactos. Sin COMPLETED/APPROVED/LOCKED; sin commits; sin tocar constitución, contratos, src/, tests/ ni §4.5 del blueprint.

### 2026-11-14 — Architect: Enmienda D-N1 opción A, decisión de Neo (2026-11-14) en architecture_spec.md §3.6 y §3.7
- §3.6 (L277, L289-290): la UI consume `POST /backup/import/preview` y muestra `sourceSchemaVersion`, `counts`, `collisions`, `affectedSharedPets` (`fileDigest` interno); barra de fases Validando, Previsualizando, Aplicando, Terminada (COMPLETED), Revertida (ROLLED_BACK) como resumen de STATE-BACKUP-001. Campos verificados contra `ImportPreviewResult` en backup-envelope.schema.json (coinciden).
- §3.7: retirado "Respaldo: vista previa de importación". Solo se editó architecture_spec.md. Sin COMPLETED/APPROVED/LOCKED; sin commits.

### 2026-11-14 — Architect: análisis T304 (solo lectura)
- Leída la tabla `specs/002-plataforma-v21/checklists/sustitucion-pruebas-001.md` (34 filas, sin columna de estado) y clasificadas las 27 pruebas rojas: a=25 (listadas, sustitución incompleta), b=2 (scrypt `verify` sin tope de N; `audit-pseudonym` contra la lista negra del secreto de fixtures), c=0.
- Causa de H-T303-2: `generated-contracts.spec.ts` y `canonical-fixtures.spec.ts` leen catálogo y fixtures de `specs/001` mientras `src/generated/` se compila desde la 002 (T207 cambió el defecto). Corrección mínima: rutas a `specs/002` y fixtures 001 solo vía `upgradePet` en casos legado.
- Propuesta (PENDIENTE DE FIRMA DE NEO): columna «Estado», regla 6, filas 35 y 36. No se escribió en la tabla. Hallazgos H-T304-1..4 en `claude/analisis-t304-pruebas-001.md`. Sin cambios en specs, contratos, src ni tests; sin commits.

### 2026-11-14 — Architect: decisiones de Neo sobre T304 ejecutadas (sin commit)
- `sustitucion-pruebas-001.md`: columna «Estado» (34 filas en `pendiente`; ninguna verificada como sustituida y en verde: la compuerta T296 tiene 27 rojas repartidas y T304 no se ha corrido), Regla 6 con el texto firmado, fila 35 (generated-contracts/canonical-fixtures leen `specs/002`; fixtures 001 solo legado con `upgradePet`) y fila 36 (codegen-drift: `--feature 002` por defecto tras T207, regresión `--feature 001` conservada).
- `tasks.md`: tarea nueva T311 `[ ]` (ruta Fastify `DELETE /households/:householdId/invitations/:invitationId`, `cancelInvitation`, REQ-HOUSE2-002, STATE-HOUSE-MEMBERSHIP-001, 40 operaciones servidas); subsección nueva «Ruta pendiente de la rebanada 3» en Fase 8, antes de «Mutación, regresión y compuerta final». Nota: `tasks.md` L19 cita «T311» como compuerta final (referencia obsoleta, la final es T309); no se tocó.
- `verify-traceability.sh --feature 002`: 118/118, CUMPLE. Sin tocar src/, tests/, contratos.

### 2026-11-14 — Architect: Estado de sustitucion-pruebas-001.md tras el grupo (a) de Keymaker (sin commit)
- Verificado en disco que los archivos de las filas 3, 17, 19, 21, 26, 27, 30, 31, 32, 33, 35, 36 existen y contienen la prueba de la 002 (IDs `*2-*`, `FELINE/CANINE/DRAGON`, `upgradePet`, `specs/002`, `lastActivityAt`, `permissions`). El verde lo aporta el informe de Keymaker (1792 pruebas), no lo reejecuté.
- Esas 12 filas pasan a `sustituida` (regla 6); filas 19 y 21 con nota de huecos de interfaz Caso A (T284/T238) bajo la tabla. Quedan 24 en `pendiente`. No se marcó ninguna tarea; sin tocar otros archivos.

### 2026-11-14 — Architect: filas 4 y 22 de sustitucion-pruebas-001.md a `sustituida` (opcion A de Neo, sin commit)
- Los 4 archivos citados existen en disco. Fila 4: backup-migration.spec.ts tiene 9 coincidencias CANINE/FELINE/2.0.0/3.0.0; sqlite-backup-import.spec.ts tiene 4 pruebas de importacion pero 0 coincidencias con esos terminos. Fila 22: verify-gates.spec.ts tiene 45 coincidencias de rutas 002/multi; layer-dependencies.spec.ts tiene INV-ARCH-004 pero 0 coincidencias multi-feature.
- Se marcaron por decision explicita de Neo (aceptar pruebas en sus archivos reales). Quedan 22 en `pendiente`. No se toco otra fila, tasks.md, src/ ni contratos.

### 2026-11-14 — Architect: T304, 21 de las 22 filas pendientes pasan a `sustituida` (sin commit)
- Verificado con grep en disco (no solo por el mapeo de Keymaker) que los archivos de las filas 1, 2, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 23, 24, 25, 28, 29, 34 existen y contienen la prueba de la 002 (IDs `*2-*`, `ADMIN/CAREGIVER/READER`, `lastActivityAt`, `EXPORT_*/INVITE_*`, `upgradePet`, `multipleOfPrecision`, `NOT_YET_SERVED`, 14 archivos nuevos de la fila 23). El verde lo aporta Keymaker (E1 663/663, E2 192/192) y el Oracle (1792/1792); no reejecuté.
- Fila 20 queda `pendiente` (wcag.spec.ts inestable, Keymaker corrige). Solo se edita la columna Estado de `sustitucion-pruebas-001.md`; sin tocar tasks.md, src/, tests/ ni contratos.

### 2026-11-14 — Architect: fila 20 de sustitucion-pruebas-001.md se queda `pendiente` (sin commit)
- grep en disco: wcag.spec.ts SI tiene los 4 anchos (L147-L151 «320, 768, 1024 y 1280 px», L159, L166, L173, L197 `/cuenta`). nine-vectors-four-roles.security.spec.ts SI tiene `describe('V9 XSS almacenado por rol')` (L252) con `ROLES` x4.
- NO confirmado: wcag.spec.ts tiene 0 coincidencias de recargar/reload/autenticado/household-counter. Solo existe `reload()` en tests/e2e/visual/household-counter.spec.ts L67 (refresca contadores del CAREGIVER expulsado), no un escenario «recargar sigue autenticado». Ninguna prueba e2e afirma sesion viva tras recargar.
- Decision: fila 20 sigue `pendiente`; no se edito la tabla, tasks.md, src/ ni tests/.

### 2026-11-14 — Architect: fila 20 de sustitucion-pruebas-001.md pasa a `sustituida` (sin commit)
- grep en disco: rebanada6-recorridos.spec.ts L120 contiene la prueba «recargar con page.reload() mantiene la sesión» (`page.reload()` L127, `GET /auth/me` L134 con [200, null, username], cookie `argos_session` igual L136).
- Siguen confirmados: nine-vectors-four-roles.security.spec.ts L252 (V9 por cuatro roles) y tests/e2e/accessibility/wcag.spec.ts (cuatro anchos, L147-L151). El verde (3/3 aislado, 8/8) lo aporta Keymaker; no reejecuté.
- Solo se edita la columna Estado de la fila 20; sin tocar tasks.md, src/, tests/ ni commit.

### 2026-11-14 — Architect: T307, revisión a mano del mapa SC-001..SC-017 del quickstart §4 (sin commit)
- grep en tests/ por ID `SC-0NN` y por título: 16 de 17 SC tienen al menos un título `it/test` que los cita (incluye SC-007 y SC-008, SC-009 y SC-006).
- Hallazgo: el mapa §4 NO lista SC-002 ni SC-007 como filas propias. SC-007 sí tiene prueba (rebanada6-recorridos.spec.ts L63). SC-002 (100 % de IDs con implementación y prueba) no la cita ninguna prueba en tests/; lo cubre la compuerta `scripts/verify-traceability.sh` (T306), que verify-gates.spec.ts prueba solo como herramienta.
- Resultado en `.specify/memory/audits/mapa-sc-002.md`. Sin tocar tasks.md, src/, tests/ ni contratos.

### 2026-11-14 — Architect: mapa-sc-002.md, SC-002 pasa a aceptado por Neo (sin commit)
- Instrucción de Morpheus con decisión de Neo (Logos, iteración 70): SC-002 queda cubierto por T306 (118/118 IDs, pureza 0) + T305 (0 débiles) + suite verde.
- Se editan SOLO L8 (fila SC-002) y L30 (nota SC-002) de `.specify/memory/audits/mapa-sc-002.md`; la reserva «sin prueba propia en tests/» se mantiene visible.
- Sin tocar tasks.md, src/, tests/, contratos ni commit.
- 2026-11-14 Architect: mapa-sc-002.md L27 ajustada a «SIN PRUEBA PROPIA: 0» por aprobación de Morpheus; solo esa línea, sin commit.

### 2026-11-15 — Architect: especificación SDD de la Fase 3 (feature 003 Cloud GCP) en `specs/003-cloud-gcp/` (DRAFT, sin commit)
- Lectura previa: SKILL, bus, entorno, handover Morpheus, constitución, 002, `app-config.ts`, `server.ts`, UoW/migraciones SQLite, Mirror (terraform y workflows, solo lectura). Free Tier de GCP y Neon verificados por WebFetch el 2026-11-15 (cifras en `research.md §1-2`); Cloud Scheduler y Cloud Run Tier 1 NO se pudieron leer completos (marcados supuesto, tarea T402).
- Decisiones de diseño: ADR-003-01..12 en `plan.md` (candado global `pg_advisory_xact_lock` para igualar `BEGIN IMMEDIATE`; migraciones fuera de la app con URL directa; mantenimiento por Cloud Scheduler porque el `setInterval` no corre con escala a cero; BigQuery diferido; estado Terraform propio).
- Hallazgos H-03-01..09: sin Dockerfile/healthz/estáticos; `HOST` solo 127.0.0.1; borrado físico (ADR-002-13) más débil en Postgres+PITR 6 h (R-02); Scheduler: Mirror ya usa 2 de 3 jobs gratis.
- Entregado: spec.md (REQ/NFR/SC + D-01..D-16), plan.md, research.md, data-model.md, quickstart.md, tasks.md (T401..T465, todas `[ ]`), contracts/README.md. `.specify/feature.json` NO modificado (el flujo manual no lo exige). Sin tocar src/, tests/, Dockerfiles, workflows ni terraform; sin gcloud/terraform.

## 2026-11-15 — Feature 003: aplicación de D-01..D-16 resueltas por Neo
- Purga de Grafana/BigQuery en `specs/003-cloud-gcp/`: retirados US6, REQ-IAC-011 (número conservado, sin renumerar), ADR-003-12 (marcado retirado), `grafana_ro`, `bigquery.tf`, research §6 (ahora observabilidad nativa en Cloud Logging) y Phase 9 (T463..T465). `grep -ic` = 0 en todo salvo 1 línea en `spec.md` («Fuera de alcance: Grafana y BigQuery (decisión de Neo)»).
- `spec.md` DECISIONES: D-01..D-16 registradas «RESUELTA por Neo (2026-11-15)»; D-05 sin `GCP_SA_KEY` (REQ-CICD-006 ajustado). tasks.md: 62 tareas T401..T462, 0 en `[x]`, mapa 1:1 sin huérfanos (T403, T406, T462 añadidas al mapa; T407 anotada como compuerta transversal).
- Redactado `.specify/memory/audits/enmienda-constitucion-003-borrador.md` (MINOR 3.3.0, `DRAFT`, pendiente de firma de Neo); `constitution.md` intacta. Nada `APPROVED`/`LOCKED`; sin commit ni push.

## 2026-11-15 — Architect: respuesta a los 10 hallazgos ALTOS de /lock sobre la 003 (sin commit)
- Resueltos en spec/plan/tasks los técnicos H-LOCK-001, 003, 004, 005, 006, 007, 009, 010: REQ-PG-012..015, REQ-IAC-012..013, REQ-CICD-009..010, REQ-SEC-008, NFR-CLD-013, SC-CLD-013..020, ADR-003-13..17 y Phase 9 (T463..T476); ajustes en REQ-CLD-002/004/006, REQ-PG-004/006/011, REQ-IAC-005/007/010, T402, T415, T420, T421, T425, T429, T438, T440, T446, T448, T452, T455, T457, T462.
- D-17 (H-LOCK-002) y D-18 (H-LOCK-008) dejadas en `spec.md` como «PENDIENTE — Neo» con recomendación (A+B con alerta semanal de CU-h; separar cuenta de plan); T474 las recoge. D-06 reevaluación marcada para /rama (T452).
- Verificación por script: 86 IDs REQ/NFR/SC con mapa 1:1 (0 huérfanos, 0 IDs desconocidos), 76 tareas T401..T476 todas `[ ]`, sin ciclos de dependencia. Sin tocar src/, tests/, terraform/, workflows, constitución ni el informe de /lock.

## 2026-11-15 — Architect: recortes de /mifune aplicados a la 003 (sin commit)
- Aplicados H-MIF-001..005, 010..014 y 016 en spec/plan/tasks/research de `specs/003-cloud-gcp/`: sin job `compat` (retirados REQ-CICD-010, NFR-CLD-013; T468 condicionada), T469+T470+T476 fusionadas en T469, runbook de rotación a un párrafo, Terraform plano, sin puerto OIDC, sin `objectAdmin`, vacuum semanal, `code-quality` solo hadolint/actionlint, una política `keep` de AR, ADR fusionados y retirados (ADR-003-07/10/12, NFR-CLD-003 fundido en NFR-CLD-001). H-MIF-016: T477 verifica el pooler de Neon; `idle_in_transaction_session_timeout` se conserva.
- No aplicados: D-19 (H-MIF-007), D-20 (H-MIF-008) y D-21 (H-MIF-015, recorte rechazado: Neo pidió `auto-pr.yml`) quedan PENDIENTE — Neo en spec.md; H-MIF-006 y H-MIF-009 anotados bajo D-17 y D-18.
- Verificación por script: 83 IDs REQ/NFR/SC (antes 86 mapeados) con mapa 1:1 sin huérfanos; 75 tareas (antes 76; T470 y T476 retiradas, T477 nueva), 0 `[x]`, sin ciclos. Sin tocar src/, tests/, terraform/, workflows, constitución ni gate-mifune-003.md.

## 2026-11-15 — Architect: correcciones de /rama aplicadas a la 003 (sin commit)
- Aplicados H-RAMA-001, 002, 003, 004, 006, 007/008 (dump por pipe), 009, 010 y anotados 012..014: ventana `max(PITR 6 h, VACUUM <= 7 d, dumps 7 d)` en REQ-PG-011/ADR-003-09, `workflow_dispatch` de VACUUM (FULL solo en disparo manual con `lock_timeout`), soft delete 0 s, serializadores sin PII, plan+apply en el mismo trabajo, REQ-PG-016/SC-CLD-021/T478, matriz en `data-model.md §6`, `research.md §8`.
- Pendiente Neo: D-22 (C1..C6), D-23 (alcance SQLite→Postgres; redacción A solo como propuesta marcada), D-24 (RPO <= 7 d, RTO <= 2 h). D-17..D-21 y H-RAMA-005/007/011/013 sin cambio. Soft delete de GCS verificado por WebFetch; retención de `_Default`/`_Required` sigue `[verificar]`.
- Script 1:1: 85 IDs REQ/NFR/SC mapeados (antes 83), 0 huérfanos; 76 tareas (antes 75; T478 nueva), 0 `[x]`, sin ciclos. Sin tocar src/, tests/, terraform/, workflows, constitución ni gate-rama-003.md.

## 2026-11-15 — Architect: correcciones de /merovingian aplicadas a la 003 (sin commit)
- Aplicados H-MERO-003 (salida a `src/generated/ops/`, `git diff --stat src/generated/api` vacío, `test:gate` 002+003 en secuencia), 004 y 013 (REQ-CLD-009, SC-CLD-022, T479, sin `@fastify/helmet`), 005/014/015/016 (notas en `research.md §9`, textos obsoletos corregidos), 006 (carga dinámica, `better-sqlite3` fuera de la imagen), 007/008/009 (REQ-CICD-011, SC-CLD-023: SHA, binarios con sha256, permissions por trabajo, digest de imagen, `npm audit --omit=dev`, gate sin id-token; `gitleaks-action` no se usa), 017 y 018.
- Pendiente Neo: D-25 (proveedor google/Terraform/lockfile; recomendación B), D-26 (HOST; relajar `app-config.spec.ts:59` es Nivel 3), D-27 (versiones exactas pg/@types/pg/@fastify/static/esbuild; tsx/concurrently en CI), D-28 (encargados y transferencia). T480 las recoge. Nota: «T116/T431» del informe se aplicaron a T445..T449 y T428/T431..T434 según la numeración de la 003.
- Script 1:1: 89 IDs REQ/NFR/SC (antes 85), 0 huérfanos; 78 tareas (antes 76: T479, T480 nuevas), 0 `[x]`, sin ciclos. Sin tocar src/, tests/, terraform/, workflows, constitución ni gate-merovingian-003.md.

## 2026-11-15 — Architect: D-17..D-28 ratificadas por Neo y frentes F1..F3 incorporados a la 003 (sin commit)
- Aplicadas D-17..D-28 con la respuesta literal en `specs/003-cloud-gcp/spec.md` (RESUELTA por Neo): caché 60 s en `/readyz` sin OIDC (REQ-CLD-004), REQ-CICD-012 (cuentas Terraform separadas), sin rama `pre-<sha>`/`NEON_API_KEY`, baseline `0001_baseline.sql` (REQ-PG-001, data-model §2, T419), ventana de 7 días (REQ-PG-011, ADR-003-09), D-23 (REQ-PG-007, US2 AC3, T430), NFR-CLD-014/015 (RPO 7 d, RTO 2 h), proveedor 7.46.2 + Terraform 1.17.2 + lockfile, HOST (D-26, Nivel 3 anotado), dependencias exactas (T404 autorizada), D-28 en «Supuestos».
- Frentes: REQ-CLD-010 (F1/F2, F2 fuera del Terraform y de Mirror), REQ-IAC-014 (F3, `count = 0` con `custom_domain = ""`), ADR-003-18, SC-CLD-024/025, T481..T483; guía de bootstrap en `quickstart.md §6` y `plan.md §6.3`. Domain mapping: Preview, gratuidad NO confirmada por la doc oficial (`research.md §7.1`).
- Riesgos residuales nuevos: R-12 (caché no impide mantener Neon despierto), R-13 (plan RO lee estado con secretos), R-14 (RPO 7 d sin margen con dumps de 7 d), R-15 (F2 depende de Mirror, F3 Preview).
- Script 1:1: 96 IDs REQ/NFR/SC (antes 89), 0 huérfanos; 81 tareas (antes 78), 0 `[x]`, sin ciclos. Nada APPROVED/LOCKED; sin tocar src/, tests/, terraform/, workflows, constitución ni audits.

## 2026-11-15 — Architect: R-14 (dumps 14 d), F3 opcional, APPROVED y enmienda 3.3.0 aplicada (sin commit)
- R-14: dumps de GCS 7 -> 14 d en spec (REQ-PG-011, REQ-PG-016, REQ-IAC-008, NFR-CLD-014, SC-CLD-008, D-22), plan (ADR-003-09, bucket), research (R-02, R-14 mitigado), data-model §6, quickstart §4.1, tasks (T441, T454). Ventana D-22 = max(PITR 6 h, VACUUM <= 7 d, dumps 14 d). RPO <= 7 d coherente: con 14 d hay >= 2 copias. REQ-SEC-006 no cambia (estado Terraform 30 d). T473 sin cambios (VACUUM sigue semanal).
- F3 OPCIONAL: REQ-IAC-014, T481, T482, SC-CLD-024; sigue condicional por TF_VAR_custom_domain (default "").
- APPROVED (nota de Neo, R1..R5 visibles en spec.md) en spec, plan, tasks, data-model, research, quickstart y contracts/README.md. Ninguna tarea [x].
- T403: constitution.md 3.3.0, Last Amended 2026-11-15, firma de Neo; borrador marcado APLICADA. Script 1:1: 96 IDs, 0 huérfanos, 81 tareas, 0 [x].

## 2026-11-18 — Architect: spec.md DRAFT de la feature 006 (escena del hogar pixel art, IA)
- Escrito `specs/006-escena-hogar-pixel-art/spec.md` (DRAFT) desde `claude/requerimiento-escena-hogar-pixel-art.md`: 22 REQ-ESC6, 13 INV-ESC6, 17 EDGE-ESC6, 34 SC-ESC6, 4 NFR-ESC6; escenarios A1..D19 todos citados.
- 15 decisiones pendientes de Neo (D6-01..D6-15: proveedor IA, N, cuota, ubicacion, imagen previa con cuota agotada, Fase 4->5, foto de referencia, cambios mixtos, hogar implicito, roles, orden N, costo, retencion, criolla, segundo plano en Cloud Run).
- Revisiones requeridas antes de plan: /rama (fotos a API de IA externa, PII) y /merovingian (API/SDK como dependencia externa). No decididas por el Architect. `.specify/feature.json` apuntado a 006. Sin plan, tasks ni contracts; nada APPROVED/LOCKED.

## 2026-11-18 — Architect: enmienda del spec.md 006 con dictámenes de /rama y /merovingian
- Editado `specs/006-escena-hogar-pixel-art/spec.md` (sigue DRAFT): REQ 22->31 (023..031), INV 13->17, EDGE 17->23, SC 34->50, D6 15->17 (D6-16, D6-17 nuevas), RR-06-05..09.
- C1..C11 de /rama incorporadas con tablas de trazabilidad (C1 REQ-023, C2 REQ-024, C3 REQ-025, C4 REQ-026, C5 REQ-027, C6 REQ-028, C7 REQ-029, C8 REQ-021/INV-016, C9 REQ-030, C10 INV-017, C11 RR). H-MERO-006-02 queda como riesgo RR-06-06 y D6-15, sin resolver. Recomendación C de /merovingian en REQ-031.
- Decisiones D6-01..D6-17 todas PENDIENTES de Neo con propuesta no normativa. Texto legal del aviso no escrito. Sin plan, tasks ni contracts; nada APPROVED/LOCKED. Siguiente: /mouse una vez.

## 2026-11-18 — Corrección post-/mouse de spec 006 (DRAFT)
- Aplicadas M6-A1 (SC-ESC6-051..053 para REQ-022, INV-009, INV-012), M6-M1 (A5 -> B5 en REQ-006, dos sitios, registrado), M6-M2 (IDs en cabeceras SC), M6-M3 (REQ-020 dependiente de D6-10; SC-049 condicional), M6-M4 (D6-02..09, 11, 14 marcadas PENDIENTE; propuesta A en D6-02).
- Bajos: M6-B1, M6-B2 (nota en Supuestos), M6-B3 (SC-ESC6-054/055). No corregidos: M6-B4, M6-B5. Conteo final: 31 REQ, 17 INV, 23 EDGE, 55 SC, 4 NFR, 17 D6, 9 RR. Sin APPROVED/LOCKED; D6-01..17 siguen pendientes de Neo.
- Verificado con grep: 0 REQ/INV sin SC/EDGE, 0 referencias colgantes, 0 A5 fuera del registro de corrección.

## 2026-11-18 — Architect: D6-01..D6-17 firmadas por Neo aplicadas; paquete de diseño 006 en DRAFT (sin commit)
- spec.md: decisiones firmadas como normativas (sección «Decisiones firmadas por Neo 2026-11-18»), sin PENDIENTE; nuevos REQ-ESC6-032 (escena sin hogar y migración), EDGE-ESC6-024, SC-ESC6-056..067, INT-06-04, RR-06-10; corregidos M6-B4 (sección REQ→SC) y M6-B5 (historias 5 y 6 en Given/When/Then). Conteo: 32 REQ, 17 INV, 24 EDGE, 67 SC, 4 NFR, 17 D6, 10 RR.
- Creados en specs/006-*/: aviso-consentimiento-borrador.md (BORRADOR, 6 elementos), research.md (Vertex con [verificar], sin red; Cloud Tasks vs Job), data-model.md, plan.md, contracts/ (scene-payload 1.0.0, scene, error-catalog con 7 ERR-SCENE-*, home-scene.machine, OpenAPI 3.4.0 con 13 operaciones). Enmienda en .specify/memory/audits/enmienda-006-principio-VI.md (borrador, NO aplicada). Sin tocar src/, tests/, terraform/, tasks.md.
- Hallazgos abiertos para Neo: H-ARCH-006-01 (sin códec: solo se eliminan metadatos del contenedor, no se redimensiona; brecha frente a C5), H-ARCH-006-02 (5 USD solo avisa; sin tope global), N=8 depende del límite de imágenes del modelo [verificar]. Nada APPROVED/LOCKED.

## 2026-11-18 — Architect: revisión de diseño 006 (Mifune, Trinity, Lock, Link, Merovingian) aplicada en DRAFT (sin commit)
- Aplicado en specs/006-*/{spec,plan,data-model}.md y contracts/ (OpenAPI, scene, scene-payload, machine, errors): estado derivado en lectura (H-MIF-01), imagen vigente en columnas de home_scenes (H-MIF-02), 13->9 variables (H-MIF-06), normalizador como función por lista blanca (H-MIF-07, H-TRI-03/09), worker con audiencia y correo exactos (H-TRI-01), intentos y 429 (H-TRI-02/08), clave de idempotencia con alcance (H-TRI-05), etiqueta v (H-TRI-06), claim/T2 (H-TRI-07, H-LCK-01..04), EDGE-025..033, ganchos de transferencia/importación y UnitOfWork (H-MERO-15/16/17/24).
- No aplicados: H-MIF-03 (a /oracle: puede contradecir EDGE-016), H-MIF-04/05 (contradicen REQ-015, SC-021, D6-08). Nivel 2 sin decidir: N2-01..N2-12 en spec.md (normalizador, tope global, formato de salida, moneda 22500 COP, enmiendas REQ-IAC-006/009, REQ-CLD-002, NFR-CLD-001, auditoría 004, claves, jose, scripts, PN-06, memoria 1Gi, Principio VI).
- Conteo: REQ 32->36, INV 17->19, EDGE 24->33, SC 67->96, RR 10->12, NFR 4, D6 17 firmadas. Sin compilar (compile-contracts.sh no incluye 006). Nada APPROVED/LOCKED/COMPLETED; sin tocar 001..005, constitución, terraform/, scripts/, .github/, src/, tests/ ni tasks.md.

## 2026-11-18 — Architect: correcciones del informe de Oracle 006 (OBS-1/3/4/5/6) en DRAFT (sin commit)
- data-model §2.5: hash de idempotencia ahora incluye `action` (alineado con REQ-ESC6-012/OpenAPI/scene.schema); spec D6-13 y N2-06(c): la foto del hogar cuenta en la cuota de 1 GiB (REQ-ARC-005); «D6-13 B con TTL» marcado como historial no normativo; data-model cita D6-16.
- scene-payload.schema.json: `type` añadido en then/else de allOf (object y array anidados); compila con Ajv2020 strict:true + strictTypes:true junto a scene.schema (common/pet de 004 cargados). EDGE-ESC6-016 y H-MIF-006-03 intactos (a Neo).

### 2026-11-18 — Architect: asentadas N2-01..N2-12 y EDGE-ESC6-016; tasks.md 006 (DRAFT, sin commit)
- spec.md: sección «Decisiones de Nivel 2 firmadas por Neo» (N2-01 B ahora/A antes del real, N2-02 A, N2-03 PNG/WebP, N2-04 22500 COP o 5 USD, N2-05 4 enmiendas de 003, N2-06 (a)-(d), N2-07 A, N2-08, N2-09 B, N2-10, N2-11, N2-12) y «Compuerta del driver real»; sin marcas de pendiente/propuesta. EDGE-016, REQ-012, SC-080 y H-MIF-006-03: solo se recuerda la última clave (24 h), intentos en `scene_attempts`.
- plan.md (§1.2, §1.3, §5.4, §6.4, §6.5, §7, ADR, §9, nueva §13), data-model.md (§2.5 T1 anula hash previo; M-3 ya no condicional; retención ratificada) y contratos (scene.schema, OpenAPI) coherentes; conteos intactos (36 REQ, 19 INV, 33 EDGE, 96 SC, 4 NFR).
- tasks.md: 85 tareas T601..T798, todas [ ], 8 fases en el orden pedido; 196/196 IDs (REQ/INV/EDGE/SC/NFR/STATE/ERR) con tarea. T798 [GOV] bloqueada por N2-10 (driver real y main). Sin tocar 001..005, terraform/ ni src/; sin commit.

## 2026-11-18 — Renumeración 006 T601..T798 → T801..T885 (OBS-1/OBS-2 de oracle-006-tasks)
- Mapeo ordinal fila a fila (85 tareas, mismo orden y dependencias) en tasks/plan/data-model/spec; refs a 004 (T501..T617, T612) conservadas con prefijo; prueba provisional t801-compuerta-006.spec.ts. Contratos sin IDs de tarea (sin cambios).
- OBS-2: T825 (antes T639) depende de T814 (antes T625) -> T833 (Fase 4); aclarado en tasks.md que la Fase 2 cierra tras T833. Verificado por script: 85 únicas, 0 huérfanas, 188/188 IDs propios cubiertos. Sin commit.

## 2026-11-18 — Ratificacion del puerto ScenePrivacyHooksPort (H-KEY-F2-1)
- 8 ganchos y firmas del fixture ratificados; plan.md §1.2 nueva subseccion «Puerto ScenePrivacyHooksPort» (misma transaccion, orden: retiro ANTES de mutar / creado DESPUES, eventos opacos, sin escena sin efecto, un evento por causa, sceneHooks? opcional). Cambios al fixture: now: string; onMemberRemoved no se acompana de onPetUnassigned por mascota. tasks.md T827 aclarada (alcance). Cobertura 7/7 casos de uso (T862..T867). Sin commit.

### 2026-11-18 architect T825 H-T825-1..3
Alineados 003 plan/research (1 GiB, 120 s, 14 APIs, 5 USD, aiplatform.user), 004 spec (cuota con household_photos) y listas 3.2.0 en 002/004/port. Solo texto.
Sin commit; pendiente re-firma /merovingian.

### 2026-11-18 architect Decisiones de Fase 5 (H-KEY-F5-1..4)
- F5-1: payload incremental incluye REMOVE (pets=[] solo FROM_SCRATCH/REGENERATE sin mascotas); SC-ESC6-010 y REQ-ESC6-010 ajustados. F5-2: STYLE_BASE_TEXT normativo (plan 5.3) y Anexo A de razas (64 nombres); breed libre NUNCA entra al prompt (EDGE-ESC6-015, REQ-ESC6-009, SC-ESC6-066).
- F5-3: REQ-ESC6-034 solo FAILED, ventana 24 h, puerto countFailedAttemptsByScene {count, oldestAt} (plan 1.1, data-model 7). F5-4: D6-09 elimina la sobrante antes del UPDATE (data-model 5, EDGE-ESC6-030). Sin PENDIENTE DE NEO; sin commit; src/tests sin tocar.

### 2026-11-18 architect Decisiones de Fase 5 lote 2 (H-KEY-F5-5..7)
- F5-5: expiracion de arrendamiento al leer se AUDITA (SCENE_FAILED, actor = actor_user_id del intento, misma transaccion, una vez si el CAS transiciona). F5-6: scene_image_sources = solo duenos de fotos efectivamente enviadas; consentimiento en T2 solo actor + duenos de fotos.
- F5-7: cuota agotada en T2 = FAILED con ERR-SCENE-GENERATION-FAILED, motivo interno SCENE_QUOTA_AT_T2 solo en auditoria; catalogo de errores SIN cambios. Escrito en plan.md (seccion lote 2) y data-model.md 2.3/7. Sin PENDIENTE DE NEO. Sin commit.

### 2026-11-18 architect Decision de Fase 5 lote 3 (herencia de fuentes de imagen)
- F5-8: scene_image_sources = fotos enviadas en la generacion + fuentes heredadas de la imagen previa si viajo como referencia (INCREMENTAL_*). Confirmada la decision de Keymaker (ac55662): es interpretacion de REQ-ESC6-025 ("imagen que contenga"), no amplia D6-16 (T2 no exige consentimiento a heredados) ni altera el alcance firmado; sobre-purga solo en direccion segura. Escrito en spec.md REQ-ESC6-025 (2) y data-model.md 2.3.
- Sin PENDIENTE DE NEO. Sin commit; src/tests sin tocar.
### 2026-11-18 architect Enmienda 006 aplicada a la constitucion (3.5.0 -> 3.6.0)
- Principio VI: excepcion unica de pago (Vertex, imagenes; REQ-ESC6-028, N2-10, tope 5 USD = 22500 COP) y jose 6.2.17 solo en /internal/maintenance y /internal/scene-worker con audiencia y correo propios. Vigente era 3.5.0 (no 3.2.0), por eso MINOR 3.6.0.
- Borrador marcado APLICADO; sin APPROVED/LOCKED; sin commit; src/tests sin tocar.
### 2026-11-18 architect Decision de Fase 6 (H-ORA-F6-A/B) tras oracle-006-fase6
- A: normalizacion de SALIDA por lista blanca de trozos: PNG IHDR,PLTE,IDAT,IEND,tRNS,caBX + iTXt XML:com.adobe.xmp; WebP VP8 ,VP8L,VP8X,ALPH,XMP ,C2PA. Escrita en spec REQ-ESC6-035, N2-03 (sin cambiar su texto firmado) y plan 5.4. data-model sin cambio.
- B: 404 de imagen unificado en ERR-HOUSE-NOT-FOUND; solo cambia la descripcion de getHouseholdSceneImage en home-scene.openapi.yaml (sin tocar 001..005) y INV-ESC6-007. Sin PENDIENTE DE NEO. Sin commit; src/tests sin tocar.

## 2026-11-18 — Diseno tramo gemini-api (006)
- Escrito specs/006-escena-hogar-pixel-art/audits-gemini-api-diseno.md (DRAFT). Sin cambios en src/tests/tasks/constitution.
- 10 choques C1..C10 con normas (T879, REQ-ESC6-017/028, Principio VI, N2-10, verify-traceability, app-config); enmiendas pendientes de Neo.

### 2026-11-18 architect Enmiendas gemini-api (Opcion 2 de Neo, N2-13)
- Constitucion 3.6.0 -> 3.7.0 (Principio VI, excepcion local privada); spec (REQ-017/031, SC-025/061, nuevos REQ-037/038, INV-020, SC-097..103, D6-18, N2-13), plan, tasks Fase 9 (T886..T900, todas [ ]), comentario de rango en verify-traceability.sh.
- Unica linea de src/: redaccion AIza/x-goog-api-key en cloud-logging.ts. verify-traceability 006 CUMPLE (205/205), tsc 0. Sin commit; sin [x]. Informe: audits/architect-006-gemini-api-enmiendas.md.

### 2026-11-19 architect Impacto de 4 fallos en vivo (T900) y proxy /__dev/media
- Analisis solo lectura de 006 (HEAD 824d82c): punto 4a ya cumplido (decide-mode FROM_SCRATCH ante cambio de foto del hogar); punto 1 mal condicionado (cards.length vs pets.total); puntos 2, 3, 4b, 4c requieren cambio. Proxy vite solo dev, ruta ya existente en 004 (T571).
- Propuestas T901..T910 y SC-ESC6-104..109 en borrador dentro del informe; spec/plan/tasks sin tocar (necesitan visto bueno de Neo). Sin bloqueo normativo.
- Informe: specs/006-escena-hogar-pixel-art/audits/architect-006-fixes-en-vivo.md. Sin commit, sin [x]; bus central no tocado por restriccion de Morpheus.

### 2026-11-19 architect T901 [GOV] enmiendas DRAFT de correcciones en vivo (006)
- Aplicadas con aprobacion soberana de Neo (a)(b)(c): spec.md (REQ-007, 016, 019, 037 ampliados; SC-ESC6-104..109; tabla REQ->SC->tareas; conteo 109 SC; registro), plan.md (5.3, 11, 12), tasks.md (Fase 10 T901..T910 todas [ ], conteo 110, 211 IDs).
- decide-mode.ts sin cambio; STYLE_BASE_TEXT y frases base intactas. Sin src/, tests/, contratos, commit ni [x].
- verify-traceability.sh --feature 006: CUMPLE (211/211 IDs propios mapeados, pureza 0 violaciones).

## 2026-11-19 | /architect | Fase 11 T911..T923 (segunda ronda T910, D6-19)
- Revisé el spec.md parcial heredado: conservé REQ-007/019/034 (con ajustes), descarté el cierre numérico por especie de REQ-016 y lo sustituí por la especificación JSON saneada (plan §5.3.1). La compuerta heredada fallaba por 3 SC huérfanos.
- Añadí SC-ESC6-110..118, D6-19, N2-14 y N2-15 (pendientes de Neo), tareas T911..T923 en [ ], cierre de OBS-3. Sin contratos, src ni tests.
- verify-traceability --feature 006: CUMPLE (221/221). Informe: specs/006-escena-hogar-pixel-art/audits/architect-006-fase-t911.md.

## 2026-11-19 | T912 contrato retryAfterSeconds (N2-14 aprobada)
- scene.schema.json 1.0.0 -> 1.1.0 MINOR (supersedes 1.0.0): SceneActions.retryAfterSeconds integer|null 1..86400 opcional (no en required); descripcion de canRegenerate corregida; traceability +SC-ESC6-112/113.
- home-scene.openapi.yaml: solo change_note (SceneView llega por $ref); version 3.4.0 sin cambio (fijada en src/generated/v34, problem-details.ts, openapi-contract-006.ts).
- verify-traceability --feature 006: CUMPLE. STATE-SCENE-001 y error-catalog sin diff. Consulta /merovingian en curso; informe audits/architect-006-fase-t912.md.
- Dictamen merovingian incorporado (H1..H3, sin bloqueo; pregunta no bloqueante sobre rol ROLE). Informe escrito.

## 2026-11-19 — Correccion documental /mouse T911 (DRAFT, sin commit)
- spec.md: matriz regenerada (123 tareas T801..T923, 106 [x], 17 abiertas); REQ-007/016/019/034 y filas INV con Fase 11; N2-14 (SI) y N2-15 (B) = APROBADO por Neo 2026-11-19 (estado final lo firma Neo).
- tasks.md: Fase 11 sin "bloqueada"/"espera N2-15"; plan.md l.306 sin "pendiente N2-15".
- Pendiente de Neo: version OpenAPI home-scene.openapi.yaml sigue 3.4.0 vs escena 1.1.0; se mantiene hasta decision de Neo.
- verify-traceability --feature 006: CUMPLE (221/221 IDs propios mapeados).

## 2026-11-19 | /architect | Fase 12 T924..T934 (tercera ronda T910, D6-20)
- Enmendado en DRAFT spec/plan/tasks (+1 frase de research §2.2): hogar principal en Mascotas (createdAt asc, id asc, funcion pura cliente), fotos KEEP como IMG_n en INCREMENTAL_ADD/REPLACE/MIXED (sin tocar contrato ni scene-spec.ts), textos de ayuda con aria-describedby. SC-ESC6-119..130, T924..T934 todas [ ], ADR-006-14..16, D6-20.
- Abierta N2-16 (Neo): descarte por tope de bytes de las KEEP (A orden de seleccion / B KEEP primero a descartar, recomendada) y si su omision marca degraded (C no, recomendada / D si). Bloquea T928..T930.
- verify-traceability --feature 006: CUMPLE (233/233). Matriz verificada por script. Informe audits/architect-006-fase-t924.md. Bus central no tocado por restriccion de Morpheus.

## 2026-11-19 | /architect | Fase 13 T935..T943 (cuarta ronda T910, D6-21)
- Enmendado en DRAFT spec/plan/tasks: boton unico (Crear/Regenerar imagen/Reintentar) que siempre envia action=REGENERATE (ruta existente, sin cambio de contrato ni de STATE-SCENE-001); householdBlock como inspiracion (unica frase de plantilla sustituida); linea `Exact animal count` antes de PET_COUNT_RULE y `Pet k (especie)`. SC-ESC6-131..138, ADR-006-17..19, T935..T943 en [ ].
- INCREMENTAL_* queda en servidor (DEUDA-006-INCREMENTAL-SIN-UI). Abierta N2-17 (Neo): solo prosa de contrato, bloquea unicamente T941.
- verify-traceability --feature 006: CUMPLE (241/241). Informe audits/architect-006-fase-t935.md. Bus central no tocado por restriccion de Morpheus.

## 2026-11-19 | /architect | T941 y enmiendas de cierre Fase 13 (N2-17 A, N2-18)
- scene.schema.json 1.1.0 -> 1.1.1 PATCH (solo prosa de action, canUpdate, canRegenerate, blockedReason); OpenAPI 3.4.0, summary y descripcion de generateHouseholdScene/generateOwnerScene. Sin cambio de forma.
- spec.md: INV-ESC6-010 enmendada (A1, N2-18), N2-16 asentada B+C, N2-17 aprobada A, PET_COUNT_RULE ratificada ("When renderedPetsCount is zero"); plan ADR-006-20; tasks: DEUDA-006-AVISO-REGENERACION (condicion 8 de T885) y DEUDA-006-M4-TOPE-REGENERATE.
- verify-traceability --feature 006: rc 0, CUMPLE 241/241. Informe audits/architect-006-fase-t941.md. Falta recompilar (keymaker).

## 2026-11-19 | /architect | Alineación de prosa de cierre Fase 13 (sin commit)
- spec.md y plan.md alineados al código en disco: frase del hogar «Draw a brand-new …» y PIXEL_REDRAW_RULE «Render every wall …» (el encargo citaba «Recreate a recognizable …», que no está en el código; manda el disco). Contador regresivo en REQ-019/034/SC-115 y plan §5.7; N2-16 y PET_COUNT_RULE verificadas.
- Discrepancia reportada: relectura del cooldown a t s en código vs t+1 s en la prosa previa y en tasks.md T916.
- verify-traceability --feature 006: rc 0, CUMPLE 241/241. Informe audits/architect-006-fase-alineacion-cierre.md. Bus central no tocado por restricción.

## 2026-11-19 — Feature 007 (UX ficha, fechas, pestaña, fallecido, texto escena)
- Creado specs/007-ux-ficha-mascota-fallecimiento/{spec,plan,tasks,data-model}.md + contracts/README.md (DRAFT, tareas T1001..T1063 todas [ ]). .specify/feature.json apunta a la 007. Sin speckit-skills (redacción nativa con el formato de 005/006).
- Cobertura [GH:#N]: #11 Bloque A, #12 B, #13 C, #14 D, #15 E, #51 F (encabezados + línea de tarea). Dry-run de gh-project-sync lee 6 issues sin huérfanos.
- Solo #13 toca modelo/API/respaldo (lifeStatus, deceasedAt; enmienda minor aditiva a pet.schema.json, N2-07-01). Evaluar /merovingian, /rama, /maggie, /lock; /trinity no.
- Pendientes de Neo: D7-01 (#51 texto), D7-02 (#14 A vs B, recomendada B), D7-03 (rótulo; el recuento incluye desparasitaciones), D7-04/05/06 (#13 alertas, registros posteriores, escena), N2-07-01.
- Hallazgo: AlertsCard cuenta vacunas Y desparasitaciones; «Estado de vacunación» es literal del Issue pero impreciso (D7-03).

## 2026-11-19 | /architect | Feature 007: pase único de revisión + decisiones de Neo asentadas (sin commit)
- Incorporadas actas mifune/lock/rama/merovingian en spec, plan, tasks, data-model y contracts/README (DRAFT). Verificado en disco: error existente `ERR-SCHEMA-VALIDATION-FAILED` (422) en 002 (sin `ERR-PET-LIFE-STATUS`); no hay código 412 en el catálogo (contrato nuevo bajo N2-07-01); `spec-system.md` no exige máquina por campo enumerado; `ClinicalProfile` (005) es objeto cerrado sin `lifeStatus` (MINOR de 005); inbox #14 solo 4 módulos.
- Mifune aplicadas: M7-01..03, 05 (revertida por Neo: se versiona), 06, 07, 09..13, 15 (revertida por Neo: conteo en aria-label), 16, 17; M7-04 parcial (CHECK cruzado por Merovingian C2), M7-08 no aplicada (T1030 se conserva).
- Lock EDGE-007-009..022 en spec; Neo decidió 009, 012..014, 016, 017; 010/011 requisito técnico; 018 tarea condicional T1036; nuevas T1064..T1068. Rama C2/C3/C6 asentadas; C4/C7 en T1019/T1020/T1026.
- Tareas: 51 `[ ]`, 0 `[x]`. Etiquetas [GH:#11,12,13,14,15,51] intactas. Sin tocar contracts/ de specs ni src/.

## 2026-11-19 | /architect | 007: correccion de citas tras acta Mouse BLOCKED (sin commit)
- D1: NFR-007-003 anadida a T1003. D2: EDGE-007-004 anadida a T1015 y T1068.
- O2: SC-007-001..003 -> citas explicitas en T1031/T1032; SC-007-013..015 explicitas en T1023; SC-007-017..020 explicitas en T1046 (T1047/T1049 siguen por rango 017..019).
- O1: T1013 fija `version` como entero >= 1 (no updated_at); espejo en data-model.md. O3: REQ-REG7-003 marcada «descartada por Neo, sin tarea por diseno». O4: EDGE-007-021 anotado «sin tarea ni prueba por diseno» en spec.md.
- Estado intacto: 51 [ ], 0 [x]; etiquetas GH #11..#15,#51 intactas; sin tocar contracts/ ni src/. Pendiente: re-ejecutar /mouse.

## 2026-11-20 | /architect | Feature 006 Fase 14 (T944..T960, directiva D6-22 de Neo) asentada (sin commit)
- Editados spec.md (D6-22, matriz REQ->tareas, registro), plan.md (§5.8, ADR-006-21, §13) y tasks.md (Fase 14, T885 Dep ampliada, T900 N/A propuesto, conteo 160). Rango T944..T960 (no T1001+, reservado a 007). Todas [ ]; T885 y T900 siguen [ ].
- verify-traceability --feature 006: CUMPLE 241/241. No se tocó src/, contracts/, deploy, .env.
- Bloqueos humanos: T956 revisores entorno produccion; T957 Principio VI (texto ya en constitución 3.7.0 pero sin firma, modelo no nombrado); T958 fuente CDPA + firma aviso; T959 T900 N/A; T960 (extra) N2-01=A vs "0 dependencias", N2-04, unidad de ARGOS_SCENE_GLOBAL_QUOTA_MAX=5. T953: IAM/API Vertex en Terraform no cubierto por la directiva.

### 2026-11-20 — Architect: asentadas resoluciones de Neo (a)..(g) a la Fase 14 (D6-23)
- spec.md: D6-23 + enmienda de N2-01 (A sustituido por «0 dependencias npm nuevas») + registro; plan.md: §5.8 y ADR-006-21 (E1, E3); tasks.md: notas en T885, T900, T953, T956..T960 (ninguna [x]; T824 ya [x] por Neo); research.md: §2.3-bis con fuentes de T958.
- T953 verificada en solo lectura (services.tf:16, iam.tf:155-157, variables.tf COP/22500). Sin tocar src/, contracts/, terraform/, deploy, .env. Sin commit.
- verify-traceability --feature 006: CUMPLE (241/241).
- 2026-11-19 Architect: DEF-M14-R1 corregido: REQ-ESC6-027 y SC-ESC6-042 enmendados con D6-23(f)/E1 (0 deps npm); nota T958/research §2.3-bis (retención/borrado/región/SLA fuera de la firma). verify-traceability 006 ver reporte. Sin commit.

- 2026-11-20 Architect: propagacion cierre T955 (OBS-M5, C5). N2-10 (spec.md) y condicion 3 de T885 (tasks.md) y compuerta spec.md "Compuerta del driver real" alineadas con D6-23(f): "0 dependencias npm nuevas" sustituye N2-01=A; N2-10 sigue como bloqueo. aviso-consentimiento-borrador.md movido a specs/006-escena-hogar-pixel-art/archivo/ con nota en spec.md; referencias por nombre simple en plan/research/tasks/spec no tocadas. Sin src/contracts/terraform/.env, sin commit.

### 2026-11-20 — Architect: pasada de cierre Fase 14 (residuos #8 y firmas de Neo)
- tasks.md:18 reescrita (N2-01=A sustituido por 0 deps npm, D6-23 (f)); spec.md:610 ruta a archivo/aviso-consentimiento-borrador.md.
- Firmas asentadas: T958 aprobado (aviso v2, C2, DEUDA-006-AVISO-REGENERACION liquidada), OBS-M1, OBS-M2, H-F14-2 mantener, activar SCENE_REAL_DRIVER_ACTIVATED=true (commit local, sin merge/push).
- Registro nuevo al final de spec.md; notas en T958, T885 y Checkpoint T944..T960. Sin [x]. verify-traceability 006: CUMPLE.

### 2026-11-20 — Architect: Caso B 007 cerrado por Neo (OPCION A: O-3/O-4, O1, M2)
- 004 openapi 3.2.0 -> 3.3.0 MINOR (supersedes 3.2.0, exportBackup -> BackupEnvelopeV32); 005 share-links.openapi.yaml linea 8 ahora dice REVIEW (no LOCKED).
- O-4: 002 openapi x-sdd-metadata 3.2.0/supersedes 3.1.0; backup-envelope 002 y 004 supersedes 3.1.0.
- O1: clinical-summary.schema (005) ClinicalSummary.allOf if/else: pets[].profile.deceasedAt exige disclosure.deceasedAtIncluded true (v33 recompilado). M2: spec 007 REQ-FAL7-004 -> «Sin alertas (fallecida)».
- Pendiente keymaker: prueba de contrato negativa de O1 y actualizar contracts-004-openapi.spec.ts (pin 3.2.0 -> 3.3.0). Sin [x], sin push.
- R9 (merovingian T1070): plan.md:28 ADR-007-07 corregido: la huella no cambia (inputs-snapshot.ts sin prompt/estilo/paleta). R1-R3 quedan para T1072, no resueltos.

### 2026-11-20 — Architect: EDGE-007-027 Opcion A (Neo) + R1-R3/R7 de merovingian T1070 + deudas 029/030/032
- clinical-summary.schema.json (005, 1.1.0 DRAFT sin bump): age.required = years, months; allOf if/else cerrado (additionalProperties false con props enumeradas, deceasedAt false, DECEASED sin opt-in => age.totalDays false). Cerrar el if con lista completa de props conserva la semantica (11 casos Ajv OK); t778 pasa 5/5 sin tocarla.
- spec.md/plan.md: reglas R1-R3 y R7 (R7 verificado: scene-use-cases.ts:104-109 filtra consentimiento solo con driver real); deudas EDGE-029/030/032 como nota. Sin [x], sin src/tests.
- Compile 002/004/005/006 rc 0; src/generated/v33 regenerado. Rojos esperados hasta keymaker: 3 tests t1026 + 1 error tsc (t1026 l.52, totalDays opcional).

### 2026-11-20 — Architect: Feature 008 iniciada (rama 008-sso-portal-roles, DRAFT)
- Creados specs/008-sso-portal-roles/{spec,plan,tasks}.md y contracts/{README.md,errors/error-catalog.json (indice vacio)}. Tareas T1101..T1176, 0 [x], etiquetas [GH:#16..#20,#53..#55] en cada bloque y tarea.
- Decisiones abiertas para Neo: D8-01 (dividir 008/009), D8-02 (politica de aprobacion #18), D8-03/D8-07 (identidad admin #19), D8-04 (proveedor de correo), D8-05/D8-06 (verificacion id_token / scope), D8-08 (rango tope fotos), D8-09 (textos #53/#55).
- Hallazgos: cookie argos_session Strict no viaja en el callback de Google (ADR-008-03); correo de cuentas antiguas no verificado ni unico (pre-hijacking, EDGE-008-003); ADMIN ya es rol de hogar (usar PLATFORM_ADMIN); jose autorizada solo en oidc-verify.ts; D6-19 (Mascotas sin textos) enmendada por #55.
- verify-traceability --feature 008: 24/59 (falla esperada: sin src/tests; el script no tiene modo informativo para 008 y su --task solo acepta T###). Sin tocar src/, tests/, src/generated/.

### 2026-11-20 — Architect: reconciliación 008 antes de /mouse (T1109) con #21, #24, #25
- spec/plan/tasks/contracts README de 008: Bloques I (#21, T1177..T1185), J (#24, T1186..T1193), K (#25, T1194..T1199) y T1200 (H-8-02, STATE-AUTH-SESSION-001); D8-10..D8-14 nuevas para Neo. Total 100 tareas (76 + 24), 0 [x]. Bloques F, G, H intactos.
- /lock EDGE-008-023..040 incorporadas (012/SC-020 corregidos, INV-VIN8-004, TTL únicos: argos_oauth 600 s -> 900 s, email_verified_at NULL heredado); lo que implica política queda atado a D8-14/D8-03/D8-02/M8-03. M8-01..M8-14 NO aplicadas. Constitución citada 3.7.0; jose ya no «autorizada» (H-8-01).
- verify-traceability --feature 008: 36/85 (49 FAIL solo de evidencia de código). Sin src/, tests/, generated.

### 2026-11-20 — Architect: corrección FAIL /mouse 008 (ADR-008-01..13 en tasks.md)
- Añadidos ADR-008-01..13 a 13 tareas (T1114,T1126,T1111+T1121,T1119,T1138,T1149,T1158,T1164,T1168,T1172,T1182,T1190,T1196); sin renumerar, sin [x]. Commit NO hecho (prohibición del rol); lo ejecuta Morpheus.

### 2026-11-20 — Architect: reconciliación 008 con la resolución de Nivel 2 de Neo (iter 75, 17 puntos)
- Commits locales: c8e59e7 (constitución 3.7.0 -> 3.8.0: jose en google-oidc-verify.ts + cookie argos_oauth Lax 900 s), 86fad83 (contratos 002 openapi 3.3.0/identity 3.1.0/pet 3.2.0/backup 3.3.0/errores 3.2.0; 004 3.4.0/3.2.0/3.2.0/3.3.0/3.2.0; 006 openapi 3.5.0 download=1; src/generated regenerado v31, v33, v34 y línea 002), cebdf9f (spec/plan/tasks 008 + claude/decisiones-neo-008-2026-11-20.md).
- 008 queda con 64 tareas con casilla y 36 diferidas a 009 (sin casilla, mismos IDs); C/D/E y T1200 en «Diferido a 009»; 0 [x]. Se añaden INV-VIN8-005, SC-008-061/062. IDs de 008 fuera del texto de los contratos 002/004/006 (la compuerta de 002/004 los trata como vigentes).
- Hallazgos: verify-traceability --feature 002 pasa de CUMPLE a FALLA por ERR-AUTH-GOOGLE-FAILED y ERR-AUTH-GOOGLE-LINK-CONFLICT sin @implements/prueba (rojo esperado hasta keymaker); 005 se recompiló (v33) porque depende de 004; compile exige api limpio: orden 004, 005, 006 y 002 al final.
- Lecturas para Neo: D8-06 sin pronunciamiento (se mantiene A); D8-13/D8-09 texto citado = D8-09; M8-04/05/06 no elegidas (callback 200).

### 2026-11-21 — Architect: enmiendas documentales 003 quickstart, REQ-SSO8-007 y centinela de contraseña (Neo, Nivel 2)
- 003 quickstart sección 6: dos filas (GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_REDIRECT_URI). 008 spec: REQ-SSO8-007 (solo client_secret en Secret Manager) y REQ-SSO8-003 (centinela `!no-password!`, verifyPassword dummy constante, hasPassword false, startGoogleLink rechaza).
- plan.md: ADR-008-05 estaba ocupado (#18, Diferido a 009); la decisión quedó como ADR-008-14. Bootstrap docs 43/43 verde; trazabilidad 008: 57/87 (FALLA esperada, solo evidencia de código). Sin src/tests/contratos.

### 2026-11-21 — Architect: dictamen H-A21-2/2b (vinculación Google atada a la sesión de origen)
- Entregado .specify/memory/audits/architect-008-A2-link-sesion.md (sin commit; sin tocar contracts/src/tests/specs). Opción B refutada (Strict no viaja en el retorno de Google); Opción A recomendada (hash = sessions.token_hash en oauth_flow_states, sin Set-Cookie, revokeOthers con la de origen); H-A21-2b se cierra ajustando implementación.
- Hallazgo: A no cierra el robo de argos_oauth (atacante vincula su propio sub); cierre real = alternativa C (confirmación en dos pasos), propuesta como deuda 009. Requiere aprobación de Neo (esquema, contrato 004 3.4.1, spec/plan).

### 2026-11-21 — Architect: Opción A de vinculación aplicada en documentos (commit d319857, decisión de Neo Nivel 2)
- spec 008: REQ-VIN8-002 (sesión de origen activa, origin_session_hash = sessions.token_hash), REQ-VIN8-004 literal (conserva origen, sin Set-Cookie), EDGE-008-050, SC-008-063; plan: ADR-008-03 nota LINK y ADR-008-15 (límites 20/20/10/5 confirmados); tasks: T1121/T1126/T1122 anotadas.
- Deudas en «Diferido a 009» (spec y tasks, sin casilla): DEUDA-008-GOOGLE-LINK-2STEP y DEUDA-008-GOOGLE-ACCOUNT-DELETE (aviso de perfil por hasPassword false; soporte manual Ley 1581/2012; cierre obligatorio vía T1130).
- OpenAPI 004 (3.4.0) y 002 (3.3.0): texto del callback caso 3 y startGoogleLink, aclaración sin bump (siguen DRAFT; tests fijan 3.4.0). Compilar exige regenerar src/generated (solo comentarios de openapi-types.ts): NO hecho. Rojos: codegen-drift (2) y generated-004 (1). Trazabilidad 008: 61/87 -> 62/88.

### 2026-11-21 — Architect: H-VO-3 (SC-008-013 inexistente en T1129 y T1134)
- tasks.md líneas 64 y 68: `SC-008-013` sustituido por `SC-008-063` (verificado literal en spec.md:194). 061..062 no aplican (límite de tasa y cuenta sin contraseña). Sin más citas en specs/008. Trazabilidad 008 62/88 (sin cambio); bootstrap docs verde. Commit local solo tasks.md.

### 2026-11-21 — Architect: análisis H-SC14 (SC-008-014 409 vs 400 en el callback LINK), solo análisis
- Contradicción: spec.md:189 y tasks.md:62 (T1126) piden `ERR-AUTH-GOOGLE-LINK-CONFLICT` (409) para «sub ya vinculado a otra cuenta»; el catálogo 004 (`error-catalog.json:426-433`) lo admite en su nota; pero el openapi 004 del callback (L145-L180) solo declara 400/429/500 y `google-auth-use-cases.ts:222-224` responde 400 `ERR-AUTH-GOOGLE-FAILED`. `startGoogleLink` (L160-162) sí da 409, pero ahí el «sub» aún no se conoce: solo cubre «cuenta ya tiene Google».
- Recomendación: Opción A (400 uniforme en callback; corregir texto de SC-008-014 y T1126). Las pruebas t1126 (api L90-105) ya fijan 400. B exige decisión Nivel 2 de Neo (enmienda de contrato 004). Sin ediciones de contratos/src; sin commit.

### 2026-11-21 — Architect: H-SC14 opción A aplicada (decisión de Neo, Nivel 2)
- spec.md SC-008-014 y tasks.md T1126: 409 `ERR-AUTH-GOOGLE-LINK-CONFLICT` solo en `startGoogleLink` (cuenta con Google ya vinculado); `sub` ya vinculado a otra cuenta = 400 uniforme `ERR-AUTH-GOOGLE-FAILED` en el callback, sin vincular. INV-VIN8-001 y SC-008-012 sin cambio (no se contradicen).
- Nota de LINK-CONFLICT en `004/contracts/errors/error-catalog.json` reescrita (código y status intactos; JSON válido). La nota está compilada en `src/generated/v34/errors/error-codes.ts` y `src/generated/errors/error-codes.ts` (esta última viene del catálogo 002, que tiene la misma nota en L388 y NO se tocó): regenerar lo hace keymaker en commit aparte. Sin commit, sin src/tests.

### 2026-11-21 — Architect: notas LINK-CONFLICT (002/004) y precedencia H-429 (aprobado por Neo)
- 004 error-catalog (L433): nota ya alineada a Opción A (sin cambio adicional). 002 error-catalog (L388): nota gemela con la misma redacción (enmienda autorizada por Neo); código y status intactos.
- spec.md REQ-VIN8-002: añadida precedencia H-429 (limitador HTTP 5/15 min -> 429 ERR-RATE-LIMITED primero; bloqueo REQ-LOG-001 en casos de uso -> ERR-AUTH-TOO-MANY-ATTEMPTS). Cifras sin cambio.
- Ambos JSON parsean. Sin src/tests, sin regenerar (keymaker), sin commit.

### 2026-11-23 — Architect: Feature 009 spec reconciliada + plan.md + tasks.md (DRAFT, sin commit)
- spec.md: decisiones D9-01/02/04/09/15 y defaults aplicados; añadidos Bloque F (REQ-DEL9-001/002, INV-DEL9-001), REQ-APR9-007, REQ-ADM9-006, EDGE-009-031..034, SC-009-044..049; REQ-APR9-006 diferido; INV-LIM9-001 reconciliada con D9-11 (intento en vuelo); REQ-ADM9-002 con Path=/api/admin. Propuestas D9-17..D9-20 pendientes de Neo.
- plan.md (14 ADR, 2 enmiendas N2) y tasks.md (T1201..T1277, 78 tareas, T1130 reutilizada con [GH:#17]); contracts/README.md índice sin contratos. verify-traceability --feature 009 falla por fuente ausente contracts/errors/error-catalog.json (esperado: contratos son tareas [ARCH]); cotejo manual 47/47 IDs propios, SC y EDGE cubiertos.

### 2026-11-23 — Architect: incorporación del acta /lock T1204 a la Feature 009 (DRAFT, sin commit)
- spec.md: EDGE-009-035..049 (texto del acta), REQ-APR9-008, SC-009-050; EDGE-009-033 sustituido por la vía manual de EDGE-009-037 (D9-18 aprobado); D9-17..D9-20 pasan a decididas; precisiones LCK-17/18/20/22/24/26; enmienda de REQ-PRO9-007 sobre 007 solo como nota firmable (LCK-16).
- plan.md: ADR-009-15 (números de límites, propuesta pendiente de firma de Neo) y ADR-009-16 (decisiones técnicas); RR-09-04 actualizado. Preguntas D9-21..D9-26 en architect-009-preguntas-neo.md (Parte 4).
- tasks.md: 21 tareas nuevas T1278..T1298, todas [ ]; D9-18 corregido. Sin tocar src/, tests/, contratos ni casillas.

### 2026-11-23 — Architect: aplicadas actas /mifune y /merovingian (T1205) a la Feature 009 (DRAFT, sin commit)
- plan.md: MIF-02/03/05/06/08/09/10 aplicados; tabla de contratos vigentes enmendados (002/004/005/006/007/008), ADR-01+02 fusionadas, ADR-06 corregida (migración oauth_flow_states), autoría de /admin sin updated_by_user_id, tabla de códigos de error (MER-10), ADR-16 con EDGE-036 de gasto acumulado (propuesta pendiente D9-21).
- spec.md: EDGE-009-036 reescrita (gasto acumulado, modelo x región, techo derivado), EDGE-009-045, REQ-CFG9-007, INV-CFG9-002, SC-009-051. tasks.md: 107 tareas (+8 T1299..T1306), Fase 5 en 5a (19) y 5b (15), T1212 bloqueada hasta D9-26. Preguntas P5-01..P5-06 en la Parte 5 del acta. Sin tocar src/, tests/, contratos ni casillas.

### 2026-11-23 — Architect: asentadas resoluciones de Neo D9-21..26 y P5-01..06 en la Feature 009 (DRAFT, sin commit)
- spec.md: EDGE-009-035/036/040/041/042/043/045/046/049 reescritos o precisados; nota de REQ-PRO9-007 pasa a resolución; REQ-DEL9-001 y REQ-CFG9-001/004 precisados; tabla única de decisiones firmadas; SC-009-041 y SC-009-051 ajustados.
- plan.md: ADR-009-01 y ADR-009-16 (1)(2)(4) reescritos (plazo único 10 min, sobreconteo aceptado); ADR-009-15 aprobada; Enmienda 009-B con tabla de costes; 007 y 006 como enmiendas versionadas; operaciones de borrado en el admin.openapi.yaml único.
- tasks.md: T1301, T1300, T1292, T1296 movidas de 5a a 5b (5a=15, 5b=19, total 107); T1212 desbloqueada; T1217/T1226/T1280/T1282/T1284/T1295/T1298/T1299 reescritas. Sin casillas nuevas. Acta de preguntas con Partes 4 y 5 «resuelta por Neo».

### 2026-11-23 — Architect: T1212 enmienda versionada de 007 (orden del prompt, 009) (sin commit; tasks.md sin tocar)
- 007/spec.md: nota de versión en cabecera; «Enmienda 009» en REQ-ESC7-003, R4 (orden de 8 puntos de REQ-PRO9-003), R1, REQ-ESC7-006, SC-007-039 y SC-007-043 (texto previo conservado). Los IDs de 009 se citan sin prefijo `REQ-` para no romper la compuerta de 007.
- 006/spec.md: nota de versión al final de REQ-ESC6-016 (orden desde cero superado por 007/009).
- Inventario: `.specify/memory/audits/architect-009-T1212-enmienda-007.md` (4 pruebas + hallazgo t874; SC-007-035 no es de prompt: la cita de T1212 es errónea).
- `verify-traceability.sh --feature 007`: CUMPLE (51/51).

## 2026-11-24 — T1217 contratos base de 009 (REVIEW, sin marcar [x])
- Creados en `specs/009-aprobacion-admin-correo/contracts/`: `errors/error-catalog.json` (1.0.0, 7 códigos propios), `state-machines/account-registration.machine.json` (STATE-ACCT9-001, adelanta T1241 (b)) y `openapi/admin.openapi.yaml` (1.0.0, `startAccountDeletionReauth` y `deleteAccountWithGoogleReauth`, esquemas inline cerrados; `HouseholdsActiveProblem` extiende ProblemDetails con `households`). README actualizado.
- Scripts (N2, Neo autorizó): entrada `--feature 009` en `compile-contracts.sh` (ensayo 004+005+006+009, salida `v35/`) y en `verify-traceability.sh` (usage + 6 exclusiones por decisión justificadas). 006 y 008 sin regresión.
- Decisión abierta para Neo: si el borrado Google exige `backupConfirmationToken` (declarado opcional como en 004). Solape de `ERR-ACCOUNT-DELETE-HOUSEHOLDS-ACTIVE` con `ERR-ACCOUNT-OWNS-SHARED-*` de 004 (T1284 verifica `src/`).

## 2026-11-23 — Decisión (g) de Neo: CSRF 403 antes de resolver sesión en /api/admin/* mutantes
- `admin.openapi.yaml` 1.1.0 -> 1.2.0 (MINOR, igual criterio que 1.1.0; cambia la respuesta de endAdminSession sin sesión y sin cabecera: 404 -> 403). Regla en `x-sdd-metadata.x-sdd-admin-mutation-csrf-order`, `change_note_1_2_0`, descripción de endAdminSession, 403 y parámetro CsrfHeader.
- `plan.md` ADR-009-07 recoge la misma regla. No se tocó `src/generated/**`, constitución ni tareas. Pendiente: recompilar contratos (tarea con firma de Neo) y contraste de /oracle.

## 2026-11-23 — Fallos de Neo (a)(b)(c): contrato 1.2.0 y ADR-009-07 aprobados; Origin después de sesión
- `admin.openapi.yaml` 1.2.0: quitado el Origin del orden previo a la sesión (endAdminSession descripción y 403, CsrfHeader); change_note 1.2.0 explica que Origin va después de la sesión para no filtrar existencia y registra la aprobación de Neo. `x-sdd-status` se deja `DRAFT` (precedente 1.1.0: el estado formal lo fija solo Neo). YAML válido (node `yaml`).
- `plan.md` ADR-009-07: Origin después de sesión; 403 solo por falta de `X-Argos-Request`; nota de aprobación de Neo.
- T1228 (tasks.md) y SC-009-009 (spec.md) reescritos con el texto exacto de Neo (404 sin sesión / 403 mutadores sin cabecera, guard INV-AUTH-007). No se tocó src/tests/generated/constitución ni marcas de tareas.

## 2026-11-23 — 009 SC-009-010/T1236 reescritos y ratificacion APPROVED (fallo Neo, Logos, opcion 1)
- spec.md SC-009-010, tasks.md T1236 y plan.md (fila UI) -> «cero referencias NUEVAS al portal»; linea base 008 fija en 3 archivos (role-help.ts, view-model.ts, HouseholdsPage.tsx; verificado por grep).
- admin.openapi.yaml 1.2.0: x-sdd-status y x-sdd-metadata.status = APPROVED; change_note_1_2_0 con «APPROVED por Neo (Logos, 2026-11-23)». plan.md Estado + ADR-009-07 = APPROVED. YAML parsea. Sin tocar src/tests/generated/constitution ni [x].
## 2026-11-23 — 009 plan.md Estado revertido a DRAFT (alcance de ratificacion)
- plan.md linea 4: APPROVED -> DRAFT (pendiente de firma de Neo); la ratificacion de Logos cubre SOLO admin.openapi 1.2.0 y ADR-009-07 (nota APPROVED de ADR intacta). Nada mas tocado.

## 2026-11-23 — Enmienda oráculo REQ-UI-004 (T1240)
- `presentation-architecture.spec.ts:50` permitía solo `web`/`.gitkeep`; T1235 añadió `src/presentation/admin/`.
- Añadido ADR-009-17 en plan.md; oráculo ahora permite exactamente `web`, `admin`, `.gitkeep` (lista cerrada, sin comodín).
- Rojo (falla en `admin`) -> verde 4/4; estricto verificado con copia scratch (`zzz-probe` detectada).

## 2026-11-23 — T1241 contratos de aprobación (Fase 4, #18) + retención 24 meses (RAMA-T1239-03)
- Retención `admin_audit_entries` = 24 meses (decisión Neo) escrita en spec (REQ-ADM9-004, NFR-009-004) y plan (ADR-009-08, ADR-009-16 punto 8), igual que `audit_log`.
- Línea 009: `admin.openapi.yaml` 1.2.0 -> 1.3.0 DRAFT (+list/approve/reject/suppress de `/admin/registrations`); `STATE-ACCT9-001` y `ERR-ADMIN-REGISTRATION-NOT-FOUND` ya existían (T1217), sin cambio; sin `schemas/` (MIF-06).
- Enmienda MINOR paralela DRAFT: 002 OpenAPI 3.4.0 / errores 3.3.0 / auth-session 3.2.0 / identity 3.2.0; 004 OpenAPI 3.5.0 / errores 3.3.0 / auth-session 3.2.0 / identity 3.3.0 (+AccountStatus, AccountStatusView, 3 ERR-ACCOUNT-*).
- YAML/JSON parsean y sus `$ref` locales resuelven; compilar y T1242 quedan para `/keymaker`. Sin tocar constitución, src ni tests.

## 2026-11-23 — Corte soberano de Neo: eliminar supresión anticipada manual (009)
- Retirada de `suppressAdminRegistration` y `SuppressRegistrationInput` (ownershipVerification) de `admin.openapi.yaml`; versión 1.3.0 DRAFT sin cambio (nunca ratificada, solo nota en change_note; la 1.3.0 pasa de 4 a 3 operaciones).
- Limpiados `account-registration.machine.json`, `error-catalog.json`, `contracts/README.md`, `spec.md` (REQ-APR9-008, EDGE-009-037, SC-009-050 eliminados sin renumerar; EDGE-009-033 reescrito), `plan.md` y `tasks.md` (T1290/T1291 retiradas con línea conservada, sin `[x]`).
- OpenAPI 002 3.4.0 y 004 3.5.0 pasan a APPROVED (Logos/Source, 2026-11-23); sin referencias a supresión en ellas. Pendiente keymaker: recompilar y limpiar src/tests.
- 2026-11-23 T1252: diseno retencion admin_audit_entries (opcion a, auditRowsPurged); ver audits/architect-009-T1252-retencion-admin.md

## 2026-11-23 — T1252 aclaracion spec (RAMA-T1239-03)
- spec.md REQ-ADM9-004 (l.141) y NFR-009-004 (l.190): frase aclaratoria: conteo de admin_audit_entries se suma a auditRowsPurged (003), sin sexta clave (opcion a del acta). Sin cambio de requisitos, IDs, contratos ni plan.

## 2026-11-23 — 009 Fase 5a: contratos T1256, T1257, T1302 (REVIEW, sin [x], sin commit)
- `admin.openapi.yaml` 1.3.0 -> 1.4.0: +listAdminParameters, updateAdminParameter (If-Match/412), resetAdminSceneQuota; 4 claves `scene.*` con `writable=false` hasta 5b (P5-06=B). Los 3 ERR-ADMIN-* ya existían (T1217): catálogo 009 sin cambio.
- 006: `scene.schema.json` 1.2.0 (`SceneView.disabled` opcional; MIF-07: ningún estado sirve), OpenAPI 3.6.0 (409 ERR-SCENE-DISABLED, nota «3.4.0» corregida), catálogo 1.1.0 (+ERR-SCENE-DISABLED). 005 `platform-parameter.schema.json` 1.0.1 (PATCH documental, sin cambio de forma).
- Acta: `.specify/memory/audits/architect-009-fase5a-contratos.md` (H-5a-01: value maxLength 200 vs JSON de prompt, a decidir en 5b). Sin compilar ni tocar src/generated.

## 2026-11-23 — 009 T1257: cita documental de ERR-SCENE-DISABLED en tasks.md 006 (REVIEW, sin [x], sin commit)
- Compuerta t801 fallaba: ERR-SCENE-DISABLED huérfano. Añadida nota tras la línea de cobertura de `specs/006-escena-hogar-pixel-art/tasks.md` citando ERR-SCENE-DISABLED, 009 T1257 y REQ-CFG9-003. Sin cambiar IDs, requisitos ni contratos.

## 2026-11-23 — 009 OBS-3 (T1262/T1268): alcance del reinicio sobre hogar compartido (dictamen, sin editar spec)
- Lectura: spec REQ-CFG9-006/D9-10/EDGE-009-022/SC-009-026, plan ADR-009-13, tasks T1262/T1268. Ninguno enumera tablas ni dice si un hogar compartido (home_scenes.owner_user_id NULL, household_id) se reinicia; EDGE-009-022 solo dice "sin escena o sin hogar: no falla".
- Dictamen: la spec NO fija el alcance. STATUS Blocked, pregunta de Nivel 2 a Neo (A: solo owner_user_id + carry; B: tambien hogares que el admin posee/administra). Recomendacion: A. Sin editar archivos.

## 2026-11-23 — 009 OBS-3: opción A de Neo asentada en spec/plan
- Editados: spec.md REQ-CFG9-006 y SC-009-026; plan.md ADR-009-13. Una frase aclaratoria por sitio: el reinicio solo toca contadores con owner_user_id de identidad del admin; hogares compartidos (owner_user_id NULL + household_id) intactos.
- Sin D9-27, sin cambios de IDs/contratos/tasks.md (T1262/T1268 no enumeran tablas; sin nota). Sin [x], sin commit.

## 2026-11-23 — 009 Fase 5b: borradores T1254, T1299, T1300 y dictamen de contrato prompt-blocks (DRAFT, sin [x], sin commit)
- Acta `.specify/memory/audits/architect-009-5b-borradores.md`: Enmienda 009-B (3.10.0) con Anexo A de costes VACIO (NO VERIFICADA, T1301); 2.5-flash-image deprecado: recomendada opcion A (mantener con vigencia hasta 2027-03-15); condiciones C1..C7 previas a T1255.
- T1299: declara global NO habilitada (T1294 FAIL), condiciones 1..8; propone constante de codigo SCENE_GLOBAL_LOCATION_ENABLED=false (no BD). T1300: formula de gasto acumulado, techo floor(5/costeMin) fail-closed, micro-USD enteros.
- Dictamen contrato: prompt-blocks/buildImagePrompt/markProviderCall CONFIRMADOS con ajustes A-1..A-6 (constantes a prompt-blocks.ts con re-export; maxBlockLength propuesto 1000; providerModel/Location opcionales en el tipo). Dudas Neo D-1..D-4. Sin tocar spec/plan/contratos/src/tests.

## 2026-11-23 — Fase 5b: T1254, T1299, T1300 y MINOR 005 aplicados como DRAFT (decisiones D-1..D-3 de Neo)
- constitution.md: cláusula (e)..(i) del Principio VI, cabecera SYNC IMPACT 3.10.0 DRAFT y Anexo A (15 regiones x 3 modelos); línea «Version» sigue 3.9.0 (009-A intacta). Las 45 celdas regionales NO VERIFICADA (T1301 sin tarifas ni disponibilidad); cotas D-2 45_000/75_000/150_000 anotadas aparte como decreto de Neo; techo 111.
- D-1 = A: gemini-2.5-flash-image con (h) hasta 2027-03-15 y deuda DEUDA-009-MODEL-DEFAULT-2027 (2027-02-01).
- 006 spec.md: nota T1299 (global latente, SCENE_GLOBAL_LOCATION_ENABLED = false, condiciones 1..8 abiertas). Nueva regla: specs/009.../regla-coste-micro-usd-009.md (T1300).
- 005 platform-parameter.schema.json 1.0.1 -> 1.1.0 MINOR: value.maxLength 200 -> 8192 (H-5a-01); sin compilar (lo hace /keymaker). tasks.md: solo notas de estado, sin [x]. Sin tocar src/ ni tests/.

## 2026-11-23 — Pausa parcial (Morpheus): sin cifras de coste
- Retiradas cifras D-2 y techo 111 de constitution.md (cláusula f y Anexo A), regla-coste-micro-usd-009.md y notas de tasks.md; discrepancia 3-pro 158.160 vs 150.000 anotada. Celdas: NO VERIFICADA (pendiente tarifa oficial Vertex). Resto (T1299, fórmula T1300, MINOR 005) intacto.

## 2026-11-23 — Architect: OBS-1 oracle-009-5b (corrección documental)
- Eliminadas cifras de coste (45_000/75_000/150_000/158.160) de constitution.md Anexo A (l.349) y regla-coste-micro-usd-009.md (l.10); nota D-2 «no transcritas aquí; T1301 pendiente».
- D-1, D-2 (unidad), D-3 y condiciones abiertas intactas; Version 3.9.0 intacta. Sin [x], sin commit.

## 2026-11-23 — Architect: regla-coste-micro-usd-009.md a APROBADA con Enmienda 009-B 3.10.0
- Estado DRAFT -> «APROBADA como parte de la Enmienda 009-B (3.10.0)»; sección 1 con tabla us-central1 (45_000 / 75_000 µUSD, 3-pro solo global ref. 158_160 fuera de enmienda) citando Anexo A; sección 3 techo 111; sección 7 actualizada.
- Fórmula, fail-closed, reinicio, D-3 y condiciones de global intactos. Constitución/Version sin tocar. Sin [x], commit ni push.

## 2026-11-23 — Architect: dictamen SEN-T1271-04 (If-Match)
- Contrato: ausente/malformado = 422, bien formado desfasado = 412 (IfMatch l.639; op l.472). Código conforme (use-cases :99/:107). Falso positivo; sin cambio de código ni contrato. Acta .specify/memory/audits/architect-009-SEN04-ifmatch.md. Sin [x], commit ni push.

## 2026-11-23 — Architect: admin.openapi.yaml 1.4.0 -> 1.5.0 DRAFT (sceneImagesFit)
- Autorizado por Neo (Nivel 2). GET /api/admin/parameters: +sceneImagesFit (readOnly, array 0..2 de AdminSceneImagesFit {model, location=us-central1, imagesFit 0..111}); imagesFit = floor(max(0, 5_000_000 - gastoAcumuladoMes)/coste(par)); 0 = tope alcanzado. Sin USD, sin datos personales, items intacto. Cita EDGE-009-036, D9-21, REQ-CFG9-004, Anexo A 3.10.0.
- change_note_1_5_0 añadida; version 1.5.0 DRAFT, APPROVED fuera. Sin src/tests, sin [x], sin commit.

## 2026-11-23 — Architect: correccion de texto 1.5.0 (oracle FAIL documental)
- admin.openapi.yaml: imagesFit.description (l.820) y change_note_1_5_0 (l.21) sin cifras de dinero (quitados 45_000, 5_000_000, USD/micro-USD, SCENE_MONTHLY_CAP_MICRO_USD).
- Forma, enums, required y version 1.5.0 DRAFT intactos. YAML parsea OK; grep de cifras/USD = 0.
- Sin [x], sin commit, sin push; src/ y tests/ intactos.

## 2026-11-24 — Architect: enmiendas 006 (Neo N2) rama fix/006-escena-defectos-uso-real
- (1) INV-ESC6-010/017 + REQ-ESC6-026: biografía saneada (sanitizeBiography) en prompt con y sin foto (SceneSpecPet.bio / PET_BIO_BLOCK, PET_BIO_RULE); noticeVersion '3' / 'gemini-api-3'. (2) REQ-ESC6-034: enfriamiento 60 s solo tras SUCCEEDED; 0 s tras FAILED/CANCELLED; topes 3/24h y 12/24h intactos. (3) Nuevos REQ-ESC6-039, INV-ESC6-021, ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED (409), blockedReason GLOBAL_QUOTA_EXHAUSTED, puerto isExhausted sin consumo.
- Contratos DRAFT: scene-payload 1.1.0, scene 1.3.0, error-catalog 1.2.0, openapi 3.7.0; state-machine sin cambio. SC-ESC6-139..144; tasks Fase 15 T961..T968 (todas [ ]). compile-contracts OK; verify-traceability --feature 006 CUMPLE (251/251). Sin src/tests, sin commit.

## 2026-11-24 — Architect: T969 (documentar correcciones E/F/G/H de fix/006)
- tasks.md: T969 [ ] en Fase 15 (E contador «Actualizando…», F reloj real sin visibilitychange/INV-AUTH2-002, G prompt mixto IMG_n y PRESERVATION singular, H prueba estática Dockerfile); numeración, checkpoint y tabla (Fase 15 = 9, total 169) actualizados.
- spec.md: línea fechada 2026-11-24 en la nota de enmienda. Contratos intactos, sin recompilar. verify-traceability --feature 006: CUMPLE. Sin src/tests, [x] ni commit.

## 2026-11-24 — Architect: T968 cerrada documentalmente (C-1 y C-2)
- spec.md: INV-ESC6-010 + condición C-1 (biografía solo con PET_PHOTOS vigente del propietario en driver real; simulado sí; restricción adicional); nota de enmienda 2026-11-24 con línea de C-1/C-2 (aviso v3 §4 y §6, REQ-ESC6-026 sin cambio de versión).
- tasks.md: T968 con avance C-1/C-2; sigue [ ] (firma de Neo). T969 confirmada con E/F/G/H. Contratos intactos, sin recompilar, sin src/tests/commit.

## 2026-11-24 — Architect: T970 (salida JPEG, REQ-ESC6-035)
- spec.md: REQ-ESC6-035 enmendado (JPEG, stripJpeg, CHECK aditivo SQLite/PG, .jpg, log INVALID_OUTPUT con MIME cerrado); EDGE-ESC6-029 alineado; línea fechada en la nota de enmienda.
- Contratos: scene.schema.json sin cambio (su enum de mime es la foto de ENTRADA, ya incluye jpeg). home-scene.openapi.yaml 3.7.0 -> 3.8.0 (ImageAttachment admite webp/jpeg y filename .png|.webp|.jpg). Sin recompilar (src/ intacto).
- tasks.md: T970 [ ] (Fase 15, conteo 10). verify-traceability --feature 006: CUMPLE. Sin src/tests/commit/[x].

## 2026-11-24 — Architect: enmiendas OBS-1/2/3 (acta oracle-006-consolidado)
- spec 009: REQ-PRO9-002/003, INV-PRO9-001, SC-009-029 enmendados (una línea por mascota con foto; PRESERVATION_BLOCK por mascota con {photoRef}->IMG_n; regla "From IMG_n: " sin marcador; incrementales una vez con "its reference photo"); línea en Registro.
- spec 006: REQ-ESC6-035 documenta la excepción APP14 "Adobe" de stripJpeg (12 bytes, sin datos personales); decisión OBS-3 en la nota de enmienda 2026-11-24. Contratos intactos, sin src/tests/commit/[x].

## 2026-11-24 — Architect: enmienda producción (fix/009-escena-prod-admin-global)
- Neo (N2): modelo gemini-3.1-flash-image-preview + global (75_000 µUSD) admitido; gemini-2.5-flash-image + us-central1 (45_000) se conserva; preview + us-central1 inválido. Global sin residencia regional fija; aviso con variante global y noticeVersion propia (reconsentimiento).
- Reinicio de cuota del admin: todas sus cuentas (sin hogar + hogares donde es propietario legal), conserva provider_call_started_at. Cuota del hogar R de M y fecha de renovación siempre visibles a quien puede generar.
- Spec 009: D9-27/D9-28 (IDs de decisión, no REQ, porque la compuerta exige evidencia en src/tests), SC-009-052..055, Fase 5c T1307..T1310 [ ] (111 tareas). Spec 006: nota de enmienda. Dictamen rama T1294 intacto (riesgo residual aceptado). verify-traceability 009 y 006: CUMPLE. Sin src/tests/contratos/commit/[x].

## 2026-11-24 — Architect: acta oracle 6d8420c (OBS-D, OBS-F, OpenAPI 1.6.0)
- spec 009: D9-27 (7) guardado atómico de pareja modelo/región (pareja única en tabla, CAS sobre ambas filas, 412, 2 auditorías mismo occurredAt sin valor, 422 sin pareja única). Decisión: If-Match solo de la clave editada; compañero verificado por CAS en la transacción. Sin cambio de contrato. OBS-F: referencia cruzada a D9-27 en REQ-CFG9-004 y fila D9-09.
- admin.openapi.yaml 1.5.0 -> 1.6.0 (MINOR): sceneImagesFit.location enum [us-central1, global], «hoy 2 pares válidos». Sin recompilar.
- tasks.md: T1311 (recompilar/alinear v35), T1312 (hogar ajeno, OBS-A); total 113. verify-traceability --feature 009: CUMPLE. Sin src/tests/commit/[x].

## 2026-11-24 — Architect: OBS-2 acta oracle 98448fa (OpenAPI admin 1.6.1)
- admin.openapi.yaml 1.6.0 -> 1.6.1 (PATCH, solo texto): descripcion de AdminParameterKey ajustada a D9-27 (2 pares validos, global sin dictamen pendiente); change_note_1_6_1. Sin cambio de enum ni tipos.
- spec.md: EDGE-009-046 anotada "sustituido por D9-27" (REQ-CFG9-004 ya lo tenia). Sin recompilar: src/generated/v35/api/openapi-types.ts (descripcion JSDoc) queda para /keymaker. Sin src/tests/commit/[x].

## 2026-11-24 — Architect: fix/009-escena-driver-selector-y-reset (D9-29, D9-30, D9-31)
- spec 009: D9-29 (selector único de modelo; región derivada: 2.5 ⇒ us-central1, 3.1-preview ⇒ global, gemini-api sin región; scene.provider_location sale del catálogo, sustituye el guardado atómico de pareja de D9-27 (7)), D9-30 (scene.provider_driver vertex|gemini-api en caliente, enrutador con caché <= 60 s, falla cerrado, 3 modelos en gemini-api, secreto argos-gemini-api-key por versión numérica), D9-31 (reinicio de 4 límites con limits_reset_at; scene_attempts y provider_call_started_at intactos); SC-009-056..060; notas en REQ-CFG9-004/006. Decisiones D9-xx (no REQ) por la regla de la compuerta.
- Contrato: admin.openapi.yaml 1.6.1 -> 1.7.0 (MINOR, DRAFT; scene.provider_location -> scene.provider_driver en AdminParameterKey; sceneImagesFit.location se conserva). Sin recompilar (T1313). Enmienda constitucional 009-C (3.10.0 -> 3.11.0) en BORRADOR: .specify/memory/audits/enmienda-009-C-borrador.md, sin tocar constitution.md ni firmar.
- tasks.md Fase 5d T1313..T1317 [ ] (118 tareas); nota de enmienda en spec 006. Traza 009 y 006: CUMPLE. Abiertos para Neo: costes oficiales de gemini-api (fail-closed en producción), closedWithoutCall 5 vs 20 (D9-25), semántica de run_state='failed', privacidad de gemini-api (/rama). Sin src/tests/commit/push/[x].

## 2026-11-24 — Architect: decisiones de Neo (a)(b)(c)(d) sobre fix/009-driver-selector-y-reset
- (a) closedWithoutCall = 20 confirmado: SC-009-059 y D9-31 (c) corregidos de 5 a 20 (D9-25, EDGE-009-043; sin cambio de código). (b) run_state='failed' -> NULL con current_attempt_id NULL; generating, scene_attempts y provider_call_started_at intactos (D9-31, SC-009-059).
- (c) 009-C APPROVED 3.11.0 verificada contra constitution.md. Contradicciones corregidas: D9-30 "en borrador" y (7) "bloqueante abierto/[verificar]" (ahora costes del Anexo A: 45_000/75_000/75_000 gemini-api; Vertex 2 pares); T1314/T1315 y línea de Fase 5d en tasks.md; spec 006 (nota 009-C "pendiente de firma", REQ-ESC6-037 (1) marcada sustituida, tope 20). Lista de modelos de gemini-api coincide con la constitución.
- (d) Compilación v35 desde OpenAPI 1.7.0 autorizada (anotado). OpenAPI sigue DRAFT (estado solo de Neo). verify-traceability 009 y 006: CUMPLE. Sin src/tests/commit/push/[x].

## 2026-11-24 — Architect: D9-32 retirada de gemini-3.1-flash-image-preview (chore/009-cierre-escena-prod)
- spec 009: D9-32 (preview retirado, 404 en Vertex global verificado en produccion; migracion PG 0023 / SQLite 0027); menciones normativas -preview -> sin sufijo en 009 y 006; historicas fechadas conservadas.
- Constitucion: preview fuera del Anexo A (tabla/lista) y de 009-C; firma intacta; linea fechada de retirada (Neo, Logos). OpenAPI admin 1.7.0 -> 1.7.1 PATCH (solo texto; sin enum con el preview).
- tasks: T1318..T1320 [ ] (121 tareas). verify-traceability 009 y 006: CUMPLE. Sin src/tests/commit/push/[x]/recompilar.

## 2026-11-24 Architect: correccion menor H-ORC-240b-2
- spec.md 009: L150 (nota "tras D9-32 son 2 modelos" + circularidad), L208 D9-09, L290 SC-009-052 (rechaza -preview y pares no listados), L296 SC-009-058 (duplicado). Sin tocar src/tests.

## 2026-11-24 — Architect: Feature 010 (Tipi identidad, legal, borde) — spec, plan, tasks
- Carpeta `specs/010-tipi-identidad-legal-borde/` (spec, plan, tasks T1401..T1442, research, data-model, quickstart); `.specify/feature.json` apunta a ella. Etiquetas `[GH:#65/#66/#67/#75/#33]` presentes en cada bloque y tarea; T1438..T1442 asocian el Linked PR por Issue.
- Orden: #65 -> #67 -> #66 -> #75 -> #33. Decisiones abiertas D10-01..D10-07 para Neo (renombre interno, /admin editable, spoofing XFF, Cloudflare manual vs Terraform, edad minima, placeholders legales, /acerca-de publica). Gates: /rama (#67,#75,#33), /trinity+/sentinels (#66,#33), /lock (T1402), /mouse una vez (T1403), /sati (#65,#67,#33).
- verify-traceability --feature 010: el script no tiene rama 010 y exige contracts/errors/error-catalog.json (ausente, no se crea sin N2): rc 2 "Fuente ausente". Tarea pendiente N2: ampliar script y crear contratos. Sin src/tests/commit/push/casillas marcadas.

## 2026-11-24 — Architect: decisiones D10-01..D10-07 APPROVED asentadas (010)
- spec.md: tabla «Decisiones de Neo» D10-01..07, todas `APPROVED` 2026-11-24 (spec sigue DRAFT). REQ-TIP10-005 no se implementa (D10-02, T1409 N/A tras T1403, sin marcar); EDG10-001 con ARGOS_TRUST_PROXY_HOPS 0..3 y nota EDGE-010-002; MEN10-001 con código de error. tasks.md: T1409, T1423, T1429 actualizadas; 0 casillas marcadas, 50 etiquetas [GH:#N] intactas.
- Creado contracts/errors/error-catalog.json 1.0.0 DRAFT (mínimo): ERR-MEN10-ADULT-DECLARATION-REQUIRED, ERR-ACE10-PHOTO-INVALID, ERR-ACE10-PRECONDITION-FAILED. JSON parsea. Sin recompilar. verify-traceability --feature 010: CUMPLE (70/70 IDs). Sin src/tests/commit/push.

## 2026-11-24 — Architect: enmienda 010 tras T1402 de /lock
- spec.md: H-06 (REQ-MEN10-002 vigente); EDGE-010-001..007 ampliados; formalizados EDGE-010-008..012 (011 con propuesta 20 000 caracteres); sección «Pendiente de decisión de Neo» con H-01, H-02, H-03 (dos opciones cada una, sin decidir). quickstart paso 4 y T1417/Bloque C corregidos (H-04: ARGOS_HOST=0.0.0.0 o prueba de unidad del parser).
- tasks.md: nuevas T1443 (EDGE-010-003, Bloque A) y T1444 (/acerca-de sin /auth/me y enlaces, H-05); T1411, T1416, T1418, T1422, T1428, T1429, T1432, T1404, T1408 ampliadas; total 44, 0 casillas marcadas. verify-traceability --feature 010: CUMPLE rc 0. Sin src/tests/commit/push.

## 2026-11-24 — Asiento de resoluciones de Neo en Feature 010 (H-01/H-02/H-03, tope body_markdown)
- Neo (Nivel 2, Logos) resolvió H-01=A (acceso directo *.run.app aceptado, anula REQ-EDG10-003 en ese camino), H-02=A (límite «por instancia y por IP real», sin tabla), H-03=A (adultDeclaration antes de consumir estado OAuth; 422 no lo consume), EDGE-010-011 = 20 000 caracteres.
- Editados: spec.md (REQ-EDG10-002/003, REQ-MEN10-001, SC-010-014..021, EDGE-010-002/005/008/009/010/011; sección «Pendiente» retirada y reemplazada por «Decisiones de Neo» APPROVED 2026-11-24), data-model.md (tope), tasks.md (T1416, T1418, T1419, T1422, T1428, T1429). Sin src/tests, sin [x], sin commit. H-04 confirmado.
- verify-traceability.sh --feature 010: CUMPLE (rc 0).

## 2026-11-24 — Feature 010: cierre de O-1 y O-2 (mouse T1403)
- O-1: spec.md cita `ERR-ACE10-PHOTO-INVALID` (422) en REQ-ACE10-002 y `ERR-ACE10-PRECONDITION-FAILED` (412) en REQ-ACE10-003.
- O-2: tasks.md expande rangos REQ/INV/EDGE/SC a IDs explícitos (18 líneas); se dejan intactas T1401..T1403 y T1409 (firmadas, incluidos sus rangos).
- verify-traceability --feature 010 rc 0; sin [x] nuevos, sin commit.

## 2026-11-24 — 010 Bloque B, T1412 (legal-texts.md)
- Redactado specs/010-tipi-identidad-legal-borde/legal-texts.md (DRAFT): bloques PRIVACIDAD y TÉRMINOS, tabla de verificación contra disco y resumen de puntos pendientes de validación legal (7).
- 4 placeholders literales (D10-06); ambos proveedores de IA (Vertex y Gemini Developer API) y biografía con consentimiento (009-C, aviso v3); cláusula 18+ y supresión (D10-05) con constancia de validación legal externa.
- Sin cifras de cuota/coste ni plazos de retención; retención del enlace /shared y de copias marcadas pendientes de validación (verificar en T1414).
- Sin src/tests, sin commit, sin [x]. verify-traceability --feature 010 ver registro.

## 2026-11-24 — 010 Bloque B: rangos SC y fecha en legal-texts (hallazgo T1411)
- spec.md líneas 53 y 119: `SC-010-007..013` expandido a 7 IDs explícitos (solo texto). tasks.md ya citaba IDs explícitos (T1411, T1413 sin rango).
- legal-texts.md: añadida fecha 2026-11-24 y nota «DRAFT hasta dictamen de /rama»; decisión de no publicar sin validación legal intacta.
- verify-traceability --feature 010 y --task T1411: ver registro. Sin src/tests, commit ni [x].

## 2026-11-24 — 010 legal-texts.md: correcciones del dictamen /rama (T1412/T1414)
- Solo legal-texts.md (DRAFT). §6: foto del hogar solo en desde cero, especie «otra», condición PET_PHOTOS (también sin foto), «no se copia en los registros de escena», región por modelo; §3: sub de Google, auditoría e intentos de escena; §7: caducidad 1/7/30, revocación, casillas; §8: cookies admin; §10: Google sin contraseña, respaldo opcional, hogar solo propietario.
- Bloques 18+ (§3, §11, Terms §3) condicionados a T1424. Menores: redacción provisional, sin acción de admin ni correo (pendiente Neo 2). Gemini API y clave: pendiente Neo 1. Plazos de copias: pendiente de verificación, sin cifras.
- Sin tocar scene-notice/notice, src/tests; sin commit/[x]. verify-traceability --feature 010 rc 0.

## 2026-11-24 — 010 T1412 cerrado con decisiones de Neo (Logos)
- legal-texts.md (DRAFT): clave de Gemini API = clave operativa de Tipi (Secret Manager, 009-C/D9-30), sin uso local ni clave propia (/privacidad §6, /terminos §7); menores = canal [CORREO DE CONTACTO / PRIVACIDAD] + eliminación directa en /cuenta, sin REQ ni botón; copias internas sin cifras («respaldos internos temporales con retención acotada que se purgan automáticamente»); aviso sin cambios (scene-notice.ts/notice.ts intactos).
- Hallazgos del dictamen ya incorporados (foto del hogar solo desde cero, Google sin contraseña, cookies admin, 18+ condicionado a T1424). tasks.md T1412: texto de estado REVIEW, sin [x].
- verify-traceability --feature 010 rc 0. Sin src/tests, commit ni push.

## 2026-11-24 — DEUDA-010-NOTICE (decisión de Neo vía Morpheus)
- spec.md: fila DEUDA-010-NOTICE en «Decisiones de Neo — H-01..» (scene-notice.ts v3→v4 diferido; líneas :52,:54,:68,:87,:101).
- tasks.md: línea sin casilla tras T1415 (cierre Bloque B). Sin src/tests, commit ni [x].

## 2026-11-25 — 010 spec: ipLimitKey y H-T1418-01..03 (autorizado por Neo en Logos)
- spec.md: REQ-EDG10-003 y SC-010-016 por clave normalizada ipLimitKey (IPv6 /64, IPv4 sin puerto, sin [ ] ni %zona, ::ffff: a IPv4, minúsculas, 'invalid') y tope duro por antigüedad en 5 mapas.
- Tabla de decisiones: H-T1418-01 APPROVED, -02 resuelto en código, -03 riesgo BAJO aceptado (runbook T1419). Dictamen trinity-010-T1418.
- tasks.md: solo nota; sin [x], commit ni push.

## 2026-11-25 — 010 SC-010-022..026 expandido y versión 18+ (hallazgos keymaker T1422/T1423)
- spec.md: `SC-010-022..026` (Independent Test de US4 y Success Criteria) expandido a 5 IDs explícitos, contenido normativo intacto; SC-010-023/024 dejan de salir «desconocido».
- `adult_notice_version` = SemVer N.N.N, constante única `ADULT_NOTICE_VERSION = "0.1.0"` mientras legal-texts.md sea DRAFT; 1.0.0 solo con aprobación de Neo. Registrado en spec.md (REQ-MEN10-001, H-ARCH-ADULT-VERSION) y legal-texts.md §0.
- verify-traceability --feature 010 rc 0; --task T1422 sin FAIL de desconocidos. Sin src/tests/contracts, sin [x], sin push.

## 2026-11-25 — 010 T1425: edad mínima 18+ y procedimiento ante cuenta de menor (REQ-MEN10-004)
- legal-texts.md (DRAFT) y páginas /terminos §3 y /privacidad §3 y §11: cláusulas 18+ sin condicionar (casilla «Soy mayor de edad (18+)» existe desde T1424), versión 0.1.0, sin fecha de nacimiento ni documento; cuentas anteriores intactas.
- Menores: contacto [CORREO DE CONTACTO / PRIVACIDAD] (previsto contacto@tipi.pet, placeholder intacto hasta T1437) y eliminación desde /cuenta; sin acción de administración. scene-notice y LegalLayout sin tocar.
- Pendiente /rama T1426: suficiencia de la declaración sin verificar edad, plazo de respuesta/supresión, conservación de la declaración, edad mínima por jurisdicción. verify-traceability --feature 010 rc 0, tsc 0, t1411 18/18. Sin [x], sin push.

## 2026-11-25 — 010 T1426: redacciones de /rama aplicadas (menores)
- Privacidad §3 (plazo de la declaración 18+), Privacidad §11 (sin documentos de identidad al revisar) y Términos §3 (eliminación desde /cuenta con condiciones de la sección 10), idénticas en legal-texts.md y en /privacidad y /terminos. Versión 0.1.0 DRAFT, 4 placeholders intactos, sin contacto@tipi.pet.
- No aplicado RAMA-T1426-01 (decide Neo). scene-notice y LegalLayout sin tocar. tsc 0, traza 010 rc 0, t1411 rc 0. Sin [x], sin push.

## 2026-11-25 — 010 deudas de menores y Google, versión 0.1.0 confirmada (decisiones de Neo en Logos)
- spec.md (tabla de decisiones): `DEUDA-010-MENOR-SUPRESION` (nunca DELETE manual en SQL; supresión por el caso de uso transaccional de /cuenta; ref. RAMA-T1426-01) y `DEUDA-010-LOCK-GOOGLE-MINOR` (H-01, H-02 BAJA, fuera de 010; ref. lock-010-T1426-google).
- legal-texts.md §0: 0.1.0 confirmada por Neo para DRAFT; 1.0.0 solo tras validación legal externa (T1437). tasks.md sin cambios míos (solo los [x] de Neo). Sin src/tests, sin push.

## 2026-11-25 — 010 dictamen T1428/T1429 antes de T1430 (3 puntos del keymaker)
- 413: opción (a) por convención (ERR-MEDIA-TOO-LARGE 004, ERR-BACKUP-PAYLOAD-TOO-LARGE 001/002): +ERR-ACE10-BODY-TOO-LARGE en catálogo 010 1.2.0 y about.openapi 1.0.1 (error-order y 413); compile --feature 010 rc 0 sin deriva en src/generated/api.
- Claves: `about/photo/<uuid-v4>` (excepción a INV-ARC-003, patrón 006); media-keys + guards (LIST_PREFIXES, RECONCILED_PREFIXES, 15 min); adaptadores memoria/GCS no cambian. Registrado en spec.md (H-ARCH-ACE-KEY).
- Foto siempre suma version y mapeo FST_ERR_CTP_BODY_TOO_LARGE→413 en /api/admin/about* confirmados (H-ARCH-ACE-413, -VERSION). traza 010 rc 0. Sin src/tests, sin [x], sin push.

## 2026-11-25 — 010 T1430: expansión SC-010-027..035 en spec.md
- Independent Test de la historia y línea de Success Criteria (#33) listan ahora los 9 IDs explícitos (mismo patrón que SC-010-022..026); 9 frases para 9 IDs, contenido normativo intacto. Mapeo ID-frase no inventado.
- verify-traceability --feature 010 --task T1430 rc 0 (antes rc 1) y --feature 010 rc 0. Sin src/tests, sin [x], sin push.

## 2026-11-25 — 010 dictamen OBS-3 de T1431: política de photoAlt con foto
- Opción (b): alt OPCIONAL; vacío con foto = imagen decorativa válida (WCAG 1.1.1, H67); la vista pública emite `alt=""` siempre presente. Motivo: la foto se sube por operación sin alt y el alt viaja en PUT de texto con If-Match; obligarlo bloquearía editar solo el texto y no hay operación de quitar foto. Aviso no bloqueante de la UI se mantiene.
- spec.md `H-ARCH-ACE-ALT`; about.schema 1.0.1 PATCH (solo descripción de AboutPhotoAlt); compile --feature 010 rc 0; traza 010 rc 0. Sin src/tests, sin [x], sin push.

## 2026-11-25 — 010 visto bueno a la excepción fetch de AboutPage (T1432 TRI-02, e384094)
- APROBADA: AboutPage.tsx tiene un único fetch (GET /api/about, credentials 'omit'), sin notifyActivity ni métodos de escritura; la guarda conserva toEqual exacto, así que otro archivo nuevo con fetch sigue fallando. Pública, sin sesión: no notifica actividad (INV-AUTH2-002).
- spec.md `H-ARCH-ACE-FETCH`. Observación: admin/about-api.ts (sesión, fuera de la guarda por ruta) no llama notifyActivity; no es objeto de este dictamen, se deja a oracle/keymaker si procede.
- security ui-invitation-logs rc 0 (9/9). Sin src/tests, sin [x], sin push.

## 2026-11-25 — 010 decisiones de Neo tras dictamen rama T1432
- spec.md: `DEUDA-010-ABOUT-DELETE-PHOTO` (foto = REEMPLAZO, retirada futura, contrato 1.8.0 intacto), `DEC-010-ABOUT-LEGAL-REVIEW` (abogado externo antes de T1437, pendiente legal, sin redactar), `DEC-010-E2E-SCHEMAVERSION` (3.2.0→3.3.0 autorizado), `NOTA-010-TIPI-FUENTE` (pendiente /sati,/keymaker antes de T1434).
- Sin src/tests, sin [x], sin push, sin stash.

## 2026-11-25 — 011 paquete SDD (spec, plan, tasks, contracts/README) desde claude/inbox-feature-011.md
- Creado specs/011-pulido-portal-hogares-admin/ (DRAFT): 9 bloques con [GH:#64,#72,#73,#63,#31,#59,#62,#74,#78], T1501..T1561; cada bloque con tarea [LOCAL] de prueba manual antes de compuertas y cierre con gh-project-sync; T1560 asocia Linked PR (Closes #N).
- spec.md: 13 decisiones pendientes para Neo (D11-01..13, 2FA = D11-02 sin decidir). Hallazgos: no existe tope de hogares; no hay avatar de usuario; vista publica excluye foto de mascota (invariante 005, contradice #31); no hay LLM de texto hoy; canal por el que se ve el prompt sin confirmar (echo del fake incrusta tEXt; T1520 lo audita).
- verify-traceability --feature 011 rc 2: el script no soporta 011 (exige contracts/errors/error-catalog.json y patrones de IDs; es script N2, no tocado). sync --dry-run reconoce los 9 Issues. Sin src/tests, sin [x], sin push, sin stash.

## 2026-11-25 — 011 enmienda documental por acta oracle db8eb75 (OBS-1..4)
- OBS-1: columna «Bloquea» de spec corregida (D11-01 T1524..T1531; D11-03/04 T1524,T1527; D11-06 T1507,T1508; D11-09 T1534,T1535). OBS-2: marcados «condicionado a D11-xx» STATE-ADM11-001, REQ-HOG11-001/004, US1, REQ-ALB11-001/002, SC-011-045, REQ-IA11-002, EDGE-011-008 (spec, plan, tasks, contracts/README).
- OBS-3: «Vertex AI» -> proveedor `vertex` o `gemini-api` (D9-30). OBS-4: nota en spec: SC individuales explícitos antes de T1511; trazabilidad 1:1 depende de error-catalog 011 y soporte del script (Nivel 2, Neo).
- Sin cambio de decisiones ni IDs, sin [x], sin src/tests, sin push.

## 2026-11-25 — Feature 011: acta T1501 y enmienda por directiva de Neo
- Creada `claude/decisiones-neo-011-2026-11-25.md` (D11-01..D11-13; D11-02 abierta hasta T1532).
- Enmendados `specs/011-pulido-portal-hogares-admin/{spec,plan,tasks}.md` (REQ condicionados reescritos, ADR sin condicional salvo 2FA, T1507 sin cambio, NFR-011-003/004 anclados en T1501/T1504). Sin commit, sin `[x]`.
- Compuertas: `verify-traceability.sh --feature 011` rc 0 (109/109); `verify-oracles.sh` rc 0. Pendiente auditoría de `/oracle`.
- 2026-11-25 /architect: ajustes documentales 011 por acta oracle D11 (ORA-1,2,3,5 aplicados; ORA-4 intacto para Neo): spec.md L4/L19-26/L102, plan.md L3/L13, tasks.md T1507 sin [N2]. Gates rc=0/0. Sin commit.
- 2026-11-25 /architect T1505 (D11-02 abierta): investigación 2FA en OIDC Google. Código no lee amr/acr/hd (solo auth_time); Google documenta amr condicional, no acr; opciones A/B/C/D presentadas; no verificado empíricamente. audits/architect-011-T1505-2fa-2026-11-25.md. Sin commit ni [x].
- 2026-11-25 /architect: hallazgos Fase 0 incorporados a 011 (spec/plan/tasks/contracts README). Lock EDGE-011-009,010,012,013,015..019; trinity H-2,3,4,5,7,8,9 (EDGE-011-003/004 corregidos); mifune MIF-011-01,02,05..09; merovingian MER-11-02..05. PENDIENTE DE NEO sin aplicar: F-03, F-05, F-11, H-1, H-6, MIF-03/04/10, MER-11-01, paginación D11-11, 2FA D11-02 (EDGE-011-011 y -014 reservados). Gates rc=0/0. Sin [x], sin commit.
- 2026-11-25 /architect: aplicó ORA-1..5 del acta oracle-011-fase0 como texto en spec/tasks/contracts README 011 (sin decidir Pendientes, sin [x], sin commit).
- 2026-11-25 /architect: enmienda documental 011 por directiva de Neo (Logos): F-03/EDGE-011-011, F-05/EDGE-011-014, F-11, H-1 (INVITED 72h), H-6, MIF-011-03/04 SÍ y 10 NO, MER-11-01, paginación 24 por mascota, D11-02=D (T1532 cerrada). Pendientes de Neo retirada de spec.md. Archivos: spec/plan/tasks/contracts README + acta. Gates rc=0/0. Sin [x], sin commit.
- 2026-11-25 architect: aplicadas ORA-1/2/3 (rótulo DERIVADA en spec REQ-ADM11-001/nota T1524, tasks T1524, acta; INVITED→DISABLED declarado). Sin commit/[x].
- 2026-11-25 /architect: K-1 (011 Bloque A) resuelto por diseño en presentación: quitar el conteo del visor en ShareLinks.tsx:93 (rótulo «Hogar compartido»); sin cambio de contrato 005; opción (b) servedPetCount diferida a Neo. Acta architect-011-K1-conteo-enlace-2026-11-25.md. Sin commit/[x].
- 2026-11-25 architect: enmienda documental 011 H-RAMA-03 en 008/spec.md REQ-UX8-003 (etiqueta IA junto a «Mi hogar»); sin commit/[x]; docblock HomeSceneImage.tsx intacto (código, /keymaker).
- 2026-11-25 architect: T1520 acta de superficies del prompt (14 superficies; única viva = tEXt del eco S1; D-1 pendiente sobre inputs_snapshot) en .specify/memory/audits/architect-011-prompt-superficies.md; sin commit/[x].
- 2026-11-25 architect: enmienda ORA-1/2/3 Bloque C: REQ-IA11-004 (D-1/Q1/Q3, v2), ORA-2 pendiente de ratificación de Neo, DEUDA-011-RETENCION-CONSOLA en EDGE-011-018, acta Neo y tasks.md; sin commit/[x].
- 2026-11-25 architect: T1524 contratos de roles 011 (admin.openapi 1.8.0, admin-delegate.schema, STATE-ADM11-001, catálogo 1.1.0 +10 ERR-ADM11-*, anexo matriz+DDL; migraciones 0031/0027 solo diseño) + fix ERR_ID_011 en verify-traceability; trazabilidad 011 rc=0, oráculos rc=0, compile-contracts 011 no aplica (rc=2); acta architect-011-T1524-roles-contratos-2026-11-25.md; listo para REVIEW, sin commit/[x].
- 2026-11-25 architect: ORA-2 aplicada (T1524): letras unicas (a)-(h) de derivadas en acta, openapi, schema, anexo, maquina; schema (g)->(b); (g) y (h) rotuladas DERIVADA. Solo etiquetas. gates rc=0/0. Sin commit/[x].
- 2026-11-25 /architect: spec 011 define SC-011-022,023,026..034 (derivados de H-1..H-9, F-03, EDGE-009..011, STATE-ADM11-001); T1525 declara ERR-ADM11-LAST-SUPER-ADMIN estática+carreras (DERIVADA, Neo). Sin commit.
- 2026-11-25 [architect] ORA-1/ORA-2 T1526-T1527: DERIVADA (i) rotulada en spec.md (REQ-ADM11-006, EDGE-011-019) y anexo; anexo sincronizado con DDL 0031/0027 (UNIQUE parciales). DDL intacto. Sin commit.
- 2026-11-25 architect: directiva Neo (Logos iter 228): (i) ratificada; D-1..D-4, DEUDA-011-PURGA-DELEGADOS y DEUDA-011-PRIVACIDAD-DELEGADOS escritas en spec.md (REQ-ADM11-003, NFR-011-002), anexo y acta decisiones-neo-011. Solo texto. Sin commit/[x].
- 2026-11-25 [architect] ORA-1 aplicada (solo texto): decisiones-neo-011 sección «Derivadas ratificadas por Neo (Logos iter 226)» con (a)-(h); retirada etiqueta DERIVADA en spec.md (86, 96), annex (13, 39, 43, 71) y tasks.md T1524. Quedan sin tocar: JSON/YAML de contratos (regenerarían src/generated, drift) y la DERIVADA H-6 de T1525 (no lettered, no ratificada). verify-traceability rc=0, verify-oracles rc=0.
- 2026-11-25 [architect] T1534: enmienda MINOR 3.5.0 (getSharedPetAvatar) en OpenAPI/spec(ENM-005-3.5.0)/README de 005 y T1534 marcada ratificada en tasks 011; solo texto, clinical-summary/t750/t770/t778 intactos; traza 005/011 y oracles rc=0; acta .specify/memory/audits/architect-011-T1534-avatar-005-2026-11-25.md. Pendiente dictamen /rama+/trinity. Sin commit.
- 2026-11-25 [architect] T1534 Logos iter 232: opcion A (REQ-VET-006, INV-005-002 enmendados), opcion C (SharedSummaryView.petIds opcional, share-link 1.2.0), condicion TR-1 (strip en cada lectura, 404 fail-closed) en spec 005, OpenAPI 3.5.0, schema, README. Solo texto; src/generated, t750/t770/t778 intactos. traza 005/011 y oracles rc=0, drift 13/13. Acta architect-011-T1534-avatar-A-C-2026-11-25.md. Sin commit/[x].
- 2026-11-25 [architect] ORA-1 (media) corregida: T1534 en tasks 011 cita ENM-005-3.5.0 + REQ-VET-006/INV-005-002 de 005 en vez de REQ-VET-014 inexistente; solo esa referencia, T1534 sigue sin [x]. verify-traceability --feature 011 rc=0. Sin commit.
- 2026-11-25 [architect] T1534 aclaraciones /trinity R-1 (TR-4 petId alcance/NIL, storage.get condicionado), R-2 (ignora Cookie/Authorization, sin Set-Cookie), R-3 (404 si falta objeto o saneado falla; 500 solo MediaStorageUnavailableError) en spec 005 ENM-005-3.5.0 y OpenAPI getSharedPetAvatar; traza 005 rc=0, oracles rc=0; acta actualizada; sin generated/tests/estados/[x]

## 2026-11-25 architect T1534 correccion RES-1/RES-3 (ENM-005-3.5.0)
- 500 por almacenamiento caido retirado: todo fallo de lectura/saneado = 404 uniforme (TR-1, Neo iter 232); 500 solo para auditoria fail-closed con nosniff+CSP; RES-3 frase anadida; RES-2 pendiente de Neo con texto propuesto en acta. Gates trace005/oracles rc 0.

## 2026-11-25 — T1534 corrección RES-1 verificada en disco
- Aplicado en share-links.openapi.yaml: 500 de getSharedPetAvatar sin MediaStorageUnavailableError (solo errores no relacionados con avatar, p. ej. auditoría fail-closed); añadidas cabeceras NoSniff y ApiCsp al 500.
- Acta architect-011-T1534-avatar-A-C corregida: verificación tras re-auditoría de /rama.
- YAML válido (ruby+node), verify-traceability --feature 005 rc 0, verify-oracles rc 0. Sin tocar 004, src/generated, t750/t770/t778, estados ni [x].

## 2026-11-25 — T1534 RES-2 aprobada por Neo (Logos iter 234)
- Incorporada excepción acotada a REQ-AVA-002 (004 intacta) en spec.md ENM-005-3.5.0 regla 4 y en descripción OpenAPI getSharedPetAvatar, texto exacto de Neo.
- Acta architect-011-T1534-avatar-A-C: sección «RES-2 aprobada (Neo, Logos iter 234)».
- YAML ok, traceability 005 rc 0, oracles rc 0. Sin estados ni [x].

## 2026-11-25 — R-1 Trinity T1535 (ENM-005-3.5.0 regla 2)
- Corregido solo texto en spec.md y OpenAPI getSharedPetAvatar: <img src> mismo origen, no-referrer, sin srcset; servidor ignora Cookie/Authorization, sin Set-Cookie; credentials:'omit' solo en cliente fetch.
- Compuertas: traceability 005 rc 0, oracles rc 0. Acta architect-011-T1534 actualizada.

## 2026-11-25 — Decisiones Neo iter 240 (Bloque G, Feature 011)
- spec.md: SC-011-046..052 desglosados como IDs explícitos (permisos/miembro activo, asignación vigente y salida, mascota en dos hogares, solo PHOTO, 24 por mascota, orden estable, sin contrato nuevo y Cache-Control private); mismo alcance de T1543.
- tasks.md: sección «Deuda formal» con TECHDEBT-011-ALB-O1, -O2, -OBS4, -TAB320 (OPEN, sin [x]); ninguna marca [x] tocada (T1545 sigue [ ]).
- Compuertas: traceability --feature 011 rc 0 y --task T1543 rc 0. Pendiente: otros rangos (ver registro).

## 2026-11-25 — T1548 tope de hogares (Bloque H, #74)
- Catálogo 011 → 1.2.0: +ERR-HOG11-HOUSEHOLD-LIMIT-REACHED (409, convención de límites/estado). spec.md +INV-HOG11-001; tasks.md Dep de T1548/T1549 mapean INV/ERR (sin [x]).
- MAX_HOUSEHOLDS_PER_USER = 5 NO escrita en app-config.ts (H-01 sin commit): especificada en acta para keymaker.
- compile 011 OK (src/generated/v37 actualizado); traceability --feature 011 CUMPLE; --task T1549 PENDING esperado. Acta architect-011-T1548-tope-hogares-2026-11-25.md.
- 2026-11-25 [architect] spec 011: desglosados SC-011-054..056 como bullets tras SC-011-053 (tope crear/aceptar; conserva y libera; carreras). traceability --feature 011 rc 0; --task T1549 solo PENDING @implements src/ (T1550). Acta §6. Sin [x].

## 2026-11-25 — D11-13 = C (Bloque I #78, Neo Logos iter 244)
- Solo texto: acta de decisiones (enmienda), spec.md (REQ-PRF11-001/002, INV-PRF11-001, D11-13, SC-011-057..062 en bullets; EDGE-011-012/013 y MER-11-04/05 N/A con nota), tasks.md (Bloque I, T1553..T1557 sin picture/SSRF). Sin [x].
- Acta architect-011-D11-13-C-bloqueI-2026-11-25.md. traceability --feature 011 rc 0; oracles rc 0.

## 2026-11-25 — T1553 avatar de usuario (Bloque I, #78; D11-13 = C)
- Decision: columnas `avatar_version`/`avatar_object_id` en `users` (migraciones 0032 SQLite y 0028 Postgres, diseñadas en el anexo, sin escribir; separadas de #63). Clave `users/<uuid>/avatar/<uuid>` como excepcion de INV-ARC-003.
- Archivos: contracts/openapi/user-avatar.openapi.yaml, schemas/user-avatar.schema.json, errors/error-catalog.json 1.3.0, user-avatar-annex.md, tasks.md (nota T1553/T1554), src/generated/v37 recompilado.
- Hallazgo: codegen toma un solo openapi (admin.openapi.yaml); user-avatar.openapi.yaml sin tipos de rutas generados.
- Compuertas: traceability feature 011 rc0; oracles rc0; task T1553 rc0 (evidencia PENDING hasta T1554/T1556). Acta .specify/memory/audits/architect-011-T1553-avatar-contrato-2026-11-25.md

## 2026-11-25 — T1555 consolidación de dictámenes (Bloque I, #78)
- Decision: Trinity H-1/H-2/H-3/H-5/H-6/H-7/H-8/H-9 y Rama H-04/H-02(prueba) incorporados como precisiones de texto (sin cambio de versión; DRAFT). H-02 caducidad, H-4, H-05 y H-03 quedan pendientes de Neo.
- Archivos: contracts/openapi/user-avatar.openapi.yaml, contracts/user-avatar-annex.md (§4.1/§4.2), tasks.md (notas T1554/T1556), acta architect-011-T1555-consolidacion-2026-11-25.md.
- Compuertas: traceability --feature 011 rc0; verify-oracles rc1 por 2 oráculos débiles en tests/integration/media/t1554-avatar-usuario-motores-011.spec.ts (líneas 155 y 182), ajeno a este cambio (no editado).

## 2026-11-25 — Decisiones de Neo iter 248 aplicadas (Bloque I, #78)
- Decision: 1A caché `private, max-age=300`+`Vary: Cookie`; 2A saneado por lista blanca; 3A `ENM-004-MINOR` en spec 004; H-03 `DEUDA-011-LEGAL-AVATAR-PERFIL` OPEN.
- Archivos: contratos/anexo/openapi avatar 011, tasks.md 011, specs/004/spec.md; actas `architect-011-decisiones-neo-iter248-2026-11-25.md` y `architect-004-ENM-004-MINOR-2026-11-25.md`.
- Compuertas: traceability 004 rc0, 011 rc0; oracles rc1 (2 débiles t1554, /keymaker).

## 2026-11-25 — Correcciones de texto R-1/R-3 de /trinity sobre T1556 (Bloque I, #78)
- R-1: anexo user-avatar §2 y ENM-004-MINOR de 004 alineados a 15 min (antes 24 h en el anexo); nota de que la fila INTENT protege la subida en vuelo.
- R-3: anexo §1 anota que PG 0028 usa ADD CONSTRAINT NOT VALID + VALIDATE (convención 0016/0024). Solo texto; sin src/, estados ni [x].

## 2026-11-25 — Diagnóstico feedback Neo 011: foto en informe y pestaña «Compartir» en ficha
- Foto #31: cadena (BD, petIds, URL, SharedSummary) correcta; causa = driver de medios `memory` en dev (`.env` sin ARGOS_MEDIA_DRIVER) + reinicios de `tsx watch` borran los bytes aunque `avatar_version` siga en BD (Mara v17). No es defecto de implementación; es datos/entorno.
- Compartir: hoy en `mediaSlot` de PetsPage (pestaña «Historial / Archivos», PetDashboard.tsx). Sin requisito previo en 011/005; propuesta REQ-PET11-001 aditiva, solo UI, sin contratos.
- Entregable: .specify/memory/audits/architect-011-feedback-neo-compartir-foto-2026-11-25.md. Sin cambios en src/specs/datos.
- 2026-11-25 [architect] REQ-PET11-001 + SC-011-063 en spec 011; T1562..T1565 en tasks (sin [x]); acta de Neo actualizada (T-NEW-B pendiente). verify-traceability --feature 011 rc 0; verify-oracles rc 0. Solo documentación.
- 2026-11-25 [architect] REQ-PET11-002 + SC-011-064 en spec 011 (pestaña Álbum propia en ficha, feedback Neo); T1566..T1569 en tasks (sin [x]); decisiones-neo actualizado. Solo documentación.

## 2026-11-25 — Diagnóstico feedback Neo 011: pestañas «Mascotas» y «Resumen» del Hogar
- Causa: `PetRow` en HouseholdsPage.tsx (l.249) recorta a id/name/ownerUserId; el endpoint ya entrega `PetCardView` completo (especie, raza, sexo, edad, peso, alertas, dueño, avatarVersion). Todo llega sin cambio de contrato ni petición extra (imagen de avatar = proxy existente).
- Sin fuente hoy: última actividad y próximos registros con fecha (excluidos). Privacidad: Lector ya ve estos datos en «Mis mascotas»; sin exposición nueva; invitaciones pendientes solo llegan a propietario/gestor.
- Entregable: .specify/memory/audits/architect-011-feedback-neo-datos-hogar-2026-11-25.md (A recomendada, B sin avatar, C con navegación). Sin cambios en src/specs/contratos.

## 2026-11-25 — Opción B datos extra de Hogar (REQ-HOG11-008)
- Decisión de Neo (terminal): opción B. Añadidos REQ-HOG11-008 y SC-011-065 en spec.md, T1570..T1573 en tasks.md (sin [x]) y nota en decisiones-neo-011.
- Solo documentación; sin src/, contratos, H-01 ni 005. verify-traceability --feature 011 rc 0; verify-oracles rc 0.

## 2026-11-26 — Feature 012 (Multidueño, Microchip y Cuidador): paquete SDD inicial en DRAFT
- Entrada: `claude/inbox-feature-012.md` ([GH:#22], [GH:#23], [GH:#26], [GH:#32], [GH:#81]); la directiva citaba inbox-011, se usó el de la 012.
- Creado `specs/012-multiduenio-microchip-cuidador/{spec,plan,data-model,research,quickstart,tasks}.md` y `contracts/README.md` (contratos sin redactar a propósito: dependen de decisiones abiertas). 5 historias, 5 bloques, 66 tareas T1601..T1714 sin `[x]`, cada una con `[GH:#N]` y campo `Linked PR: _pendiente_`; prueba local `[LOCAL]` antes de las compuertas en cada bloque.
- Hallazgos de premisas: microchip es único solo por propietario (002 excluyó unicidad global); no existen rutinas/medicinas/paseos ni teléfono ni alergias estructuradas ni generación de QR; `verify-traceability.sh` no reconoce `--feature 012` (T1609).
- Decisiones pendientes de Neo: D12-ORDEN y D12-01..D12-21 como preguntas numeradas en spec.md. Sin tocar src/, contratos LOCKED/APPROVED, H-01, ni scripts. Sin commit ni push. Dry-run de gh-project-sync lee 5 issues (#22 24, #23 23, #26 23, #32 24, #81 22 tareas).

## 2026-11-26 — Feature 012: resoluciones Nivel 2 de Neo aplicadas (D12-ORDEN y D12-01..21 cerradas)
- Aplicadas en specs/012 (spec, plan, tasks, data-model, quickstart, research, contracts/README); la sección de decisiones abiertas de spec.md se reemplazó por la tabla de resoluciones. D12-17 = B: codificador QR propio sin dependencias; corregido rango de versiones QR a 1-6 (106 bytes) porque 4-M (62 B) no cabe con token de 43 caracteres.
- Acta: claude/decisiones-neo-012-2026-11-26.md (enmiendas pendientes ENM-002-MINOR-012, ENM-002-MINOR-012-CHIP, ENM-005-MINOR-012 + anexo de disputas /admin; 7 puntos de detalle para auditorías). Nuevo error ERR-QR12-ACTIVATION-REQUIREMENTS.
- Sin [x], sin APPROVED/LOCKED, sin tocar src/, contratos aprobados, H-01 ni specs/005/tasks.md; sin commit ni push. Siguiente: auditorías previas /trinity, /rama, /maggie, /lock, /merovingian, /mifune.

## 2026-11-26 — Feature 012: pase único de resoluciones de Fase 0 (Neo-A..Neo-Q) aplicado en DRAFT
- Aplicadas las resoluciones A-Q de Neo y las 6 actas de Fase 0 (maggie, rama, lock, merovingian, mifune, trinity) en specs/012: spec, plan, data-model, tasks, research, quickstart y contracts/README. Tabla única `owner_requests` con versión por mascota; sucesión del principal; chip sin migración (split de error); QR 6-M, auto-OFF, token una sola vez; INV-OWN12/CHP12/QR12/VET12, EDGE-012-023..050, SC-012-071..090.
- Enmiendas redactadas como pendientes (no escritas aún como anexos): ENM-002-MINOR-012, ENM-002-MINOR-012-CHIP (split de error), ENM-005-A (Bloque A), ENM-005-E (Bloque E). `D12-08`/`CHIP_CONFLICT` retiradas; `CHIP_TIMING_TOLERANCE_MS` retirada.
- Acta de Neo ampliada con adenda A-Q, decisiones de Nivel 1 y puntos sin resolver. Sin [x], APPROVED/LOCKED, H-01, terraform, package.json ni specs/005/tasks.md; sin commit ni push.

## 2026-11-26 — Feature 012: pase correctivo N2-R1..N2-R5 y residuales de re-auditorías (DRAFT)
- Aplicadas N2-R1..R5 de Neo y los residuales de /lock (R-01..R-15), /trinity (R-01..R-09) y /rama (R-01..R-10) en specs/012: spec (REQ-OWN12-006/009/011, REQ-CHP12-003/004/005/008/009, INV-OWN12-006/007, INV-CHP12-009, EDGE-012-051..065, SC-012-091..110, NFR-012-010), data-model (anclas, reserva derivada, moot_reason, prórroga única, rejected_by/approver_set seudonimizados), plan (ADR-012-12/13, riesgos 12-14), tasks (T1626, T1627, T1646, T1647, T1685), quickstart, research y contracts/README.
- Acta de Neo ampliada con adenda N2-R (registro R-01..R-15 y mapeo trinity/rama). Divergencia registrada: trinity propuso 5 por usuario, Neo fija 10. Decisiones Nivel 1 a confirmar: variante PRINCIPAL_ABSENT, revalidación por sujeto/solicitante/disparador, reserva del chip derivada (sin tabla), preferencia del reclamante tras liberar la reserva sin decidir.
- Sin [x], APPROVED/LOCKED, commit ni push; sin tocar src/, contratos aprobados, H-01 ni specs/005/tasks.md. Siguiente: /trinity y /rama (revisión dirigida R-02, R-03, R-09) y luego /mouse una sola vez.

## 2026-11-26 — Feature 012: pase de texto trinity C-1..C-5 y rama R-A2/R-A4/R-A5 (DRAFT)
- Aplicado en specs/012 (spec, data-model, tasks): C-1 bloqueo ampliado, reevaluación única y lock_timeout (REQ-OWN12-011, NFR-012-008, SC-012-095); C-2 comprobador único de reserva y precondiciones de apertura (REQ-CHP12-004, INV-CHP12-009, T1646, SC-012-111..113); C-3 orden usuario→IP→global, atomicidad e importación (REQ-CHP12-005, SC-012-100/117, T1640); C-4 disparador sellado, expediente, 404 uniforme, target_response (REQ-OWN12-009, T1627, SC-012-114/115); C-5 designación inválida (REQ-OWN12-006, SC-012-094).
- rama: R-A2 (evidencia dato personal), R-A4 (HMAC no es anonimización), R-A5 (frase de alergias en REQ-QR12-006 + SC-012-116). Nuevos EDGE-012-066..069 y SC-012-111..117.
- 7 pendientes de decisión N2 (P-1..P-7) con marcador visible en spec y data-model y sección nueva en la adenda claude/decisiones-neo-012-2026-11-26.md. Sin [x], APPROVED/LOCKED, contratos, commit ni push.

## 2026-11-26 — 012 pase final P-1..P-7 y contratos del Bloque A (DRAFT)
- Aplicadas las resoluciones de Neo P-1..P-7 en spec.md, data-model.md y tasks.md; eliminados todos los marcadores [PENDIENTE DE DECISIÓN N2 — P-n]; adenda claude/decisiones-neo-012-2026-11-26.md con P-1..P-7 resueltos. Constantes nuevas: DISPUTE_MAX_OPEN_DAYS=60, DISPUTE_ABSENCE_RETENTION_DAYS=90; disputa vencida = EXPIRED sin cooldown.
- Redactados en specs/012-.../contracts (DRAFT, nada APPROVED): errors/error-catalog.json 0.1.0 (22 códigos ERR-OWN12/CHP12/CAR12/QR12/VET12), schemas pet-co-owner y owner-request, state-machines co-owner (STATE-COOWN12-001) y owner-request (STATE-OWNREQ12-001), openapi/co-ownership.openapi.yaml, co-ownership-rbac-annex.md (ENM-002-MINOR-012, T1611) y enm-005-a-annex.md (T1624). Derivados para Neo: ERR-OWN12-APPROVAL-PENDING/LAST-OWNER/RETRYABLE y ERR-QR12-CONSENT-REQUIRED.
- Hallazgo para /mouse: el texto literal de INV-HOUSE-004 (001) es visibilidad por membresía; la regla «dueño miembro ACTIVE del hogar» citada en T245/T247 de 002 no figura con ese ID (anexo §5). verify-traceability --feature 012: rc=0 (295/295) tras mapear trazas en tasks.md. Sin [x], sin commit, H-01 y 005 intactos.

## 2026-11-26 — 012 cierre D-1..D-3 de /mouse T1608 (DRAFT)
- D-1/D-2: spec.md (líneas 15 y 199) y tasks.md T1611 ya no usan INV-HOUSE-004 para la regla de hogar ni dicen «pendiente de /mouse»; ahora citan REQ-OWN12-007 y co-ownership-rbac-annex.md §5.
- D-3: anexo §5 cita REQ-OWN-001 y REQ-HOUSE2-003 de la 002 por su texto real; la poda en expulsión/abandono se marca como lectura de T245/T247. INV-HOUSE-004 solo aparece para decir que no se usa; ID propio de 012 pendiente de decisión de Neo. verify-traceability --feature 012 rc=0.

## 2026-11-26 — 012 T1612: cierre de hallazgos de /trinity (DRAFT)
- Aplicados H-01,H-03..H-08,H-10..H-15 en owner-request/pet-co-owner schema, OpenAPI (CsrfForbidden, 409 STALE, 429/503, orden autorización→bloqueo), error-catalog, spec, data-model, tasks T1623/T1625 y enm-005-a §2.2; sin [x], APPROVED ni LOCKED; sin git add/commit.
- Pendientes N2 visibles (no aplicados): H-02 y H-09; H-16 anotado en claude/decisiones-neo-012-2026-11-26.md con reconciliación propuesta para Neo.
- Nota: 001 fija username maxLength 30 y los esquemas 012 dicen 32 (señalado en pet-co-owner.schema.json para T1613).

## 2026-11-26 — 012 T1612: resoluciones de Neo H-02, H-09, H-16 (DRAFT)
- H-02 (a): todo intento cuenta en CO_OWNER_INVITES_PER_USER_PER_DAY antes de resolver el username, sin filas ficticias, residual aceptado como REQ-HOUSE2-001; actualizados REQ-OWN12-002, INV-OWN12-004, SC-012-075. H-09: ABSENCE_MIN_INACTIVE_DAYS=14 y solicitudes secuenciales (DELETE_PET no cuenta) en REQ-OWN12-009, SC-012-091..093, EDGE-012-056/057, data-model, T1627.
- H-16: ENM-002-MINOR-012 y ENM-005-A APPROVED (Neo 2026-11-26) alineados en cabeceras de anexos, contracts/README y tabla §1; contratos maquina siguen DRAFT. Marcadores PENDIENTE eliminados de spec, data-model y adenda.
- verify-traceability --feature 012 rc=0 (CUMPLE). Sin [x], sin firmas, sin git. Pendiente: /trinity re-verifica H-01..H-08; schemas/error-catalog aun no incorporan ABSENCE_MIN_INACTIVE_DAYS.
- 2026-11-26 architect: alineacion H-09/H-02 tras re-verif T1612: ABSENCE_MIN_INACTIVE_DAYS=14, secuencialidad y exclusion DELETE_PET en schema, error-catalog, machine, openapi, spec REQ-OWN12-009 (+residual vacaciones, precedencia), REQ-OWN12-002 y tasks T1625/T1627.
- DRAFT, sin [x], sin APPROVED/LOCKED, sin git. Cambios 1-7 de /trinity aplicados.
- Pendiente: /trinity cierra reservas H-02/H-07/H-09; T1627 fija sesion activa.

## 2026-11-26 — T1613 desviaciones de keymaker (errata data-model 012)
- Decisiones: tabla canonica pet_assignments; marcas de tiempo TEXT ISO UTC (excepcion documentada, contadores siguen INTEGER); CHECK de vida de message/target_username_sealed/target_response se mantienen. Reunidas en specs/012-multiduenio-microchip-cuidador/data-model-errata-T1613.md (DRAFT, MINOR) porque data-model.md y el anexo RBAC estan APPROVED y no se editan.
- compile-contracts.sh no admite --feature 012: la recete exacta (caso 012, CONTRACT_FILES, bloque de ensayo 004..012 hacia v38, v38 en listas foraneas) se entrega a keymaker para T1616; pruebas rojas T1614/T1615 pueden seguir, firmas se fijan en T1616.
- Sin git, sin [x], sin tocar src/ ni tests/, H-01 ni specs/005.

## 2026-11-26 — Fusion de la errata T1613 (E-1..E-3) en data-model.md (aprobada por Neo, Nivel 2)
- E-1: pet_household_assignments -> pet_assignments en data-model.md, plan.md, spec.md (REQ-OWN12-007) y co-ownership-rbac-annex.md (tasks.md T1613 ya lo traia); E-2: 14 columnas de instante pasan a TEXT ISO UTC, regla transversal nueva, tope de 60 dias de frozen_until pasa a regla de dominio.
- E-3: CHECK de vida en owner_requests: target_username_sealed solo PENDING, message PENDING/UNDER_REVIEW, target_response UNDER_REVIEW; terminal anula las tres en el mismo UPDATE. data-model.md sigue APPROVED; errata marcada FUNDIDA (conservada, linea de target_username_sealed corregida).
- verify-traceability.sh --feature 012 rc=0 (CUMPLE). Sin git, sin [x], sin tocar src/, tests/, H-01 ni specs/005.

## 2026-11-26 — B-3 de /keymaker (T1616): errata DRAFT del codigo de validacion 012
- Verificado: catalogo 012 hereda ERR-VALIDATION (inexistente en 001..011) y openapi 012 promete 400 en 5 operaciones; real = ERR-SCHEMA-VALIDATION-FAILED 422 (004). strictRequired relajado por 2 ramas de CreateOwnerRequest.
- Escrito contracts/errata-T1616-B3.md (DRAFT, sustituciones S1..S8, clasificacion errata y no MINOR, impacto T1617). Contratos APPROVED sin editar.
- Pendiente de Neo: firmar S1..S7, elegir eliminar (S8) o documentar la relajacion Ajv, y confirmar 422 para el caso de unico propietario. Sin git, sin [x], sin tocar src/tests/H-01/005.

## 2026-11-27 — Errata T1616-B3 aplicada en disco (S1..S8, aprobada por Neo)
- S1/S2: error-catalog.json 012 sin ERR-VALIDATION (inherited y change_note usan ERR-SCHEMA-VALIDATION-FAILED). S3: README de contratos. S7: spec.md (REQ-CHP12-002, EDGE-012-010).
- S4/S5: co-ownership.openapi.yaml prosa 400->422 ERR-SCHEMA-VALIDATION-FAILED y 5 respuestas '400'->'422' (Problem).
- S6/S8: owner-request.schema.json descripciones 422; ramas allOf de CreateOwnerRequest con properties.targetUserId:true (compila con strictRequired activo, sin cambio semantico).
- Errata sigue APPROVED. Trazabilidad 012 rc=0. Pendiente keymaker: retirar waiver en compile-contracts.sh y SDD_AJV_STRICT_REQUIRED=false en codegen.mjs.

## 2026-11-27 — errata RES1 (OWNER_REQUEST por usuario)
- Neo aprobó N2 la opción (a): tope 10/día por usuario, no por mascota (rate_limit_events sin pet_id).
- Renombrada la constante a OWNER_REQUESTS_PER_USER_PER_DAY en spec.md:419 y co-ownership.openapi.yaml:16.
- Creada contracts/errata-RES1-owner-request-por-usuario.md (APPROVED). verify-traceability --feature 012 rc registrado.
- Pendiente keymaker: renombrar en feature-012-limits.ts y sliding-window-rate-limiter.adapter.ts.

- 2026-11-27 [architect] H-K1 (T1619): redactada contracts/propuesta-UI-H-K1.md (DRAFT), opciones A ocultar / B Pedir; recomiendo A (REQ-OWN12-004, INV-OWN12-004).
- spec.md no contiene regla de permisos de UI; solo referenciada, sin cambios. tasks.md, src/ y H-01 intactos.
- Pendiente: decision de Neo (Nivel 2); tras APPROVED numerar tarea nueva y enmienda si aplica. Sin commit.

## 2026-11-27 — Errata APPROVAL-PENDING + H-K1 quickstart + S-4/S-07/S-08 (mision morpheus, Nivel 2 Neo)
- error-catalog.json: detailTemplate de ERR-OWN12-APPROVAL-PENDING veraz en solicitud en curso y rechazo directo; errata-APPROVAL-PENDING-detail.md APPROVED.
- quickstart.md Bloque #22 paso 8: regla H-K1 (ocultar Eliminar/Transferir con >1 ACTIVE, enlace «Ir a Propietarios», 409 en servidor).
- Verificacion: S-4/S-07/S-08 ausentes o parciales; voto duplicado 200 ya en OpenAPI. Creada errata-NEO-2026-11-27-S4-S07-S08.md APPROVED (sin tocar REQ ni 200).
- verify-traceability --feature 012 rc=0; compile-contracts sin dry-run, no ejecutado (keymaker regenera src/generated).
- 2026-11-27 [architect] dictamen lock mascota PG emitido; sin cambios de src.
- 2026-11-27 [architect] Errata MINOR REQ-OWN12-011/NFR-012-008 (candado global vs por mascota, residual 503) aplicada en spec.md + contracts/errata-MINOR-REQ-OWN12-011-candado.md APPROVED (Neo N2). Diff previo de spec.md = 1 hunk RES1, conservado; 0 revertidos. Trazabilidad 012 rc=0. Acta: .specify/memory/audits/architect-012-errata-MINOR-y-spec-limpieza-2026-11-27.md. Sin commit.
- 2026-11-27 [architect] Bloque B contratos DRAFT (T1630/T1631/T1632), autorizado por Neo via /morpheus. Creados: contracts/openapi/chip-claim.openapi.yaml (createChipClaim, openChipDispute multipart, listMyChipRequests; 202 uniforme sin claimId/disputeId), contracts/schemas/chip-claim.schema.json, microchip-error-split-annex.md (ENM-002-MINOR-012-CHIP + errata de orden 001 SOLO PROPUESTA), admin-disputes-annex.md.
- error-catalog.json 0.2.0 (MINOR de texto, 7 ERR-CHP12-* refinados, sin codigos nuevos). Sin tocar src/tests/scripts/tasks.md/001/004/005; sin commits; sin [x].
- Validacion: JSON y YAML parsean; verify-traceability --feature 012 rc=0 (compile-contracts NO ejecutado). Decisiones a Neo: DRAFT->APPROVED de los 3 anexos/contratos, errata 001, openapi admin-disputes (tarea ARCH nueva), INVITED=otra cuenta.
- 2026-11-27 [architect] Iteracion DRAFT 0.3 del Bloque B (T1630..T1632) aplicando trinity (H-A1, H-A3, H-A4, M-1, M-2, M-4) y rama (F-01, F-02, F-04, F-06, F-07, F-10..F-13). Editados: chip-claim.openapi.yaml, chip-claim.schema.json, error-catalog.json (status vuelto a DRAFT, 0.1.0 intacto), microchip-error-split-annex.md, admin-disputes-annex.md, data-model.md, spec.md:92 (solo alcance), nueva errata-MINOR-bloqueB-v03.md.
- PENDIENTE NEO (no decidido): H-A2, F-03, F-05, F-08, F-09, errata 001; propuesta T1648 (OpenAPI /admin/disputes) sin anadir a tasks.md. Acta: .specify/memory/audits/architect-012-bloqueB-v03-2026-11-27.md.
- Validacion: JSON y YAML parsean; verify-traceability --feature 012 rc=0; sin commits, sin [x], sin APPROVED, compile-contracts no ejecutado.
- 2026-11-27 [architect] Iteracion DRAFT 0.4 Bloque B: rama N-01..N-06 y trinity N-2, B-N1..B-N5 aplicados (data-model, spec ancla closed_at, T1641 solo frase de retencion, OpenAPI area de espera antes de candados, 411, catalogo limpio). SC-012-118 queda en data-model (en spec rompia verify-traceability).
- PENDIENTE NEO: H-A2, N-1 (tiempo 202), criterio contador bloqueado (alineado al codigo), T1648 propuesta (dep. dura de T1636, no anadida a tasks.md), visto bueno nota ERR-OWN12-RETRYABLE. Acta: .specify/memory/audits/architect-012-bloqueB-v04-2026-11-27.md.
- Validacion: JSON/YAML parsean; verify-traceability --feature 012 rc=0; sin commits, sin [x], sin APPROVED, compile-contracts no ejecutado.

- 2026-11-27 [architect] Iteracion DRAFT 0.5 del Bloque B (T1630..T1632), solo texto: rama N-07 (reserva hasta RESOLVED o EXPIRED en spec SC-012-096, EDGE-012-053/054 y T1646) y N-09 (encabezado data-model); oracle 1 (nota del raiz del catalogo), 3 (openapi y schema a 0.2.0 DRAFT), 4 (errata renombrada a errata-MINOR-bloqueB-v04.md); trinity B-N8..B-N12 (confirmar sin copiar bytes, 413/411 no cuentan, TTL del area de espera null PENDIENTE T1646, reintentos 503 consumen intentos, 411 con problema generico).
- Gates: verify-traceability --feature 012 rc=0, verify-oracles rc=0, JSON/YAML validos. Sin commits ni [x] ni APPROVED. Acta: .specify/memory/audits/architect-012-bloqueB-v05-2026-11-27.md. PENDIENTE NEO sin cambio (H-A2, N-1, contador, T1648, RETRYABLE, antimalware, N-08, F-03/05/08/09, BACKUP_MAX_RETENTION_DAYS, errata 001, E-B1/B3/B4).

- 2026-11-27 [architect] Iteración DRAFT 0.6 del Bloque B por decisiones de Neo (Nivel 2): E-B1/E-B3/E-B4 aplicadas a spec.md, errata 001 ratificada (la 001 intacta), constantes 1095/30/24, F-08/F-09/F-03, antimalware bloqueante, H-A2/N-1 residual N2-R4, contador bloqueado confirmado.
- SC-012-118/119 numeradas en spec.md y mapeadas a T1641; chip-claim.schema.json change_type MINOR 0.2.0; errata MINOR v04 firmada (APPROVED, Neo 2026-11-27).
- T1648 añadida a tasks.md (T1636 y T1639 dependen) con admin-disputes.openapi.yaml y admin-disputes.schema.json en DRAFT 0.1.0 (propuestas de step-up a confirmar por Neo). Sin commits, sin [x], sin APPROVED de contratos.
- Gates: verify-traceability --feature 012 rc=0, verify-oracles rc=0, JSON/YAML válidos. Acta: .specify/memory/audits/architect-012-bloqueB-v06-2026-11-27.md.
- 2026-11-27 [architect] v0.7 texto sobre rama v0.6: N-B, N-F (SC-012-120 propuesta, T1641), N-G, N-H, N-I aplicados; N-A/C/D/E marcados PENDIENTE NEO. JSON/YAML ok, traceability 012 rc=0. Sin commits. Acta: audits/architect-012-bloqueB-v07-2026-11-27.md.
- 2026-11-27 [architect] v0.8 Bloque B (T1630..T1632, T1648) por decisiones de Neo (Nivel 2): N-A person_id opaco con falla cerrada, N-C aviso RESOLVED_APPROVED/RESOLVED_REJECTED/EXPIRED, N-D actors solo alias y rol, N-E ancla closed_at y purga del motivo.
- SC-012-120 confirmada y mapeada a T1641; ADMIN_STEPUP_WINDOW_MINUTES = 5 y DECISION_REASON_MAX_CHARS = 500 fijadas; step-up ausente = 403 generico sin codigo nuevo; DISPUTE_EVIDENCE_MAX_PIXELS = 16000000; ClamAV tras MalwareScannerPort.
- Sin commits, sin [x], sin APPROVED; no se tocaron src/, tests/, scripts/. Gates: JSON/YAML validos, verify-traceability --feature 012 rc=0, verify-oracles rc=0. Acta: .specify/memory/audits/architect-012-bloqueB-v08-2026-11-27.md.
- 2026-11-27 [architect] v0.9 Bloque B (T1630..T1632, T1648) por acta rama v0.8 (NUEVO-1..8): tabla fisica admin_identities.person_id y FK declaradas en data-model.md (migracion en T1648; T1633 depende de T1648); ChipRequestView.outcome/resolvedAt cablea DisputeResolutionNotice; AdminActorView separada de AdminActorIdentity (solo SUPER_ADMIN, actorIdentities).
- Topes multipart reasignados: cuerpo/411/413 a T1641, contador a T1640 (mencion minima anadida en ambas tareas); filas de retencion person_id/admin_identities/*_person_id; data-model DRAFT 0.9 y second_approved_at; texto neutro de ERR-CHP12-DISPUTE-ARBITRATION-CONFLICT; annex §2/§3 alineado (getAdminDispute solo administradores no parte).
- PENDIENTE NEO: accion de la FK *_admin_id (RESTRICT o SET NULL) y regla de baja del operador; aviso de resolucion a propietarios actuales. Sin commits, sin [x], sin APPROVED; no se tocaron src/, tests/, scripts/. JSON/YAML ok, traceability 012 rc=0, oracles rc=0. Acta: .specify/memory/audits/architect-012-bloqueB-v09-2026-11-27.md.
- 2026-11-27 [architect] data-model.md:85 ip_rate_events: tope CHIP_MULTIPART_MAX_PER_USER_PER_DAY T1646 -> T1640 (contador) y T1641 (cuerpo 411/413); reserva menor de oracle cerrada; sin [x], sin APPROVED, sin commit.

## 2026-11-27 — Errata MINOR ChipClaimMicrochipId (Neo Nivel 2, opción 1A)
- Renombrada $defs.MicrochipId→ChipClaimMicrochipId en chip-claim.schema.json (3 puntos: def + 2 $ref); change_note ampliado; status APPROVED/MINOR intactos.
- Sin refs en openapi ni admin-disputes. Errata creada: contracts/errata-MINOR-ChipClaimMicrochipId.md (APPROVED).
- Gates: JSON parsea, verify-traceability --feature 012 rc=0, verify-oracles rc=0. compile-contracts pendiente de keymaker.

## 2026-11-27 — Bloque C DRAFT (T1650) + H-02/H-03/H-04 (decisiones de Neo, Nivel 2)
- H-04: chip-claim.schema.json 0.2.0→0.2.1, CHIP_DISPUTE_BODY_MAX_BYTES=15728640, APPROVED conservado; errata-MINOR-CHIP-DISPUTE-BODY-MAX-BYTES.md.
- H-02(b): quickstart.md §Operación inicial de /admin (SQL manual de person_id). H-03(b): claude/deuda-012-admin-stepup-prod.md.
- T1650 DRAFT 0.1.0: care.openapi.yaml, care-routine/care-log-entry/caregiver-access.schema.json; catálogo ERR-CAR12 (3 códigos) intacto. Puntos abiertos H-C1..H-C6 en .specify/memory/audits/architect-012-bloqueC-draft-2026-11-27.md.
- Gates: compile --feature 012 rc=0, trace --feature 012 rc=0, oracles rc=1 (2 débiles ajenos en h01-admin-audit-metadata-012.spec.ts, keymaker). Sin commit, sin [x], sin APPROVED.
- 2026-11-27 Bloque C 0.1.2 DRAFT aplicado (resoluciones de Neo); catalogo 0.3.0 con ERR-CAR12-ROUTINE-STALE DRAFT; deuda T1660 creada; trace/oracles rc=0.
- 2026-11-27 acta D1-D9 (texto spec/anexo/data-model), gates rc=0

### 2026-11-27 — /architect (mision Morpheus: D-A/D-B/Reserva1, feature 012)
- Aplicadas decisiones de Neo: D-A orden 403->404->422->409 en crear/editar rutinas (care.openapi.yaml, care-routine.schema.json); D-B mapeo CANINE/FELINE->CANINE_FELINE, resto/desconocidas->OTHER_SPECIES; Reserva 1 de T1661 rutinas inactivas 365 d desde desactivacion (schema, spec REQ-CAR12-007, data-model).
- Estado APPROVED y version 0.1.2 intactos (aclaracion sin cambio de forma). compile-contracts.sh exit 0. Sin tocar src/, H-01 ni 005.

### 2026-11-27 — /architect (mision Morpheus: invariante R-1, feature 012)
- Decision Neo R-1=(b): toda desactivacion de rutina (incluido hook de fallecimiento 007) fija effective_to y updated_at = now. Documentado en data-model.md (3 puntos), spec.md REQ-CAR12-007 y care-routine.schema.json (regla de retencion).
- APPROVED y 0.1.2 intactos (aclaracion). compile-contracts.sh rc=0. Sin tocar src/, H-01, 005, tasks.md ni feature.json.

### 2026-11-27 — /architect (mision Morpheus: T1670 [GH:#32], Bloque D, feature 012)
- Creados en DRAFT 0.1.0: contracts/openapi/emergency.openapi.yaml (8 operaciones; unica ruta publica GET /api/emergency/{token}), contracts/schemas/emergency-card.schema.json, contracts/emergency-additive-annex.md (phone/criticalAllergies opcionales + T1662: auditoria PET_CRITICAL_ALLERGIES_UPDATED y texto m-6).
- error-catalog.json 0.4.0: +ERR-QR12-ALREADY-ACTIVE (409, DRAFT pendiente de Neo; patron ROUTINE-STALE); las 4 ERR-QR12-* previas intactas. README de contratos actualizado. care.* y 005 intactos; sin tasks.md/src/tests.
- compile-contracts.sh --feature 012 rc=0 (regenera src/generated/v38). Huecos para T1671 en el informe a Morpheus.

### 2026-11-27 — /architect (mision Morpheus: Bloque D DRAFT 0.1.0 -> 0.2.0, T1670 iteracion tras T1671, feature 012)
- Decisiones de Neo (a) ADMIN de hogar edita alergias (SUPER_ADMIN/OPERATOR excluidos), (b) aviso MINOR/MAJOR deja telefono en espera (AUTO_NOTICE_CHANGED si la ficha queda sin minimos), (c) 90 dias de historial y consentimientos borrados en todo OFF, (d) topes 20 y 60 por usuario/hora, incorporadas.
- Cerrados T-01..T-07, P-01..P-06, P-09, P-11..P-14, hueco 5 y hueco 8 en emergency.openapi.yaml, emergency-card.schema.json, emergency-additive-annex.md (0.2.0), error-catalog 0.4.1, data-model.md y spec.md (REQ-QR12-002/005/006/007/008/009/010 + constantes). T-02 queda como criterio bloqueante de T1685 (annex s.6).
- compile-contracts.sh --feature 012 rc=0; verify-traceability --feature 012 CUMPLE. Sin APPROVED/LOCKED, sin [x], sin commit; src/, tests/, tasks.md, feature.json, H-01 y 005 intactos.

### 2026-11-27 — /architect (mision Morpheus: Bloque D DRAFT 0.2.0 -> 0.3.0, T1670 iteracion r2 tras T1671 r2, feature 012)
- Decisiones de Neo (1) espera 90 dias de consentimientos en espera (EMERGENCY_NOTICE_WAIT_DAYS + EMERGENCY_NOTICE_EFFECTIVE_AT), (2) rotacion PHONE_HMAC_KEY por recalculo o borrado con actor de sistema, (3) auditoria EMERGENCY_* 90 dias incorporadas; propuestas tecnicas (redaccion por forma, LAZY_RECONCILIATION, criticalAllergiesChange, lista blanca lastChange, TEXT_POLICY, QR_SCAN /64, PUBLIC_ROUTE_HARDENING, higiene) cerradas en openapi/schema/annex 0.3.0, data-model y spec (SC-012-121..129).
- compile-contracts --feature 012 rc=0; verify-traceability rc=1 SOLO por 9 SC nuevos sin mapear en tasks.md (a cargo de /morpheus). Sin APPROVED/LOCKED, sin [x], sin commit; src/ (salvo generated), tests, tasks.md, H-01 y 005 intactos.

## 2026-11-28 — D-1 (b) marca Tipi en allergiesEditorHelp (feature 012)
- Directiva Neo D-1=(b): «ARGOS no verifica…» -> «Tipi no verifica…» (REQ-TIP10-001, H-T1656-2). Enmienda de marca, estado APPROVED intacto.
- Editados: contracts/emergency-additive-annex.md §2, contracts/schemas/emergency-card.schema.json (x-sdd-constants.TEXTS), specs/010/legal-texts.md Q3. emergency.openapi.yaml solo referencia el valor del schema (sin literal): sin cambio.
- compile-contracts.sh OK; src/generated/v38 sin deriva (diff vacio; TEXTS no se compila). Gates: traceability 012 rc=0, oracles rc=0, tsc rc=0.
- Pendiente /keymaker: mirrors src/domain/emergency/emergency-texts.ts y src/presentation/web/emergency-texts.ts aun dicen ARGOS.

## 2026-11-28 — /architect (mision Morpheus: Bloque D enmiendas A1..A4 + Bloque E T1690 DRAFT 0.1.0, feature 012)
- A1 RAMA-T1683-02 opcion A (Neo): nuevo annex §10 y data-model.md: hook EmergencyCardLifecycle.onPetDeceased dentro de la transaccion que marca DECEASED (OFF/AUTO_PET_DECEASED, token_hash NULL, 1 evento, borrado de todos los consentimientos; fallo del hook revierte el fallecimiento). Sin cambio de forma publica; annex §7 y REQ-QR12-010 apuntan a §10.
- A2 spec.md:112 «ARGOS no verifica» -> «Tipi no verifica». A3 INFO-1/RAMA-T1683-03: annex §4 y emergency.openapi.yaml (PUT critical-allergies 403 ERR-ACC-FORBIDDEN a CAREGIVER/READER; el 403 solo CSRF no aplica a esa ruta) + annex §9 comportamiento STALE en la guarda. APPROVED y versiones intactos.
- B T1690: creados en DRAFT 0.1.0 share-link-subset-annex.md, openapi/share-links-pets.openapi.yaml (5 ops nuevas + AMEND revokeShareLink), schemas/share-link-pets.schema.json; nota de ERR-VET12-PETS-EMPTY y contracts/README. Sin codigos de error nuevos; PET_WITHDRAWN evento nuevo DRAFT.
- compile --feature 012 rc=0 (drift src/generated solo aditivo por el esquema nuevo); traceability 012, oracles, tsc rc=0. Sin src/ manual, H-01, 005, tasks.md, commit ni push.
- NOTA: en la parte A inicial se compilo sin --feature (no compilaba 012); recompilado con --feature 012.

## 2026-11-28 — ENM-005-E DRAFT 0.2.0 (Bloque E #81) + menores Bloque D (CC-ARCH-ENM005E-020)
- Decisiones de Neo E-1..E-5 aplicadas: PN-08 para PETS (revocacion automatica del enlace entero, hook en la misma tx; disparadores: mascota sale del hogar/se suprime, creador pierde principal/co-propiedad, creador pierde rol de hogar); repetidos = 422 ERR-VET12-PETS-EMPTY (sin uniqueItems, minusculas, repetidos antes de elegibilidad); PET_WITHDRAWN QUITADO (CHECK de 005 intacto; claude/deuda-012-withdraw-audit.md); codigos sin cambio, detailTemplate neutro; despliegue en dos fases con default-deny. NO firmado.
- Hallazgos cerrados: trinity ALTA-1/MEDIA-1..4/BAJA-1..4, lock LK-01..11, rama H-01..08, merovingian ALTA-2 + SPA, mifune R-01..R-05. activeCount = scope IN (HOUSEHOLD,PETS) de todos los creadores, PETS fuera de items de 005; householdId quitado de PetsShareLinkView; retirada ya ausente = 404; orden de bloqueo mascota->hogar->fila de enlace.
- R-03: allOf con SharedSummaryView de 005 NO compila (Ajv: can't resolve reference); stub TEMPORAL documentado. EDGE-012-070..074 NO dados de alta en spec.md (verify-traceability los exige en tasks.md, vetado); reservados en annex §10.9.
- Bloque D: emergency-additive-annex §10.2 firma onPetDeceased(petId, tx, actorUserId) y nota de importacion de respaldo en §10.7.
- Gates rc=0: compile 012, traceability 012, oracles, tsc. Sin src/ ni tests ni tasks.md; sin commit.

## 2026-11-28 — ENM-005-E DRAFT 0.2.1 (ronda r2 de T1691 + D-1/D-2 de Neo) (CC-ARCH-ENM005E-021)
- Aplicado: N-01 (candado del hogar, sin bloqueos de mascota en disparadores de hogar), N-03 (snapshot unica; EDGE-012-076 con TTL <= 300 s, D-2=a), N-04, N-05 (EDGE-012-070..076 en spec.md), N-06, MEDIA-N1 (UUID solo minusculas, sin normalizacion), BAJA-N2..N5, INFO-N1/R2-05, merovingian MEDIA-1..3 y BAJA-1..3, R2-02/03/06, K-01..K-07. D-1=a (revocacion entera + aviso UI), R2-01 (release §8.6), R2-07.
- R2-04 queda abierta para Neo (opcion A vigente). activeCount con semantica cambiada declarada.
- Gates: compile 012 rc=0; oracles rc=0; tsc rc=0; traceability 012 FALLA SOLO por EDGE-012-070..076 sin citar en tasks.md (vetado; lo cita /morpheus en T1693/T1695). Sin src/ manual, tests, tasks.md, H-01, 005, commit ni push.

## 2026-11-28 — ENM-005-E DRAFT 0.2.2 (ronda r3 de T1691 + decisiones de Neo) (CC-ARCH-ENM005E-022)
- Decisiones de Neo aplicadas: MEDIA-6=(a) MINOR mantenido; R2-04=(B) la desasignacion borra la fila de la mascota que sale (annex §2/§5.1/§10.2, data-model); R2-03=(a) BAJA documentada; filtro de Cloud Logging bloqueante de la Fase 1 (annex §8.6, quickstart, deuda TERRAFORM-LOGS-QR; sin tocar terraform/); canal de aviso: EDGE-012-077 solo documentado.
- r3: bandera (parseo exacto, lectura al arrancar, posicion 404 tras sesion/CSRF y antes de Idempotency-Key, tambien preview), tabla de autoridad de revocacion PETS, inventario §8.5 por funcion, cota de URL firmada impuesta por dominio, activeCount en ListShareLinksUseCase, END_CO_OWNERSHIP, ?petIds= vacio explicito en OpenAPI, 403 CSRF en withdraw, preview abierto documentado, codigos de revision fuera de OpenAPI/schema, historial solo en annex.
- Gates: compile 012 rc=0; oracles rc=0; tsc rc=0; traceability 012 FALLA SOLO por EDGE-012-077 huerfano en tasks.md (vetado; lo cita /morpheus en T1696). Sin src/ manual, tests, tasks.md, H-01, 005, commit.

## 2026-11-28 — ENM-005-E 0.2.2: correcciones menores post-oracle (BAJA-1/2/3)
- BAJA-1: annex §10.2 (línea 218) `DRAFT` 0.2.1 → 0.2.2; nota de ERR-VET12-PETS-EMPTY en error-catalog.json «openapi 0.2.1» → 0.2.2. Historiales de change_note intactos.
- BAJA-2: spec.md REQ-VET12-007 añade regla de annex §5.2 (creador siempre revoca; owner/ADMIN no titular y no creador → 404 ERR-SHARE-NOT-FOUND). tasks.md sin tocar.
- BAJA-3: data-model.md fila de retención de share_link_pets refleja R2-04 (B).
- Gates rc=0: compile-contracts 012, verify-traceability 012, verify-oracles, tsc.

## 2026-11-28 — Corrección de estado vigente ENM-005-E (texto menor)
- annex §10.2 punto 2: «firma pendiente (DRAFT 0.2.2)» -> APPROVED 0.2.2 firmado por Neo. OpenAPI share-links-pets (descripción) y schema share-link-pets (description): DRAFT 0.2.2 -> APPROVED 0.2.2. spec.md sin menciones vigentes; historial intacto. Sin cambio de forma de contrato.
- Gates: compile-contracts 012, verify-traceability 012, verify-oracles (ver registro).

## 2026-11-28 architect: BAJA-2 opción (a) (Neo)
- Annex share-link-subset-annex.md §4.7: nota "parámetro de implementación" para el límite de la vista previa (30/usuario/10 min, en memoria por instancia). 429 en OpenAPI intacto (share-links-pets.openapi.yaml no cita cifra).
- Sin commit, sin firma, sin src/tasks/spec.

## 2026-11-28 — Correcciones de texto por /mouse T1710 (misión de /morpheus, sin commit)
- ALTA-1: deuda-012-terraform-logs-qr.md y quickstart.md alineados con 7ca6228/d834c11/9a4da69 (la 012 sí toca terraform/; queda plan+apply de Neo).
- MEDIA-1: error-catalog.json (change_note y notas 0.3.0/0.4.0) y errata ROUTINE-STALE a APPROVED (7a269b9, 80bbf1d); sin cambiar códigos ni valores.
- MEDIA-2/BAJA-2: contracts/README.md con ERR-CAR12-ROUTINE-STALE y ERR-QR12-ALREADY-ACTIVE y encabezado vigente. BAJA-1: frase 404 ERR-SHARE-NOT-FOUND en spec.md (REQ-CAR12-001).

## 2026-11-28 — Feature 013 (borrador DRAFT) por orden de Morpheus
- Creados `specs/013-portal-admin-tipis-legal/{spec,plan,tasks,quickstart}.md` y `contracts/README.md` (sin cambios de contrato; data-model no aplica). 37 tareas `[ ]` en 4 bloques (A #83, B #85, C #86, D #84) + Fase 0 + cierre; etiquetas `[GH:#N]` y `Linked PR` conservados.
- Decisiones: contenido legal como datos TS en `src/domain/legal/` (el dominio no puede importar de presentación; `ADULT_NOTICE_VERSION` deriva de él); ruta `/tipis` con redirección; admin por hash sin router; Sugerencias como estado vacío. Preguntas abiertas Q13-01..Q13-09 para Neo.
- `verify-traceability.sh --feature 013` falla: "Fuente ausente: contracts/errors/error-catalog.json" (script sin soporte 013); tarea T1801 la cubre. Sin commit de código, sin tocar src/tests/012.

## 2026-11-28 — Feature 013 correcciones tras acta oracle (CC-ARCH-013-FIX) commit a5950de
- Aplicados H-01 (INV-ARCH-004, no 002; D13-01 no D13-02), H-02/M-01 (T1801 con salida real rc=2 y opciones a/b, recomienda b), M-02 (Q13-04 sin default), M-03 (REQ-LEG13-006/T1826 pendientes de Q13-03), M-04 (Q13-02 documento gobernante), B-01..B-04.
- Q13-01 con alternativas A/B/C y coste; recomendacion B no vinculante. Q13 para Neo: 01, 02(doc gobernante), 03(texto legal), 04, mas T1801 a/b. Nada marcado [x]/APPROVED.
- verify-traceability --feature 013 sigue rc=2 (Fuente ausente error-catalog.json), esperado hasta T1801.

## 2026-11-28 — Feature 013 decisiones Neo Q13 + N-01/N-02 (CC-ARCH-013-DECIDED)
- Aplicadas decisiones de Neo: Q13-01=B (contenido en presentation/web/content/legal, version en domain), Q13-02 solo ADULT desde Terminos, Q13-03 conserva 0.1.0 y alinea hogar->Tipi (REQ-LEG13-006/T1826 obligatorios), Q13-04 conserva /households, T1801=(b), Q13-05..09 aceptadas.
- N-01: T1801 sin dependencia; T1802 solo firma de Neo; T1810 depende de T1801. N-02: plan/quickstart a opcion B.
- Acta: claude/decisiones-neo-013-2026-11-28.md. Spec/plan/tasks siguen DRAFT; nada [x]. Commit local solo de specs/013 y acta.

## 2026-11-28 — 013 modo estricto de evidencia (decisión Neo Q13-gate (i))
- tasks.md: `SDD_STRICT_EVIDENCE=1` en verify-traceability de T1816, T1828, T1835, T1848, T1850 (y nota de línea 10); plan.md: nota de compuertas tras Principio IV.
- Extendido a los cuatro cierres de bloque por coherencia con el cierre de feature. Sin tareas [x], sin tocar scripts/src/tests.

## 2026-11-28 — 013 reversión modo estricto A-C (commit d899e2d)
- Por orden de Neo: [x] en T1801/T1802 (firma Neo); SDD_STRICT_EVIDENCE=1 revertido en T1816/T1828/T1835, solo en T1848 y T1850; notas de tasks.md (línea 10) y plan.md (línea 17) ajustadas.
- Motivo: sin --task el modo estricto evalúa los 40 IDs y bloquearía artificialmente los cierres A, B y C.
## 2026-11-28 — 013 T1820 inventario Hogar→Tipi (commit 0eebfbc)
- research.md: 233 líneas (227 web/38 archivos + 6 admin/2): A 85, A-L 11, B-com 125, B-id 2, C 0 literales (7 códigos de catálogo vía api.ts), D1 1, D2 9. Cifra spec 225→227 corregida en spec.md/tasks.md.
- Excepciones INV-TIP13-001: E1 hogar-resumen-mascotas; E2 tipi-hogar- (D1, Neo); E3 aviso IA (D2, Neo). Deuda DEUDA-013-HOGAR-COPY-SERVIDOR.
## 2026-11-28 — 013 Bloque B: escáner acotado y criterio de copy (directiva Neo)
- INV-TIP13-001 acotado (navegación/títulos de entidad); REQ-TIP13-003, SC-013-003, T1821/T1823/T1826 y quickstart §B ajustados; D2 (33c0065) revisada en el acta decisiones-neo-013-bloqueB-copy-2026-11-28.md.
- verify-traceability --feature 013 rc=0; commit local de specs + acta (bitácora fuera del commit). Copy concreto pendiente de /sati.

- 2026-11-28 [architect] H-D1: corregida en spec.md (REQ-ADM13-002: Perfiles solo SUPER_ADMIN; Solicitudes/Parametros/Acerca fijados) y tasks.md (T1841, T1846).
- 2026-11-28 [architect] Commit local docs(013) H-D1; sin push, sin [x].

## 2026-11-28 — Feature 014 paquete DRAFT (inbox GH #92, #93, #115, #94)
- Creados specs/014-navegacion-registro-unificado/{spec,plan,tasks,quickstart}.md y contracts/README.md (sin cambio de contrato; consume getHouseholdCareToday ya APPROVED en 012). 37 tareas T1900..T1952, todas [ ] con Linked PR _pendiente_ y [GH:#N].
- Hallazgos: "Pet Health Tracker" solo en AuthPages.tsx:32; "1 Tipis" por literal fijo en ShellHeader; alergias criticas del ADMIN viven en Compartir; CAREGIVER depende de Modo Cuidador en contexto Tipi (orden #115,#92,#93,#94).
- Preguntas Q14-01..Q14-08 para Neo en spec.md. verify-traceability --feature 014 rc=2 hasta T1900 (esperado). Sin commit, sin push, sin [x].
- 2026-11-28 Correccion BLOCKED de Mouse en specs/014/tasks.md: etiquetas [GH:#92][GH:#93][GH:#94][GH:#115] en encabezados 'Fase 0' (l.30) y 'Cierre de feature' (l.88); EDGE-014-003 citado por ID explicito en T1931 (l.65). Sin cambio de alcance, sin [x], sin commit.

## 2026-11-29 — Feature 015 paquete DRAFT (inbox GH #110, #97, #88, #89, #90, #91, #111)
- Creados specs/015-invitaciones-cuidador-qr-admin/{spec,plan,tasks,research,data-model,quickstart}.md y contracts/{README.md, errors/error-catalog.json, schemas x4, openapi x4, state-machines x2}. Todo DRAFT; sin [x], sin APPROVED/LOCKED. .specify/feature.json -> specs/015-invitaciones-cuidador-qr-admin.
- Orden de bloques de Neo: #110 -> #97 -> #88 -> #89 -> #90 -> #91 -> #111. Tareas T2000..T2104. Preguntas Q15-01..Q15-14 ABIERTAS con opciones y recomendacion (no decididas).
- Hallazgos en disco: #97 ya corregido en PR #100/#102/#116 (A6, canvas, data:); pendiente solo refresh de sesion, selector de pais, vista previa QR y conteo de paginas. Autocompletado ya existe para Tipis (searchInvitees); co-propiedad no. nextCareOccurrence existe en care-view.ts (se reutiliza). person_id ya existe en 0037/0033 (solo falta UI/auditoria). Sin soporte --feature 015 en verify-traceability/compile-contracts (T2001, Keymaker); hasta entonces rc!=0 esperado.
- Dictamenes encargados como tareas: trinity (#90 #110 #91), rama (#90 #91), lock (#90 #110), maggie (#90), sati (B..G), mouse una vez (T2005). No se despacharon subagentes en esta corrida.

## 2026-11-29 — Feature 015: corrección D-1..D-5 del acta /mouse (solo trazabilidad/documentación)
- tasks.md: REQ-ENL15-008 asignado a T2053 (TEST), T2054, T2055, T2057 (IMPL); NFR-015-004 citado en T2053/T2054/T2055/T2057/T2058 (E) y T2091/T2093 (G); rangos del mapa corregidos (E T2050..T2062, F T2070..T2082).
- plan.md: `[GH:#N]` en encabezado «Bloques, dependencias y orden», diagrama y viñetas A..G; citas de ENL15-008/NFR-015-004. Sin cambios de producto; Q15-NN siguen abiertas; nada APPROVED/LOCKED/[x]; feature.json -> 015.

## 2026-11-29 — Feature 015: Caso B tras dictámenes (adenda Neo D1..D9, /trinity, /rama, /lock, /mouse)
- Aplicado sin decisión nueva: D1 (marcador «Cuidador temporal» + CHECK de autoría con caso «enlace purgado», A-1/A-2), D2 (fila uniforme para todo 202 + tope diario 300 por usuario e IP; nueva tabla aditiva `co_owner_invitation_unresolved` y op `cancelSentCoOwnerInvitation`), D3 (revocación automática del creador: EDGE-022/023, INV-ENL15-007, máquina care-link), D4 (activo = sesión Google verificada; riesgo residual aceptado documentado), D5 (token en fragmento `/c/#token` y en cuerpo de POST open/log/log-revert), D6 (sin pageshow; INV-SES15-003 no-store), D7 (T2003 sigue `[ ]`), D8 (120 h), D9 (7 IDs huérfanos citados en tasks, InviteeSuggestion renombrado PetInviteeSuggestion, CsrfHeader const '1' en los 4 OpenAPI).
- Hallazgos: H-01/H-06/H-07 (INV-ENL15-005/006), H-03 (createGovernanceStepUp, INV-ADM15-004), H-04 (outcome sellado, INV-ADM15-005), H-08 (máscara abc…xyz solo si >=24, INV-ADM15-006), H-09 (INV-ENL15-009), H-12 (cancel sin step-up), H-19 (INV-ENL15-010); rama M-2 (traza con hash del label, retención 365), M-5 (CSPRNG 18 bytes). ENT-04: justificada la ausencia de STATE-SES15 en contracts/README.md + modelo normativo en spec US1.
- EDGE incorporados: 042..052, 054..059 (053 excluida: requiere decisión de Neo). Cobertura reasignada en tasks (T2011, T2012, T2014, T2015, T2030, T2032..T2037, T2052, T2053, T2058, T2059, T2070, T2073, T2077).
- Contratos 0.2.0 DRAFT, nada APPROVED ni [x]; sin tocar src/, tests/, 012/014. Pendiente: revalidación corta /rama (T2003, tabla nueva), decisiones abiertas para Neo (ver informe a Morpheus).

## 2026-11-29 — Feature 015: Caso B acotado tras revalidación /rama (A-1, N-1, N-3, B-1..B-5)
- A-1: elegido marcador «Usuario eliminado» (CARE_AUTHOR_DELETED_LABEL) escrito por el borrado de cuenta en la misma transacción, antes del DELETE; el CHECK sigue con tres casos (el 3 pasa a «autoría anonimizada»); backfill de huérfanas previas; prueba obligatoria en T2055. Archivos: data-model.md, spec.md (REQ-ENL15-009, constantes), tasks.md T2053/T2055.
- N-1: traza de enlaces solo con care_links.id (sin label ni hash). spec REQ-ENL15-008, data-model Auditoría, T2053/T2054/T2055. N-3: job de purga NUEVO declarado en data-model y T2033. B-1/B-3/B-4/B-5 corregidos; N-2 queda PENDIENTE de Neo (opciones A/B, recomendación A) en spec.md. Sin [x], sin APPROVED, sin tocar src/tests/trinity/lock.

## 2026-11-29 — Feature 015: correccion solo texto M-1, B-A, B-B, B-C
- plan.md:27 y research.md:30 CHECK de tres casos; tasks.md T2003 (l.40), plan.md:64 traza solo con care_links.id (N-1); T2055 (l.106) nombra eraseAccountInTransaction; T2051 (l.102) y plan.md:64 condicion de despliegue rodante/marcador antes del CHECK. Sin cambios de decision/contrato, sin [x]/APPROVED.

## 2026-11-29 — Feature 015: correccion solo texto M-1, B-A, B-B, B-C
- plan.md:27 y research.md:30 CHECK de tres casos; tasks.md T2003 (l.40), plan.md:64 traza solo con care_links.id (N-1); T2055 (l.106) nombra eraseAccountInTransaction; T2051 (l.102) y plan.md:64 condicion de despliegue rodante/marcador antes del CHECK. Sin cambios de decision/contrato, sin [x]/APPROVED.

## 2026-11-29 — Corrección acotada Bloque A (H-A1, CC-A5) feature 015
- H-A1: T2014 reescrita (reinicio cookie vencida = /login SIN aviso, REQ-SES15-004/E2; 401 en acción con sesión activa = /login CON aviso, EDGE-015-001/E3). Sin cambio de contrato.
- CC-A5: T2012 deja escrita la condición: línea «no se envió» NO incluida salvo certeza de mutación.
- T2011 explicita EDGE-015-001 (ítem 1) y EDGE-015-043 (arranque/retry/refresh); EDGE-015-004 ya en ítem 7.
- Nota de ruta del acta sati (claude/ vs .specify/memory/audits/) anotada en tasks.md antes de T2010; decisión pendiente de Morpheus. Sin [x], sin APPROVED, sin commit.

## 2026-11-29 — CC-K1 session-core y causa raíz de sesión (T2011, Bloque A, GH #110)
- CC-K1 CONFIRMADA sin ajustes: interfaz session-core.ts de keymaker (createSessionCore, getState LOADING|ANONYMOUS|AUTHENTICATED|UNVERIFIED, generation, notice, consumeNavigation una vez, subscribe). SessionProvider la envuelve; el núcleo no usa addEventListener, timers, online, pageshow ni visibilitychange. Registrada como ADR-015-14 en plan.md y módulo en la estructura. Nota: consumeNavigation usa estado de navegación, no ?reason= (T2013 lo menciona como alternativa).
- Causa raíz en research.md §1 (session.tsx:48-59 catch->ANONYMOUS; api.ts:17-19 sin middleware, api.ts:113-122 unwrap sin tocar estado; sin generation). No es Caso B.
- Trazabilidad Cache-Control: es INV-SES15-003/EDGE-015-044/D6 (spec.md:64,67,277), cubierta por T2012/T2014. REQ-SES15-005 es CSRF (spec.md:61): el @implements del test de seguridad cita un ID equivocado; reportado a Morpheus. Sin [x], sin APPROVED, contratos intactos.

## 2026-11-29 09:35 — ADR-015-15 (oracle H-O1, H-O2, Bloque A)
- H-O2: refresh()/readMe con AUTHENTICATED previo y red/5xx CONSERVA sesion (sin E4, sin borrar user); solo 401 -> ANONYMOUS con aviso; E4 solo arranque sin sesion (REQ-SES15-004). Sin contradiccion con spec (INV-SES15-001/002, REQ-QR15-001). Tarea T2012-F1.
- H-O1: hook onSend global en src/infrastructure/http/app.ts:93 para /api con request.userId != '' y sin cache-control previo -> private, no-store + Vary: Cookie. Tarea T2012-F2 + verificacion goBack en T2014. Sin cambio de contrato.
- Registrado en plan.md (ADR-015-15). No se hizo commit: la skill architect lo prohibe; lo hace Morpheus. Sin [x], sin APPROVED.

## 2026-11-29 10:05 — Bloque B, H-B1/H-B2/H-B3 (acotado)
- H-B1: downloadBlobAs usa createObjectURL (emergency-view.ts:65-67) desde 378a6bb (#116, Safari OK) tras c8727f9 (#102). Decision: mecanismo aceptado, no se migra; "sin blob:" aplica solo a la vista previa (svgDataUri). INV-QR15-001/EDGE-015-008 y T2021 (4)(5) alineados. Sin cambio de contrato.
- H-B3: acta queda en claude/ (nota en T2020). H-B2: ayuda +573001234567 reemplazada por sati §1 (nota en T2022).
- Lección entorno-y-lecciones.md:17 queda ambigua; se recomienda matizarla (no editada por architect).

## 2026-11-29 [architect] N2 = A + verificación M-1 (antes de Bloque C, GH #88)
- spec.md: N-2 pasa a RESUELTO (N2 = A); REQ-INV15-002, INV-INV15-001 y tabla de resoluciones actualizados. data-model.md: visibilidad de username_typed solo para el invitador. tasks.md: T2032 (11) prueba de visibilidad; T2033 sin «pendiente».
- Contrato NO tocado (APPROVED): SentInvitation.username maxLength 32 no admite el marcador de 35 caracteres -> Caso B con Neo.
- M-1: «exactamente una autoría» = 0 en plan.md y research.md; ambos citan data-model.md:44 (plan.md:27, research.md:31).

## 2026-11-29 [architect] Caso B Bloque C — C1..C8 = A (Neo), GH #88
- Contratos 0.3.0 en DRAFT (corrige A-3: figuraban APPROVED): invitations-sent.schema.json (SentInvitation.username nullable, ownerNotice SENT_BY_OTHER_OWNER, oneOf username XOR ownerNotice; validado con ajv: 2 validas, 4 invalidas) e invitations.openapi.yaml (orden 403 CSRF->401->404->429->422, sin 403 por potestad, 429 sin distinguir contador, 8/5 sugerencias).
- data-model.md Bloque C: minusculas (C4), retencion uniforme 30 d como paso de purgeOwnershipData (C3; 012 pasa de 90 a 30 d solo para DECLINED/CANCELLED/EXPIRED), ambito INVITEE_SEARCH_DAILY_IP + subject_ip_hmac, 2 d (C6), finalidad Ley 1581 + exportacion sin terceros (C7), C5 dependencia cerrada. spec.md: tabla C1..C9, Vencida, sin Caso B pendiente. tasks.md: T2032 (1)-(21), T2033..T2035 ajustadas. plan ADR-015-05 y contracts/README.
- listCoOwners (getPetOwnership) verificado en disco: entrega username/userId de filas INVITED a todo titular (co-ownership-use-cases.ts:168-179, CoOwners.tsx:225-229). Contradice N2 = A. Caso B de 012 (contrato APPROVED, no editado): C10 propuesto a Neo en spec.md. Sin tocar src/tests. Sin [x], sin APPROVED. verify-traceability 015: CUMPLE.

## 2026-11-29 [architect] R-1 (rama, MEDIA) purga de invitaciones vencidas no materializadas, GH #88
- Texto corregido: data-model.md:23 (paso 2 de purgeOwnershipData: DECLINED/CANCELLED por cancelled_at, INVITED por expires_at, EXPIRED si materializada), spec.md:289 (C3=A) y tasks.md:77 ítem (12) de T2032 (caso R-1, prueba roja).
- Motivo: EXPIRED se deriva al leer (co-ownership-support.ts:100-108); maintenance-use-cases.ts:279-292 filtra por estado almacenado. Sin tocar C10, contratos, src/ ni tests. Sin [x], sin APPROVED.

## 2026-11-29 [architect] Enmienda MINOR 012 0.2.0 (C10/D2 = A) y EDGE-015-056 = 409 (D4 = A), GH #88
- pet-co-owner.schema.json 0.1.0 -> 0.2.0 DRAFT (MINOR, supersedes 0.1.0): coOwners solo ACTIVE/PROMOTED, +pendingInvitations (int 0..2, required). co-ownership.openapi.yaml de 012 intacto (solo referencia el esquema).
- Documentado en 015 contracts/README.md, spec.md (C10 RESUELTO, tabla de decisiones), tasks.md T2032 (6)/(17) y T2033; implementacion (co-ownership-use-cases.ts:335-362, coOwnerView :168-179, CoOwners.tsx) queda para keymaker en T2033, sin tocar src/.
- D4 = A: invitar a principal/ACTIVE = 409 ERR-OWN12-ALREADY-OWNER (ya normado en 012: EDGE-012-001/042), sin fila; ajustados spec (INV-INV15-001, EDGE-015-056, SC-015-012), data-model, plan, invitations-sent.schema.json e invitations.openapi.yaml (descripciones, siguen 0.3.0 DRAFT). Sin [x], sin APPROVED.

## 2026-11-29 [architect] Caso B Bloque C puntos 1 y 2 (Tipi vencimiento, cuenta eliminada), GH #88
- P1 = opcion A: vencimiento del Tipi solo de presentacion; aceptar sigue vigente; deuda DEUDA-015-TIPI-EXPIRA (cerrarla = enmienda 011, Caso B Neo). spec.md EDGE-015-059, tasks.md T2033.
- P2 = opcion B: CANCELLED + username "cuenta.eliminada" + ownerNotice null; el contrato 0.3.0 ya lo cubre ("sin distincion"); sin enmienda. spec.md EDGE-015-058.
- No se toco src/, tests/ ni contratos. Sin [x] ni APPROVED.

## 2026-11-29 15:25 [architect] Deudas declaradas e invitación conjunta (Neo M1B, GH #88)
- spec.md: sección «Deudas declaradas» (antes de US4) con DEUDA-015-TIPI-AUTOCOMPLETE (→018), PG-DAILY-CAP-ATOMIC, INVITED-ACCEPTED-ROW, enlace a TIPI-EXPIRA; EDGE-015-060 (SOLCONJA=A) tras el bloque Edge de US3.
- IDs y texto M-1 coinciden con actas seraph/oracle Bloque C. Sin tocar src/tests/contratos/tasks; sin [x] ni APPROVED.

- 2026-11-29 /architect (dispatch Morpheus, solo lectura): verifico D1/D3 de sati 015 Bloque D. D1: GET /pets/:petId/care/routines (care.routes.ts:59-62) -> ListCareRoutinesUseCase (care-routine-use-cases.ts:125-136) filtra `r.active` salvo includeInactive=true (contrato care.openapi.yaml:57-60); con includeInactive=true devuelve las filas totales (es lo que cuenta el servidor en :48/:89). No hace falta totalRows. D3: CAREGIVER puede GET routines (requireViewer :25-27, canViewRoutines:true care-permissions.ts:56); el endpoint today (care.routes.ts:80, todayOf :153-168) NO devuelve `next`. Sin cambio de permisos ni de contrato.

## 2026-11-29 [architect] Trazabilidad EDGE-015-060 (GH #88)
- Mapeado en T2102 (cierre GOV, no firmada) como verificación de aprobación conjunta sin fila en «Invitaciones enviadas»; T2032..T2039 (firmadas [x]) intactas. Sin [x]/APPROVED, sin src/tests/contratos.

## 2026-11-29 [architect] Verificación N7: enmienda 012 para enlace temporal (GH #90), solo lectura
- Veredicto: NO REQUIERE ENMIENDA 012. `performedByDisplayName` (care-log-entry.schema.json:154-165) y `CareLogConflict.existing.performedByDisplayName` (:279) son string libre 1-60 / null: admiten «{label} (enlace temporal)» y «Otra persona del hogar». `ERR-CAR12-ALREADY-LOGGED` (error-catalog.json:253) usa detailTemplate genérico y la nota de autor visible no fija un formato.
- El alta DONE por enlace no toca 012: 015 la define en `care-links.openapi.yaml` (`logCareLinkDone`, :125) reutilizando la lógica de 012 sin cambiar `createCareLogEntry` (que sigue 403 a no titulares/BASIC_LOG). Enlace no es rol (spec 015:29).
- EDGE-015-057 (aceptar recomprueba elegibilidad) es de co-propiedad, no del enlace: `acceptCoOwnerInvitation` (co-ownership.openapi.yaml:210-217) ya revalida tope, vigencia y congelación; sin enmienda. Sin cambios de archivos de spec/contrato.

## 2026-11-29 [architect] Bloque E (GH #90): MAG-E-01..09, medias de trinity y numeración 0044/0040
- Migraciones Bloque E corregidas a 0044 (SQLite) / 0040 (PostgreSQL) en data-model.md:3, spec.md:48, tasks.md T2055 y deploy-rolling-bloque-E.md; sin otra colisión en disco (SQLite hasta 0043, PG hasta 0039).
- spec.md: MAG-E-01..09 en REQ-ENL15-001/003/005/006, nueva INV-ENL15-011, Q15-15 (opt-in, A) y Q15-16 (alergias fuera, A); INV-ENL15-006 (M-1) e INV-ENL15-010 (M-2); B-1/B-2 en REQ-ENL15-007. tasks.md T2052..T2058 con pruebas/criterios. data-model.md: tabla care_link_routine_optins y motivo PET_DECEASED.
- Opt-in no expresable sin contrato: propuesta MINOR 0.4.0 DRAFT solo en contracts/README.md (sin tocar contratos APPROVED); requiere firma de Neo antes del cierre del Bloque E. Sin [x] ni APPROVED.

## 2026-11-29 [architect] Estados HTTP de códigos de 012 alineados con el catálogo APPROVED (GH #90)
- Catálogo 012 (error-catalog.json): ROUTINE-STALE 409, OUT-OF-WINDOW 422, ALREADY-LOGGED 409, ROUTINE-LIMIT 409, OWN12-ALREADY-OWNER 409, QR12-PHONE-INVALID 422.
- Único desvío: spec.md:125 (REQ-ENL15-003) decía 422 para ROUTINE-STALE; corregido a 409. Resto de citas coherentes; data-model, tasks y acta maggie no citan estado para ese código. Sin tocar 012, contratos, src ni tests.

## 2026-11-29 [architect] Enmienda MINOR 0.4.0 aplicada a contratos del Bloque E (ENM-015-04 = A, GH #90)
- care-links.openapi.yaml (+listCareLinkRoutineOptIns, +setCareLinkRoutineOptIn, param RoutineId), care-link.schema.json (+CareLinkRoutineOptIn/List, +SetCareLinkRoutineOptInRequest, +confirmNotGiven), care-link.machine.json (+PET_DECEASED ACTIVE->REVOKED). Versión 0.4.0, status DRAFT (no APPROVED/LOCKED; firma de Neo al cierre del Bloque E).
- Sin códigos de error nuevos; ROUTINE-STALE sigue en 409. Sin tocar 012, 014 ni src/generated (compila /keymaker). Decisión: clase no MEDICATION en setCareLinkRoutineOptIn = 422 ERR-SCHEMA-VALIDATION-FAILED; rutina ajena = 404 ERR-PET-NOT-FOUND.
- README de contratos actualizado (propuesta -> aplicada). JSON/YAML parsean; verify-traceability --feature 015: CUMPLE.

## 2026-11-29 [architect] D3 = A aplicado a 0.4.0 DRAFT: elegibilidad en CareLinkRoutineOptIn (GH #90)
- CareLinkRoutineOptIn gana `eligible` (boolean) e `ineligibleReason` (enum nullable; ambos required): NOT_OPTED_IN, RECENT_VERSION, FUTURE_EFFECTIVE, DOSE_ABOVE_THRESHOLD, EXPIRED (nombres reales de care-link-medication.ts; mapeo a OPT_IN_OFF/VERSION_RECENT/NOT_YET_EFFECTIVE/ENDED documentado en README y descripcion). null si eligible.
- openapi (descripcion de listCareLinkRoutineOptIns), schema y README sec. 0.4.0 actualizados; 0.4.0 sigue DRAFT; ROUTINE-STALE sigue 409; sin codigos nuevos. verify-traceability --feature 015: CUMPLE; compile-contracts --feature 015 recompiló src/generated/v39.

## 2026-11-29 [architect] Caso B Bloque F (#91): M-1..M-4 /trinity, RD-02..RD-18 /rama, H-F2 /sati aplicados (contratos admin-governance 0.3.0 DRAFT)
- openapi/schema/machine pasan a 0.3.0 DRAFT: person_id completo una sola vez (AdministratorPersonAssignment en setAdministratorPersonId), sin lectura completa; 429 antes de la reverificacion; parte del conflicto amplia, canonica, falla cerrada y revalidada al ejecutar; cancelar/SUPERSEDED sin resolved_at.
- spec (REQ-ADM15-001/002/004, INV-ADM15-006, NFR-015-005), data-model Bloque F (indice UNIQUE lower(person_id) en 0045/0041, CHECK por columna, sin backfill, defecto 30 vs 14 declarado) y tasks (T2071/T2074/T2076, sin [x]) actualizados.
- PENDIENTE DE NEO marcado, sin decidir: N2-A (retencion auditoria 24 m vs 1095 d), N2-B, confirmar defecto 30 (D4 sati), D1..D9 UI sati. verify-traceability --feature 015: CUMPLE; JSON/YAML parsean; compile-contracts --feature 015 recompilo v39 sin derivas inesperadas.

## 2026-11-29 [architect] Visto bueno t1525/t1846 (Bloque F): 7 operaciones de gobernanza = contrato admin-governance 0.3.0 APPROVED; 30->37; solo SUPER_ONLY, sin regresion. Acta claude/architect-015-blocF-visto-bueno-t1525-t1846-2026-11-29.md

## 2026-11-29 [architect] Bloque G Caso B (VR-1..VR-5, medias /rama, H-G1, Q15-14). Acta claude/architect-015-blocG-caso-b-2026-11-29.md
- spec.md (REQ-PUB15-001..004, INV-PUB15-002, SC adenda a-h, pendiente D-G1); public-metrics.openapi 0.2.1 DRAFT y schema 0.1.1 DRAFT (solo texto); contracts/README.
- D-G1 NO resuelto (pendiente de Neo); D-G2 resuelta por VR-1 (10). Terraform no editado: tarea en T2100. verify-traceability --feature 015: CUMPLE.

## 2026-11-29 [architect] Bloque G D-G1 = SI (Neo). Acta claude/architect-015-blocG-D-G1-2026-11-29.md
- Claves de catalogo public.stats_threshold (INTEGER 50, 10..10000) y public.promo_sources (STRING lista, 1..20, defecto instagram,facebook,whatsapp,folleto,veterinaria); getAdminVisitsBySource con filas total 0; limitador 24 h/600 POST/IP/dia en spec y contrato.
- public-metrics openapi 0.2.2 DRAFT, schema 0.1.2 DRAFT (PATCH, forma sin cambio; x-sdd-status openapi corregido a DRAFT); data-model alineado (retencion 400, promo_visits). Oraculos 7->9 listados (t1258, t1269 unit/e2e, t1307 unit/e2e); promo/visits y promo/qr = +2 en t1525/t1846 (37->39), visto bueno.
- verify-traceability --feature 015: CUMPLE.
- 2026-11-29 [Architect/015 T2102 Caso B] Acta claude/architect-015-T2102-trazabilidad-2026-11-29.md: regex ERR_ID legítimo (/ERR-[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+/g, 30/30 rc sin regresión); STATE-SES15-001 aceptado; pendiente Neo: NFR-015-006/SC-015-053 (A exclusión | B prueba) y errata EDGE-015-009 250->300 ms. Solo lectura, sin commit.

## 2026-11-30 [architect] Feature 016 (Centro de Notificaciones Tipi): paquete SDD DRAFT redactado (GH #87, #95, #96)
- Creado `specs/016-centro-notificaciones-tipi/{spec,plan,tasks,data-model,research,quickstart}.md` y `contracts/` (openapi/notifications, schemas notification y notification-preferences, errors 3 codigos, state-machines STATE-NOTIF16-001; todo 0.1.0 DRAFT). `.specify/feature.json` apunta a 016. Sin commit ni push; no se tocaron specs 001..015, src/ ni scripts.
- 7 bloques (A #87 Solicitudes; B/C/D #95 modelo y emision; E #96 preferencias; F #87 centro en encabezado; G #96 retencion) + Fase 0 + cierre = 67 tareas, todas `[ ]` con `[GH:#N]` y `Linked PR: _pendiente_`; cada bloque IMPL tiene su `[LOCAL]` antes de compuertas; test:gate solo en T2292. Tareas [GOV] T2201 (extender verify-traceability/compile-contracts, Keymaker) y T2215..T2285 (cierres), T2293 (Linked PR).
- Hallazgos: (1) cron de mantenimiento diario `0 6 * * *` => OVERDUE tardio (Q16-13); (2) el zip existe sin versionar como `tipi-notificacion-final.zip` (nombre distinto al del inbox) con los 2 SVG; no se modifico ni copio (Q16-03, confirma Neo); (3) no hay 404 generico reutilizable => ERR-NOT16-NOT-FOUND propio.
- Q16-01..Q16-13 abiertas para Neo (recomendaciones en spec). 91 IDs propios cubiertos 1:1 en tasks. `verify-traceability.sh --feature 016` corre pero con patrones de 006 (no reconoce 016 hasta T2201): 47 IDs, FALLA esperado (sin codigo).

## 2026-11-30 [architect] Feature 016: enmienda Caso B con los dictamenes de sati, trinity, rama, lock y mifune (DRAFT)
- Leidas enteras las 5 actas de `.specify/memory/audits/*016*`. Editados `specs/016-centro-notificaciones-tipi/{spec,plan,tasks,data-model,quickstart,research}.md` y `contracts/{README,openapi,schemas/notification,errors,state-machines}` (0.1.1 DRAFT; preferencias sigue 0.1.0). Sin commit ni push; sin tocar specs 001..015, src/, src/generated/ ni scripts. Ninguna `[x]`.
- Aplicado: trinity ALTA 01-03 y MEDIA 04-10 (tabla params por type, REQ-EMI16-009 best-effort, orden 403>401>429>404>422 con 120/60/30 por min, cursor sin firma, UPDATE atomico, no-store/nosniff); rama H-16-03,05,06,07; lock L16-01,03,05,06,08..15 + EDGE-016-025..038 (los 14 aceptados); sati H-16-01..13; mifune P2,P4,P5,P9,P10,P11 (66 tareas, sin huecos). Nuevos IDs: REQ-NOT16-010/011, REQ-EMI16-009/010/011, INV-NOT16-007, SC-016-026..029.
- Abiertas para Neo (21 tareas con [BLOQ:Q16-NN]): Q16-01 (+tope absoluto rama), 03, 05 (+opcion C lock), 07 (+mifune P7/P8), 08 (recomendacion cambiada a B), 10 (A descartada), 13, y nuevas Q16-14 (mifune P1, regla de Neo), Q16-15 (mifune P3, migraciones), Q16-16 (lock L16-04, actor eliminado).
- Tensiones registradas: rama H-16-02 (tope 60 d) vs lock L16-09 (no purgar ACTION_REQUIRED abiertos); trinity >=9 digitos vs lock >=7 (se tomo >=7); lock L16-03 (pet_id obligatorio) vs trinity H-16-09 (sin pet_id al no titular) resuelto con clase miembro/solicitud dirigida; coalescencia con count (trinity) no aplicada; lock L16-11 (200/204) vs 404 uniforme (se mantuvo 404, exito silencioso en cliente).
- `verify-traceability.sh --feature 016` (solo lectura): 53 IDs vigentes, 10 trazados, FALLA esperado por falta de codigo; cobertura spec->tasks 1:1 verificada a mano (115 IDs, 0 faltantes).

## 2026-11-30 [architect] Feature 016: Caso B FINAL con las decisiones firmadas por Neo (Q16-01..16), DRAFT
- Aplicadas Q16-01=A (predicado unico de vigencia/purga; ACTION_REQUIRED abiertos no se purgan), 02=A, 03=A (zip no versionado: .gitignore en T2273), 04=A, 05=C (resolved_at; summary +attention), 06=A, 07=A (document.hidden, cero listeners), 08=B (sin medicamento/dosis/rutina en CARE_DOSE_* y OVERDUE), 09=A, 10=B (sin care_link_id), 11=A, 12=A, 13=B (cron */15, T2286 /link prepara, Neo aplica), 14=A (retiradas T2220 y T2280 originales; T2230/T2240 = verificacion ligera), 15=A (una migracion 0047/0043 con ambas tablas; sin 0048/0044), 16=B (actor_user_id SET NULL; actorLabel -> "Un miembro de tu Tipi").
- Editados spec, plan, data-model, quickstart, research, tasks y contracts/** (todo 0.1.1 DRAFT uniforme; preferencias subida desde 0.1.0; x-sdd-metadata del OpenAPI 0.1.0 -> 0.1.1). tasks.md: 66 -> 64 tareas, renumeradas sin huecos (B T2220..T2226, G T2280..T2284, cierre T2285..T2290); 0 marcas de bloqueo; ninguna [x]; GH y Linked PR intactos.
- Contradicciones/ambiguedades registradas (no resueltas en silencio): "sin actorLabel persistido" (Q16-16) leido como sustitucion al dar de baja, no ausencia de la clave; Q16-05=C obliga a un campo attention en el resumen; Q16-08=B prohibe tambien routineName en OVERDUE/DOSE. Sin commit ni push; sin tocar 001..015, src/, src/generated/ ni scripts.

## 2026-11-30 — 016 Caso B mínimo (R1/R2 de /trinity y /lock en T2230)
- R1: CARE_ROUTINE_DONE `routineName` pasa de R a opcional, solo rutinas que no son de medicación (spec tabla de params + REQ-EMI16-003; notification.schema.json 0.1.2 DRAFT, x-sdd-params-by-type + descripción); prueba negativa añadida a T2231(5). R2: "siete tipos B" -> seis (catálogo real).
- Notas para /keymaker (no implementadas) en T2231 y T2234: constantes NOTIFICATION_SWEEP_LOCK_TIMEOUT_MS/PURGE_BATCH/STEP_BUDGET_MS en feature-016-limits.ts; prueba EDGE-016-025 (dos mascotas, misma ancla). Sin tocar src/tests, sin [x], sin commit.
- Gates: compile-contracts --feature 016 rc=0 (salida en scratchpad); verify-traceability --feature 016 CUMPLE. openapi y demás contratos siguen en 0.1.1.

## 2026-11-30 — 016 Bloque C Caso A (MEDIA-1, BAJA-2, nacimiento)
- MEDIA-1: T2231(11) queda solo con actor_user_id NULL por FK; sustitución de actorLabel «Un miembro de tu Tipi» movida a T2282 (Bloque G, ya la contenía; probada en T2280(7)). Spec no la asigna al Bloque C. Q16-16 intacta.
- BAJA-2: aclarado en T2232 y REQ-EMI16-007 que DISPUTE_RESOLVED solo sale en closeDispute; spec ambigua, abierta Q16-17 con recomendación (mantener). Nacimiento resolved_at/read_at anotado en spec. Sin contratos, src/ ni [x].

## 2026-11-30 — 016 Caso B (T2240 /rama): CHIP_CLAIM, tope 500, ancla de ventana
- (a) REQ-EMI16-009: reconciliación de CHIP_CLAIM_RECEIVED solo con created_at >= now-14d (misma ventana). (b) REQ-EMI16-010: el tope no expulsa filas de barrido con created_at >= now-29d (constante derivada PROTECT = 14+15); 500 y Q16-01/13 intactos. (c) REQ-EMI16-008/data-model: ventana medida contra la fecha de la ocurrencia (due_at, vencimiento <= now+15d, created_at de reclamación).
- Tareas: T2241 (5 y 5b) y T2243 ajustadas; T2234 [x] ya hecha: su reconciliación de chip debe acotarse en T2243. Contratos sin cambio (0.1.2/0.1.1). Sin [x], commit ni src/tests.
- 2026-11-30 architect Caso B menor (reval rama T2240): DUE_SOON ventana = ancla en [now, now+15d] (antes [now-14,now+15]); editados spec REQ-EMI16-008, data-model Barridos, tasks T2241(5)/T2243. Invariante de purga intacta; contratos sin tocar; sin [x]. Traceability+compile verificados.

## 2026-11-30 — 016 Caso B minimo (Decision 7, Oracle B punto 7): X-Argos-Renewal en summary
- notifications.openapi.yaml 0.1.1 -> 0.1.2 DRAFT: getNotificationSummary declara X-Argos-Renewal (enum ["1"]), convencion de getMediaAccess (004 3.2.0, requireSessionPassiveRenewal): valida sesion sin escribir lastActivityAt; solo en el sondeo de 60 s, parada en 401. spec.md (fila Q16-07) documentado.
- tasks.md: nota en T2274 (SPA + gancho servidor) y prueba roja 8b en T2272, sin renumerar ni [x]. Schema 0.1.2, error-catalog y STATE-NOTIF16-001 intactos. Pendiente Neo: excepcion en STATE-AUTH-SESSION-001 (noPollingInUi/passiveRenewalDoesNotTouch dice "solo esa operacion").

## 2026-11-30 — 016 Bloque F Caso B (T2272/T2274/T2275/T2277, keymaker T2273-T2276)
- (1) Incidente de proceso: tests/security/exploits/ui-invitation-logs ya estaba rojo desde 004a743 (Bloque E: notifications-api.ts con fetch propio, lista blanca sin actualizar; nadie corrio la prueba). Lista blanca + contención ampliadas y X-Argos-Renewal -> ['media-api.ts','notifications-api.ts'] (Decisión 7), tras dictamen /trinity APRUEBA CON CAMBIOS (aplicados); 9/9 verdes.
- (2) Ruta canónica de ficha = /?pet=<uuid>; PetsPage debe consumirla (regla en spec REQ-NOT16-009; T2272/T2275). (3) Foco misma ruta -> h2 del ancla, con location.key (T2272 2b, T2274, T2277). Sin [x], sin commit.
- 2026-11-30 architect Caso A: spec.md L216 NOTIFICATION_SWEEP_STEP_BUDGET_MS 20000->10000 (Neo b=A, verificado vs statement_timeout=10s, T2286); sin otras citas de 20000 en spec/data-model/tasks; sin [x], sin commit.
- 2026-11-30 architect: Caso A spec.md L216 presupuesto de barrido 10000 ms (Neo b=A, T2286).

## 2026-11-30 — 017 Pulido post-pruebas reales: paquete SDD creado (DRAFT)
- Creado specs/017-pulido-post-pruebas-reales/{spec,plan,tasks,research,data-model,quickstart}.md y contracts/README.md desde claude/inbox-feature-017.md (8 issues). 71 tareas T2300..T2396 (Fase 0:5, A:9, B:6, C:8, D:9, E:7, F:7, G:6, H:7, Cierre:7), todas [ ]; 51 IDs propios cubiertos 1:1 spec->tasks (comprobado por grep; verify-traceability --feature 017 requiere T2301).
- Orden: A #119 P0 -> B #121 -> C #120 -> D #126 -> E #122 -> F #125 -> G #128 -> H #123. Q17-01..06 recomendadas, firma en T2300.
- Cron Q16-13=B: T2391 [GOV] (cambio en scheduler.tf dentro del PR 017) + T2395 [HUM] apply por Neo; T2391 no [x] hasta confirmacion. Contratos 001..016 y src/generated intactos; sin rama, sin commit, sin push.

## 2026-11-30 — 017 T2302/T2303 actas /trinity y /rama aplicadas (Caso A, sin [x], sin commit)
- spec.md: AD-17-01..06 (+INV-BUG17-002/003, INV-MPT17-001). READER = alertsSummary neutro + alert null, accion READ_ALERTS en codigo (no enum RbacAction de 004), neutralizar antes de keepsCard, helper unico. Traductor de errores unico en cliente (catalogo generado vigente); requestId SOLO en log (ProblemDetails de 001 LOCKED, no se toca). petIds todo-o-nada; L53 corregida: no existe tope de mascotas por Tipi, solo maxItems 20 de peticion.
- occurredTime solo en data del registro SYMPTOM, sin DDL; R1 resuelto con delta symptom-time.schema.json (forma completa cerrada, 004 intacto) + sobre 3.4.0 delta (backup-envelope-v34.schema.json) + liftEnvelopeV33ToV34; hora fuera de enlaces publicos.
- Nuevos: contracts/openapi/households-pets.openapi.yaml, contracts/schemas/{symptom-time,backup-envelope-v34}.schema.json (0.1.0 DRAFT). plan.md, data-model.md, contracts/README.md y tasks.md ajustados; T2319 [GOV] nueva (compile-contracts 017 hoy sale sin compilar). Gates: verify-traceability --feature 017 CUMPLE (54/54), tsc 0. Sin escalamiento a Neo.

## 2026-11-30 — 017 correcciones D-1..D-3 del acta /mouse T2304 (MENOR)
- tasks.md: T2302 cita `AD-17-01`, `AD-17-02`, `AD-17-03`, `AD-17-04`; T2303 cita `AD-17-05` y `AD-17-06`; T2315 cita `AD-17-02` y `AD-17-03`; T2333 añade `AD-17-04` (todo o nada, sin tope salvo maxItems 20); T2341 añade `AD-17-06` (R8). Sin tareas nuevas, sin [x], sin commit.
- verify-traceability --feature 017: CUMPLE (54/54, pureza 0).

## 2026-11-30 — Registro ratificación 1.4.0 y cancelación Q17-06
- Orden de Neo (Logos). Editados spec.md (Resolución de Neo, 2 viñetas), data-model.md (Cuota de escenas) y plan.md (ADR-017-04).
- change_note del contrato 006 intacto (ya atribuye a Neo). Sin push/commit/[x].

## 2026-11-30 architect — Caso A: MEDIA-1/BAJA-1 oracle T2312 (AD-17-04)
- Decisión (a): allowlist explícita de `record-use-cases.ts` (escritores WRITE/DELETE_HEALTH_EVENTS ⊂ READ_ALERTS, no sirven a READER); el barrido exige EXACTAMENTE 1 llamador (helper único) en lecturas. Sin cambio de contrato ni src/.
- Tocado: spec.md (nota INV-BUG17-002 + AD-17-04), plan.md (ADR-017-02), tasks.md (T2312 regla (6) y título exacto; T2313 no refactoriza escritores). Sin [x].
- INV-SEC17-A2/A4/A5 son IDs de prueba locales del test, no IDs de spec; documentado en spec como id de prueba. Trazabilidad 017 CUMPLE.
- Pendiente keymaker (test): añadir `grep -v 'use-cases/record-use-cases.ts'` y renombrar «A LO SUMO» a «EXACTAMENTE un módulo» en t2312-seguridad-alertas-017.api.spec.ts.

### 2026-11-30 — 017 T2314 decisiones abiertas (AD-17-07, Caso A)
- Origen: mision Morpheus tras commit 8c178e6 (keymaker T2314). Sin push, commits, [x], ni toque a src/, tests, contratos ni src/generated.
- (1) lockOwnerThenPet agotado -> ERR-REC-CONFLICT 409 (INV-REG-003/REQ-BOR-005; descartados ERR-PET-VERSION-CONFLICT 412 y ERR-OWN12-RETRYABLE 503).
- (2) 411 chip (lengthRequired) y 400 FST_* shared (sharedFrameworkErrors): sin codigo (no hay codigo de catalogo; uno nuevo seria Caso B); allowlist por linea con marca INTENTIONAL-NO-CODE; shared sin error.message.
- (3) 22 interpolaciones DomainError -> texto estatico (detail viaja siempre a la respuesta, tambien en 5xx); field intacto; REVIEWED (Ajv, REQ-FAL7-005, arranque BD) se mantienen.
- Editados: specs/017-pulido-post-pruebas-reales/spec.md (bullet AD-17-07 + fila tabla AD), tasks.md (T2315). Trazabilidad 017 CUMPLE.

## 2026-11-30 — Decisiones de Neo D-1..D-4 (Bloque B 017, acta sati T2320)
- Registradas en spec.md «Resolución de Neo» (RESOLUCIÓN Bloque B) y nuevo AD-17-08 (tabla AD + bloque detallado: listas cerradas ficha/Tipis/admin, push/replace, EDGE-017-001, foco).
- D-1=A (?pet un solo uso; limitación tras F5), D-2=migrar /admin a ?tab con lectura única del hash, D-3=ctx al Bloque C (T2330), D-4=omitir defecto.
- Editados: spec.md, plan.md (ADR-017-01), tasks.md (T2320..T2324 anotadas). Sin src/tests/contratos, sin [x], sin commit. Trazabilidad 017 CUMPLE.

## 2026-11-30 — ALTA-1 oracle T2322: ubicación de use-url-tab-state (Caso A)
- Decisión: opción (b), copia recortada admin/admin-url-tab-state.ts; web/use-url-tab-state.ts queda canónico con comentarios sin "/admin" ni "portal de administración". (a) shared/ descartada: presentation-architecture.spec solo admite carpetas web|admin y web solo importa de sí misma (relajar aserciones prohibido).
- Editados: spec.md (AD-17-08), plan.md (ADR-017-01), tasks.md (T2322). Sin src/tests, sin [x], sin commit. Trazabilidad 017 verificada.

### 2026-11-30 — 017 bloque A2 (Caso B, directiva de Neo Nivel 2 + actualización «límites individuales por usuario»)
- Reabierto REQ-BUG17-001; retirada ratificación 1.4.0 (AD-17-09); T2311 vuelve a `[ ]` (reversión T2411). T2318 anotado (alcance REQ-BUG17-002/003; no bloquea B).
- Nuevos: REQ-BUG17-004..013, INV-BUG17-004..007, EDGE-017-008..016, SC-017-012..021, AD-17-09..20, tareas T2400..T2419 (A2 tras T2324, antes de C; deps de T2330 y T2390 incluyen T2419). Prefijo BUG17 para no tocar scripts.
- Contratos 0.1.0 DRAFT: scene-limits.schema.json, scene-limits.openapi.yaml, errors/error-catalog.json (5 códigos, depende de Q17-A2-07), enmiendas-propuestas-a2.md (Q17-A2-01..08, C-1..C-9, borrador Enmienda 009-D).
- Hallazgo clave: 250 × 45 000 µUSD = 11,25 USD > 5 USD (la semilla de Neo viola su regla); defecto 111 (Q17-A2-01). Tope de mascotas hoy sale de svc.maxPets (env al arrancar); AD-17-18 lo lee por solicitud.
- Sin src/tests/commits/[x]. verify-traceability 017: CUMPLE (87/87).

## 2026-11-30 — Reconciliación A2 con decisiones de Neo (Logos)
- Aplicadas Q17-A2-01..08: cupo 80 (3,60 USD ≤ 5), sin Enmienda 009-D (descartada, registro), absoluto de código 5 000 000 µUSD (AD-17-17 actualizado, AD-17-21), exención de catálogo levantada solo para A2 (AD-17-22), AD-17-23 (03..06 aprobadas).
- Ficheros: specs/017 spec.md, plan.md, data-model.md, quickstart.md, tasks.md, contracts/README.md, contracts/enmiendas-propuestas-a2.md, contracts/schemas/scene-limits.schema.json (descripción). Contratos scene-limits/catálogo siguen 0.1.0 DRAFT.
- T2400 [x] (firma Neo por Logos); T2409 reducida a E-006-02..04/E-009-01..02 DRAFT; T2411 anotada HECHA ba8e812. verify-traceability --feature 017 CUMPLE.

## 2026-11-30 · A2 afinado tras acta sati T2402 (H-17-A2-01..05) · AD-17-24
- Decisión AD-17-24: windowType CALENDAR|ROLLING_24H (windowKey null y resetsAt = salida del intento más antiguo en móvil); platformQuota null = sin dato, fila omitida, sin clave; scope cooldown PER_USER_SCENE, max_pets PLATFORM_INSTANT (x-sdd-scope-by-key); A2-05 anotado.
- Editados: scene-limits.schema.json, error-catalog.json (5 códigos A2), spec.md, enmiendas-propuestas-a2.md (006 queda en E-006-03 DRAFT). Gate traceability --feature 017 CUMPLE. Commit b353bec. openapi scene-limits.yaml ya venía modificado, no tocado ni incluido.
- Caso B (Morpheus): scene-limits.openapi.yaml +components.parameters.CsrfHeader (const "1") en PUT/POST, 401/403 heredados; códigos ERR-AUTH-* ya aplicados por c5f7040 (verificado, 0 ERR-ADMIN-UNAUTH/CSRF). Quité x-sdd-scope-by-key (Ajv strict lo rechazaba): scope por clave ahora en descripción de LimitKey. compile --feature 017 OK, traceability CUMPLE. Commit 9071e54.
2026-11-30 | architect | Oracle MEDIA-1 (regla techo gasto+costo>techo, == acepta) en REQ-BUG17-004/AD-17-13/EDGE-017-010; BAJA-3 ADR-017-14 contrato interno; traceability CUMPLE

### 2026-11-30 — 017 A2 BAJA-1 (Caso B Morpheus): If-Match ausente
- scene-limits.openapi.yaml PUT /admin/scene-limits/{key}: If-Match ausente = 422 ERR-SCHEMA-VALIDATION-FAILED (precedente 009); 412 se mantiene para desfasado. Codigo existente en catalogos 001/002/004/009 (sin inventar).
- spec.md: AD-17-25. compile-contracts 017: solo 2 comentarios de src/generated/v41/api/openapi-types.ts (descripcion); traza CUMPLE.

### 2026-11-30 — 017 A2 rangos de validacion (AD-17-26, mision Morpheus por T2410)
- Fijados rangos de los 11 limites: cupo global 1..5 000 000; fallos/cerrados/intentos 1..1000; cooldown 0..3600 (0 = desactivado valido); max_pets 1..8 (maximo contractual). Coherente con A2 (cupo 80, techo 1..5 000 000).
- Reconciliado: vista previa globalQuotaMax 0..1000 -> 0..5000000, capacityMicroUsd a 5e12, AllowanceWindow.max/remaining 200 -> 5000000. 0.1.0 DRAFT. spec.md AD-17-26.
- compile-contracts 017 regenera src/generated/v41 (se commitea con el contrato); traza 017 CUMPLE.

## 2026-11-30 — AD-17-27 VIGENTE (Q17-A2-09 = a) + roja 4 = (a)
- Spec: AD-17-27 vigente; clave scene.monthly_cap_absolute_micro_usd (1..5000000, PLATFORM_INSTANT); invariante techo<=absoluto<=5000000 (422 en la misma transaccion); techo efectivo min(techo,absoluto,tope duro); 11->12 claves; EDGE-017-017/018/019; AD-17-26 registra roja 4 = (a).
- Contrato 0.1.0 DRAFT (schema maxItems 12, LimitKey +1, OpenAPI 12); compile 017 OK, v41 regenerado; traza CUMPLE.
- t2405: roja 3 (INSERT con description) y roja 4 (retirada, 009 intacto) corregidas + prueba B-2 (SUPPORT=403, sin CSRF=403); 13/13 verde, tsc 0, oracles 0.

## 2026-12-01 — 017 A2 Caso B: decisiones de Neo sobre T2414 (a)-(e) (despacho Morpheus)
- AD-17-28 (a: bloqueos sin 409 al usuario, texto por causa con fecha/ventana; b: fila ausente = defecto, presente inválida = fallo cerrado), AD-17-29 (e: cupo 80 sembrado, rango 1..5 000 000), AD-17-30 (c: cuota por correo, tabla scene_email_quota_usage, SQLite 0049/PG 0045, PENDIENTE DE DICTAMEN DE /rama), AD-17-31 (d: solo documentación; inventario /link, borrado GitHub Morpheus).
- spec: REQ-BUG17-005/006/008/010/012, EDGE-017-014/015, nuevos REQ-BUG17-014, EDGE-017-020/021, SC-017-022. data-model: tabla, claves, migración, borrado de cuenta (propuesta A/B para /rama). plan.md alineado.
- tasks: T2420 [TEST] y T2421 [IMPL] nuevas (pendientes de /rama); T2311 ya estaba [ ]; «11»->«12» en T2402/T2403/T2405/T2406/T2415, quickstart y spec. Contratos intactos (sin compile). Traza 017 CUMPLE.
- Consecuencia a confirmar: absoluto presente fuera de rango pasa a fallo cerrado (antes caía a 5 000 000, EDGE-017-018).

## 2026-12-01 — 017 A2: acta /rama AD-17-30 aplicada (resoluciones de Neo 1..5)
- spec REQ-BUG17-014 (HMAC mail:/user:, secreto dedicado ARGOS_SCENE_QUOTA_HMAC_SECRET, arranque cerrado, retención A/B), EDGE-017-018 (absoluto presente fuera de rango = ERR-SCENE-DISABLED; solo techo>absoluto usa mínimo), EDGE-017-020/021, AD-17-30, SC-017-022; data-model (CHECK hex, secreto, rotación solo por fuga, nota sin FK/pg_dump REQ-PG-016); plan Nivel 2.
- tasks: T2420 (criterios a-e del acta) y T2421 (0049/0045 sin backfill, purga mail:, borrado user: en DeleteAccountUseCase, secreto, runbook) LISTAS, sin [x]; T2311 sigue [ ]. Contratos intactos. Traza 017 CUMPLE. Commit 195c4f1.

## 2026-12-01 — 017 A2 Caso B: resolución de Neo sobre MEDIA-1/BAJA-1/BAJA-2 de /oracle T2420/T2421/T2417
- MEDIA-1 = Opción 1: rango de scene.global_quota_max y ARGOS_SCENE_GLOBAL_QUOTA_MAX = 1..5 000 000 en ruta 009, provider-parameters y app-config; AD-17-26 (roja 4 modificada) y AD-17-29 (reconciliación: rango sintáctico, máximo efectivo por cupo×costo ≤ techo, AD-17-14) actualizados; t1258/t1296 se actualizan.
- BAJA-2: REQ-BUG17-012 aclara que solo el costo inválido del modelo ACTIVO bloquea con ERR-SCENE-DISABLED. BAJA-1: AD-17-31 documenta que el reinicio admin borra filas por correo del administrador (REQ-CFG9-006), sin prueba negativa obligatoria.
- tasks: nueva T2422 [IMPL] keymaker (cambio de rango + t1258/t1296); T2415/T2416/T2418 dependen de T2422 y siguen [ ]; T2311 sigue [ ]. Contratos intactos (sin compile). Traza 017 CUMPLE.

## 2026-12-01 — 017 A2 Caso B: resoluciones de Neo sobre MEDIA-1/MEDIA-2/BAJA-1/H-PRE de /oracle A2 (despacho Morpheus)
- AD-17-32 (MEDIA-2 = 2 + unificación: retiro de QuotaEditor; ruta 009 evalúa evaluateSceneSaveRule con costos y techo de BD) y AD-17-33 (MEDIA-1 = b: respaldos de cuota propia sin «este mes»); AD-17-14/AD-17-29, REQ-BUG17-006/009/010/011 actualizados (BAJA-1 aria-label único por límite en REQ-BUG17-009).
- tasks: nueva T2423 [IMPL] keymaker (5 partes: unificación+cruce techo 2 000 000/cupo 100, MEDIA-1 b, aria-label, H-PRE registro de roles, VERIF-1 t1306); T2419 depende de T2423; T2415/T2422 en REVIEW intactas; sin [x].
- T2409: E-006-02..04 y E-009-01..02 redactadas DRAFT en contracts/enmiendas-propuestas-a2.md; firma pendiente de Neo, T2409 sigue [ ]; sin tocar LOCKED ni src/generated (sin compile). Traza 017 CUMPLE.

## 2026-12-01 — 017 T2333 ESCALADA-1/BAJA-1/BAJA-2 (Caso B, despacho Morpheus)
- Opcion (b): petIds [] = 422 (minItems 1), clave ausente = 004; se quita «o vacio» de createHousehold. Justificacion: PetIdList se comparte con el PUT (vacio sin sentido) y coincide con el codigo entregado y el control de 004. AD-17-34.
- Cabecera del contrato: excepcion explicita D-108-4 (PUT: 404 ERR-HOUSE-NOT-FOUND/403 antes de 422); «422 antes de leer repositorios» solo POST. Nota BAJA-2 (regenerar cliente tipado 002) en spec y T2333.
- Sin cambio de schema ni de pruebas T2331. compile-contracts --feature 017 solo cambio un comentario en src/generated/v41. Traza 017 CUMPLE. Sin [x].

## 2026-12-01 architect 017 — Caso B H-17-D1 (AD-17-35)
- Decision: delta de ENTRADA CreateCustomParameterInputV17/UpdateCustomParameterInputV17 en contracts/schemas/symptom-time.schema.json (cerrados, x-sdd-metadata 0.1.0 DRAFT); occurredTime opcional-nullable HH:mm solo con SYMPTOM. PATCH: omitir = conservar, null = borrar; categoria omitida se valida contra la persistida en el caso de uso. 004 intacto.
- T2344 sin migracion ni columna (vive en data); orden de listado y validacion de respaldo 3.4.0 sin cambio. spec.md (AD-17-35 + REQ-PAR17-004), data-model.md y tasks.md (T2340/T2341/T2344) actualizados; compilado con compile-contracts.sh --feature 017 (src/generated/v41 por script).
- Incidente propio: una escritura truncó tasks.md del working tree; reconstruido = HEAD + marcas [x] de Neo (T2311, T2319, T2401..T2423, T2330..T2337, iter 91). Commit solo con mis 3 ediciones; Morpheus debe verificar que no se perdió otra edición sin commitear.

## 2026-12-01 architect 017 — Notas de spec por decision sati T2341 (AD-17-36)
- REQ-PAR17-005: marcador deshabilitado «Elige una categoría» solo en el alta (valor ''), sin marcador en edición; criterio medible y fila nueva AD-17-36 (solo presentación, sin contratos).
- Eje X de peso: 2 a 8 marcas (floor(anchoInterior/72), máx. 8, 1 si un punto) en REQ-PAR17-003 y T2343/T2347 (no existía «2 a 6» en spec/tasks); T2345 suma placeholder/initialRecordValues/select.
- Traza 017 CUMPLE; commit 96035da solo de spec.md y tasks.md (mis 3 líneas; marcas [x] de Neo siguen sin commitear en el working tree). Sin [x].

## 2026-12-01 architect 017 — Rango de ancho de la gráfica [240, 720] (sati T2346 H2)
- spec.md: nota en fila AD-17-36 y en REQ-PAR17-003 con el rango [240, 720] y su razón (WCAG 1.4.4/1.4.10 a 320 px). No existía ninguna cita «[280, 720]» ni «280» como mínimo en spec.md/tasks.md (solo la acta sati y el código), así que tasks.md no se tocó.
- Traza 017 CUMPLE; commit solo de spec.md (tasks.md fuera: contiene marcas [x] de Neo sin commitear). Sin [x]/push.

## 2026-12-01 architect 017 — T2360 confirmación research.md R-1 (países)
- R-1 CONFIRMADA (Q17-04 = A firmada): coherente con REQ-UXC17-002/003/004, NFR-017-003, ADR-017-07, T2361/T2362 y EDGE-017-007. Solo texto en research.md: sustituye PHONE_COUNTRIES (9 entradas) de phone-e164.ts, clave = ISO alfa-2, `OTHER` se conserva, descomposición por prefijo más largo/defecto en +1/+7, 249 ISO (≈240 orientativo). Sin cambio de contratos, spec.md ni tasks.md; sin [x].
- Nota: casilla T2300 sigue [ ] en tasks.md (firma ya en spec.md); es marca de Neo. Traza 017 CUMPLE.

## 2026-12-01 architect 017 — H-17-F1 (Caso B de sati T2360): reformulacion REQ-UXC17-002 / T2361(2)
- Verificado en src/: solo AccountPhone.tsx tiene type="tel"; Ficha QR solo casilla; cuidador sin telefono.
- spec.md: REQ-UXC17-002 y SC-017-008 reformulados («CountrySelect es el unico selector de indicativo; sin otro type="tel" ni select de paises en src/»). tasks.md: T2361(2) = prueba de fuentes; T2362 y T2365 ajustados en texto. Sin contratos, src/ ni tests; sin [x].
- R-1 (research.md) sigue coherente (dataset estatico + componente unico; no menciona «todos los formularios»). Traza 017 CUMPLE.

## 2026-12-01 architect 017 — Bloque G, Caso B de sati T2370 (H-17-G1..G4)
- spec.md (AD-17-08): sustituye "Reservado" por Mi perfil: pantalla account en web/use-url-tab-state.ts, ?tab=datos|seguridad|preferencias|legal (sin sub, H-17-G2), push por grupo, normalizacion con replace, ?tab valida gana sobre #notificaciones (abre Preferencias, compat 016).
- tasks.md: T2372 (modulo, hash, tab, LEGAL_LINK_CLASS 48 px solo en panel Legal, H-17-G4), T2374 (re-ejecutar e2e E t2355 y F t2365, H-17-G3), T2375 (oracle incluye nota). Sin contratos/src/tests/[x]. Traza 017 CUMPLE; commit d309515 solo mis hunks (marca [x] de Neo en linea 146 sin commitear).

## 2026-12-01 architect 017 — Bloque H, Caso B de sati T2380 (H-17-H1..H5)
- spec.md: AD-17-37 (sin delta de lectura ni enmienda de care.openapi.yaml; composición en cliente; listLog en care-api.ts, 1+N, perezosa, concurrencia 4; H-17-H4/H5 como notas; D-H1 No, D-H2 botón, D-H3 No); REQ-CUI17-001 y fila Bloque H ajustados; AD-17-08 gana el contrato de URL `mascotas`.
- tasks.md: T2380 (cláusula de delta eliminada), T2382 (listRoutines(petId,true)+listLog), T2383 (extiende use-url-tab-state.ts, parser puro, EDGE-017-001). Sin contratos/src/tests/[x]. Traza 017 CUMPLE.

## 2026-12-01 architect 017 — Bloque I (diseño; guardrail Principio VI)
- spec.md: US-I (REQ-ADM17-001..007, REQ-CUI17-003..005, REQ-ESC17-001..003), AD-17-38..42, Q17-I-01..04, EDGE-017-022..026, SC-017-023..027; fila I en tabla de bloques. AD-17-42 modifica el «conteo global visible» de AD-17-16/23. AD-17-37: «sin paginar en cliente» (BAJA-1 A).
- Punto B (tope 5 USD) afecta Principio VI: borrador claude/enmienda-constitucional-017-bloque-I-2026-12-01.md (Enmienda 017-A, MINOR 3.12.0, opciones U/D/N). Constitución NO editada. Sin código ni contrato del punto B hasta T2441 (Neo).
- tasks.md: Bloque I T2440..T2457 (T2441 [HUM] Nivel 2; T2445..T2448 bloqueadas por T2441; T2390 depende de T2457); T2382 ajustada («sin paginar en cliente, tope 100»; [x] intacta). Traza 017 CUMPLE. Sin [x]/APPROVED/push.

## 2026-12-01 architect 017 — Bloque I ajustado a Q17-I-01 = U (1e3a0f7)
- spec.md/tasks.md: U sin opciones D/N (11 claves, sin tope de 5 USD en código, 5 USD = semilla); Q17-I-01..04 resueltas/ratificadas; Q17-I-02 conserva solo la pregunta opcional del equivalente en pesos (defecto: no).
- H-17-I3: mensaje ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED sin cifras globales (texto nuevo en spec EDGE-017-025, T2442(5), T2443). H-17-I1/I2/I4/I5/I7 incorporadas en T2442/T2443/T2455; T2445..T2448 desbloqueadas con U (contratos a 11 claves vía compile-contracts.sh en T2446). Sin src/tests/contratos, sin [x]/push. Traza 017 CUMPLE.

## 2026-12-01 architect 017 — T2446 contrato scene-limits a 11 claves (opcion U)
- scene-limits.schema.json: LimitKey sin scene.monthly_cap_absolute_micro_usd, SceneLimitsList maxItems 11; techo 1..MAX_SAFE_INTEGER (9007199254740991), 5000000 solo semilla; maximos derivados (LimitValue, LimitItem min/max, monthSpend/monthlyCap, ImagesFit.fits, preview fits/monthlyCap) a la cota tecnica. openapi (change_note, summary, 422) y data-model.md (fila absoluta inerte) alineados.
- Recompilado con compile-contracts.sh --feature 017 (4 archivos de src/generated/v41); tsc 0; traza 017 CUMPLE. Sin src/tests, sin [x]/push.

## 2026-12-01 architect 017 — DEUDA-017-OWNER-CHANGED-CONFLICT analizada
- Solucion: lanzar DomainErrorV31('ERR-REC-CONFLICT') en lockOwnerThenPet (precedente record-use-cases:229; problem-details ya acepta V31); borrar subclase privada. Sin cambio de catalogo/contrato; Nivel 2: no.
- Unico ajuste de test: t2314 security toBeInstanceOf(DomainError) -> DomainErrorV31. Doc: claude/architect-017-owner-changed-conflicto-2026-12-01.md. Sin src/tests/contratos, sin [x]/push.

## 2026-12-01 architect 017 — decision de traza estricta T2393
- Recomienda A acotada: 2 IDs (NFR-017-001, SC-017-011) en EXCLUDED_BY_DECISION para feature 017 (precedente 015/016); B descartada (el script solo cuenta src/). Nivel 2: SI (requiere confirmacion de Neo). Doc claude/architect-017-traza-estricta-2026-12-01.md. Sin src/script/spec editados, sin [x]/push.

## 2026-12-01 architect 017 — Bloque J (pulido tras pruebas manuales de Neo, iter 114)
- spec.md: US-J (REQ-ADM17-008..011, REQ-PAR17-006/007, REQ-UXC17-005/006, REQ-PRF17-004..006, REQ-CUI17-006..008), AD-17-43..47, Q17-J-01..03, EDGE-017-027..032, SC-017-028..032; fila J en la tabla. Modifica AD-17-08 (Mi perfil: 3 grupos, ?tab=legal -> datos con replace), AD-17-37 (5) (H-17-H5 levantado) y notas en REQ-ADM17-002, REQ-PAR17-002, REQ-UXC17-002, REQ-CUI17-002, REQ-PRF17-003.
- tasks.md: Bloque J T2460..T2476 (sati, 5 rojas, 5 impl, local, e2e/axe, oracle, cierre, [HUM] T2475, re-cierre T2476 = repite T2393 con test:gate unico). T2390/T2392/T2393 [x] intactos; T2394 depende tambien de T2476.
- Nivel 2: ninguno (Caso A, solo src/presentation; sin contratos, deps, constitucion). H-17-J1 INFO: «Acerca de» esta en AppShell, no en el pie. Traza 017 CUMPLE. Sin src/tests/contratos, sin [x]/APPROVED/push.

## 2026-12-01 architect 017 — Bloque J: acta sati convertida en plan por sub-bloques J1..J5
- tasks.md: Bloque J reorganizado en J1 (T2461/T2466 AdminCard+AccordionBlock), J2 (T2462/T2467 date-calendar.ts+DateField), J3 (T2463/T2468 SectionPurpose), J4 (T2464/T2469 Mi perfil de 3), J5 (T2465/T2470 CareBlock+RoutineHistoryBlock+useRoutineHistory); IDs T2460..T2476 conservados (cada par ya coincidia); T2477 [HUM] nuevo para D-J1/D-J2 (PENDIENTES DE NEO, no asumidas; recomendadas: aceptar 44x48 a 320 / calendario propio A). D-J3..D-J6 con defecto aplicable (Q17-J-06..09). T2462/T2467 bloqueadas por T2477.
- spec.md: REQ-ADM17-008..010 (h2 «Parametros» conserva id parameters-heading, un solo h3 Texto base), REQ-ADM17-009 (membresia 4 bloques), REQ-PAR17-006/007 (dialogo modal, contrato DateField intacto, t1033/t530 reescritos), REQ-UXC17-005/006 (copy, Archivos arriba y con archivos), REQ-PRF17-004, REQ-CUI17-006/007 (orden, notas a la finalidad H-17-J9, RBAC H-17-J8), EDGE-017-029, Q17-J-01..09, AD-17-44 ajustada, AD-17-48 nueva. H-17-J1 del architect renombrado H-17-J0 (choque de numeracion con sati).
- Dudas de copy verificadas en codigo: tamano maximo de Archivos OMITIDO (ARGOS_MEDIA_MAX_BYTES configurable <=10 MiB, sin constante en cliente); frase «Quien reciba el enlace solo ve lo que elijas aqui» OMITIDA (opciones de ShareLinks solo gobiernan microchip, archivos clinicos y fecha de fallecimiento; no es absoluta). H-17-J8: ListCareLogUseCase exige canViewRoutines (true para titular y todo cuidador activo, incl. VIEW_ONLY).
- Sin src/tests/contratos, sin [x]/APPROVED/push. Traza 017 CUMPLE (156/181 sin cambio de IDs).

## 2026-12-02 architect 018 — Fase 1 de planificación (Seguridad 2.0)
- Creado specs/018-seguridad-2-0/{spec,plan,tasks,research,quickstart}.md (DRAFT, sin firma). Orden: Fase 0 -> A [GH:#98] -> B [GH:#30] -> C cobertura >= 95 % -> Cierre. IDs T2500..T2597 (68 tareas). Política de pre-autorizaciones de Neo en spec.
- Hallazgo: casi todo #98 ya está en repo (PHONE_HMAC_KEY, ORIGIN_VERIFY, SCENE_QUOTA, exclusiones /e/, /api/emergency/, petIds, flag PETS); A = verificación + deriva + X-Origin-Verify fail-open -> Q18-01. Cobertura base: ramas 92,34 % (domain+application, vite.config.ts).
- Herramientas: disponibles semgrep, terraform, vitest cov, playwright (node_modules), gh, docker; faltan gitleaks, trufflehog, tfsec, checkov, trivy, ZAP, k6. Sin src/tests/contratos editados, sin [x]/APPROVED/push/Logos.

## 2026-12-02 architect 018 — Correcciones post-/oracle (acta oracle-018-planificacion)
- MEDIA-1: feature-012-limits.ts existe en src/domain/platform; spec (línea base, REQ-IAC18-009) y T2517 corregidos a "verificar ubicación, cerrar INFO", sin mover archivo.
- BAJA-1 research.md; BAJA-2 nueva Q18-06 (A manual / B TF_VAR, rec. B, pendiente de Neo) en spec y T2512; BAJA-3 exenciones reales en T2514 y plan ADR-018-03; INFO 246->247; Q18-04 marcada redundante pendiente de Neo (spec, T2501).
- Sin cambios de estructura de tareas; todo [ ], DRAFT; sin src/contracts.

## 2026-12-02 architect 018 — Correcciones /mouse (D-3..D-9, D-11)
- tasks.md: T2584 y T2587 enumeran los 4 gates de etapa 1 (incl. verify-traceability --feature 018); T2585 aclara ejecución tras T2586; NFR-018-003 en T2555/T2556, NFR-018-004 en T2532, EDGE-018-002 en T2559, EDGE-018-003 en T2561; rutas completas de app-config.ts/origin-verify.ts (T2510/12/14/15/54); encabezados Fase 0 y Cierre con [GH:#98] [GH:#30]; T2536 con ruta t1525 confirmada en disco.
- quickstart.md: [NEO] -> [HUM]. D-1 NO tocado (decisión Morpheus/Neo). 68 tareas, todo [ ], DRAFT.

## 2026-12-02 architect 018 — FASE 1: decisiones de Neo (iter 124) incorporadas (solo texto)
- spec/plan/tasks/research/quickstart: Q18-01..06 pasan de pendiente a "RESUELTA por Neo (2026-12-02)": 01=A fail-closed (secreto en T2595), 02=A, 03=Diferir (DEUDA-018-CLAMAV-UPLOADS), 04=herramientas instaladas, 05=A (T2585), 06=B (TF_VAR/Terraform).
- D-1=A en T2501/plan (`--feature 018`, `contracts/` solo si se declaran). D-6: rutas completas de app-config.ts/origin-verify.ts en spec.md y plan.md. Q18-06=B sin tarea nueva: T2512 (prueba) + T2516 (IaC); ADR-018-07/08 en plan.
- Nuevo claude/deuda-018-clamav-uploads.md (no hay registro único de deuda; son archivos por feature). 68 tareas, todo [ ], DRAFT; sin tocar scripts/src/contracts.

## 2026-12-02 architect 018 — Delta Fase 0 (resoluciones 1–9 de Neo, Logos iter 128), pendiente re-firma Nivel 2
- spec.md: sección «Delta Fase 0 — pendiente re-firma Nivel 2»; EDGE-018-007..015; REQ-IAC18-007 (staging fail-closed, INV-11), REQ-IAC18-008 (R2 huella SHA-256), REQ-SEC18-005 (B5-H01/02/03/06/08/09 y retención 30 días), REQ-COV18-002 (v8/vite.config), NFR-018-002 (lista cerrada de IDs solo-proceso).
- tasks.md: T2595→T2595a/b; nuevas T2505 (re-firma), T2523..T2526, T2564..T2567, T2569, T2589; retiradas T2518, T2583, T2584 (podas M18-01..18); T2515/T2516 dependen de T2504/T2505/T2523/T2525. 77 tareas, todo [ ] salvo T2500/T2592 de Neo intactas.
- plan.md (gate único Fase 0, ADR-018-03/06 delta, ADR-018-09/10), research.md y quickstart.md (runbook único a→b). Sin src/terraform/scripts. verify-traceability 018 CUMPLE (48/48); verify-oracles FALLA por 4 oráculos débiles en tests/security/t2512/t2514 (no tocados por mí).

## 2026-12-02 [architect] Caso B del Bloque B (018): t2538 b2 y H-018-B6-01b
- Doc: `claude/architect-018-casoB-2026-12-02.md`. Sin cambios de código ni de pruebas.
- (1) Recomendada opción A: 403 genérico en gobernanza/disputas (INV-ADM15-004 LOCKED, TRI-F-05/23; REQ-ADM9-005 no exige código) + mover `hasForeignOrigin` antes de strictBody en `POST /api/admin/disputes/:id/step-up`; prueba b2 en dos clases (código CSRF en admin.routes, 403 genérico sin código en el resto). Opción B = cambio de contrato LOCKED, escalada a Neo.
- (2) Recomendada mantener bloqueo por identificador (trade-off ya aceptado en 001 L280) con el límite por IP de B9 como mitigación; pedir a Neo reafirmar riesgo residual.

## 2026-12-02 [architect] 018 — decisiones de Neo del Bloque B (iter 132) incorporadas (solo texto)
- tasks.md: T2546/T2548 a `/rama`+`/keymaker`; T2594 con residuales aceptados; T2595b con ARGOS_TRUST_PROXY_HOPS y HSTS; sección «Decisiones del Bloque B». spec.md, plan.md (ADR-018-11), research.md y quickstart.md alineados (scrypt N=2^15, T436 solo terraform/tests/*.tftest.hcl).
- Sin [x], sin APPROVED/LOCKED; nota: el delta iter 132 es parte de la firma. traceability 018 CUMPLE; oracles CUMPLE.

## 2026-12-02 [architect] 019 — Rediseño visual 2.0 (GH:#29): spec/plan/tasks creados (DRAFT)
- specs/019-rediseno-visual-2/{spec,plan,tasks}.md. 57 tareas T2600..T2692 (Fase 0=7, A=10, B=9, C=14, D=10, Cierre=7), todas [ ] con `Linked PR: _pendiente_` y [GH:#29]; 14 drafts Superdesign referenciados por tarea. Sin contratos (como 018).
- Decisiones: tokens primero (AD-19-01); escena oculta en Mascotas dejando de montar HomeSceneImage (Q19-02); T2604 añade soporte `--feature 019` a verify-traceability; versión 0.19.0 en cierre. Hallazgos: no existe tipi-marca-sin-fondo.zip en raíz (solo `Claude outputs/tipi-marca.zip`) -> Q19-01; no hay Apple en el código actual.
- Q19-01..06 con defecto. Sin [x], sin commit, sin push.

## 2026-12-02 [architect] 019 — corrección H-M019-01/02 tras BLOCKED de /mouse (T2601)
- tasks.md:48 (T2618) +EDGE-019-004; :93 (T2682) +EDGE-019-004; :92 (T2681) +EDGE-019-003. Rangos corregidos: tasks.md:14-16 y plan.md:28 (B T2620..T2628, C T2640..T2653, D T2660..T2669).
- Solo texto de trazabilidad; sin tareas nuevas, sin [x], sin commit/push, sin gh-project-sync.

## 2026-12-02 [architect] 019 — Q19-01..06 resueltas por Neo (Logos) incorporadas
- spec.md:46,76-81 (REQ-BRA19-002 y Q19-01..06 marcadas RESUELTAS; 01=b, 02..06=1); plan.md:20 (AD-19-05), :24 (AD-19-09 pins version-unica-015/t778), :40 (R19-03 cerrado); tasks.md:28, :36 (T2605 ahora inventario sin zip), :37 (T2606 quita rect de *-crema.svg), :94 (T2683 pins).
- Sin cambio de alcance/contratos/estados; sin [x], sin commit/push, sin gh-project-sync (#29 sigue In Progress).

## 2026-12-03 [architect] 020 — Pulido UX, QR/Medios y Localización (GH:#133,#134,#135,#136,#142,#143): spec/plan/tasks/contratos creados (DRAFT)
- specs/020-pulido-ux-qr-localizacion/{spec,plan,tasks,research,data-model,quickstart}.md + contracts/ (README, errors/error-catalog.json con ERR-SCENE-NO-PETS, schemas: scene-eligibility, emergency-photo, symptom-time-zone, invite-by-email; openapi: emergency-photo, about-photo-delete, country-hint, invite-by-email). 97 tareas T2700..T2857, todas [ ] con `Linked PR: _pendiente_`; cierre T2857 asocia el PR.
- Decisiones: orden A, E, B, C, D, F (E fija cascarón y Button sm); AD-20-01..19 en plan.md; foto de QR por ruta propia con misma guarda; invitación por correo con 202 neutro (sin enumeración); país por CF-IPCountry sin IP en endpoint autenticado; 0 DDL; 0 dependencias.
- Dudas para Neo: Q20-01 (hora síntoma: A wall+IANA vs B UTC, choca con contrato 017), Q20-02 (pie de Acerca de = photoAlt), Q20-03 (cabecera móvil), Q20-04 (invitar por correo neutro vs mostrar coincidencia), Q20-05 (versión 1.1.0), Q20-06 (Cloudflare visitor-location). Sin [x], sin push, sin gh-project-sync.

## 2026-12-03 [architect] 020 — ajustes tras /trinity, /rama y /mifune (1 ronda)
- Aplicado: invitar por correo con findVerifiedByEmail y SIN sellado (rama 1, trinity 1-2); foto QR: solo principal, bytes saneados, falla cerrado, singleSegment 'photo' y pruebas 012 SC-012-125/126, nueva T2755a, token {43}, Content-Disposition; DELETE About con patrón cola/purga, 200+etag, 412 antes de idempotencia; ERR-SCENE-NO-PETS a versión generada posterior a v41 (T2709), NO_PETS antes de CONSENT, filtro excluye DECEASED; alertas sin «Sin alertas»; country-hint con limitador nuevo y alcance de INV-020-004; residuales aceptados en spec; Q20-07 (consentimiento de foto pública).
- Mifune: T2709 sin Q20-01 (3.5.0 pasa a T2801), T2793 solo cliente, orden real E antes de A (T2715 dep T2739), T2716 dep T2717, T2706 índice dep T2703, T2700 || T2701, T2738 dep T2704. No aplicados (opcionales): fusiones y recorte de AUDIT. 99 tareas.

## 2026-12-03 [architect] 020 — correcciones /mouse D-01..D-04
- emergency-photo.schema.json cerrado (3 props 012 por $ref + photoUrl) y marcado como enmienda de REQ-QR12-004 'sin foto' (Neo, T2704); spec orden E,A; [GH] en T2700/T2701; T2755a documentada. Sin segunda ronda de mouse (decide Morpheus).

## 2026-12-03 [architect] 020 T2708 — delta sobre de respaldo 3.5.0 (DRAFT)
- Creado specs/020-pulido-ux-qr-localizacion/contracts/schemas/backup-envelope-v35.schema.json (Q20-01=A): BackupCustomParameterRecordV35 (+occurredTimeZone opcional-nullable por $ref a symptom-time-zone) y BackupEnvelopeV35 (const 3.5.0); extends 017 v34 sin editarlo. Nota del residual ERR-BACKUP-VERSION-UNSUPPORTED incluida.
- Catalogo: ERR-BACKUP-VERSION-UNSUPPORTED ya existe (001/004); sin cambios. Sin [x], sin commit, estado DRAFT.

## 2026-12-03 [architect] 020 — plan saneo al guardar + migracion de fotos (DRAFT)
- Creado claude/architect-020-saneo-guardado-migracion.md: sanear en PutAvatar conservando solo Orientation (JPEG APP1 minimo, PNG eXIf minimo, WebP sin orientacion por defecto); migracion por lotes idempotente por punto fijo, sin columna, reusa flujo INTENT/replaceAvatar, sin copia previa (irreversible por diseno), logs sin valores.
- Impacto 004: REQ-AVA-001/002 y descripcion putAvatar requieren enmienda MINOR (NO editados). 011 sin cambio de contrato. Tareas T2900..T2909, preguntas Q-S1..S5. Sin [x], sin commit/push.

## 2026-12-03 — /architect · enmienda ENM-004-AVA-SANEO y bloque G
- Creada claude/enmienda-004-AVA-SANEO.md (DRAFT, firma pendiente de Neo); tasks.md +T2900..T2908 (108 tareas); verify-traceability 020 CUMPLE. Sin src/tests/commits.

## 2026-12-04 · Feature 021 · redacción de specs/021-fotos-invitaciones-pulido-residual (DRAFT)
- Leídos inbox-021, entorno, bus y formato 020. Creados spec, plan, tasks (74 tareas T2909..T3004, 8 bloques), research, data-model, quickstart y 3 contratos DRAFT 0.1.0 + README. Sin [x], sin tocar contratos 001..020, sin código.
- Hallazgos: Q-B1 ya implementado en 020 (PutAvatarUseCase sanea); Q-B3 ya documentado como aceptado en feature-012-limits.ts; Issues [021] abiertos (#137,#138,#139,#147..#150) fuera del inbox; verify-traceability no soporta --feature 021 (T2910).
- 10 preguntas Q21-01..Q21-10 para Neo al final de spec.md.

## 2026-12-04 · Feature 021 · ajuste único tras D-A..D-F de Neo (DRAFT)
- Reescritos spec, plan, tasks, research, data-model, quickstart; eliminado contracts/ (3 JSON + README: 0 contratos). Sin código, sin [x], sin APPROVED/LOCKED, Linked PR _pendiente_.
- Aplicado: D-A (caducidad de todas las invitaciones por correo, EDGE-021-001/002), D-B/D-C/D-D (IAM bucket mínimo, apply sin respaldo, residual escrito), D-E (recortes 1,2,5,8 y técnicos 3,4,6,7,9), D-F (#137..#150 fuera). B-01..B-04 y rama H-02/H-07, trinity S01/S02/S09..S18 como EDGE-021-001..014; Success Criteria SC-021-001..008.
- 74 → 51 tareas (Fase 0 8, C 13, A 6, B 9, D 2, E 2, F 6, Cierre 5). Decisión que requiere ojos de Neo/rama: discriminador `inviteChannel` exige UNA migración aditiva por motor (H-02 rechaza la etiqueta de texto).

## 2026-12-04 — Delta 021-bis (7 Issues GH #137, #138, #139, #147, #148, #149, #150)
- Añadidos a spec/plan/tasks de 021 como delta `DRAFT — pendiente de firma de Neo`: bloques G..M, T3005..T3089 (85 tareas, todas `[ ]`), REQ-UXM21/PER21/ADM21/PRF21/REG21/CIC21/BUG21, EDGE-021-015..021, INV-021-004..006, NFR-021-006/007, SC-021-009..014, decisiones por defecto DD-21-01..13.
- Contrato nuevo DRAFT (solo #149): `specs/021-.../contracts/{openapi/terms-acceptance.openapi.yaml, schemas/terms-acceptance.schema.json, errors/error-catalog.json}`.
- `scripts/verify-traceability.sh`: OWNED_021 ampliado. Gates: verify-traceability --feature 021 CUMPLE (99/99), verify-oracles CUMPLE.

## 2026-12-04 — 021 Bloque N (#148 punto 5, foto de perfil sin recorte) — DRAFT
- Decisión firme de Neo: sin recorte; imagen completa + foco x/y (enteros 0..100). Sustituye DD-21-01 sin tocar T3062/T3063.
- Creados (DRAFT): specs/021-.../avatar-focus-annex.md, contracts/{openapi/avatar-focus.openapi.yaml, schemas/avatar-focus.schema.json, errors/avatar-focus.error-catalog.json}; spec.md (delta 021-ter) y tasks.md (T3090..T3108).
- Límites: 2 MiB, lado 64..4096, 8 MP, cliente <=2048 px. Migración aditiva SQLite 0052 / PG 0048.
- Gates: verify-traceability --feature 021 CUMPLE; verify-oracles CUMPLE.

## 2026-12-04 — 021-ter perfil admin (#139)
- Diseño DRAFT: DD-21-14..18, REQ-ADM21-005..009, INV-021-007/008, EDGE-021-022..024, NFR-021-008, SC-021-015; tareas T3090..T3109 (bloque I-bis).
- Contrato DRAFT: specs/021-.../contracts/{openapi/admin-profile.openapi.yaml,schemas/admin-profile.schema.json}; sin errores nuevos. Migración propuesta: admin_profiles (pg 0048, sqlite 0052).
- Hallazgo: el admin entra solo con Google, no tiene contraseña; el cambio de contraseña se sustituye por «cerrar otras sesiones» (DD-21-16).
- Gates: verify-traceability --feature 021 CUMPLE (116/116), verify-oracles CUMPLE.

## 2026-12-04 — 021-quater (admin con contraseña)
Decisiones de Neo incorporadas (DD-21-19..21); por defecto DD-22..25 (raíz opt-in, cambio voluntario, sin caducidad de temporal, tablas propias). Archivos: admin-credentials-annex.md, spec.md, tasks.md (T3110..T3129). Gates CUMPLE. Pendiente firma T3110.

## 2026-12-04 — 021-quater (admin con contraseña)
Decisiones de Neo incorporadas (DD-21-19..21); por defecto DD-22..25. Archivos: admin-credentials-annex.md, spec.md, tasks.md (T3110..T3129). Gates CUMPLE. Pendiente firma T3110.

## 2026-12-04 — Admin usuario+contraseña (GH:#139): colisión con Bloque O
- Escribí un delta completo (T3110..T3135, DD-21-19..28) y descubrí que otro autor había añadido en paralelo el Bloque O / `admin-credentials-annex.md` (T3110..T3129, DD-21-19..25, con decisiones de Neo: restablecer fuera de alcance, EXT-21-01). Retiré mis anexos a `claude/propuesta-021-admin-password-architect/` (anexo, openapi, schema, catálogo) y mis bloques de spec/tasks; no toqué lo del otro.
- Hallazgo: T3090..T3108 duplicados entre Bloque N e I-bis. Gates verify-traceability/oracles: CUMPLE.

## 2026-12-04 — 021 renumeracion I-bis (integridad)
- Bloque I-bis (perfil admin) T3090..T3109 -> T3130..T3149; EDGE-021-022/023/024 (I-bis) -> 030/031/032 (025..029 son del Bloque O); migraciones I-bis -> PG 0050 / SQLite 0054. Dep de T3110 T3090->T3130. N y O sin cambios. Gates: traceability CUMPLE; oracles FALLA por tests/unit/t3092-backfill-person-id-admin-local-021.spec.ts (ajeno, no tocado).

## 2026-12-04 — 021-quinquies: campana de /admin persistida (DRAFT)
- DD-21-26: persistir solo el estado de lectura por administrador (tabla admin_notification_reads), eventos siguen derivados de solicitudes/disputas; descartada tabla de eventos con productores (tocaría flujos APPROVED 015/011). Actor = admin_id de sesión.
- Migración: PG 0051 / SQLite 0055. NO 0050/0054 como pedía la misión: ya reservados por I-bis (T3133, admin_profiles); N=0048/0052, O=0049/0053; disco llega a SQLite 0051 / PG 0047. Sin FK a admin_id (DD-21-27), retención 90 días (DD-21-28).
- Archivos: specs/021-.../admin-notifications-annex.md, spec.md (delta 021-quinquies), tasks.md Bloque P T3153..T3167. Gates traceability/oracles CUMPLE.

## 2026-12-04 — 021-quinquies: delta aditivo 004/002 assignments (DRAFT)
- Deriva contrato/código: 23e74e7 ya permite GET a todo rol con acceso (filtrado a Tipis ACTIVE); el contrato APPROVED 004 3.5.0 dice solo Propietario Legal. Propuesta MINOR 3.6.0, 403 conservado declarado, esquema sin cambios.
- Archivos: specs/021-.../assignments-read-annex.md (DRAFT), Bloque Q T3168..T3171 (firma Neo T3168). No se editaron 004/002.

## 2026-12-04 — Correcciones del gate /mouse del delta 021-quinquies (H-M021q-01, -03..-06)
- Decisión CC-A021q-01: US-021-N queda solo para «Foto de perfil sin recorte» (Bloque N); «Perfil propio del administrador» (I-bis) pasa a US-021-I-bis (era el duplicado real); la campana persistida es US-021-P y la lectura de asignaciones US-021-Q. Filas de trazabilidad reasignadas.
- Decisión CC-A021q-02: plan.md ampliado con delta 021-quinquies (admin_notification_reads, PG 0051/SQLite 0055, REQ-ADM21-015, AD-21-22..24). Delta de spec completado con historias, SC-021-018, trazabilidad y strategic gates. tasks.md: [CONTRACT] en Format, mapa GH con N, I-bis/I-ter, O, P, Q; línea 3 (rango T3090..T3171) y nota D-F superada.
- H-M021q-02 NO resuelto (es de Neo): pregunta redactada en admin-notifications-annex.md §8; NFR-021-005 y AD-21-07 intactos. Sin [x], sin APPROVED/LOCKED, sin tests, sin contracts/, sin logos.

## 2026-12-05 — Mandato de Neo (Nivel 2): H-M021q-02 opción 1, compilador 021, T3111, retención y reversa
- CC-A021s-01 (H-M021q-02): Neo eligió la opción 1. Enmienda E-021-01 de NFR-021-005 y AD-21-07 redactada en admin-notifications-annex.md §8.1 (texto de reemplazo de ambos + efecto en disco), con casilla de firma sin marcar. spec.md (APPROVED) y plan.md (LOCKED) conservan el texto vigente; solo se actualizaron las notas «pendiente» de los deltas (spec NFR-021-010, plan §Contrato P/Q).
- CC-A021s-02 (compilador): nueva rama `--feature 021` en scripts/compile-contracts.sh (salida v43; fusiona catálogos 004..020 + 021 normalizando las listas de 020 y 021; resuelve $ref en todas las features heredadas; se niega a escribir sobre api/errors/machines/schemas/ops/catalogs/v31..v42; v43 añadido a las listas de directorios ajenos). Verificado con --out al scratchpad: compila (173 validadores, 128 errores), idempotente, 020 sigue compilando, src/generated sin cambios. Sin pruebas escritas (tests/** es de keymaker): propuesto T-RET-4.
- CC-A021s-03 (T3111): contrato DRAFT admin-credentials (OpenAPI 5 operaciones + x-sdd-role-matrix de 5 filas, esquema, catálogo con ERR-ADM21-PASSWORD-CHANGE-REQUIRED) alineado con el servidor entregado (admin-credential.routes.ts). Compila. No se reconcilió admin-profile (T3131) ni se tocó src/generated.
- CC-A021s-04 (retención/reversa): admin-data-retention-annex.md (DRAFT, firma de Neo): deshabilitar = reversible; baja definitiva a 365 d (misma constante de 011) con anonimización de admin_credentials y borrado de admin_profiles/foto/lecturas; supresión a petición con orden de Neo. scripts/migration-safety-021.sh (backup + rollback con limpieza de schema_migrations; simulacro por defecto): SQLite probado, PG sin probar (sin psql). Tareas T-RET-1..4 propuestas, no creadas.
- Hallazgo ajeno: verify-oracles FALLA por tests/unit/cloud-logging.spec.ts:169 (toBeDefined como aserción; BAJA de la aserción de redacción de 937d6f9). No tocado (tests/**). tasks.md: solo sección de notas de estado, sin [x].

## 2026-12-05 — Alias de baja y DD-21-35 del anexo de retencion (T-RET-1, 35685d9) — /architect
- Decision DD-21-37: alias `retirado-` + admin_id completo (45 car., cabe en CHECK 3..64). admin_id es UUID v4 (32 bits en 8 car.): la colision abortaria toda la pasada; el id completo es PK, unico por construccion. No cambia plazo ni alcance de Neo.
- DD-21-35 actualizado: purgeDelegateData ya existe; T-RET-1 unifica sobre ella. Anexo: 2 sustituciones del alias + fila DD-21-37. Encargo a /keymaker: ajustar 4 sitios de codigo (memory:1176, sqlite:104, postgres:74, puerto:50) y pruebas.

## 2026-12-05 — Alta en spec.md de INV-021-015, EDGE-021-036 y EDGE-021-037 (orden de Neo, MEDIA de /oracle en T-RET-4)
- CC-A021t-01: nueva subseccion «Retención y baja definitiva de administradores» en spec.md (tras US-021-Q, delta quinquies) con los 3 IDs con la redaccion del anexo + fila en la trazabilidad del delta. Sin renumerar.
- tasks.md: `EDGE-021-036/037` -> `EDGE-021-036, EDGE-021-037` (4 sitios) porque el gate no expande esa forma y dejaba EDGE-021-037 huerfano. Sin [x].
- Gates: verify-traceability --feature 021 CUMPLE (146/146 spec->tasks; 56/159 trazados); verify-oracles 0 debiles. Sin commit/push/contracts.

## 2026-12-05 — admin-profile 0.2.0 APPROVED (firma de Neo) + ajuste 1b — /architect
- CC-A021u-01: openapi description acota «sin correo» a GET /admin/me y /admin/me/avatar; GET /api/admin/profile devuelve email solo con identidad de Google (esquema sin cambios: email ya opcional).
- CC-A021u-02: status APPROVED en openapi (x-sdd-status + metadata), schema y error-catalog (este ultimo en 0.1.0, version sin tocar); change_note dice firma de Neo 2026-12-05. 412 conserva ERR-ADM11-PRECONDITION-FAILED; sin codigos nuevos.
- Gates etapa 1: tsc 0; vitest contracts+t1525 23 archivos/621 pass; oraculos 0 debiles; traza 021 CUMPLE; compile --feature 021 a temporal exit 0. Sin [x], sin push, src intacto.

## 2026-12-05 — admin-profile.error-catalog.json 0.1.0 -> 0.2.0 (ajuste editorial autorizado por Neo) — /architect
- CC-A021v-01: version 0.2.0 para alinear con openapi/schema 0.2.0; status APPROVED intacto; change_note «0.2.0: alineado con openapi/schema 0.2.0; sin cambio de códigos»; change_note anterior conservado en previous_change_note. 1 código (428), sin altas/bajas; openapi y schema sin tocar.
- Gates etapa 1: tsc 0; vitest contracts+t1525 23 archivos/621 pass; oraculos 0 debiles; traza 021 CUMPLE; compile --feature 021 --out temporal exit 0. Sin [x], sin push, src intacto.

## 2026-12-05 — T3155 contrato DRAFT admin-notifications 0.1.0 (orden de Neo; firma T3153 dada) — /architect
- CC-A021w-01: nuevos contracts/openapi/admin-notifications.openapi.yaml (2 operaciones: getAdminNotificationReadState GET /admin/notifications/read-state; markAdminNotificationsRead PUT /admin/notifications/read) y contracts/schemas/admin-notifications.schema.json (5 defs, additionalProperties:false, sin adminId; claves REGISTRATION|DISPUTE, readKeys<=500, events 1..200, marked 0..200). x-sdd-role-matrix de 2 filas con SUPER_ADMIN, OPERATOR, SUPPORT. Retencion 90 d en descripciones. Sin catalogo nuevo (404 uniforme, 403 CSRF, 422 esquema).
- Gates etapa 1: tsc 0; vitest contracts 22 archivos/616 pass; oraculos 0 debiles; traza 021 CUMPLE; compile --feature 021 --out temporal exit 0, src/generated intacto.
- Hallazgo: scripts/compile-contracts.sh (FILES l.1884 y OWN_SCHEMAS l.1810) no lista admin-notifications; el compile pasa pero NO lo valida ni genera. Requiere ajuste del script (no tocado; fuera de la ruta del encargo). Sin [x], sin push, src intacto.

## 2026-12-05 — T3169 delta assignments-read-annex §2 a 004 (3.5.0 -> 3.6.0) y 002 (3.4.0 -> 3.5.0) (orden de Neo; firma T3168) — /architect
- CC-A021x-01: listPetAssignments (GET) en ambos openapi: summary y description sin «solo Propietario Legal» (todo rol con acceso lista; no propietarios ven solo sus Tipis ACTIVE; 404 uniforme; 403 conservado declarado por compatibilidad), x-sdd-change MODIFIED. PUT/DELETE intactos (403 no propietarios). Esquema PetAssignment sin cambios. Estado APPROVED sin tocar.
- 004: version e info.version 3.6.0, supersedes 3.5.0, change_note MINOR; requisitos + REQ-PRF21-004. 002: copia con su propia version 3.4.0 -> 3.5.0 MINOR (decision mia, informada); sin IDs REQ-PRF21/EDGE-021 en la 002 porque su compuerta de trazabilidad final los exige trazados (fallo verificado y corregido).
- No existe x-sdd-role-matrix en estos dos openapi (el GET no declara x-sdd-rbac-action; solo PUT/DELETE tienen ASSIGN_PET_TO_HOUSEHOLDS): no se invento matriz; la matriz de roles queda para T3170.
- Gates: tsc 0; oraculos 0; traza 021 CUMPLE; compile 004 y 002 a --out temporal exit 0. vitest contracts 612/616: 4 fallos ESPERADOS (T511 espera 3.5.0 en tests/; 3 de deriva src/generated vs contratos 002/004: requieren regenerar con compile-contracts.sh --feature 004 y 002 en sitio). No se toco src/ ni tests/.

## 2026-12-05 — BAJA-1 admin-notifications: orden de errores PUT read (92327ba) — /architect
- Descripcion de markAdminNotificationsRead corregida a orden real de admin-gate.ts: X-Argos-Request (403, hook global) -> sesion (404) -> 422. Sin cambio de version, estado DRAFT, operaciones ni esquema.
- Gates: tsc 0; vitest contracts 23/622 pass; oraculos 0; traza 021 CUMPLE. Sin src, sin [x], sin push.

## 2026-12-05 — admin-notifications 0.1.0 a APPROVED y T3160 alineada con DD-21-29 (orden de Neo) — /architect
- CC-A021y-01: openapi y schema pasan a APPROVED (x-sdd-status/status; change_note «0.1.0 APPROVED (firma de Neo, Nivel 2, 2026-12-05; ...)» igual que admin-profile 0.2.0); version 0.1.0 y operaciones intactas.
- tasks.md T3160: «marca optimista con reversa» -> marca en memoria; si el PUT falla se queda en memoria y se avisa con StatusBubble, sin reversa (DD-21-29, EDGE-021-033). T3166 sigue [ ].
- Commit local 373943b (solo 3 archivos). Gates: tsc 0; vitest contracts 23/622; oraculos 0; traza 021 CUMPLE; compile 021 a temporal OK. Sin src, sin push, sin [x].

## 2026-12-05 — BAJA-1 cabecera tasks.md 021 y casillas autorizadas por Neo (912b888) — /architect
- Cabecera de Contratos alineada con disco: admin-profile 0.2.0 (+errores 0.2.0), admin-notifications 0.1.0, avatar-focus 0.1.0, terms-acceptance 0.1.0 APPROVED; admin-credentials 0.1.0 DRAFT; 002 a 3.5.0 y 004 a 3.6.0. Solo texto de cabecera.
- Marcadas [x] por orden de Neo (L2): T3001, T3002, T3003, T3087, T3089, T3108, T3129, T3149, T3167 (198 -> 207 casillas; T3004 sin marcar).
- Gates etapa 1: traza 021 CUMPLE; oraculos 0 debiles. Commit local 912b888 solo tasks.md. Sin push.

## 2026-12-07 — Feature 022 definida (spec/plan/tasks en DRAFT) — /architect
- CC-A022-01: creada specs/022-integracion-llm-ia-pulido (spec, plan, tasks, data-model, research, quickstart, contracts/README) desde claude/inbox-feature-022.md v2; .specify/feature.json -> 022. 7 bloques (A #157, B #154, C #155, D #151, E #27, F #34, G #28), 100 tareas T3200..T3407, todas [ ]; GH por encabezado (dry-run de gh-project-sync lee los 7 Issues).
- CC-A022-02: D22-01..D22-13 como propuestas de Nivel 2 (nada autorizado): Vertex REST sin SDK, embeddings sin pgvector (coseno en Node, paridad PG/SQLite), RAG = ClinicalSummary en el prompt, Manada, ubicacion chat, vet sin cuenta, cortes de #34 (F1+F2, F3 diferido; G diferible).
- CC-A022-03: /merovingian (A en D22-01/02/03; IAM aiplatform.user ya existe) y /trinity (0 CRIT, 4 ALTA) incorporados a spec: REQ-IAD22-009..012, REQ-SUG22-012..014, REQ-VET22-005, INV-022-007/008, EDGE-022-013..016.
- Hallazgo: la seccion Sugerencias de /admin es un placeholder (013), no una bandeja; causa de #157 sin identificar (T3210). Sin src, sin [x], sin push.

## 2026-12-07 — /architect: validación D22 y trazabilidad 022
- spec.md: registrada validación Nivel 2 de Neo (D22-01..13 aceptadas, tope US$5/mes, una mascota por consulta, orden de diferimiento); Bloque G y F3 marcados diferidos; estado sigue DRAFT (T3207 es de Neo).
- tasks.md: añadidos SC-022-001/003/004/006/010, NFR-022-004, EDGE-022-005/009 a T3214, T3225, T3236, T3274, T3402, T3203; sin tocar [ ]/[x] ni [GH].
- verify-traceability --feature 022: 86/86, CUMPLE.

## 2026-12-07 — /architect: ajuste de Neo a D22-05 (asistente en Manada)
- spec.md: D22-05 = ficha + Manada junto a Escena, selector de UNA mascota; REQ-IAD22-013/014, EDGE-022-017; "junto a Escena" quitado de diferidos; contexto conjunto = pendiente de Neo.
- tasks.md: bloque E +T3278 (DESIGN), T3279 (IMPL), T3280 (TEST) [GH:#27]; T3274 depende de T3279/T3280. plan/data-model/contracts README: nota sin contrato ni tabla nuevos.
- verify-traceability --feature 022: 89/89, CUMPLE. Sin [x], sin tocar src/.

## 2026-12-07 — /architect: segunda tanda de decisiones de Neo aplicada (commit 46f2432)
- spec/plan/tasks/data-model/contracts README: D22-10 (Flash-Lite 3.1, us-central1), D22-14/15/16, tope 150/día + tope USD, H-03 (sin barrido F2, T3332 retirada), H-04 (REQ-IAD22-011 sin reserva ni alta reciente; riesgo residual de Neo registrado), H-12 (retención constante), Bloque G y F3 diferidos (sección «Diferido», `ai.vet.*` fuera), operadores = texto de cara al usuario, contexto conjunto NO.
- Nuevos: INV-022-009, NFR-022-006, T3281 (matriz de retención + texto del aviso). T3316/T3268/T3266/T3272/T3331 ampliadas. Sin fundir tareas (trazabilidad intacta).
- verify-traceability --feature 022: 91/91, CUMPLE. Sin [x], sin tocar src/ ni contratos.

## 2026-12-07 — Pasada de correcciones 022 (D-01..D-07 /mouse, N-1..N-4,N-6,N-7 /rama)
- D-01: definido REQ-VER22-001 en spec.md (cierre); tasks T3400/01/06/07 lo citan. D-02: rutas GET/POST consent en contracts/README.md, T3261, T3269, T3300. D-03: Bloque G sin [GH:#28]. D-04/05/06/07 aplicados (Dep/Agente unificados, T3208 Dep de T3210/T3220/T3240).
- N-1..N-4,N-6,N-7 en data-model, spec, T3203/T3268/T3281/T3316/T3331. INV-022-010 «a confirmar». Pendiente Neo: cita T3203 (H-05) y almacenamiento N-5. Commit 6a2b247. verify --feature 022: CUMPLE.

## 2026-12-07 — T3207 firmada por Neo: 022 APPROVED
- spec.md y plan.md: cabecera DRAFT -> APPROVED + línea de aprobación; tasks.md: T3207 [x] «firmada por Neo 2026-12-07» (única marcada).
- spec.md: retirado [GH:#28] de US-022-G y de la tabla de mapa (línea 20). INV-022-010 intacto (espera /merovingian).
- Gate verify-traceability --feature 022: CUMPLE. Commit local, sin push.

## 2026-12-07 — /architect pasada post-merovingian 022
- INV-022-010 en spec.md con lo confirmado (T3203 parcial); tasks.md cabecera APPROVED; spec.md nota de firma actualizada; plan.md sin DRAFT sobrante.
- Gate verify-traceability --feature 022: CUMPLE. Commit local 06569f7, sin push. T3203 sin [x].

## 2026-12-07 — /architect marca T3213/T3214 [x] por orden de Neo
- tasks.md: solo T3213 y T3214 a [x] con nota «firmada por Neo 2026-12-07 (lote tras PASS de oracle T3215 / gate bloque A)». T3210-T3212, T3215-T3217 intactas.
- Gate verify-traceability --feature 022: CUMPLE. Commit local dfad0f6, sin push.

## 2026-12-07 — /architect marca T3221 [x] por orden de Neo
- tasks.md: solo T3221 a [x] con nota «aprobado por Neo 2026-12-07 (prototipo claude/prototipos/022-154-selector-foto-creacion.html)». Dep/Agente intactos.
- Gate verify-traceability --feature 022: CUMPLE. Commit local ed197bf, sin push.

## 2026-12-07 — Cierre Bloque B (#154)
- Marcadas [x] T3222..T3227 por orden de Neo (Nivel 2); BAJA-1 registrada en spec.md (decision 12). Gate verify-traceability 022: CUMPLE. Commit f1b9f2a local, sin push.

## 2026-12-07 — Enmiendas ordenadas por Neo (cierre Bloque C #155)
- A: nuevo specs/022-*/contracts/openapi/about-cache.openapi.yaml 0.1.0 DRAFT (ETag sha256, no-cache, 304); 010 no se edita (aditivo, 200 intacto); compilaria a v44.
- B: REQ-ADM13-004 enmendado (aria-live polite sin mover foco) + seccion «Enmiendas» en spec 013.
- C: T3230..T3238 [x] en tasks 022. Gates traceability 022/013/010: CUMPLE. Commits locales, sin push.

## 2026-12-07 architect — T3220 [x]
- Por orden explícita de Neo (Nivel 2): T3220 marcada [x] en tasks 022 con nota «firmada por Neo 2026-12-07 (cierre Bloque B #154)». Solo esa línea.
- Gate verify-traceability --feature 022: CUMPLE. Commit local a28406c, sin push.

## 2026-12-07 — cierre Bloque D #151
- Marcadas [x] T3240..T3251 por orden de Neo (Nivel 2); decisiones (a)(b)(c) en spec.md punto 13. Gate traceability 022: CUMPLE. Commit 8087f19 local, sin push.

## 2026-12-07 — T3261 contrato ai-assistant 0.1.0 DRAFT
- Creado specs/022-integracion-llm-ia-pulido/contracts/openapi/ai-assistant.openapi.yaml (4 operaciones, ERR-AI-*, x-sdd-role-matrix) y enlace en contracts/README.md. Sin src/, sin [x] (T3262 es de Neo).
- Derivadas (a..g) en info.x-sdd-derived: roles READER=403, 404 vs 403, status 200 con función apagada, ERR-AI-NOTICE-OUTDATED (400) extra, turns opcional.
- YAML parsea (js-yaml). Gate traceability 022: ver commit.

## 2026-12-07 — T3262 firmada + reactivación Bloque G (022)
- Orden de Neo: contrato ai-assistant 0.1.0 DRAFT→APPROVED (T3262 [x]); Bloque G (#28) reactivado como activo (E → F → G); T3227/T3238/T3251 en [ ].
- Editados tasks.md, spec.md, plan.md, contracts/README.md y ai-assistant.openapi.yaml; gate verify-traceability --feature 022: CUMPLE. Sin tocar GitHub ni sync.

## 2026-12-07 — T3278 firmada (022)
- Orden de Neo: T3278 [x] (prototipo asistente Manada, selector nativo, textos PROPUESTA); punto 14 en «Validación Nivel 2» de spec.md. Sin tocar Dep/Agente, src, tests, contratos ni GitHub.

## 2026-12-07 — T3281 borrador + enmienda admin ai.* (022)
- Redactados BORRADORES (DRAFT, sin firma, sin [x]): specs/022-.../ai-notice-retention-DRAFT.md (aviso assistant-1/suggestions-1, matriz de retención, consentimiento) y contracts/admin-ai-parameters.amendment-DRAFT.md (enum AdminParameterKey +9 claves ai.*; admin.openapi.yaml 009 intacto).
- N-5 y H-08 marcados pendientes; costos ai.cost_* pendientes de Neo. Nota en T3281 de tasks.md. verify-traceability --feature 022: CUMPLE. Commit 25aeb2e.

## 2026-12-07 — T3260 firmada; T3281 y enmienda admin aprobadas por Neo
- Orden de Neo (15 decisiones). T3260 marcada [x] (firmada por Neo 2026-12-07). T3281 queda [ ] hasta H-08 (delegado en /rama y /link).
- Borradores renombrados a `ai-notice-retention.md` y `contracts/admin-ai-parameters.amendment.md` (1.8.0 APPROVED; original 1.7.1 intacto). N-5 cerrado (Neon aws-us-east-2, Ohio); cuerpo ampliado, «Tipi no ha dado ese permiso», retiro en el panel, 9 claves ai.* (costos editables, max_output_tokens fuera, 422 con driver real).
- Gate verify-traceability --feature 022: CUMPLE. Sin tocar src/ ni tests/.

## 2026-12-07 — T3281 retención (borrador /link) + enmienda ai-assistant 0.2.0 DRAFT (commit 85a6294)
- Orden Neo: exportación 3.5.0 sin sugerencias/consentimiento/contadores documentada en la matriz; 14 d y 30 d en BORRADOR [PENDIENTE /link V1/V4], prohibido publicar.
- Contrato nuevo openapi/ai-assistant-0.2.0.openapi.yaml (DRAFT): POST /api/assistant/consent/withdraw; 0.1.0 intacto. README: 0.2.0 reasignado; el endpoint compartido (T3380) pasa a 0.3.0.
- Punto abierto para Neo: derivada (c) retiro con función apagada (404 vs 200). verify-traceability --feature 022: CUMPLE.

## 2026-12-07 — Firma de Neo: ai-assistant 0.2.0 y admin 1.8.0 (022, T3281/T3271)
- ai-assistant-0.2.0.openapi.yaml: DRAFT -> APPROVED (opcion B: retiro 200 con funcion apagada, sin 404; 0.3.0 reservado a Bloque G).
- Nuevo openapi/admin-ai-parameters.openapi.yaml admin 1.8.0 APPROVED (enum AdminParameterKey +9 ai.*); 009 1.7.1 intacto. Aviso: 011 tambien usa "1.8.0" en su delta (delegados), disjunto.
- README y enmienda actualizados; verify-traceability 022/009/011 CUMPLE. Sin src/tests, sin [x].

## 2026-12-07 — Renumeración enmienda admin ai.* 1.8.0 -> 1.9.0 (orden de Neo)
- Editados yaml, amendment.md, README.md, tasks.md (solo texto, sin estados). 011 (1.8.0) y 009 (1.7.1) intactos. Gates 022/009/011 CUMPLE.

## 2026-12-07 — T3300 contrato suggestions 0.1.0 DRAFT (eeb89e8)
- Redactado specs/022.../contracts/openapi/suggestions-0.1.0.openapi.yaml (19 ops: 7 usuario/publico, 12 admin), 5 ERR-SUG-*, role-matrix, derivadas a..l para Neo. README enlazado.
- Gate: yaml parsea; verify-traceability --feature 022 CUMPLE. Sin [x], sin APPROVED (firma T3301 de Neo).

## 2026-12-07 — T3301 firmada por Neo; suggestions 0.1.0 APPROVED; T3304 nueva
- Orden de Neo: retirados ERR-SUG-CONSENT-REQUIRED (403) y requireAnalysis (derivada (a) reescrita); ERR-SUG-NOTICE-OUTDATED (400) aprobado; contrato APPROVED 0.1.0; README actualizado.
- tasks.md: T3301 [x] (firma de Neo); T3300 queda [ ] (solo Neo la marca). Nueva T3304 [CONTRACT] [GH:#34] enmienda admin suggestions.* 1.10.0 DRAFT, Dep T3303 (hueco T3304..T3309 del bloque F). Sin IDs de requisito nuevos.
- Gate verify-traceability --feature 022: CUMPLE.

## 2026-12-08 architect — T3304 enmienda admin 1.10.0 DRAFT
- Redactados contracts/admin-suggestions-parameters.amendment.md y openapi/admin-suggestions-parameters.openapi.yaml (1.10.0 DRAFT, acumulativo sobre 1.9.0; enum 19 claves, +4 suggestions.*).
- Defectos: enabled=false (supuesto, la spec no lo fija; pendiente Neo), daily_limit 2 (1..20), pending_cap 5 (1..50), header_text <=600.
- Prueba local: 4 claves/rangos exactos, sin colision 1.8.0/1.9.0 ni ai.*; 009 1.7.1 intacto; sin compilar. Commit local solo contratos.

## 2026-12-08 — T3304 APPROVED / T3302 [x] (orden literal de Neo, Nivel 2)
- Enmienda admin-suggestions-parameters 1.10.0: DRAFT -> APPROVED (.md y x-sdd-status/approval del YAML). Defectos intactos: suggestions.enabled=false, header_text vacío.
- tasks.md: [x] solo en T3302 («aprobada por Neo 2026-12-08») y T3304. Tareas [HUM] sin tocar.
- Commit local solo specs/022 (3 archivos). verify-traceability --feature 022: CUMPLE. Sin tocar src/.

## 2026-12-08 — T3281 H-08 cerrado (orden de Neo, Opcion A Vertex us-central1)
- Sustituidos plazos BORRADOR en `ai-notice-retention.md` (Neon PITR 6 h; dumps GCS 14 d; logs 30 d) y 3 filas nuevas en matriz de `data-model.md`; sin afirmar exports ni ramas de Neon.
- `tasks.md` T3281: nota «H-08 cerrado; pendiente firma Neo», sin `[x]`. traceability 022 CUMPLE.
- `verify:notice` sigue BLOQUEADO: el marcador `[H-08 PENDIENTE]` vive en `src/presentation/web/assistant-view.ts:44` (prohibido tocar src/); queda para `/keymaker`.

## 2026-12-08 — T3281 [x] + enmienda suggestions 0.2.0
- tasks.md: T3281 `[x]` por orden literal de Neo («firmada por Neo 2026-12-08»); aviso `assistant-1` sin cambio.
- Nuevo `contracts/openapi/suggestions-0.2.0.openapi.yaml` (+ `.amendment.md`, README) APPROVED MINOR aditiva: fotos = URLs firmadas, 12 ops admin solo PLATFORM_ADMIN (403 ERR-SUG-ADMIN-FORBIDDEN nuevo), auditoría 8 acciones SUGGESTION_* sin PII.
- Derivada abierta: PLATFORM_ADMIN = SUPER_ADMIN (T3313 hoy permite los 3 roles). No compilado (/keymaker). Gates CUMPLE.

## 2026-12-08 — Pulido UX aviso IA y selector de modelos (orden de Neo, #27/#34)
- Editado `ai-notice-retention.md` §6 (DRAFT): aviso en pantalla de 2 líneas + enlace a /terminos y /privacidad; detalle técnico a bloque legal §6.2; propuesta assistant-2/suggestions-2 (sin consentimientos reales: costo nulo).
- Editada `contracts/admin-ai-parameters.amendment.md` §6 (1.9.1 DRAFT): selector cerrado de ai.model/ai.embedding_model, todo NO VERIFICADO (diag T3281 404 HTML); código no usa modelo de texto ni embeddings; defecto sin fijar.
- Pendiente src (Keymaker): assistant-view.ts:41 y suggestions-view.ts:87 aún dicen vector/12 meses. Gate traceability 022: CUMPLE.

## 2026-12-08 — Firma Neo Bloque F1 (022)
- Orden literal de Neo (N2): aprobar Bloque F1 y firmar [x] T3313..T3317 en tasks.md, con cita «firmada por Neo 2026-12-08».
- Solo esas 5 líneas tocadas; verify-traceability --feature 022 CUMPLE. Commit local solo de tasks.md.

## 2026-12-08 architect: suggestions 0.3.0 (orden Neo)
- CC: POST /api/admin/suggestions/cleanup; scope GROUPS|ALL (+frase VACIAR SUGERENCIAS), solo SUPER_ADMIN, auditoria SUGGESTION_CLEANUP sin PII, error ERR-SUG-CLEANUP-NOT-CONFIRMED.
- Revision tipo /rama (hecha por architect sobre disco): borrado via reconcileSuggestionGroups; embedding vive en suggestion_groups; operadores/cabecera no se tocan; cupos derivados de filas = liberacion instantanea.
- Gates verify-traceability 022 y verify-oracles CUMPLE; commit de contratos/spec local.

## 2026-12-08 — Alineación ArgosRequest (suggestions 0.3.0)
Por orden literal de Neo/Morpheus: parameters.ArgosRequest de suggestions-0.3.0 ahora idéntico a 0.1.0 y ai-assistant (schema minLength:1, descripción heredada). APPROVED intacto. compile-contracts rc=0, traceability y oracles CUMPLE. Sin cambios en src/generated.

## 2026-12-08 — Igualado NotFoundUniform en suggestions-0.3.0 (orden literal de Neo, Nivel 2)
- Comparados 4 docs 022 por script de solo lectura: unica diferencia vs 0.1.0 en componentes compartidos = description de NotFoundUniform (0.3.0); adminSessionCookie de 0.2.0/0.3.0 sin description (sin diferencia de esquema, 0.2.0 ya compila asi). Sin diferencias de schema/content.
- Copiada literal la description de 0.1.0; registrado 0.3.0 en scripts/compile-contracts.sh (lista y FILES; sin logica). compile --feature 022 rc 0; trazabilidad y oraculos CUMPLE. Commit local.

## 2026-12-08 — Revision de lectura del bloque F2 (T3330..T3334, T3340/T3341), mision de Morpheus
- Sin editar src ni marcar [x]. Hallazgo: F2 solo ejecutable con `fake`; no existe puerto de embeddings (AiAssistantPort solo tiene `complete`), `ai.embedding_model` es `null` (NO VERIFICADO); T3266/T3263/T3303 siguen `[ ]` en tasks.md aunque hay adaptadores y generados parciales (desfase de casillas por confirmar con Morpheus). T3318 `[ ]` es dependencia formal de T3330.
- Primer bloque propuesto para /keymaker: T3330 (rojos) -> T3331 (impl con fake) -> T3333 (gate).

## 2026-12-08 — Feature 022, T3380 (Bloque G, orden literal de Neo por Logos)
- Redactado en DRAFT: contracts/openapi/ai-assistant-0.3.0.openapi.yaml + ai-assistant-0.3.0.amendment.md (POST /api/shared/{token}/assistant, GET .../assistant/status, publicas por token de 005, ERR-VET-QUOTA-EXCEEDED/ERR-VET-UNAVAILABLE).
- Enmienda admin 1.11.0 DRAFT: openapi/admin-ai-vet-parameters.openapi.yaml + amendment (ai.vet.enabled false, ai.vet.daily_quota 10), acumulativa sobre 1.10.0, sin renumerar.
- Decisiones de Neo aplicadas: cuota 10/dia por hash de token e IP; interruptor independiente con 404 uniforme; revalidacion de autoridad por pregunta. Sin [x], sin firma, sin src/. Gates CUMPLE.

- 2026-12-08 [architect] Firma de Neo (Logos): ai-assistant 0.3.0 y admin 1.11.0 (ai.vet.*) pasan a APPROVED solo en estado, sin tocar esquemas ni rutas. tasks.md: [x] en T3330, T3331, T3333, T3334 y T3381. T3263, T3266, T3303, T3318 siguen [ ].

## 2026-12-08 - 022 compilacion ai-assistant 0.3.0 / admin-ai-vet (orden de Neo via Logos)
- Quitada description de components.schemas.AssistantTurn en ai-assistant-0.3.0 (0.1.0 no tiene). Comparacion solo lectura: sin otras diferencias de componentes (solo description de securitySchemes.adminSessionCookie, ignorada por el compilador).
- Registrados ambos yaml en scripts/compile-contracts.sh (CONTRACT_FILES y FILES). Compilacion BLOQUEADA: admin-ai-vet-parameters no declara info.x-sdd-error-catalog (el compilador lo exige). Sin commit; escalado a Morpheus.
- 2026-12-08 [architect] compile-contracts 022: retirado admin-ai-vet-parameters (orden Neo, opcion c); registrado solo ai-assistant-0.3.0 APPROVED, AssistantTurn igual a 0.1.0.
- compile --feature 022 rc 0; traceability y oracles CUMPLE; commit local c5fec87 (src/generated/v44: openapi-types.ts, error-codes.ts).

## 2026-12-08 — /architect (orden de Neo vía Morpheus, canal Logos)
- tasks.md 022: [x] T3263, T3266, T3303, T3318, T3382..T3386 con «firmada por Neo 2026-12-08»; HUM y #157 intactas. verify-traceability --feature 022 CUMPLE.
- T3400: hechos fijos de 022 y diferidos añadidos a claude/entorno-y-lecciones.md (~9 líneas, no commiteado, bajo claude/**). tasks.md T3400 queda [ ] (no autorizado).

## 2026-12-08 — /architect 022 Bloque H (orden de Neo Nivel 2): prompts parametrizables + descripción pública del roadmap
- DRAFT admin 1.12.0 (`admin-ai-prompts-parameters.openapi.yaml` + amendment): claves STRING `ai.owner.system_prompt` y `ai.vet.system_prompt` (20..2000, sin `<`/`>`, defecto=texto de código); solo el bloque editable es parámetro, el sobre de seguridad queda fijo y va último (INV-022-011). Acumulativa sobre 1.11.0 (23 claves).
- DRAFT `suggestions` 0.4.0 (+amendment): `publicDescription` opcional (1..300|null) en RoadmapItem/AdminGroupSummary/UpdateGroupRequest; no publica sin título; texto del admin, nunca derivado (INV-022-003). Columna aditiva `public_description`.
- spec.md (REQ-IAD22-015, REQ-VET22-006, INV-022-011, REQ-SUG22-016), data-model.md, contracts/README.md y tasks.md Bloque H T3410..T3423 (IDs nuevos, ninguno [x]). Sin src/, sin commit (index.lock). verify-traceability 022 y verify-oracles CUMPLE.

## 2026-12-08 — /architect 022 Bloque H: firma de Neo (Nivel 2) T3411 y T3416
- admin 1.12.0 (`admin-ai-prompts-parameters.openapi.yaml` + amendment) y `suggestions` 0.4.0 (+amendment) pasan DRAFT -> APPROVED (approval: Neo 2026-12-08); filas de contracts/README.md actualizadas. T3411 y T3416 marcadas [x] (solo esas dos). Sin src/, sin commit.
- YAML parsean (ruby). verify-traceability 022 y verify-oracles: CUMPLE.
- HALLAZGO (sin cambiar): el yaml 1.12.0 (l.61) dice constraints min 20/max 2000 como longitud STRING "como suggestions.header_text", pero 009 AdminParameterConstraints define min/max como enteros (additionalProperties false) y el catalogo real de header_text usa constraints:{} con limite en servidor (admin-parameter-catalog.ts l.160). El panel (T3414) no puede leer 20..2000 de `constraints` salvo que se extienda el esquema o se fije en codigo.

## 2026-12-08 — /architect 022: enmienda suggestions 0.5.0 DRAFT (category) + correccion constraints 1.12.0
- Nuevos DRAFT: contracts/openapi/suggestions-0.5.0.openapi.yaml + suggestions-0.5.0.amendment.md + fila en contracts/README.md. `category` opcional en CreateSuggestionResponse, solo con analysis=ANALYZED (se omite con NOT_ANALYZED), enum cerrado = SuggestionCategory. 0.1.0 y 0.4.0 no tocados por mi.
- Estado APPROVED (Neo 2026-12-08) ya figuraba en los campos de estado de ambos .amendment.md (admin 1.12.0 y suggestions 0.4.0); sin cambios necesarios.
- Enmienda 1.12.0 (.md): constraints: {} y rango 20..2000 en servidor, PENDIENTE de decision de Neo (A o B), sin decidir. El YAML aprobado 1.12.0 l.61 conserva la frase erronea (no editado: APPROVED); requiere decision de Neo.
- YAML parsean; verify-traceability 022 y verify-oracles CUMPLE. Sin commit, sin [x].

## 2026-12-08 — /architect 022: firma de Neo (Nivel 2) suggestions 0.5.0, ratificacion 0.1.0, correccion linea 61 de 1.12.0
- `suggestions-0.5.0.openapi.yaml` + `suggestions-0.5.0.amendment.md` + fila de contracts/README.md: DRAFT -> APPROVED (Neo 2026-12-08). Confirmado: `category` se OMITE (no null) con NOT_ANALYZED.
- 0.1.0: integracion de publicDescription ratificada, sin cambios.
- `admin-ai-prompts-parameters.openapi.yaml` l.61: solo la frase de constraints -> `constraints: {}` con rango 20..2000 validado en servidor y panel (opcion A). Resto de 1.12.0 y su estado intactos.
- T3411 y T3416 ya [x] (no se marco nada mas). Sin src/, sin commit. YAML parsean; verify-traceability 022 y verify-oracles CUMPLE.

## 2026-12-09 — /architect 022: Enmienda E1 (DRAFT) por decisiones de Neo: historial en BD, Sugerencias con consentimiento, consentimiento único de IA
- DRAFT nuevos en contracts/: openapi/ai-assistant-0.4.0 (historial GET/DELETE, turns obsoleto), openapi/ai-consent-0.1.0 (GET/POST/withdraw, casilla en alta; endpoints por pantalla deprecados como alias, MINOR; retirarlos = MAJOR opción B), openapi/suggestions-0.6.0 (403 ERR-SUG-AI-CONSENT-REQUIRED), openapi/admin-ai-history-parameters (admin 1.13.0: ai.owner.history_max_turns=10, ai.owner.history_retention_days=30) + 4 .amendment.md + fila en README. Nuevo specs/022-.../ai-notice-unified.md (aviso ai-1, SUGGESTIONS_NOTICE_LEGAL_LEAD nuevo, preguntas para /rama).
- spec.md «Enmienda E1» (D22-17/18/19, REQ-IAD22-016..023, REQ-SUG22-017, INV-022-012..015, EDGE-022-018..021, SC-022-011/012, cita texto anterior y nuevo); data-model.md E1 (ai_assistant_turns, purpose AI); tasks.md Bloque I T3430..T3447 (todas [ ]) y marca OBSOLETA PARCIAL en T3268, T3269, T3270, T3272, T3279, T3280, T3281, T3300, T3315 (sin tocar [x]).
- T3272: cláusula web storage SIGUE vigente (historial en servidor); cláusula «sin persistencia de texto» obsoleta. Hallazgo: los consentimientos antiguos assistant-1/suggestions-1 dicen «no guardamos tus preguntas»: no se reutilizan (firma 6). /rama debe revisar antes de la firma (T3432 -> T3431).
- YAML parsean (ruby); verify-traceability --feature 022 CUMPLE (116/116); verify-oracles CUMPLE. Sin src/, sin tests/, sin commit, nada [x], ningún estado APPROVED/LOCKED cambiado.

## 2026-12-09 — /architect 022 E1: condiciones de /rama T3432 incorporadas en DRAFT (casilla única, borrado inmediato, J1–J5 previa de producción)
- Dirección de Neo: (1) UNA casilla de IA, detalle en Términos y Política; (2) borrado inmediato del historial al perder acceso a la mascota (D22-20); (3) J1–J5 condición previa de publicación en producción como D22-15 (D22-21), sin bloquear desarrollo ni pruebas locales.
- spec.md (E1): D22-20/21, REQ-IAD22-018/023 reescritos, REQ-IAD22-024..026, REQ-SUG22-018, INV-022-014 ampliado, INV-022-016/017, EDGE-022-020 corregido, EDGE-022-022. Referencia de purga: REQ-ESC6-025 (no D6-17). data-model.md (borrado al perder acceso, fila de auditoría). ai-notice-unified.md (nota de copias 14 d / 6 h, confirmación de retiro, J1–J5). ai-notice-retention.md §3.2: solo propuesta DRAFT, texto aprobado intacto.
- Contratos DRAFT: ai-assistant 0.4.0, ai-consent 0.1.0, suggestions 0.6.0 (+deleteMySuggestion DELETE /suggestions/mine/{id}), amendments y README; admin 1.13.0 solo nota C2.1.
- tasks.md: T3448..T3454 nuevas (todas [ ]), T3444 y T3445 ajustadas, bloque «Resumen para la firma de T3431» (7 firmas con documento, versión, recomendación). Sin src/tests, sin commit, nada [x] ni APPROVED/LOCKED. YAML ok; traceability 022 y oracles CUMPLE.

## 2026-12-09 — /architect 022: firma de Neo (Nivel 2) de las siete firmas de T3431 (Enmienda E1)
- APPROVED («aprobado por Neo (Nivel 2) 2026-12-09»): openapi/ai-assistant-0.4.0, admin-ai-history-parameters (admin 1.13.0), suggestions-0.6.0, ai-consent-0.1.0 (yaml + .amendment.md) y filas de contracts/README.md. spec.md E1 y ai-notice-unified.md quedan como diseño APPROVED; ai-notice-retention.md §3.2 y T3447 NO tocados (aviso publicado intacto).
- tasks.md: solo T3431 [x] «firmada por Neo 2026-12-09». T3453 (J1–J5, HUM) y el resto del Bloque I sin marcar. J1–J5 verificada en spec.md (D22-21) y ai-notice-unified.md l.3.
- Hallazgo menor: admin 1.13.0 es solo de parámetros (no menciona consentimientos); la regla de no reutilizar consentimientos antiguos vive en ai-consent 0.1.0 (derivadas c y h). Opción A confirmada en ai-consent derivada (b): endpoints por pantalla DEPRECADOS como alias.
- Sin src/, sin tests/, sin commit.

## 2026-12-09 — /architect 022: firma de Neo (Nivel 2) de ai-consent 0.2.0 notice-limits
- Creado contracts/openapi/ai-consent-0.2.0.openapi.yaml (copia de 0.1.0, MINOR aditiva): AiConsent +historyMaxTurns (int 1..50, def 10) +historyRetentionDays (int 1..365, def 30), requeridos en respuesta de getAiConsent/grantAiConsent/withdrawAiConsent; derivada (j). 0.1.0 intacto.
- APPROVED «aprobado por Neo (Nivel 2) 2026-12-09»: contrato 0.2.0, ai-consent-0.2.0-notice-limits.amendment.md y fila nueva de contracts/README.md. Ningun otro APPROVED tocado.
- tasks.md: no existe tarea de firma de esta enmienda; nada marcado [x]. Sin src/tests/commit. YAML ok; traceability 022 y oracles CUMPLE.

## 2026-12-09 — /architect 023: paquete DRAFT specs/023-invitaciones-carne-novedades-pulido (10 requerimientos GH)
- Creados spec.md (REQ por bloque, D23-01..D23-18, 15 EDGE, 7 INV, 10 SC), plan.md, data-model.md, research.md, quickstart.md, tasks.md (144 tareas, ninguna [x]) y contracts/ (7 OpenAPI DRAFT + error-catalog.json + README). YAML y JSON parsean.
- Etiquetas [GH:#N] en encabezado y en cada tarea de los 10 bloques (160, 163, 164, 165, 169, 76, 141, 103, 112, 113). Todo ID de la spec (108) aparece en tasks.md. Cada tarea lleva «Prueba local». Gate de bloque = 4 gates de etapa 1; test:gate solo T3792.
- [AUDIT]: mouse T3503, mifune T3504/3538/3675/3716, merovingian T3505/3623, trinity T3506/3522/3582/3611/3634/3658/3698, rama T3507/3523/3539/3583/3636/3659/3699, lock T3508/3584/3635/3676, sati T3562, oracle por bloque.
- Hallazgo: verify-traceability.sh --feature 023 no tiene rama propia (falla 7/89 por evidencia); T3502 pide añadirla. Script no modificado. Sin src/tests, sin commit.

## 2026-12-09 — /architect 023: decisiones D23-01..D23-18 de Neo incorporadas y bloque K (caché de «Deja tu sugerencia», sin GH)
- spec.md: tabla D23 reescrita con texto final (D23-05 con 36 meses, respuestas (a) campos y (b) reserva del username 36 meses con la misma fecha de purga; D23-09 defecto 200; D23-12 fin/revocación de enlace de cuidador o 90 días; D23-14 45 días, 3/h por IP y token, aviso in-app; D23-17 resuelta en 022; D23-18 opción B). Nuevos REQ-USR23-013, REQ-SUG23-001..005, INV-023-008, EDGE-023-016/017, SC-023-011. REQ-ADM23-003/007, REQ-FOT23-003, REQ-QRC23-003/004 ajustados.
- data-model.md (traza con `username_key`, 36 meses; fotos `care_access_ref`/`hard_purge_at`; contactos 45 días), plan.md, research.md, quickstart.md, contracts/README.md y contratos DRAFT (admin-parameters: cleanup se conserva; care-action-photo +409; emergency-finder 45 días; admin-users y auth-registration: reserva del username; error-catalog +ERR-FOT23-ALREADY-ATTACHED).
- tasks.md: T3602 RESUELTA POR REFERENCIA (sin [x]); T3604/T3608 ajustadas; T3586 nueva (reserva de username); bloque K T3730..T3734 con marca [sin GH] y «Prueba local» antes de tests; T3790 con dependencia T3734; T3502 con prefijo SUG23.
- Sin src/tests, sin commit, nada [x], ningún APPROVED/LOCKED cambiado. YAML/JSON parsean (ruby).

## 2026-12-09 — /architect 023: citación de 9 códigos de error huérfanos en tasks.md
- Frase «Errores del catálogo: ...» añadida antes de «Prueba local» en T3603 (ADM23-CONFIRM-REQUIRED), T3575 (USR23-NOT-FOUND), T3579 (USR23-GOOGLE-ONLY), T3627 (INV23-LIMIT-REACHED, INV23-NOT-FOUND), T3693 (FOT23-TOO-LARGE, UNSUPPORTED-TYPE), T3694 (FOT23-DAILY-LIMIT, ALREADY-ATTACHED, también huérfano).
- Solo tasks.md 023; catálogo y contratos intactos; nada [x]; sin commit.

## 2026-12-09 — /architect 023: correcciones D-1..D-3 del informe BLOCKED de /mouse
- D-1: `additionalProperties: false` en todos los objetos de esquema de los 7 OpenAPI 023 (admin-users 11, auth-registration 3, email-invitations 2, ai-assistant 1, admin-parameters 1, emergency-finder 1, care-action-photo 1). 022 intacto. YAML parsea (ruby).
- D-2: tasks.md, 54 «Prueba local previa:» -> «Prueba local:» con verificación concreta en las que eran solo puntero (TEST/AUDIT/HUM/GOV; T3524, T3734, T3791, T3792 explícitas). IDs, Dep, GH y `[ ]` intactos.
- D-3: spec.md +«Alcance y no-alcance» (límite #76 = D23-01 A); plan.md +«Constitution Check» y «Estrategia de pruebas».
- Sin src/tests/scripts, sin firmas, sin commit. traceability 023 y oracles CUMPLE.

## 2026-12-10 — /architect 023: registro de firmas de Neo (T3509, T3512)
- spec.md, plan.md y tasks.md pasan a APPROVED (2026-12-10, firmado por Neo). T3509 y T3512 con «Firmado por Neo 2026-12-10»; sin [x] (potestad de Neo).
- auth-registration 0.1.0 y errors/error-catalog.json 0.1.0 pasan a APPROVED; README de contratos actualizado. Resto de contratos (T3532, T3572, T3622, T3652, T3692) siguen DRAFT.
- Nota de Neo reflejada: `displayName` (string opcional) añadido a RegisterUserRequestDelta y a `approval` del contrato, para conservarlo al integrar con additionalProperties:false.
- Sin src/tests, sin commit. ruby YAML ok, traceability 023 exit 0, oracles exit 0.

## 2026-12-10 — /architect 023: displayName alineado al registro (orden de Neo)
- RegisterUserRequestDelta.displayName pasa a OBLIGATORIO (en required) con minLength 1, maxLength 60, pattern ^\S(.*\S)?$, replicando identity.schema.json#/$defs/DisplayName (REQ-AUTH-001); description y `approval` corregidas: campo existente, no nuevo.
- x-sdd-status/metadata.status siguen APPROVED (firma Neo 2026-12-10). Sin src/tests, sin commit, sin [x]. ruby YAML ok, traceability 023 exit 0, oracles exit 0.

## 2026-12-10 — /architect 023: Enmienda E1 (decisiones de Neo M-1, M-2, H-A2, Política)
- spec.md: D23-19 (correo único + verificación por enlace con `email.verification_required`), D23-20 (conservar ambos correos, correo principal), D23-21 (sin re-aceptación de Términos), D23-22 (Política actualizada); D23-01/06/07 reconciliados (duplicados históricos sustituidos: 18 cuentas locales, 0 duplicados el 2026-12-10); REQ-AUT23-009..013, INV-023-009/010, EDGE-023-018..022, SC-023-012; excepción de Neo a INV-023-004 solo en registro y vinculación.
- data-model.md: «Correos de la cuenta» (`auth_identities.email`, `users.primary_email_source`, índices únicos + comprobación cruzada, retiro de `releaseUnverifiedEmail`) y `email_verification_tokens`. plan.md: riesgos E1.
- Contratos: `auth-registration` 0.2.0 y `error-catalog` 0.2.0 vuelven a DRAFT (re-firma T3799; +409 EMAIL-IN-USE, EMAIL-NOT-VERIFIED, verify/resend/primary-email, SelfEmailsDelta); `email-invitations` (DRAFT) solo nota.
- tasks.md: T3799..T3808 (A), T3809 (C, Política traza/reserva sin duplicar con T3807), T3810..T3812 (F); T3516/17/19/20/23/24 y T3633/34/37 ajustadas. Sin [x], sin src/tests, sin commit. ruby YAML/JSON ok, traceability 023 exit 0, oracles exit 0.

## 2026-12-10 MEDIA-2 change_note 0.2.0 corregido
- auth-registration y error-catalog 0.2.0: change_note ahora dice APPROVED por firma de Neo 2026-12-10 (T3799); x-sdd-status/metadata.status ya eran APPROVED; README alineado (linea 2). Sin cambios tecnicos, sin commit, sin [x].
- Gates: yaml/json parsean, traceability 023 y oracles OK.

## 2026-12-10 — /architect 023: Enmienda E2 (D23-23, registro sin fecha de nacimiento)
- Orden de Neo: se retira `birthDate` del registro (local y Google) y de `chooseGoogleUsername`; queda solo `adultDeclaration: true`. En «Mi cuenta» `birthDate` es OPCIONAL (≥ 18 si se ingresa; nunca en logs/API pública). M-1, M-2 y H-A2 se mantienen.
- spec.md (D23-23; REQ-AUT23-003/004/005/013 reformulados, REQ-AUT23-014 nuevo, INV-023-001, EDGE-023-004, SC-023-001), plan.md (E2), data-model.md (`birth_date` opcional), tasks.md (T3515/T3518/T3519/T3521/T3522/T3806/T3807 reformuladas; T3813 firma, T3814 sati, T3815 UI nuevas), contracts/README.md.
- auth-registration 0.3.0 DRAFT (approval null, previous_approval = firma 0.2.0, `PUT /account/birth-date`); error-catalog sin cambios. Vista /admin de edad (REQ-USR23-002/012) no tocada por orden de Neo. Sin src/tests, sin commit, sin [x], sin firmas.

## 2026-12-10 — /architect 023: Enmienda E3 (D23-24, birthDateSet en perfil propio)
- Orden de Neo: `auth-registration` 0.4.0 DRAFT expone solo `birthDateSet: boolean` (readOnly, requerido) en `SelfEmailsDelta` (perfil propio); nunca la fecha (INV-023-001). PUT /account/birth-date y registro sin cambio.
- Editados: contrato (version/status/approval null/previous_approval T3813/supersedes 0.3.0/change_note, x-sdd-derived k), spec.md (cabezal E3, REQ-AUT23-014), plan.md, data-model.md, tasks.md (T3816 [CONTRACT] nueva, T3815 depende de T3816 solo para estado guardado), contracts/README.md.
- Sin src/tests/generated, sin commit, sin [x], sin firmas. Gates: YAML parsea, traceability 023 y oracles verdes.

## 2026-12-10 — Diseño rama `compile-contracts.sh --feature 023` + `emails` siempre (orden de Neo, tooling)
- Leído compile-contracts.sh (ramas 021/022, salida v43/v44; v43 no existe en disco), contrato auth-registration 0.4.0 y error-catalog 0.2.0 (APPROVED, sin tocar). Diseño documentado en `specs/023-.../contracts/README.md` (sección Tooling): salida `src/generated/v45/`, solo APPROVED/LOCKED, catálogo fusionado 004..022+023 con duplicado = error, `v45` en los bucles de directorios ajenos.
- Hallazgo: `emails` siempre rompe `openapi-conformance` (UserSelfProfile 002 cerrado); el arreglo va en el test/ayudante, no en el contrato. Tareas nuevas T3817..T3822 bajo [GH:#169] en tasks.md, sin [x]. Gates: traceability 023 y oráculos exit 0. Sin src/tests/scripts, sin commit.

## 2026-12-10 — error-catalog 0.2.1 DRAFT (orden de Neo en Logos, opcion a; cierra MEDIA de oracle)
- `contracts/errors/error-catalog.json` 0.2.0 -> 0.2.1 DRAFT (approval null, previous_approval = firma T3799, supersedes 0.2.0): solo `ERR-AUTH23-EMAIL-IN-USE` cambia `detailTemplate` (tilde: «está») y `traceability` REQ-AUT23-009 -> INV-023-010. Resto idéntico.
- tasks.md: T3823 [CONTRACT] firma de Neo (sin [x]); T3818 ahora Dep: T3817, T3823 y recompilación v45. README con fila 0.2.1 DRAFT. JSON parsea, traceability 023 y oracles exit 0. Sin src/tests/scripts/generated, sin commit.

## 2026-12-10 — /architect 023: analisis A1 de /mifune (ai-assistant 0.5.0 AssistantStatusDelta vs runtime) — solo analisis
- 0.5.0 se declara «enmienda aditiva» (solo +monthlyQuota/+monthlyRemaining), pero su schema es sustitutivo mal redactado: inventa dailyQuota/dailyRemaining planos y omite quota.{dailyLimit,remaining,resetsAt}, consentRequired, noticeVersion, globalCapReached, limits (base real: 0.1.0 AssistantStatus; 0.4.0 no toca ese schema). Error de redaccion mio, no intencion de sustituir.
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
