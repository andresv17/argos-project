# T2384 [LOCAL] verificacion local Bloque H (2026-12-01)

Gates etapa 1: tsc 0; vitest dirigido 14 archivos 368 pass/0 fail (t2381 parser+presentacion, care-*, t1656, t1931, t2041, t2058); oraculos 878/0 debiles; traza 017 CUMPLE.

Recorrido quickstart §H en Chromium 320/1024/1280 (puertos 3846/5846, sin PHONE_HMAC_KEY, ARGOS_PUBLIC_BASE_URL=https://argos.example.test), con el spec tests/e2e/pulido-017/t2385-bloque-h-historial-filtro.spec.ts y E2E_EVIDENCE_DIR.
- scrollWidth <= clientWidth en todos los estados (medidas-h-*.json).
- Casillas (fila), «Ver todas», boton del historial, «Ver tomas», «Mostrar mas tomas», «Reintentar»: todos >= 48 x 48 (min alto 48).
- ?mascotas= con replace (history.length no crece), recarga restaura, id ajeno descartado, desmarcar la ultima restablece todas y anuncia, un solo role=status.
- Historial colapsado por defecto; rutina «Desactivada» con sus 2 tomas; horario 23:58 sin registro no es toma.
- HALLAZGO (src): fechas de la tarjeta de rutina desactivada salen crudas: «Del 30/11/2026 al 01T22:03:08.019Z/12/2026», «Desactivada el 01T22:03:08.019Z/12/2026» (effectiveTo es un instante ISO; formatCivilDate espera YYYY-MM-DD). src/presentation/web/care-history.ts:50 (statusDate) y :65 (endDate), impresas por HistoryCard en components/HouseholdCarePanel.tsx (lineas 150-151). No corregido.
