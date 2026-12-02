# Acta de cierre Feature 017 — T2393 [GOV] (HEAD 82294f7, 2026-12-01)

**Autor:** /oracle (subagente, sonnet). **Veredicto: NO CUMPLE** (compuerta de cierre en rojo; sin correcciones aplicadas por este rol).
No se marcó `[x]`, no se escribió `APPROVED`/`LOCKED`, no hubo `git push`. Única corrida de la suite completa, autorizada por Neo.

## Salida real de cada gate
| Gate | Resultado |
|---|---|
| `SDD_STRICT_EVIDENCE=1 bash scripts/verify-traceability.sh --feature 017` | **FALLA (rc=1)**: IDs trazados 86/158, 72 líneas FAIL (sin `@implements` en src/ y/o sin título it/test en tests/, varias "solo en título de describe" o "solo fuera de @implements"). Pureza 0. Spec→tasks 1:1 112/112. Sin modo estricto: CUMPLE (evidencia informativa). Log completo: scratchpad `trz-strict.log`. |
| `npx tsc --noEmit` | 0 errores |
| `npm run test:gate` | **rc=1**. Cadena previa verde (compile-contracts 002/003/006, traza 002/003/006 CUMPLE, oráculos 885/0, tsc). Vitest: 3 archivos fallidos / 747 ok / 5 skip (755); **4 tests fallidos** / 11241 ok / 637 skip (11882); 550 s. |
| `bash scripts/verify-oracles.sh` | CUMPLE (885 archivos, 0 débiles) |
| `bash scripts/verify-ci-ready.sh` | LISTO PARA CI (4/4: semgrep 0, sin lecturas de claude/, sin modificados sin commit, sin Playwright sin guarda) |

## Fallos de test:gate, clasificados (sin corregir)
1. `tests/unit/t1404-marca-tipi-bloque-a-010.spec.ts:54` [REQ-TIP10-001]: aparece «Argos» visible en **`src/presentation/web/share-view.ts:62`** (`SHARE_INTRO`: "...información de Argos sin necesitar cuenta"). Origen: **src de 017**, commit c3e0897 (T2363, Bloque F). Regresión real de marca (REQ-TIP10-001, 010). Corrección: texto en src (p. ej. "de tu mascota"/marca vigente), no tocar el test.
2. `tests/integration/emergency-012/emergency-migration-012.spec.ts:131` [SC-012-127]: `applied.at(-1)` es `0049_scene_email_quota_usage.sql`, el test fija `0047_notifications_016.sql`. Origen: **migraciones de 017** (0048 T2413, 0049 T2421) sobre un test pinneado de 012 no actualizado. Clasificación: **test (pinneado, desactualizado por 017)**; el patrón de actualizar ese pin ya se aplicó en 015/016. Corrección: actualizar el pin/nota del test (no relajar el oráculo).
3. `tests/security/t1936-modo-cuidador-tipi-014.security.spec.ts` (2 tests, "VIEW_ONLY..." y "contraste: BASIC_LOG..."): `TypeError ... 'includes'` en **`src/presentation/web/components/HouseholdCarePanel.tsx:244`** (`props.selected.includes`). Origen: **src de 017** (T2383, 94876a3, prop obligatoria `selected`; el test de 014 renderiza `HouseholdCareView` sin ella, línea ~180). Clasificación: contrato de props de 017 vs test de 014 sin actualizar; o falta de default defensivo en src. Corrección: pasar `selected` en el test (o default `[]` en src), decisión de /keymaker.

Ningún fallo es preexistente ajeno a 017: los 3 los provoca un cambio de 017. Los "7 fallos preexistentes" de actas previas ya no aparecen (solo queda el pin 0047).

## Fallo de trazabilidad estricta (72 FAIL)
Muestra: EDGE-017-002/005/017/018/019/022..026, ERR-SCENE-* (5), INV-BUG17-003/005, NFR-017-001/002, REQ-ADM17-001..007, REQ-BUG17-001/002, SC-017-016,017,019..027, y otros hasta 72. Dos causas: (a) IDs citados en código pero fuera de la línea `@implements` (p. ej. `src/application/use-cases/scene-limits-runtime.ts:140-146`, `scene-limits-view.ts:88,149`, `scene-allowances-view.ts:4`, `scene-limits-use-cases.ts:125`); (b) IDs citados solo en título de `describe`, no de `it/test` (p. ej. t2442-bloque-i-parametros-017.spec.ts:29,165; t2445-techo-unico-confirmacion-017.spec.ts:42,70,121; t2314-error-generico-cliente-017.spec.ts:46; t2404...:203; t2312...:84; t2331...:137; t2314-error-5xx-logs...:91). Las actas previas reportaban "traza CUMPLE" en modo informativo; la tarea T2393 exige modo estricto, y ahí no cumple.

## Verificaciones adicionales
- T2390: `package.json` version `0.17.0` OK (visible en cabecera de test:gate).
- T2391: `terraform/scheduler.tf` `schedule = "*/15 * * * *"` (línea 11) en HEAD; sin apply; T2391 sigue `[ ]`. OK.
- T2390, T2391, T2392, T2393..T2396 siguen `[ ]`; `specs/017.../tasks.md` sin modificaciones en working tree (102 `[x]` previos, T2457 incluido, ninguno nuevo). `git status` muestra `specs/005-album-archivos-clinicos/tasks.md` modificado (1 línea, ajeno a este cierre; no tocado por oracle).
- deuda-017-pulido.md / hallazgos de mifune: deuda post-cierre, no bloqueante (no evaluados como fallo).
- /link T2392: APTO CON CONDICIONES (C1 apply tras deploy verde, C2 versión del secreto `argos-scene-quota-hmac-secret`, C3 plan TF); C4 y C5 CUMPLE por keymaker.

## Pendientes humanos / siguientes pasos
1. **Antes de T2394**: /keymaker corrige los 3 fallos de test:gate y la traza estricta (CRIT/ALTA para cierre: gate rojo); /oracle revalida corto (CLAUDE.md §7.3, hay fallo de código) y **requiere nueva corrida de `npm run test:gate`: autorización de Neo** (solo se autorizó una).
2. T2394 (Neo): abrir PR (Closes #119..#128, cambio de scheduler.tf incluido). No debe abrirse con gate rojo.
3. T2395 (Neo): aprobar `terraform apply` en `produccion` tras merge y deploy verde (C1..C3 de /link).
4. T2396 (Neo): checklist, `[x]`/COMPLETED, firma `APPROVED`/`LOCKED`.
