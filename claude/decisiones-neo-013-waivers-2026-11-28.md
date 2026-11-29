# Decisiones Neo — waivers de cierre de la Feature 013 (2026-11-28)

- **SC-013-006 (cero regresiones en `npm run test:gate`):** WAIVER explícito Nivel 2. Es el propio gate; no se crea prueba ficticia. Evidencia: `vitest --no-file-parallelism` completo en verde (619 archivos, 8852 tests) y `verify-ci-ready.sh` en LISTO PARA CI, sobre HEAD beee87c. Modo estricto queda en 39/40 con este único faltante aceptado.
- **REQ-TIP13-004:** cubierto por tests/unit/t1843-claves-household-013.spec.ts (commit beee87c).
- **Residuales fuera de 013 (deuda):** DEUDA-011-ADMIN-HEADER-ZOOM200 y DEUDA-011-ADMIN-E2E-429-CUOTA (archivos en claude/).
- **Trailer de 6cc11e9:** «Claude Sonnet 5.5» en lugar de «Haiku 5.5». No se reescribe historial (decisión Neo).
- **Spec temporal de Playwright T1834:** retirado del árbol (tests/e2e/tmp-t1834); copia en el scratchpad de sesión.
