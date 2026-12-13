# Acta /oracle — Feature 022, Bloque I (Enmienda E1: T3434..T3443, T3448/T3449) — 2026-12-09

Veredicto: **CUMPLE** (0 CRIT, 0 ALTA, 0 MEDIA, 3 BAJA, 5 INFO). Validado en disco sobre árbol SIN COMMIT (HEAD e568fd2); solo lectura (único efecto: worktree temporal creado y eliminado). Sin test:gate.

## Gates etapa 1 (CLAUDE.md §7)
- `npx tsc --noEmit` rc 0 · `verify-oracles.sh` CUMPLE (1142 archivos, 0 débiles) · `verify-traceability.sh --feature 022` CUMPLE (123/123 IDs, pureza 0) · `compile-contracts.sh --feature 022` OK (`git diff --stat src/generated/api` vacío).
- vitest dirigido: 43 archivos tocados/nuevos del bloque (sin e2e Playwright) = 43 passed, 779 tests passed, 21 skipped (PG real sin `TEST_DATABASE_URL`).

## Cobertura por tarea
- T3434/T3435/T3436: `tests/integration/api/t3434-historial-asistente-022.spec.ts` (guardado solo tras respuesta/rechazo, EDGE-022-018, tope N, vencimiento D, aislamiento 404, contexto desde BD, borrado, pérdida de acceso por 5 causas, cuenta sin residuos, canario) + `src/infrastructure/persistence/{memory,sqlite,postgres}/*ai*repositories`, migraciones 0056/0060, `ai-assistant-use-cases.ts`, `ai-history-access.ts`, `ai-maintenance.ts`.
- T3437: `tests/unit/ai/t3437-parametros-historial-022.spec.ts` + catálogo admin.
- T3438/T3441: `tests/unit/presentation/t3441-consentimiento-unico-ui-022.spec.ts` + t3270/t3279/t3280/t877/t879/t949 ajustadas; `AiNoticePanel`, `AiConsentProfile`, `AiConsentBanner`, `ai-consent-view.ts`.
- T3439/T3440: `tests/integration/api/t3439-consentimiento-unico-022.spec.ts` (regla de efectividad, GET/POST/withdraw, 400 versión, alias, casilla en registro, EDGE-022-020).
- T3442: t3315 (vista) y t3439 (403 `ERR-SUG-AI-CONSENT-REQUIRED`).
- T3443: compile OK; contratos registrados en `scripts/compile-contracts.sh`.
- T3448/T3449 (borrado propio de sugerencias): t3439 (204, 404 uniforme, grupo sin autores, anulación de derivados) + `suggestions-use-cases.ts:307`; UI «Borrar» en t3315.
- T3450 (canario), T3452: en t3434; T3451: en t3439.
- tasks.md: solo T3431 pasó a `[x]` (firma de Neo previa); T3434..T3443 siguen `[ ]` (techo de agentes respetado).

## Puntos de la orden
2. Auditoría: `src/application/use-cases/ai-audit.ts` registra AI_CONSENT_WITHDRAWN, AI_HISTORY_DELETED, AI_SUGGESTION_DELETED y AI_ACCESS_LOST en `audit_log` (entity USER, id = HMAC de cuenta; detalle = conteos, causa, refs HMAC). Los 5 `recordAiAudit` pasan solo conteos/causa/HMAC; ninguno recibe pregunta, respuesta ni sugerencia. Canarios en t3434/t3439 (`audit_log` sin texto).
3. Historial: `ai_assistant_turns` solo en repos de persistencia y casos de uso de IA; grep de logger/console en use-cases de IA = 0; sin `localStorage/sessionStorage/indexedDB/cookie` ligado a asistente/consentimiento/sugerencias; `assistant-api.ts` `ask(petId, question)` NO envía `turns`; el servidor lo ignora (test). Ninguna ruta admin/exportación lee la tabla (inventario en t3434). Cliente carga historial vía `GET .../history`.
4. Contratos: `git diff -- specs/` solo toca ai-notice-retention.md, contracts/README.md, data-model.md, spec.md y tasks.md; los 4 YAML y amendments E1 son archivos NUEVOS cuya mtime (10:22-10:23) coincide con la aprobación del architect y no cambió después; compile-contracts.sh aplica parches sin editar APPROVED. Sin cambio de estado a APPROVED/LOCKED/COMPLETED por agentes en este bloque.
5. Migraciones: PG 0056 y SQLite 0060 aditivas (tabla nueva + ampliación del CHECK; SQLite reconstruye `ai_consents` copiando filas tal cual). Backfill solo `INSERT ... ON CONFLICT DO NOTHING` de AI/ai-1; sin DELETE/UPDATE de cuentas. No se toca andresv17.

## Hallazgos
- BAJA-1: ningún test afirma la identidad del evento de auditoría (va dentro del hash del estado); solo se prueba que existe fila y que no hay texto. Sugerencia: test unitario de `recordAiAudit` con espía del `next`. `tests/integration/api/t3434-historial-asistente-022.spec.ts:245`, `t3439...:253`.
- BAJA-2: `tests/security/t1525-registro-central-rutas-h7-011.security.spec.ts` (2 fallos: `POST /api/admin/suggestions/cleanup` ausente en el registro de roles) y `tests/security/t2536-matriz-rol-accion-018.security.spec.ts` (`/api/shared/:token/assistant` y `/assistant/status` -> 500 anónimo) FALLAN IGUAL EN HEAD (worktree temporal, ya eliminado): preexistentes, no del Bloque I. Requieren tarea propia (registro de roles en `admin-suggestions.routes.ts`; 500 en el asistente compartido, posible fuga de error: revisar con /trinity).
- BAJA-3: paridad PG real de 0056 no ejecutada (21 tests omitidos sin `TEST_DATABASE_URL`); la ejecución local sobre PG efímero queda para T3444/T3445.
- INFO-1 (deuda de procedimiento, no bloquea): las pruebas de T3434 y T3439 se escribieron DESPUÉS de la implementación (verdes de entrada), contra la regla rojo-primero; reconocido por keymaker.
- INFO-2: `tests/integration/contracts/t3111-compilador-021.spec.ts` falla porque `src/generated/v44/api/openapi-types.ts` y `errors/error-codes.ts` están modificados sin commit (assert git-status vacío). Se resuelve al commitear src/generated junto con el bloque; no verificable hasta entonces. Condición del commit: incluir `src/generated`.
- INFO-3: el backfill AI/ai-1 cubre TODAS las cuentas existentes (decisión de Neo, beta cerrada); `granted_at` = instante de migración. Condición jurídica J1..J5 (T3453) previa a producción.
- INFO-4: el asistente compartido (`shared-assistant-api.ts`) aún envía `turns` desde el cliente; es otro contrato (enlace veterinario), fuera del alcance de ai-assistant 0.4.0.
- INFO-5: el árbol incluye muchos archivos ajenos sin commit (claude/**, .claude/**, scripts/logos.py); separar al commitear.

## Pendiente (no de este veredicto)
T3444 gate de bloque, T3445 (/trinity, /rama, una ronda de /oracle), T3446 y T3453 (Neo), T3454 dry-run tras el bloque.
