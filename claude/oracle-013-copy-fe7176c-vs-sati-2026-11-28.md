# Acta Oracle — copy fe7176c vs tabla /sati (Bloque B), 2026-11-28
Rama 013-portal-admin-tipis-legal, HEAD fa4424a. Solo lectura. Rutas bajo src/presentation/. Líneas de HEAD (fe7176c no desplazó líneas).

## Resumen: 48 filas -> 31 aplicadas / 4 parciales / 13 no aplicadas; 0 cambios no pedidos.

## 1. Por fila
- scene-view.ts (8): aplicadas :47 :93 :207 :269 :286. NO: :302 («Solo el propietario del Tipi o un administrador puede crear la imagen.»), :321, :322 (siguen con «del Tipi» / «de este Tipi»).
- SceneBlock.tsx (2): :110 y :133 SÍ.
- SceneConsent.tsx (4): :58 :62 :109 :137 SÍ.
- scene-notice.ts (7): SÍ :32 :34 :60 :61 :67. NO :21 (NOTICE_INTRO sigue «Tipi envía imágenes…»), :69 (sigue «imagen generada del Tipi»).
- HouseholdPhoto.tsx (11): SÍ :76 :78 :91 :98 :113 :118 :252 :253. PARCIAL :66 («Foto del hogar»; tabla y Neo «Foto del Hogar», solo mayúscula), :80 («de referencia del hogar»; tabla «de tu hogar»), :94 (quitó «foto del Tipi» pero conserva «propietario del Tipi»; tabla «propietario»).
- ShareLinks.tsx (7): SÍ :350. NO :102, :127, :232, :235, :342, :516 (todos conservan «del Tipi»).
- HouseholdsPage.tsx :440: NO.
- role-help.ts :79: PARCIAL. Real: «Un enlace de Tipi incluye solo tus mascotas asignadas a él.»; tabla: «El enlace incluye solo las mascotas de ese Tipi que sean tuyas.» (redacción distinta, intención SOBRA-TIPI cumplida a medias).
- household-limit.ts :12: SÍ.
- account-deletion-google.ts :23: NO (sigue «elimina esos Tipis»).
- parameters-view.ts :49 :71 :72 :110: SÍ.
- SceneParameterEditors.tsx :299: SÍ.

## 2. Cambios no pedidos
Ninguno. Las 35 líneas de fe7176c están todas en la tabla (role-help :79 y HouseholdPhoto :66/:80/:94 con redacción distinta, ver parciales). fa4424a solo toca tests (15 archivos).

## 3. Criterio de Neo
- «hogar» para espacio físico (foto/consentimiento/aviso): CUMPLE en SceneConsent, scene-notice, HouseholdPhoto, scene-view :269, admin.
- «Tipi» solo como entidad / sin repetir: CUMPLE PARCIAL, quedan 13 filas sin aplicar con «Tipi» redundante (no vulnera el criterio de fondo, es copy residual).
- NOTICE_VERSION '3' (scene-notice.ts:16) y NOTICE_GLOBAL_VERSION '3-global' (:19): INTACTOS.
- D1 scene-view.ts:362 `tipi-hogar-`: INTACTO.
- Legal (content/legal): sin cambios (no figura en fe7176c ni en fa4424a).

## 4. Textos literales de Neo
- «Hubo cambios en tu Tipi o en tus mascotas.» (scene-view:46) + «Puedes volver a generarlo para ver los cambios.» (:47): PRESENTES.
- «Generaciones restantes este mes: N de M. Se renuevan el …» (scene-view:29-30): PRESENTE (plantilla).
- «Crear imagen» (scene-view:207, :286): PRESENTE.
- «Consentimiento para la escena» (SceneConsent:49) y «…foto de tu hogar y los avatares de tus mascotas…» (:58): PRESENTES.
- «Es opcional: sirve de referencia…» (HouseholdPhoto:68): presente sin cambio. Etiqueta «Foto del hogar» (:66) vs «Foto del Hogar» de Neo: diferencia de mayúscula.
- «Ya hay una foto guardada» (:76), «Ver foto» (:85), «Elegir foto» (:113): PRESENTES.

## 5. Veredicto: CUMPLE CON RESERVAS
Criterio de Neo y todos los textos literales cumplidos; invariantes (versiones, D1, legal) intactos. Reservas: 13 filas no aplicadas y 4 parciales de la tabla (ver arriba). Si Neo exigió la tabla íntegra, completar esas 17 filas; si solo el criterio, es aceptable.
