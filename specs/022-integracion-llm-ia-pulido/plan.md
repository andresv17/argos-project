# Implementation Plan: Integración LLM e IA y pulido (Feature 022)

**Estado**: `DRAFT` (no `APPROVED` hasta la firma de Neo, Nivel 2, T3207) · **Spec**: `spec.md` · **Tasks**: `tasks.md` · **Input**: `claude/inbox-feature-022.md` (versión REVISADA por Neo)

## Resumen técnico
Tres familias de trabajo, ordenadas por riesgo y valor:
1. **Correcciones y pulido (A, B, C, D)**: cliente y servidor existentes, **0 contratos nuevos**, 0 dependencias. A es un hotfix P0 que puede desplegarse solo. D es amplio pero mecánico: fuente única `terms.ts` + reemplazo + actualización de aserciones.
2. **IA del dueño (E)**: puerto `AiAssistantPort` en `application`, adaptador Vertex por REST (sin SDK, D22-01 A) y adaptador falso para CI; caso de uso que autoriza, arma el `ClinicalSummary` acotado, aplica guardia de dominio y cuotas, y llama al puerto. Interruptor y cupos como parámetros de catálogo (precedente `scene.enabled`). Sin persistencia de conversaciones; solo contadores (`ai_usage`). Ubicación (D22-05 ajustado por Neo, 2026-12-07): ficha de la mascota **y** Manada junto a «Escena», con selector de una mascota por consulta; es solo capa de UI (reutiliza `POST /api/pets/:petId/assistant`, misma cuota por usuario, mismo presupuesto de tokens por consulta, sin persistir la selección). Contexto conjunto multi-mascota: opción pendiente de Neo, fuera del plan.
3. **Sugerencias (F) y veterinario (G)**: F1 núcleo sin IA (tablas propias, cupos derivados, operador aleatorio del lado del servidor, bandeja en `/admin`, zona pública), F2 clasificación IA reutilizando el puerto de E (*embedding* + una llamada JSON), G extiende E al enlace con token.

## Constitution Check
- Capas (INV-ARCH): reglas de cuota, guardia de dominio, armado de *prompt* y derivación de cupos viven en `domain`/`application` (puros y testeables); Vertex es un adaptador en `infrastructure/adapters`; las rutas solo orquestan.
- SDD: contratos 022 nacen `DRAFT` (T3261, T3300, T3380) y solo Neo los pasa a `APPROVED`; `specs/001..021/contracts/**` y `src/generated/**` intocables (`/keymaker` compila `--feature 022` hacia `src/generated/v44/` solo tras las firmas).
- Nivel 2: **0 dependencias nuevas** en la recomendación; `@google/genai`, `pgvector` y cualquier otra requieren autorización de Neo.
- Cero Dead UI; sin `api = create*Api()` por defecto en *props*; puertos aislados; sin `pkill`; barridos con `bash -c`.
- Límites en memoria ×2 (S-3, 015/016): cuotas de IA y de sugerencias **en base de datos**, no en memoria; los limitadores por ráfaga en memoria se documentan como ×2.
- Privacidad: INV-022-001..004; revisión `/trinity` y `/rama` antes de codificar E y F2.

## Decisiones de arquitectura (AD-22-NN)
- **AD-22-01 A es hotfix aislado**: T3210 diagnostica antes de tocar; la corrección entra con prueba roja reproduciendo la causa raíz; sin cambios de contrato.
- **AD-22-02 Foto en dos pasos (B)**: crear mascota y luego `PUT` de avatar con la API existente. No se amplía el `POST` de creación (evita contrato nuevo y mantiene un único camino de saneo). El fallo del segundo paso no revierte el primero (REQ-FOT22-004).
- **AD-22-03 Términos (D)**: `src/presentation/web/terms.ts` y `src/presentation/admin/terms.ts` exportan frases completas (`HOUSEHOLD_TERM.singular/plural`, `.capitalized`) y una prueba de paridad; el barrido de regresión usa una lista blanca de marca. El servidor tiene su propia constante para textos generados.
- **AD-22-04 RAG sin vectores (E)**: el `ClinicalSummary` acotado entra en el *prompt* (D22-03 A). Acotado = ventana de meses y tope de caracteres (valores en `domain/ai/prompt-limits.ts`), con marca de truncado. El nombre de la mascota se sustituye por «la mascota» salvo decisión contraria de Neo en D22-08.
- **AD-22-05 Rechazo de dominio**: instrucción de sistema + salida estructurada `{answer, refused}` validada con esquema; la guardia local (longitud, caracteres de control, patrones de inyección conocidos) corre antes de llamar al proveedor y no consume cuota si rechaza.
- **AD-22-06 Clasificación síncrona con presupuesto (F2)**: Cloud Run puede estrangular la CPU tras responder, por lo que el trabajo «después de responder» no es fiable. La clasificación se hace dentro de la petición con presupuesto de 6 s; si falla, la sugerencia queda `classification_status = PENDING`, categoría `Otro`, y un barrido de mantenimiento (patrón 016) la reintenta con tope de intentos. El usuario ve su operador de inmediato; la categoría se muestra sutilmente solo si llegó a tiempo.
- **AD-22-07 Cupos derivados**: cupo diario = conteo de sugerencias del día civil Bogotá; cupo de pendientes = conteo por grupo efectivo en `Pending Review` (consulta con seguimiento de `merged_into`); sin contadores que desincronizar. Escritura bajo transacción con bloqueo por usuario para EDGE-022-006.
- **AD-22-08 Similitud (F2)**: *embedding* como arreglo numérico y coseno en Node sobre grupos **abiertos** (no `Done`/`Declined`) con tope (p. ej. 500 más recientes); sin extensión de BD (D22-02 A).
- **AD-22-09 Operador aleatorio del lado del servidor**: la elección y el mensaje salen en la respuesta; el cliente no decide. Fotos servidas por rutas con `nosniff` y `Cache-Control` privado como los demás medios.
- **AD-22-10 Parámetros nuevos** en `admin-parameter-catalog.ts`: `ai.owner.enabled`, `ai.vet.enabled`, `ai.owner.daily_quota`, `ai.vet.daily_quota`, `ai.global_daily_cap`, `ai.model`, `ai.embedding_model`, `ai.max_output_tokens`, `suggestions.enabled`, `suggestions.daily_limit`, `suggestions.pending_cap`, `suggestions.header_text`. Los oráculos de conteo de catálogo (`t1258`, `t1269`, `t1307`) se actualizan en la misma tarea (lección de 015).
- **AD-22-11 Estados y prioridades como catálogos cerrados**: enumeraciones en `domain`, tomadas del contrato `suggestions` (`Pending Review`, `Duplicate / Grouped`, `Planned`, `In Progress`, `Done`, `Declined`; `P0..P3`; 5 categorías); máquina de transiciones simple (sin máquina de estados formal salvo que Neo la pida).
- **AD-22-12 Un gate por bloque**: cada bloque con código cierra con una tarea que reúne prueba local y compuertas de etapa 1; `test:gate` solo en el cierre.

## Migraciones (aditivas, ver `data-model.md`)
PG `0052_ai_usage.sql`, `0053_suggestions.sql`; SQLite `0056_ai_usage.sql`, `0057_suggestions.sql`. Sin cambios en tablas existentes. Verificación de numeración libre al implementar (T3268).

## Costos (FinOps)
Sin cifras inventadas: el costo del asistente es proporcional a *tokens* de entrada (resumen acotado + pregunta) y salida (≤ `ai.max_output_tokens`); la protección es el tope por usuario, el tope global diario y el modelo económico. T3203 (`/merovingian`) entrega la estimación con precios vigentes; T3275 la presenta a Neo antes de activar el driver real. F2 añade una llamada de *embedding* y una de generación por sugerencia, limitadas por 2/día/usuario.

## Riesgos y mitigaciones
| Riesgo | Mitigación |
|---|---|
| Causa de #157 no reproducible en local (depende del entorno publicado) | T3210 compara contra el esquema real del entorno y registra evidencia; si exige acceso a producción, escala a Neo con `/link` |
| Fuga de datos personales al modelo | INV-022-001; el puerto recibe tipos que no pueden contener identificadores; prueba con espía sobre la carga útil (T3272) |
| Inyección de instrucciones / IDOR | AD-22-05, `404` uniforme, corpus de ataques (T3272); `/trinity` T3273 |
| Agotar el tope global (DoS de costo) | Cupo por usuario + por IP/token + tope global; mensaje diferenciado; interruptor |
| Proveedor caído o lento | INV-022-006, presupuestos y tiempos agotados, barrido de reintento |
| D (#151) toca ~85 archivos y 128 pruebas | Inventario clasificado (T3240), lotes, prueba de barrido con lista blanca, gate por lote |
| Alcance de #34 + #27 + #28 excede una feature | Cortes D22-07; F2 y G diferibles sin romper lo entregado |
| Texto libre de usuarios (sugerencias) en `/admin` y zona pública | Render como texto (sin HTML), título público curado obligatorio (INV-022-003), revisión `/trinity` |
| Paridad PG omitida sin `TEST_DATABASE_URL` | No cuenta como verde local; se declara en cada gate con persistencia |

## Estrategia de pruebas
- Unit/vitest dirigido por bloque (dominio puro: cuotas, cupos, guardia, armado de *prompt*, derivación de grupo efectivo, `terms`).
- Integración con SQLite y adaptador falso de IA; Playwright dirigido en puertos aislados (`E2E_API_PORT`, `E2E_WEB_PORT`) para chat, sugerencias y copy.
- `verify-oracles` y `verify-traceability --feature 022` en cada gate; cierre estricto (`SDD_STRICT_EVIDENCE=1`) en el cierre.
- `npm run test:gate` una sola vez (T3402).
