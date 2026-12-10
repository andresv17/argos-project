# Bitácora Incremental — Mouse (`/mouse` — Auditor de Specs & Operador Spec Kit)

> **Regla Write-Ahead Log:** Cada vez que `/mouse` ejecute herramientas de Spec Kit (`speckit-analyze`, `speckit-clarify`), scripts de trazabilidad o detecte inconsistencias entre artefactos, debe añadir una entrada fechada al final de este archivo antes de responder en el chat.

---

## `[2026-11-10 | Inicialización de la Skill]`
- **Artefactos SDD Monitoreados:**
  - `specs/001-pet-health-tracker/spec.md` (v2.4.0 `REVIEW`).
  - `specs/001-pet-health-tracker/plan.md` (v2.3.0 `REVIEW`).
  - `specs/001-pet-health-tracker/tasks.md` (v2.3.0 `REVIEW` — `T001..T016`).
  - `.specify/memory/constitution.md` (v2.4.0 `REVIEW`).
- **Estado Actual de Spec Kit:**
  - `bash scripts/verify-traceability.sh`: CUMPLE (96/96 IDs vigentes, 0 violaciones de pureza).
  - Migración a estructura Spec Kit completada; pendiente cierre de checklists y firma Nivel 2 de **Neo**.

## `[2026-11-10 | F2 Clarificación Feature 002]`
- Checkpoint: documento `.specify/memory/audits/f2-clarificacion-feature-002.md` creado (27 incoherencias: (a)=5, (b)=15, (c)=7; 7 preguntas para Neo).
- Hallazgo: la 001 no usa UTC para el día civil; la constitución fija `APP_TIMEZONE` (`America/Bogota`). Los registros clínicos de la 001 no tienen `updatedAt` (afecta al Merge).
- Sin cambios en specs/contratos/src/tests/tasks/constitución; sin commit. Pendiente: respuestas de Neo (P1..P7).

## `[2026-11-10 | F5 Auditoría de spec 002 (analyze + checklist)]`
- Checkpoint: `specs/002-plataforma-v21/spec.md` auditada contra decisiones de Neo, 001, constitución y v2.1; checklist en `specs/002-plataforma-v21/checklists/requirements.md` (27 cumple, 13 abiertos).
- Hallazgos H-F5-01..17: 5 altos (matriz con celdas «cuenta», REQ-ACC-002 hogar propio y descarga previa no verificable en servidor, auditoría ambigua, constitución con DOG|CAT y TTL 7 días), 6 medios, 6 bajos. Decisiones 1A–7B y defaults: sin contradicción. Cero dependencias nuevas.
- «Hash con sal»: aplica solo a `executorUserId` tras eliminar cuenta; `previous/newStateHash` son SHA-256 sin sal. Sal sin definir: pregunta a Neo. Solo lectura; sin edición de spec, sin commit.

## `[2026-11-10 | F5 bis: reauditoría de spec 002 tras N-1..N-5]`
- Checkpoint: checklist `specs/002-plataforma-v21/checklists/requirements.md` pasa a 38 de 40 (abiertos: CHK033 y CHK051). Matriz RBAC: 44 celdas S/N, sin contradicciones; IDs de la 001 (60) sin huérfanos ni duplicados.
- Hallazgos previos: 13 cerrados, 1 parcial (H-F5-05 auditoría compuesta), 3 sin detalle en disco (14, 16, 17). Nuevos: N-A medio (entityId del usuario eliminado en claro vs SC-014), N-B alto (borrador de enmienda omite frase de «Sistema»), N-C, N-D, N-E bajos.
- Solo lectura sobre spec y enmienda; sin commit, spec sigue DRAFT. Pendiente del arquitecto: corregir N-A, N-B, N-C y cerrar H-F5-05.

## `[2026-11-10 | F5 ter: reauditoría de spec 002 y enmienda tras N-A/N-B/N-C/N-E/H-F5-05]`
- Checkpoint: los 6 puntos CUMPLEN (cita de «Sistema» línea 129 y regla MINOR verificadas con grep; HMAC en entityId, filas y valores cerrados coherentes; REQ-PET2-002/HOUSE2-004 sin fuente de orden de la 001; matriz 44 celdas coherente con «a bis»).
- Checklist 40 de 40; observación: la versión MINOR es interpretación declarada. Spec DRAFT; sin edición de spec/enmienda; sin commit.

## `[2026-11-10 | F4: /speckit-analyze sobre plan, modelo de datos, quickstart y contratos de la 002]`
- Checkpoint: checklist `specs/002-plataforma-v21/checklists/f4-contratos.md`. Ajv strict OK, 0 refs rotas, 40 operaciones, 35 errores; los 63 IDs de la spec con contrato están citados. Solo STATE-ACCOUNT-DELETE-001 es ID nuevo; ERR-PET-MICROCHIP-DUPLICATE y ERR-RATE-LIMITED los únicos errores nuevos sin nombre en la spec.
- Hallazgos: 3 altos (token ausente da 422 y no MISMATCH; migración omite invitaciones de la 001; assigned_by_user_id deja userId en claro y bloquea B10), 5 medios, 7 bajos. Decisiones de Neo (R2, R3, R6, T1, T3, secuencia A/B) aplicadas. ADR-002-04, 09 y 11 coherentes con la spec; ADR-002-08 (digest, POST) conviene que Neo lo vea.
- Solo lectura sobre artefactos F4; sin commit; sin tasks.md.

## `[2026-11-10 | F4 bis: reverificación de F4 tras correcciones del arquitecto]`
- Checkpoint: F4-A1, A2, A3, M1-M4 y B1-B5 CERRADOS con evidencia en disco; abiertos F4-M5 (decisión de Neo, marcado pendiente en plan.md ADR-002-07/08 y punto 10), F4-B6, F4-B7 y CHK305 (`ACCEPTED`). Cobertura 63 de 63 (REQ-MIG-001 por data-model §2.10, sin contrato ejecutable).
- Ajv 2020 strict + strictTypes: 6 de 6 esquemas OK; OpenAPI 40 operaciones, 345 `$ref`, 0 rotas. Checklist `f4-contratos.md` actualizada (sección 6 bis). Solo lectura sobre artefactos; sin commit.

## `[2026-11-10 | Mouse | F6 analyze de tasks.md 002 | Validación requerida]`
- Cobertura: 97 de 97 IDs vigentes (REQ/INV/STATE) + 17 SC + 35 ERR con tarea; los 24 sin tarea son los reemplazados (correcto). 110 tareas T201..T310 confirmadas; 22 filas de sustitución + fila 23, 0 pruebas borradas.
- Hallazgos: T293 y línea 217 mantienen D2/F4-M5 como pendientes (ya APROBADAS); línea 31 firma "antes de T204" contradice la enmienda (después de T204, antes de T306) y no hay tarea de firma ni marcas [N2]; T219 cita T266 (es T265) y T233 cita T277 (es T276).
- Sin ediciones a tasks.md, sustitución, enmienda ni constitución; sin commit.

## [2026-11-15 | Gate estructural 003]
- Veredicto PASS estructural: 96 IDs (58 REQ, 13 NFR, 25 SC) 1:1 con mapa, 81 tareas T401..T483, 0 [x], 0 huérfanos, 0 ciclos, estado DRAFT.
- Condiciones: ops.openapi.yaml por crear (T408); verify-traceability.sh ejecutable pero sin prefijos 003 hasta T406.
- Informe: .specify/memory/audits/gate-mouse-003.md

## [2026-11-18 | Gate estructural 006]
- Veredicto BLOCKED (menor): conteos 31 REQ/17 INV/23 EDGE/50 SC/4 NFR/9 RR/17 D verificados en disco, 0 duplicados, 0 refs cruzadas rotas hacia 001..005 y constitución; estado DRAFT sin APPROVED/LOCKED.
- Defectos: ALTO huérfanos REQ-ESC6-022, INV-ESC6-009, INV-ESC6-012; MEDIO escenario A5 inexistente (l.116/123), cobertura solo implícita (REQ-003/010, INV-004/005/008), default REQ-020 contradice propuesta D6-10, marcas PENDIENTE individuales ausentes en 9 D6.
- verify-traceability.sh --feature 006 falla por falta de tasks.md (no aplica aún). Informe: .specify/memory/audits/mouse-006-estructura.md

## [2026-11-19 | Gate estructural 006 Fase 11 (T911..T923) | Veredicto BLOCKED]
- `bash scripts/verify-traceability.sh --feature 006`: rc=0, CUMPLE; 258 IDs vigentes, 186 trazados, 221/221 IDs propios mapeados, pureza 0 violaciones. El script no detecta los defectos siguientes.
- Defectos ALTO: matriz REQ->SC->tareas de spec.md desactualizada en REQ-ESC6-007, 016, 019 y 034 (no cita SC-112..118 ni T912..T921); N2-14 y N2-15 figuran PENDIENTE en spec.md (l.605-606) y T912 sigue "bloqueada" aunque el bus registra aprobacion de Neo (N2-14 si, N2-15 B).
- Defecto MEDIO: cabecera de la matriz dice "85 tareas T801..T885" (faltan T886..T923).
- Observacion: OpenAPI sigue en 3.4.0 con contrato 1.1.0 (decision ya documentada por architect, T913 pendiente).
- Contratos: scene.schema.json 1.1.0 parsea, SceneActions additionalProperties false, retryAfterSeconds integer|null 1..86400 opcional; home-scene.openapi.yaml parsea (js-yaml), 10 rutas.
- Sin modificar archivos del proyecto, sin [x], sin commit, sin tocar registro-proceso (restriccion de Morpheus).

## [2026-11-19 | Gate estructural 006 Fase 12 (T924..T934, DRAFT) | Veredicto PASS con observaciones]
- `bash scripts/verify-traceability.sh --feature 006`: rc=0, CUMPLE; 270 IDs vigentes, 191 trazados, 233/233 IDs propios mapeados, pureza 0 violaciones.
- SC-ESC6-119..130 definidos una vez en spec.md y citados en tasks.md (2 a 5 citas cada uno). Conteo tasks.md: 134 (118 [x], 16 abiertas); Fase 12 = 11 tareas, todas [ ].
- Matriz spec.md (REQ-006/008/016/019/027, EDGE-028) comparada con citas directas en tasks.md: coinciden REQ-008, REQ-027 y REQ-019 salvo T910; falta T924 en REQ-006 y EDGE-028; falta T910 en REQ-016 y REQ-019. La cabecera de la matriz excluye T901/T910/T911/T924 de forma explicita (tareas de prueba en vivo y documentales); contradice el criterio de aceptacion de T924. Observacion, no bloqueo.
- N2-16 PENDIENTE explicito (spec.md l.620; SC-ESC6-125 marcado); no cuenta como defecto.
- research.md §2.2: frase obsoleta «KEEP no necesitan su foto» ya no aparece (corregida).
- Sin modificar archivos del proyecto, sin [x], sin commit/push.

## [2026-11-19 | Gate estructural 006 Fase 13 (T935..T943, DRAFT) | Veredicto PASS con observaciones]
- `bash scripts/verify-traceability.sh --feature 006`: rc=0, CUMPLE; 278 IDs vigentes, 241/241 IDs propios mapeados, 195/278 trazados, pureza 0 violaciones.
- SC-ESC6-131..138 definidos una vez cada uno (negrita, Given/When/Then) y citados en spec, plan §12 y tasks.md. SC-128..130 marcadas SUSTITUIDA, citadas solo en registro (T931/T932/T935) y en plan §12; sin huérfanas.
- T935..T943: 9 tareas, todas [ ]. Conteo tasks.md: 143 líneas de tarea, 143 IDs distintos (128 [x], 15 abiertas). Cobertura declarada 241: coincide.
- Matriz spec.md (cabecera excluye T901/T910/T911/T924/T935 por diseño): REQ-005/007/016/019/034, INV-001/004/010/011/017 y NFR-004 contienen T936..T941 que los citan; sin faltantes.
- Contratos: 0 cambios en specs/006/contracts; scene.schema.json parsea, 10 additionalProperties false.
- Observación (no bloqueo): N2-16 sigue PENDIENTE en spec.md (fila Decisiones, SC-125) pese a B+C resuelta en bus e implementada en Fase 12. Firma de Neo, no defecto de /architect.
- N2-17 pendiente de Neo: no contada como defecto.
- Sin modificar archivos del proyecto, sin [x], sin commit/push, sin tocar registro.
## [2026-11-19 | Gate estructural 007 (T1005) | Veredicto BLOQUEADO por citacion]
- verify-traceability.sh --feature 007: rc=2 por fuente ausente error-catalog.json (esperado hasta T1013; el script aborta antes de sus comprobaciones).
- Trazabilidad nativa: 0 historias huerfanas; etiquetas GH #11..#15 y #51 presentes en cada bloque, sin huerfanas; contratos solo README (esperado).
- Defectos: D1 NFR-007-003 sin tarea; D2 EDGE-007-004 sin cita. Observaciones O1..O5 en el acta.
- Sin commit, sin push, sin [x], sin COMPLETED.

## [2026-11-19 | Re-validación gate 007 T1005 | Veredicto PASS]
- D1 (NFR-007-003 en T1003), D2 (EDGE-007-004 en T1015 y T1068), O1 (version entero ≥1 en T1013), O2 (SC-007-002/014/019/020 literales), O3 (REQ-REG7-003 descartada en spec l.112) y O4 (EDGE-007-021 anotado en spec l.78): todos corregidos en disco.
- 0 huérfanas; 51 tareas `[ ]`, 0 `[x]`; etiquetas GH completas en bloques A..F. verify-traceability 007: fuente ausente error-catalog (esperado hasta T1013).
- Acta: .specify/memory/audits/mouse-007-estructura.md (sección 10). Sin commit, sin push, sin [x], sin COMPLETED.

## 2026-11-19 — Gate estructural 006 Fase 14 (T944..T960, D6-22)
- Veredicto: BLOCKED. Acta: .specify/memory/audits/mouse-006-fase14.md.
- Defecto bloqueante: T824 [HUM] aparece `[x]` en el arbol de trabajo (HEAD y bus: `[ ]`), sin firma de Neo en disco. Mouse no lo modifica; requiere confirmacion de Neo o reversion.
- Fase 14: 17 tareas `[ ]`, 0 IDs duplicados, conteo 160 coherente, verify-traceability --feature 006 rc=0 CUMPLE, REQ-ESC6-017/026/027/028/031, NFR-ESC6-001, N2-01/02/04/12 citados; N2-10 solo por T885 (observacion).
- Sin commit, sin push, sin [x] ni COMPLETED.

## [2026-11-19 | Re-validación 2 Fase 14 (T944..T960, DEF-M14-R1) | Veredicto PASS]
- spec.md:176 (REQ-ESC6-027) y :375 (SC-ESC6-042) dicen «0 dependencias npm nuevas» (D6-23 (f), T960 E1); la dependencia de imagen auditada ya no es condición (solo aparece negada).
- verify-traceability --feature 006 rc=0: 241/241 1:1, 198/278 trazados (informativo), purity 0.
- T944..T960: 17 presentes, 0 IDs definidos dos veces, 17 en [ ]. Único [x] nuevo vs HEAD: T824 (confirmada por Neo, D6-23 (a)).
- T958 y research §2.3-bis: retención, borrado, región y SLA declarados [verificar].
- Observación no bloqueante: spec.md:176 conserva «hasta resolver N2-01» para ARGOS_SCENE_REF_MAX_PX; /architect puede anotar la sustitución.
- Acta: .specify/memory/audits/mouse-006-fase14.md sección 8. Sin commit, sin push, sin [x], sin COMPLETED.
- 2026-11-20 mouse T1109 (008, ec50937): gate estructural BLOCKED por criterio 1 (ADR-008-03 citado en spec.md:14,85,136 sin traza en tasks.md). Traza 36/85, 49 FAIL solo evidencia de código; 0 FAIL estructurales del script. Acta .specify/memory/audits/mouse-008-estructura.md. Sin commit, sin [x].

## 2026-11-20 mouse T1109 R2 (008, 12e4d95): PASS criterios 1..7
- Criterio 1 cerrado: ADR-008-01..13 con tarea en tasks.md (13/13). Traza 36/85; 49 FAIL solo codigo, 0 estructurales. Acta .specify/memory/audits/mouse-008-estructura-r2.md. Sin commit, sin [x].

## 2026-11-20 mouse T1109 R3 (008, cebdf9f): PASS criterios 1..7 con observaciones
- Traza 37/87 (antes 36/85); 50 FAIL solo evidencia de código; 0 FAIL estructurales. Tareas: 64 `[ ]`, 36 diferidas sin casilla, 0 `[x]`.
- O5 nuevo: EDGE-008-037 y -039 activos sin cita en tasks.md (no diferidos). No bloquea el veredicto; `/architect` puede citarlos. Acta .specify/memory/audits/mouse-008-estructura-r3.md. Sin commit, sin push.

## 2026-11-23 mouse T1206 (009): BLOCKED por 1 defecto de criterio 3
- Traza: 153 IDs propios, 152 con tarea y 1 diferido (REQ-APR9-006). Tareas: 107 con casilla (F0 7, F1 15, F2 9, F3 19, F4 18, 5a 19, 5b 15, Cierre 5), 3 [x] previas.
- Defecto D-1: spec.md tiene [GH:#17] activa en lineas 32, 69, 161 y 291; debe ser «(deuda #17)». Criterios 1, 2, 4, 5 y 6 cumplen.
- verify-traceability.sh --feature 009: exit 2 por error-catalog.json ausente; esperado (T1217 [ARCH] existe).
- Acta .specify/memory/audits/mouse-009-estructura.md. Sin commit, sin [x].

## 2026-11-24 mouse T1403 (010): PASS con observaciones no bloqueantes
- Gate: verify-traceability --feature 010 RC=0 (75/75 1:1, purity 0). 44 tareas [ ] (T1401..T1444), 0 [x]. [GH:#65,#66,#67,#75,#33] presentes. Fases en orden. error-catalog DRAFT 3 códigos.
- Observaciones O-1 (ERR-ACE10-* sin cita en spec/tasks), O-2 (rangos sin ID literal), O-3 (IDs ajenos). Acta .specify/memory/audits/mouse-010-T1403-estructura-2026-11-24.md. Sin commit, sin push, sin [x].

## 2026-11-25 mouse 011 (estructura): PASS CON OBS
- Gate: verify-traceability --feature 011 rc=0 (120/120 1:1, pureza 0). 9/9 US con tareas (A..I), 0 huérfanas, 61 tareas T1501..T1561 sin huecos, 0 [x], 0 Dep rotas.
- Pendientes de Neo: presentes (7 filas, 11 IDs; la cifra 9 no se reproduce, OBS-1). Ninguno decidido; D11-02 abierta. Catálogo errores 011 existe y es JSON válido.
- OBS: 29 tareas sin etiqueta de tipo (OBS-4); SC individuales aún en rango (OBS-5). Acta .specify/memory/audits/mouse-011-estructura-2026-11-25.md. Sin commit, sin push, sin [x].

## 2026-11-26 mouse T1608 (012): BLOCKED por 1 defecto de ID (INV-HOUSE-004)
- verify-traceability --feature 012 rc=0 CUMPLE (331 IDs, 295/295 1:1, pureza 0); 0 casillas [x]; 0 APPROVED/LOCKED; US1..US5 con tareas, 0 huérfanas; contratos JSON y OpenAPI 3.1.0 parsean.
- INV-HOUSE-004 NO resuelto: en 001 es «visibilidad solo por membresía activa»; la regla de asignación no existe literal en 002 (anexo §5 la cita como texto vigente de la 002) y spec.md:15/199 mantienen «pendiente de /mouse». D-1..D-3 para /architect; el ID lo asigna Neo. Acta .specify/memory/audits/mouse-012-T1608-2026-11-26.md. Sin commit, sin push, sin [x].

## 2026-11-27 mouse 012 Bloque C (pasada única, T1650/T1651/T1660): BLOCKED
- verify-traceability --feature 012 rc=0 (299/299 1:1, pureza 0). Limitación: la compuerta no ve las brechas D-1 y D-2.
- D-1 (bloqueante): error-catalog x-sdd-metadata 0.3.0 con status APPROVED; ERR-CAR12-ROUTINE-STALE está DRAFT pendiente de Neo.
- D-2 (bloqueante): REQ-CAR12-002 sin cita por ID en tasks.md (SC-012-040 solo por rango).
- D-3 (menor): ERR-HOUSE-NOT-FOUND usado en care.openapi.yaml, ausente de inherited del catálogo 012.
- Schemas: 0 objetos abiertos. OpenAPI 14 operationId, códigos ERR-CAR12 presentes. Acta .specify/memory/audits/mouse-012-bloqueC-unica-2026-11-27.md. Sin commit, sin push, sin [x].

### 2026-11-27 — T1647 validación estructural (HEAD 09d913e)
- verify-traceability --feature 012: rc=0 (CUMPLE, 299/299).
- Veredicto BLOCKED: D-1 MAYOR (R-02/R-03/R-09 con significado distinto en lock y trinity; trinity T1647-03), D-2 MENOR (REQ-CHP12-003 sin cita literal), W-1 MENOR (T1632 sin ID).
- Acta: .specify/memory/audits/mouse-012-bloqueB-T1647-2026-11-27.md. Solo lectura; sin [x], sin commit.
### 2026-11-27 — T1647 revalidación tras 305df23 (HEAD 348faa3)
- verify-traceability --feature 012: rc=0 (CUMPLE, 299/299); --task T1647: rc=0.
- D-1 (lock R-02/R-03/R-09), D-2 (REQ-CHP12-003 en T1635), W-1 (REQ-CHP12-007/009 en T1632): cerrados en texto. Veredicto PASS con observación menor.
- Acta: .specify/memory/audits/mouse-012-bloqueB-T1647-revalidacion-2026-11-27.md. Solo lectura; sin [x], sin commit, sin logos.*.

### 2026-11-28 — T1710 consistencia final Feature 012 (HEAD e472002)
- verify-traceability --feature 012: CUMPLE (317/317 propios; 197/364 informativo; pureza 0).
- tasks.md: 76 [x] / 17 [ ] confirmado; cada [ ] con motivo (HUM, cierre de bloque, gobierno, fase siguiente).
- Barrido retirados limpio en src/ y contratos vigentes. Hallazgos: ALTA-1 deuda/quickstart desfasados frente a terraform/logging.tf commiteado (7ca6228, d834c11, 9a4da69); MEDIA-1 texto de firma obsoleto en error-catalog.json y errata ROUTINE-STALE; MEDIA-2 índice de contratos incompleto (9 erratas sin referencia).
- Veredicto: CONSISTENTE CON RESERVAS. Acta: .specify/memory/audits/mouse-012-T1710-2026-11-28.md. Solo lectura; sin commit, sin [x], sin logos.*.

### 2026-11-28 — Gate estructural feature 014 (HEAD 29755af, rama 014-navegacion-registro-unificado)
- Auditado en disco: spec.md, plan.md, tasks.md, quickstart.md, contracts/README.md vs claude/inbox-feature-014.md (GH #115, #92, #93, #94). Solo lectura; sin [x], sin commit, sin push, sin logos.*.
- Cobertura: 4/4 issues con User Story; 0 historias huérfanas; 0 IDs de tasks.md ausentes de spec.md; 52/52 IDs de spec con al menos una tarea; 100% tareas con [GH:#N], campo Linked PR y etiqueta de fase; [LOCAL] precede a [GOV] en A-D; [TEST] precede a [IMPL] en A-D.
- Defectos: (1) tasks.md:30 y :88 encabezados «Fase 0» y «Cierre de feature» sin [GH:#N] (regla tasks.md:21); (2) tasks.md:65 EDGE-014-003 solo citado por rango «003..006» (precedente 012 D-2).
- verify-traceability --feature 014: rc=2 por error-catalog ausente (esperado hasta T1900). Veredicto BLOCKED, correccion menor por /architect.

## 2026-11-29 — Feature 015 gate estructural único (acta: claude/mouse-015-2026-11-29.md)
- CC-M015-01: Gate único de 015 ejecutado sobre el paquete DRAFT (spec, plan, tasks, research, data-model, quickstart, contracts). Sin escritura en specs/.
- H-M015-01 (ALTA): REQ-ENL15-008 (spec.md:115) sin tarea ni referencia en tasks/plan.
- H-M015-02 (MEDIA): NFR-015-004 (spec.md:155) sin referencia por ID.
- H-M015-03/04 (MEDIA doc): tasks.md:16 y :17 rangos de E y F no coinciden con las tareas reales (T2062, T2082).
- H-M015-05 (BAJA): plan.md sin [GH:#N] en encabezados de bloque. Expected: verify-traceability sin rama 015 (T2001).
- Veredicto: BLOCKED (Requires Architect adjustment).

### 2026-11-30 — Gate estructural 016 (T2206)
- CC-M016-01: gate único de 016 sobre el paquete DRAFT (spec, plan, tasks, data-model, contracts). Sin escritura en specs/.
- Trazabilidad: 113 IDs en tasks, 0 huérfanos, 0 faltantes; 5/5 historias con tarea.
- Tags: 66 tareas con GH, Linked PR y Dep; encabezados de bloque OK; 21 BLOQ sin [x] ni listas.
- Veredicto: PASS (estructural). Informativos: prefs schema 0.1.0 vs 0.1.1; verify-traceability 10/53 esperado sin código.
- Acta: .specify/memory/audits/mouse-016-estructural-2026-11-30.md

### 2026-11-30 — Gate estructural 017 (T2304, única vez)
- CC-M017-01: gate único de 017 sobre el paquete DRAFT (spec, plan, tasks, data-model, research, quickstart, contracts). Sin escritura en specs/ ni contratos, sin [x], sin commit.
- Traza: verify-traceability --feature 017 CUMPLE (54/54 1:1, pureza 0). Historias US-A..H con tareas, 0 huérfanas; 72 tareas con GH y Linked PR; 0 [x]; 0 APPROVED/LOCKED.
- H-M017-01 (MENOR): AD-17-04 y AD-17-06 solo por rango en tasks.md:44-45; AD-17-03 solo como «02/03» en tasks.md:57.
- Veredicto: BLOCKED (corrección menor por /architect). Acta claude/mouse-017-T2304-2026-11-30.md.

### 2026-12-02 — Gate estructural 018 (T2592)
- CC-M018-01: gate único de 018 sobre paquete DRAFT. Solo lectura de specs/; escritura en claude/ (acta y bus).
- Traza: 0 historias huérfanas; 68 tareas únicas T2500..T2597; 68/68 con Linked PR; 0 [x]; sin colisiones con 001..017.
- H-M018-01 (ALTA): verify-traceability --feature 018 RC=2 (contracts/ ausente; 018 no soportada en script:57 y :181). No corregido.
- H-M018-02 (MEDIA): feature-012-limits.ts existe (src/domain/platform/); spec:30, spec:69 y T2517 lo dan por inexistente. T2584 sin gate traceability; T2587 sin enumerar.
- Veredicto: BLOCKED. Acta claude/mouse-018-estructural-2026-12-02.md.
- Revalidación 07:27: D-2 y D-10 resueltos; sigue BLOCKED (D-1 ALTA; D-3/D-4 MEDIA).

### 2026-12-02 — Revalidación acotada 018 (D-1, D-3, D-4)
- CC-M018-02: revalidación acotada sobre paquete DRAFT. Solo lectura de specs/.
- verify-traceability --feature 018: RC=0 (contracts/ opcional, Neo opción A). T2584 incluye el gate; T2587 enumera los 4 gates de §7.1.
- 68 tareas [ ], 0 [x], 0 APPROVED/LOCKED; Q18-01..06 RESUELTAS; ADR-018-07/08 y deuda ClamAV coherentes con T2512/T2516/T2517/T2594.
- Veredicto: PASS. Acta claude/mouse-018-revalidacion-2026-12-02.md.

### 2026-12-02 — Gate estructural 019 (T2601, única pasada)
- CC-M019-01: gate único de 019 sobre specs/019-rediseno-visual-2/ (spec, plan, tasks). Solo lectura de specs/; sin [x], sin commit, sin tests, sin logos.*.
- Traza: 31 IDs en spec, 29 referenciados en tasks; 0 huérfanos en tasks; 57 tareas T2600..T2692 con [GH:#29], Linked PR y formato conforme; 0 [x]; 0 APPROVED/LOCKED.
- H-M019-01 (MEDIA): EDGE-019-003 (spec.md:71) y EDGE-019-004 (spec.md:72) sin tarea que los cite. H-M019-02 (MEDIA doc): rangos de bloque B/C/D erróneos en tasks.md:14-16, plan.md:28 y resumen tasks.md:100 (T2631, T2655, T2671 no existen).
- Veredicto: BLOCKED (corrección por /architect). verify-traceability --feature 019 no ejecutado (T2604 pendiente).

### 2026-12-02 — Revalidación acotada 019 (T2601, única)
- CC-M019-02: revalidación acotada de los 4 puntos sobre specs/019-rediseno-visual-2/ (spec, plan, tasks). Solo lectura; sin tests, gates, commits ni [x].
- Punto 1: EDGE-019-004 en tasks.md:48, :93; EDGE-019-003 en tasks.md:92. PASS.
- Punto 2: rangos B T2620..T2628, C T2640..T2653, D T2660..T2669 coinciden con IDs reales (tasks.md:14-16, plan.md:28, resumen tasks.md:100). PASS.
- Punto 3: Q19-01..06 RESUELTAS en spec.md:76-81; coherentes con plan.md:20 (AD-19-05), :24 (AD-19-09), :40 (R19-03) y tasks.md:26-28, 36-37, 94. PASS.
- Punto 4: T2605 (tasks.md:36) y T2606 (tasks.md:37) sin dependencia de zip externo. PASS. Veredicto: PASS.

## 2026-12-04 — Compuerta estructural única Feature 021 (CC-M021-01)
- Alcance: spec.md, plan.md, tasks.md, contracts/ (4 JSON DRAFT 0.1.0). Solo lectura; sin tests, sin edición de contratos, sin [x], sin APPROVED/LOCKED.
- H-M021-01 (BLOQUEANTE, trazabilidad): REQ-SAN21-002 sin ninguna tarea que lo cite (huérfano formal).
- H-M021-02 (BLOQUEANTE, trazabilidad): T2910 [ARCH] cita solo AD-21-07; no lleva REQ/NFR/INV.
- H-M021-03 (BLOQUEANTE, plantilla): spec.md no tiene la sección obligatoria «Success Criteria» de .specify/templates/spec-template.md (020 sí la trae, con Trazabilidad).
- H-M021-04 (BLOQUEANTE, consistencia): respuestas Neo Q21-01..07/09/10 declaradas «aplicadas» en spec, pero tasks T2915/T2970/T2980 y contratos (R2 machine, change_note care-time-display, README) siguen condicionales o «firma pendiente».
- H-M021-05 (Nivel 2, Q21-08): sin [GH:#N] (CLAUDE.md §6); Issues [021] #137-#150 fuera del inbox. Decisión de Neo, no de /architect.
- Observaciones no bloqueantes: contrato stored-media sin cobertura de REQ-FOT21-001/002 en traceability; suma de storageErrorCauses no forzable en JSON Schema; machine JSON no es JSON Schema (closed-object N/A); compile/verify --feature 021 pendientes de T2910 (esperado).
- Verificado OK: 74 tareas T2909..T3004 sin duplicados ni huecos no previstos; 0 [x]; cada tarea con Dep/Agente/Linked PR; deps existentes sin forward deps; REQ/INV/NFR de spec cubiertos salvo SAN21-002; 4 contratos DRAFT bien formados; rutas extends existentes; ERR-* reutilizados existen en 004/020.
- Veredicto: BLOCKED (Requires Architect adjustment). Sin edición de archivos de spec/contratos.

## 2026-12-04 — Re-validación ÚNICA Feature 021 (CC-M021-02, segunda y última)
- Alcance: spec.md, plan.md, tasks.md, research.md, data-model.md, quickstart.md (sin contracts/, retirado a propósito). Solo lectura; sin tests, sin [x], sin APPROVED/LOCKED, sin edición de specs.
- Hallazgos previos H-M021-01..04 (REQ-SAN21-002, T2910 con REQ/NFR/SC, Success Criteria presente, respuestas Q21 coherentes): CERRADOS en disco. H-M021-05 (sin [GH:#N]) queda como decisión pendiente de Neo, no bloqueo estructural. Nota: no existen etiquetas «B-01..B-04» en este log; se mapea a H-M021-01..05.
- Trazabilidad 1:1: 62 IDs en spec, 0 en tasks sin definir; todo REQ/EDGE/SC/NFR/INV de spec citado en tasks; sin prefijos fuera de T2910 (CUI21, CAD21, FOT21, SAN21, DEU21, VER21, NFR/EDGE/SC/INV-021). Solo sin cita: SAN21-001/003 (retirados a nota N-21-01, D-E 2), IDs de otras features (INV-020-005, INV-HOUSE-003) y formas cortas de cabecera.
- Tareas: 51 `[ ]`, 0 `[x]`; Dep/Agente/Linked PR en las 51; 0 dependencias hacia adelante; 0 Dep a retirados; 0 citas de retirados.
- H-M021-06 (BLOQUEANTE, encabezado de retirados): el rango T2909..T3004 tiene 96 números, 51 definidos y 45 huecos; el encabezado de tasks.md:5 declara 23. Quedan 22 huecos sin declarar: T2917..T2919, T2928..T2929, T2941..T2949, T2964..T2969, T2978..T2979.
- H-M021-07 (MENOR): el gate de bloque se reejecuta en /oracle (T2962) con «los cuatro gates»; es auditoría según CLAUDE.md §7.4, pero la spec no lo aclara.
- H-M021-08 (MENOR, precedente 020): spec.md no usa «User Scenarios & Testing» ni sección «Requirements»; igual que 020.
- Bloques D y E: sin gate de código, con GOV + HUM de firma; coherentes con AD-21-11 y CLAUDE.md §7. Verdict: conforme.
- Veredicto: BLOCKED (corrección por /architect: declarar los 22 huecos o explicar la regla del rango).

## 2026-12-04 — PASS final /mouse (021)
- Re-validación única tras corrección de encabezado de tasks.md (22 IDs no asignados declarados). Veredicto: PASS. Sin nueva ronda.

## 2026-12-04 — Revalidación estructural ÚNICA del delta 021-bis (T3007, CC-M021-03)
- Alcance: spec.md (sección delta), tasks.md (delta T3005..T3089), plan.md (sin revisar en detalle), contracts/ terms-acceptance (3 archivos DRAFT). Solo lectura; sin tests, sin [x], sin APPROVED/LOCKED, sin edición de specs.
- Trazabilidad: REQ-UXM21/PER21/ADM21/PRF21/REG21/CIC21/BUG21, EDGE-021-015..021, INV-021-004..006, NFR-021-006/007 y SC-021-009..014 citados en tasks delta; 0 huérfanos; 0 IDs citados sin definir (NFR-021-002/003 y REQ-VER21-001 viven en la parte original de spec.md).
- Tareas: 85 (T3005..T3089) sin huecos ni duplicados; 0 [x] en el delta (los [x] de T2909/T2911..T2915 son firmas Nivel 2 de 8f7a6e2); 85/85 con Dep, Agente, Linked PR y [GH:#N]; bloques G..M con rangos que coinciden con el Mapa; encabezado de retirados sin cambios (git diff 2eb7dcd: solo inserciones en tasks.md).
- Contrato terms-acceptance: JSON parsea; YAML parsea; status DRAFT; objetos cerrados (additionalProperties false) en RegisterUserWithTermsInput y GoogleChooseUsernameWithTermsInput; $ref internos resuelven; catálogo con ERR-REG21-TERMS-REQUIRED.
- D-1 (MENOR, formato): etiqueta [DESIGN] en T3010, T3027, T3053 no figura en la línea «Format» de tasks.md (GOV|HUM|ARCH|LOCAL|IMPL|TEST|AUDIT).
- D-2 (MENOR, dependencias): T3000 Dep no incluye T3020, T3036, T3047, T3052, T3067, T3080, T3086 aunque T3087 declara que T3000/T3001 no inician hasta firmar G..M.
- O-1 (observación): DD-21-03, DD-21-12 y DD-21-13 sin cita en tasks.md (no pertenecen al conjunto 1:1 del encargo).
- O-2 (observación): tasks.md:3 sigue diciendo «Rango de IDs: T2909..T3004» sin mencionar el delta.
- Veredicto: BLOCKED (corrección de texto por /architect, D-1 y D-2). Sin nueva ronda según §7.3 si la corrección es solo texto.

## 2026-12-04 — Compuerta estructural del delta 021-quinquies (Bloques P y Q, T3153..T3171)
- Alcance: spec.md (sección DELTA 021-quinquies, líneas 381-395, y encabezados de deltas previos), tasks.md (Bloques P/Q, Mapa delta, cabecera), admin-notifications-annex.md, assignments-read-annex.md, plan.md (solo búsqueda de cobertura), contracts 004/002 (solo existencia de operationId). Solo lectura: sin tests, sin [x], sin APPROVED/LOCKED, sin edición de specs, sin tocar logos.json.
- H-M021q-01 (ALTA, identidad): US-021-N duplicada en spec.md:295 («Foto de perfil sin recorte») y spec.md:327 («Perfil propio del administrador»). La fila de trazabilidad spec.md:394 mapea REQ-ADM21-015 a «US-021-N/O», ambiguo; annex §3 también. Corrección: un ID único para la campaña (p. ej. US-021-P) y reasignar la fila.
- H-M021q-02 (ALTA, consistencia spec/plan/tasks): NFR-021-005 (spec.md:136) y AD-21-07 (plan.md:6, :27) fijan «cero contratos nuevos», y la cabecera de tasks.md:3 dice «Contratos: ninguno». El delta NFR-021-010 (spec.md:390), T3155 y T3169 crean/modifican contratos. El delta no enmienda NFR-021-005 ni el plan. Precedente: admin-profile y terms-acceptance ya son DRAFT en contracts/ (deriva previa, no bloqueante por sí sola).
- H-M021q-03 (ALTA, cobertura de plan): plan.md no menciona admin_notification_reads, migraciones 0051/0055, REQ-ADM21-015 ni el delta quinquies (0 coincidencias). La capacidad nueva no tiene blueprint técnico (prueba: grep de plan.md = 0).
- H-M021q-04 (MEDIA, plantilla de tareas): tag [CONTRACT] en T3155 y T3169 (y T3111 de O) no figura en la línea «Format» (tasks.md:11: GOV|HUM|ARCH|LOCAL|IMPL|TEST|AUDIT|DESIGN).
- H-M021q-05 (MEDIA, plantilla de spec): el delta quinquies no tiene las secciones que traen los deltas previos (User Stories del delta, Success Criteria del delta, Trazabilidad del delta, Strategic gates). SC-021-018 solo aparece en línea (spec.md:390, :394); no tiene entrada en una sección de Success Criteria.
- H-M021q-06 (MEDIA, mapa GH): el Mapa GH→bloque del delta (tasks.md:121-131) no lista los bloques N, I-bis, O, P ni Q; P/Q usan [GH:#139]/[GH:#148] sin fila de mapa.
- Verificado OK: T3153..T3171 completos (19 IDs, sin huecos ni duplicados); 0 [x] en P/Q; Dep de P/Q apuntan a tareas existentes (T3005, T3130, T3133, T3087 y T3000/T3001 existen) y sin dependencias hacia adelante; Agente y Linked PR en las 19; REQ-ADM21-015, REQ-PRF21-011, INV-021-014, EDGE-021-033/034/035, EDGE-021-021, NFR-021-010 y SC-021-018 citados en tareas y definidos en spec; REQ-ADM15-002 definido en 015; numeración PG 0051 / SQLite 0055 sin colisión con 0050/0054 (T3133) ni 0048/0049/0052/0053; 004 y 002 contienen listPetAssignments (operationId presente en ambos).
- Observaciones (no bloqueantes): DD-21-27 solo vive en el anexo (correcto por diseño); tasks.md:3 sigue con «Rango de IDs: T2909..T3004» y el encabezado «D-F: #137..#150 no se asocian a 021» contradice el delta; las líneas de tarea de P/Q suman 217 (cifra de cabecera coincide).
- Veredicto: BLOCKED (Requires Architect adjustment). Defectos a resolver: H-M021q-01, -02, -03 (ALTA); -04, -05, -06 (MEDIA). Según §7.3 de CLAUDE.md, la revalidación sería una sola ronda corta tras corregir.

## 2026-12-04 — Revalidación corta ÚNICA del delta 021-quinquies (CC-M021-04)
- Alcance: H-M021q-01, -03, -04, -05, -06 sobre spec.md, plan.md, tasks.md, admin-notifications-annex.md y assignments-read-annex.md. Solo lectura; sin tests, sin [x], sin APPROVED/LOCKED, sin tocar contracts/ ni logos.*.
- H-M021q-01 CERRADO: US-021-N solo en spec.md:295 (Bloque N); Perfil propio del administrador pasa a US-021-I-bis (spec.md:327); US-021-P (spec.md:389) y US-021-Q (spec.md:397) con filas de trazabilidad inequívocas (spec.md:409-410). Sin «N/O» residual en annex.
- H-M021q-03 CERRADO: plan.md:99 sección «DELTA 021-quinquies» con resumen (P/Q), AD-21-22..24, constitution check, riesgos y compuertas; cubre admin_notification_reads, 0051/0055 y REQ-ADM21-015.
- H-M021q-04 CERRADO: tasks.md:11 Format incluye [CONTRACT].
- H-M021q-05 CERRADO: spec.md delta con User Stories (:381-403), Success Criteria (:402) con SC-021-018 (:403), Trazabilidad (:407-410) y Strategic gates (:412).
- H-M021q-06 CERRADO: Mapa GH→bloque (tasks.md:121-135) con N, I-bis, O, P y Q.
- Observación no bloqueante: assignments-read-annex.md no cita US-021-Q ni REQ-PRF21-011 por ID (la trazabilidad vive en spec.md:398-410). Observación previa: tasks.md:3 sigue con «Contratos: ninguno» (dentro de H-M021q-02).
- H-M021q-02 (NFR-021-005 vs contratos nuevos): PENDIENTE DE NEO (Nivel 2), no defecto de /architect. Decisión en admin-notifications-annex.md §8.
- Veredicto: PASS condicionado solo a la decisión de Neo sobre H-M021q-02. Acta en esta entrada. Sin commit, sin [x], sin logos.*.

## 2026-12-07 — Compuerta estructural T3202 (Feature 022, revalidación única)
- Alcance: spec.md, plan.md, tasks.md, data-model.md, research.md, quickstart.md, contracts/README.md. Solo lectura; sin tests, sin [x], sin APPROVED/LOCKED, sin commit. Informe: claude/mouse-022-T3202.md.
- verify-traceability --feature 022: CUMPLE (91/91), pero no detecta VER22-001 (patrón solo REQ-VER22-NNN).
- H-022-01 (ALTA, trazabilidad): VER22-001 citado en tasks.md:154,155,160,161 (T3400, T3401, T3406, T3407) y no definido en spec.md.
- H-022-02 (MEDIA, contrato): contracts/README.md:6 y :8 declaran consentimiento sin ruta ni respuesta; T3261, T3269, T3300 lo exigen.
- H-022-03..07 (MENOR): [GH:#28] en Bloque G diferido (tasks.md:143); EDGE-013..017 e INV-007..009 fuera de sección (spec.md:175, :206-207); US B/C/D/F/G sin Aceptación; campo Agente inconsistente (84 Dep-agente vs 5 Agente:), T3200 sin Dep/Agente; T3208 sin dependientes.
- Veredicto: BLOCKED (Validation Required para /architect). Una revalidación corta tras corregir H-01/H-02 (cambia contrato).

## 2026-12-07 — Revalidación corta T3202 (Feature 022, §7.3)
- Alcance: D-01..D-07 de claude/mouse-022-T3202.md sobre HEAD 6a2b247 (spec.md, tasks.md, data-model.md, contracts/README.md). Solo lectura; sin tests, sin [x], sin APPROVED/LOCKED, sin commit.
- verify-traceability --feature 022: CUMPLE (exit 0). VER22 no visible al gate; REQ-VER22-001 definido en spec.md:159 y citado en T3400/T3401/T3406/T3407 (resuelve).
- D-01 ALTA, D-02 MEDIA y D-03..D-07 MENOR: CORREGIDOS, verificados en disco.
- Sin defectos estructurales nuevos. Observación no bloqueante: spec.md:144 conserva [GH:#28] en US-022-G.
- Pendientes (T3203, N-5, D22-15 jurídica, T3207, H-08) marcados como pendientes.
- Veredicto: PASS. Informe claude/mouse-022-T3202-revalidacion.md.

## 2026-12-09 — Compuerta estructural T3503 (Feature 023, una sola vez)
- Alcance: spec.md, plan.md, tasks.md, data-model.md, contracts/README.md, contracts/openapi/*.yaml y error-catalog.json. Solo lectura; sin tests ni `test:gate`; sin `[x]`; sin commit.
- Gates: verify-traceability --feature 023 CUMPLE (128/128); verify-oracles CUMPLE (0 débiles).
- Trazabilidad 1:1: 118 IDs de spec en tasks, 0 huérfanos, 0 IDs citados sin definir. GH 10/10 presentes; K sin número inventado (sin GH).
- H-023-01 (ALTA, contratos): 0 de 7 OpenAPI declaran additionalProperties (022 sí). Corregir en DRAFT.
- H-023-02 (MEDIA/ALTA, regla 6): 54 tareas usan «Prueba local previa:» sin el literal «Prueba local:»; varias son solo punteros de dependencia.
- H-023-03 (MEDIA, plantilla): spec sin «Alcance y no-alcance»; plan sin «Constitution Check» ni «Estrategia de pruebas» (presentes en 022).
- Veredicto: BLOCKED (Requires Architect adjustment). Informe: specs/023-invitaciones-carne-novedades-pulido/mouse-validacion.md. Revalidación corta única tras corregir.

## 2026-12-09 — Revalidación corta T3503 (Feature 023, §7.3, única)
- Alcance: D-1, D-2, D-3 de specs/023-invitaciones-carne-novedades-pulido/mouse-validacion.md y no-regresión de trazabilidad/GH. Solo lectura; sin test:gate, sin [x], sin commit.
- D-1 PASS: 7/7 YAML parsean; 20 objetos de esquema detectados, 20 con additionalProperties: false, 0 abiertos (el informe previo decía 22; anotado como observación no bloqueante).
- D-2 PASS: 150 tareas; «Prueba local previa:» = 0; «Prueba local:» en 150/150; [x] = 0; Dep: en 149 (T3501 sin predecesora, intencional); IDs de Dep existentes.
- D-3 PASS: spec.md:57 «Alcance y no-alcance»; plan.md:8 «Constitution Check», plan.md:39 «Estrategia de pruebas».
- Gates: verify-traceability --feature 023 exit 0 (CUMPLE); verify-oracles exit 0 (CUMPLE, 0 débiles).
- Veredicto: PASS. Acta en specs/023-invitaciones-carne-novedades-pulido/mouse-validacion.md (sección de revalidación).
