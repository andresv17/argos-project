# T2755a — Saneo EXIF/GPS de la foto principal de la mascota (acta de verificación en disco)

Fecha: 2026-12-03 · Autor: `/keymaker` (revisión de `/rama` en T2758) · Insumo de T2755 (INV-020-003, R20-04). Solo lectura de código; sin tocar bucket ni base real.

## 1. Qué es «la foto principal»
`pets.avatar_object_id` (clave `pets/{petId}/avatar/{uuid}`; `GET/PUT/DELETE /pets/{petId}/avatar`). El álbum (`pets/{petId}/photos/…`) NO entra.

## 2. Hallazgos verificados en disco
| Punto | Evidencia | Resultado |
|---|---|---|
| Subida de la foto principal | `src/application/use-cases/avatar-use-cases.ts` `PutAvatarUseCase`: valida tamaño (512 KiB), firma (`detectMediaType`) y mime; `media.storage.put(key, bytes, mime)` con los bytes EXACTOS del cliente. No llama a `stripImageMetadata`. | El servidor NO sanea EXIF/GPS al subir. |
| Cliente | `AvatarCropper.tsx` dibuja en un `canvas` de 512x512 y sube la salida: el flujo de la UI re-codifica y no lleva EXIF. | Solo protege a quien sube por la UI; un cliente de API puede subir el original con GPS. |
| Álbum / archivos clínicos | `media-use-cases.ts`: sin `stripImageMetadata` (fuera de alcance de esta ruta). | n/a |
| Saneador existente | `src/domain/images/image-metadata-stripper.ts` `stripImageMetadata` (lista blanca por contenedor, sin decodificar píxeles, tope de iteraciones, trunca cola, rechaza PNG/WebP animados; `ok:false` = ausente). | Existe y está probado (`cov18-image-metadata-stripper.spec.ts`, `t847`). |
| Uso del saneador al LEER la foto de mascota | `shared-view-use-cases.ts` `GetSharedPetAvatarUseCase` (enlace veterinario, 011/T1535): detecta tipo por firma, `stripImageMetadata` en cada lectura, 404 uniforme si falla. | Patrón de «sanear al vuelo» ya vigente en producción para la foto de la misma mascota. |
| Marca de «saneada» en BD | No existe columna ni bandera. | No se puede distinguir una foto saneada de una legada. |

## 3. Fotos legadas sin sanear
Todas las fotos principales subidas hasta hoy están sin sanear en el servidor (el servidor nunca las saneó). No hay marca en BD ni acceso al bucket real desde este entorno: el conteo exacto NO es obtenible en disco; el cota superior es el número de mascotas con `avatar_object_id` no nulo (consulta de solo lectura que puede correr Neo/`/link` en producción). Las del flujo de UI (canvas) probablemente no llevan EXIF, pero no está garantizado.

## 4. Decisión
`stripImageMetadata` ya existe: NO hace falta un pipeline nuevo ni migración. Decisión: **servir saneado al vuelo** en `GET /emergency/{token}/photo`, reutilizando `stripImageMetadata` en cada lectura (patrón de `GetSharedPetAvatarUseCase`), tipo por firma (no por el `contentType` almacenado), sin SVG, y **falla cerrada** (404 uniforme) si el saneado falla. No se toca la subida (`PutAvatarUseCase`) ni se migra: cambiar la subida afecta a 004/011 y el saneado al leer cubre también las fotos legadas. Con esto se cumple INV-020-003 sin nuevo pipeline.

## 5. Riesgos residuales (para `/rama` y Neo)
1. Sin saneado en la subida, la foto original (con GPS) sigue guardada en el bucket y la sirven otras rutas autenticadas (`GET /pets/{id}/avatar`, dueños/cuidadores). Pregunta de producto/seguridad Q-B1 en el reporte: ¿se abre una tarea futura para sanear en `PutAvatarUseCase` (y, opcionalmente, migrar las legadas)?
2. El saneador por lista blanca no re-codifica: elimina EXIF/XMP/ICC/comentarios y cola de datos, pero también la orientación EXIF; una foto original de móvil sin recorte podría verse girada en la ficha pública. Las del recorte de la UI no tienen ese problema.
3. Costo por lectura: el recorrido del saneador es O(bytes) con tope de 512 KiB (avatar) y sin decodificar píxeles; la ruta pública ya tiene límite por IP (2 aciertos por visita con foto). No se añade caché en esta tarea (la tarea T2755 habla de «caché acotada»; se evalúa en T2755 si hiciera falta; ver su acta en el log).
