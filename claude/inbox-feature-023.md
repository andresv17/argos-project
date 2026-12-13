# Inbox de Requerimientos — Feature 023 (Invitaciones, Carné y Novedades)

> **Origen:** GitHub Project #5 (`andresv17`) | **Total ítems:** 10 | **Generado:** 2026-12-09T22:06:34.894Z
> **Instrucción para Architect / Morpheus:** Lee cada requerimiento de este archivo como entrada funcional equivalente al prompt de Neo. Al redactar `tasks.md`, conserva la etiqueta `[GH:#N]` en el encabezado de cada bloque o User Story (o en las tareas `Txxx`) para habilitar la sincronización automática con GitHub Projects.

## Resumen

| ID | Prioridad | Área | Estado | Título |
| --- | --- | --- | --- | --- |
| [GH:#160] | P1 | - | Todo | [023] UX/UI: Pulido visual y de copy en el portal (Solicitudes, Agregar mascota, Chat IA, Escena, Compartir, Registro, Sugerencias y Acerca de) |
| [GH:#163] | P1 | - | Todo | [023] IA y Escenas: Estandarizar límites y cupos (tope mensual en Asistente IA y vista de límites para el usuario) |
| [GH:#164] | P1 | - | Todo | [023] Admin: Gestión de usuarios (consulta, historial de aceptados/eliminados, trazabilidad, baja y cuotas) |
| [GH:#165] | P1 | - | Todo | [023] Admin: Mejoras en Parámetros y Sugerencias (resets de cuotas, tarjetas, textos y panel) |
| [GH:#169] | P1 | - | Todo | [023] Auth: Correo obligatorio en el registro, fecha de nacimiento (18+) y login dual tras vincular Google |
| [GH:#76] | P2 | - | Todo | [023] Permitir enviar invitaciones a usuarios por correo para darse de alta en el portal |
| [GH:#141] | P2 | - | Todo | [023] Permitir dejar datos de contacto del lector al escanear el QR de emergencia |
| [GH:#103] | P3 | - | Todo | [023] Carné / Cédula digital y descargable de cada mascota |
| [GH:#112] | P3 | - | Todo | [023] Foto opcional del cuidador como evidencia al completar una acción de cuidado |
| [GH:#113] | P3 | - | Todo | [023] Página pública de Novedades / Changelog (/novedades) alineada a SemVer |

---

## Detalle de Requerimientos

### [GH:#160] [023] UX/UI: Pulido visual y de copy en el portal (Solicitudes, Agregar mascota, Chat IA, Escena, Compartir, Registro, Sugerencias y Acerca de)
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:ia
- **URL:** https://github.com/andresv17/argos-project/issues/160

## Objetivo
Consolidar las mejoras de UX/UI, jerarquía visual, navegación y copy en las vistas principales del portal de usuario para resolver inconsistencias actuales y mejorar la legibilidad tanto en escritorio como en móvil.

## Problemas actuales y solución propuesta

### 1. Banner faltante en sección «Solicitudes» (`SolicitudesPage.tsx`)
- **Problema:** En el portal web, **Solicitudes** es la única sección que no cuenta con el banner superior estándar con su descripción, a diferencia del resto de secciones de la aplicación.
- **Solución:** Incorporar el mismo componente/estilo de banner superior con título y descripción que utilizan las demás secciones del portal, manteniendo consistencia visual y responsiva.

### 2. Formulario «Agregar mascota» amontonado (`PetForm.tsx`, `PetPhotoPicker.tsx`)
- **Problema:** Con la incorporación de nuevos campos y funcionalidades al crear una mascota, los elementos se ven amontonados y cuesta diferenciar visualmente los campos. En particular, el bloque para **agregar foto** se ve muy comprimido.
- **Solución:** Reorganizar la jerarquía visual, el espaciado y la agrupación de campos, dando al selector/vista previa de foto de la mascota un espacio adecuado y legible en móvil y escritorio.

### 3. Chat de consulta IA sin separación visual (`AssistantChat.tsx`, `SharedAssistant.tsx`)
- **Problema:** En la vista del chat de consulta del **Asistente IA**, el área de conversación no se distingue suficientemente del resto de controles y avisos de la página.
- **Solución:** Encapsular la conversación dentro de un cuadro o tarjeta visualmente diferenciada (borde, fondo, espaciado y jerarquía clara) para que el usuario identifique de inmediato el hilo de mensajes. Validar si se corrigió en Feature 22.

### 4. Placeholder de imagen en «Escena» con signo de interrogación
- **Problema:** Cuando aún no se ha generado una imagen de escena, la interfaz muestra un cuadro con un signo de interrogación (`?`) en el centro, lo que da apariencia de error o recurso roto.
- **Solución:** Reemplazar ese cuadro por una imagen o estado vacío genérico (placeholder ilustrativo / por definir con diseño limpio acorde al portal) que comunique de forma amigable que aún no hay escena generada.

### 5. Etiqueta ambigua «Compartir» en ficha de mascota
- **Problema:** La pestaña/botón **«Compartir»** resulta ambigua frente a otras acciones de compartición del portal (como el código QR o las invitaciones al Tipi), cuando su propósito real es el acceso clínico.
- **Solución:** Renombrar la etiqueta visible a **«Compartir con veterinario»** (y en sus encabezados o referencias asociadas si aplica), verificando que no produzca desbordamientos en la barra de pestañas en escritorio ni en móvil.

### 6. Fricción visual y de copy en el formulario de Registro
- **Problema:**
  1. Debajo del campo de contraseña aparecen de entrada las líneas `Falta: 10 a 128 caracteres`, `Falta: mayúscula`, `Falta: número` y `Falta: símbolo` antes de que el usuario interactúe con el campo, ocupando espacio innecesario.
- **Solución:**
  1. Ocultar los requisitos de contraseña mientras el campo esté vacío y mostrarlos dinámicamente a medida que el usuario empiece a escribir, listando únicamente lo que aún falte.

### 7. Tarjeta final vacía en «Deja tu sugerencia»
- **Problema:** En la vista de sugerencias del portal, la tarjeta final debajo de la caja de sugerencias aparece renderizada y vacía desde el inicio, aun cuando no hay contenido que mostrar.
- **Solución:** No renderizar la tarjeta ni ningún contenedor debajo de la caja de sugerencias cuando no exista contenido que mostrar.

### 8. Integración y transición de la pestaña «Acerca de» en el portal
- **Problema:** La pestaña **«Acerca de»** no se siente integrada como una sección nativa más del portal (parece invocarse como algo aparte/desacoplado). Al hacer clic en **«Acerca de»**, la pestaña **«Deja tu sugerencia»** desaparece por un segundo de la barra de navegación, y vuelve a ocurrir el mismo parpadeo/desaparición al salir de **«Acerca de»**. En cuanto a Deja tu sugerencia, tampoco carga al entrar o recargar la página así que no parece tema de caché. Validar si es tema de Acerca de o de Deja tu sugerencia
- **Solución:** Integrar **«Acerca de»** como una sección nativa del portal bajo el mismo layout, estado de sesión/permisos y barra de navegación que el resto de pestañas, eliminando el parpadeo o desaparición temporal de **«Deja tu sugerencia»** al entrar y salir de ella.

## Criterios de aceptación
- [ ] **Solicitudes** muestra el banner estándar de sección con su descripción en escritorio y móvil.
- [ ] El formulario **Agregar mascota** tiene campos claramente diferenciados, accesibles y con espacio adecuado para la foto de perfil.
- [ ] La conversación del **Asistente IA** se muestra dentro de una tarjeta/contenedor claramente separado con buena legibilidad.
- [ ] Cuando no existe una imagen de **Escena** generada, se muestra un placeholder/imagen genérica limpia y acorde al portal en lugar del cuadro con interrogante (`?`).
- [ ] La etiqueta visible muestra **«Compartir con veterinario»** en lugar de **«Compartir»** sin desbordamientos en la barra de pestañas.
- [ ] En **Registro**, los requisitos `Falta: ...` solo aparecen al escribir la contraseña y únicamente para lo que falte.
- [ ] En **Registro**, el consentimiento de IA inicia con `Acepto activar...` y los asteriscos `*` tienen leyenda explicativa o fueron retirados.
- [ ] En **Deja tu sugerencia**, no se muestra ninguna tarjeta ni espacio vacío debajo de la caja de sugerencias cuando no hay elementos que mostrar.
- [ ] **Acerca de** opera integrada como sección nativa dentro del layout/navegación del portal y entrar o salir de ella no hace desaparecer ni parpadear la pestaña **«Deja tu sugerencia»**.

---

### [GH:#163] [023] IA y Escenas: Estandarizar límites y cupos (tope mensual en Asistente IA y vista de límites para el usuario)
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:auth-admin, area:dominio, area:ia
- **URL:** https://github.com/andresv17/argos-project/issues/163

## Problema
1. Actualmente, el usuario ve de forma clara sus límites y cupos disponibles en **Escena** (`SceneAllowancesPanel.tsx`), pero en **Asistente IA** (`AssistantChat.tsx`) no se le muestran sus límites de manera equivalente.
2. El cupo de consultas del **Asistente IA** solo maneja límite diario y tope global diario, mientras que **Escena** maneja un esquema más completo que incluye cupo mensual.

## Objetivo
- **Agregar un cupo mensual** adicional para las consultas del Asistente IA (además del diario/global), estandarizando los campos de configuración entre **Escena** y **Asistente IA** con una estructura similar (aunque representen contadores distintos).
- **Mostrar al usuario los límites del Asistente IA** en la interfaz con un diseño y nivel de claridad equivalente al utilizado en **Escena**.

## Criterios de aceptación
- [ ] El Asistente IA cuenta con parámetro de cupo mensual configurable en `/admin → Parámetros` y aplicado en backend.
- [ ] Los campos de cupos/límites de Escena y Asistente IA siguen una nomenclatura y estructura estandarizada en `/admin`.
- [ ] El usuario puede consultar sus límites y cupo restante de Asistente IA en un bloque visual similar al de Escena.

---

### [GH:#164] [023] Admin: Gestión de usuarios (consulta, historial de aceptados/eliminados, trazabilidad, baja y cuotas)
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:auth-admin, area:dominio, area:ia
- **URL:** https://github.com/andresv17/argos-project/issues/164

## Objetivo
Crear la pestaña de **Gestión de Usuarios** en `/admin` para consultar usuarios existentes (activos e inactivos/eliminados), visualizar su trazabilidad completa del ciclo de vida y ejecutar acciones administrativas puntuales, además de incorporar el historial de usuarios aceptados en `/admin → Solicitudes`.

## Alcance

### 1. Pestaña `/admin → Gestión de Usuarios` (consulta y listado)
- **Consulta y listado de usuarios existentes:** Permitir buscar por `username` (y filtrar/listar usuarios existentes) mostrando un resumen seguro de su estado de cuenta, datos de trazabilidad y consumo actual de cuotas (Escenas, Asistente IA, Sugerencias).
- **Listado de usuarios eliminados:** Sección o filtro dedicado dentro de Gestión de Usuarios para consultar cuentas **Inactivas / Eliminadas**.
- **Datos visibles por usuario consultado:**
  - **Fecha y hora de solicitud de alta** en la página.
  - **Fecha y hora de aceptación** de la solicitud.
  - **Estado:** `Activo` o `Inactivo`.
  - **Edad** (calculada a partir de la fecha de nacimiento capturada en el registro).
  - **Si está `Inactivo`:**
    - **Fecha y hora de eliminación**.
    - **Canal de eliminación:** `Dado de baja` (por administrador en `/admin`) o `Eliminación voluntaria por portal web` (por el propio usuario).

Mostrar al final la cantidad de resultados

### 2. Trazabilidad histórica de existencia de usuario
- Conservar un registro mínimo de trazabilidad de existencia de usuario aunque su cuenta sea eliminada (por baja administrativa o eliminación voluntaria), de modo que el estado pase a `Inactivo` con su fecha y canal de eliminación sin perder la trazabilidad histórica de altas/bajas.
- Asegurar que la retención de este registro de trazabilidad no conserve datos operativos/personales innecesarios tras la eliminación de la cuenta y sea coherente con la política de datos vigente.

### 3. Historial de usuarios aceptados en `/admin → Solicitudes`
- Agregar en la pestaña **Solicitudes** de `/admin` un **historial de usuarios aceptados**, mostrando al menos usuario, fecha/hora de solicitud y fecha/hora de aceptación. Mostrar los últimos 10 en pantalla ya que la sección de gestión de usuarios permitirá buscarlos a todos.

### 4. Fecha de nacimiento en registro y mención en Términos y Condiciones
- En el formulario de registro (coordinado con #169), cuando el usuario confirme que es **mayor de 18 años**, solicitar su **fecha de nacimiento** y validar la mayoría de edad en frontend y backend.
- **Términos y Condiciones (sin impactar Política de Datos):** Mencionar explícitamente en **Términos y Condiciones** que la fecha de nacimiento se solicita **únicamente para efectos de confirmación de edad (18+)**.

### 5. Reinicios individuales de cuota y acciones administrativas
- **Reinicios individuales de cuota por usuario:**
  - Reiniciar cuota de **Escenas** para ese usuario.
  - Reiniciar cuota de **Asistente IA** para ese usuario.
  - Reiniciar cuota/cupo de **Sugerencias** para ese usuario.
- **Acciones de cuenta y soporte:**
  - Dar de baja / desactivar o suspender al usuario (con confirmación explícita, registro en auditoría y marcación de canal `Dado de baja`).
  - Reiniciar contraseña / emitir flujo administrativo de restablecimiento (alineado con la gestión existente de contraseñas en `/admin`).
  - Otras acciones pertinentes de soporte (p. ej. revocar sesiones activas / desbloquear cuenta si aplica).

## Criterios de aceptación
- [ ] Existe una pestaña de **Gestión de Usuarios** en `/admin` (con control de acceso por rol adecuado) que permite consultar/listar usuarios existentes (`Activo` e `Inactivo`) y ver el listado de **usuarios eliminados**.
- [ ] Al consultar un usuario se muestra: fecha y hora de solicitud de alta, fecha y hora de aceptación, estado (`Activo` / `Inactivo`), edad, y si está `Inactivo`, fecha de eliminación y canal (`Dado de baja` o `Eliminación voluntaria por portal web`).
- [ ] Al eliminar una cuenta (por `/admin` o voluntariamente desde el portal web), se conserva el registro de trazabilidad histórica marcado como `Inactivo` con fecha y canal de eliminación.
- [ ] `/admin → Solicitudes` incluye un **historial de usuarios aceptados** con fechas y horas de solicitud y aceptación.
- [ ] El registro solicita **fecha de nacimiento** al confirmar mayoría de edad (18+), validándola en UI y backend, y los **Términos y Condiciones** indican que se solicita para efectos de confirmación de edad sin impactar la Política de Datos.
- [ ] Un admin autorizado puede reiniciar individualmente las cuotas de **Escenas**, **Asistente IA** y **Sugerencias**, dar de baja y reiniciar contraseña de un usuario con confirmación segura y auditoría.

---

### [GH:#165] [023] Admin: Mejoras en Parámetros y Sugerencias (resets de cuotas, tarjetas, textos y panel)
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:auth-admin, area:dominio, area:ia
- **URL:** https://github.com/andresv17/argos-project/issues/165

## Objetivo
Consolidar las mejoras funcionales y visuales de las pestañas **Parámetros** y **Sugerencias** en `/admin`, eliminando riesgos operativos en los resets de cuotas, estandarizando las tarjetas y corrigiendo textos locales o etiquetas obsoletas.

## Problemas actuales y solución propuesta

### 1. Resets de cuotas incompletos y riesgosos en `/admin`
- **Problema:**
  1. No existe un **reset general** de cuota de consultas para el **Asistente IA** en `/admin`, equivalente al de Escenas.
  2. El control de limpieza/reset de **Sugerencias** (`SuggestionsCleanup.tsx`) vive en la pestaña `Sugerencias` en lugar de `Parámetros`, y su comportamiento actual resulta riesgoso: un error de un administrador podría **borrar todas las sugerencias** de la bandeja.
- **Solución:**
  1. Agregar en `/admin → Parámetros` un **reset general de cuota de consultas del Asistente IA** (con confirmación en línea y auditoría).
  2. **Mover el reset de cuota de Sugerencias a `Parámetros`**, separando claramente el reinicio de cuota de cualquier acción destructiva sobre las sugerencias almacenadas.
  3. **Restringir y blindar** cualquier acción destructiva de vaciado masivo sobre sugerencias para evitar borrados accidentales (apoyándose en los reinicios individuales de la pestaña de gestión de usuarios).

### 2. Falta de estandarización, textos locales y etiquetas obsoletas en `/admin → Parámetros`
- **Problema:**
  1. Los distintos bloques (`ParametersPanel.tsx`, `AiParametersPanel.tsx`, `SuggestionsParametersPanel.tsx`, `VetParametersPanel.tsx`, `SceneLimitsPanel.tsx`, etc.) lucen como islas diferentes en lugar de compartir una estructura uniforme.
  2. El campo **«Texto base de la escena»** ocupa demasiado espacio fijo en pantalla.
  3. En textos de parámetros/asistente (`suggestions-parameters-view.ts`, `ai-parameters-view.ts`, `vet-parameters-view.ts`, `SharedAssistant.tsx`) aún aparecen referencias locales como `(día civil de Bogotá)` o `(hora de Bogotá)`.
  4. En los selectores de modelos de **Sugerencias** y **Asistente IA** (`ai-parameters-view.ts`) aún aparecen modelos marcados como `NO VERIFICADO`.
- **Solución:**
  1. Replicar el diseño estandarizado de las tarjetas de **costos/techos** (tiles de valor vigente/por defecto y bloques homogéneos) en toda la pestaña `Parámetros`.
  2. Volver **contraíble** el campo **«Texto base de la escena»**.
  3. Eliminar toda mención a `Bogotá` / `día civil de Bogotá` / `hora de Bogotá` en textos visibles de usuario y admin.
  4. Retirar la marca `NO VERIFICADO` de los modelos ya validados en **Sugerencias** y **Asistente IA** cuando existan.

### 3. Presentación deficiente en `/admin → Sugerencias` (`SuggestionsPanel.tsx`, `SuggestionsTeamPanel.tsx`)
- **Problema:** La presentación general de la pestaña **Sugerencias** y, en particular, el **botón de cargar foto** de los operadores se ven desalineados y con estilo poco claro.
- **Solución:** Pulir la presentación visual de las tarjetas/bloques de gestión de Sugerencias y corregir el diseño, alineación y visibilidad del botón de **cargar foto** para que sea consistente con el resto del portal administrativo en escritorio y móvil.

## Criterios de aceptación
- [ ] `/admin → Parámetros` incluye reset general de cuota de Asistente IA con confirmación en línea y auditoría.
- [ ] El reset de cuota de Sugerencias vive en `/admin → Parámetros` y no borra sugerencias registradas; acciones destructivas masivas quedan protegidas o retiradas.
- [ ] Todos los bloques de `/admin → Parámetros` comparten una estructura visual estandarizada de tarjetas y el campo «Texto base de la escena» es contraíble.
- [ ] No existen menciones a `Bogotá` / `día civil de Bogotá` en textos visibles de usuario o admin.
- [ ] Se retira la etiqueta `NO VERIFICADO` de los modelos validados en Sugerencias y Asistente IA.
- [ ] El panel `/admin → Sugerencias` y el botón de **cargar foto** se ven alineados y consistentes en escritorio y móvil.

---

### [GH:#169] [023] Auth: Correo obligatorio en el registro, fecha de nacimiento (18+) y login dual tras vincular Google
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:auth-admin
- **URL:** https://github.com/andresv17/argos-project/issues/169

## Problema
1. Actualmente es **opcional** registrar el correo electrónico al crear una cuenta en el portal, lo que impide garantizar canales de comunicación esenciales (envío de mensajes, restablecimiento de contraseñas, etc.).
2. Si un usuario se registra sin Google (usando correo distinto a Gmail o correo local) y posteriormente vincula su cuenta de Google, el sistema **solo permite iniciar sesión con usuario** si no se usa Google, en lugar de mantener habilitados ambos flujos (Google SSO y usuario/correo + contraseña).
3. El registro solo pide confirmación por checkbox de mayoría de edad (`18+`) sin capturar ni validar la **fecha de nacimiento**, necesaria para verificación efectiva de edad y trazabilidad en `/admin → Gestión de Usuarios` (#164).

## Objetivo
Hacer obligatorio el registro de correo electrónico al crear una cuenta (permitiendo cualquier dominio válido, incluido no-Gmail), solicitar la **fecha de nacimiento** al confirmar mayoría de edad (`18+`) con mención en Términos y Condiciones, y garantizar el inicio de sesión dual cuando el usuario vincule posteriormente una cuenta de Google.

## Alcance
- **Correo obligatorio en registro:** Exigir un correo electrónico válido al crear cuenta tanto en UI como en backend.
- **Correos distintos a Gmail:** Permitir el registro con cualquier correo válido sin restringirlo a Gmail.
- **Fecha de nacimiento en registro (18+):**
  - Al confirmar el checkbox `Soy mayor de edad (18+)`, solicitar obligatoriamente la **fecha de nacimiento** y validar en frontend y backend que el usuario tenga al menos 18 años.
  - Actualizar **Términos y Condiciones** indicando explícitamente que la fecha de nacimiento se solicita **únicamente para efectos de confirmación de edad**, sin impactar la Política de Datos/Privacidad.
  - Persistir el dato para cálculo de **edad** en la consulta administrativa de #164.
- **Login dual tras vincular Google:** Si un usuario se registra con correo (Gmail o diferente) y posteriormente vincula Google, deben quedar habilitados **ambos** métodos de acceso:
  - Iniciar sesión con Google (SSO).
  - Iniciar sesión con **usuario o correo** y contraseña, según decida el usuario.

## Criterios de aceptación
- [ ] El formulario y el endpoint de creación de cuenta exigen un correo electrónico válido de forma obligatoria.
- [ ] Es posible registrarse con un correo distinto a Gmail sin restricciones.
- [ ] Al marcar mayoría de edad (`18+`) en el registro, se solicita la **fecha de nacimiento** y se valida que corresponda a >= 18 años en UI y backend.
- [ ] Los **Términos y Condiciones** mencionan que la fecha de nacimiento se solicita para efectos de confirmación de edad, sin modificar la Política de Datos.
- [ ] Si un usuario con cuenta local vincula Google posteriormente, conserva ambos métodos de inicio de sesión activos (Google SSO y usuario/correo + contraseña).
- [ ] El inicio de sesión tradicional acepta tanto nombre de usuario como correo electrónico cuando el usuario decide iniciar sin Google.

---

### [GH:#76] [023] Permitir enviar invitaciones a usuarios por correo para darse de alta en el portal
- **Prioridad:** P2 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:auth-admin
- **URL:** https://github.com/andresv17/argos-project/issues/76

## Objetivo
Implementar la infraestructura base de envío de correo electrónico en Tipi (`EmailSenderPort`, dominio `tipi.pet`, SPF/DKIM/DMARC y control operativo en `/admin`) y habilitar las acciones principales que dependen de correo electrónico: invitaciones de alta, restablecimiento de contraseña, confirmaciones de cuenta/seguridad, notificaciones por correo (con opt-in por defecto apagado salvo lectura de QR) y listas de suscripción (altas y bajas).

---

### Alcance

#### 1. Invitación por correo para darse de alta en el portal (alcance base)
- **Invitación desde el portal:** opción para invitar por correo electrónico a la plataforma (en «Mi cuenta» o sección dedicada, y como flujo integrado al invitar a un Tipi/co-propiedad/cuidador cuando el correo no corresponda a una cuenta existente, extendiendo la búsqueda de la Feature 020 `[GH:#143]`).
- Validación de formato de correo (máx. 254 caracteres) y respuesta neutra (`202`) para no confirmar ni negar si el correo ya tiene cuenta en Tipi.
- **Envío de correo transaccional y enlace único:**
  - Generar un token de un solo uso con expiración configurable (por defecto 7 días), guardando únicamente su hash en base de datos.
  - Enviar correo con remitente del dominio (`tipi.pet`) indicando quién invita y un botón/enlace directo a `/registro?invite=<token>` (sin incluir datos de mascotas ni información clínica).
  - Permitir consultar invitaciones enviadas pendientes, reenviar (rotando el token) o cancelar/revocar antes de que se usen.
- **Registro del invitado:**
  - Al abrir `/registro?invite=<token>` con un token vigente, pre-cargar el correo invitado (y validar coincidencia si se registra con Google SSO).
  - Al completar el alta, marcar el token como consumido e invalidarlo inmediatamente; si la invitación venía asociada a un Tipi o co-propiedad, dejar la invitación correspondiente lista en su bandeja de Solicitudes.
  - Definir si el registro con invitación válida entra directo como `ACTIVE` o pasa por aprobación en `/admin` (Feature 009) marcado como «Invitado por X».

#### 2. Restablecimiento de contraseña (Forgot / Reset Password)
- Flujo público de solicitud de restablecimiento (`POST /api/auth/password-reset/request`) con respuesta neutra (`202`) para no enumerar cuentas existentes y rate limit por IP/correo.
- Generación de token opaco de un solo uso con vigencia corta (ej. 15–30 minutos), almacenando únicamente su hash SHA-256 en BD.
- Enlace único en el correo hacia `/restablecer-clave?token=<token>` para definir nueva contraseña cumpliendo la política de contraseñas vigente.
- Al confirmar el restablecimiento: consumir e invalidar el token, revocar todas las sesiones activas de la cuenta y enviar correo informativo de cambio de contraseña.
- Contemplar cuentas creadas únicamente con Google SSO (definir si permite establecer contraseña local o informa de acceso con Google sin filtrar estado en la respuesta HTTP).

#### 3. Confirmaciones y correos de cuenta / operación
- **Verificación de correo en registro tradicional:** enlace de confirmación de propiedad del correo al registrarse (retomando lo diferido en Feature 008/009 `REQ-SSO8-002`).
- **Flujo de aprobación en `/admin` (Feature 009):**
  - Correo al usuario cuando su cuenta `PENDING` es **aprobada** (`ACTIVE`) o **rechazada** (`REJECTED`).
  - Correo opcional al administrador (`ARGOS_ADMIN_EMAILS`) cuando existan solicitudes de registro pendientes por aprobar (retomando `D9-01` diferido en Feature 009).
- **Confirmaciones de seguridad de cuenta:**
  - Aviso de cambio de contraseña exitoso.
  - Aviso/confirmación de vinculación de Google SSO.
  - Confirmación de eliminación de cuenta.

#### 4. Notificaciones por correo electrónico (todas desactivadas por defecto, excepto QR)
Extender las preferencias del Centro de Notificaciones (`016`) con un canal de **correo electrónico** independiente de las notificaciones in-app:
- **Regla de valores por defecto (Privacy / Anti-spam by design):**
  - **Todas las notificaciones por correo nacen DESACTIVADAS (`false`) por defecto.**
  - **Única excepción ACTIVADA (`true`) por defecto:** **Lectura de QR de mascota (`QR_SCANNED`)**, incluyendo cuando alguien escanea la placa/ficha de emergencia o deja sus datos de contacto (`#141`), para alertar de inmediato a propietario y co-propietarios sin exponer datos sensibles del dueño al lector.
- **Categorías configurables (opt-in en «Mi cuenta → Preferencias de notificaciones»):**
  - `QR_SCANNED` (lectura de QR / contacto de emergencia): **Activada por defecto**.
  - `ACTION_REQUIRED` (invitaciones a Tipi/co-propiedad, solicitudes de propietario, reclamos de microchip y disputas): Desactivada por defecto.
  - `HEALTH_QR` restante (alertas de vacunas `VACCINE_DUE_SOON`, desparasitación `DEWORMING_DUE_SOON`, desactivación automática de QR `QR_AUTO_DEACTIVATED`): Desactivada por defecto.
  - `CAREGIVER` (dosis registradas, rutinas vencidas, enlaces de cuidador): Desactivada por defecto.
  - `ACTIVITY` (nuevos registros clínicos, fotos en álbum, cambios de escena): Desactivada por defecto.

#### 5. Listas de suscripción (Altas y bajas) — Validación técnica
**Resultado de validación:** **Sí es viable y recomendable implementarlo** (además de ser requisito de entregabilidad de Gmail/Yahoo y normativa anti-spam para correos no transaccionales).
- **Separación de tipos de correo:**
  - *Transaccionales estrictos / seguridad* (recuperar contraseña, verificar correo, invitaciones solicitadas, alertas de seguridad, aprobación de cuenta): siempre se envían cuando el usuario o flujo los dispara; no pertenecen a listas de suscripción.
  - *Listas de suscripción y notificaciones opcionales* (ej. notificaciones de actividad/salud, resumen periódico de salud/vacunas, novedades/changelog de Tipi `#113`): sujetos a alta y baja explícita.
- **Altas (Opt-in):**
  - Todas las listas opcionales nacen desactivadas (`false`).
  - El usuario puede darse de alta/baja por tópico desde «Mi cuenta → Preferencias de correo / suscripciones» (y opcionalmente mediante checkbox no premarcado durante el registro para Novedades).
- **Bajas en 1 clic (RFC 8058):**
  - Incluir cabeceras `List-Unsubscribe` y `List-Unsubscribe-Post: List-Unsubscribe=One-Click` en todo correo de notificación o lista.
  - Incluir enlace visible al pie del correo hacia una ruta pública sin necesidad de iniciar sesión (`/baja-correo?token=<token>` / `POST /api/email/unsubscribe`), firmada con token opaco o HMAC por `(userId, tópico)` para ejecutar la baja inmediata en base de datos.
- **Fuente de verdad y rebotes:**
  - Guardar el estado de suscripciones/preferencias en la base de datos de Tipi (sin depender del proveedor de correo como fuente de verdad) y, en la medida que el proveedor lo soporte, escuchar webhooks de *bounce* / *spam complaint* para suspender envíos a direcciones inválidas.

#### 6. Otras acciones del portal con uso de correo
- Envío de correo al invitar a usuarios existentes a un Tipi, co-propiedad o como cuidador (según su preferencia opt-in en `ACTION_REQUIRED`).
- Recordatorios sanitarios programados (`VACCINE_DUE_SOON`, `DEWORMING_DUE_SOON`) y de rutinas/enlaces de cuidador (`CARE_ROUTINE_OVERDUE`, `CARE_LINK_EXPIRING`) para usuarios que activen la preferencia.
- Notificaciones de reclamo de microchip (`CHIP_CLAIM_RECEIVED`) y apertura/resolución de disputas (`DISPUTE_OPENED`, `DISPUTE_RESOLVED`) para usuarios con preferencia activa.
- Lista opcional de **Novedades / Changelog** (`/novedades`, `#113`) cuando se publiquen nuevas versiones relevantes.

---

### Control de abuso, privacidad y operación
- Límite de invitaciones activas/periódicas por usuario (editable en `/admin → Parámetros`) y rate limit por IP en endpoints públicos de correo (invitación, reset de contraseña, reenvío de verificación, baja).
- Interruptor en `/admin → Parámetros` para pausar el envío de correos en caliente sin redeploy (y opcionalmente modo solo-críticos / pausa total).
- Cero correos ni tokens planos en logs o auditoría; puerto hexagonal `EmailSenderPort` con adaptador nulo/memoria para tests y proveedor real en producción.
- Credenciales del proveedor de envío en Secret Manager y registros `SPF` / `DKIM` / `DMARC` en Cloudflare para `tipi.pet`.

---

### [GH:#141] [023] Permitir dejar datos de contacto del lector al escanear el QR de emergencia
- **Prioridad:** P2 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/141

## Idea
Cuando alguien encuentre una mascota extraviada y escanee su placa/ficha QR (`/e/:token`), permitirle dejar sus datos de contacto y una nota breve para el dueño (además de ver el teléfono del dueño si está habilitado).

## Detalle inicial
- **Formulario público acotado:** nombre o apodo, teléfono/medio de contacto, nota opcional (ej. dónde la vio o la tiene resguardada).
- **Notificación al dueño:** avisar al propietario y co-propietarios en el Centro de Notificaciones Tipi (`016`) sin exponer datos sensibles de la cuenta del dueño.
- **Seguridad y anti-spam:** aplicar rate-limit por IP y validación estricta/sanitización de campos, activo únicamente cuando la tarjeta QR esté encendida.

---

### [GH:#103] [023] Carné / Cédula digital y descargable de cada mascota
- **Prioridad:** P3 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/103

## Idea
Generar un **carné / cédula visual de cada mascota** (descargable como imagen/PDF y compartible) con identidad Tipi.

## Detalle inicial
- Incluye foto/avatar, nombre, especie, raza, edad/fecha de nacimiento, sexo, microchip opcional y código QR de emergencia (si está activo).
- Diseñado también para ser reutilizable en las **mascotas en adopción de fundaciones** (el adoptante recibe el carné Tipi desde el día 1).
- Gran potencial de viralidad orgánica en redes sociales (historias/WhatsApp con marca `tipi.pet`).

---

### [GH:#112] [023] Foto opcional del cuidador como evidencia al completar una acción de cuidado
- **Prioridad:** P3 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/112

## Idea
Permitir que un cuidador (con cuenta o mediante enlace temporal) adjunte de forma **opcional** una foto al registrar una acción del Modo Cuidador (ej. foto del plato servido, foto de la pastilla suministrada o del paseo).

## Consideraciones técnicas y de costos
- Reutiliza GCS con URLs firmadas, saneo de metadatos (sin EXIF/GPS) y límites estrictos de peso/resolución.
- **Retención corta obligatoria** (ej. 7–15 días con purga automática) para evitar que fotos diarias de comidas/pastillas llenen rápidamente el almacenamiento gratuito de GCS (5 GB).
- Evaluar si aplica para plan gratuito (con cuota/retención corta) o como beneficio del plan anual.

---

### [GH:#113] [023] Página pública de Novedades / Changelog (/novedades) alineada a SemVer
- **Prioridad:** P3 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/113

## Idea
Crear una página pública **`/novedades`** (Changelog) que muestre de forma clara y amigable las mejoras y correcciones de cada versión SemVer (`v1.0.0`, `v1.1.0`, `v1.2.0`...).

## Detalle inicial
- Fuente de verdad en Git (archivo Markdown/JSON versionado, siguiendo el patrón de textos legales de la Feature 013, sin tabla adicional en BD).
- Enlace discreto desde el footer o indicador sutil cuando se publica una nueva versión `MENOR` o `MAYOR`.
- Redacción orientada a dueños de mascotas (lenguaje humano, sin jerga técnica).

---
