# Acta /oracle — T3386 (etapa 1) Bloque G, asistente del veterinario por enlace (#28)
Fecha 2026-12-08. Commits 5d8e545 (T3382/T3383/T3384) y 6b3ec08 (T3385). Solo lectura. HEAD 6b3ec08 con cambios SIN commitear en `shared-assistant-use-cases.ts` y `asistente-veterinario-022.spec.ts` (M-1, B-1, B-2 de /trinity).

## Veredicto: CUMPLE CON ESCALADA (1 MEDIA de proceso; 0 CRIT/ALTA)

## Gates (ejecutados por oracle)
- `npx tsc --noEmit`: rc 0 sin salida.
- vitest dirigido (filtros vet, shared, t3382..t3385, parametros-ai-022, promo-catalog-015, t1307): 7 archivos, 112 pass, 0 fallos (incluye asistente-veterinario-022 con 18, t3385 UI con 8, seguridad enlace-veterinario-005 con 20). Corre sobre el árbol de trabajo (con los cambios sin commitear).
- `verify-oracles.sh`: 1128 archivos, 0 débiles, CUMPLE.
- `verify-traceability.sh --feature 022`: CUMPLE (62/113 trazados informativo, pureza 0).
- `npm run verify:notice`: rc 0, sin marcadores PENDIENTE.
- No se ejecutó `test:gate`.

## Verificación en disco
- Contratos: `ai-assistant-0.3.0.openapi.yaml` status APPROVED, registrado en `compile-contracts.sh:158` (FILES línea 2056); generados v44 con ERR-VET-QUOTA-EXCEEDED. `admin-ai-vet-parameters.openapi.yaml` APPROVED, referencia sin compilar (opción c de Neo) y el catálogo del código lo implementa a mano.
- Rutas: `shared.routes.ts` registra POST `/:token/assistant` y GET `/:token/assistant/status` (sin cookie ni CSRF; `sendProblem` añade `resetsAt` sin `scope` y `Retry-After` hasta el reinicio).
- Orden del POST (`shared-assistant-use-cases.ts`): límite IP (l.109) -> forma 422 (111-119) -> interruptor 404 (126) -> cuota por hash de token e IP (130-140, antes de resolver) -> resolución 005 con autoridad vigente en cada pregunta (143-152) -> guardia local -> tope global/USD (503) -> proveedor (200/503). Coincide con (b) del contrato.
- Cuota 10/día por defecto y `ai.vet.enabled` defecto false: `ai-parameters.ts` (`AI_VET_DAILY_QUOTA_DEFAULT`, `vetEnabled`), catálogo `admin-parameter-catalog.ts` (AI_VET_SPECS). Independiente de `ai.owner.enabled` (prueba l.56 del spec de integración).
- Sin consentimiento anónimo: `SharedAssistant.tsx` muestra el aviso siempre, sin botón de aceptar; 404 al status oculta la sección (l.130, `shared-assistant-api.ts:48`).
- /admin: `VetParametersPanel.tsx`, `vet-parameters-view.ts`, `ParametersPanel.tsx` (ancla, tarjeta, exclusión de «Otros»).
- Oráculos de conteo: 24 claves en `promo-catalog-015.spec.ts:19`, `t1307...:62`, `parameters-api.ts:8` consistentes con `ADMIN_PARAMETER_KEYS`.

## Hallazgos
| ID | Sev | Archivo:línea | Hallazgo |
|----|-----|---------------|----------|
| H-G1 | MEDIA | `src/application/use-cases/shared-assistant-use-cases.ts:131-139,154-167,172,191-195,199` y `tests/integration/vet-assistant/asistente-veterinario-022.spec.ts:199-230` | Los fixes M-1 (tope de rechazos 3x), B-1 (costo facturado con salida inválida) y B-2 (guardia local cuenta como rechazo) están en el árbol de trabajo pero NO en 5d8e545 ni 6b3ec08. Lo auditado no es lo commiteado; un checkout limpio no los tiene. Acción: commitear antes de T3387. |
| H-G2 | BAJA | `admin-ai-vet-parameters.openapi.yaml:18,50-52` y `.amendment.md:3` | El enum documenta 21 claves ("19 a 21", "6+9+4+2") pero el código y los oráculos tienen 24 (faltan las 3 de 015: absence, stats_threshold, promo_sources). Deriva documental heredada; no compilado, sin efecto en runtime. |
| H-G3 | BAJA | `shared-assistant-use-cases.ts:131-132` | El tope de rechazos (3x cuota por token e IP) y su 429 no están descritos en el contrato 0.3.0 (solo el reintegro). Comportamiento derivado de /trinity; conviene reflejarlo en una nota de contrato. Por IP puede afectar NAT compartida (ya aceptado PN-11). |
| H-G4 | BAJA | `SharedAssistant.tsx:18-22,133` y `shared-assistant-api.ts:63` | Textos de error son PROPUESTA sin aprobar (lo declara el comentario). Además todo 429 del POST (incluido ERR-SHARE-RATE-LIMITED de 005) se muestra como «consultas de hoy agotadas». |
| H-G5 | INFO | `shared-assistant-use-cases.ts:130-140` | Cuota consumida también para tokens inexistentes (por diseño, REQ-VET22-005): cada token falso crea hasta 10 filas `ai_usage` por IP/día; acotado por IP y purga a 35 días. |
| H-G6 | INFO | `shared-assistant-use-cases.ts:199` | Un rechazo del modelo devuelve cuota propia pero la unidad global queda consumida (igual que el asistente del dueño). |
| H-G7 | INFO | `SharedPage.tsx:52-63` | Fragmento `<>` sin sangrar (formato). |

## Límites de la verificación
- Driver real (Vertex) NO verificado: todo con `fake`; el flujo de costo con driver real y tope USD solo se probó con dobles.
- Paridad PG del Bloque G NO se ejecutó (suites PG omitidas); contadores `ai_usage` con claves `vet:*` y longitud de `subject_key` (64) sin probar contra Postgres.
- No se marcó [x] ni se modificó código.

## REVALIDACION CORTA sobre 4421255 (HEAD) — VEREDICTO FINAL: CUMPLE
- H-G1 CERRADO: `git status src tests` limpio; el código que audité (M-1/B-1/B-2) es exactamente el de 4421255.
- M-1: `shared-assistant-use-cases.ts:131-133` comprueba el tope de rechazos (`refusalCapFor`, claves `vet:t`/`vet:i` kind REFUSAL) ANTES de `consume`; excedido = 429 sin gastar cuota ni llamar al proveedor.
- Rechazo devuelve la unidad: `refuse()` (l.161-167) hace `release` token e IP y suma REFUSAL; usado en guardia local (B-2, l.172) y rechazo del modelo (l.199).
- B-1: l.193 suma `addCost('VET')` con salida inválida ya facturada antes de liberar y lanzar 503.
- Gates sobre HEAD: tsc rc 0; vitest dirigido 7 archivos/112 pass (incluye tests/integration/vet-assistant); verify-oracles CUMPLE; verify-traceability 022 CUMPLE; verify:notice ok. Sin test:gate, sin [x], sin cambios de código.
- Quedan abiertos solo H-G2..H-G4 (BAJA) y H-G5..H-G7 (INFO); sin 2da ronda. PG sin ejecutar; driver real no verificado.
