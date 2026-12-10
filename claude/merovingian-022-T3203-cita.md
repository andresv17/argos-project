# T3203 — Cita documental para INV-022-010 (Flash-Lite 3.1 en Vertex AI)

- Feature: 022 · Rama: `022-integracion-llm-ia-pulido` · Agente: `/merovingian` (solo lectura del repositorio)
- Fecha de consulta: **2026-12-07** (fechas de «Last updated» tomadas de las propias páginas)
- Fuentes: solo `docs.cloud.google.com` / `cloud.google.com` (documentación oficial). Sin fuentes de terceros.
- No se modificó `specs/`, `src/`, ni se hizo commit ni push.
- Método: búsqueda web (`WebSearch`) acotada a dominios oficiales, seguida de lectura directa de cada página (`WebFetch`). Cuando la extracción de una página fue parcial, se pidió de nuevo el fragmento exacto. Lo que no aparece en el texto leído se marca como **no confirmado**.

## 1. Afirmaciones confirmadas

### C1. No entrenamiento con datos del cliente (a)
- Texto literal: «Google won't use your data to train or fine-tune any AI/ML models without your prior permission or instruction.» Se aplica a todos los modelos gestionados de la plataforma, GA y pre-GA.
- Fuente: Gemini Enterprise Agent Platform and zero data retention — https://docs.cloud.google.com/vertex-ai/generative-ai/docs/vertex-ai-zero-data-retention — última actualización: 2026-12-07 UTC. Consultada 2026-12-07.
- Texto literal adicional (página de abuso, sección de modelos Google, Frontier y Advanced AI): «This data won't be used to train or fine-tune any AI/ML models.» Fuente: https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/abuse-monitoring — sin fecha de actualización visible. Consultada 2026-12-07.
- Matiz: la frase original incluye «sin su permiso previo o instrucción». No se puede afirmar «nunca» sin ese matiz.

### C2. Retención de registros de abuso para modelos Google (b), por clasificación
- Texto literal: «stored securely for up to 90 days in the same region or multi-region» (modelos Google no designados «Google Frontier Models» ni «Advanced AI»).
- Fuente: https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/abuse-monitoring — consultada 2026-12-07, sin fecha visible.
- **Atención:** la página no nombra a Gemini 3.1 Flash-Lite. Su encaje en esta categoría es **por exclusión** (no aparece entre los Frontier, que son Gemini 4 Neon/Carbon/Argon, ni entre los Advanced AI no Google). Se marca como inferencia por exclusión, pendiente de verificación explícita.

### C3. Exención de registro de prompts (b, desactivación)
- Texto literal: «customers with a Google Cloud Master Agreement are exempt from prompt logging for this abuse monitoring by default.»
- Fuente: https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/abuse-monitoring — consultada 2026-12-07.
- No se sabe si el proyecto de ARGOS tiene Master Agreement. No se afirma que la exención aplique a ARGOS.

### C4. Procesamiento y residencia en us-central1 (c)
- Texto literal: «requests to us-central1 are processed within the United States.» Los endpoints locales «ensure that ML processing remains entirely within the broader multi-regional or country jurisdiction».
- Texto literal: «Data stored at rest in the customer selected location remains at rest in that location.»
- Fuente: Data residency — https://docs.cloud.google.com/vertex-ai/generative-ai/docs/learn/data-residency — última actualización: 2026-12-07 UTC. Consultada 2026-12-07.
- Matiz: el endpoint global «may be processed in any Google Cloud location around the world» y «don't provide regional isolation or data residency guarantees». No usar global si se cita residencia.

### C5. Existencia del identificador `gemini-3.1-flash-lite` en us-central1 (d)
- Página de ubicaciones, sección «Google model endpoint locations», encabezado «United States», lista «Iowa (us-central1)»; la lista de modelos bajo ese encabezado incluye «Gemini 3.1 Flash-Lite (gemini-3.1-flash-lite)». Texto leído: «Gemini 3.1 Flash-Lite (gemini-3.1-flash-lite)» aparece explícitamente.
- Fuente: https://docs.cloud.google.com/gemini-enterprise-agent-platform/resources/locations — última actualización: 2026-12-07 UTC. Consultada 2026-12-07.
- Matiz: la extracción aplanó la tabla. La asociación región-modelo se leyó como lista bajo el encabezado de la región, no como celda de tabla. Ver contradicción en la sección 3.

### C6. Identificador y estado del modelo
- Model ID `gemini-3.1-flash-lite`; estado GA; fecha de publicación 7 de mayo de 2026 y retiro no antes del 7 de mayo de 2027 (según el resumen de búsqueda; **no verificado en la página directa**, ver sección 2).
- Fuente: https://docs.cloud.google.com/vertex-ai/generative-ai/docs/models/gemini/3-1-flash-lite — última actualización: 2026-12-07 UTC. Consultada 2026-12-07.
- Confirmado en la página directa: «Model ID: gemini-3.1-flash-lite»; «Supported regions — Model availability: Global: global; Multi-region: us, eu».

## 2. Afirmaciones no confirmadas

| Punto | Estado | Motivo |
|---|---|---|
| Retención de prompts y respuestas de **Gemini Google** (no Frontier) fuera del registro de abuso | No confirmado | La página ZDR dice «Not found: a standalone retention period for prompt logging for abuse monitoring on Google models». La cifra de 90 días viene de la página de abuso, no de la ZDR. |
| Si el registro de abuso de modelos Google se puede **desactivar** para un cliente sin Master Agreement | No confirmado | La página ZDR: «Not found: whether Google Cloud's own abuse-monitoring logging for Google models can be disabled.» |
| Ubicación de **caché implícita** en us-central1 | No confirmado | Página de residencia: «Caching location: Not found.» (Un resumen de búsqueda lo atribuía a la región; no se verificó en una página leída directamente, así que no se cita.) |
| Modelo en **us-central1** según la página del propio modelo | No confirmado / contradictorio | Ver sección 3. |
| Fecha de publicación 7 de mayo de 2026 y retiro 2027 | No verificado en página directa | Solo en resumen de búsqueda; la página del modelo leída no mostró esa fila. |
| Retención de endpoints `store=true` para Interactions API | No aplicable | Página ZDR: sin periodo para `store = true`. ARGOS usa `generateContent` (a confirmar con `/keymaker`). |
| Embeddings (D22-02) en us-central1 y bajo qué cobertura de IAM | No confirmado | Fuera del alcance de la página de Flash-Lite. La ubicación de embeddings aparece en la lista, pero no se verificó su residencia. |
| Permiso `roles/aiplatform.user` cubre el modelo | No confirmado | No se consultó la página de IAM en esta tarea. |
| Si el abuso se registra con revisión humana para Google models | No confirmado | Solo consta para Frontier con Master Agreement. |

## 3. Contradicción detectada (no resuelta)

- **Página del modelo** (`.../models/gemini/3-1-flash-lite`): «Supported regions: Model availability — Global: `global`; Multi-region: `us`, `eu`.» No menciona `us-central1`.
- **Página de ubicaciones** (`.../resources/locations`): lista `gemini-3.1-flash-lite` bajo «United States → Iowa (us-central1)».
- Lectura: el endpoint **multi-región `us`** es el que la página del modelo declara. La página de ubicaciones coloca el modelo en la región de Iowa. Ambas pueden ser compatibles (us-central1 dentro de la multirregión US), pero **ninguna dice explícitamente** que `gemini-3.1-flash-lite` sea servible en `us-central1` con endpoint regional. Por eso (d) queda como **parcial**.
- Acción sugerida: `/link` confirma con una llamada real de prueba (solo lectura, sin coste significativo) si `projects/…/locations/us-central1/publishers/google/models/gemini-3.1-flash-lite:generateContent` responde. Decisión de Neo si se requiere ese paso antes de cerrar INV-022-010.

## 4. Redacción propuesta para INV-022-010

Sustituye el texto «a confirmar» del spec solo en lo confirmado. No se modifica `specs/` en esta tarea. Propuesta para que Neo y `/architect` la integren:

> **INV-022-010** (proveedor): según la documentación oficial de Google Cloud consultada el 2026-12-07, Google no usa los datos del cliente para entrenar ni ajustar modelos de IA sin su permiso previo o instrucción previa (fuente: docs.cloud.google.com, «Gemini Enterprise Agent Platform and zero data retention»). Para los modelos Google, los prompts y las respuestas pueden registrarse para monitoreo de abuso y conservarse hasta 90 días en la misma región o multirregión del proyecto; los clientes con Google Cloud Master Agreement quedan exentos de ese registro por defecto (fuente: docs.cloud.google.com, «Abuse monitoring»). Las solicitudes a `us-central1` se procesan dentro de Estados Unidos y los datos en reposo permanecen en la ubicación elegida. **No se afirma** todavía: (i) que la ARGOS esté exenta del registro de abuso, (ii) que el registro pueda desactivarse para este proyecto, (iii) la ubicación de la caché implícita, y (iv) que `gemini-3.1-flash-lite` sea servible con endpoint regional en `us-central1` (la documentación del modelo lista la multirregión `us`; la de ubicaciones lo sitúa en Iowa). Estos puntos quedan a confirmar hasta la validación de `/link` y la decisión de Neo.

Notas de redacción:
- El verbo «usa» debe ir con la cláusula «sin permiso previo», tal como dice la fuente.
- La afirmación de los 90 días sí se puede citar, pero la clasificación del modelo es por exclusión. Mantener la nota «según la clasificación de la página de abuso» hasta que `/link` confirme la categoría.

## 5. Veredicto para T3203

- Estado: **parcial**. Confirmados: (a) no entrenamiento con cláusula de permiso; (b) retención de abuso de 90 días para modelos Google (clasificación por exclusión); (c) procesamiento en EE. UU. y residencia en reposo; (d) identificador listado en Iowa (us-central1) por la página de ubicaciones, con contradicción frente a la página del modelo.
- INV-022-010 permanece **«a confirmar»** en los puntos (b-desactivación), (caché) y (d-endpoint regional), y pasa a «confirmado con matices» en (a) y (c).
- No se marca `[x]` ni se cambia estado normativo. T3203 sigue en REVIEW para Neo.
