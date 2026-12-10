# Acta 022 — Activación del driver IA real (T3275, D22-11) — insumo de /link

- Feature: 022 · Rama: `022-integracion-llm-ia-pulido` · Agente: `/link` (solo lectura) · Fecha: 2026-12-08 (hora local; UTC 2026-12-09 00:31)
- Proyecto GCP: `argos-av-2026` · Región: `us-central1` (D22-15)
- Alcance: SOLO lectura. No se desplegó nada, no se crearon recursos, no se cambió IAM, no se tocó código, Terraform ni `.env`. No hubo commit (index.lock stale).
- Estado de esta acta: **PENDIENTE DE FIRMA DE NEO (Nivel 2)**. `/link` no marca la casilla.

## 1. Formato de URL del endpoint (referencia: código existente)

| Uso | Patrón | Fuente en el repo |
|---|---|---|
| `generateContent` (asistente, Bloque G incluido) | `https://us-central1-aiplatform.googleapis.com/v1/projects/{PROYECTO}/locations/us-central1/publishers/google/models/{MODELO}:generateContent` | `src/infrastructure/adapters/vertex-ai-assistant.adapter.ts` línea 54 (host `${location}-aiplatform.googleapis.com`, región fija `AI_VERTEX_LOCATION = 'us-central1'`) |
| `generateContent` (escena, referencia) | igual, host `{location}-aiplatform.googleapis.com`; host global `aiplatform.googleapis.com` inalcanzable (`SCENE_GLOBAL_LOCATION_ENABLED = false`) | `src/infrastructure/adapters/vertex-scene-image-generator.adapter.ts` líneas 27-30 y 110-111 |
| Cuerpo y parseo | `gemini-api-wire.ts` (importado, no copiado) | `src/infrastructure/adapters/gemini-api-wire.ts` |
| Cabeceras | `authorization: Bearer <token OAuth2>`, `content-type: application/json`, `redirect: 'error'` | `vertex-ai-assistant.adapter.ts` línea 79 |
| Embeddings (`predict` / `embedContent`) | **No implementado en REST**. El código actual solo tiene `fake-embedding.adapter.ts` (F2, sin red). Método REST de `text-multilingual-embedding-002` y `text-embedding-005`: **NO VERIFICADO** (la página de la documentación solo muestra `:predict` para `gemini-embedding-001`). | `src/infrastructure/adapters/fake-embedding.adapter.ts`; `specs/022-.../T3331` |

Restricciones anti-SSRF vigentes: región en lista cerrada `['us-central1']` (`src/domain/ai/ai-provider.ts` línea 8); modelo por regex `^gemini-[a-z0-9][a-z0-9.-]{1,60}$` (línea 11). **Los IDs de embeddings no pasan esa regex**: al activar embeddings hay que ampliar la validación (decisión de `/keymaker`/`/architect`, no de `/link`).

Plantilla de referencia (no ejecutada):
`https://us-central1-aiplatform.googleapis.com/v1/projects/argos-av-2026/locations/us-central1/publishers/google/models/gemini-2.5-flash-lite:generateContent`

**Anomalía abierta:** las llamadas de T3281 (2026-12-08, 4 `generateContent` y 3 listados) devolvieron HTTP 404 con HTML genérico de Google Front End, no JSON de Vertex. Según la documentación, la API `aiplatform.googleapis.com` sí está habilitada en `argos-av-2026` (`gcloud services list --enabled`, lectura). La causa del 404 **no está explicada**; ver evidencia en `claude/diag-022-T3281-vertex-control.md` y `claude/diag-022-T3281-vertex-listado.md`.

## 2. IDs de modelo

Fuentes consultadas el 2026-12-08 (documentación oficial de Google Cloud, `docs.cloud.google.com`), modo lectura por WebFetch; cita previa de `/merovingian` en `claude/merovingian-022-T3203-cita.md` (2026-12-07).

| ID | Estado | Fuente y fecha | Observación |
|---|---|---|---|
| `gemini-2.5-flash-lite` | **NO VERIFICADO — RETIRADO según la documentación** | `docs.cloud.google.com/vertex-ai/generative-ai/docs/models/gemini/2-5-flash-lite`, leído 2026-12-08 | La página dice: «This model is being retired on October 20th, 2026.» La fecha ya pasó (hoy 2026-12-08). No se confirmó regiones ni precio. |
| `gemini-2.5-flash` | **NO VERIFICADO — RETIRADO según la documentación** | `docs.cloud.google.com/vertex-ai/generative-ai/docs/models/gemini/2-5-flash` y `.../learn/model-versions`, leídos 2026-12-08 | Retiro 2026-10-20. Reemplazos citados por la página: `gemini-3.8-flash` o `gemini-3.5-flash-lite`. No se verificó ninguno de los dos. |
| `gemini-3.1-flash-lite` | **Parcialmente verificado (cita previa, no re-leída hoy)** | `docs.cloud.google.com/vertex-ai/generative-ai/docs/models/gemini/3-1-flash-lite` (Model ID literal), y `.../resources/locations` (listado bajo Iowa/us-central1), leídos 2026-12-07 por `/merovingian` | Contradicción no resuelta: la página del modelo declara `global`, `us` y `eu`, y no menciona `us-central1`. **Falta prueba de endpoint regional** (`us-central1`). El registro de T3281 no pudo probarlo. |
| `text-multilingual-embedding-002` | **Existe en la documentación; región y método NO VERIFICADOS** | `docs.cloud.google.com/vertex-ai/generative-ai/docs/embeddings/get-text-embeddings`, leído 2026-12-08 | Retiro 2027-04-01 (`model-versions`). Sin región ni método REST en la página. |
| `text-embedding-005` | **Existe en la documentación; región y método NO VERIFICADOS** | Igual que la fila anterior | Retiro 2027-04-01. Sin región ni método REST en la página. |

Nota: `gemini-3.8-flash` y `gemini-3.5-flash-lite` aparecen solo como reemplazos citados en la página de retiro; no están en la lista de Neo y no se verificaron como IDs servibles.

**Consecuencia para la decisión de Neo:** los dos candidatos `gemini-2.5-*` de la matriz (`AI_*` en `ai-parameters-view.ts`) no deben activarse. El selector del admin debe reflejar que su retiro es anterior a hoy. Esto requiere decisión de Neo y `/architect` (no lo cambia `/link`).

## 3. Costos frente al tope (USD 5/mes, 150 consultas/día)

Precios: **NO VERIFICADOS**. La página de precios de Google (`cloud.google.com/vertex-ai/generative-ai/pricing` y `cloud.google.com/model-garden/pricing`) se truncó en la lectura y no dio cifras. No se usan cifras de memoria.

Supuestos (declarados, ajustables por Neo):
- 150 consultas/día × 30 días = **4.500 consultas/mes** (tope de diseño).
- Por consulta: **1.500 tokens de entrada y 400 de salida** (prompt, contexto y respuesta; suposición).
- Total: **6,75 M tokens de entrada y 1,8 M de salida al mes**.
- Embeddings: volumen **no definido** en el repo (no se cuantifica aquí).

Cálculo parametrizado: coste mensual = 6,75 × p_in + 1,8 × p_out (USD por millón de tokens).
- Si entrada y salida tienen el mismo precio p, el tope de USD 5/mes se cumple con **p ≤ USD 0,58 por millón de tokens**.
- Umbral por consulta: USD 5 / 4.500 = **USD 0,0011 por consulta**.
- Sin embeddings ni consultas extra, la cifra de `ai.cost_*_micro_usd_per_mtok` y `ai.monthly_usd_cap` debe fijarla Neo con el precio verificado. Los topes del código (`ai.global_daily_cap`, `ai.monthly_usd_cap`, `ai.owner.daily_quota`) limitan el gasto, pero el cálculo de costo depende de esos parámetros.

Conclusión: con cualquier precio de la familia Flash-Lite que se tenga en cuenta, el gasto de 150 consultas/día probablemente queda por debajo de USD 5/mes, **pero no se puede afirmar sin el precio verificado**. Es un punto a cerrar antes de la firma.

## 4. Autenticación local para no producción (propuesta, no implementada)

Estado actual del código: el token sale solo del metadata server (`src/infrastructure/adapters/metadata-token-client.ts`, URL `http://metadata.google.internal/...`). **No existe hoy inyección local por variable de entorno.** Implementarla requiere cambio de código (`/keymaker`) y aprobación de Neo.

Diseño propuesto:
1. Variable `ARGOS_AI_LOCAL_ACCESS_TOKEN` (nombre a confirmar), leída solo si `NODE_ENV !== 'production'`. Con `NODE_ENV=production` la variable se ignora (o el arranque falla si está definida).
2. Lanzamiento sin persistir: `ARGOS_AI_LOCAL_ACCESS_TOKEN="$(gcloud auth print-access-token)" npm run dev` (el token dura ~1 h; se obtiene en el momento).
3. Nada en archivos: el token no va a `.env`, a `claude/`, ni a `specs/`. No se imprime ni se registra.
4. Redacción en logs: `src/infrastructure/http/cloud-logging.ts` ya tiene `GOOGLE_ACCESS_TOKEN_PATTERN = /ya29\.../` para redactar tokens en el registro. Esta cobertura debe probarse con la variable nueva.
5. Cuenta de servicio: se usa la cuenta de gcloud del operador (usuario), no una llave. Debe tener `roles/aiplatform.user` en `argos-av-2026`; esto **no se verificó** (no se consultó IAM de la cuenta del operador).

Riesgos del método local:
- El token en la variable de entorno del proceso es visible para procesos del mismo usuario (`ps eww`). Aceptable solo en la máquina de Neo, sin compartir.
- Si alguien pega el token en un chat o en un log, queda expuesto hasta que caduque (~1 h).

## 5. Protección de secretos en el repositorio (verificado)

- `.gitignore` línea 7-9: `.env` y `.env.*` están ignorados; `!.env.example` permite versionar la plantilla. `git check-ignore` confirma `.env` y `.env.local`, y `.env.production`.
- `.env` existe en disco (permisos 600, tamaño 1978 B). No se leyó su contenido.
- **Riesgo:** no están ignorados `credentials.json`, `secrets.env`, `key.pem` ni `*service-account*.json`. Son patrones típicos de llaves. Recomendación: añadirlos a `.gitignore` (requiere cambio de archivo, no lo hace `/link`).
- `*.tfvars` y `*.tfvars.json` sí están ignorados (`.gitignore` líneas 31 y 41).

## 6. IAM (lectura del repo, no consultada en GCP)

- `terraform/iam.tf` líneas 190-196: `roles/aiplatform.user` a nivel de proyecto para `argos-run` (excepción documentada, enmienda 006). Es el único rol de proyecto de ese archivo.
- No se verificó con `gcloud projects get-iam-policy` (lectura posible, no se ejecutó para no ampliar la tarea).

## 7. Riesgos resumidos

| # | Riesgo | Severidad | Mitigación propuesta |
|---|---|---|---|
| R1 | `gemini-2.5-flash` y `-flash-lite` retirados (2026-10-20) | ALTA | No activarlos; decisión de Neo sobre reemplazo verificado. |
| R2 | `gemini-3.1-flash-lite` sin prueba de endpoint en `us-central1` | ALTA | Llamada de control de solo lectura o consola Model Garden (Neo). |
| R3 | 404 GFE persistente en el host regional | ALTA | Diagnóstico con Neo (consola o `gcloud` con `--log-http`). |
| R4 | Embeddings sin método REST ni región verificados; regex de modelo los rechaza | MEDIA | Verificar en consola; ampliar validación en código. |
| R5 | Precios no verificados | MEDIA | Fijar `ai.cost_*` con tarifa de la consola. |
| R6 | Retención de registros de abuso (hasta 90 días, misma región), desactivación no confirmada | MEDIA | Revisión jurídica (D22-15) y `/merovingian`. |
| R7 | Secretos no ignorados (`credentials.json`, `*.pem`, etc.) | BAJA | Añadir patrones al `.gitignore`. |
| R8 | Token local en variable de entorno | BAJA | Solo en la máquina de Neo; no persistir. |

## 8. Condiciones antes de la firma

- Revisión jurídica de transferencia internacional (D22-15) adjunta, según T3275.
- Modelo de generación y de embeddings verificados en `us-central1` con prueba o consola (R2, R4).
- Precios verificados y topes fijados (R5).
- Decisión de Neo sobre reemplazo de los modelos retirados (R1).

## 9. Firma

- [ ] **Firma de Neo (Nivel 2) — PENDIENTE.** No marcada por `/link`.
- Esta acta no autoriza el driver real. T3275 sigue sin `[x]`; el driver queda en `fake` (`ARGOS_AI_DRIVER=fake`).

TO: Neo (Andrés Vallejo — Level 2)

## 10. Resultados de control (2026-12-08, /link, autorizado por Neo)

Llamadas: 2 `generateContent` mínimos, plantilla de `vertex-ai-assistant.adapter.ts` (mismo cuerpo, prompt "ping", maxOutputTokens 8), proyecto `argos-av-2026`, región `us-central1`, token efímero de `gcloud auth print-access-token` solo en cabecera (no persistido ni impreso). Embeddings no se probaron: la plantilla del adaptador es de `generateContent`, y el `:predict` de embeddings excedía el mínimo autorizado.

| Modelo | Estado | Respuesta HTTP | Observación |
|---|---|---|---|
| `gemini-3.1-flash-lite` | **NO VERIFICADO** | 404, `text/html`, 1659 B (HTML de Google Front End) | Sin JSON de Vertex; no concluyente. |
| `gemini-3.5-flash-lite` | **NO VERIFICADO** | 404, `text/html`, 1659 B (igual) | No se verificó si existe en Model Garden (listado 404 en T3281). |
| `text-multilingual-embedding-002` | **NO VERIFICADO** | No probado | Fuera de la plantilla autorizada. Requiere autorización expresa para una llamada `:predict`. |

**Anomalía GFE 404: reproducida.** Las dos llamadas nuevas dan el mismo 404 HTML que las 4 de T3281 del 2026-12-08. Nota: el 2026-12-07 (T3203) el mismo host respondió 404 JSON `NOT_FOUND` de Vertex, no HTML. La causa no está explicada; no se investigó más (la autorización no cubre listados ni diagnóstico adicional).

**Precios: NO VERIFICADOS.** Se intentó leer `cloud.google.com/vertex-ai/generative-ai/pricing` (2026-12-08) y `cloud.google.com/model-garden/pricing` (2026-12-08). Ambas páginas se truncaron y no contienen cifras de `gemini-3.1-flash-lite`, `gemini-3.5-flash-lite` ni `text-multilingual-embedding-002`. No se usan cifras de memoria.

**Costo frente al tope (USD 5/mes):** no concluyente. Las llamadas devolvieron 404 sin contenido de modelo; no se observó cobro ni cuota consumida, pero no hay forma de verificarlo desde este control. Sin precio verificado no se puede calcular el coste mensual. La conclusión de la sección 3 sigue vigente.

**Estado global:** driver real NO habilitado. `ARGOS_AI_DRIVER=fake`. Sin cambios de código, IAM, recursos, `.env` ni commit. La casilla de firma de la sección 9 queda sin marcar para Neo.

TO: Neo (Andrés Vallejo — Level 2)

## 11. Prueba única de disponibilidad gemini-3.1-flash-lite (us-central1) — 2026-12-08 (/link, autorizada por Neo)

- Alcance: UNA llamada `generateContent` a `gemini-3.1-flash-lite` en `us-central1`, proyecto `argos-av-2026`, URL exacta de `vertex-ai-assistant.adapter.ts` línea 54, cuerpo de la plantilla (prompt "ping", `maxOutputTokens` 8, `temperature` 0.2, `responseMimeType` JSON). Token efímero de `gcloud auth print-access-token` solo en la cabecera `authorization`; no persistido ni impreso.
- Sin llamadas a otros modelos, sin embeddings, sin listados, sin cambios de recursos, IAM, despliegue, código, `.env` ni commit.
- Resultado: **HTTP 404**, `Content-Type: application/json; charset=UTF-8`, cuerpo de 458 B (`status: NOT_FOUND`).
- Mensaje del proveedor (literal, sin datos sensibles): «Publisher model `projects/argos-av-2026/locations/us-central1/publishers/google/models/gemini-3.1-flash-lite` was not found or your project does not have access to it. Ensure you are using a valid model name and that the model is available in the specified region.»
- Evidencia en disco: `/private/tmp/claude-501/s/149913786516/scratchpad/link-022-T3275-body.txt` (cuerpo) y `.../link-022-T3275-headers.txt` (cabeceras, sin token).
- Diferencia con la sección 10: esta respuesta **no** es el 404 HTML de Google Front End; es un JSON de Vertex. Coincide con T3203 (2026-12-07). La anomalía GFE no se reproduce en esta prueba; no se investigó su causa.

### Estado del claim de Neo

| Modelo | Estado | Observación |
|---|---|---|
| `gemini-3.1-flash-lite` (defecto recomendado) | **BLOCKED — no disponible para el proyecto en us-central1 según Vertex** | 404 JSON NOT_FOUND. Dos pruebas independientes (2026-12-07 y 2026-12-08) con el mismo resultado. La afirmación «activo en Model Garden» no se confirma desde la API; podría estar activo en otra región (`global`/`us`) o no habilitado para este proyecto. |
| `gemini-3.5-flash-lite` | **NO VERIFICADO** | No probado en esta prueba (una sola llamada autorizada). La prueba de la sección 10 dio 404 GFE HTML. |
| `gemini-3.5-flash` | **NO VERIFICADO** | No probado (fuera del alcance autorizado). |

### Tarifas

No aplica la comprobación de tarifas (condición del punto 4: solo si hubo 200). **Precios: NO VERIFICADOS** (sin cambio respecto a la sección 3).

### Consecuencias

- `ai.model` no puede fijarse a `gemini-3.1-flash-lite` con evidencia de disponibilidad en `us-central1`. Requiere decisión de Neo: (a) confirmar en la consola de Model Garden del proyecto que el modelo aparece como disponible en `us-central1` (o en otra región, lo que obligaría a cambiar la región cerrada de D22-15 y a revisar la revisión jurídica); o (b) elegir un ID verificado.
- Driver real sigue NO habilitado: `ARGOS_AI_DRIVER=fake`. La casilla de firma de la sección 9 queda sin marcar para Neo.

TO: Neo (Andrés Vallejo — Level 2)

## 12. Sondas de disponibilidad autorizadas por Neo (2026-12-09, /link) — 4 `generateContent` como máximo

- Alcance autorizado: exactamente hasta 4 `generateContent` en `argos-av-2026`, en este orden; cuerpo de la plantilla de `vertex-ai-assistant.adapter.ts` (`systemInstruction` y `contents` con «ping», `generationConfig` con `maxOutputTokens` 8, `temperature` 0.2, `responseMimeType` JSON). Token efímero de `gcloud auth print-access-token` solo en la cabecera `authorization`; no persistido ni impreso. Sin listados, sin embeddings, sin IAM, sin recursos, sin código, sin `.env`, sin commit.
- Cuerpo enviado: `/private/tmp/claude-501/s/149913786516/scratchpad/link-022-T3341-body.txt`. Respuestas y cabeceras (sin token): `.../link-022-T3341-<region>-<modelo>-{resp,headers,code}.txt` en el mismo directorio.

| # | Host | Región (ruta) | Modelo | HTTP | Content-Type | Resumen (sin contenido sensible) |
|---|---|---|---|---|---|---|
| 1 | `us-central1-aiplatform.googleapis.com` | `us-central1` | `gemini-3.5-flash-lite` | 404 | `application/json; charset=UTF-8` (458 B) | `NOT_FOUND`: publisher model no encontrado o proyecto sin acceso en la región. |
| 2 | `us-central1-aiplatform.googleapis.com` | `us-central1` | `gemini-3.5-flash` | 404 | `application/json; charset=UTF-8` (453 B) | `NOT_FOUND`: igual que la 1. |
| 3 | `us-central1-aiplatform.googleapis.com` | `us-central1` | `gemini-2.5-flash-lite` | 404 | `application/json; charset=UTF-8` (458 B) | `NOT_FOUND`: igual que la 1. |
| 4 | `us-aiplatform.googleapis.com` | `us` (multirregión) | `gemini-3.1-flash-lite` | 400 | `application/json; charset=UTF-8` (136 B) | `INVALID_ARGUMENT`: «Invalid hostname: us-aiplatform.googleapis.com». El host multirregión fue rechazado; el modelo no llegó a evaluarse. |

- **Primer modelo con 200 OK: NINGUNO.** No hubo ningún 200 en ninguna región ni host.
- **us-central1: ningún modelo responde.** Los tres candidatos de us-central1 (`gemini-3.5-flash-lite`, `gemini-3.5-flash`, `gemini-2.5-flash-lite`) devolvieron 404 `NOT_FOUND` en JSON de Vertex. Con `gemini-3.1-flash-lite` en us-central1 ya había 404 `NOT_FOUND` (sección 11).
- **Multirregión us: no concluyente.** La sonda 4 dio 400 por hostname inválido en esa forma de URL, así que no prueba disponibilidad de `gemini-3.1-flash-lite` en `us`. Probar otra forma de host queda fuera de la lista autorizada y no se ha hecho.
- Esta sección no cambia la conclusión de la sección 11: el driver real sigue sin habilitar (`ARGOS_AI_DRIVER=fake`). Ninguna sonda devolvió 200, así que no hay tarifas que verificar.
- Decisión pendiente: ningún modelo verificado. Neo debe decidir el siguiente paso: confirmar disponibilidad en la consola de Model Garden del proyecto, o autorizar otra sonda, o aceptar que el driver real siga bloqueado. Si en algún momento se obtuviera 200 solo en `us`, habría que reevaluar la lista cerrada de `src/domain/ai/ai-provider.ts` y el texto legal de D22-15, y la decisión final de ajuste sería de `/keymaker` con Neo.
- Casilla de firma (sección 9): **sin marcar**. Esta acta no autoriza el driver real.

TO: Neo (Andrés Vallejo — Level 2)

## 13. Sondas en global y us-central1 gemini-2.5-flash (2026-12-09, /link, autorizadas por Neo) — 4 `generateContent`

- Alcance autorizado: exactamente 4 `generateContent` en `argos-av-2026`, en este orden, con el cuerpo de la plantilla (`ping`, `maxOutputTokens` 8). Token efímero de `gcloud auth print-access-token` solo en la cabecera `Authorization`; no persistido ni impreso. Sin listados, IAM, recursos, código, `.env` ni commit. Ninguna sonda se repitió.
- Cuerpo enviado: `/private/tmp/claude-501/s/149913786516/scratchpad/link-022-T3342-body.txt`. Respuestas y cabeceras (sin token): `/private/tmp/claude-501/s/149913786516/scratchpad/link-022-T3342-<tag>-{resp,headers,code,err}.txt`.

| # | Host | Location | Modelo | HTTP | Content-Type | Resumen (sin contenido sensible) |
|---|---|---|---|---|---|---|
| 1 | `aiplatform.googleapis.com` | `global` | `gemini-3.1-flash-lite` | 404 | `text/html; charset=UTF-8` (1654 B) | Página HTML genérica de error 404 de Google (no JSON de Vertex). |
| 2 | `aiplatform.googleapis.com` | `global` | `gemini-3.5-flash-lite` | 404 | `text/html; charset=UTF-8` (1654 B) | Igual que la 1. |
| 3 | `aiplatform.googleapis.com` | `global` | `gemini-3.5-flash` | 404 | `text/html; charset=UTF-8` (1649 B) | Igual que la 1. |
| 4 | `us-central1-aiplatform.googleapis.com` | `us-central1` | `gemini-2.5-flash` | 404 | `text/html; charset=UTF-8` (1654 B) | Igual que la 1. |

- **Primer modelo con 200 OK: NINGUNO.** No hubo ningún 200 en global ni en us-central1 (sonda 4).
- **Global: ningún modelo responde.** Las tres sondas de global devolvieron el mismo 404 HTML genérico. No hay evidencia de disponibilidad en global; por tanto no hay base para aplicar la regla de D9-27 (habilitar global) ni para cambiar `ai.model`.
- **us-central1: sin 200.** `gemini-2.5-flash` devolvió 404 HTML, distinto del 404 JSON `NOT_FOUND` obtenido en la sección 12 para otros modelos de us-central1 (anomalía a documentar, no concluyente: podría indicar ruta o proxy distinto).
- Coherencia: este 404 HTML coincide con el patrón de la sección 10 y difiere del JSON de las secciones 11 y 12. No se ha investigado más por el límite de 4 sondas.
- Esta sección no autoriza el driver real: el driver sigue en `ARGOS_AI_DRIVER=fake`. Ninguna tarifa verificable (sin 200).
- Casilla de firma (sección 9): **sin marcar**.
- Decisión pendiente de Neo: confirmar disponibilidad de modelos en la consola Model Garden del proyecto (location global y us-central1), o aceptar que el driver real siga bloqueado.

TO: Neo (Andrés Vallejo — Level 2)
