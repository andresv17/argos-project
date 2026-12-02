# Inbox de Requerimientos — Feature 017 (Pulido Post-Pruebas Reales)

> **Origen:** GitHub Project #5 (`andresv17`) | **Total ítems:** 8 | **Generado:** 2026-11-30T17:54:46.057Z
> **Instrucción para Architect / Morpheus:** Lee cada requerimiento de este archivo como entrada funcional equivalente al prompt de Neo. Al redactar `tasks.md`, conserva la etiqueta `[GH:#N]` en el encabezado de cada bloque o User Story (o en las tareas `Txxx`) para habilitar la sincronización automática con GitHub Projects.

## Resumen

| ID | Prioridad | Área | Estado | Título |
| --- | --- | --- | --- | --- |
| [GH:#119] | P0 | - | Todo | [017] Bugs funcionales: cuota de escenas bloqueada (diegov96), alertas visibles a READER y error inesperado genérico |
| [GH:#120] | P1 | - | Todo | [017] Mascotas y Tipis: solo propias en «Mis mascotas», Tipi principal primero, asignar mascotas al crear, copy de consulta y sección Miembros |
| [GH:#121] | P1 | - | Todo | [017] Mantener la pestaña actual al recargar el navegador (estado en URL) |
| [GH:#122] | P1 | - | Todo | [017] Medios: vista previa/lightbox en todas las imágenes y subida múltiple de fotos |
| [GH:#125] | P1 | - | Todo | [017] UX y contenido: explicaciones en Modo cuidador, Compartir y Escena + catálogo completo de códigos telefónicos (+57) |
| [GH:#126] | P1 | - | Todo | [017] Parámetros (Peso y Síntomas): cierre de calendario, paso 0.1 kg, ejes en gráfica, hora en síntomas y orden de categorías |
| [GH:#128] | P1 | - | Todo | [017] Mi perfil: organizar en subsecciones para evitar un listado largo |
| [GH:#123] | - | - | Todo | [017] Modo Cuidador: historial de rutinas desactivadas y selección múltiple de mascotas en Tipis |

---

## Detalle de Requerimientos

### [GH:#119] [017] Bugs funcionales: cuota de escenas bloqueada (diegov96), alertas visibles a READER y error inesperado genérico
- **Prioridad:** P0 | **Área:** - | **Estado:** Todo | **Labels:** bug, area:dominio, area:security
- **URL:** https://github.com/andresv17/argos-project/issues/119

## Contexto (pruebas reales multi-usuario con `diegov96`)
Durante pruebas reales compartiendo un Tipi entre dos cuentas aparecieron tres fallos funcionales/seguridad que deben investigarse y cerrarse con pruebas de regresión:

1. **Bug de cuota de escenas (`diegov96`):** al habilitar la generación de escenas, el usuario veía *«10 de 10 generaciones restantes»*, pero al intentar generar recibía error de **cuota agotada / sin cuota**. Revisar cálculo de cuota global vs por usuario/hogar y configuración de cuota al activar escena.
2. **Fuga de alertas a `READER`:** al integrar a un usuario con rol **`READER`** a un Tipi, este puede ver las **alertas del Tipi origen**, lo cual no debe ocurrir. Revisar matriz RBAC y filtrado en servidor y UI para `READER`.
3. **Mensaje genérico *«Ocurrió un error inesperado. No se realizaron cambios parciales»*:** aparece intermitentemente en varios flujos. Auditar causas en servidor/cliente (errores no mapeados al catálogo, respuestas sin `code`, carreras o 409/412 mal traducidos) y devolver errores claros y accionables.

## Criterios de aceptación
- [ ] Un usuario nuevo/habilitado con cuota disponible (`10 de 10`) puede generar la escena sin falsos rechazos de cuota (cubierto por prueba de integración).
- [ ] Un miembro con rol `READER` nunca recibe ni visualiza alertas del Tipi origen (verificado en API y en UI).
- [ ] Se corrigen las causas raíz detectadas del error genérico *«Ocurrió un error inesperado. No se realizaron cambios parciales»* con mejor trazabilidad de logs (sin PII) y mensajes claros.

---

### [GH:#120] [017] Mascotas y Tipis: solo propias en «Mis mascotas», Tipi principal primero, asignar mascotas al crear, copy de consulta y sección Miembros
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** bug, enhancement, area:ux-ui, area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/120

## Contexto (pruebas reales compartiendo Tipis)
Al compartir un Tipi entre dos cuentas se detectaron cinco fricciones importantes en la organización y claridad de Mascotas y Tipis:

1. **«Mis mascotas» mezcla mascotas de Tipis ajenos:** actualmente en la pestaña **Mis mascotas** aparecen también mascotas de Tipis ajenos. **«Mis mascotas»** debe mostrar **únicamente mascotas propias** (titular o co-propietario `ACTIVE`); las mascotas ajenas compartidas deben verse exclusivamente al navegar en la pestaña **`[NOMBRE-TIPI]`**.
2. **Orden de Tipis (principal primero):** al abrir **Tipis**, actualmente se listan en orden alfabético. Debe mostrarse siempre el **Tipi principal primero** y a continuación los demás ordenados alfabéticamente.
3. **Asignar mascotas al crear un Tipi:** hoy, tras crear un Tipi nuevo, el usuario debe ir mascota por mascota a editarlas para agregarlas al Tipi. Debe permitirse **seleccionar directamente qué mascotas propias se quieren agregar** en el mismo formulario de creación del Tipi o al editarlo si no existen al crearlo.
4. **Copy más claro en el aviso de consulta desde un Tipi:** cambiar el texto actual *«Estás viendo a NOMBRE-MASCOTA desde NOMBRE-TIPI. Para editar su perfil o registrar datos, gestiónala en Mis mascotas.»* por una redacción más clara y directa que deje explícito el modo de solo consulta, por ejemplo: *«Estás en modo de visualización/consulta de tus Tipis. Para editar su perfil o registrar datos, gestiónala en Mis mascotas.»*.
5. **Reorganización visual de la sección «Miembros del Tipi»:** actualmente se percibe desordenada, con elementos muy pegados y sin separaciones claras. Debe reorganizarse con **divisiones y jerarquía visual claras entre subsecciones verticales** (miembros actuales, invitaciones enviadas, formulario de invitar, etc.) y **espaciado/alineación limpia en los campos horizontales** (en móvil y escritorio).

## Criterios de aceptación
- [ ] La vista **Mis mascotas** filtra estrictamente mascotas donde el usuario es propietario/co-propietario `ACTIVE`; las de Tipis ajenos solo se muestran bajo `[NOMBRE-TIPI]`.
- [ ] En **Tipis**, el Tipi principal aparece siempre en primer lugar, seguido del resto en orden alfabético.
- [ ] El formulario de creación de Tipi incluye un selector opcional de mascotas propias para asignarlas en el mismo flujo.
- [ ] El aviso de solo consulta al ver una mascota desde un Tipi muestra el nuevo texto claro (*«Estás en modo de visualización/consulta de tus Tipis. Para editar su perfil o registrar datos, gestiónala en Mis mascotas.»* o copy afinado por `/sati`).
- [ ] La sección **Miembros del Tipi** presenta divisiones visuales claras entre bloques verticales y espaciado/alineación ordenada en controles horizontales a 320/1024/1280 px.

---

### [GH:#121] [017] Mantener la pestaña actual al recargar el navegador (estado en URL)
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/121

## Contexto y problema
Al recargar la página (`F5` / Cmd+R) dentro de la ficha de una mascota, en Tipis o en `/admin`, la aplicación pierde la pestaña activa y devuelve al usuario a la primera pestaña por defecto.

## Objetivo
Sincronizar la pestaña y subsección activa con la **URL** (query params o rutas limpias, p. ej. `?tab=care` / `?sub=vaccines`) para que:
- Al recargar el navegador se mantenga exactamente la misma pestaña y mascota/Tipi seleccionados.
- El botón Atrás/Adelante del navegador funcione de forma natural y coherente.

## Criterios de aceptación
- [ ] Recargar en cualquier pestaña de Mascotas, Tipis y `/admin` conserva la pestaña y subsección activas.
- [ ] Valores de parámetro inválidos o no autorizados caen limpiamente a la pestaña por defecto sin romper la pantalla.

---

### [GH:#122] [017] Medios: vista previa/lightbox en todas las imágenes y subida múltiple de fotos
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/122

## Contexto y problema
1. Actualmente no existe una forma uniforme de **abrir / previsualizar en grande** las imágenes cargadas en el portal (foto de perfil, álbum de mascota/Tipi, avatares, foto de referencia del hogar, escena).
2. En el álbum solo se permite subir **una foto a la vez**, lo cual resulta lento al cargar varias fotos de una mascota o paseo.

## Objetivo
1. **Componente único de Vista previa / Lightbox** reutilizable para **todas las imágenes cargadas** (perfil, avatares, álbum, foto del hogar, escena), accesible con teclado (`Escape` para cerrar, foco contenido) y responsive en móvil.
2. **Subida múltiple de fotos (`multiple`)** en el álbum, permitiendo seleccionar varias imágenes a la vez, respetando límites de tamaño/cuota, concurrencia (`ARGOS_MEDIA_MAX_CONCURRENT_UPLOADS`) y mostrando progreso y resultado individual por archivo.

## Criterios de aceptación
- [ ] Todas las imágenes cargadas por el usuario (perfil, avatares, álbum, foto del hogar, escena) pueden abrirse en vista previa/lightbox ampliada y cerrarse con clic o `Escape`.
- [ ] El cargador del álbum permite seleccionar y subir varias fotos en un solo paso, mostrando progreso por archivo y manejando errores parciales sin perder las que sí subieron.
- [ ] Cumplimiento WCAG 2.2 AA en lightbox y cargador múltiple (320/1024/1280 px).

---

### [GH:#125] [017] UX y contenido: explicaciones en Modo cuidador, Compartir y Escena + catálogo completo de códigos telefónicos (+57)
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/125

## Contexto y problema
Durante pruebas de uso real del portal se detectaron dos vacíos de claridad y acabado para usuarios nuevos:

1. **Falta de contexto en secciones clave:** las secciones **Modo cuidador**, **Compartir** y **Escena** carecen de una breve explicación introductoria. Quien ya conoce la plataforma entiende para qué sirven, pero un usuario nuevo no sabe qué hace cada sección ni cuándo usarla.
2. **Listado parcial de códigos telefónicos de país (`+57`, etc.):** el selector actual incluye solo unos pocos países, lo que da sensación de listado incompleto o improvisado. Debe reemplazarse por el **catálogo completo de países / códigos telefónicos internacionales (ISO 3166-1 / E.164)**, evaluando en diseño la práctica estándar de la industria (librería reconocida liviana vs. dataset estático completo derivado de fuente oficial, respetando la política de dependencias y peso del bundle) y manteniendo una selección cómoda (p. ej. países frecuentes/Colombia arriba o búsqueda rápida).

## Objetivo
1. Incorporar una **explicación breve, clara y no intrusiva** (copy validado por `/sati`) en las secciones **Modo cuidador**, **Compartir** y **Escena** para que cualquier usuario nuevo comprenda inmediatamente su propósito.
2. Ampliar el selector de código telefónico de país en todos los formularios donde se capture teléfono (p. ej. Mi cuenta, Ficha QR / contacto de emergencia) al **listado completo de países con indicativo internacional**, investigando el enfoque estándar recomendado (librería estándar vs. catálogo completo mantenido) y evitando listas recortadas arbitrariamente.

## Criterios de aceptación
- [ ] **Modo cuidador**, **Compartir** y **Escena** muestran una descripción introductoria concisa y clara para usuarios nuevos, legible a 320/1024/1280 px sin saturar la pantalla.
- [ ] El selector de indicativo telefónico cubre el **catálogo completo de países (ISO/E.164)** en todos los formularios de teléfono del portal, con validación consistente del número resultante y sin regresiones en la Ficha QR (`ERR-QR12-PHONE-INVALID`).
- [ ] Se documenta en `research.md` de la feature la decisión técnica entre librería estándar vs. dataset completo (peso de bundle, mantenimiento, política de dependencias).
- [ ] Cumplimiento WCAG 2.2 AA en las descripciones y en el selector ampliado de países (navegación por teclado y lectores de pantalla).

---

### [GH:#126] [017] Parámetros (Peso y Síntomas): cierre de calendario, paso 0.1 kg, ejes en gráfica, hora en síntomas y orden de categorías
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** bug, enhancement, area:ux-ui, area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/126

## Contexto y problema
Durante pruebas reales del registro de **Parámetros** (peso, síntomas y demás registros biométricos/clínicos) se detectaron cinco ajustes necesarios de usabilidad y datos:

1. **El calendario no se cierra al seleccionar fecha:** al registrar peso (y posiblemente en los demás registros con selector de fecha), tras elegir una fecha el calendario permanece abierto en lugar de cerrarse automáticamente. Auditar todos los selectores de fecha de registro para un comportamiento uniforme.
2. **Paso del campo de peso (`0.01` → `0.1`):** actualmente el input numérico de peso incrementa/decrementa en pasos de `0.01`; debe ajustarse a pasos de **`0.1`** (`step="0.1"`).
3. **Gráfica de peso sin ejes:** la gráfica de peso no muestra ejes rotulados (**Peso** en eje Y vs **Fecha** en eje X), lo que dificulta leer los valores y su evolución en el tiempo.
4. **Hora en registro de Síntomas:** en **Parámetros → Síntomas**, el formulario debe permitir registrar también la **hora** del síntoma (no solo la fecha).
5. **Orden de categorías en Parámetros:** en **Parámetros → Categorías**, el orden debe colocar **primero `Síntomas`** y **de últimas `Otro`**.

## Criterios de aceptación
- [ ] Al seleccionar una fecha en el calendario de registro de peso (y en el resto de formularios de registro con calendario), el popover/calendario se cierra automáticamente sin perder el valor seleccionado.
- [ ] El campo de peso usa incremento de **`0.1`** (`step="0.1"`).
- [ ] La gráfica de peso muestra ejes claros y legibles (**Peso** en Y y **Fecha** en X) a 320/1024/1280 px.
- [ ] En **Parámetros → Síntomas** es posible registrar y visualizar la **hora** junto a la fecha del síntoma (con persistencia y pruebas de dominio/API/UI).
- [ ] En **Parámetros → Categorías**, **`Síntomas`** aparece en primer lugar y **`Otro`** en el último lugar.

---

### [GH:#128] [017] Mi perfil: organizar en subsecciones para evitar un listado largo
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/128

## Contexto y problema
La pantalla **Mi perfil / Mi cuenta** presenta todas las opciones en un único listado largo (datos personales, contacto y teléfono, seguridad y sesión, preferencias como notificaciones, legal, etc.). Con cada feature se agregó una sección más y hoy cuesta encontrar lo que se busca, sobre todo en móvil.

## Objetivo
Reorganizar **Mi perfil** en **subsecciones claras** (por ejemplo pestañas o navegación lateral colapsable en escritorio y secciones plegables o lista de categorías en móvil), agrupando por tema:
- Datos personales y contacto.
- Seguridad y sesión.
- Preferencias (incluye Notificaciones, de la feature 016).
- Legal y acerca de.

La agrupación definitiva y el copy los define `/sati` en el diseño del bloque. No se agregan ni se quitan funciones, solo se reordena la superficie.

## Criterios de aceptación
- [ ] Mi perfil muestra subsecciones diferenciadas, sin un único listado largo, a 320/1024/1280 px.
- [ ] La subsección activa se conserva al recargar el navegador (coherente con el issue de pestaña en URL, #121).
- [ ] Ninguna funcionalidad existente cambia de comportamiento ni se pierde (sin regresiones en pruebas de cuenta, teléfono y notificaciones).
- [ ] Cumplimiento WCAG 2.2 AA en la navegación de subsecciones (teclado y lectores de pantalla).

---

### [GH:#123] [017] Modo Cuidador: historial de rutinas desactivadas y selección múltiple de mascotas en Tipis
- **Prioridad:** - | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/123

## Contexto y problema
Durante pruebas reales del Modo Cuidador se detectaron dos mejoras clave:
1. **Pérdida visual del histórico al desactivar una rutina:** al desactivar una rutina, su historial deja de ser fácilmente consultable en Modo Cuidador. Conviene tener una sección dedicada de **Historial de rutinas** dentro de Modo Cuidador para consultar rutinas anteriores (inactivas/finalizadas) y sus registros de tomas.
2. **Filtro de mascotas en Tipis → Modo cuidador:** actualmente el selector solo permite ver **«Todas»** o **una mascota a la vez**. Debe permitir **seleccionar varias mascotas simultáneamente** (multi-selección, p. ej. 2 de 4 mascotas del Tipi).

## Criterios de aceptación
- [ ] Modo Cuidador cuenta con una sección **Historial de rutinas** donde se consultan rutinas desactivadas/finalizadas y su histórico de ejecuciones dentro de la ventana de retención vigente.
- [ ] En **Tipis → Modo cuidador**, el filtro permite seleccionar «Todas» o cualquier subconjunto de varias mascotas a la vez.
- [ ] Sin regresiones en permisos `VIEW_ONLY`/`BASIC_LOG` ni en accesibilidad WCAG 2.2 AA.

---
