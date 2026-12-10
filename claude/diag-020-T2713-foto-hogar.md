# Diagnóstico T2713 — «Ver foto del hogar» (REQ-UXM20-003, AD-20-01)

Fecha: 2026-12-03 · Autor: Keymaker · Método: lectura de `HouseholdPhoto.tsx`, `scene-api.ts`, `household-photo.routes.ts`, `security-headers.ts`, `gcs-media-storage.adapter.ts`, `terraform/`. En local (media de desarrollo) NO se reproduce (T2710): `GET /api/households/<id>/photo` 302 -> `/__dev/media/...` (mismo origen) 200.

## Pasos y petición real
1. «Ver foto» llama `showPhoto()` -> `api.getHouseholdPhotoBlob(id)` -> `send('/households/<id>/photo','GET')` = `fetch('/api/households/<id>/photo', {headers:{'X-Argos-Request':'1'}})` con `redirect: 'follow'` (por defecto).
2. Servidor (`household-photo.routes.ts`): `getHouseholdPhoto` responde `302 Location: <URL V4 firmada>`. Con driver GCS esa URL es `https://<bucket>.storage.googleapis.com/<clave>?X-Goog-...` (adaptador GCS, `getSignedUrl` v4, host virtual): OTRO ORIGEN.
3. El navegador sigue la redirección DENTRO del `fetch`. Ese salto cruza origen y es una petición `connect`.

## Causa raíz (cliente, no `HouseholdPhoto`/`scene-api` en lógica de negocio ni servidor)
- La CSP de producción (`security-headers.ts`) es `default-src 'self'; img-src 'self' data: https://<bucket>.storage.googleapis.com; ...`: el host del bucket se añade SOLO a `img-src` y `frame-src`. No hay `connect-src`, así que hereda `default-src 'self'` y `fetch`/XHR a `*.storage.googleapis.com` queda bloqueado por CSP; además el repositorio no define CORS en el bucket (`terraform/` sin `cors`), que sería el segundo bloqueo.
- El `fetch` rechaza con `TypeError`; `send()` lo captura (`catch`) y lanza `SceneApiError('ERR-INTERNAL-UNEXPECTED', 0)`; `HouseholdPhoto.showPhoto` -> `fail()` -> `sceneProblemMessage` muestra «Ocurrió un error inesperado. No se realizaron cambios parciales.» Coincide con el síntoma reportado y explica por qué `householdPhotoExists` (redirect `manual`, nunca sigue el salto) sí funciona y «Ampliar» (`<img src>`, regido por `img-src`, que sí admite el bucket) también.
- Por qué local no falla: el driver de desarrollo redirige a `/__dev/media/...` (mismo origen, `connect-src 'self'` lo admite).
- Confianza: alta por lectura (cadena completa verificada en código y CSP); no verificable contra el bucket real desde aquí (sin acceso a producción). Se ensaya en prueba con un `fetch` simulado que rechaza al cruzar de origen.

## Corrección (T2714)
No ampliar la CSP ni el CORS del bucket (superficie de seguridad, Nivel 2). La miniatura deja de descargar el objeto con `fetch`: se pinta con `<img src="/api/households/<id>/photo">` (propia ruta, `img-src` ya admite el host firmado), acotada por CSS a `THUMBNAIL_MAX_PX`, y un fallo de carga de la imagen muestra el mensaje en vez de quedar mudo. `HomeScene*` no se toca. Efecto: se pierde el reescalado por canvas (la miniatura se baja a tamaño completo, igual que ya hacía el `fetch`).
