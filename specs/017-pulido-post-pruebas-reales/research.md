# Research: Pulido Post-Pruebas Reales (Feature 017)

## R-1 — Catálogo de indicativos telefónicos (`[GH:#125]`, `REQ-UXC17-003`)

**Pregunta**: ¿librería estándar o dataset estático completo?

| Opción | Peso/Bundle | Mantenimiento | Política de dependencias |
|---|---|---|---|
| `libphonenumber-js` (metadatos `min`) | ≈ 80–150 KB según metadatos | Lo mantiene la comunidad; valida longitudes por país | **Dependencia nueva = Nivel 2** (autorización de Neo) |
| Dataset estático propio (ISO 3166-1 alfa-2, nombre en español, indicativo E.164; ≈ 240 filas) | ≈ 10–15 KB sin comprimir | Revisión manual esporádica; fuente: ITU-T E.164 / ISO 3166 (datos públicos) | Sin dependencia nueva (`NFR-017-003`) |

**Recomendación (`Q17-04`)**: dataset estático propio. La validación del número sigue siendo la de `phone-e164.ts` / `src/domain/emergency/phone.ts` (E.164 genérico, 8–15 dígitos); la librería solo aportaría validación por país, que hoy no se exige y que arriesgaría regresiones de `ERR-QR12-PHONE-INVALID`. Colombia (+57) y los frecuentes arriba; búsqueda tolerante a tildes (combobox accesible). Se documenta la fecha y la fuente del dataset en su cabecera para su mantenimiento. Si Neo prefiere librería, se registra como dependencia Nivel 2 y se ajusta T2362.

## R-2 — Lightbox (`[GH:#122]`, `Q17-03`)

Se evalúan librerías de lightbox frente a un componente propio. El caso es acotado (abrir una imagen ya autorizada, cerrar con `Escape`/clic, foco contenido). Un `dialog` propio evita dependencia y el riesgo de CSP (`blob:`). Se reutiliza el `alert-dialog-focus.ts`/`dialog-focus.ts` existentes. Decisión: propio.

## R-3 — Estado en URL (`[GH:#121]`, `Q17-01`)

Query params sobre la ruta canónica existente (`/?pet=<uuid>`, 016) en vez de rutas anidadas: no obliga a reescribir el enrutado, es compatible con enlaces de notificaciones y permite lista cerrada de valores. `push` por pestaña, `replace` por subsección para no inflar el historial. Prohibido interpretar valores como rutas o HTML.

## R-4 — Cierre de calendario (`[GH:#126]`)

Auditar los selectores de fecha de los formularios de registro (peso, vacunas, síntomas, etc.): un único hook/componente cierra el popover al elegir y devuelve el foco al disparador. Sin dependencias nuevas.

## R-5 — Hora del síntoma (`[GH:#126]`, `Q17-02`)

Alternativa A (recomendada): `occurredTime` `HH:mm` nullable junto a la fecha existente. Alternativa B: convertir la fecha en `timestamp` (rompe orden, respaldo y registros previos). A es aditiva y reversible.

## R-6 — Causas candidatas del error genérico (`[GH:#119]`)

El `detailTemplate` «Ocurrió un error inesperado. No se realizaron cambios parciales.» vive en los catálogos 001/002/004. Candidatas: errores de dominio lanzados sin código, rutas sin mapeo, `409`/`412` traducidos al genérico, carreras de dos pestañas. `/keymaker` las confirma con pruebas rojas; el Architect no las asume.
