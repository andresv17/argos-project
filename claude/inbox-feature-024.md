# Inbox de Requerimientos — Feature 024 (Pulido UX/UI y Gestión /admin)

> **Origen:** GitHub Project #5 (`andresv17`) | **Total ítems:** 13 | **Generado:** 2026-12-14T15:04:24.855Z
> **Instrucción para Architect / Morpheus:** Lee cada requerimiento de este archivo como entrada funcional equivalente al prompt de Neo. Al redactar `tasks.md`, conserva la etiqueta `[GH:#N]` en el encabezado de cada bloque o User Story (o en las tareas `Txxx`) para habilitar la sincronización automática con GitHub Projects.

## Resumen

| ID | Prioridad | Área | Estado | Título |
| --- | --- | --- | --- | --- |
| [GH:#179] | P1 | - | Todo | [024] Admin: Paginación, textos claros, motivos de baja, historial de reinicios de cuota y trazabilidad en Gestión de usuarios |
| [GH:#175] | P2 | - | Todo | [024] UX/UI: Ajustes de copy, saltos de línea en formularios y visualización de USD |
| [GH:#176] | P2 | - | Todo | [024] UX/UI: Actualizar textos guía de secciones de Tipi (Cuidador, Compartir, Propietarios, Registro y QR) |
| [GH:#177] | P2 | - | Todo | [024] Bug/UX: Corregir cuadro con «?» cuando no hay imagen de «Acerca de» en /admin y web |
| [GH:#178] | P2 | - | Todo | [024] UX/UI: Logo de Tipi como enlace en páginas públicas/compartidas y scroll exacto desde notificaciones |
| [GH:#180] | P2 | - | Todo | [024] Auth: Contraseña local para cuentas solo-Google, desvincular Google y alertas de correo pendientes |
| [GH:#181] | P2 | - | Todo | [024] Admin: Panel de estadísticas agregadas de uso de la plataforma |
| [GH:#182] | P2 | - | Todo | [024] Admin: Cálculo dinámico de costo mensual estimado por usuario según topes y tarifas |
| [GH:#183] | P2 | - | Todo | [024] UX/UI: Actualizar diseño visual del carné digital de la mascota |
| [GH:#188] | - | - | Todo | [024] Admin/Bug: Hacer editables los 6 parámetros de invitaciones y verificación de correo en /admin → Parámetros |
| [GH:#189] | - | - | Todo | [024] UX/UI: Ajustes en Novedades («Volver a Novedades» y regla para «Próximamente») |
| [GH:#190] | - | - | Todo | [024] Auth/UX: Corregir pantalla intermedia «Continuando en ARGOS» en callback de Google OAuth |
| [GH:#191] | - | - | Todo | [024] UX/UI: Auditar y eliminar cuadros con fondo color crema (bg-cream / bg-pastel-cream) para alinearlos al ADN superdesign |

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
- **Baja administrativa con hogares compartidos (forzada / sin bloqueo):** actualmente, al intentar dar de baja a un usuario desde `/admin`, la operación se bloquea si el usuario tiene hogares compartidos. Cuando la baja la ejecuta un administrador, debe **omitir esa restricción**, eliminar el perfil del usuario y limpiar/eliminar sus interacciones o membresías existentes en hogares compartidos (con confirmación clara en `/admin` de los hogares/interacciones afectados, sin bloquear la baja).

### 5. Guardar última vez activo (solo uso interno en `/admin`)
- Registrar y persistir la **última vez activo** de cada usuario para futuros desarrollos de red social.
- Visualizarlo **únicamente en `/admin → Gestión de usuarios`** para trazabilidad interna.
- **Restricción estricta de Neo:**
  - **NO** mostrarlo al usuario en la web.
  - **NO** mencionarlo en ningún punto hacia el usuario (ni en UI, ni en avisos, ni en políticas/textos visibles, ni siquiera decir que no se guarda ni hacer referencia alguna).
  - *Nota:* Más adelante se definirá cómo podría usarse en web dado que el portal está enfocado en mascotas y no en personas.

### 6. No eliminar listado de usuarios aceptados en `/admin`
- Cuando un usuario es dado de baja desde portal /admin, se borra el registro de usuarios aceptados, lo cual no debería pasar pues no tiene que ver uno con el otro. Se puede saber a quien se aceptó aunque se elimine al día siguiente.


## Criterios de aceptación
- [ ] Gestión de usuarios pagina de a 20 registros en servidor bajo demanda.
- [ ] «Revocar sesiones» tiene copy y feedback claros.
- [ ] Reinicios de cuota persistidos y visibles en la ubicación acordada de `/admin`.
- [ ] Definido comportamiento de login/bloqueo de correo en usuarios dados de baja e implementado selector de motivo de baja.
- [ ] La baja de usuario desde `/admin` no se bloquea cuando el usuario tiene hogares compartidos: elimina el perfil y limpia sus membresías/interacciones compartidas existentes.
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

### [GH:#178] [024] UX/UI: Logo de Tipi como enlace en páginas públicas/compartidas y scroll exacto desde notificaciones
- **Prioridad:** P2 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/178

## Objetivo
Mejorar la navegación de entrada a Tipi desde páginas públicas/compartidas y el destino exacto de las notificaciones de la plataforma.

## Alcance detallado
1. **Logo de Tipi como vínculo en toda página:**
   - En **toda** página de la aplicación —incluyendo páginas públicas y enlaces compartidos (enlace de veterinario, ficha pública del QR de mascota, etc.)—, el logo de Tipi debe ser un enlace que lleve a Tipi.
   - Objetivo: si un lector externo siente curiosidad, puede acceder fácilmente a Tipi.
   - Nota de seguridad: verificar que en enlaces públicos/compartidos no se filtren tokens en la cabecera `Referer` ni se rompa el aislamiento de la vista.

2. **Scroll exacto al título desde notificaciones con datos o acción:**
   - Toda notificación que sea más que un aviso informativo (es decir, que implique un dato o acción relevante asociada) debe:
     1. Navegar a la pestaña y subpestaña correspondientes.
     2. Hacer scroll exacto apuntando al **título de la sección** (teniendo en cuenta la barra superior fija en escritorio para no taparlo, p. ej. `scroll-mt`).
   - Referencia de comportamiento esperado: el flujo `QR_CONTACT_LEFT` → pestaña QR → scroll al título **«Contactos del QR»**.

## Criterios de aceptación
- [ ] Auditoría de todos los layouts/encabezados confirma que el logo de Tipi es un enlace funcional en páginas internas, públicas y compartidas.
- [ ] Tabla/matriz de todos los tipos de notificación identificando cuáles son solo informativas y cuáles redirigen con ancla + scroll al título.
- [ ] Cada notificación aplicable navega a la pestaña/subpestaña y deja el título de la sección visible debajo del header fijo.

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

5. **Impedir reutilizar la contraseña anterior al cambiar o restablecer contraseña:**
   - Al cambiar contraseña desde «Mi cuenta» o al restablecerla por «Olvidé mi contraseña», validar contra el hash vigente que la nueva contraseña sea distinta a la anterior (devolviendo error claro de validación en dominio/API y UI).
   - Aplicar la misma regla en los tests unitarios e integración correspondientes.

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

### [GH:#188] [024] Admin/Bug: Hacer editables los 6 parámetros de invitaciones y verificación de correo en /admin → Parámetros
- **Prioridad:** - | **Área:** - | **Estado:** Todo | **Labels:** bug, area:auth-admin
- **URL:** https://github.com/andresv17/argos-project/issues/188

## Problema detectado en Feature 023 (producción 2026-12-13)
En `src/presentation/admin/ParametersPanel.tsx` (`others.map(...)`), las 6 claves de invitaciones y verificación de correo:
- `invitations.email.ttl_days`
- `invitations.email.max_active_per_user`
- `invitations.email.ip_limit_per_hour`
- `email.sending_paused`
- `email.verification_required` («Exigir verificar el correo de los registros nuevos»)
- `email.verification.ttl_hours`

se renderizan únicamente como `<Chips>` de solo lectura (sin control editable ni botón guardar), a pesar de que en el backend (`src/domain/platform/admin-parameter-catalog.ts`) todas están declaradas con `writable: true`.

## Alcance en Feature 024
1. Integrar estas 6 claves con controles editables (enteros con límites y booleanos) dentro de `EmailParametersPanel.tsx` / `ParametersPanel.tsx` en `/admin → Parámetros`, manteniendo validaciones y confirmación coherentes.
2. Verificar guardado, recarga y permisos de `SUPER_ADMIN` en pruebas unitarias/UI (320 px y 1280 px).

## Relacionado
- Incluye también revisar deuda menor de 023 en verificación de correo: `DEUDA-023-VERIFICAR-COOLDOWN-UI` (`AccountEmailVerification.tsx:72`).
3. **Mejorar la descripción de Parámetros generales:** revisar y redactar descripciones claras en lenguaje no técnico para los parámetros generales de `/admin → Parámetros` (qué hace cada uno y qué efecto tiene cambiarlo).
4. **Aviso resumen al vencer el enfriamiento de solicitudes pendientes:** si durante los `min_interval_minutes` de enfriamiento entraron solicitudes nuevas, enviar el correo resumen automáticamente al cumplirse el intervalo (sin esperar a que llegue otro registro posterior).

---

### [GH:#189] [024] UX/UI: Ajustes en Novedades («Volver a Novedades» y regla para «Próximamente»)
- **Prioridad:** - | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, needs-decision
- **URL:** https://github.com/andresv17/argos-project/issues/189

## Objetivo
Pulir la vista de detalle de `/novedades` y definir el contenido faltante de **«Próximamente»** en la versión `1.4.0`, dejando establecida la regla operativa para futuras versiones.

## Alcance detallado
1. **Cambiar texto del botón inferior al abrir una novedad (`src/presentation/web/pages/NovedadesPage.tsx`):**
   - Actualmente `NOVEDADES_TEXT.all` muestra **«Ver todas las novedades»**.
   - Cambiarlo a **«Volver a Novedades»**.
   - Revisar si el estado `not-found` debe usar el mismo texto o mantenerse consistente.

2. **Sección «Próximamente» en `1.4.0` (`content/novedades.json`):**
   - Actualmente la entrada `1.4.0` solo incluye `Qué hay de nuevo` y no tiene sección `Próximamente` (a diferencia de `1.3.0`).
   - **Entrada requerida de Neo:** consultar a Neo qué ítems deben incluirse en `Próximamente` para `1.4.0` antes de implementar/publicar.

3. **Regla permanente para futuras versiones (024 en adelante):**
   - Si al preparar las novedades de una nueva versión no está descargada o definida la información de la siguiente feature, el equipo **debe preguntar a Neo** qué poner en la sección `Próximamente` antes de cerrar la entrega.

## Criterios de aceptación
- [ ] Al abrir cualquier tarjeta de `/novedades`, el botón inferior dice **«Volver a Novedades»**.
- [ ] `content/novedades.json` (`1.4.0`) incluye la sección `Próximamente` con el contenido aprobado por Neo.
- [ ] Regla documentada en el flujo/checklist de Novedades para consultar a Neo cuando no exista data de la siguiente feature.
- [ ] Pruebas unitarias/UI de `NovedadesPage` actualizadas.

---

### [GH:#190] [024] Auth/UX: Corregir pantalla intermedia «Continuando en ARGOS» en callback de Google OAuth
- **Prioridad:** - | **Área:** - | **Estado:** Todo | **Labels:** bug, area:ux-ui, area:auth-admin
- **URL:** https://github.com/andresv17/argos-project/issues/190

## Contexto técnico (hallazgo en código)
Durante el callback de Google OAuth (`/api/auth/google/callback` en `src/infrastructure/http/routes/google-auth.routes.ts:62-64` y su equivalente en `src/infrastructure/http/routes/admin.routes.ts:65-66`), el servidor responde una página HTML mínima (`landingPage(path)`) con `<meta http-equiv="refresh" content="0;url=${path}">` en lugar de un `302` directo.

- **Por qué aparece:** cuando el navegador tarda en completar la redirección (por ejemplo, red móvil lenta o cambio de pestaña/ventana durante el login), alcanza a renderizarse el HTML de transición (`Continuando en ARGOS...` + botón/enlace `Continuar`).
- **Por qué se usó:** evita filtrar `code`/`state` en `Referer` (`no-referrer`, sin script inline) y realiza una navegación de primer nivel hacia `/` para compatibilidad con la cookie de sesión `SameSite=Strict` tras volver desde `accounts.google.com`.
- **Por qué aún dice ARGOS:** `google-auth.routes.ts:63` tiene `<title>ARGOS</title>` y `<p>Continuando en ARGOS...</p>`, y `admin.routes.ts:66` tiene `<title>ARGOS</title>`, textos heredados de Feature 008/009 antes del rebranding a **Tipi**.

## Alcance detallado
1. **Eliminar toda referencia visible a «ARGOS» en el callback:**
   - Actualizar `<title>` y el copy de `google-auth.routes.ts` y `admin.routes.ts` a **Tipi** (p. ej., `<title>Tipi</title>` y copy acorde a Tipi).
2. **Evaluar si la pantalla intermedia es evitable o debe rediseñarse con identidad Tipi:**
   - **Opción A (preferida si es viable sin romper seguridad):** verificar si un `302` directo o ajuste equivalente conserva la sesión `SameSite=Strict` en móvil y desktop (respetando `ADR-008-03` y `no-referrer`) para evitar que el usuario vea una pantalla intermedia.
   - **Opción B (si se define que debe mantenerse esa pantalla):** diseñarla acorde a **Tipi** usando la esencia y el ADN visual definidos por **superdesign** (`.claude/skills/superdesign/SKILL.md` / tokens del sistema de diseño de Tipi), manteniendo compatibilidad con las restricciones de seguridad del callback (sin scripts inline ni recursos externos que filtren `Referer`).

## Criterios de aceptación
- [ ] Cero menciones visibles a «ARGOS» en `<title>` o cuerpo HTML de los callbacks de Google Auth y Admin.
- [ ] Evaluado y resuelto si se elimina la pantalla intermedia o, si se mantiene, presentada con diseño acorde a **Tipi** siguiendo la esencia y ADN visual de **superdesign** (sin scripts inline ni enlaces externos).
- [ ] Pruebas de integración/contrato del callback de Google OAuth actualizadas y pasando (incluyendo envío de cookie de sesión y cabeceras `no-referrer` / `no-store`).

---

### [GH:#191] [024] UX/UI: Auditar y eliminar cuadros con fondo color crema (bg-cream / bg-pastel-cream) para alinearlos al ADN superdesign
- **Prioridad:** - | **Área:** - | **Estado:** Todo | **Labels:** bug, area:ux-ui, area:auth-admin
- **URL:** https://github.com/andresv17/argos-project/issues/191

## Problema
Todavía existen cuadros, paneles y cajas de confirmación con fondo **color crema** (`bg-cream` / `bg-pastel-cream`) que rompen con el ADN visual definido por **superdesign** (`.claude/skills/superdesign/SKILL.md` / sistema de diseño de Tipi).

Por ejemplo, en `/admin → Gestión de usuarios`, al intentar **dar de baja a un usuario** (o en la caja de confirmación / revalidación de identidad en `UsersPanel.tsx:380`), el cuadro aparece en color crema (`bg-cream`).

## Inventario inicial detectado en `src/presentation/`
Además del caso reportado en `UsersPanel.tsx`, una búsqueda rápida en código detecta múltiples cuadros/contenedores con `bg-cream` o `bg-pastel-cream`:
- `src/presentation/admin/UsersPanel.tsx` (líneas 380, 490, 530 — `confirmBox` de baja/acciones, contraseña temporal, etc.)
- `src/presentation/admin/RegistrationsPanel.tsx` (línea 235)
- `src/presentation/admin/PromptParameterEditor.tsx` (línea 49)
- `src/presentation/admin/GroupDeleteButton.tsx` (línea 50)
- `src/presentation/admin/SuggestionsPanel.tsx` (línea 180)
- `src/presentation/admin/SceneLimitsPanel.tsx` (línea 79)
- `src/presentation/admin/SoloArbitrationPanel.tsx` (línea 175)
- `src/presentation/web/components/LegalLayout.tsx` (línea 15)
- `src/presentation/web/components/ShareLinks.tsx` (línea 117 — `bg-pastel-cream`)

*(Realizar auditoría completa de todos los cuadros/paneles/diálogos en `web` y `admin` —incluyendo el flujo de revalidación de identidad y variantes `bg-amber-50` / `bg-admin-cream` cuando se usen como tarjetas interiores— para asegurar que no quede ningún cuadro heredado en crema).*

## Alcance detallado
1. **Auditoría completa de UI (`src/presentation/web/` y `src/presentation/admin/`):**
   - Localizar todos los cuadros, tarjetas, modales y cajas de confirmación/revalidación que usen `bg-cream`, `bg-pastel-cream` o tonos crema heredados.
2. **Alineación al ADN visual `superdesign`:**
   - Reemplazar esos fondos/bordes crema por las superficies, bordes, radios y jerarquía visual del sistema de diseño de Tipi (`superdesign`).
   - Verificar contraste y accesibilidad (especialmente en acciones destructivas como dar de baja / eliminar / revalidar identidad).

## Criterios de aceptación
- [ ] Auditados y migrados todos los cuadros con fondo crema (`bg-cream` / `bg-pastel-cream`) en `admin` y `web` (incluida la confirmación/revalidación al dar de baja un usuario).
- [ ] Todos los cuadros migrados respetan los tokens de superficie, borde y contraste del ADN **superdesign** de Tipi.
- [ ] Verificación visual en desktop y móvil + pruebas unitarias/UI pasando.

---
