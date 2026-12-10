# Inbox de Requerimientos — Feature 022 (Integración LLM e IA)

> **Origen:** GitHub Project #5 (`andresv17`) | **Total ítems:** 7 | **Generado:** 2026-12-07T17:51:09.777Z
> **Instrucción para Architect / Morpheus:** Lee cada requerimiento de este archivo como entrada funcional equivalente al prompt de Neo. Al redactar `tasks.md`, conserva la etiqueta `[GH:#N]` en el encabezado de cada bloque o User Story (o en las tareas `Txxx`) para habilitar la sincronización automática con GitHub Projects.

## Resumen

| ID | Prioridad | Área | Estado | Título |
| --- | --- | --- | --- | --- |
| [GH:#157] | P0 | - | Todo | [022] Bug: Error «No se pudo cargar tu perfil. Inténtalo de nuevo.» al abrir el perfil en /admin |
| [GH:#27] | P1 | - | Todo | [022] Integrar IA para consultar datos clínicos y registros de la mascota (Dueño) |
| [GH:#154] | P1 | - | Todo | [022] Permitir agregar foto de perfil de la mascota al crearla |
| [GH:#28] | P2 | - | Todo | [022] Perfil y funciones de Veterinario + consulta a IA sobre la mascota |
| [GH:#34] | P2 | - | Todo | [022] Botón de sugerencias de usuarios con clasificación por IA (texto + foto) |
| [GH:#151] | P2 | - | Todo | [022] Desacoplar la marca «Tipi» del concepto funcional de hogar/casa en la interfaz (término temporal: «Manada») |
| [GH:#155] | P2 | - | Todo | [022] Pulido UX/UI y rendimiento: alineación en Registro, foco en /admin Parámetros, icono en Mis Mascotas y caché en Acerca de |

---

## Detalle de Requerimientos

### [GH:#157] [022] Bug: Error «No se pudo cargar tu perfil. Inténtalo de nuevo.» al abrir el perfil en /admin
- **Prioridad:** P0 | **Área:** - | **Estado:** Todo | **Labels:** bug, area:auth-admin
- **URL:** https://github.com/andresv17/argos-project/issues/157

## Problema
En el portal `/admin`, al abrir la vista/sección de **Perfil**, la carga falla mostrando el mensaje:
> **Error** No se pudo cargar tu perfil. Inténtalo de nuevo.

## Objetivo
Diagnosticar y corregir la causa raíz del fallo al cargar el perfil propio del administrador (p. ej. endpoint `/api/admin/me`, resolución de `person_id`/sesión o respuesta de API) para que el perfil cargue de forma confiable.

## Criterios de aceptación
- [ ] Al abrir el perfil en `/admin` con una sesión administrativa válida, los datos del perfil cargan sin error.
- [ ] Existen pruebas automatizadas que cubren el caso de carga exitosa y los casos de error reales.

---

### [GH:#27] [022] Integrar IA para consultar datos clínicos y registros de la mascota (Dueño)
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** area:ia
- **URL:** https://github.com/andresv17/argos-project/issues/27

### Objetivo
Permitir al dueño hacer preguntas en lenguaje natural a una IA sobre el historial clínico, peso, vacunas y evolución de su mascota.

### Alcance y comportamiento esperado
- **Ubicación en la interfaz (por definir):** evaluar dónde quedará esta sección (por ejemplo, al lado de **Historial / archivos** en Mascotas y/o al lado de **Escena** en los hogares/manadas).
- **Formato de interacción:** debe funcionar tipo **chatbot**, donde el usuario pueda escribir preguntas e ir recibiendo respuestas en lenguaje natural.
- **Cuotas y control de abuso:** definir algún tipo de cuota para evitar que el usuario la utilice de forma infinita.
- **Restricción de dominio:** la IA debe responder **únicamente** sobre información relacionada con las mascotas, evitando que se use para otras actividades fuera de contexto.
- **Estrategia técnica y costos (por definir):** como idea inicial se planteó vectorizar la data con Vertex y cargarla en BigQuery para usarla como RAG, pero tiene el contra de generar costo por vectorizar y costo por consultar. Por ello, se debe definir la mejor opción al **menor costo posible (preferiblemente costo cero)**.
- **Control desde `/admin`:** la función debe ser habilitable/deshabilitable desde `/admin`, al igual que la generación de escenas; cuando esté deshabilitada, debe mostrar en la interfaz que se encuentra deshabilitada de la misma forma que en generación de escenas.

### Contexto técnico
- `specs/005-album-archivos-clinicos` define `ClinicalSummary` explícitamente como el *read-model* de entrada para la IA de Fase 5.

### Criterios de aceptación
- [ ] Queda definida la ubicación definitiva del chatbot en la UI y la estrategia de menor costo para consultar `ClinicalSummary`.
- [ ] El dueño autenticado puede consultar en lenguaje natural sobre sus mascotas dentro de la cuota configurada.
- [ ] Las consultas fuera del dominio de mascotas son rechazadas/redirigidas de forma amigable sin exponer datos de terceros.
- [ ] Existe interruptor en `/admin` para habilitar/deshabilitar la función, reflejando el estado deshabilitado en el portal.

---

### [GH:#154] [022] Permitir agregar foto de perfil de la mascota al crearla
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/154

## Contexto
Actualmente, al crear una nueva mascota no se ofrece la opción de cargar su foto de perfil directamente en el formulario de creación, obligando al usuario a crearla primero y subir la foto después.

## Objetivo
Permitir seleccionar/subir una foto de perfil opcional (con recorte/encuadre o validación estándar de medios y saneo EXIF) directamente durante el flujo de creación de la mascota.

## Criterios de aceptación
- [ ] El formulario de creación de mascota incluye un selector opcional de foto de perfil.
- [ ] La foto pasa por las mismas validaciones de tamaño/formato y saneo EXIF que el flujo de edición de avatar de mascota.
- [ ] Crear la mascota sin foto sigue funcionando sin fricción.

---

### [GH:#28] [022] Perfil y funciones de Veterinario + consulta a IA sobre la mascota
- **Prioridad:** P2 | **Área:** - | **Estado:** Todo | **Labels:** area:dominio, area:ia, needs-decision
- **URL:** https://github.com/andresv17/argos-project/issues/28

### Objetivo
- Definir el perfil y las funciones de **Veterinario** (en `005` el veterinario accede únicamente por link con token, sin cuenta).
- Habilitar que el veterinario pueda consultar a la IA información clínica de la mascota compartida.
- Como continuación de **#27**, al acceder al link compartido debe disponer de un **chatbot** donde pueda consultar los datos de la mascota o mascotas incluidas en ese enlace, cumpliendo exactamente las mismas reglas de **#27** (cuotas, restricción temática únicamente a mascotas, estrategia de bajo/cero costo y aislamiento estricto al alcance del token compartido).

### Control en `/admin` y decisión pendiente
- Debe existir un **interruptor separado en `/admin`** para habilitar o deshabilitar la consulta IA para veterinarios (independiente del interruptor para dueños de #27).
- **Por validar (`needs-decision`):** definir si cuando la función está deshabilitada en `/admin` vale la pena mostrar el aviso de «deshabilitada» en el enlace compartido del veterinario o simplemente no mostrar la sección.

### Criterios de aceptación
- [ ] Queda definido el alcance del perfil/vista de Veterinario en el acceso por token.
- [ ] El veterinario con enlace válido puede consultar a la IA únicamente sobre la(s) mascota(s) autorizadas en ese token.
- [ ] Existe interruptor independiente en `/admin` y queda resuelto el comportamiento visual cuando la función está deshabilitada.

---

### [GH:#34] [022] Botón de sugerencias de usuarios con clasificación por IA (texto + foto)
- **Prioridad:** P2 | **Área:** - | **Estado:** Todo | **Labels:** area:ux-ui, area:ia
- **URL:** https://github.com/andresv17/argos-project/issues/34

## Requerimiento: Botón de Sugerencias con Operadores (Mascotas), Clasificación IA y Gestión en `/admin`

### Objetivo
Permitir a los usuarios enviar sugerencias, ideas o reportes desde un botón dedicado en el portal, con una experiencia cercana protagonizada por las 4 mascotas del equipo, clasificación automática con IA (agrupación de similares + categoría) y gestión completa desde `/admin`.

---

### 1. Acceso y Pantalla de Sugerencias (Portal principal)
- **Botón visible** en el portal (ej. en nueva sección aparte de Mascotas, Hogares/Manadas, Respaldo, Perfil), antes de **Acerca de**, que abre la vista/modal de **"Sugerencias"**.
- **Cabecera visual:**
  - Foto definida de las **4 mascotas en una oficina parametrizable desde `/admin`** (`EquipoCompleto`).
  - Texto visible: *"Uno de nuestros operadores tomará tu requerimiento (a cambio de pollito)"* (parametrizable desde `/admin`).
- **Formulario:**
  - Caja de texto para escribir la sugerencia (con límite razonable de caracteres y validación de vacío).
  - *(Opcional si aplica)* Adjuntar captura/imagen de apoyo.
  - Botón de **Enviar**.

---

### 2. Confirmación con Operador Aleatorio (Mascota + Foto + Mensaje)
Al enviar el requerimiento, seleccionar uno de varios **operadores** (aleatorio o rotativo, con fotos parametrizables) mostrando **su foto dedicada** y su mensaje correspondiente (parametrizables):

1. **Mara:**
   *"¡Tienes suerte! Mara tomó tu requerimiento. Es la más juiciosa del equipo y lleva todos sus deberes al día. Tu idea ya está anotada en su libreta y priorizada para revisión inmediata."*
2. **Munchies:**
   *"¡Ups! Tu requerimiento cayó en manos de Munchies. El pillo oficial de la oficina. Entre lanzar bolas de papel y sabotear teclados, promete revisar tu sugerencia… en cuanto termine su ronda de travesuras."*
3. **Pancho:**
   *"¡Genial! Pancho recibió tu requerimiento. Tiene toda la actitud del mundo para ayudarte, pero tenle paciencia: si pasa alguien a saludarlo o ve otro perrito, tu idea quedará en pausa unos minutos."*
4. **Mota:**
   *"¡Listo! Mota (y su humano) tienen tu requerimiento. Es algo tímida con los extraños y solo atiende desde su puesto favorito: las piernas de su papá. Ya está maullando las instrucciones para procesarlo."*

- La cantidad de operadores puede subir o reducirse a futuro, por lo que debe ser ajustable desde configuración/`/admin`. Las fotos cargadas tienen el nombre de cada uno.
- Si se decide que la clasificación de IA termina en la misma respuesta (depende del punto 3), mostrar de forma sutil bajo qué categoría quedó (ej. *"Clasificado como: Nueva funcionalidad"*). Si se decide que se procesa asíncrono, mostrar el mensaje del operador de inmediato sin hacer esperar al usuario sin clasificación.

---

### 3. Procesamiento y Clasificación con IA (`pgvector` + LLM)
- **Vectorización en Neon (`pgvector`):** cada sugerencia o grupo de requerimientos almacena su *embedding* generado vía Vertex AI / Gemini directamente en PostgreSQL (Neon), sin necesidad de enviar todo el historial en el prompt.
- **Flujo en 2 pasos al recibir una sugerencia:**
  1. **Pre-filtrado vectorial:** generar el *embedding* de la sugerencia y consultar en `pgvector` únicamente los **Top 3–5 grupos existentes** más cercanos por similitud coseno (sobre un umbral mínimo).
  2. **Análisis en una sola llamada al LLM** para:
     1. **Asignar una categoría** dentro del catálogo fijo:
        - `Nueva funcionalidad`
        - `Mejora UX/UI`
        - `Error / Falla`
        - `Seguridad / Privacidad`
        - `Otro`
     2. **Confirmar duplicados / similares:** comparar únicamente contra esos **Top 3–5 candidatos** (si los hay) para confirmar si pertenece a un grupo existente y agruparlo (incrementando el contador de demanda/solicitudes de ese grupo) o crear un grupo nuevo.
     3. **Generar un título/resumen corto** para facilitar la lectura en `/admin`.
- **Control de costos y límites:** rate limit por usuario para evitar spam/abuso de tokens y salida estructurada en JSON compacto (`max_tokens` acotado).
- **Privacidad:** no enviar datos personales del usuario (nombre, correo, mascotas) ni al modelo de *embeddings* ni al LLM; enviar únicamente el texto de la sugerencia y los resúmenes de los candidatos encontrados.

---

### 4. Gestión en el Portal `/admin` (dependencia de Feature 008)
- Sección **"Sugerencias"** en `/admin` (ya existente; ajustar al contenido de este issue) con:
  - Listado y filtros por **Estado**, **Categoría**, **Prioridad** y **Antigüedad** (fecha de creación).
  - Visualización de requerimientos **agrupados por similitud** (cuántos usuarios pidieron lo mismo y acceso a los textos originales).
  - **Edición de estado:**
    - `Pending Review` (inicial)
    - `Duplicate / Grouped` (fusionado con otro)
    - `Planned` (aprobado para futuro)
    - `In Progress` (en desarrollo)
    - `Done` (entregado)
    - `Declined` (descartado)
  - **Edición de prioridad** (`P0`..`P3`), categoría manual (si la IA falló) y título público curado.
  - Gestión/carga de las fotos de cabecera y de los 4 operadores (almacenadas en GCS / assets configurables).

---

### 5. Zona pública: "En esto estamos trabajando"
- Bloque visible para los usuarios (debajo del formulario de sugerencias o en un banner **"Próximas funcionalidades"**) que muestre únicamente los requerimientos marcados en `/admin` como **`Planned`** o **`In Progress`**, usando el **título público curado** (nunca el texto crudo ni datos del autor) y su categoría.

---

### 6. Autenticación, Cuotas, Control Anti-Spam y Habilitación
- **Acceso exclusivo con sesión:** solo usuarios autenticados pueden ver el formulario y enviar sugerencias (bloquear envíos anónimos con `401`).
- **Límite por tiempo (anti-spam):** máximo **2 sugerencias por día** (parametrizable en `/admin`) por cuenta de usuario.
- **Tope de sugerencias activas:** máximo **5 sugerencias en estado `Pending Review`** (parametrizable en `/admin`) simultáneas por usuario; el cupo se libera conforme `/admin` cambie su estado (`Planned`, `In Progress`, `Done` o `Declined`).
- **Mensajes diferenciados al alcanzar un límite** (en el tono del equipo, sin errores técnicos genéricos):
  - **Al llegar al límite diario:** *"¡Uf! Hoy ya enviaste "N" sugerencias y nuestros operadores se fueron a comerse su pollito. Vuelve mañana para enviarnos más ideas."*
  - **Al llegar al tope de pendientes (5 activas):** *"Ya tienes 5 sugerencias en la bandeja de revisión de nuestros operadores. Apenas el equipo revise alguna, se te liberará espacio para enviar una nueva."*
- **Liberación de cupo en sugerencias agrupadas:** cada envío de un usuario queda vinculado a un grupo de requerimiento. Si dos usuarios reportan la misma idea y la IA los agrupa en una sola tarjeta para `/admin`, a ambos les consume 1 de sus 5 cupos pendientes mientras ese grupo siga en `Pending Review`. En cuanto `/admin` cambie el estado del grupo (`Planned`, `In Progress`, `Done` o `Declined`, o en su caso se resuelva el grupo destino si pasó a `Duplicate / Grouped`), el cupo se libera automáticamente para todos los usuarios vinculados a él.
- **Habilitación de funcionalidad en `/admin`:** al igual que con la generación de imágenes, esta función debe poderse habilitar o deshabilitar desde el portal `/admin`. Solo que en este caso, cuando esté deshabilitada, **no debe mostrarse con mensaje en gris**, sino **ocultar por completo la pestaña/sección en la web**.

---

### Recursos iniciales en el repositorio
- Las fotos necesarias se encuentran en la carpeta `FotosSugerencias/` en la raíz del proyecto (`EquipoCompleto.jpeg`, `EquipoMara.jpeg`, `EquipoMunchies.jpeg`, `EquipoPancho.jpeg`, `EquipoMota.jpeg`). Una vez organizadas en su ubicación definitiva (GCS / assets), se puede eliminar dicha carpeta.

---

### [GH:#151] [022] Desacoplar la marca «Tipi» del concepto funcional de hogar/casa en la interfaz (término temporal: «Manada»)
- **Prioridad:** P2 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, needs-decision
- **URL:** https://github.com/andresv17/argos-project/issues/151

## Problema
Actualmente la plataforma utiliza **«Tipi»** tanto como nombre de la **marca** como para referirse al **espacio/hogar compartido** donde se agrupan mascotas y cuidadores (*«Tus Tipis»*, *«Crear Tipi»*, *«Sin Tipi asignado»*). Esto genera fricción cognitiva en usuarios nuevos, quienes no intuyen de inmediato que «un Tipi» equivale a una casa u hogar.

## Objetivo
Manteniendo la marca **Tipi** (o su eventual evolución), **desacoplar el concepto funcional** reemplazando el término «Tipi» en las pantallas de uso cotidiano por un sustantivo claro e intuitivo: temporalmente **«Manada»**.

### Ejemplos concretos de ajuste de textos (copy)
- **Crear un Tipi** → *«Crea tu Manada»*
- **Gestionar Tipis / Mis Tipis** → *«Gestiona tus Manadas»* / *«Mis Manadas»*
- **Invitaciones de Tipi recibidas** → *«Invitaciones para unirte a Manadas»*
- **Descripción actual de Gestionar Tipis:**
  - *Antes:* «Gestiona los espacios compartidos donde viven tus mascotas. Invita a cuidadores, administra permisos y coordina su bienestar.»
  - *Propuesta:* «Las manadas son los espacios compartidos donde viven las mascotas. Invita a cuidadores, administra permisos y coordina su bienestar.»
- **Regla tipográfica (mayúscula vs. minúscula):** definir el criterio para cuándo va con **«M» mayúscula** (títulos, botones, etiquetas de entidad propia) y cuándo en **minúscula** (*«las manadas son...»*, uso genérico en párrafos) para mantener coherencia en toda la app.

## Alcance
1. **Decisión de producto (`needs-decision`):** el término que reemplazará a «Tipi» como entidad de hogar/grupo en la interfaz será temporalmente **Manada**. Centralizar el término en constantes/tokens de UI para que sea fácilmente reemplazable si luego se cambia por otro.
2. **Actualización de copy en UI y `/admin`:** reemplazar las referencias funcionales en pestañas, botones, formularios, avisos, tooltips, notificaciones y textos de ayuda (conservando `BRAND_NAME = 'Tipi'` donde corresponda a la marca).
3. **Pruebas y documentación:** actualizar las aserciones literales en pruebas unitarias y E2E que esperan la palabra «Tipi» como sinónimo de hogar, sin necesidad de cambiar el modelo de backend (`households`).

## Criterios de aceptación
- [ ] Ninguna pantalla de uso cotidiano usa «Tipi» para referirse al espacio/hogar compartido; todas usan el término centralizado («Manada» / «manada» según criterio definido).
- [ ] La marca «Tipi» (`BRAND_NAME`) se conserva intacta donde corresponde a la identidad del producto.
- [ ] Cambiar el término en el futuro requiere editar una única fuente/configuración sin refactorizaciones dispersas.

---

### [GH:#155] [022] Pulido UX/UI y rendimiento: alineación en Registro, foco en /admin Parámetros, icono en Mis Mascotas y caché en Acerca de
- **Prioridad:** P2 | **Área:** - | **Estado:** Todo | **Labels:** bug, enhancement, area:ux-ui, area:auth-admin, area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/155

## Alcance consolidado

### 1. Alineación de columna izquierda en Registro e Iniciar sesión
- **Problema:** En **Registrar cuenta**, al ser más alto el formulario de la derecha, el texto de la columna izquierda se centra verticalmente y empieza mucho más abajo que en **Iniciar sesión**.
- **Criterio de aceptación:** Mantener el bloque de texto izquierdo a una única altura fija/superior tanto en Iniciar sesión como en Registrar cuenta (responsivo en móvil y escritorio).

### 2. Foco/resaltado azul involuntario en «Parámetros» (/admin)
- **Problema:** Al abrir **Parámetros** en `/admin`, la palabra «Parámetros» aparece resaltada/seleccionada dentro de un cuadro azul.
- **Criterio de aceptación:** Evitar el foco o selección automática no solicitada sobre el título al navegar a Parámetros en `/admin`, preservando `:focus-visible` para navegación por teclado.

### 3. Quitar icono junto a «Registro» en Mascotas > Mis Mascotas
- **Problema:** En **Mascotas > Mis Mascotas**, aparece un icono junto a la palabra «Registro» cuando ningún otro texto equivalente tiene iconos.
- **Criterio de aceptación:** Retirar el icono decorativo junto a «Registro» para mantener consistencia visual.

### 4. Caché del texto de «Acerca de» tras la primera carga
- **Problema:** La carga del texto de **Acerca de** tarda demasiado en cada apertura.
- **Criterio de aceptación:** Cachear el contenido tras la primera carga (en cliente y/o HTTP con revalidación inteligente) para que las aperturas posteriores sean instantáneas.

---
