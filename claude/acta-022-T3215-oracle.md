# Acta Oracle — T3215 (022, Bloque A, #157) — 2026-12-07
HEAD auditado: b7f35bb (060604b, 04de021). Veredicto: **CUMPLE CON ESCALADA** (0 CRIT/ALTA; 1 MEDIA de producto: REQ-BUG22-001/002 abiertos).

## Evidencia en disco
1. REQ-BUG22-002 (diagnóstico): `profile-api.ts` FAILED = `{status:number|null, cause}` con causas fijas en mayúsculas (NOT_FOUND_PROBLEM, SERVER_ERROR, HTTP_ERROR, NETWORK, ETAG_INVALID, BODY_INVALID); no reenvía texto/cuerpo del servidor. `ProfilePanel.tsx` línea 136: `PROFILE_LOAD_FAILED` intacto + ` (causa status)` solo si hay diagnóstico; texto base en `profile-panel-view.ts:106` sin cambios. Contrato admin-profile 0.2.0 y servidor sin tocar (diff src: solo 2 archivos de presentación).
2. Pruebas: t3211 y t3213 en `git ls-files` (tracked; el MEDIA de T3212 sobre t3211 untracked queda SUBSANADO por 060604b). Oráculos fuertes: `toBe` exactos de status/cause, regex `^[A-Z][A-Z0-9_]{2,40}$`, anti-PII sobre JSON.stringify, 5 causas distintas (Set=5), estados READY/LOADING/ERROR exactos, contadores de SESSION_LOST. verify-oracles: 0 débiles.
3. H-LINK-T3214-01 (sin suite PG del perfil): **hueco aceptable, anotado; no exigible.** tasks.md T3214 dice "declarar paridad PG omitida si no hay TEST_DATABASE_URL" (admite omisión) y T3215 solo exige los cuatro gates de etapa 1 (CLAUDE.md §7: PG no es gate de bloque). T3210..T3213 no piden suite PG nueva; el cambio es solo de presentación (cliente), sin tocar repositorio/SQL; la capa PG de `admin_profiles` está cubierta por la lectura de T3210 y las suites PG existentes (t3158/t3131/t1264, 48/48 por /link). Condición: anotar en el informe de cierre y que la comprobación real de PG sea la lectura de Neon/prod. Recomendación de /link (crear suite PG antes de cerrar #157) queda como BAJA/backlog, no bloquea T3215.
4. Causa raíz NO declarada: `diag-022-T3210` §4 "No identificada con las pruebas locales"; H1..H4 descartadas solo localmente; §5 condiciona T3216 a lectura de solo lectura en producción. Acta T3212 mantiene REQ-BUG22-001/002 abiertos (instrumentación, no corrección). Nota: el acta T3212 deja la decisión a Morpheus/Neo; la "decisión Neo 1" no está transcrita literalmente en ninguna acta revisada — Morpheus debe registrarla en disco.
5. Gates etapa 1 (literal, ejecutados ahora): `tsc --noEmit` exit 0; vitest t3211+t3213+t3140+t3143 = 4 files / 70 tests passed; verify-oracles "oráculos débiles: 0 / CUMPLE"; verify-traceability --feature 022 "pureza 0 / CUMPLE". test:gate y Docker NO ejecutados.
6. tasks.md: T3210..T3217 todas `[ ]` (T3213, T3214 incluidas). src/tests/specs sin cambios por esta auditoría.

## Hallazgos
- MEDIA (escalada, Neo/producto): REQ-BUG22-001 y REQ-BUG22-002 no demostrados; #157 no está resuelto. Requiere autorización de Neo para lectura solo-lectura en Neon/Cloud Run (T3210 §5) y, según resultado, T3216 (/link).
- BAJA: hueco PG del perfil propio (H-LINK-T3214-01), anotado.
- BAJA: el diagnóstico en pantalla muestra causa+status HTTP (no sensible, deliberado); validar con Neo/Sati en T3217.
- INFO: gate T3214 listó 5 archivos vitest (124 tests) vs 4 literales aquí (70); ambos verdes. t3140 sigue vigente.
