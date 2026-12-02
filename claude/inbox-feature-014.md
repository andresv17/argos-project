# Inbox de Requerimientos — Feature 014 (Navegación y Registro Unificado)

> **Origen:** GitHub Project #5 (`andresv17`) | **Total ítems:** 4 | **Generado:** 2026-11-29T02:00:33.695Z
> **Instrucción para Architect / Morpheus:** Lee cada requerimiento de este archivo como entrada funcional equivalente al prompt de Neo. Al redactar `tasks.md`, conserva la etiqueta `[GH:#N]` en el encabezado de cada bloque o User Story (o en las tareas `Txxx`) para habilitar la sincronización automática con GitHub Projects.

## Resumen

| ID | Prioridad | Área | Estado | Título |
| --- | --- | --- | --- | --- |
| [GH:#92] | P1 | - | Todo | [014] Unificar pestañas clínicas de la ficha de mascota en una sola sección de Registro |
| [GH:#93] | P1 | - | Todo | [014] Integrar Modo Cuidador en Hogares / Tipis |
| [GH:#115] | P1 | - | Todo | [014] Pulido de encabezado y navegación: quitar "Pet Health Tracker", pluralizar "1 Tipi" e integrar Perfil al usuario |
| [GH:#94] | P2 | - | Todo | [014] Simplificar vista [NOMBRE-HOGAR] a modo consulta de Registro y retirar pestañas redundantes |

---

## Detalle de Requerimientos

### [GH:#92] [014] Unificar pestañas clínicas de la ficha de mascota en una sola sección de Registro
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/92

## Contexto y problema
La ficha de mascota ha ido acumulando demasiadas pestañas independientes (**Peso, Medidas, Vacunas, Desparasitación, Consultas, Parámetros e Historial/Archivos**), lo que satura la barra de navegación, dificulta el uso en móvil y repite patrones similares para acciones que cumplen la misma función (registrar y consultar eventos/datos de la mascota).

## Objetivo
Agrupar todas las pestañas clínicas/de seguimiento en **una sola sección unificada** (ej. **Registro** o **Registro clínico**, con subnavegación/selector interno claro por tipo: Peso, Medidas, Vacunas, Desparasitación, Consultas, Parámetros e Historial/Archivos).

Con esta consolidación, las pestañas de primer nivel de la ficha de mascota quedan limpias y enfocadas en solo 5 áreas:
1. **Registro** *(agrupa Peso, Medidas, Vacunas, Desparasitación, Consultas, Parámetros e Historial/Archivos)*
2. **Compartir**
3. **Propietarios**
4. **Modo cuidador**
5. **Álbum**

## Criterios de aceptación
- [ ] Peso, Medidas, Vacunas, Desparasitación, Consultas, Parámetros e Historial/Archivos se gestionan dentro de una única sección **Registro** en la ficha de mascota, sin perder ninguna funcionalidad ni validación existente.
- [ ] La barra principal de pestañas de la ficha se reduce a **Registro, Compartir, Propietarios, Modo cuidador y Álbum**.
- [ ] La navegación interna dentro de Registro es rápida, intuitiva y funciona con teclado y en 320/1024/1280 px (WCAG 2.2 AA).
- [ ] Enlaces profundos o estados activos siguen funcionando sin romper rutas ni tests E2E existentes.

---

### [GH:#93] [014] Integrar Modo Cuidador en Hogares / Tipis
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/93

## Contexto y problema
Actualmente el Modo Cuidador vive únicamente dentro de la ficha individual de cada mascota. Cuando una familia o un cuidador atiende varias mascotas asignadas a un mismo **Hogar / Tipi**, resulta mucho más natural ver y gestionar los pendientes de cuidado directamente desde el Hogar/Tipi.

## Objetivo
Añadir la pestaña/sección **Modo cuidador** dentro de la vista de **Hogares / Tipis**, mostrando las rutinas y pendientes del día (y la próxima rutina con fecha cuando no queden hoy) de todas las mascotas del Tipi a las que el usuario tiene acceso, respetando sus permisos por mascota (`VIEW_ONLY`, `BASIC_LOG`, titular).

## Criterios de aceptación
- [ ] Dentro de cada Hogar / Tipi existe una pestaña **Modo cuidador**.
- [ ] Muestra de forma agrupada o filtrable por mascota los pendientes del día del Tipi y permite registrar/revertir tomas según el permiso efectivo de cada mascota (en servidor y en UI).
- [ ] Si un usuario no tiene acceso de escritura (`VIEW_ONLY`) sobre alguna mascota del Tipi, solo puede consultar sus rutinas sin registrar tomas.
- [ ] Respeta zona horaria `America/Bogota`, manejo de conflictos de doble toma y accesibilidad WCAG 2.2 AA (320/1024/1280 px).

---

### [GH:#115] [014] Pulido de encabezado y navegación: quitar "Pet Health Tracker", pluralizar "1 Tipi" e integrar Perfil al usuario
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/115

## Contexto y problema
Tras la migración a identidad Tipi y antes de unificar las pestañas, quedan tres detalles cortos de encabezado y navegación que ensucian la barra superior:
1. Sigue apareciendo el texto antiguo **«Pet Health Tracker»** en la página principal.
2. El contador de Tipis muestra **«1 Tipis»** cuando el usuario tiene un solo Tipi.
3. **Perfil** ocupa una pestaña/sección aparte en la navegación principal cuando es más natural acceder a él haciendo clic sobre el **nombre/avatar del usuario**.

## Objetivo
1. **Eliminar «Pet Health Tracker»** de la página principal / encabezado.
2. **Pluralización correcta de Tipi:** mostrar **`1 Tipi`** en singular y **`N Tipis`** a partir de 2 (y `0 Tipis` si aplica).
3. **Integrar Perfil al nombre de usuario:** al pulsar el nombre (o chip de usuario) en la barra superior se abre `/cuenta` (Perfil), retirando «Perfil» como pestaña/ítem separado de la navegación principal.

## Criterios de aceptación
- [ ] «Pet Health Tracker» ya no aparece en la página principal ni en el encabezado visible del portal.
- [ ] El contador de Tipis muestra «1 Tipi» para 1 y «N Tipis» para 2 o más.
- [ ] Pulsar el nombre del usuario en el encabezado navega a Perfil (`/cuenta`) con indicador accesible de enlace/estado activo, y se retira la pestaña duplicada «Perfil» de la navegación.
- [ ] Accesible con teclado y responsive en 320/1024/1280 px (WCAG 2.2 AA).

---

### [GH:#94] [014] Simplificar vista [NOMBRE-HOGAR] a modo consulta de Registro y retirar pestañas redundantes
- **Prioridad:** P2 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/94

## Contexto y problema
En la vista de **`[NOMBRE-HOGAR]`** ubicada junto a **Mis mascotas**, repetir todas las pestañas de la ficha de mascota genera redundancia y confusión:
- **Compartir** ya se gestiona desde Hogares/Tipis.
- **Propietarios** solo aplica a mascotas propias (que ya se gestionan en Mis mascotas; las ajenas del hogar no se pueden modificar ahí).
- **Modo cuidador** pasa a vivir en Hogares/Tipis.
- **Álbum** ya existe en Hogares/Tipis.

## Objetivo
Convertir la vista de **`[NOMBRE-HOGAR]`** (junto a Mis mascotas) en una experiencia limpia de **consulta / lectura** por mascota (ej. **Consultar / Revisar / Descubrir** basada en la sección unificada de **Registro**), donde el miembro del hogar pueda leer todo lo registrado de cada mascota (pesos, medidas, vacunas, desparasitaciones, consultas, parámetros e historial/archivos) sin ruido ni pestañas duplicadas.

## Criterios de aceptación
- [ ] En la vista `[NOMBRE-HOGAR]` junto a *Mis mascotas* se retiran las pestañas **Compartir**, **Propietarios**, **Modo cuidador** y **Álbum**.
- [ ] Se presenta la sección unificada de **Registro** en modo **consulta / lectura** (pesos, medidas, vacunas, desparasitaciones, consultas, parámetros e historial/archivos por mascota).
- [ ] Se respetan estrictamente los permisos RBAC del miembro en el hogar (y si corresponde acceso directo a editar para dueños propios, se mantiene claro el flujo desde *Mis mascotas* o *Hogares/Tipis* sin duplicar pestañas).
- [ ] Interfaz limpia, responsive y accesible (WCAG 2.2 AA).

---
