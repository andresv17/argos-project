# Inbox de Requerimientos — Feature 025 (Fundaciones y Adopción)

> **Origen:** GitHub Project #5 (`andresv17`) | **Total ítems:** 1 | **Generado:** 2026-12-03T16:13:31.859Z
> **Instrucción para Architect / Morpheus:** Lee cada requerimiento de este archivo como entrada funcional equivalente al prompt de Neo. Al redactar `tasks.md`, conserva la etiqueta `[GH:#N]` en el encabezado de cada bloque o User Story (o en las tareas `Txxx`) para habilitar la sincronización automática con GitHub Projects.

## Resumen

| ID | Prioridad | Área | Estado | Título |
| --- | --- | --- | --- | --- |
| [GH:#104] | P3 | - | Todo | [024] Portal de Fundaciones verificadas y catálogo de mascotas en adopción (modular / API-first) |

---

## Detalle de Requerimientos

### [GH:#104] [024] Portal de Fundaciones verificadas y catálogo de mascotas en adopción (modular / API-first)
- **Prioridad:** P3 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:auth-admin, area:dominio, area:negocio
- **URL:** https://github.com/andresv17/argos-project/issues/104

## Idea
Integrar **fundaciones de rescate y adopción verificadas** dentro de Tipi, con portal dedicado y arquitectura preparada para escalar de contacto directo (Fase 1) a gestión intermediada (Fase 2).

## Detalle inicial
1. **Alta controlada solo por `/admin`:**
   - Para evitar perfiles falsos o estafas, una fundación **no** se auto-registra; el administrador de Tipi, tras validar cooperación, la crea y le otorga acceso a su portal propio (gestionado desde la nueva sección dedicada en `/admin`, descrita en el numeral 5).
   - **Equipo multiusuario por fundación:** permitir varios colaboradores con roles simples (administrador de fundación vs. colaborador que carga fichas, fotos y controles) para evitar cuentas compartidas.
2. **Portal de fundaciones y ficha de adopción:**
   - Acceso independiente con página de inicio personalizada. No un acceso simple y frío como el de `/admin` sino algo amigable como el de usuarios, pero ajustado al contexto.
   - Carga de mascotas en adopción con: nombre, edad (o edad estimada), sexo, tamaño, vacunas (cuáles tiene o si no tiene), desparasitaciones (cuáles tiene o si no tiene), estado de esterilización, fotos, contacto oficial y estado (`EN_ADOPCION` / `ADOPTADO`). Cada cosa es una sección diferente como cuando el usuario tiene álbum, registros, etc.
     - *Campos adicionales de filtro:* especie, ciudad/zona de entrega, convivencia (perros / gatos / niños), nivel de energía y condición especial o medicación crónica.
     - *Estados intermedios adicionales:* `EN_RECUPERACION` (oculta al público mientras termina tratamiento, usando la ficha/álbum) y `EN_PROCESO` (reservada durante entrevista/visita).
   - Cada mascota en adopción genera su **carné de Tipi** (transferible al adoptante al concretar la adopción).
     - *Traspaso llave en mano:* al pasar a `ADOPTADO` e indicar el correo del adoptante, transferir el carné junto con todo el historial clínico y álbum completo a su cuenta de Tipi.
   - Tras registrar cada mascota, debe contar con un botón de vista previa, organizado y visible, que permita ver cómo usuarios del portal web verán a la mascota.
   - **QR imprimible:** generar un código QR por mascota (o catálogo) para imprimir y usar en jornadas presenciales de adopción.
3. **Control de vigencia (anti-anuncios fantasma):**
   - Confirmación periódica (ej. semanal) parametrizable en `/admin`, solicitada a la fundación para ratificar que la mascota sigue disponible; si no confirma dentro del plazo, Tipi puede **ocultar automáticamente** la publicación hasta que actualicen el estado.
   - **Confirmación en 1 clic:** vista rápida con el listado activo y botón para confirmar varias disponibles de una vez (o actualizar su estado ahí mismo).
4. **Arquitectura modular / API-first (Fase 1 → Fase 2):**
   - **Fase 1:** provee únicamente contacto directo con la fundación (sin carga operativa intermedia para Tipi), ya sea suministrando un link a WhatsApp en los casos que la fundación cuente con el canal, o simplemente mostrando las redes. Validar si vale la pena tener buzones de mensajes de usuarios y fundaciones.
     - *Sugerencia para WhatsApp en Fase 1:* permitir pre-armar el mensaje del enlace usando 3–5 preguntas sugeridas configuradas por la fundación.
   - **Fase 2 (prevista desde el diseño):** APIs y eventos listos para que los usuarios puedan postularse a adoptar dentro de Tipi, disparando notificaciones multicanal a la fundación y seguimiento del proceso.
5. **Ajustes en portales:**
   - El portal de usuarios debe contar con una nueva vista llamada **Adopciones**. Aquí el usuario debe poder ver en forma de tarjetas a cada animal disponible, indicando nombre, edad, sexo, tamaño, estado y nombre de la fundación. La presentación de las tarjetas puede ser similar a la de tucarro.com al momento de realizar una búsqueda, pero ajustada al contexto de Tipi.
     - *Filtros y vitrina por fundación:* barra de filtros por especie, ciudad/zona, tamaño, sexo y convivencia; sello visible global de *Todas las fundaciones son verificadas en Tipi*; y URL directa compartible por fundación (`tipi.pet/f/<slug>`) con bloque opcional de necesidades o donación directa (sin intermediación de Tipi).
   - Al seleccionar una mascota, debe abrirse la vista completa de la mascota con álbum de fotos, descripción y más detalles, como si de abrir un perfil se tratara, pero debe sobreponerse al perfil actual, no enviar a otra página, estilo pop-up, oscureciendo el fondo y dejando en primer plano a la mascota. Se podrá navegar esta página para ver el álbum y datos. Y en caso de haber decidido el envío de mensajes, un botón para contactar ya sea vía WhatsApp si la fundación cuenta con esto o mensaje interno de Tipi si se ha desarrollado la funcionalidad de buzón.
   - Formulario público de solicitud para unirse como fundación: permite que una fundación interesada envíe sus datos de contacto y verificación, disparando una notificación al super administrador (el trámite y validación los realiza directamente el administrador fuera de la app; no requiere bandeja compleja de aprobación automática). Esto debe ir en portal web de usuarios, tanto al hacer login, como en la página inicial de registro/inicio de sesión.
     - *Recomendación anti-spam:* aplicar rate limit por IP en esta ruta pública y limitar el formulario a campos concretos (nombre de fundación, ciudad, persona de contacto, WhatsApp/teléfono, red social o web y correo).
     - *Recomendación sobre la alerta al `SUPER_ADMIN`:* dado que `/admin` está aislado del portal de usuarios, definir si el aviso llega a la campana del `SUPER_ADMIN` en el portal de usuarios o si queda además en un listado simple de *Solicitudes recibidas* dentro de `#fundaciones` en `/admin` (y por correo cuando exista `[GH:#76]`).
   - Interfaz de creación de fundaciones en `/admin`: sección dedicada en `/admin` (ancla `#fundaciones`) para que el administrador (`SUPER_ADMIN`) cree y gestione manualmente los perfiles de fundaciones ya verificadas y les entregue acceso a su portal propio.

---
