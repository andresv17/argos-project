# Implementation Plan: Integración LLM e IA y pulido (Feature 022)

**Estado**: `APPROVED`
**Aprobación**: Aprobado por Neo (Nivel 2) el 2026-12-07 — firma de T3207
**Referencias**: **Spec**: `spec.md` · **Tasks**: `tasks.md` · **Input**: `claude/inbox-feature-022.md` (versión REVISADA por Neo)

## Resumen técnico
Tres familias de trabajo, ordenadas por riesgo y valor:
1. **Correcciones y pulido (A, B, C, D)**: cliente y servidor existentes, **0 contratos nuevos**, 0 dependencias. A es un hotfix P0 que puede desplegarse solo. D es amplio pero mecánico: fuente única `terms.ts` + reemplazo + actualización de aserciones.
2. **IA del dueño (E)**: puerto `AiAssistantPort` en `application`, adaptador Vertex por REST (sin SDK, D22-01 A) y adaptador falso para CI; caso de uso que autoriza, arma el `ClinicalSummary` acotado, aplica guardia de dominio y cuotas, y llama al puerto. Interruptor y cupos como parámetros de catálogo (precedente `scene.enabled`). Sin persistencia de conversaciones; solo contadores (`ai_usage`). Ubicación (D22-05 ajustado por Neo, 2026-12-07): ficha de la mascota **y** Manada junto a «Escena», con selector de una mascota por consulta; es solo capa de UI (reutiliza `POST /api/pets/:petId/assistant`, misma cuota por usuario, mismo presupuesto de tokens por consulta, sin persistir la selección). Contexto conjunto multi-mascota: descartado por Neo (NO, 2026-12-07).
3. **Sugerencias (F) y veterinario (G)**: F1 núcleo sin IA (tablas propias, cupos derivados, operador aleatorio del lado del servidor, bandeja en `/admin`, zona pública), F2 clasificación IA reutilizando el puerto de E (*embedding* + una llamada JSON), G (veterinario por enlace con token, #28) fue **reactivado por Neo (2026-12-07)** y forma parte del plan de 022: se ejecuta después de E y F (reutiliza el núcleo de E; contrato `ai-assistant` 0.2.0 aditivo).

## Constitution Check
- Capas (INV-ARCH): reglas de cuota, guardia de dominio, armado de *prompt* y derivación de cupos viven en `domain`/`application` (puros y testeables); Vertex es un adaptador en `infrastructure/adapters`; las rutas solo orquestan.
- SDD: contratos 022 nacen `DRAFT` (T3261, T3300, T3380) y solo Neo los pasa a `APPROVED`; `specs/001..021/contracts/**` y `src/generated/**` intocables (`/keymaker` compila `--feature 022` hacia `src/generated/v44/` solo tras las firmas).
- Nivel 2: **0 dependencias nuevas** en la recomendación; `@google/genai`, `pgvector` y cualquier otra requieren autorización de Neo.
- Cero Dead UI; sin `api = create*Api()` por defecto en *props*; puertos aislados; sin `pkill`; barridos con `bash -c`.
- Límites en memoria ×2 (S-3, 015/016): cuotas de IA y de sugerencias **en base de datos**, no en memoria; los limitadores por ráfaga en memoria se documentan como ×2.
- Privacidad: INV-022-001..009 (retención y borrado D22-14, proveedor único Vertex `us-central1`, consentimiento versionado D22-16, NFR-022-006); revisión `/trinity` y `/rama` antes de codificar E y F2.

## Decisiones de arquitectura (AD-22-NN)
- **AD-22-01 A es hotfix aislado**: T3210 diagnostica antes de tocar; la corrección entra con prueba roja reproduciendo la causa raíz; sin cambios de contrato.
- **AD-22-02 Foto en dos pasos (B)**: crear mascota y luego `PUT` de avatar con la API existente. No se amplía el `POST` de creación (evita contrato nuevo y mantiene un único camino de saneo). El fallo del segundo paso no revierte el primero (REQ-FOT22-004).
- **AD-22-03 Términos (D)**: `src/presentation/web/terms.ts` y `src/presentation/admin/terms.ts` exportan frases completas (`HOUSEHOLD_TERM.singular/plural`, `.capitalized`) y una prueba de paridad; el barrido de regresión usa una lista blanca de marca. El servidor tiene su propia constante para textos generados.
- **AD-22-04 RAG sin vectores (E)**: el `ClinicalSummary` acotado entra en el *prompt* (D22-03 A). Acotado = ventana de meses y tope de caracteres (valores en `domain/ai/prompt-limits.ts`), con marca de truncado. El nombre de la mascota se sustituye por «la mascota» salvo decisión contraria de Neo en D22-08.
- **AD-22-05 Rechazo de dominio**: instrucción de sistema + salida estructurada `{answer, refused}` validada con esquema; la guardia local (longitud, caracteres de control, patrones de inyección conocidos) corre antes de llamar al proveedor y no consume cuota si rechaza.
- **AD-22-06 Clasificación síncrona con presupuesto (F2)**: Cloud Run puede estrangular la CPU tras responder, por lo que el trabajo «después de responder» no es fiable. La clasificación se hace dentro de la petición con presupuesto de 6 s y solo con consentimiento vigente (D22-16); si falla, la sugerencia queda `classification_status = UNCLASSIFIED`, categoría `Otro`, en grupo propio, **sin barrido ni reintento automático** (H-03): el administrador la clasifica a mano en `/admin`. El usuario ve su personaje de presentación de inmediato; la categoría se muestra sutilmente solo si llegó a tiempo. La escritura del resultado es condicionada a que la sugerencia y su grupo sigan existiendo.
- **AD-22-07 Cupos derivados**: cupo diario = conteo de sugerencias del día civil Bogotá; cupo de pendientes = conteo por grupo efectivo en `Pending Review` (consulta con seguimiento de `merged_into`); sin contadores que desincronizar. Escritura bajo transacción con bloqueo por usuario para EDGE-022-006.
- **AD-22-08 Similitud (F2)**: *embedding* como arreglo numérico y coseno en Node sobre grupos **abiertos** (no `Done`/`Declined`) con tope (p. ej. 500 más recientes); sin extensión de BD (D22-02 A).
- **AD-22-09 Operador aleatorio del lado del servidor**: la elección y el mensaje salen en la respuesta; el cliente no decide. Fotos servidas por rutas con `nosniff` y `Cache-Control` privado como los demás medios.
- **AD-22-10 Parámetros nuevos** en `admin-parameter-catalog.ts`: `ai.owner.enabled`, `ai.owner.daily_quota`, `ai.global_daily_cap` (inicial 150/día), `ai.monthly_usd_cap`, `ai.usd_alert_threshold`, `ai.model` (inicial Flash-Lite 3.1), `ai.embedding_model`, `ai.max_output_tokens`, `suggestions.enabled`, `suggestions.daily_limit`, `suggestions.pending_cap`, `suggestions.header_text`. Los oráculos de conteo de catálogo (`t1258`, `t1269`, `t1307`) se actualizan en la misma tarea (lección de 015).
- **AD-22-11 Estados y prioridades como catálogos cerrados**: enumeraciones en `domain`, tomadas del contrato `suggestions` (`Pending Review`, `Duplicate / Grouped`, `Planned`, `In Progress`, `Done`, `Declined`; `P0..P3`; 5 categorías); máquina de transiciones simple (sin máquina de estados formal salvo que Neo la pida).
- **AD-22-12 Un gate por bloque**: cada bloque con código cierra con una tarea que reúne prueba local y compuertas de etapa 1; `test:gate` solo en el cierre.
- **AD-22-13 Retención y borrado (D22-14)**: la retención de sugerencias (12 meses) es la constante `SUGGESTION_RETENTION_MONTHS` en `domain`, no un parámetro de `/admin`; el borrado es único (cascada con la cuenta, sin desvinculación) y un grupo sin autores se borra con su *embedding* y título; `ai_consents` con FK `ON DELETE CASCADE` y `ai_usage` del OWNER con borrado explícito; la matriz por tabla vive en `data-model.md` (T3281).
- **AD-22-14 Proveedor único y consentimiento (D22-14/15/16)**: datos de usuario solo por Vertex AI en `us-central1`; prohibido el adaptador a Gemini API; consentimiento versionado por propósito (`ASSISTANT`, `SUGGESTIONS`); revisión jurídica previa a T3275 (no bloquea el driver `fake`).

## Migraciones (aditivas, ver `data-model.md`)
PG `0052_ai_usage.sql`, `0053_suggestions.sql`; SQLite `0056_ai_usage.sql`, `0057_suggestions.sql`. Sin cambios en tablas existentes. Verificación de numeración libre al implementar (T3268).

## Costos (FinOps)
Topes decididos por Neo (2026-12-07): **150 consultas/día globales** del asistente y **tope en USD con alerta y corte** (T3268) sobre el costo de asistente, sugerencias (F2) y, a futuro, veterinario; costo máximo inicial US$ 5/mes. Sin otras cifras inventadas: el costo del asistente es proporcional a *tokens* de entrada (resumen acotado + pregunta) y salida (≤ `ai.max_output_tokens`); la protección es el tope por usuario, el tope global diario (150), el tope USD con corte y el modelo económico (Flash-Lite 3.1). T3203 (`/merovingian`) entrega la estimación con precios vigentes; T3275 la presenta a Neo antes de activar el driver real. F2 añade una llamada de *embedding* y una de generación por sugerencia, limitadas por 2/día/usuario.

## Riesgos y mitigaciones
| Riesgo | Mitigación |
|---|---|
| Causa de #157 no reproducible en local (depende del entorno publicado) | T3210 compara contra el esquema real del entorno y registra evidencia; si exige acceso a producción, escala a Neo con `/link` |
| Fuga de datos personales al modelo | INV-022-001; el puerto recibe tipos que no pueden contener identificadores; prueba con espía sobre la carga útil (T3272) |
| Inyección de instrucciones / IDOR | AD-22-05, `404` uniforme, corpus de ataques (T3272); `/trinity` T3273 |
| Agotar el tope global (DoS de costo) | Cupo por usuario + límite por IP + tope global diario (150) + tope USD con alerta y corte; interruptor. **Riesgo residual aceptado por Neo (H-04)**: sin reserva mínima por usuario ni límite por alta reciente; cuentas desechables podrían agotar el tope del día (degradación, sin gasto extra) |
| Proveedor caído o lento | INV-022-006, presupuestos y tiempos agotados; sin reintento automático (H-03): el administrador clasifica a mano |
| D (#151) toca ~85 archivos y 128 pruebas | Inventario clasificado (T3240), lotes, prueba de barrido con lista blanca, gate por lote |
| Alcance de #34 + #27 + #28 excede una feature | Cortes D22-07; G (#28) reactivado por Neo (se ejecuta tras E y F; diferirlo es solo contingencia); F2 diferible sin romper lo entregado |
| Transferencia internacional de datos a `us-central1` | Revisión jurídica (D22-15) como condición previa de T3275; mientras tanto driver `fake`; aviso de proveedor versionado (T3281) |
| Texto libre de usuarios (sugerencias) en `/admin` y zona pública | Render como texto (sin HTML), título público curado obligatorio (INV-022-003), revisión `/trinity` |
| Paridad PG omitida sin `TEST_DATABASE_URL` | No cuenta como verde local; se declara en cada gate con persistencia |

## Estrategia de pruebas
- Unit/vitest dirigido por bloque (dominio puro: cuotas, cupos, guardia, armado de *prompt*, derivación de grupo efectivo, `terms`).
- Integración con SQLite y adaptador falso de IA; Playwright dirigido en puertos aislados (`E2E_API_PORT`, `E2E_WEB_PORT`) para chat, sugerencias y copy.
- `verify-oracles` y `verify-traceability --feature 022` en cada gate; cierre estricto (`SDD_STRICT_EVIDENCE=1`) en el cierre.
- `npm run test:gate` una sola vez (T3402).
