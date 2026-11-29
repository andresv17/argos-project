# Feature Specification: Navegación y Registro unificado (Feature 014)

**Feature Branch**: `014-navegacion-registro-unificado` (creada desde `29755af`, fin de 013; 013 aún sin PR/merge, 014 toca el mismo encabezado y la misma ficha)
**Created**: 2026-11-28
**Status**: `APPROVED` (Fase 0 firmada por Neo Nivel 2, 2026-11-28; antes borrador de `/architect`; pasa a `APPROVED` solo por firma de Neo). Las decisiones de producto pendientes están en la sección final (`Q14-NN`).
**Input**: `claude/inbox-feature-014.md` (GitHub Project #5; 4 ítems: `[GH:#92]`, `[GH:#93]`, `[GH:#115]`, `[GH:#94]`), tratado como el prompt funcional de Neo. Lectura de apoyo: `specs/013-portal-admin-tipis-legal/` (convenciones, `REQ-TIP13-*`, `REQ-NAV13-*`), `specs/012-multiduenio-microchip-cuidador/` (`REQ-CAR12-*`, `REQ-QR12-002`, `care.openapi.yaml`), `specs/011-pulido-portal-hogares-admin/` (pestañas de ficha y de Tipi).

> Regla de redacción: la spec **no inventa decisiones de producto**. Lo que requiere a Neo queda como `Q14-NN` (sección final) y como tarea `[HUM]`. IDs nuevos: `REQ|INV-(NAV14|REG14|CUI14|CON14)-NNN`, `NFR|EDGE|SC-014-NNN`.

## Alcance y no-alcance

- **Dentro**: (A) pulido del encabezado: quitar «Pet Health Tracker», pluralizar «1 Tipi»/«N Tipis», Perfil integrado al chip de usuario; (B) ficha de mascota con 5 pestañas de primer nivel y una sección **Registro** con subnavegación; (C) pestaña **Modo cuidador** dentro de cada Tipi (`/households`); (D) vista `[NOMBRE-HOGAR]` de «Mascotas» convertida en consulta de **Registro**, sin pestañas redundantes.
- **Fuera**: nuevos endpoints, tablas o migraciones; dependencias npm nuevas; renombrar rutas (`/households`, `/cuenta` se conservan); cambios de RBAC (`REQ-RBAC-001` no se enmienda); recordatorios o notificaciones (`DEUDA-012-RECORDATORIOS`); editar `specs/001..013`, `src/generated/` o infraestructura.
- **Sin cambio de API ni de modelo de datos** (salvo que Neo decida `Q14-06` opción B). Ver `contracts/README.md`.

## Hallazgos del código (verificados en disco en `29755af`)

| Hallazgo | Evidencia |
|---|---|
| «Pet Health Tracker» aparece **una sola vez**, en el marco de autenticación (`/login`, `/register`, `/elige-usuario`). No está en `AppShell`, `index.html` ni pruebas. | `AuthPages.tsx:32` |
| «1 Tipis»: el contador visible concatena un literal fijo `Tipis` (`aria-hidden`) tras el número; solo la versión `sr-only` pluraliza bien. Mismo patrón con «invitaciones». | `AppShell.tsx` (`ShellHeader`) |
| Perfil es un `NavLink` de `nav[aria-label="Principal"]`; el avatar y el nombre del usuario no son enlace (el nombre es `sr-only` bajo 480 px). | `AppShell.tsx` |
| La ficha tiene hasta 11 pestañas: 6 módulos de `RECORD_MODULES` (Peso, Medidas, Vacunas, Desparasitación, Consultas, Parámetros) + Historial / Archivos + Compartir + Propietarios + Modo Cuidador + Álbum. El estado activo es `useState` de `PetsPage` (`'weights'` inicial), **sin URL**. | `PetDashboard.tsx:279-343`, `PetsPage.tsx:63` |
| El mismo `PetDashboard` se usa en «Mis mascotas» y en el contexto de un Tipi (`ContextSelector`); los slots (`shareSlot`, `ownersSlot`, `careSlot`) se pasan por rol de la mascota, no por contexto. | `PetsPage.tsx:311-390` |
| `GET /households/{householdId}/care/today` **ya existe** en contrato y servidor (agrupa por mascota; ADMIN/MEMBER/READER reciben `200` con grupos vacíos, T-C5), marcado «DIFERIDA… la UI no la consume». `care-api.ts` no lo expone. | `care.openapi.yaml:225`, `care.routes.ts:82` |
| Los CAREGIVER solo ven las mascotas que no poseen dentro del contexto de un Tipi; hoy su único acceso a Modo Cuidador es la pestaña de la ficha en ese contexto. | `PetsPage.tsx` (`careSlot` por `myRole`) |
| La edición de **alergias críticas** (`CriticalAllergiesEditor`) vive dentro del `shareSlot`, y `REQ-QR12-002` la permite al `ADMIN` de hogar. | `PetsPage.tsx:371-376`, `spec 012 REQ-QR12-002` |
| No existe «próxima rutina con fecha»: `TodaySection` solo muestra el día. | `CarePanel.tsx:191` |

## User Stories

### US-014-A — Encabezado y navegación pulidos `[GH:#115]` (P1)
Quien usa el portal ve un encabezado limpio, con conteos correctos y accede a su Perfil desde su propio nombre.

- `REQ-NAV14-001`: «Pet Health Tracker» desaparece del marco de autenticación (`AuthLayout`) y de cualquier texto visible del portal; se conserva el símbolo y la marca «tipi». Verificación: `grep -rn "Pet Health Tracker" src tests public index.html` = 0 resultados.
- `REQ-NAV14-002`: función pura `tipisLabel(n)` («0 Tipis», «1 Tipi», «N Tipis», sin «1 Tipis» ni «0 Tipi») usada por el texto **visible** y el `sr-only` del contador del encabezado. Por `Q14-02` se aplica la misma regla a «invitaciones» (visible: «1 invitación»).
- `REQ-NAV14-003`: el chip de usuario (avatar + nombre) del encabezado es un enlace a `/cuenta` con nombre accesible «Perfil de {displayName}», estado activo (`aria-current="page"` + indicador no solo de color) y objetivo táctil ≥ 44 px; el ítem «Perfil» se retira de `nav[aria-label="Principal"]`. «Cerrar sesión» sigue siempre visible.
- `INV-NAV14-001`: la ruta `/cuenta` y el contenido de `AccountPage` no cambian; «Perfil» no es un ítem de la navegación principal; los demás ítems (Mascotas, Tipis, Respaldo, Acerca de) y el pie legal de 013 (`REQ-NAV13-001`) no cambian.
- `NFR-014-001`: WCAG 2.2 AA (teclado, foco visible, contraste, reflow) a 320, 1024 y 1280 px; el nombre largo se trunca sin desbordar a 320 px.

### US-014-B — Ficha de mascota con sección Registro unificada `[GH:#92]` (P1)
Las pestañas de primer nivel de la ficha son cinco; todo lo clínico vive dentro de **Registro**.

- `REQ-REG14-001`: pestañas de primer nivel, en este orden: **Registro**, **Compartir**, **Propietarios**, **Modo cuidador**, **Álbum**. Registro siempre existe; las otras cuatro conservan su condición actual de existencia (solo con su `slot`: titular/ADMIN, titular, titular o cuidador, lector) y desaparecen durante la edición del perfil, como hoy.
- `REQ-REG14-002`: **Registro** contiene una subnavegación con: Peso, Medidas, Vacunas, Desparasitación, Consultas, Parámetros e Historial / Archivos (este último solo con `mediaSlot` y fuera de la edición, como hoy). Subpestaña inicial: Peso.
- `REQ-REG14-003` (sin pérdida funcional): formularios, validaciones, `canWrite`, acciones de editar/eliminar registro, tablas, gráficos, congelamiento por fallecimiento y `ClinicalFilesPanel` se renderizan **igual** que hoy; `RECORD_MODULES`, la API y los contratos no cambian.
- `REQ-REG14-004` (accesibilidad): la subnavegación es un `tablist` WAI-ARIA anidado con roving tabindex, flechas/Inicio/Fin y activación automática (patrón de `ContextSelector`/`HouseholdTabs`), ids estables `module-tab-<id>` y `module-panel-<id>` para las subpestañas, y se parte en filas en vez de desplazarse horizontalmente a 320 px (patrón `TECHDEBT-011-ALB-TAB320`). Al cambiar de sección con «Ir a Propietarios» el foco llega al encabezado del panel (WCAG 2.4.3, comportamiento actual).
- `REQ-REG14-005` (estado y enlaces): el tipo `ActiveTab` actual se conserva como entrada y una función pura lo traduce a (sección, subpestaña); el estado sigue en memoria de `PetsPage` (no existía URL de pestaña; `Q14-03`). Al volver a Registro se restaura la última subpestaña vista en esa ficha; al cambiar de mascota se reinicia.
- `INV-REG14-001`: ningún módulo clínico es pestaña de primer nivel (Peso, Medidas, Vacunas, Desparasitación, Consultas, Parámetros, Historial/Archivos).
- `EDGE-014-001`: durante la edición del perfil (`editSlot`) solo se muestra Registro, como hoy.
- `EDGE-014-002`: mascota fallecida: Registro conserva el comportamiento de `007` (formularios congelados, historial legible).

### US-014-C — Modo cuidador en Tipis `[GH:#93]` (P1)
Quien cuida varias mascotas de un Tipi ve y marca sus pendientes desde el Tipi.

- `REQ-CUI14-001`: cada Tipi (`HOUSEHOLD_TABS`) tiene una pestaña **Modo cuidador**, visible a todo miembro ACTIVE, entre «Compartir» y «Álbum». El contenido depende del acceso efectivo, no de la visibilidad de la pestaña.
- `REQ-CUI14-002`: el panel consume `GET /households/{householdId}/care/today` (sin cambios de contrato) y presenta los pendientes del día **agrupados por mascota** con un **filtro por mascota** («Todas» + cada mascota), horas rotuladas «hora de Bogotá», las instrucciones y advertencias de `REQ-CAR12-003` y `REQ-CAR12-008`. Reutiliza los componentes de la ficha (sin duplicar `OccurrenceCard`).
- `REQ-CUI14-003`: registrar y revertir una toma usa el mismo flujo que la ficha (`logEntry`/`revertEntry`) y se ofrece solo si el permiso efectivo de **esa mascota** lo permite (`canLogCare` de `GET /pets/{petId}/care/access/me`); con `VIEW_ONLY` el usuario solo consulta (sin presentar `VIEW_ONLY` como «solo lectura general», `EDGE-012-049`). El servidor decide siempre; 403/404/409/429 se muestran con los textos de `careProblemMessage`.
- `REQ-CUI14-004` (próxima rutina): para cada mascota sin pendientes hoy, el panel muestra «Próxima rutina: {título} · {día} {fecha} {hora} (hora de Bogotá)». Función pura `nextCareOccurrence(routines, now)` sobre las rutinas vigentes (`GET /pets/{petId}/care/routines`, legibles por titulares y CAREGIVER con nivel), con horizonte de 7 días (`Q14-07`); sin rutinas próximas: «Sin rutinas programadas en los próximos 7 días». Sin notificaciones.
- `REQ-CUI14-005` (privacidad): sin datos de otros miembros ni correos; autoría visible según `REQ-CAR12-009` (reutilizado de `OccurrenceCard`).
- `REQ-CUI14-006`: la pestaña **Modo cuidador** de la ficha (Mis mascotas) se conserva (`REQ-REG14-001`) y usa los mismos componentes que el Tipi.
- `INV-CUI14-001`: el cliente nunca es la autoridad: ninguna escritura se habilita por el solo hecho de ver la pestaña; sin `canLogCare` no hay botones y, si se forzara una llamada, el servidor responde 403.
- `INV-CUI14-002`: sin endpoints, tablas ni migraciones nuevos; `package.json` intacto.
- `EDGE-014-003`: doble toma (otro cuidador registró antes): se muestra quién y cuándo (`409 ERR-CAR12-ALREADY-LOGGED`), sin duplicar.
- `EDGE-014-004`: usuario sin acceso de cuidado a ninguna mascota (ADMIN/MEMBER/READER no titulares): el servidor responde `200` con grupos vacíos sin diferencia observable (T-C5); el copy es neutro («No hay pendientes de cuidado para ti en este Tipi hoy…»), sin afirmar «sin permiso».
- `EDGE-014-005`: Tipi sin mascotas o con mascotas sin rutinas: estados vacíos distintos y claros.
- `EDGE-014-006`: cambio de día civil de Bogotá con la pestaña abierta: botón explícito «Actualizar» y recarga al volver a abrir la pestaña «Modo cuidador» dentro de la app; sin recarga automática por temporizador ni `visibilitychange`/`focus` (cumple `INV-AUTH2-002` — ninguna petición autenticada en segundo plano que renueve sesión).
- `NFR-014-002`: WCAG 2.2 AA a 320/1024/1280 px: regiones en vivo para registro/error, objetivo táctil ≥ 44 px, sin scroll horizontal, zona horaria `America/Bogota` rotulada.

### US-014-D — Vista del Tipi en Mascotas como consulta de Registro `[GH:#94]` (P2)
En la vista `[NOMBRE-HOGAR]` (contexto de Tipi junto a «Mis mascotas») el miembro **consulta** lo registrado de cada mascota.

- `REQ-CON14-001`: en el contexto de un Tipi, la ficha ya no muestra las pestañas **Compartir**, **Propietarios**, **Modo cuidador** ni **Álbum** (sus destinos: Tipis > Compartir, Mis mascotas > Propietarios, Tipis > Modo cuidador, Tipis > Álbum; `INV-CON14-001`). «Mis mascotas» conserva las cinco pestañas de `REQ-REG14-001`.
- `REQ-CON14-002`: la ficha del contexto Tipi presenta la sección **Registro** en modo consulta, con las 7 subsecciones (pesos, medidas, vacunas, desparasitaciones, consultas, parámetros, historial/archivos). Sin acciones del perfil (Editar, Eliminar, Transferir) ni en el encabezado ni en el panel.
- `REQ-CON14-003` (RBAC estricto): lo que cada miembro puede escribir sigue determinado por `dashboard.permissions` del servidor, sin ampliarlo. Política concreta de escritura en esta vista: **`Q14-04`** (recomendación B: mascotas propias o co-poseídas → solo lectura con enlace «Gestionar en Mis mascotas»; roles no titulares con permiso de escritura conservan los controles de Registro). Se implementa con una función pura `consultPolicy(dashboard, context)` para que cualquier decisión de Neo sea un cambio de una sola función.
- `REQ-CON14-004`: nombre de la vista y de su etiqueta («Consultar», «Revisar» o «Descubrir» según el issue): copy a cargo de `/sati`, recomendación «Consultar» (`Q14-08`).
- `REQ-CON14-005`: las **alergias críticas** (`REQ-QR12-002`, editables por `ADMIN` de hogar) no se pierden al retirar «Compartir»: destino según `Q14-05` (recomendación: bloque «Alergias críticas» en la ficha del contexto Tipi, editable solo por `ADMIN` de hogar y titulares, de solo lectura para el resto).
- `INV-CON14-001`: ninguna capacidad desaparece sin destino documentado: cada pestaña retirada de la vista del Tipi tiene destino verificado por prueba (tabla en `plan.md`).
- `EDGE-014-007`: una mascota propia vista desde el contexto del Tipi: solo lectura con enlace claro a «Mis mascotas» (sin duplicar el flujo de edición).
- `EDGE-014-008`: Tipi sin mascotas: copy actual (`emptyHint`) conservado.
- `NFR-014-003`: WCAG 2.2 AA a 320/1024/1280 px.

## Criterios de éxito medibles
- `SC-014-001`: «Pet Health Tracker» = 0 ocurrencias; el encabezado muestra «1 Tipi» / «2 Tipis» / «0 Tipis»; «Perfil» no está en la navegación principal y el chip de usuario navega a `/cuenta` con `aria-current` (prueba de unidad + local 320/1024/1280).
- `SC-014-002`: la barra de primer nivel de la ficha tiene como máximo 5 pestañas con los nombres de `REQ-REG14-001` (prueba de unidad por rol y estado).
- `SC-014-003`: las 7 subsecciones de Registro operan con teclado y sin scroll horizontal a 320 px; las pruebas existentes de pestañas, historial, álbum y archivos se actualizan sin perder cobertura (conteo de aserciones no baja).
- `SC-014-004`: un CAREGIVER con `BASIC_LOG` registra y revierte una toma desde Tipis > Modo cuidador; con `VIEW_ONLY` solo consulta; un MEMBER/READER/ADMIN no titular ve el estado vacío neutro (prueba de unidad + integración API existente + seguridad `/seraph`).
- `SC-014-005`: en el contexto de un Tipi la ficha muestra cero de {Compartir, Propietarios, Modo cuidador, Álbum} y Registro de solo lectura/RBAC según `Q14-04`; «Mis mascotas» muestra las cinco pestañas.
- `SC-014-006`: cero regresiones en `npm run test:gate`; `package.json`, `src/generated/` y contratos de 001–013 sin cambios.

## Decisiones de Neo (Nivel 2) — pendientes

| ID | Pregunta | Recomendación de `/architect` |
|---|---|---|
| `Q14-01` | Orden de bloques. | **#115 → #92 → #93 → #94** (no #94 antes de #93): retirar «Modo cuidador» de la vista del Tipi sin que exista en Tipis dejaría a los CAREGIVER sin su único acceso. |
| `Q14-02` | ¿Pluralizar también «invitaciones» visible («1 invitación»)? | Sí, misma función y mismo bloque (cambio mínimo, mismo defecto). |
| `Q14-03` | ¿URL por pestaña (p. ej. `?seccion=registro&tipo=vacunas`)? Hoy no existe. | No: estado en memoria, restaurar la última subpestaña (YAGNI). |
| `Q14-04` | Escritura en la vista `[NOMBRE-HOGAR]`: (A) lectura estricta para todos; (B) mascotas propias/co-poseídas solo lectura y roles no titulares con permiso (CAREGIVER, ADMIN) conservan los controles; (C) RBAC tal cual hoy. | **B**: respeta el criterio «flujo de edición desde Mis mascotas» sin quitar a CAREGIVER/ADMIN capacidades de `REQ-RBAC-001` (que 014 no enmienda). |
| `Q14-05` | Alergias críticas del `ADMIN` de hogar (viven en «Compartir»). | Bloque «Alergias críticas» en la ficha del Tipi (editable por `ADMIN` y titulares). Alternativa: aceptar que solo los titulares las editen (requiere enmendar `REQ-QR12-002`, Nivel 2). |
| `Q14-06` | El panel necesita el permiso por mascota: (A) `access/me` por mascota con acceso (sin cambio de contrato); (B) campo aditivo `canLogCare` en `CareHouseholdToday` (MINOR de `care.openapi`/schema APPROVED + servidor). | **A**; B solo si se mide un problema de latencia o de límite de tasa. |
| `Q14-07` | Horizonte de «próxima rutina». | 7 días. |
| `Q14-08` | Copy: «Registro» (vs «Registro clínico»), «Modo cuidador» (el inbox; hoy «Modo Cuidador»), nombre de la vista de consulta. | «Registro», «Modo cuidador», «Consultar»; `/sati` fija el copy final. |

## Trazabilidad con el inbox
| Issue | User Story | IDs |
|---|---|---|
| `[GH:#115]` | US-014-A | `REQ-NAV14-001..003`, `INV-NAV14-001`, `NFR-014-001`, `SC-014-001` |
| `[GH:#92]` | US-014-B | `REQ-REG14-001..005`, `INV-REG14-001`, `EDGE-014-001/002`, `SC-014-002/003` |
| `[GH:#93]` | US-014-C | `REQ-CUI14-001..006`, `INV-CUI14-001/002`, `EDGE-014-003..006`, `NFR-014-002`, `SC-014-004` |
| `[GH:#94]` | US-014-D | `REQ-CON14-001..005`, `INV-CON14-001`, `EDGE-014-007/008`, `NFR-014-003`, `SC-014-005` |
| Transversal | todas | `SC-014-006` |
