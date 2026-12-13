# Veredicto /oracle — T3618 pasos 3 y 7 (7e043a8, bd44fb0, 80a788e) — 2026-12-10

Veredicto: FAIL (revalidación corta) — 0 CRIT, 0 ALTA, 1 MEDIA, 1 BAJA, 3 INFO. Sin [x], sin push, sin logos.json.

## Gates etapa 1
- npx tsc --noEmit: exit 0.
- vitest dirigido (tests/unit solo): t3618-textos-periodo-ayudas-023 (10), t3618-h2-escena-claves-023 (4), t1208-cuota-global-sin-llamada-escena-009 (8) = 22/22. Los 2 specs de tests/integration de 7e043a8 NO se corrieron (orden de Neo).
- verify-oracles.sh: CUMPLE (0 oráculos débiles). verify-traceability.sh --feature 023: CUMPLE (pureza 0).

## Verificado contra contrato (git show + lectura)
1. ERR-AI-QUOTA-EXCEEDED por ventana (USER y GLOBAL, DAY/WEEK/MONTH): literales idénticos a error-catalog 0.2.4. GLOBAL mensual pasa window 'MONTH'. DAY idéntico a 0.2.3.
2. Ayuda ai.owner.period_quota_max: literal idéntico a admin-parameters 1.15.2 (f). Ayudas (c1)-(c6) describen lo que el contrato dice (globales no se reinician por persona; personales sí; scene.usd_alert_threshold solo avisa y no bloquea).
3. assistant-view.ts: palabra W / fecha R / rótulos / panel agotado / nota de rechazo / «Tope del mes» con MONTH coinciden con ai-assistant 0.5.2 (f)-(g). No queda «hoy/mañana» fuera de period=DAY (el resto de coincidencias son comentarios y la constante DAY GLOBAL_CAP_NOTICE). Ninguna ayuda ni texto de estos commits trae cifras de costo.
4. Regla de costo: estos 3 commits no tocan scene-cost.ts ni ANNEX_A (7e043a8 solo agrega prefijos/ventana en scene-limits.ts y provider-parameters.ts). El 39000/67000 viene de 8cb0b56 (fuera de objeto). Dato para Neo: el Anexo A oficial da 45000/75000; la decisión es de Neo y no se toma aquí.
5. GET /assistant/status con quota.period y monthlyResetsAt: la ruta devuelve el objeto del use case sin esquema de respuesta ni serializador (ai-assistant.routes.ts:45), así que los campos pasan; tsc 0 porque el use case castea `as AssistantStatus`. El cliente (assistant-api.ts) los lee de forma tolerante (opcionales; ausente = DAY y deriva mes de resetsAt), compatible hacia atrás. src/generated/v45 sigue en 0.5.1 y no declara los campos: ver INFO-1.
6. bd44fb0: solo CLAUDE.md §7 (texto), entorno-y-lecciones y vite.config.ts (maxForks 2 fuera de CI). Sin hallazgos.

## Hallazgos
- MEDIA-1 (7e043a8, ai-assistant-use-cases.ts:145): `globalCapReached` = solo `globalUsed >= globalQuotaMax` (global por período). ai-assistant 0.5.2 lo define como «tope global de la ventana vigente O el global mensual (ai.global_monthly_quota_max)». Con el tope mensual agotado el estado no avisa, la pantalla muestra disponibilidad normal y la persona descubre el bloqueo con un 429 (ese texto sí es correcto: MONTH). Además, si se corrige para incluir el mensual, el aviso `globalCapNotice(period)` diría «hoy/mañana» (DAY) o la semana, pero el reinicio es el día 1: el contrato (f) pide W = ventana que bloqueó y 0.5.2 no expone qué ventana bloqueó. Requiere decisión del architect (campo aditivo p. ej. globalCapWindow o resetsAt del global) y luego código; keymaker no debe inferirlo.
- BAJA-1: el aviso de tope global usa siempre `quota.period` como ventana; correcto solo mientras MEDIA-1 no se corrija (ver arriba).
- INFO-1: src/generated sigue en ai-assistant 0.5.1 / error-catalog 0.2.3 / admin 1.15.1 (compile-contracts.sh no incluye 0.5.2, 0.2.4, 1.15.2). Por diseño documentado en el catálogo (el selector por ventana lo aplica el use case); recomendable compilar antes del cierre para que el tipo declare period y monthlyResetsAt y se retire el parche local de AssistantStatusData.
- INFO-2: las plantillas por ventana viven duplicadas en el use case (literales) y en el JSON; no hay prueba que las compare con el JSON del contrato.
- INFO-3: costo 39000/67000 vs Anexo A oficial 45000/75000 pendiente de Neo.

No se repite ronda por BAJA/INFO. MEDIA-1 exige revalidación corta tras el cambio.
