# Research: Pulido Post-Pruebas Reales (Feature 017)

## R-1 — Catálogo de indicativos telefónicos (`[GH:#125]`, `REQ-UXC17-003`)

**Pregunta**: ¿librería estándar o dataset estático completo?

| Opción | Peso/Bundle | Mantenimiento | Política de dependencias |
|---|---|---|---|
| `libphonenumber-js` (metadatos `min`) | ≈ 80–150 KB según metadatos | Lo mantiene la comunidad; valida longitudes por país | **Dependencia nueva = Nivel 2** (autorización de Neo) |
| Dataset estático propio (ISO 3166-1 alfa-2, nombre en español, indicativo E.164; ≈ 240 filas) | ≈ 10–15 KB sin comprimir | Revisión manual esporádica; fuente: ITU-T E.164 / ISO 3166 (datos públicos) | Sin dependencia nueva (`NFR-017-003`) |

**Recomendación (`Q17-04`)**: dataset estático propio. La validación del número sigue siendo la de `phone-e164.ts` / `src/domain/emergency/phone.ts` (E.164 genérico, 8–15 dígitos); la librería solo aportaría validación por país, que hoy no se exige y que arriesgaría regresiones de `ERR-QR12-PHONE-INVALID`. Colombia (+57) y los frecuentes arriba; búsqueda tolerante a tildes (combobox accesible). Se documenta la fecha y la fuente del dataset en su cabecera para su mantenimiento. Si Neo prefiere librería, se registra como dependencia Nivel 2 y se ajusta T2362.

**Confirmación del Architect (T2360, 2026-12-01)**: `Q17-04` = **A** firmada por Neo (`spec.md`, «Decisiones recomendadas»; la casilla `[ ]` de T2300 en `tasks.md` es solo de gestión de Neo). R-1 queda **CONFIRMADA** sin cambio de fondo y coherente con `REQ-UXC17-002/003/004`, `NFR-017-003` (`package.json` intacto salvo `version` en T2390), ADR-017-07 y T2361/T2362. Precisiones que T2361/T2362 deben respetar:

- **Tamaño**: ISO 3166-1 tiene 249 códigos alfa-2; «≈ 240» es orientativo. La prueba de T2361 (1) fija una cuenta mínima razonable, no un número exacto, y exige ISO únicos y Colombia `+57`.
- **Sustituye, no se suma**: reemplaza la lista corta `PHONE_COUNTRIES` de `src/presentation/web/phone-e164.ts` (9 entradas, con «Estados Unidos o Canadá (+1)» fusionado y «Otro país»). El módulo conserva la composición/descomposición (`composeE164`/`splitE164`) y la clave del selector pasa a ser siempre el **ISO alfa-2** (nunca el indicativo), y «Otro país» (`OTHER`) se mantiene como salida para entrada libre con `+`.
- **EDGE-017-007**: países con prefijo compartido (`+1` EE. UU./Canadá/Caribe, `+7` Rusia/Kazajistán, etc.) son filas distintas por ISO; al **descomponer** un E.164 guardado se elige el prefijo más largo coincidente y, ante empate (p. ej. `+1`), el país por defecto de ese prefijo (EE. UU. para `+1`, Rusia para `+7`) sin perder el número. El número resultante se valida E.164 completo, igual que hoy.
- **Sin cambio de validación ni de contrato**: `phone-e164.ts` y `src/domain/emergency/phone.ts` no cambian reglas; `ERR-QR12-PHONE-INVALID` no regresa. Sin contratos nuevos ni compile.
- **Cabecera del dataset** (T2362): fecha y fuente (ITU-T E.164 / ISO 3166-1); nombres en español con orden alfabético tolerante a tildes en la búsqueda.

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
