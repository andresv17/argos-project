# Acta /oracle 022 — retiro del consentimiento (1cef774), M-2 (51075b0) y control de build (222c05b)
Fecha 2026-12-07 · HEAD 222c05b · Sin edicion de src/tests/specs · Sin commit.

## Gates (etapa 1, literales)
- `npx tsc --noEmit`: rc 0.
- vitest (t3270, t3281, t3271 api, tests/unit/ai): 7 archivos / 80 pruebas verdes.
- `verify-oracles.sh`: 0 debiles (1101 archivos). `verify-traceability.sh --feature 022`: CUMPLE (pureza 0).
- `node scripts/verify-notice-markers.mjs`: rc 1 (H-08); `--module sin-marcador.mjs`: rc 0; modulo inexistente: rc 2 (falla cerrado).
- PG real NO corrio (sin TEST_DATABASE_URL): el DELETE de PG se verifica solo por lectura de SQL y paridad estatica.
- T3270..T3281: siguen [ ] salvo T3278 [x] previo (ningun commit auditado toca tasks.md).

## 1. Retiro (ai-assistant 0.2.0, opcion B) — CUMPLE
- 200 con forma AssistantConsent {ASSISTANT, version VIGENTE, false, null}, tambien con la funcion apagada (el caso de uso NO lee ai.owner.enabled; solo requireAi = 404 si no hay deps.ai, ruta inexistente por diseno). 401 sin sesion, 403 CSRF, 422 forma/extra/largo (7 pruebas). Sin 400 por version. Idempotente; re-aceptar crea grantedAt nuevo. Aislamiento por usuario probado (Andres no toca Maria). Cache-Control no-store via AI_PATH ampliada.
- SQL: `DELETE FROM ai_consents WHERE user_id=? AND purpose=?` en memoria/SQLite/PG; no toca ai_usage ni otros propositos ni otros usuarios (prueba de paridad t3268 lo verifica en memoria/SQLite). Sin persistencia de texto; sin migracion nueva.
- BAJA-1: no hay prueba explicita de que una sesion /api/admin reciba 401 en el retiro (mismo guard requireSession que 0.1.0; la matriz lo exige). BAJA-2: 0.2.0 sin compilar a src/generated (v45); la ruta no se valida contra el contrato compilado (`contract:false` en las pruebas); ya anotado por /keymaker.

## 2. M-2 — CUMPLE en el encendido; MEDIA-1 evasion posterior
- Con driver real, `ai.owner.enabled=true` exige model, cap USD y ambas tarifas > 0 (422 sin escribir); con fake se permite; apagar siempre. Unica ruta de escritura de parametros ai.* es PUT /parameters/:key (UpdateAdminParameterUseCase); scene-limits escribe solo claves de escena. No hay PUT batch de ai.*.
- **MEDIA-1**: la regla solo se evalua AL ENCENDER. Despues se puede bajar `ai.cost_*` a 0 (catalogo permite min 0) y el tope USD vuelve a ser ineficaz (costMicros = 0); `usdAllows` en ejecucion solo falla cerrado si cap es null, no con tarifas 0 (M-1 del acta E-servidor sigue vivo por esa via). Tambien: `enabled=true` guardado con driver fake y luego despliegue con driver real salta la regla. Remedio propuesto (no aplicado): en driver real, tratar tarifas 0 como "no configuradas" en usdAllows/readAiParameters (falla cerrado) o rechazar bajar tarifas/modelo/cap a vacio/0 mientras enabled=true. Debe cerrarse en T3275 (activacion real) antes de encender; hoy el driver real esta apagado (latente).

## 3. Control de build
(a) `npm run build` = `npm run verify:notice && ...`: rc 1 hoy (H-08). Verificado por ejecucion del script (no se corrio vite build).
(b) Tests/vitest/vite dev/test:gate: no invocan el script (prueba de cableado: scripts test y test:gate no contienen verify:notice); el plugin tiene `apply:'build'` + `mode==='production'`. vite.config importa assistant-view.ts (sin imports; seguro de cargar). Verde en vitest, que carga vite.config.
(c) Dockerfile linea 15 corre `vite build` sin --mode => mode production => el plugin lanza en `config()`: cubierto por lectura (no ejecutado, por restriccion). El workflow deploy-argos.yml hace `docker build` en build-push; falla ahi, antes de migrate (no toca la base).
(d) e2e CSP/WCAG con `--mode e2e`: en Vite, NODE_ENV para `build` sigue siendo production y minify/CSP no dependen de `mode`; no hay `import.meta.env.MODE` en src ni .env.e2e (unico uso: DEV en household-photo-thumb). La salida es equivalente; la CSP la pone el servidor, no el bundle. Cobertura de la prueba de produccion: INTACTA. BAJA-3: sin embargo ningun test ejecuta el build `production` real con gate (no hay forma de probar el plugin sin romper); riesgo aceptado, cubierto por rc del script + lectura. BAJA-4: etiqueta @implements REQ-IAD22-013/INV-022-007 del gate esta mal mapeada (013 = selector de Manada; 007 = salida del LLM no confiable); corresponde a INV-022-010 / REQ-IAD22-006 (H-08).

## 4. Riesgo operativo — ALTA (escalada a Neo)
deploy-argos.yml (push a main) -> `docker build` -> `vite build` en production: queda BLOQUEADO mientras H-08 siga abierto. La rama 022 mezcla Bloques A..D (pulido, Manada, sin relacion con IA) con E, de modo que NADA de 022 puede desplegarse hasta cerrar H-08 (o separar el aviso). Solo consta en log-keymaker y registro; NO esta en ai-notice-retention.md, tasks.md ni log-link. Debe quedar explicito para Neo y /link.

## Veredicto: CUMPLE CON ESCALADA
Sin CRIT. ALTA-1 (operativa, decision de Neo). MEDIA-1 (tarifas 0 tras encender). BAJA 1-4.
