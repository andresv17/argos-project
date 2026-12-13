# Inbox de Requerimientos — Feature 024 (Pulido UX/UI y Gestión /admin)

> **Origen:** GitHub Project #5 (`andresv17`) + adiciones directas de Neo (2026-12-13) | **Total ítems:** 14 (9 con `[GH:#N]` + 5 nuevos `[SIN-GH:024-NN]` pendientes de crear en GitHub) | **Generado:** 2026-12-12T01:28:09.847Z | **Actualizado:** 2026-12-13
> **Instrucción para Architect / Morpheus:** Lee cada requerimiento de este archivo como entrada funcional equivalente al prompt de Neo. Al redactar `tasks.md`, conserva la etiqueta `[GH:#N]` (o `[SIN-GH:024-NN]` hasta que se cree el issue en GitHub) en el encabezado de cada bloque o User Story (o en las tareas `Txxx`) para habilitar la sincronización automática con GitHub Projects.

## Resumen

| ID | Prioridad | Fase / Milestone | Área | Estado | Título |
| --- | --- | --- | --- | --- | --- |
| [SIN-GH:024-01] | P1 | Fase 1 (M1) | auth-admin, ux-ui | Todo | [024] Bug: No se habilita el botón para eliminar cuenta desde perfil tras ingresar contraseña y «ELIMINAR MI CUENTA» |
| [GH:#179] | P1 | Fase 1 (M1) | auth-admin | Todo | [024] Admin: Paginación, textos claros, motivos de baja, historial de reinicios de cuota y trazabilidad en Gestión de usuarios |
| [SIN-GH:024-02] | P2 | Fase 2 (M2) | auth-admin, ux-ui | Todo | [024] Auth/UX: Redirigir a login desde «Cuenta en revisión» cuando la cuenta ya fue aprobada |
| [SIN-GH:024-03] | P2 | Fase 2 (M2) | auth-admin, security | Todo | [024] Auth: Correo de confirmación de cuenta previo a aprobación de admin (evaluar fricción) |
| [GH:#180] | P2 | Fase 2 (M2) | auth-admin, security | Todo | [024] Auth: Contraseña local para cuentas solo-Google, desvincular Google y alertas de correo pendientes |
| [GH:#178] | P2 | Fase 3 (M3) | ux-ui, auth-admin | Todo | [024] UX/UI: Logo de Tipi como enlace en páginas públicas/compartidas y scroll exacto desde notificaciones (web y /admin) |
| [SIN-GH:024-04] | P2 | Fase 3 (M3) | ux-ui | Todo | [024] Bug/UX: Calendario (selector de fecha) sale ligeramente cortado a la derecha al abrirlo |
| [SIN-GH:024-05] | P2 | Fase 3 (M3) | ux-ui, auth-admin | Todo | [024] UX/UI: Alinear cajas de texto restantes al estilo de Superdesign (eliminar fondo color crema) |
| [GH:#177] | P2 | Fase 3 (M3) | ux-ui | Todo | [024] Bug/UX: Corregir cuadro con «?» cuando no hay imagen de «Acerca de» en /admin y web |
| [GH:#175] | P2 | Fase 3 (M3) | ux-ui | Todo | [024] UX/UI: Ajustes de copy, saltos de línea en formularios y visualización de USD |
| [GH:#176] | P2 | Fase 3 (M3) | ux-ui | Todo | [024] UX/UI: Actualizar textos guía de secciones de Tipi (Cuidador, Compartir, Propietarios, Registro y QR) |
| [GH:#183] | P2 | Fase 3 (M3) | ux-ui | Todo | [024] UX/UI: Actualizar diseño visual del carné digital de la mascota |
| [GH:#181] | P2 | Fase 4 (M4) | auth-admin | Todo | [024] Admin: Panel de estadísticas agregadas de uso de la plataforma |
| [GH:#182] | P2 | Fase 4 (M4) | auth-admin | Todo | [024] Admin: Cálculo dinámico de costo mensual estimado por usuario según topes y tarifas |

## Fases y Milestones sugeridos

| Fase / Milestone | Objetivo | Ítems incluidos | Dependencias / Notas |
| --- | --- | --- | --- |
| **Fase 1 (M1) — Estabilidad y Bloqueadores P1** | Resolver bug crítico de baja de cuenta y completar mejoras P1 de Gestión de usuarios en `/admin` | `[SIN-GH:024-01]`, `[GH:#179]` | Ejecutar primero por prioridad P1. En `[GH:#179]` revisar alineación con el diseño `TEST_ACCOUNT` / reserva 30 d de Feature 023 (`T3830–T3833`). |
| **Fase 2 (M2) — Flujo de Acceso, Registro y Correo** | Cerrar ciclo de registro/aprobación, evaluar confirmación por correo y completar flujos de cuentas Google | `[SIN-GH:024-02]`, `[SIN-GH:024-03]`, `[GH:#180]` | `[SIN-GH:024-03]` tiene `needs-decision`: validar fricción antes de implementar. Reutiliza infraestructura de correo entregada en Feature 023. |
| **Fase 3 (M3) — Pulido UX/UI, Navegación y Copy** | Corregir bugs visuales, unificar navegación/scroll de notificaciones (web y `/admin`) y actualizar textos y carné | `[GH:#178]`, `[SIN-GH:024-04]`, `[SIN-GH:024-05]`, `[GH:#177]`, `[GH:#175]`, `[GH:#176]`, `[GH:#183]` | `[GH:#183]` depende de la imagen/plantilla final que entregue Neo. |
| **Fase 4 (M4) — Analítica y Costos en `/admin`** | Incorporar métricas agregadas de uso y estimador dinámico de costo mensual por usuario | `[GH:#181]`, `[GH:#182]` | Sin impacto en portal de usuarios; reaprovecha parámetros y tarifas vigentes de `/admin → Parámetros`. |

---

## Detalle de Requerimientos

### [GH:#179] [024] Admin: Paginación, textos claros, motivos de baja, historial de reinicios de cuota y trazabilidad en Gestión de usuarios
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:auth-admin, needs-decision
- **URL:** https://github.com/andresv17/argos-project/issues/179

## Objetivo
Evolucionar `/admin → Gestión de usuarios` para mejorar rendimiento, claridad operativa y trazabilidad interna.

## Alcance detallado

### 1. Paginación real en servidor (20 usuarios por página)
- Mostrar únicamente **20 usuarios** por página.
- Consultar la siguiente página en el servidor **solo al cambiar de página** (no precargar todos los usuarios en el cliente).

### 2. Claridad en «Revocar sesiones»
- Revisar y explicar qué hace exactamente la acción **«Revocar sesiones»** en Gestión de usuarios.
- Ajustar etiquetas, confirmación y mensajes de resultado para que sean claros y sin ambigüedad para un administrador.

### 3. Registro de reinicios de cuota de usuarios
- Guardar un registro persistente de cada reinicio de cuota de usuario (quién lo ejecutó, sobre qué usuario, qué cuota, fecha y valor/contexto).
- **Definición pendiente (`needs-decision`):** proponer el lugar óptimo en `/admin` para mostrar este historial (ej.: dentro del detalle del usuario o subsección/pestaña de trazabilidad).

### 4. Flujo y motivos de baja de usuario desde `/admin`
- Documentar y resolver con claridad:
  - ¿Qué ve un usuario dado de baja cuando intenta iniciar sesión hoy, y qué debería ver?
  - ¿Se bloquea (o debería bloquearse) el correo electrónico si fue dado de baja desde `/admin`?
- Agregar un **selector de motivo de baja** al dar de baja en `/admin` (ej.: *solicitud de usuario*, *limpieza / usuario de test*, *mal comportamiento*).

### 5. Guardar última vez activo (solo uso interno en `/admin`)
- Registrar y persistir la **última vez activo** de cada usuario para futuros desarrollos de red social.
- Visualizarlo **únicamente en `/admin → Gestión de usuarios`** para trazabilidad interna.
- **Restricción estricta de Neo:**
  - **NO** mostrarlo al usuario en la web.
  - **NO** mencionarlo en ningún punto hacia el usuario (ni en UI, ni en avisos, ni en políticas/textos visibles, ni siquiera decir que no se guarda ni hacer referencia alguna).
  - *Nota:* Más adelante se definirá cómo podría usarse en web dado que el portal está enfocado en mascotas y no en personas.

## Criterios de aceptación
- [ ] Gestión de usuarios pagina de a 20 registros en servidor bajo demanda.
- [ ] «Revocar sesiones» tiene copy y feedback claros.
- [ ] Reinicios de cuota persistidos y visibles en la ubicación acordada de `/admin`.
- [ ] Definido comportamiento de login/bloqueo de correo en usuarios dados de baja e implementado selector de motivo de baja.
- [ ] Última vez activo visible solo en `/admin → Gestión de usuarios`, con cero referencias en vistas/textos orientados al usuario.

---

### [GH:#175] [024] UX/UI: Ajustes de copy, saltos de línea en formularios y visualización de USD
- **Prioridad:** P2 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/175

## Objetivo
Corregir cuatro detalles visuales y de copy en formularios del portal y en la visualización de costos monetarios.

## Alcance detallado
1. **Texto cortado en «Foto del Hogar»:**
   - Texto actual: *«Foto del Hogar — Es opcional: sirve de referencia para dibujar la escena. No subas fotos donde aparezca alguien, en especial menores.»*
   - Problema: salto de línea forzado/cortado en «aparezca», probablemente por el ancho asignado al contenedor del texto (similar a incidencias previas).
   - Resultado esperado: revisar y ajustar el ancho/flujo del contenedor para que el texto se lea de forma natural a 320, 1024 y 1280 px sin cortes raros.

2. **Eliminar el texto «Cualquier dominio sirve.»:**
   - Quitarlo tanto del **formulario de registro** como de **Mi cuenta / perfil**.

3. **Simplificar copy de «Fecha de nacimiento»:**
   - Texto actual: *«Fecha de nacimiento (opcional) — Es opcional y la usamos solo para estadísticas. No se muestra a nadie. Debes tener 18 años o más.»*
   - Texto objetivo:
     - Etiqueta: **«Fecha de nacimiento»**
     - Ayuda: **«No se muestra a nadie. Debes tener 18 años o más.»**
   - Justificación: no repetir detalles ya definidos en términos y condiciones ni sobre-explicar un campo opcional.

4. **Cambiar cualquier visualización de micro USD por USD:**
   - Auditar todo el portal (especialmente `/admin` y vistas de costos/cuotas) para garantizar que **no quede ningún valor mostrado en micro USD**.
   - La conversión se realiza en código y se presenta directamente en **USD**.

## Criterios de aceptación
- [ ] «Foto del Hogar» se lee correctamente sin salto de línea forzado en «aparezca» (320/1024/1280 px).
- [ ] «Cualquier dominio sirve.» no aparece en registro ni en perfil.
- [ ] El campo muestra exactamente «Fecha de nacimiento» y «No se muestra a nadie. Debes tener 18 años o más.».
- [ ] Búsqueda en UI y pruebas confirma cero etiquetas o cifras visibles en «micro USD».

---

### [GH:#176] [024] UX/UI: Actualizar textos guía de secciones de Tipi (Cuidador, Compartir, Propietarios, Registro y QR)
- **Prioridad:** P2 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/176

## Objetivo
Unificar y actualizar los textos guía de las pestañas de la ficha de la mascota con el mismo formato visual y el copy exacto definido por Neo, incluyendo la mención a la IA de veterinario en Compartir.

## Textos exactos por sección

### 1. Para qué sirve el Modo cuidador
> Aquí puedes crear rutinas de alimentación, cuidados, toma de medicamentos, paseos, entre otros. Puedes marcar lo que ya se hizo y ver lo que pasó antes.
>
> Como propietario, puedes crear las rutinas, compartirlas, asignar cuidadores, decidir qué pueden hacer y puedes dar un enlace temporal a alguien sin cuenta de Tipi.
>
> Tipi no envía recordatorios ni notificaciones: revisa esta pantalla a la hora de cada tarea.

### 2. Para qué sirve compartir con tu veterinario
> Aquí puedes generar un enlace que puedes compartir a tu veterinario con toda la información de tu mascota sin que tenga que crear una cuenta de Tipi.
>
> Puedes decidir qué información incluir, la vigencia del enlace y puedes revocarlo cuando quieras.
>
> Desde la sección Mascotas puedes compartir la información de cada mascota de forma individual.
>
> Desde la sección Gestionar Manadas puedes compartir la información de varias mascotas agrupadas.

- **Requisito adicional:** mencionar explícitamente la **IA de veterinario** en la descripción de Compartir.

### 3. Propietarios *(nuevo bloque guía — mismo formato que los anteriores)*
> Sabemos que tu mascota puede pertenecer a más de una persona, por eso Tipi te permite agregar hasta 3 propietarios para cada una, para que cada uno pueda gestionarla.
>
> Solo ten en cuenta que para cada acción crítica *(PENDIENTE: listar ejemplos exactos de acciones críticas que requieren aprobación de todos)* necesitarás la aprobación de todos.

### 4. Registro *(nuevo bloque guía — mismo formato que los anteriores)*
> Lleva aquí el control de los datos de tu mascota.

### 5. QR *(reemplazar el formato/texto actual)*
- Texto actual a reemplazar: *«La ficha pública que se abre al escanear el QR muestra la foto principal de tu mascota, además del nombre, las alergias críticas y los teléfonos de contacto. Quien tenga el QR puede verla sin iniciar sesión.»*
- Nuevo texto (con el **mismo formato** que los anteriores):
> Aquí puedes generar un QR con datos de tu mascota y tuyos que puedes imprimir y poner en su plaquita.
>
> Al escanear el QR:
> 1. El lector podrá abrir un enlace con la foto y alergias críticas de tu mascota así como tus datos en caso de pérdida.
> 2. El lector podrá dejar sus datos para ser contactado.
> 3. Cuando alguien lea el QR, tu recibirás una notificación en tu página de Tipi indicando que alguien ha leído el QR, independiente de si deja datos o no.

## Criterios de aceptación
- [ ] Las 5 secciones usan el mismo componente/formato visual de ayuda.
- [ ] Compartir menciona la IA de veterinario.
- [ ] Propietarios incluye los ejemplos reales de acciones críticas validados contra el dominio antes de cerrar.
- [ ] QR reemplaza el aviso anterior y muestra la lista numerada 1–3.
- [ ] Pruebas unitarias de copy actualizadas.

---

### [GH:#177] [024] Bug/UX: Corregir cuadro con «?» cuando no hay imagen de «Acerca de» en /admin y web
- **Prioridad:** P2 | **Área:** - | **Estado:** Todo | **Labels:** bug, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/177

## Problema
Cuando la imagen de la sección **«Acerca de»** no está cargada, se ha eliminado o falla al cargar, se muestra un cuadro con un signo de interrogación (`?`) tanto en `/admin` como en el portal web.

## Comportamiento esperado
1. **En `/admin` (gestión de «Acerca de»):**
   - Si no hay foto cargada, no mostrar un cuadro con `?`.
   - O bien no renderizar nada en el espacio de la imagen, o mostrar un estado/placeholder genérico y limpio (sin signo `?`).
2. **En la web (pestaña «Acerca de»):**
   - **No** reutilizar el fallback visual de Escenas.
   - Si no hay imagen configurada, se eliminó o falla la carga (`onError`), **ocultar el cuadro de imagen por completo**.

## Criterios de aceptación
- [ ] `/admin` sin imagen de «Acerca de» no muestra `?`.
- [ ] Pestaña «Acerca de» en web sin imagen, tras eliminarla o ante error de carga oculta completamente el contenedor de imagen.
- [ ] Pruebas unitarias/visuales cubriendo los estados: sin imagen y error de carga.

---

### [GH:#178] [024] UX/UI: Logo de Tipi como enlace en páginas públicas/compartidas y scroll exacto desde notificaciones (web y /admin)
- **Prioridad:** P2 | **Fase / Milestone:** Fase 3 (M3) | **Área:** ux-ui, auth-admin | **Estado:** Todo | **Labels:** enhancement, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/178
- **Actualizado:** 2026-12-13 (Neo: se extiende el scroll exacto de notificaciones al portal `/admin`)

## Objetivo
Mejorar la navegación de entrada a Tipi desde páginas públicas/compartidas y el destino exacto de las notificaciones de la plataforma tanto en el **portal web** como en el **portal `/admin`**.

## Alcance detallado
1. **Logo de Tipi como vínculo en toda página:**
   - En **toda** página de la aplicación —incluyendo páginas públicas y enlaces compartidos (enlace de veterinario, ficha pública del QR de mascota, etc.)—, el logo de Tipi debe ser un enlace que lleve a Tipi.
   - Objetivo: si un lector externo siente curiosidad, puede acceder fácilmente a Tipi.
   - Nota de seguridad: verificar que en enlaces públicos/compartidos no se filtren tokens en la cabecera `Referer` ni se rompa el aislamiento de la vista.

2. **Scroll exacto al título desde notificaciones con datos o acción (portal web y `/admin`):**
   - Toda notificación que sea más que un aviso informativo (es decir, que implique un dato o acción relevante asociada) debe:
     1. Navegar a la pestaña, sección y subpestaña correspondientes.
     2. Hacer scroll exacto apuntando al **título de la sección** (teniendo en cuenta la barra superior fija en escritorio para no taparlo, p. ej. `scroll-mt`).
   - **Portal web — referencia de comportamiento esperado:** el flujo `QR_CONTACT_LEFT` → pestaña QR → scroll al título **«Contactos del QR»**.
   - **Portal `/admin` (nuevo alcance 2026-12-13):** replicar el mismo comportamiento en las notificaciones del portal admin para que al seleccionar una notificación se navegue a la sección/pestaña correspondiente de `/admin` y se haga scroll exacto al destino (igual que en el portal web).

## Criterios de aceptación
- [ ] Auditoría de todos los layouts/encabezados confirma que el logo de Tipi es un enlace funcional en páginas internas, públicas y compartidas.
- [ ] Tabla/matriz de todos los tipos de notificación (portal web **y `/admin`**) identificando cuáles son solo informativas y cuáles redirigen con ancla + scroll al título.
- [ ] Cada notificación aplicable en portal web **y `/admin`** navega a la pestaña/sección/subpestaña y deja el título de la sección visible debajo del header fijo.
- [ ] Pruebas unitarias cubriendo el mapeo de rutas/anclas y el scroll destino de notificaciones en ambos portales.

---

### [GH:#180] [024] Auth: Contraseña local para cuentas solo-Google, desvincular Google y alertas de correo pendientes
- **Prioridad:** P2 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:auth-admin, area:security
- **URL:** https://github.com/andresv17/argos-project/issues/180

## Contexto (auditoría sobre Feature 023)
Revisado el código actual de la rama `023-invitaciones-carne-novedades`:
- **Ya desarrollado en Feature 023 (no duplicar):**
  - «Olvidé mi contraseña» / restablecer por correo para cuentas **con contraseña local** (`password-reset-use-cases.ts`, token SHA-256 de un solo uso, vigencia 30 min, revocación de sesiones).
  - Alertas de seguridad por correo: `PASSWORD_CHANGED`, `GOOGLE_LINKED` y `ACCOUNT_DELETED` (`transactional-templates.ts`).
- **Pendiente (objeto de este issue en Feature 024):** lo que se detalla abajo.

## Alcance detallado
1. **Permitir definir contraseña local desde «Olvidé mi contraseña» en cuentas solo-Google:**
   - Hoy (`password-reset-use-cases.ts:91`) si `!hasPassword(account.passwordHash)` solo se envía `PASSWORD_RESET_GOOGLE_ONLY` sin enlace.
   - Cambio requerido: evaluar y habilitar que una cuenta solo-Google pueda usar el enlace de restablecimiento (token SHA-256 de un solo uso) para definir una contraseña local por primera vez si lo necesita.

2. **Botón opcional «Crear contraseña» en «Mi cuenta» (cuentas solo-Google):**
   - Disponible en la sección de seguridad solo cuando la cuenta no tiene contraseña local.
   - Protegido con **re-autenticación previa con Google**, reutilizando el patrón ya existente para borrar cuenta con Google.

3. **Desvincular Google (opcional — `DEUDA-008-DESVINCULAR`):**
   - Hoy `AccountPage.tsx:595` muestra solo el estado sin acciones.
   - Permitir desvincular Google **únicamente si la cuenta ya tiene una contraseña local configurada**, evitando que el usuario quede sin método de acceso.

4. **Alertas de seguridad por correo faltantes:**
   - Completar las notificaciones automáticas al correo principal para los dos nuevos eventos:
     - **Creación de contraseña local** por primera vez (ej. `PASSWORD_CREATED` o `PASSWORD_CHANGED`).
     - **Desvinculación de Google** (`GOOGLE_UNLINKED`).

## Criterios de aceptación
- [ ] Cuenta solo-Google puede definir su primera contraseña local mediante restablecimiento por correo (sin romper neutralidad de respuesta).
- [ ] «Mi cuenta» ofrece «Crear contraseña» para solo-Google con re-autenticación previa de Google.
- [ ] «Desvincular Google» solo está habilitado/permitido en backend y UI cuando existe contraseña local configurada.
- [ ] Se envía alerta de seguridad al correo principal al crear contraseña local y al desvincular Google.
- [ ] Pruebas unitarias/integración cubriendo ambos flujos, guardas de último método de acceso y envíos de correo.

---

### [GH:#181] [024] Admin: Panel de estadísticas agregadas de uso de la plataforma
- **Prioridad:** P2 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:auth-admin
- **URL:** https://github.com/andresv17/argos-project/issues/181

## Objetivo
Registrar y visualizar en `/admin` métricas **agregadas** de uso y comportamiento de la plataforma para aprovechar esa data en decisiones futuras.

## Métricas propuestas (extensible)
- Usuarios únicos activos (diario / mensual, derivado sin exponer datos al usuario)
- Cantidad de accesos / inicios de sesión
- Correos enviados (por tipo/categoría)
- Imágenes/escenas generadas
- Consultas realizadas al Asistente IA
- Enlaces generados (veterinario, cuidador temporal, QR) y escaneos QR
- Altas de mascotas, hogares y acciones de cuidado

## Viabilidad y notas de diseño
- **Viable a costo $0 adicional:** contadores diarios agregados en la misma base de datos (SQLite / PostgreSQL), sin servicios externos.
- **Privacidad y visibilidad:** almacenar solo **totales agregados por métrica y período** (no datos nominales de comportamiento). Uso exclusivo interno de `/admin`; no se muestra ni se notifica en el portal de usuarios.

## Criterios de aceptación
- [ ] Esquema de contadores diarios agregados con paridad SQLite/PostgreSQL.
- [ ] Instrumentación en los casos de uso clave sin bloquear la operación principal.
- [ ] Vista en `/admin` con filtro de rango de fechas y totales por métrica.
- [ ] Pruebas unitarias/integración de conteo y aislamiento solo-admin.

---

### [GH:#182] [024] Admin: Cálculo dinámico de costo mensual estimado por usuario según topes y tarifas
- **Prioridad:** P2 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:auth-admin
- **URL:** https://github.com/andresv17/argos-project/issues/182

## Objetivo
Mostrar en `/admin` cuánto cuesta **estimativamente cada usuario al mes** si consume el 100 % de cada tope configurado, recalculado de forma **dinámica** cada vez que se ajustan topes, modelos, regiones o costos unitarios.

## Viabilidad
- **Muy viable y de bajo esfuerzo:** los topes (escenas, asistente IA, correos, etc.) y las tarifas por modelo/región ya existen en `/admin → Parámetros` y en la configuración del servidor.
- **Salida esperada:** desglose por rubro (en **USD**) + tope máximo por usuario, más tope máximo para los usuarios existentes, más tope máximo proyectado para *N* usuarios activos.

## Criterios de aceptación
- [ ] Función pura de cálculo usando los topes y tarifas vigentes.
- [ ] Desglose por concepto y total mensual en USD mostrado en `/admin → Parámetros`.
- [ ] Al editar cualquier tope/modelo/región (incluso antes de guardar, en vista previa), el cálculo se actualiza dinámicamente.
- [ ] Pruebas unitarias cubriendo cambios de modelo, región y topes.

---

### [GH:#183] [024] UX/UI: Actualizar diseño visual del carné digital de la mascota
- **Prioridad:** P2 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/183

## Objetivo
Actualizar el diseño visual del PNG descargable del **carné digital de la mascota** (entregado en Feature 023, Bloque H) siguiendo la nueva imagen/plantilla de referencia definida por Neo.

## Dependencia previa
- **Entrada requerida de Neo:** adjuntar/indicar la imagen o guía visual final del nuevo diseño del carné antes de implementar.

## Viabilidad
- **Muy viable:** la generación de PNG en cliente (`pet-card-view.ts` / render Canvas) y la lógica de interruptores (microchip/fecha) y QR (`QR-1`) ya existen en Feature 023; el cambio se acota a la maquetación visual y sus pruebas.

## Criterios de aceptación
- [ ] Nuevo diseño implementado en el render Canvas manteniendo resolución, proporciones, nitidez del QR y accesibilidad.
- [ ] Se mantienen las opciones existentes (microchip apagado por defecto, fecha de nacimiento, descarga/compartir, aviso `M-02` si QR desactivado).
- [ ] Pruebas unitarias y capturas visuales actualizadas.

---

## Nuevos Requerimientos Agregados por Neo (2026-12-13, pendientes de issue en GitHub)

### [SIN-GH:024-01] [024] Bug: No se habilita el botón para eliminar cuenta desde perfil tras ingresar contraseña y «ELIMINAR MI CUENTA»
- **Prioridad:** P1 | **Fase / Milestone:** Fase 1 (M1) | **Área:** auth-admin, ux-ui | **Estado:** Todo | **Labels:** bug, area:auth-admin, area:ux-ui
- **Origen:** Reporte directo de Neo (2026-12-13)

## Problema
En la sección de perfil / «Mi cuenta», al intentar eliminar la cuenta ingresando la contraseña actual y escribiendo exactamente el texto de confirmación **`ELIMINAR MI CUENTA`**, el botón para confirmar la eliminación **permanece deshabilitado** y no permite completar el flujo.

## Alcance detallado
1. Auditar la condición de habilitación del botón en la UI de eliminación de cuenta (validación de contraseña, comparación de texto exacto, espacios/recorte, mayúsculas/minúsculas, estado de carga/error, cuentas locales vs. Google).
2. Reproducir el escenario reportado y corregir el bloqueo para que el botón se habilite correctamente cuando se cumplen los requisitos.
3. Verificar que no se debiliten las guardas de seguridad del backend ni la confirmación explícita.

## Criterios de aceptación
- [ ] Con contraseña no vacía y el texto exacto `ELIMINAR MI CUENTA`, el botón de eliminar cuenta se habilita y ejecuta el flujo completo.
- [ ] Se mantiene deshabilitado si falta la contraseña o el texto de confirmación no coincide.
- [ ] Pruebas unitarias/UI cubriendo el caso de cuenta local (y sin regresión en cuenta solo-Google).

---

### [SIN-GH:024-02] [024] Auth/UX: Redirigir a login desde «Cuenta en revisión» cuando la cuenta ya fue aprobada
- **Prioridad:** P2 | **Fase / Milestone:** Fase 2 (M2) | **Área:** auth-admin, ux-ui | **Estado:** Todo | **Labels:** enhancement, area:auth-admin, area:ux-ui
- **Origen:** Reporte directo de Neo (2026-12-13)

## Objetivo
Al registrarse se muestra la página de **«cuenta en revisión»**. Si la cuenta **ya fue aprobada**, permanecer en esa pantalla confunde al usuario: debe redirigir automáticamente a la pantalla de **inicio de sesión (`/login`)** (o al flujo correspondiente).

## Alcance detallado
1. Revisar el flujo de la página «cuenta en revisión» al recargar, reingresar con enlace o consultar estado tras la aprobación en `/admin`.
2. Si el estado de la cuenta ya es aprobado (sin filtrar información sensible ni enumeración de cuentas), redirigir al usuario a **login** (con mensaje claro opcional de que su cuenta ya fue aprobada).
3. Validar que si la cuenta sigue pendiente o fue rechazada, el comportamiento actual se mantenga sin filtrar estados internos indebidos.

## Criterios de aceptación
- [ ] Si una cuenta ya aprobada cae en la vista de «cuenta en revisión», redirige a login.
- [ ] No se expone estado de cuentas ajenas (se preserva neutralidad/seguridad en respuestas públicas).
- [ ] Pruebas unitarias/integración cubriendo estados pendiente y aprobada.

---

### [SIN-GH:024-03] [024] Auth: Correo de confirmación de cuenta previo a aprobación de admin (evaluar fricción)
- **Prioridad:** P2 | **Fase / Milestone:** Fase 2 (M2) | **Área:** auth-admin, security | **Estado:** Todo | **Labels:** enhancement, area:auth-admin, area:security, needs-decision
- **Origen:** Reporte directo de Neo (2026-12-13)

## Objetivo
Evaluar e implementar (según decisión de producto) un paso de **confirmación de correo electrónico** al registrarse: al enviar el formulario de registro, llega un correo pidiendo confirmar la dirección; solo tras hacer clic en el enlace de confirmación la solicitud pasa a la cola de **aprobación de admin**.

## Alcance detallado
1. **Análisis previo de fricción (`needs-decision`):** evaluar pros y contras (evita correos inválidos/typo y cuentas spam en la cola de admin vs. añade un paso extra antes de la revisión y puede bajar conversión si el usuario no abre su correo). Entregar recomendación clara a Neo antes de codificar.
2. Si Neo aprueba el flujo:
   - Enviar correo de confirmación con token de un solo uso y expiración (reutilizando la infraestructura de correo de Feature 023).
   - No enviar la solicitud a aprobación de `/admin` hasta confirmar el correo (o distinguir claramente el estado *«pendiente de confirmar correo»*).
   - Permitir reenvío controlado del correo de confirmación (con rate limiting y respuestas neutrales).
   - Actualizar copy de la pantalla posterior al registro.

## Criterios de aceptación
- [ ] Dictamen breve de fricción/UX y seguridad presentado y aprobado por Neo antes de implementar.
- [ ] Si se aprueba: el enlace de confirmación valida el correo con token seguro de un solo uso y recién entonces habilita la solicitud en `/admin` para aprobación.
- [ ] Pruebas unitarias/integración de envío, expiración, reuso de token y paso a cola de admin.

---

### [SIN-GH:024-04] [024] Bug/UX: Calendario (selector de fecha) sale ligeramente cortado a la derecha al abrirlo
- **Prioridad:** P2 | **Fase / Milestone:** Fase 3 (M3) | **Área:** ux-ui | **Estado:** Todo | **Labels:** bug, area:ux-ui
- **Origen:** Reporte directo de Neo (2026-12-13)

## Problema
Al abrir el componente de **calendario / selector de fecha** (`DateField` / popover), el cuadro del calendario aparece **ligeramente cortado en el borde derecho**, impidiendo ver el contenido completo.

## Alcance detallado
1. Identificar el componente compartido de calendario y las pantallas donde se usa (p. ej. formularios de mascota, «Mi cuenta», filtros).
2. Ajustar el posicionamiento/alineación horizontal del popover (p. ej. `right-0` o cálculo dinámico respecto al viewport / contenedor padre, y revisar `overflow-hidden`/`overflow-x-clip` en contenedores ancestros).
3. Verificar visualización completa a **320 px, 1024 px y 1280 px**, incluyendo cuando el campo está cerca del borde derecho de la pantalla o dentro de un modal/tarjeta.

## Criterios de aceptación
- [ ] El calendario se muestra completo (sin recorte en el borde derecho ni izquierdo) a 320, 1024 y 1280 px.
- [ ] Revisado en las vistas principales donde aparece el selector de fecha.
- [ ] Verificación visual/test de posicionamiento actualizado.

---

### [SIN-GH:024-05] [024] UX/UI: Alinear cajas de texto restantes al estilo de Superdesign (eliminar fondo color crema)
- **Prioridad:** P2 | **Fase / Milestone:** Fase 3 (M3) | **Área:** ux-ui, auth-admin | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:auth-admin
- **Origen:** Reporte directo de Neo (2026-12-13)

## Problema
Algunas cajas de texto (`input` / `textarea` / campos de formulario y modales) aún tienen un formato que no se ajusta a lo sugerido por **Superdesign** y mantienen el fondo **color crema**. Ejemplos reportados:
- Al querer **dar de baja a un usuario** (`/admin → Gestión de usuarios`).
- Cuando se pide **reverificar identidad** (step-up / confirmación de seguridad).
- Cuando se tienen **solicitudes de registro al aprobar** (`/admin → Solicitudes`).

## Alcance detallado
1. Auditar de forma transversal todos los `input`, `textarea` y `select`/cajas de texto de la aplicación (especialmente `/admin`, modales de confirmación y flujos de reverificación de identidad) para detectar clases o tokens residuales de fondo crema.
2. Ajustar esos campos al estilo/tokens definidos por **Superdesign** (fondo, borde, foco, estado deshabilitado y contraste WCAG AA), reutilizando el componente o clases compartidas para evitar futuras regresiones.
3. Verificar visualmente los tres casos reportados y el resto de formularios auditados a **320 px, 1024 px y 1280 px**.

## Criterios de aceptación
- [ ] Los tres flujos reportados (baja de usuario, reverificación de identidad y aprobación de solicitudes de registro) ya no muestran cajas de texto color crema y siguen el estilo de Superdesign.
- [ ] Barrido del resto de formularios/modales confirma cero cajas de texto residuales fuera del estándar de Superdesign.
- [ ] Contraste, estados de foco y visualización a 320, 1024 y 1280 px verificados con pruebas/capturas actualizadas.

---
