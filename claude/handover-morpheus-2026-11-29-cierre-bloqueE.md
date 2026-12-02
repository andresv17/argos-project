---
handover_id: HANDOVER-MORPHEUS-2026-11-29-CIERRE-BLOQUE-E
character: morpheus
functional_role: Captain / Tech Lead
date: 2026-11-29
branch: 015-invitaciones-cuidador-qr-admin
head_commit: 80a7e46
logos: OFF (apagada por orden de Neo; manual mode)
status: 015 en curso. Bloques A, B, C, D firmados por Neo (T2010..T2017, T2020..T2027, T2032..T2039, T2041..T2046). Bloque E (#90) en curso, sin firmar. Enmienda 015 0.4.0 DRAFT pendiente de firma de Neo (ENM-015-04).
---

# Handover — Morpheus (cierre de sesión, 2026-11-29)

## 1. Estado verificado en disco
- Rama: `015-invitaciones-cuidador-qr-admin` @ `80a7e46`.
- Árbol de trabajo: 89 entradas sin commitear de otros roles y bitácoras (CLAUDE.md, claude/*, specs/005, scripts/logos.py, logos.json). No incluidas en commits de 015. Revisar antes de commitear.
- Sin `git push` para 013, 014 ni 015.
- `specs/015-*/tasks.md`: 40 `[x]` y 39 `[ ]`. Firmados: T2000..T2005, T2010..T2017, T2020..T2027, T2030..T2039, T2040..T2046, T2051.
- GitHub Project: #110, #97, #88 y #89 en `In Progress` con cierres comentados (la sincronización no marca Done automáticamente). #90 en `In Progress`.

## 2. Bloque E (#90, enlace temporal) — estado
- Hecho: dictamen clínico `/maggie` (APTO CON CONDICIONES, MAG-E-01..09); N7 sin enmienda 012 (765c8b1); N4 `/trinity` cumple con reservas (0 altas); `/link` T2051 (`deploy-rolling-bloque-E.md`, 31e1af4, firmada); MAG-E incorporadas a spec y tasks (6d448de); numeración 0044 (SQLite) y 0040 (PostgreSQL); estado HTTP de `ERR-CAR12-ROUTINE-STALE` = 409 (80a7e46).
- Parcial: T2052 (pruebas rojas de dominio: `care-link-015`, `care-link-medication-015`, `care-link-deceased-015`; commit 1fbaed1). Faltan: `care-actor`, schema `care-link.schema.json`, máquina STATE-CARELINK15-001, EDGEs 018/019/022/023/026/027, purga D1/A-1 y EDGE-015-048.
- Pendiente de Neo: **ENM-015-04** — firmar la enmienda 015 0.4.0 DRAFT (propuesta al final de `contracts/README.md`: tabla `care_link_routine_optins`, operaciones de opt-in, motivo `PET_DECEASED`, `confirmNotGiven`). Opciones: A) firmar tal cual (recomendada), B) firmar con cambios, C) no firmar (MAG-E-01 se reduce).
- Pendiente de Neo (firma de bloque): T2050..T2062 cuando se cierre el bloque.
- Trabajo técnico pendiente tras la firma: `/architect` aplica la enmienda a los cuatro contratos; `/keymaker` completa T2052..T2058; `/seraph`+`/sentinels` (T2059); verificación local (T2060); e2e `enlace-cuidador-015` (T2061); cierre GOV con `/oracle` (T2062), sin `test:gate` intermedio.

## 3. Decisiones de Neo tomadas hoy (adendas en claude/decisiones-neo-015-2026-11-29.md)
- Bloque C firmado (M1B: deuda `DEUDA-015-TIPI-AUTOCOMPLETE`; solicitudes conjuntas = comportamiento esperado; `DEUDA-015-PG-DAILY-CAP-ATOMIC`; `DEUDA-015-INVITED-ACCEPTED-ROW`).
- Bloque D firmado (PROD1B: el bloque «Qué puede hacer cada cuidador» solo para el titular; BAJA1A: «nivel» -> «acceso»; ACCESOOK).
- Bloque E: MQ1A (opt-in por rutina para medicación), MQ2A (alergias críticas no visibles en el enlace), MAG_OK (incorporar MAG-E-01..09).
- Regla de cierre de bloque: no se marca `[x]` sin firma de Neo; `test:gate` completo una sola vez al cierre de la feature.

## 4. Deudas y observaciones abiertas
- DEUDA-015-TIPI-EXPIRA (EDGE-015-059): presentación del vencimiento del Tipi; aceptar sigue vigente.
- DEUDA-015-TIPI-AUTOCOMPLETE: autocompletado del Tipi (008) sin política 015; se resuelve en feature 018.
- DEUDA-015-PG-DAILY-CAP-ATOMIC: tope diario no atómico en PostgreSQL; verificado en CI.
- DEUDA-015-INVITED-ACCEPTED-ROW: inferencia de aceptación en la lista saliente; residual aceptado.
- Residuales de Bloque C: B-1 (pendingInvitations), B-2 (422 con cupo).
- Bloque E, riesgos para la fase B de despliegue: R1 (CHECK de autoría con instancia sin marcador bloquea borrado de cuentas), R2 (migrate aplica la fase B antes de tiempo), R3 (backfill con escrituras de instancia antigua), R5 (token en logs; M-1 de /trinity), R6 (caché de /c/*), R7 (purga sobre revisión antigua).
- Heredadas: fallos e2e preexistentes (DEUDA-011-E2E-VISUAL-OBSOLETOS), flaky de carga en ops-http y maintenance-route.
- `.specify/feature.json` apunta a `specs/015-invitaciones-cuidador-qr-admin` (correcto).

## 5. Próximo paso exacto
- Neo: responder ENM-015-04 (`ENM04A` o equivalente) y, cuando quiera, firmar la adenda 0.4.0 de contratos.
- Morpheus (tras la firma): despachar `/architect` para aplicar la enmienda a los cuatro contratos y luego `/keymaker` con T2052..T2058 (dominio y contrato antes de HTTP/SPA), luego compuertas y `/oracle` del bloque.
- Antes de cualquier push: Neo.
