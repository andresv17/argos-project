# diag-022 T3281 — control de disponibilidad Vertex AI (solo lectura de disponibilidad)

- Fecha: 2026-12-08 · Agente: /link (subagente, Haiku 5.5) · Orden: Neo (Nivel 2), 4 llamadas mínimas autorizadas.
- Proyecto: argos-av-2026. Petición: `generateContent` con prompt «ping» y `maxOutputTokens: 1`.
- Autenticación: token de `gcloud auth print-access-token` pasado solo en cabecera; no impreso ni escrito en disco.
- Sin cambios en Terraform, IAM, configuración ni datos de usuario. Sin commit de `claude/**`.

## Resultados

| # | Modelo | Host | Location | HTTP | Cuerpo (truncado) | Estado |
|---|--------|------|----------|------|-------------------|--------|
| 1 | gemini-2.5-flash-lite | us-central1-aiplatform.googleapis.com | us-central1 | 404 | HTML «Error 404 (Not Found)!!1» (página genérica de Google, no JSON de Vertex) | No concluyente |
| 2 | gemini-2.5-flash | us-central1-aiplatform.googleapis.com | us-central1 | 404 | Mismo HTML genérico | No concluyente |
| 3 | gemini-3.1-flash-lite | us-aiplatform.googleapis.com | us | 404 | Mismo HTML genérico | No concluyente |
| 4 | gemini-3.1-flash-lite | aiplatform.googleapis.com | global | 404 | Mismo HTML genérico | No concluyente |

## Interpretación

- Las cuatro respuestas son 404 con HTML genérico de Google Front End, no el JSON de error de la API de Vertex (`{"error": {...}}`). Un modelo inexistente o no habilitado en Vertex devolvería normalmente un error JSON.
- Esto indica que la petición probablemente no llegó al backend de Vertex (host, ruta o convención de endpoint), por lo que **no se puede afirmar** que los modelos estén «no disponibles» en ninguna región.
- Ningún resultado distingue región: el 404 aparece igual en us-central1, us y global.
- Estado: **disponibilidad NO verificada**. Tabla de disponibilidad «disponible / 404 / error»: todas las celdas quedan en 404-no-concluyente.

## Límites

- Se agotaron las 4 llamadas autorizadas. No se hizo llamada de control adicional (p. ej., listado de modelos o modelo conocido) para separar «endpoint mal formado» de «modelo no disponible». Requiere autorización de Neo.
- No se verificaron cuotas ni facturación (no hubo errores 429 ni de facturación).

## Recomendación

- Neo decide si autoriza 1 llamada de control adicional (p. ej., `GET .../publishers/google/models` en us-central1 o `generateContent` de un modelo ya usado en producción) para validar el endpoint antes de concluir sobre H-08 / proveedor. No cierra H-08; esa decisión es de Neo y /architect.
