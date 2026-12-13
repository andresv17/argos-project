# Inbox de Requerimientos — Feature 020 (Pulido UX, QR/Medios y Localización)

> **Origen:** GitHub Project #5 (`andresv17`) | **Total ítems:** 6 | **Generado:** 2026-12-03T13:12:37.893Z
> **Instrucción para Architect / Morpheus:** Lee cada requerimiento de este archivo como entrada funcional equivalente al prompt de Neo. Al redactar `tasks.md`, conserva la etiqueta `[GH:#N]` en el encabezado de cada bloque o User Story (o en las tareas `Txxx`) para habilitar la sincronización automática con GitHub Projects.

## Resumen

| ID | Prioridad | Área | Estado | Título |
| --- | --- | --- | --- | --- |
| [GH:#133] | P0 | - | Todo | [020] Correcciones UX en Mascotas y Tipis + insignia Beta visible en todo el portal |
| [GH:#134] | P1 | - | Todo | [020] Ficha de Mascota y QR: pestaña dedicada de QR con foto de mascota, aviso en Compartir y badge de estado dinámico |
| [GH:#135] | P1 | - | Todo | [020] Medios y Visor de Fotos: zoom y acciones en lightbox, tamaño de foto de perfil y eliminación de fotos |
| [GH:#136] | P1 | - | Todo | [020] Tooltips informativos en Solicitudes y Localización (zona horaria en síntomas + país de origen en teléfonos) |
| [GH:#142] | P1 | - | Todo | [020] Pulido responsive en móvil y escala de botones de acción (Editar, Compartir, Transferir, Eliminar) |
| [GH:#143] | P1 | - | Todo | [020] Ficha Clínica (Desparasitaciones, Salud), Invitaciones por correo y Pulido Modo Cuidador |

---

## Detalle de Requerimientos

### [GH:#133] [020] Correcciones UX en Mascotas y Tipis + insignia Beta visible en todo el portal
- **Prioridad:** P0 | **Área:** - | **Estado:** Todo | **Labels:** bug, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/133

## Objetivo
Resolver fricciones/bugs detectados en pruebas reales sobre Mascotas y Tipis, incorporar una insignia discreta de estado **Beta** visible en todo el portal, y mejorar la guía y validación previa al generar la escena del hogar.

### Alcance
1. **Toggle en botón `+` del riel de mascotas:** al pulsar `+` se abre el formulario para agregar mascota; al volver a pulsarlo debe cerrarse/ocultarse.
2. **Banner pegado al navegar desde `[NOMBRE-HOGAR]` → «Gestionar en Mis mascotas»:** el mensaje *«Ficha de XXXX en Mis mascotas»* debe limpiarse automáticamente al cambiar de pestaña o seleccionar otra mascota.
3. **Error al pulsar «Ver foto del hogar»:** diagnosticar y corregir el fallo que dispara *«Ocurrió un error inesperado. No se realizaron cambios parciales.»* al intentar visualizar la foto/escena del hogar.
4. **Insignia/texto `Beta` visible en todas las páginas:** añadir un indicador discreto y claro `Beta` en el cascarón compartido del portal (visible en todas las páginas) para comunicar que la plataforma está en fase Beta.
5. **Escena del hogar — guía y requisito mínimo de 1 mascota:**
   - En **«Para qué sirve la escena»**, agregar el texto guía: *«Te sugerimos cargar las fotos de tus mascotas antes de generarla.»*
   - Limitar la generación de escenas para que **solo esté habilitada cuando haya al menos una mascota agregada** (validación en UI con mensaje claro y validación en backend para evitar generar o consumir cuota sin mascotas).

### Hallazgos adicionales (Mascotas, Tipis y Estado de vacunación)
6. **Burbuja `Dueño` en vista de Tipis:** al consultar mascotas dentro de NOMBRE-HOGAR, la burbuja de `Dueño` aparece en color azul y rompe la coherencia visual; debe conservar el estilo neutro normal igual que en *Mis mascotas*.
7. **Eliminar `Dueño` redundante en «Estado de vacunación»:** al final del cuadro de *Estado de vacunación* vuelve a mostrarse el `Dueño`, lo cual sobra porque ya aparece junto a la foto de la mascota.
8. **Privacidad/alcance de alertas en Tipi ajeno:** al entrar a las mascotas de un Tipi ajeno, actualmente se muestran las alertas sanitarias de esas mascotas; revisar y restringir/ocultar las alertas que no correspondan al rol del visitante.

---

### [GH:#134] [020] Ficha de Mascota y QR: pestaña dedicada de QR con foto de mascota, aviso en Compartir y badge de estado dinámico
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/134

## Objetivo
Mejorar la claridad de la ficha de mascota, la visibilidad de la placa QR y la separación entre compartir una mascota vs. compartir varias desde Tipis.

### Alcance
1. **Mover QR a pestaña propia:** sacar la gestión/tarjeta de QR de «Compartir» y dejar **QR** como pestaña dedicada después de **Álbum**.
2. **Foto de la mascota en la ficha pública del QR (`/e/:token`):** incluir la foto principal de la mascota (si existe) en la tarjeta pública cuando el QR esté activo para facilitar su identificación visual en caso de extravío, sin exponer datos privados del dueño.
3. **Mensaje guía en «Compartir»:** agregar aviso visible indicando: *«Si quieres compartir la información de varias de tus mascotas, puedes hacerlo desde tu tipi.»*
4. **Badge dinámico de estado en el hero de la ficha:** reemplazar el texto fijo *«Perfil activo»* por estados reales según el expediente:
   - `Perfil activo` (estado normal)
   - `En memoria` (cuando `lifeStatus` es fallecida)
   - `Emergencia activa` (si tiene tarjeta/QR de emergencia encendida, opcional/prioritaria).

### Hallazgo adicional
5. **Resaltar «Vista previa del resumen»:** dar mayor jerarquía visual (estilo de botón/enlace destacado o badge) a *«Vista previa del resumen»* para que no pase desapercibido.

---

### [GH:#135] [020] Medios y Visor de Fotos: zoom y acciones en lightbox, tamaño de foto de perfil y eliminación de fotos
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/135

## Objetivo
Mejorar la experiencia del visor de imágenes y completar el ciclo de vida y visualización de fotos de usuario y de «Acerca de».

### Alcance
1. **Zoom y acciones en visor de fotos (lightbox):** permitir hacer zoom (controles `+`/`-`, rueda/pinch) y acciones (descargar, cerrar, navegar) al abrir fotos.
2. **Tamaño al abrir foto de perfil de usuario:** corregir que la foto de perfil en `Mi cuenta` se vea pequeña al abrirla, unificándola con el tamaño/resolución del visor de mascotas. Validar si ocurre, pasó una vez, pudo ser bug de momento.
3. **Permitir eliminar fotos:**
   - Eliminar foto de perfil del usuario en `Mi cuenta` (volviendo al avatar por defecto/iniciales).
   - Eliminar fotos subidas en «Acerca de» desde `/admin` (`AboutPanel`), limpiando almacenamiento y referencia.
4. **Bug en «Acerca de» (pie de foto):** corregir que en la web pública (`AboutPage`) **no se muestra el texto configurado debajo de la foto** aunque en `/admin` sí se permite cargar foto, texto principal y texto debajo de la foto.

### Hallazgos adicionales en Álbum
5. **Tope de carga simultánea en Álbum:** si el álbum solo permite 10 fotos por mascota, el selector y carga múltiple también deben limitarse a **máximo 10 fotos a la vez** (y acorde al cupo disponible).
6. **Ajustar mensaje de «Álbum lleno»:** cambiar el texto actual (*«10 de 10 fotos. Elimina alguna foto o guarda las fotos médicas en Historial / archivos.»*) eliminando *«o guarda las fotos médicas en Historial / archivos.»* para no sugerir ese desvío.
7. **Ocultar nombre de archivo en Álbum:** no mostrar el nombre de la foto en las tarjetas del álbum; mostrar únicamente la fecha.

---

### [GH:#136] [020] Tooltips informativos en Solicitudes y Localización (zona horaria en síntomas + país de origen en teléfonos)
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/136

## Objetivo
Hacer más comprensibles los tipos de solicitudes y eliminar valores fijos de localización en síntomas y teléfonos.

### Alcance
1. **Tooltips informativos en Solicitudes:** agregar iconos de ayuda accesibles (clicables en móvil y por teclado) explicando qué es cada tipo de solicitud (disputa de microchip, aprobación de propiedad, co-propiedad, invitación de Tipi, etc.).
2. **Zona horaria dinámica en síntomas:** dejar de fijar Bogotá; capturar y mostrar la hora en la zona horaria local del navegador del usuario (`Intl.DateTimeFormat().resolvedOptions().timeZone`) persistiendo en UTC.
3. **Códigos telefónicos por país de origen:** reemplazar la lista corta fija + *«Otro país»* por el catálogo estándar E.164/ISO, colocando **primero el país detectado de origen de la petición** (ej. cabecera `CF-IPCountry` o *locale* del navegador como respaldo, sin almacenar IP) y eliminar países comunes/frecuentes.

### Hallazgos adicionales en Localización
4. **Selector con opciones para Zona horaria:** en lugar de entrada libre/fija, ofrecer un selector con opciones claras (zonas IANA frecuentes/buscables) para que el usuario elija su zona horaria fácilmente.

---

### [GH:#142] [020] Pulido responsive en móvil y escala de botones de acción (Editar, Compartir, Transferir, Eliminar)
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** bug, enhancement, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/142

## Objetivo
Corregir los problemas de disposición, desbordamiento y escala detectados al usar el portal en móvil (`320 px` – `640 px`), y refinar el tamaño de los botones de acción y comportamiento del menú superior (web y móvil).

### Hallazgos en móvil
1. **Logo de Tipi en inicio / acceso y barra:** corregir que el logo de Tipi no aparezca en el inicio o salga diminuto a la izquierda.
2. **Cabecera móvil (notificaciones y perfil):**
   - Ajustar la ubicación de la campana de notificaciones y la foto/nombre de usuario para que no queden apiñados al costado izquierdo sin nombre. Tal vez mejor a la derecha como en computador.
   - Corregir el menú desplegable al hacer clic en la foto de perfil (`Mi perfil` / `Cerrar sesión`), que actualmente se sale de la pantalla por la izquierda.
3. **Riel de mascotas compacto en móvil:** cuando hay varias mascotas o alertas, el riel se alarga demasiado; hacerlo más compacto usando iconos/indicadores compactos en lugar de textos largos de alertas.
4. **Escala general en móvil:** reducir un poco el tamaño general (tipografía, paddings y tarjetas) para aprovechar mejor el ancho móvil sin perder legibilidad ni accesibilidad táctil.

### Botones de acción y Menú superior (Web y Móvil)
5. **Reducir fuente y tamaño de botones en la ficha (`Editar`, `Compartir`, `Transferir propiedad` y `Eliminar`):** hacerlos un poco más compactos y estéticos tanto en web como en móvil, con una escala visual similar al tamaño de fuente y burbuja de `Dueño:` (cuidando área táctil mínima accesible).
6. **Menú superior no fijo en móvil:** actualmente la barra superior se queda fija (`sticky`) al hacer scroll, restando espacio útil en móvil.
   - **Opción principal (recomendada, posible por CSS):** mantener `static` en móvil (se mueve con la página) y `sticky` solo en escritorio (`md:sticky`).
   - **Alternativas si se prefiere comportamiento uniforme:** A: Desfijar la barra en todas las resoluciones B: Aplicar desvanecimiento progresivo proporcional al porcentaje de scroll (50 % de scroll = 50 % transparencia, 75 % = 75 %, fin de página = 100 % transparente / sin bloquear clics). Opción B suena novedosa, interesante, no cuento con referencias para saber si serviría, tal vez desde el 25% de transparencia anular clics para no pulsar por error.

---

### [GH:#143] [020] Ficha Clínica (Desparasitaciones, Salud), Invitaciones por correo y Pulido Modo Cuidador
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** area:ux-ui, area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/143

## Objetivo
Resolver mejoras de usabilidad, edición clínica, invitaciones por correo, alineación de formularios y pulido visual/textual en **Modo Cuidador**.

### Alcance
1. **Edición de registros antiguos (ej. Desparasitaciones):** habilitar la edición de registros históricos de desparasitación (y verificar consistencia con el resto de pestañas clínicas).
2. **Renombrar «Parámetros» por «Salud»:** dentro de la sección *Registro* de la ficha de mascota, cambiar la etiqueta/pestaña **Parámetros** a **Salud**.
3. **Evitar salto de scroll al cambiar entre pestañas de mascota:** si el usuario baja en la página de mascota y cambia de *Registro* a *Propietarios* o *Modo cuidador*, la página salta hacia arriba (a diferencia de *Compartir*, que se mantiene estable); preservar la posición de scroll / altura de pestañas.
4. **Invitar usuarios también por correo electrónico (búsqueda directa, sin envío de email):** así como se agrega un colaborador por nombre de usuario, permitir buscar y agregar por correo electrónico cuando no se conozca el `username` (en Tipis / co-propiedad / cuidadores).
5. **Alineación en «Cambiar contraseña»:** igualar la altura/estructura de las etiquetas de los campos (actualmente un texto largo desnivela la altura de las cajas de texto frente a *«Contraseña actual *»*).
6. **Pulido integral de «Modo Cuidador»:**
   - **Quitar texto de fecha/zona fija:** eliminar *«Hora de Bogotá · YYYY-MM-DD»* en Modo Cuidador.
   - **Corregir espaciado entre tarjetas:** reducir el espacio excesivo entre *«Historial de rutinas»* y *«Rutinas de cuidado»* para igualarlo al resto de tarjetas.
   - **Tooltip y jerarquía de títulos en Cuidadores:**
     - Agregar un tooltip junto al texto *«Para dar acceso, el cuidador debe ser miembro activo de un Tipi con rol Cuidador y tener esta mascota asignada.»* explicando que el cuidador debe tener cuenta creada en la plataforma y haber sido agregado previamente al Tipi con rol **Cuidador**.
     - Cambiar el título de la tarjeta superior a **«Cuidadores registrados en tu tipi»** y dejar *«Qué puede hacer cada cuidador»* como **subtítulo**.
     - Cambiar la sección inferior *«Enlaces temporales»* a **«Enlaces temporales para cuidadores no registrados»**.

---
