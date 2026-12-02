# Inbox de Requerimientos — Feature 015 (Invitaciones, Cuidador 2.0 y /admin)

> **Origen:** GitHub Project #5 (`andresv17`) | **Total ítems:** 7 | **Generado:** 2026-11-29T13:14:53.658Z
> **Instrucción para Architect / Morpheus:** Lee cada requerimiento de este archivo como entrada funcional equivalente al prompt de Neo. Al redactar `tasks.md`, conserva la etiqueta `[GH:#N]` en el encabezado de cada bloque o User Story (o en las tareas `Txxx`) para habilitar la sincronización automática con GitHub Projects.

## Resumen

| ID | Prioridad | Área | Estado | Título |
| --- | --- | --- | --- | --- |
| [GH:#88] | P1 | - | Todo | [015] Invitaciones enviadas y autocompletado de usuarios en Co-propiedad y Tipis |
| [GH:#89] | P1 | - | Todo | [015] Pulido UX del Modo Cuidador: límites visibles, copy claro y próxima rutina con fecha |
| [GH:#90] | P1 | - | Todo | [015] Enlace temporal para cuidadores ocasionales con registro de tomas (Opción B) |
| [GH:#91] | P1 | - | Todo | [015] Gobernanza /admin: ABSENCE_MIN_INACTIVE_DAYS parametrizable, person_id en portal y arbitraje de admin único |
| [GH:#97] | P1 | - | Todo | [015] Pulido UX y correcciones de Ficha QR y teléfono de cuenta |
| [GH:#110] | P1 | - | Todo | [015] Corregir estado de sesión tras reiniciar navegador (sin sesiones zombie) |
| [GH:#111] | P2 | - | Todo | [015] Versión SemVer del portal, métricas públicas de confianza y QRs promocionales (?src=) |

---

## Detalle de Requerimientos

### [GH:#88] [015] Invitaciones enviadas y autocompletado de usuarios en Co-propiedad y Tipis
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:dominio
- **URL:** https://github.com/andresv17/argos-project/issues/88

## Contexto y problema
Al invitar a otra persona a co-propiedad de una mascota o a un Hogar/Tipi:
- Quien invita no tiene una vista clara de las **invitaciones enviadas** (salientes) y su estado.
- Tampoco aparecen **sugerencias de usuario** (autocompletado) de forma consistente en ambos flujos de invitación.

## Objetivo
1. **Mostrar Invitaciones enviadas** (salientes) tanto en **Co-propiedad** como en **Hogar/Tipi**, indicando destinatario, estado (`INVITED`, expirada/cancelada según corresponda) y fecha, con opción de cancelar si aplica.
2. **Habilitar sugerencias de usuario (autocompletado)** tanto al invitar a **Co-propiedad** como al invitar a **Hogar/Tipi**, reutilizando un componente y contrato seguros.

## Consideraciones de seguridad y privacidad
- Mantener defensas anti-enumeración y límites de tasa en la búsqueda de usuarios (revisar compatibilidad con `INV-OWN12-004` y políticas de privacidad de 008/012 en fase de diseño).
- En invitaciones enviadas de co-propiedad, no filtrar información sensible de cuentas que no correspondan.

## Criterios de aceptación
- [ ] Existe listado visible de **Invitaciones enviadas** en el flujo de Co-propiedad y en el flujo de Hogar/Tipi.
- [ ] Ambos formularios de invitación ofrecen sugerencias de usuario (autocompletado) con selección por mouse y teclado.
- [ ] La búsqueda de sugerencias respeta límites de tasa, mínimo de caracteres y reglas de privacidad acordadas con `/trinity` y `/rama`.
- [ ] Responsive y accesible (combobox ARIA, WCAG 2.2 AA).

---

### [GH:#89] [015] Pulido UX del Modo Cuidador: límites visibles, copy claro y próxima rutina con fecha
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/89

## Contexto y problema
Al probar el Modo Cuidador en local se identificaron tres fricciones directas de usabilidad:
1. No se informa claramente al usuario **cuántas rutinas puede crear** (tope de 20 activas y 100 en total incluyendo versiones/inactivas).
2. El texto explicativo del nivel de cuidador (*"El nivel solo gobierna las rutinas y los registros de cuidado de esta mascota. No cambia lo que el cuidador puede hacer con pesos, medidas, eventos sanitarios, archivos y fotos. Sin nivel, el cuidador solo ve el cuidado."*) resulta demasiado técnico y confuso.
3. Cuando ya no quedan rutinas pendientes para el día de hoy, la vista queda vacía en lugar de mostrar cuándo toca la siguiente.

## Objetivo
1. **Mostrar los límites de rutinas** de forma clara y discreta en la interfaz (p. ej. contador `X / 20 rutinas activas` y aviso claro al acercarse o alcanzar el tope).
2. **Reescribir el copy de permisos del cuidador** en lenguaje simple y humano (p. ej. separar en 2 frases cortas qué controla este permiso —ver rutinas vs marcar tomas/comidas— y aclarar sin jerga que su rol en el hogar sigue igual).
3. **Mostrar la próxima rutina programada con fecha y hora** cuando no haya más ocurrencias pendientes para el día de hoy.

## Criterios de aceptación
- [ ] El editor/listado de rutinas muestra claramente el cupo actual frente al límite (`MAX_ROUTINES_PER_PET = 20`) y explica el límite de historial de versiones si aplica.
- [ ] El texto de niveles `VIEW_ONLY` / `BASIC_LOG` es claro, breve y entendible sin tecnicismos (validado en revisión UX).
- [ ] Cuando no quedan pendientes para hoy, el Modo Cuidador muestra la **próxima rutina programada con su fecha y hora** (zona `America/Bogota`).
- [ ] Sin regresiones en permisos de servidor ni accesibilidad WCAG 2.2 AA.

---

### [GH:#90] [015] Enlace temporal para cuidadores ocasionales con registro de tomas (Opción B)
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:dominio, needs-decision
- **URL:** https://github.com/andresv17/argos-project/issues/90

## Contexto y problema
Hoy el Modo Cuidador exige que el cuidador tenga cuenta registrada y sea miembro `CAREGIVER` del hogar. Para cuidadores ocasionales (un familiar un fin de semana, un paseador o una guardería temporal), obligar a crear cuenta agrega demasiada fricción.

## Objetivo (Opción B — Enlace temporal con nombre y check controlado)
Permitir que un propietario genere un **enlace temporal de cuidador** para una mascota (o conjunto de rutinas de la mascota) que no requiere registro del cuidador, pero mantiene trazabilidad y seguridad clínica.

## Requerimientos funcionales propuestos
1. **Creación del enlace (solo titulares):**
   - El dueño asigna un **nombre visible del cuidador** (ej. *"María — cuidadora fin de semana"*).
   - Define una **vigencia corta** (p. ej. 24 h, 48 h, 72 h o hasta 7 días máximo).
   - El enlace queda asociado a un token opaco de alta entropía (solo hash en BD, mostrado una sola vez al crearlo, igual que el patrón de enlaces veterinarios/QR).
2. **Capacidades del cuidador ocasional (sin cuenta):**
   - Ver las **rutinas pendientes de hoy** (y la próxima con fecha si no quedan hoy): medicinas, dosis, horarios, comidas, paseos e instrucciones.
   - **Marcar como hecha (`DONE`)** una ocurrencia del día y **deshacer (`revert`) únicamente sus propias tomas** dentro de la ventana de 10 minutos.
   - **Autoría auditada:** cada registro queda guardado mostrando explícitamente el nombre asignado al enlace, p. ej. **`María (enlace temporal)`**, con hora exacta, visible para los dueños y otros cuidadores para prevenir doble dosis.
3. **Límites estrictos de alcance (seguridad y privacidad):**
   - **No** puede editar, crear ni desactivar rutinas.
   - **No** puede ver historia clínica completa, archivos, vacunas, pesos, álbum, microchip ni datos personales de otros dueños.
   - **Revocación inmediata en 1 clic** desde la ficha de la mascota (y caducidad automática al vencer la fecha).
   - Tope máximo de enlaces temporales activos por mascota, límite de tasa por IP/token, cabeceras `no-store` / `noindex` / `no-referrer` y redacción del token en logs.

## Decisiones a validar en Fase 0
- Tope de enlaces activos simultáneos por mascota y vigencia máxima (ej. 7 días vs 14 días).
- Si el enlace puede cubrir solo 1 mascota o también un Tipi completo.
- Dictamen clínico de `/maggie` sobre registro de medicación por enlace sin cuenta y dictamen de `/trinity` y `/rama`.

## Criterios de aceptación
- [ ] Un titular puede crear un enlace temporal indicando nombre del cuidador y vigencia, copiarlo y revocarlo en 1 clic.
- [ ] El cuidador abre el enlace sin iniciar sesión, ve las rutinas del día y puede marcar/deshacer sus propias tomas.
- [ ] Los dueños ven en el historial y en los conflictos de doble toma la autoría clara (`Nombre (enlace temporal)` + hora).
- [ ] Un enlace revocado o vencido responde `404` uniforme; nunca expone datos clínicos ni personales fuera de las rutinas de cuidado.
- [ ] El token nunca aparece en logs y las rutas cumplen rate limiting y WCAG 2.2 AA.

---

### [GH:#91] [015] Gobernanza /admin: ABSENCE_MIN_INACTIVE_DAYS parametrizable, person_id en portal y arbitraje de admin único
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:auth-admin, area:dominio, needs-decision
- **URL:** https://github.com/andresv17/argos-project/issues/91

## Contexto y problema
Durante la validación de la Feature 012 surgieron dos fricciones operativas importantes en `/admin`:
1. **`ABSENCE_MIN_INACTIVE_DAYS = 14`** está fijo en código y puede resultar demasiado corto para una app a la que los dueños no necesariamente entran cada dos semanas; conviene ajustarlo en operación desde `/admin`.
2. **Operación de `ARGOS_ADMIN_EMAILS` / `person_id` y administración por una sola persona:**
   - Hoy asignar `admin_identities.person_id` exige ejecutar un `UPDATE` manual en SQL (SQLite/PostgreSQL), lo cual es engorroso y propenso a error operativo.
   - Además, mientras solo exista **1 administrador activo** (el `SUPER_ADMIN` raíz), las disputas `CHIP_APPROPRIATION` quedan bloqueadas para aprobación porque exigen control dual obligatorio con una segunda persona.

## Objetivo
1. **Parametrizar `ABSENCE_MIN_INACTIVE_DAYS` en `/admin`:**
   - Exponerlo en la sección correspondiente de parámetros de `/admin` (editable por `SUPER_ADMIN` y `OPERATOR`, con auditoría).
   - Fijar un **rango seguro en servidor** (p. ej. mínimo `14` días, máximo `180` días; default sugerido `30` días).
2. **Gestionar `person_id` desde el portal `/admin` (sin SQL manual):**
   - Permitir que el **`SUPER_ADMIN` raíz** (y solo él) asigne y consulte el identificador de persona física (`person_id`) al invitar o gestionar administradores desde la sección **Administradores** de `/admin` (y su propio `person_id` inicial en un flujo guiado/auditado).
   - Mantener las garantías de unicidad (dos cuentas distintas no comparten `person_id` en el control dual) y auditoría inmutable.
3. **Regla operativa cuando solo existe un administrador activo:**
   - Definir e implementar una vía segura para disputas `CHIP_APPROPRIATION` cuando solo existe 1 administrador activo (p. ej. habilitación por el `SUPER_ADMIN` raíz con **ventana de aviso extendida de 72 h o 5 días**, cancelable y con step-up obligatorio), pasando automáticamente a **control dual estricto** en cuanto haya ≥ 2 administradores con `person_id` distinto.

## Criterios de aceptación
- [ ] `ABSENCE_MIN_INACTIVE_DAYS` es editable desde `/admin` dentro del rango seguro definido, audita cambios y aplica inmediatamente al evaluador de disputas por ausencia.
- [ ] El `SUPER_ADMIN` raíz puede configurar `person_id` desde la interfaz de `/admin` sin necesidad de ejecutar SQL manual, manteniendo validación de formato, unicidad y auditoría.
- [ ] Queda definida, auditada (`/trinity` + `/rama`) e implementada la política de arbitraje cuando solo opera un único administrador activo, y la transición automática a control dual al existir ≥ 2 administradores.
- [ ] Sin regresiones en permisos `SUPER_ADMIN` / `OPERATOR` / `SUPPORT` ni en la trazabilidad de auditoría.

---

### [GH:#97] [015] Pulido UX y correcciones de Ficha QR y teléfono de cuenta
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** bug, enhancement, area:ux-ui
- **URL:** https://github.com/andresv17/argos-project/issues/97

## Contexto (hallazgos de prueba local del Bloque D — Feature 012)
Durante la prueba manual de la Ficha QR de emergencia y el teléfono de cuenta en local se detectaron cuatro puntos concretos de UX/bug a corregir:

1. **Sesión desactualizada tras guardar teléfono (`AccountPhone.tsx` / `AccountPage.tsx`):**
   - Al guardar el teléfono en **Mi cuenta**, el dato sí se persiste en BD y muestra *"Guardado"*, pero la sesión de React (`useSession()`) no se refresca.
   - Si el usuario navega a otra página sin recargar (F5), el teléfono parece perdido en memoria y la Ficha QR no detecta que la cuenta ya tiene teléfono.
2. **Selector de país en campo de teléfono:**
   - Facilitar el registro agregando un **selector de país con el indicativo ya listo** (ej. Colombia `+57` por defecto, México `+52`, EE. UU. `+1`, España `+34`, etc.) y un campo numérico solo para el número local, componiendo `E.164` automáticamente.
3. **Previsualización visible del QR recién generado (`EmergencyCard.tsx`):**
   - Al activar o regenerar la Ficha QR, actualmente se muestran el aviso *"Descarga el código ahora: por seguridad solo se muestra esta vez..."* y los botones (SVG, PNG, Imprimir, Confirmar), pero **no se muestra el código QR renderizado en pantalla**. Debe mostrarse claramente en pantalla recién generado.
4. **Impresión limpia de la hoja A6 en 1 sola página (`@media print`):**
   - Al pulsar **Imprimir**, el navegador genera el QR en una hoja pero añade **3 hojas adicionales** con restos del layout. La vista de impresión debe aislar únicamente la hoja del QR y salir en **exactamente 1 página limpia** (Solo si aun no se ha corregido).

## Criterios de aceptación
- [ ] Guardar o eliminar el teléfono en **Mi cuenta** refresca inmediatamente la sesión en React (`useSession().refresh()`), reflejándose al instante al navegar a **Mascotas → Compartir** sin recargar la página.
- [ ] El campo de teléfono incluye selector de indicativo de país + número local y persiste el formato `E.164` válido sin fricción.
- [ ] Al activar o regenerar la Ficha QR, el código QR (SVG) se renderiza visiblemente en pantalla junto a los botones de descarga (PNG, SVG, Imprimir) hasta que el usuario confirme o cierre.
- [ ] Al pulsar **Imprimir**, la hoja A6 del QR genera **1 sola página limpia** sin hojas en blanco ni restos del layout principal.
- [ ] Cumplimiento WCAG 2.2 AA (320/1024/1280 px) y sin regresiones en seguridad del token (sigue mostrándose una sola vez).

---

### [GH:#110] [015] Corregir estado de sesión tras reiniciar navegador (sin sesiones zombie)
- **Prioridad:** P1 | **Área:** - | **Estado:** Todo | **Labels:** bug, area:auth-admin
- **URL:** https://github.com/andresv17/argos-project/issues/110

## Contexto y problema
Al reiniciar el navegador tras un fallo o inactividad, la interfaz muestra la sesión como abierta pero algunas acciones fallan hasta que el usuario cierra sesión y vuelve a entrar manualmente.

## Objetivo
Definir e implementar un comportamiento determinista y limpio para la persistencia de sesión:
- Si la sesión sigue vigente en servidor, todas las acciones (incluidos CSRF y refresco de estado) deben funcionar sin errores tras reiniciar el navegador.
- Si la sesión venció o fue invalidada en servidor, el cliente debe detectarlo de inmediato (en arranque o ante el primer `401`), limpiar el estado local y redirigir limpiamente al login con un aviso claro, sin quedarse en estado intermedio ("zombie").

## Criterios de aceptación
- [ ] Queda definida la política de persistencia al reiniciar navegador (mantener abierta si sigue vigente en servidor, o expirar limpiamente si venció).
- [ ] Ante un `401` por sesión expirada/inválida, la SPA limpia sesión local y redirige a login sin dejar pantallas rotas.
- [ ] Pruebas automatizadas cubren reinicio con sesión válida y con sesión vencida.

---

### [GH:#111] [015] Versión SemVer del portal, métricas públicas de confianza y QRs promocionales (?src=)
- **Prioridad:** P2 | **Área:** - | **Estado:** Todo | **Labels:** enhancement, area:ux-ui, area:negocio
- **URL:** https://github.com/andresv17/argos-project/issues/111

## Objetivo
Incorporar tres piezas ligeras de preparación para lanzamiento y medición orgánica, sin inflar las features de seguridad (018) ni rediseño (019):

1. **Versión del portal en SemVer (`MAYOR.MENOR.PARCHE`):**
   - Exponer la versión desde configuración/build (arrancando formalmente en **`1.0.0`** al finalizar Feature 019) visible de forma discreta en el portal y en `/admin`.
2. **Conteo público de dueños y mascotas registradas:**
   - Llevar conteo agregado (dueños únicos y mascotas únicas registradas) para mostrar en la página principal mensajes tipo *«X dueños confían en nosotros»* y *«Llevamos X mascotas registradas»*.
   - Incluir umbral mínimo configurable (para no mostrar números muy bajos durante la beta cerrada).
3. **QRs promocionales con medición de fuentes (`?src=`):**
   - Soportar parámetros simples en la landing (ej. `https://tipi.pet/?src=instagram`, `?src=adopcion`, `?src=tarjeta`) con conteo agregado de visitas por fuente (sin PII ni tracking invasivo), consultable en `/admin`.
   - Reutilizar el codificador QR propio (012) en `/admin` para generar y descargar los QRs promocionales listos para imprimir o repartir.

## Criterios de aceptación
- [ ] La versión SemVer del portal es visible y mantenible desde una única fuente de verdad.
- [ ] Existe endpoint/vista agregada de conteo de dueños únicos y mascotas únicas (sin exponer datos personales) y umbral configurable.
- [ ] Las visitas con `?src=<fuente>` válido (lista blanca o formato acotado) se contabilizan de forma agregada sin PII y se consultan en `/admin`, junto con la descarga de QRs promocionales.

---
