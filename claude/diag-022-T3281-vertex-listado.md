# DIAG-022 T3281 — Listado Vertex us-central1 (solo lectura)

- Fecha: 2026-12-08 · Autoriza: Morpheus por orden de Neo (Nivel 2) · Proyecto: argos-av-2026 · Rol: /link
- Llamadas (2 GET, sin generación, sin prompts, sin tokens en disco):
  1. GET https://us-central1-aiplatform.googleapis.com/v1/projects/argos-av-2026/locations/us-central1/publishers/google/models -> HTTP 404
  2. GET https://us-central1-aiplatform.googleapis.com/v1beta1/projects/argos-av-2026/locations/us-central1/publishers/google/models -> HTTP 404
- Cuerpo de respuesta (ambos): página HTML 404 de Google Front End ("Error 404 (Not Found)!!1"), ~1.6 KB, sin JSON de modelos.
- Resultado: NO hay lista de modelos. No se ejecutó la variante pageSize=200 (límite de una variante adicional agotado).
- Estado: NO VERIFICADO para gemini-3.1-flash-lite, gemini-2.5-flash-lite, gemini-2.5-flash.

```html
<!DOCTYPE html>
<html lang=en>
  <meta charset=utf-8>
  <meta name=viewport content="initial-scale=1, minimum-scale=1, width=device-width">
  <title>Error 404 (Not Found)!!1</title>
  <style>
    *{margin:0;padding:0}html,code{font:15px/22px arial,sans-serif}html{background:#fff;color:#222;padding:15px}body{margin:7% auto 0;max-width:390px;min-height:180px;padding:30px 0 15px}* > body{background:url(//www.google.com/images/errors/robot.png) 100% 5px no-repeat;padding-right:205px}p{margin:11px 0 22px;overflow:hidden}ins{color:#777;text-decoration:none}a img{border:0}@media screen and (max-width:772px){body{background:none;margin-top:0;max-width:none;padding-right:0}}#logo{background:url(//www.google.com/images/branding/googlelogo/1x/googlelogo_color_150x54dp.png) no-repeat;margin-left:-5px}@media only screen and (min-resolution:192dpi){#logo{background:url(//www.google.com/images/branding/googlelogo/2x/googlelogo_color_150x54dp.png) no-repeat 0% 0%/100% 100%;-moz-border-image:url(//www.google.com/images/branding/googlelogo/2x/googlelogo_color_150x54dp.png) 0}}@media only screen and (-webkit-min-device-pixel-ratio:2){#logo{background:url(//www.google.com/images/branding/googlelogo/2x/googlelogo_color_150x54dp.png) no-repeat;-webkit-background-size:100% 100%}}#logo{display:inline-block;height:54px;width:150px}
  </style>
  <a href=//www.google.com/><span id=logo aria-label=Google></span></a>
  <p><b>404.</b> <ins>That’s an error.</ins>
  <p>The requested URL <code>/v1beta1/projects/argos-av-2026/locations/us-central1/publishers/google/models</code> was not found on this server.  <ins>That’s all we know.</ins>

```

## Tercera llamada de listado (v1, pageSize=200) — 2026-12-08 14:24

- Autorizada por Morpheus/Neo (opción A). Solo lectura: `GET https://us-central1-aiplatform.googleapis.com/v1/projects/argos-av-2026/locations/us-central1/publishers/google/models?pageSize=200`.
- Auth: token de `gcloud auth print-access-token` usado en línea, no impreso ni guardado.
- Resultado: **HTTP 404** con HTML genérico de Google Front End (`text/html`, 1646 bytes). No es JSON de Vertex.
- Acción: parada según mandato. Sin reintentos, sin generación, sin prompts.
- Total de llamadas de listado: 3 (2 previas + esta), todas 404.
- Estado: lista de modelos NO VERIFICADA; `gemini-3.1-flash-lite`, `gemini-2.5-flash-lite`, `gemini-2.5-flash` = NO VERIFICADO. Sin defecto candidato para `ai.model` / `ai.embedding_model`.
- Alternativa de consola: Vertex AI > Model Garden en `us-central1` del proyecto `argos-av-2026` para confirmar disponibilidad y nombre exacto de cada modelo (captura o texto del ID, sin credenciales).
