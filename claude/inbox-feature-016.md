# Inbox de Requerimientos — Feature 016 (Centro de Notificaciones Tipi)

> **Origen:** GitHub Project #5 (`andresv17`) | **Total ítems:** 3 | **Generado:** 2026-11-30T11:56:57.151Z
> **Instrucción para Architect / Morpheus:** Lee cada requerimiento de este archivo como entrada funcional equivalente al prompt de Neo. Al redactar `tasks.md`, conserva la etiqueta `[GH:#N]` en el encabezado de cada bloque o User Story (o en las tareas `Txxx`) para habilitar la sincronización automática con GitHub Projects.

## Resumen

| ID | Prioridad | Área | Estado | Título |
| --- | --- | --- | --- | --- |
| [GH:#87] | P1 | - | Todo | [016] Centro de notificaciones con icono Tipi y sección dedicada de Solicitudes |
| [GH:#95] | P1 | - | Todo | [016] Eventos de notificación: Modo Cuidador, actividad de co-propietarios/Tipi y alertas de salud/QR |
| [GH:#96] | P1 | - | Todo | [016] Preferencias de notificaciones por categoría, gestión de lectura y retención automática |

---

## Detalle de Requerimientos

### [GH:#87] [016] Centro de notificaciones con icono Tipi y sección dedicada de Solicitudes
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/87

## Contexto y problema
Actualmente las solicitudes de mascotas (co-propiedad, aprobaciones conjuntas, reclamaciones) viven mezcladas dentro de otras vistas y no existe un punto central en la barra superior que avise de acciones pendientes.

## Objetivo
1. **Mover Solicitudes de mascotas a una sección dedicada** (navegación clara e independiente).
2. **Incorporar un centro de notificaciones en el encabezado** (estilo campanita con menú desplegable/expandible) que muestre los avisos pendientes y, al hacer clic en cada elemento (ej. solicitud de co-propiedad), lleve directamente a la sección respectiva.
3. **Icono temático propio de Tipi para notificaciones:** reemplazar la campanita genérica por un par de iconos de identidad Tipi que diferencien visualmente el estado sin novedades vs con notificaciones pendientes. Los SVG escogidos se encuentran en tipi-notificacion.zip en la carpeta raíz.

## Criterios de aceptación
- [ ] Las solicitudes de mascotas tienen su propia sección dedicada y accesible desde la navegación y desde las notificaciones.
- [ ] El icono de notificaciones en el encabezado refleja visualmente el estado vacío vs con pendientes usando el asset temático de Tipi aprobado por Neo (más badge/conteo accesible).
- [ ] Al hacer clic se despliega un menú expandible con las notificaciones activas (solicitudes de co-propiedad, invitaciones recibidas, aprobaciones pendientes, avisos de disputa/sucesión) y cada ítem navega directamente a la sección correspondiente.
- [ ] Cumplimiento de privacidad: las notificaciones derivadas nunca filtran datos prohibidos de terceros (p. ej. microchips completos ni identidad de otros dueños en disputas).
- [ ] Accesibilidad WCAG 2.2 AA (foco, cierre con Escape, `aria-expanded`, anuncios de conteo y responsive 320/1024/1280 px).

---

### [GH:#95] [016] Eventos de notificación: Modo Cuidador, actividad de co-propietarios/Tipi y alertas de salud/QR
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/95

## Contexto y problema
Además de las solicitudes que requieren acción inmediata (co-propiedad, invitaciones, disputas), los usuarios necesitan enterarse de forma oportuna cuando ocurren eventos relevantes sobre sus mascotas compartidas o cuidadas por terceros.

## Objetivo
Implementar el motor de emisión y persistencia de notificaciones (`notifications`) para cubrir las cuatro categorías de eventos de Tipi, siempre con enlaces directos a la sección correspondiente y sin fugas de privacidad:

1. **Acción requerida (no silenciables):**
   - Invitaciones recibidas de co-propiedad o de Tipi.
   - Solicitudes de aprobación conjunta (eliminar/transferir mascota) y solicitudes de co-propiedad por microchip.
   - Apertura/resolución de disputas, disputa por ausencia como titular señalado y promoción a propietario principal.
2. **Modo Cuidador y enlace temporal:**
   - Toma o rutina completada por otro usuario o cuidador ocasional (p. ej. *"María (enlace temporal) registró Amoxicilina 250 mg de Luna — 08:05"*).
   - Toma de medicamento revertida.
   - Rutina vencida (`OVERDUE`) tras el tiempo de gracia sin marcar.
   - Primer uso o próximo vencimiento de un enlace temporal de cuidador.
3. **Actividad de co-propietarios y Tipi:**
   - Nuevo registro clínico relevante (vacuna, desparasitación, consulta, peso o archivo clínico) hecho por otro co-propietario o cuidador.
   - Nueva foto en el álbum del Tipi o cambio en la escena.
   - Aceptación de invitación enviada o salida de un miembro/co-propietario.
4. **Salud y seguridad (QR):**
   - Vacunas o desparasitaciones próximas a vencer.
   - Desactivación automática de la ficha QR de emergencia o registro de escaneo del QR *(solo fecha/hora, sin datos personales del escáner)*.

## Criterios de aceptación
- [ ] Existe modelo persistente de notificaciones (SQLite y PostgreSQL en paridad) con tipo, destino de navegación, estado leído/no leído y timestamp.
- [ ] Cada evento listado genera notificación para los destinatarios autorizados, excluyendo al propio autor de la acción.
- [ ] Ninguna notificación expone microchips completos, identidades prohibidas en disputas ni datos de mascotas fuera del alcance del receptor (`/trinity` y `/rama`).
- [ ] Al hacer clic en una notificación del menú desplegable se marca como leída y navega a la sección exacta.

---

### [GH:#96] [016] Preferencias de notificaciones por categoría, gestión de lectura y retención automática
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/96

## Contexto y problema
Un centro de notificaciones con eventos de cuidado, actividad de co-propietarios y salud puede volverse ruidoso si el usuario no controla qué desea recibir, ni puede limpiar su bandeja o evitar acumulación histórica indefinida.

## Objetivo
1. **Preferencias por categoría en Mi cuenta → Notificaciones:**
   - Permitir encender/apagar categorías informativas (*Modo Cuidador*, *Actividad de co-propietarios y Tipi*, *Salud y QR*), manteniendo siempre activas las de **Acción requerida** (solicitudes, aprobaciones, disputas).
2. **Gestión de lectura en el menú desplegable:**
   - Separar visualmente **Pendientes de acción** arriba y **Actividad reciente** abajo.
   - Botón **«Marcar todo como leído»**, estado leído individual al abrir y paginación/límite razonable en el desplegable.
3. **Retención y purga automática:**
   - Purga en el mantenimiento existente (sin job nuevo) para notificaciones vencidas (p. ej. 30–60 días desde creación/lectura), cumpliendo minimización de datos (`/rama`).

## Criterios de aceptación
- [ ] En **Mi cuenta** el usuario puede activar/desactivar cada categoría configurable y el servidor respeta esa preferencia al emitir/entregar notificaciones.
- [ ] Las notificaciones de **Acción requerida** no pueden desactivarse.
- [ ] El menú desplegable permite marcar individualmente y **«Marcar todo como leído»** con actualización inmediata del icono Tipi (`tipi-notif-con-novedades.svg` ↔ `tipi-notif-sin-novedades.svg`).
- [ ] La purga de mantenimiento elimina notificaciones antiguas en los 3 motores con pruebas de paridad.
- [ ] Cumplimiento WCAG 2.2 AA en preferencias y bandeja (320/1024/1280 px).

---
