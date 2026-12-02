# Oracle 015 Bloque A (T2013 + T2014) — cierre, HEAD ff5ab98 — 2026-11-29
Veredicto: CUMPLE CON RESERVAS (0 CRIT / 0 ALTA / 0 MEDIA / 2 BAJA). Bloque A puede pasar a REVIEW (T2015 seraph y T2017 GOV pendientes aparte).

Gates etapa 1: tsc rc=0; vitest dirigido 6 archivos / 56 tests verdes; e2e sesion chromium 8/8 (320/1024/1280 para (a) y (b), (c) y reinicio vigente una vez); verify-oracles rc=0 (735 archivos, 0 débiles); verify-traceability --feature 015 rc=0.

1. T2013-F: App.tsx:31,44-45 Guard añade state {reason:'expired'} solo si redirect==='/login' && notice==='expired'. session.tsx:80 expone notice sin filtro; único otro consumidor AppShell.tsx:121 compara ==='identity-changed' estricto, sin cambio. LoginPage (AuthPages.tsx:96) captura reason una vez al montar. Prueba t2013f asserta nav.to, state exacto, role="status" y texto literal; fallaría sin el fix (state sería null). No se ejecutó la mutación en disco (no se editan src/).
2. T2014: (a) espera respuesta /auth/me=401, URL, heading, role=status ausente, texto ausente, sin scroll; (b) aviso exactamente 1 con role=status, foco en h2, tras reload sin aviso; (c) goBack sin datos ni botón Cerrar sesión. Aserciones fuertes. Locale es-CO y timezone en playwright.config.ts:34-35. Sin listeners nuevos.
3. Contrato: REQ-SES15-001..004, INV-SES15-001..003, EDGE-015-001/042/043/044 cubiertos por T2011 (unit), T2012, T2013-F, T2014 y INV-SES15-003 por b18ad8f; T2015 (seraph) pendiente para INV-SES15-001/EDGE-043/044 residual.
4. INV-AUTH2-002: sin pageshow/visibilitychange/focus; setTimeout y addEventListener existentes (idle-notice, browser-scheduler autorizado, use-debounced-value, pagehide, afterprint) no tocados en este bloque.

Hallazgos:
- BAJA-1 tests/e2e/sesion/sesion-determinista-015.spec.ts:89: (c) corre solo en el viewport por defecto; tasks pide 320/1024/1280 para (a)/(b) únicamente, informativo.
- BAJA-2 tests/unit/presentation/t2013f-aviso-expired-015.spec.ts: usa Navigate simulado; la integración real Guard->LoginPage la cubre el e2e (b). Sin acción.
