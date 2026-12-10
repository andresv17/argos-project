# /merovingian · T3203 · Feature 022 · Dependencias y estimación de costo

- Fecha: 2026-12-07 · Rama: `022-integracion-llm-ia-pulido` · Modo: solo lectura (sin cambios en `src/`, contratos, `tasks.md` ni commit)
- Estado: **Validation Required** (la estimación depende de supuestos marcados abajo; la decisión de modelo y de tope es de Neo, D22-10 y D22-11)

## 1. Fuentes consultadas

| Fuente | Fecha de consulta | Uso |
|---|---|---|
| https://cloud.google.com/vertex-ai/generative-ai/pricing | 2026-12-07 | Precios Gemini (Standard y Flex/Batch) y embeddings. Leído con WebFetch (resumen de modelo sobre la página); la página no muestra fecha de vigencia. |
| https://cloud.google.com/gemini-enterprise-agent-platform/generative-ai/pricing | 2026-12-07 | Intento de lectura: la extracción devolvió solo el título; no se usó como fuente de cifras. |
| https://docs.cloud.google.com/vertex-ai/docs/general/access-control | 2026-12-07 | Contenido de `roles/aiplatform.user`. Sin fecha visible. |
| Búsqueda web (fuentes de terceros) | 2026-12-07 | Solo orientativa; no se usó ninguna cifra de terceros. Algunos terceros citan permisos (`aiplatform.models.predict`, `roles/aiplatform.user.generativeAI.invoke`) que no encontré en fuente oficial. |
| `terraform/iam.tf` (líneas 190-198) | 2026-12-07 | `google_project_iam_member.run_aiplatform_user` con `roles/aiplatform.user` para `argos-run` (excepción documentada de la enmienda 006). |
| `terraform/variables.tf` | 2026-12-07 | `region` por defecto `us-central1`. |
| `specs/022-.../spec.md` (D22-01..D22-10, REQ-IAD22-004/008/011, EDGE-022-010) y `research.md` (R-22-03) | 2026-12-07 | Decisiones y cuotas. |

Nota de búsqueda: el archivo `src/**/provider-parameters.ts` **no existe** en el repositorio. Las listas cerradas de modelo y región de escena están en `src/application/use-cases/scene-limits-use-cases.ts` (precios por modelo `gemini-2.5-flash-image` y `gemini-3.1-flash-image`) y en `src/infrastructure/config/app-config.ts` (patrón `GEMINI_MODEL_PATTERN`). Ninguna sirve para texto ni embeddings (T3267 debe crear la lista propia).

## 2. Confirmaciones

### 2.1 Región
- **No confirmada para el modelo de texto.** `us-central1` es la región por defecto de Terraform (`variables.tf`), pero no he verificado en la tabla de ubicaciones de Vertex que el modelo candidato esté disponible ahí. Acción: `/link` o Neo verifican la disponibilidad en la página de ubicaciones de modelos antes de T3275.
- Dato de precio relevante: la tabla oficial distingue **Global** y **Non-global**. Non-global (p. ej. `us-central1`) cuesta aprox. **10 % más** en todas las filas (p. ej. Flash-Lite 3.1: $0.25 vs $0.275 por millón de tokens de entrada). Usar el endpoint global es más barato, pero cambia la región efectiva y debe declararse en la lista cerrada.

### 2.2 Modelo económico y precios (USD por 1M tokens, nivel Standard, ≤200K tokens de entrada, según la página oficial leída el 2026-12-07)

| Modelo (familia) | Entrada global | Entrada non-global | Salida global | Salida non-global | Nota |
|---|---|---|---|---|---|
| Gemini 3.1 Flash-Lite | $0.25 | $0.275 | $1.50 | $1.65 | Más barato de la tabla para texto; entrada de audio más cara (no aplica) |
| Gemini 3.5 Flash-Lite | $0.30 | $0.33 | $2.50 | $2.75 | |
| Gemini 3.8 Flash (promo) | $0.75 | $0.825 | $3.75 | $4.125 | Tarifa introductoria **hasta el 2026-12-31**; desde 2027-01-01 se duplica ($1.50 / $7.50 global) |
| Gemini 3.5 Flash | $1.50 | $1.65 | $9.00 | $9.90 | |

- Embeddings (página oficial): Gemini Embedding **$0.00015 por 1 000 tokens** en línea (≈ $0.15/M), salida sin cargo. Embeddings no Gemini: $0.000025 por 1 000 caracteres.
- Precio de caché de lectura: disponible en la tabla, pero no se modela (el resumen clínico se envía completo en cada consulta; ver supuestos).
- **Confirmado:** la tabla oficial tiene precios vigentes para la familia Flash-Lite y Flash. **No confirmado:** que el modelo elegido por Neo esté habilitado en la región de producción (ver 2.1) y que no haya retiro programado (la página no muestra avisos de retiro para estas familias, pero no es una garantía contractual).
- Recomendación sobre el identificador: **no se fija aquí**. Neo lo decide en D22-10 con esta tabla.

### 2.3 Permisos (`roles/aiplatform.user` y embeddings)
- **Confirmado (documentación oficial de control de acceso):** `roles/aiplatform.user` incluye `aiplatform.endpoints.predict` (y otras acciones de endpoints y modelos, sin `setIamPolicy`). La llamada de predicción de texto y la de embeddings son predicciones sobre endpoints de modelo, así que el rol **cubre la llamada de texto**.
- **No confirmado (específico de embeddings):** la página oficial no nombra permisos específicos de embeddings; no encontré una página oficial que lo diga de forma explícita para embeddings. Tampoco la confirmo como "suficiente" sin una prueba real.
- **Riesgo de alcance:** el rol es de **proyecto** y amplio: cubre todos los endpoints del proyecto (escena incluida). Esto ya está documentado como excepción en `terraform/iam.tf`. No se cambia en 022, pero debe ser parte del acta de Neo (T3275).
- **Acción de verificación barata (`/link`, sin apply):** llamada de prueba desde la cuenta `argos-run` al modelo de embeddings y al de texto con `testIamPermissions` o una predicción de prueba en un entorno no productivo.

### 2.4 Discrepancia de alcance con la petición
- La petición dice que **no se usan embeddings según D22-02/03**. Eso no coincide con el texto vigente de `spec.md`:
  - **D22-02 (A):** usa un *embedding* guardado por sugerencia y similitud coseno en Node. Es decir, **sí hay llamadas de embeddings en F2** (sugerencias, #34).
  - **D22-03 (A):** no vectoriza el `ClinicalSummary`. Esta parte sí se cumple: el asistente del dueño no usa embeddings.
- Lo que sí aplica a 022: embeddings solo para sugerencias (F2), **no** para el asistente. Se cuantifica abajo porque es marginal.

## 3. Veredicto de dependencias actualizado

| Decisión | Veredicto | Estado tras esta revisión |
|---|---|---|
| D22-01 | **A** (REST con token de metadatos, sin paquete nuevo) | Confirmado en el alcance de la IAM existente; sin cambio. |
| D22-02 | **A** (embedding como arreglo, similitud en Node) | Confirmado en diseño. Hay llamadas de embeddings en F2: el coste es marginal (ver §4). |
| D22-03 | **A** (sin vectorizar el `ClinicalSummary`) | Confirmado. El asistente no usa embeddings. |

Pendiente de Neo: D22-10 (identificador de modelo y región) y D22-11 (acta y tope). El veredicto no depende de la tabla de precios; el coste sí.

## 4. Estimación de coste mensual

### 4.1 Supuestos (marcados donde son estimaciones, no medidas)
- Consultas del asistente: entrada **2 000 tokens** realistas (prompt de sistema ~600 + `ClinicalSummary` acotado ~1 000 + pregunta ~150 + historial en el cliente de hasta 6 turnos, ~250 en promedio). **Supuesto; medir en T3264.**
- Salida: **300 tokens** realistas; **512 tokens** en el techo de D22-09.
- Techo de peor caso: entrada **4 000** tokens (cliente con historial completo y resumen en el tope) y salida **512**.
- Volumen: tope global de **500 preguntas/día**, 30 días: **15 000 consultas/mes** (techo). Rechazos de dominio (no consumen cuota pero sí llaman al modelo, tope 3×) no están incluidos en el techo; añadirían hasta 3× la cuota por usuario y día (60 llamadas/día/usuario) si alguien insistiera; el tope de rechazos por usuario debe sumarse al techo de llamadas en `/architect`.
- Veterinario: 10/día por enlace. **No acotado por el tope global** según REQ-VET22-005 (ver riesgo). Sin número de enlaces, no se puede cuantificar; se muestra por cada 100 consultas.
- Sugerencias (F2): 2/día por usuario; una llamada de embedding y una de clasificación por sugerencia (texto ≤ 1 000 caracteres ≈ 250 tokens; prompt de clasificación ~500 tokens; salida ~100). Número de usuarios desconocido.
- Modelo de cálculo: coste = tokens de entrada × precio de entrada + tokens de salida × precio de salida. Sin caché.

### 4.2 Coste por consulta del asistente (global, USD)

| Modelo | Realista (2 000 in / 300 out) | Techo (4 000 in / 512 out) |
|---|---|---|
| Gemini 3.1 Flash-Lite | $0.00095 | $0.00177 |
| Gemini 3.5 Flash-Lite | $0.00135 | $0.00248 |
| Gemini 3.8 Flash (promo a 2026-12-31) | $0.00263 | $0.00491 |
| Gemini 3.5 Flash | $0.00570 | $0.01052 |

### 4.3 Coste mensual del asistente (USD, global; non-global +10 %)

| Modelo | Techo de cuota (15 000/mes), realista | Techo de cuota, peor caso | Consultas/mes que llegan a $5 (realista) | Consultas/día que llegan a $5 |
|---|---|---|---|---|
| Gemini 3.1 Flash-Lite | $14.25 | $26.55 | ≈ 5 260 | **≈ 175** |
| Gemini 3.5 Flash-Lite | $20.25 | $37.20 | ≈ 3 700 | ≈ 123 |
| Gemini 3.8 Flash (promo) | $39.45 | $73.65 | ≈ 1 900 | ≈ 63 |
| Gemini 3.8 Flash (desde 2027, ×2) | $78.90 | $147.30 | ≈ 950 | ≈ 32 |
| Gemini 3.5 Flash | $85.50 | $157.80 | ≈ 880 | ≈ 29 |

Conclusión: **con las cuotas de D22-09 (500/día global), el asistente supera $5/mes con cualquier modelo de la tabla si el tope se alcanza.** Con el modelo más barato, el tope de $5 se respeta con ~175 consultas/día (no 500). Para que el techo de cuota sea coherente con $5 hay tres opciones para Neo:
1. Bajar el tope global a **~150/día** con Flash-Lite (margen sobre 175).
2. Mantener 500/día y **subir el presupuesto** (≈ $15 con Flash-Lite a techo realista).
3. Mantener 500/día y aceptar el techo como coste máximo, documentando que $5 es un objetivo no garantizado.

El tope "por dinero" debe implementarse como **alerta de presupuesto y corte** (REQ-IAD22-011), no solo como cuota; la cuota por sí sola no garantiza el tope en USD.

### 4.4 Sugerencias (F2) y veterinario

| Concepto | Coste aproximado |
|---|---|
| Embedding por sugerencia (250 tokens × $0.15/M) | ≈ $0.00004; 1 000 sugerencias ≈ $0.04 |
| Clasificación por sugerencia con Flash-Lite 3.1 (750 in / 100 out) | ≈ $0.00034; 1 000 sugerencias ≈ $0.34 |
| Veterinario por consulta (mismas cifras que el asistente) | 100 consultas ≈ $0.10 (Flash-Lite 3.1, realista) |

Con 2 sugerencias/día por usuario, cada 100 usuarios activos generan ≈ 6 000 sugerencias/mes ≈ $2 en clasificación con Flash-Lite. **Esto se suma al mismo tope de $5** y es significativo con pocos usuarios: la suma asistente + sugerencias puede superar $5 con ~100 usuarios activos.

### 4.5 Escena (aparte)
- Las imágenes de escena usan otro proveedor y otro presupuesto (`gemini-*-image`, `scene-limits-use-cases.ts`). **No se incluyen** en esta estimación; si el tope de $5 es del proyecto completo, hay que sumarlas.

## 5. Riesgos abiertos
1. Región y disponibilidad del modelo elegido en `us-central1` no verificadas.
2. Permisos de embeddings no confirmados explícitamente en la documentación oficial; el rol es de proyecto y amplio.
3. Precio de 3.8 Flash es promocional hasta 2026-12-31; cualquier decisión con ese modelo debe contemplar el doble a partir de 2027.
4. Veterinario no está en el tope global según REQ-VET22-005: el coste de los enlaces no tiene techo claro. Pedir a `/architect` que lo acote o lo sume al tope.
5. El tope de USD no existe todavía; solo hay cuotas en número de consultas. Requiere T3268 (alerta y corte por presupuesto).
6. Los rechazos de dominio llaman al modelo y no consumen cuota de preguntas (tope propio 3×); no están en el techo mensual.
7. Las cifras de tokens son supuestos hasta medir el `ClinicalSummary` real (T3264).

## 6. Qué falta para cerrar T3203
- Neo elige identificador de modelo y región (D22-10) con la tabla de §2.2.
- `/link` confirma la región de ese modelo y la prueba de permiso de predicción de texto y de embeddings desde `argos-run` (no productivo).
- Neo decide tope (opción 1, 2 o 3 de §4.3) y si el veterinario y las sugerencias entran en el tope de USD.
- `/architect` acota el veterinario y el tope de sugerencias al presupuesto global.
- Medir el tamaño real de `ClinicalSummary` (T3264) y sustituir los supuestos de §4.1.
- Revisar la fecha de la promo de 3.8 Flash antes de elegirla.

Sin commit, sin push, sin cambios en `src/`, contratos ni `tasks.md`. T3203 **no se marca** como completado: queda en REVIEW para Neo.
