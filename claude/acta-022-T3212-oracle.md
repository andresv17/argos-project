# Acta /oracle — T3212 (022, Bloque A, #157, REQ-BUG22-002) — 2026-12-07
Base: HEAD 04de021. Auditoría de disco, sin confiar en el informe del keymaker.

## Veredicto: CUMPLE CON ESCALADA

## Verificaciones
1. profile-api.ts / ProfilePanel.tsx: FAILED = {status:number|null, cause:string}. Causas fijas en código (NETWORK, SERVER_ERROR, HTTP_ERROR, NOT_FOUND_PROBLEM, BODY_INVALID, ETAG_INVALID); no se propaga cuerpo, correo, nombre ni URL. Panel muestra `PROFILE_LOAD_FAILED (CAUSA status)`; texto base intacto y sin diagnóstico cuando es null. CUMPLE (diagnóstico no sensible).
2. t3140 línea 103: toEqual({kind:'FAILED'}) -> toMatchObject({kind:'FAILED', cause:'ETAG_INVALID'}). Necesario (la forma del resultado cambió) y más fuerte (exige causa). Es 1 línea; ninguna otra aserción tocada. JUSTIFICADO.
3. t3211: 18 pruebas; oráculos fuertes: status exacto (500/503/null/404/200), regex de causa estable, JSON.stringify sin PII (correo, nombre, 'boom', '<html>'), 5 causas distintas entre sí. verify-oracles: 0 débiles. Límite: no puede reproducir causa de servidor (T3210).
4. Diff 04de021 solo toca 2 src de presentación, 1 test, 2 bitácoras. Sin contracts/, sin servidor, sin specs. CUMPLE.
5. Gates etapa 1 (literal): tsc --noEmit: sin salida, OK. vitest: "Test Files 2 passed (2) / Tests 27 passed (27)". verify-oracles: "Archivos analizados: 1069; oráculos débiles: 0 / Resultado: CUMPLE". verify-traceability --feature 022: "IDs trazados: 12/106 ... Violaciones de pureza: 0 / Resultado: CUMPLE". test:gate NO ejecutado.

## Hallazgos
- MEDIA (escalada): T3212 dice "Corregir la causa raíz" y REQ-BUG22-002 "carga siempre". T3210 no identificó causa raíz; el commit solo añade diagnóstico visible, no corrige carga. El criterio de REQ-BUG22-002 no queda demostrado; no debe marcarse resuelta #157. Decisión de Morpheus/Neo: aceptar T3212 como "instrumentación" (REVIEW) y dejar REQ-BUG22-001/002 abiertos a la lectura de Neon/prod, o reabrir.
- MEDIA: tests/unit/presentation/t3211-perfil-admin-diagnostico-022.spec.ts está UNTRACKED (no entró en 04de021). El commit queda sin su prueba de respaldo; debe versionarse.
- BAJA: el diagnóstico en pantalla expone código y status HTTP (no sensible, deliberado); validar con Sati/Neo que es aceptable en UI de admin.
- BAJA/INFO (disciplina): claude/log-keymaker.md y claude/registro-proceso-argos.md entraron al commit con líneas de otros roles (morpheus, architect, mouse, rama, link, etc.). No revertido.
- INFO: trailer Co-Authored-By del commit dice "Claude Haiku 5.5" aunque keymaker es sonnet.
- INFO: tasks.md T3211/T3212 siguen [ ] (techo del agente REVIEW; morpheus decide).
