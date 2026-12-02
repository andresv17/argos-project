# Acta Oracle — Feature 013, Bloque A (#83, T1810..T1816), commit ef5dc8f — 2026-11-28
Solo lectura. VEREDICTO: CUMPLE CON RESERVAS (0 críticos, 0 altas; 1 media, 2 bajas, 3 info).

## Verificaciones
1. Q13-01 B: `src/domain/legal/legal-documents.ts` sin imports y solo metadatos/versión (:1-39). Todo el texto en `src/presentation/web/content/legal/{terms,privacy}-content.ts`. Dominio NO importa presentación (único import de dominio: `adult-declaration.ts:12` -> `../legal/legal-documents.ts`). Presentación importa dominio en 3 sitios: LegalContent.tsx:7 (import type), TermsPage.tsx:7, PrivacyPolicyPage.tsx:7. OK.
2. Test de arquitectura (`tests/unit/presentation/presentation-architecture.spec.ts`, +2 líneas): excepción por igualdad exacta `target === 'domain/legal/legal-documents.ts'`, con comentario que cita Q13-01 y a Neo. Acotada (un archivo, no el prefijo `domain/`), coincide con plan.md:14 (Neo resolvió que presentación puede importar de dominio). Alternativa más mínima: ninguna real (las páginas necesitan el valor en runtime; un re-export en presentación seguiría importando el mismo archivo). Debilita INV-ARCH-004 lo mínimo. Reserva (BAJA-1): nada impide que `legal-documents.ts` gane imports mañana; sugerencia opcional, afirmar en el mismo test que el archivo no tiene imports.
3. INV-LEG13-002: ejecuté en worktree de d899e2d (código previo) un spec que renderiza TermsPage/PrivacyPolicyPage viejas y compara byte a byte con `tests/fixtures/legal-013/{terms,privacy}-baseline.html`: PASA (1/1). Es decir, la fixture es genuinamente la salida previa, y la prueba T1810 (nuevo código == fixture) pasa en el gate. Texto sin cambios, incluso `<ol>` y orden. Resultado: texto idéntico.
4. Versión: `adult-declaration.ts:15` `ADULT_NOTICE_VERSION = LEGAL_DOCUMENTS.terms.version`. EMERGENCY_NOTICE_VERSION (feature-012-limits.ts:138, emergency-texts.ts:7), SCENE_* (notice.ts), NOTICE_VERSION (scene-notice.ts:16) intactos. Diff sin cambios en package.json, package-lock.json, src/generated. 0 `dangerouslySetInnerHTML` en src.
5. `bash scripts/verify-traceability.sh --feature 013`: rc=0 (spec->tasks 33/33; trazados 12/40 informativo; pureza 0 violaciones).
6. `npx tsc --noEmit` rc=0. `bash scripts/verify-oracles.sh` rc=0 (712 archivos, 0 débiles).
7. Timeouts:
   - Aislados en árbol principal (ef5dc8f): server-composition-sqlite 3939 ms (límite 5000), t1238 28/28 -> PASAN.
   - Aislados en base d899e2d (worktree, mismo equipo/carga): 4091 ms y 28/28 -> PASAN igual. Sin diferencia atribuible al bloque.
   - Corrida completa `vitest run --coverage --maxWorkers=1`: rc=0, 613 files passed / 3 skipped, 8787 tests passed / 492 skipped, 634 s, umbrales de cobertura cumplidos (rc=0), ningún umbral tocado. server-composition-sqlite 1114 ms con 1 worker.
   - Conclusión: los 2 timeouts son sensibilidad a carga (paralelismo), previos e independientes del bloque; sin regresión. No ejecuté `npm run test:gate` literal (usa pool por defecto); ejecuté sus pasos finales equivalentes con 1 worker; compile-contracts/verify 002/003/006 no se re-ejecutaron.

## Hallazgos
- MEDIA-1 `server-composition-sqlite.spec.ts` (T428): 3.9-4.1 s aislado frente a timeout 5000 ms: margen ~1 s, fuente de flakiness del gate bajo carga (ya conocida de 012). No es del bloque. Recomendación: Neo/Morpheus decidan subir el timeout de ESE test o correr el gate de cierre con 1 worker (ídem t1238 uniformidad de latencia). No se bajó ningún umbral.
- BAJA-1 ver punto 2 (sin guard de pureza del archivo de dominio).
- BAJA-2 commit ef5dc8f lleva trailer "Co-Authored-By: Claude Haiku 5.5" distinto del reminder vigente (Sonnet 5.5); cosmético.
- INFO-1 T1810 "pruebas rojas": prueba y código en el mismo commit, no hay evidencia de rojo previo; la fixture se validó contra la base (arriba), lo que cubre el riesgo real.
- INFO-2 tasks.md T1810..T1816 siguen `[ ]` (techo del agente REVIEW; marcar es de Neo). T1816 requiere `/morpheus` ejecutar gh-project-sync.
- INFO-3 Advertencias React de `key` aparecían en la render de la base; no afectan.
- INFO-4 T1826 (hogar->Tipi) correctamente fuera del bloque; placeholders y 0.1.0 conservados (Q13-03).
