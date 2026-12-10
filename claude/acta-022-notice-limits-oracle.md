# Acta /oracle — Feature 022, ai-consent 0.2.0: N (historyMaxTurns) y D (historyRetentionDays) — 2026-12-09

Veredicto: **CUMPLE** (0 CRIT, 0 ALTA, 0 MEDIA, 1 BAJA, 3 INFO). Revalidación corta sobre árbol SIN COMMIT (base d64f02d); solo lectura; sin test:gate.

## Gates etapa 1 (CLAUDE.md §7)
- `npx tsc --noEmit` rc 0. `verify-oracles.sh` CUMPLE (1143 archivos, 0 débiles). `verify-traceability.sh --feature 022` CUMPLE (pureza 0). `compile-contracts.sh --feature 022` OK; `git diff --stat src/generated/api` vacío.
- vitest dirigido (t3455, t3439, t3441, t3434 + tests/integration/contracts): 27 archivos pasan, 688 tests pass, 1 falla = t3111 (ver INFO-1).

## Puntos de la orden
1. Contrato: `ai-consent-0.2.0.openapi.yaml` (nuevo, APPROVED, firma de Neo 2026-12-09); `AiConsent` requiere los dos campos (1..50 def 10; 1..365 def 30), `additionalProperties:false`. `git status specs` solo toca README.md y la enmienda (DRAFT->APPROVED, propio de este cambio); 0.1.0 y ningún otro APPROVED modificado.
2. `viewOf` llama `readAiParameters(r)` y devuelve ambos campos siempre; `grant`, `withdraw` y `get` usan `viewOf`; t3455 cubre funciones apagadas y tras retiro (10/30) y cambio a 7/45 y 50/365.
3. `AI_PATH` en `ai-assistant.routes.ts` cubre `/api/ai-consent` y `/withdraw` en el hook `onSend` (no-store, no-referrer, nosniff); t3455 y t3439 afirman `cache-control: no-store` en GET, POST y withdraw.
4. Cliente: `parse` exige enteros en rango, si faltan/fuera de rango -> `ERR-INTERNAL-UNEXPECTED`; llama `setAiNoticeLimits`. La casilla del alta (`AiConsentField`) no usa el cliente ni lee nada sin sesión; test afirma que no muestra "mensajes o" (10/30 por defecto).
5. `compile-contracts.sh`: 0.2.0 sustituye a 0.1.0 en ambas listas de la feature 022; operationIds duplicados solo entre los archivos 0.1.0/0.2.0, y 0.1.0 no se compila; compile rc OK; `openapi-types.ts` +10 líneas (solo los dos campos).
6. Pruebas: t3455 nuevo (3 en integración + 3 de cliente/vista en t3441); t3439 y t3441 solo ajustan fixtures al contrato aprobado (+historyMaxTurns 10, +historyRetentionDays 30). Rojo previo: no re-ejecutado en d64f02d; inferido porque HEAD no emite los campos (el cliente nuevo y el assert de t3439 no pueden pasar sin el cambio); keymaker reporta 6 fallos previos.
7. Seguridad: N y D son parámetros globales de admin, sin dato de usuario/mascota; solo se sirven en rutas con sesión (`requireSession`); no hay lectura pública nueva.

## Hallazgos
- BAJA-1: comentario en `ai-assistant.routes.ts:41` aún dice `ai-consent` 0.1.0 (documental).
- INFO-1: `t3111-compilador-021` falla solo porque `src/generated/v44/api/openapi-types.ts` está modificado sin commit (igual que en el acta del Bloque I); se resuelve al commitear src/generated.
- INFO-2: rojo previo no reproducido en worktree (ver punto 6).
- INFO-3: el árbol contiene archivos ajenos sin commit (claude/**, .claude/**, scripts/logos.py); separar al commitear. Tareas no marcadas `[x]`.
