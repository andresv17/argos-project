# Feature Specification: Invitaciones, Cuidador 2.0, Ficha QR y gobernanza /admin (Feature 015)

**Feature Branch**: `015-invitaciones-cuidador-qr-admin` (creada desde `014-navegacion-registro-unificado`; HEAD `e5878bc`, 014 cerrada y fusionada en el PR #118)
**Created**: 2026-11-29
**Status**: `APPROVED` (Fase 0 `T2000` y `Q15-01..Q15-14` firmadas por Neo Nivel 2, 2026-11-29; ver `claude/decisiones-neo-015-2026-11-29.md`; `contracts/` sigue en `DRAFT` hasta `T2002..T2004`).
**Input**: `claude/inbox-feature-015.md` (GitHub Project #5; 7 ítems: `[GH:#110]`, `[GH:#97]`, `[GH:#88]`, `[GH:#89]`, `[GH:#90]`, `[GH:#91]`, `[GH:#111]`), tratado como el prompt funcional de Neo. Lectura de apoyo: `specs/012-multiduenio-microchip-cuidador/` (`REQ-OWN12-*`, `REQ-CAR12-*`, `REQ-QR12-*`, `REQ-CHP12-*`, `care.openapi.yaml`, `admin-disputes.openapi.yaml`), `specs/014-navegacion-registro-unificado/` (`nextCareOccurrence`, `HouseholdCarePanel`, `INV-AUTH2-002`), `specs/008-*` (`REQ-INV8-003`, autocompletado), `specs/005-*` (patrón de token opaco del enlace veterinario) y `specs/011-*` (`/admin`, `inviteAdminDelegate`).

> Regla de redacción: la spec **no inventa decisiones de producto**. Lo que requiere a Neo queda como `Q15-NN` (sección final) con opciones y recomendación, y como tarea `[HUM]`. Las cifras marcadas «propuesta» son valores de trabajo del Architect, no decisiones. IDs nuevos: `REQ|INV-(SES15|QR15|INV15|CUI15|ENL15|ADM15|PUB15)-NNN`, `NFR|EDGE|SC-015-NNN`, `ERR-(SES15|INV15|ENL15|ADM15|PUB15)-*`, `STATE-CARELINK15-001`, `STATE-ADMSOLO15-001`.

## Orden de bloques (aprobado por Neo)

`#110 → #97 → #88 → #89 → #90 → #91 → #111 (P2)`. Cada bloque cierra con su propia verificación local; las compuertas de la etapa 1 de `CLAUDE.md` §7 aplican entre bloques y `test:gate` completo solo en la tarea de cierre.

| Bloque | Issue | Tema | Contrato nuevo |
|---|---|---|---|
| A | `[GH:#110]` | Sesión sin «zombies» tras reiniciar el navegador | No (comportamiento de cliente; ver `contracts/README.md`) |
| B | `[GH:#97]` | Ficha QR y teléfono de cuenta (solo lo pendiente) | No |
| C | `[GH:#88]` | Invitaciones enviadas y autocompletado en Co-propiedad y Tipis | Sí (`invitations.openapi.yaml`, `invitations-sent.schema.json`) |
| D | `[GH:#89]` | Pulido UX del Modo Cuidador | No |
| E | `[GH:#90]` | Enlace temporal de cuidador (Opción B) | Sí (`care-links.openapi.yaml`, `care-link.schema.json`, `STATE-CARELINK15-001`) |
| F | `[GH:#91]` | Gobernanza `/admin`: parámetro, `person_id` y admin único | Sí (`admin-governance.openapi.yaml`, `admin-governance.schema.json`, `STATE-ADMSOLO15-001`) |
| G | `[GH:#111]` | SemVer, métricas públicas y QRs promocionales (P2) | Sí (`public-metrics.openapi.yaml`, `public-metrics.schema.json`) |

## Alcance y no-alcance

- **Dentro**: los siete ítems del inbox, con el alcance de cada User Story.
- **Fuera**: notificaciones o recordatorios push/correo (`DEUDA-012-RECORDATORIOS`); rediseño visual (019) y endurecimiento de seguridad transversal (018); pagos; consejo clínico; cualquier dependencia npm nueva (el QR promocional reutiliza el codificador propio de 012); editar `specs/001..014` o `src/generated/`; renombrar rutas existentes; cambios de RBAC de `REQ-RBAC-001` (el enlace temporal **no** es un rol: es una capacidad con token, sin cuenta).
- **Contratos de 014**: no se tocan (firmados). Los contratos de 015 son **incrementales** y no editan los de 012 (`care.openapi.yaml`, `admin-disputes.openapi.yaml` y el catálogo de errores quedan intactos; 015 los extiende con archivos nuevos).

## Hallazgos del código (verificados en disco en `e5878bc`)

| Hallazgo | Evidencia |
|---|---|
| `AccountPhone` guarda el teléfono pero no refresca `useSession()`: el contexto expone `setUser`, no `refresh`; la sesión de React conserva el perfil antiguo hasta recargar. | `AccountPhone.tsx:107-108`, `session.tsx` (`SessionState`) |
| La hoja A6 ya cuelga de `document.body` (portal), con `@page qr-a6` y `body.printing-qr` que oculta el resto; corregido en PR #100/#102/#116 (la descarga PNG/SVG usa `data:` URI y `drawQrSvgToCanvas`; ver `entorno-y-lecciones.md`). **No se rehace**: #97 solo verifica la impresión en 1 página con una prueba e2e. | `styles.css:120-160`, `EmergencyCard.tsx:24-45,279-286` |
| Tras emitir/regenerar la ficha el estado guarda `qrSrc` (`svgDataUri`) y la hoja A6 imprime `<img src={qrSrc}>`, pero el panel visible del aviso «Descarga el código ahora…» no pinta un `<img>` en pantalla (solo botones). | `EmergencyCard.tsx:96, 257-259` |
| El campo de teléfono es un `<input>` libre; el servidor valida E.164 en una función de dominio. | `AccountPhone.tsx:47-57`, `REQ-QR12-001` |
| El autocompletado de invitados existe **solo** para Tipis (`searchInvitees`, `GET /households/{householdId}/invitees`, límite 30/min por usuario, `INVITEE_SEARCH_LIMITS`). La co-propiedad invita por `username` digitado, sin sugerencias. | `invitee-search-rate-limit.ts`, `InviteeCombobox.tsx`, `HouseholdsPage.tsx:253`, `REQ-OWN12-002` |
| «Invitaciones enviadas»: el Tipi ya tiene `cancelInvitation`; la co-propiedad lista filas `INVITED` dentro de `GET /pets/{petId}/ownership`. No existe una vista saliente consolidada y rotulada en ninguno de los dos flujos. | `specs/002 …/pet-tracker-api.openapi.yaml:967`, `co-ownership-api.ts:131` |
| `nextCareOccurrence(routines, nowMs, horizonDays)` ya existe, es pura y la usa `HouseholdCarePanel`; el Modo Cuidador de la ficha (`CarePanel`) no la usa. | `care-view.ts:150`, `HouseholdCarePanel.tsx:210` |
| `MAX_ROUTINES_PER_PET = 20` y `MAX_ROUTINE_ROWS_PER_PET = 100` existen como constantes de dominio; la interfaz no los muestra. | `feature-012-limits.ts`, `REQ-CAR12-001` |
| `ABSENCE_MIN_INACTIVE_DAYS = 14` es una constante de código usada por `absence-trigger.ts`. El catálogo de parámetros editables de `/admin` (`admin-parameter-catalog.ts`) es **cerrado** (6 claves); una clave nueva exige tocar catálogo, siembra y contrato. | `feature-012-limits.ts:28`, `absence-trigger.ts:61`, `admin-parameter-catalog.ts` |
| `admin_identities.person_id` existe (SQLite `0037`, PG `0033`), con `CHECK` de 8–64 caracteres `[A-Za-z0-9_-]`, `UNIQUE` parcial y se asigna hoy solo por SQL; el control dual de `CHIP_APPROPRIATION` falla cerrado si falta. | `0037_admin_dispute_actors.sql:4-7` |
| La cookie `argos_session` es `HttpOnly`, `SameSite=Strict`, `Max-Age` 24 h (persistente: sobrevive al reinicio del navegador mientras no pase el tope absoluto o la inactividad de 30 min en servidor). La SPA consulta `GET /auth/me` una sola vez al arrancar y **no** reacciona a un `401` posterior de otra petición. | `session-auth.ts:2-3,51`, `session.tsx` (efecto de arranque) |
| Patrón de capacidad con token opaco ya implementado en el enlace veterinario: 32 bytes `base64url` (43 car.), solo `SHA-256` en BD, comparación en tiempo constante, `404` uniforme. | `share-token.ts` |
| Numeración de migraciones vigente: SQLite hasta `0042_share_link_pets.sql`, PostgreSQL hasta `0038_share_link_pets.sql` (se **reverifica en disco al escribir cada una**). | `src/infrastructure/persistence/*/migrations/` |
| `scripts/verify-traceability.sh` y `scripts/compile-contracts.sh` no conocen la feature `015` (prefijos y `--feature`). Tarea `[GOV]` previa a cualquier compuerta. | `verify-traceability.sh:55,102-129`, `compile-contracts.sh` (cabecera) |

---

## User Story 1 — Sesión determinista tras reiniciar el navegador `[GH:#110]` (P1, Bloque A)

Como persona que reabre el navegador tras un fallo o una pausa, quiero que la aplicación me muestre exactamente el estado que el servidor reconoce: sesión viva y todo funciona, o sesión vencida y me lleva al login con un aviso, sin quedarme en un estado intermedio donde unas acciones fallan.

- **REQ-SES15-001**: la política de persistencia es **«el servidor decide»**: si la cookie `argos_session` sigue vigente (inactividad < 30 min y tope absoluto < 24 h) todas las acciones funcionan tras el reinicio sin intervención; si no, la SPA lo detecta en el arranque (`GET /auth/me`) o en el primer `401` y limpia el estado local. La alternativa (cookie de sesión de navegador) queda como `Q15-01`.
- **REQ-SES15-002**: **manejo global del `401`**: toda petición autenticada de la SPA que reciba `401 ERR-AUTH-UNAUTHENTICATED` (o el código equivalente de sesión expirada del catálogo vigente) con la sesión en estado `AUTHENTICATED` ejecuta, **una sola vez por ráfaga** (varias peticiones concurrentes con `401` no multiplican el efecto): `dropSession()`, limpieza de cualquier estado en memoria derivado de la sesión (mascotas, hogar activo, borradores no enviados no se persisten), redirección a `/login` con un aviso `role="status"` «Tu sesión venció. Vuelve a entrar.» y foco en el título de la pantalla.
- **REQ-SES15-003**: el `401` de un **login fallido** o de rutas públicas **no** dispara la limpieza (solo cuando la SPA creía tener sesión).
- **REQ-SES15-004**: el arranque distingue tres resultados de `GET /auth/me`: `200` (sesión), `401` (anónimo, sin aviso en la primera carga si nunca hubo sesión) y fallo de red/`5xx` (estado «no se pudo verificar» con botón Reintentar; **no** se asume anónimo ni autenticado, para no producir el estado zombie por un fallo transitorio).
- **REQ-SES15-005**: la cabecera `X-Argos-Request` (CSRF, `INV-AUTH-007`) se envía en toda mutación desde el primer render tras el arranque; ninguna acción depende de un estado de CSRF previo al reinicio (no hay token CSRF en memoria que se pierda).
- **INV-SES15-001**: la SPA no ofrece ninguna acción autenticada mientras el estado es `LOADING`, `ANONYMOUS` o «no verificada»; el estado `AUTHENTICATED` solo se alcanza con un `200` de `GET /auth/me`.
- **INV-SES15-002** (hereda `INV-AUTH2-002`): sin sondeo, sin temporizadores de refresco y sin renovación al recuperar el foco; la detección del `401` es **reactiva** (primera petición tras el reinicio), nunca proactiva.
- **Edge**: `EDGE-015-001` (cookie vigente en el navegador pero sesión invalidada en servidor por cambio de contraseña o cierre remoto: primer `401` limpia y redirige), `EDGE-015-002` (dos pestañas: una cierra sesión; la otra recibe `401` en su siguiente acción y se comporta igual), `EDGE-015-003` (ráfaga de 5 peticiones simultáneas con `401`: un único aviso y una única navegación), `EDGE-015-004` (el `401` llega durante un guardado de formulario: el formulario no se reenvía tras el login).
- **Hipótesis a confirmar en `T2011`** (sin asumir): la causa raíz observada por Neo es (a) la SPA no reacciona al `401` posterior al arranque; o (b) el arranque trata un fallo de red como anónimo/autenticado erróneamente. El diagnóstico con prueba roja precede al arreglo (`research.md` §1).
- **SC-015-001**: Given sesión vigente en servidor, When se reinicia el navegador y se ejecuta una mutación, Then responde 2xx sin cerrar sesión manual. **SC-015-002**: Given sesión vencida en servidor, When se reinicia y se ejecuta cualquier acción, Then la SPA limpia, muestra el aviso y llega a `/login` en una sola navegación. **SC-015-003**: Given fallo de red en `/auth/me`, Then aparece «no se pudo verificar» con Reintentar y ninguna acción autenticada.

## User Story 2 — Ficha QR y teléfono de cuenta: lo pendiente `[GH:#97]` (P1, Bloque B)

Como titular, quiero que el teléfono guardado se vea al instante en toda la app, escribirlo con su indicativo de país, ver el QR recién generado en pantalla e imprimir la hoja A6 en una sola página.

- **Ya corregido (no se rehace; solo se verifica)**: hoja A6 bajo `body` por portal, descarga PNG/SVG por `data:` URI (PR #100, #102, #116). Una prueba de regresión existente debe seguir verde.
- **REQ-QR15-001** (refresco de sesión): guardar o eliminar el teléfono en **Mi cuenta** actualiza el perfil de la sesión de React de inmediato (se expone `refresh()` en `SessionState`, que repite `GET /auth/me`; alternativa mínima: `setUser` con el perfil devuelto por el endpoint de teléfono si ya lo incluye). Al navegar a **Mascotas → Compartir** sin recargar, la ficha QR ve `phone` actualizado. El refresco es una acción de la persona (no sondeo; `INV-SES15-002`).
- **REQ-QR15-002** (selector de país): el campo de teléfono se compone de un `<select>` de indicativo (país por defecto Colombia `+57`; lista según `Q15-02`) y un `<input inputmode="tel">` solo con dígitos locales; la interfaz compone el valor `E.164` (`+` + indicativo + dígitos) y lo envía al mismo endpoint de 012 **sin cambio de contrato**. Al cargar un teléfono existente se descompone en indicativo + número por el prefijo más largo coincidente; si no coincide con ninguno de la lista se muestra la opción «Otro» con campo completo `+…`. Validación del cliente solo de ayuda (la del servidor manda; error genérico `ERR-QR12-PHONE-INVALID`, sin eco del valor).
- **REQ-QR15-003** (previsualización): tras activar o regenerar la ficha, el código QR (SVG ya validado por `isSafeQrSvg`) se muestra en pantalla (`<img alt="Código QR de la ficha de emergencia de {nombre}">`, mínimo 180 px de lado, con zona de silencio blanca) junto al aviso «Descarga el código ahora…» y los botones SVG, PNG, Imprimir y Confirmar, **hasta que la persona confirme o cierre**. Al confirmar o cerrar se destruye la referencia (`qrSrc = null`) y no queda en el DOM.
- **REQ-QR15-004** (impresión): Imprimir produce **exactamente 1 página** A6 sin restos (sin hojas en blanco ni layout). Verificación: emulación `print` en Playwright con `page.pdf({ preferCSSPageSize: true })` y conteo de páginas = 1; en `320/1024/1280 px` de ventana de origen. Si el conteo falla se corrige `styles.css` (alcance de Keymaker en el bloque B).
- **INV-QR15-001**: el QR sigue mostrándose **una sola vez** (token de un solo despliegue); la previsualización no añade ninguna petición ni persistencia del token (nada en `localStorage`, `sessionStorage` ni URL; sin `blob:`).
- **INV-QR15-002**: el teléfono no se imprime ni se muestra en la previsualización del QR.
- **Edge**: `EDGE-015-005` (teléfono con espacios/guiones/paréntesis pegado: se normaliza a dígitos antes de componer), `EDGE-015-006` (prefijo `+57` repetido en el número local: se rechaza con mensaje claro, no se duplica), `EDGE-015-007` (regenerar con vista previa abierta: la anterior se destruye antes de pintar la nueva), `EDGE-015-008` (Safari: la previsualización usa `data:` URI, no `blob:`).
- **SC-015-004..SC-015-007**: refresco inmediato; composición E.164 para `+57 3001234567`, `+52`, `+1`, `+34` y «Otro»; QR visible a 320/1024/1280 con botones; 1 página impresa.

## User Story 3 — Invitaciones enviadas y autocompletado en Co-propiedad y Tipis `[GH:#88]` (P1, Bloque C)

Como quien invita, quiero ver mis invitaciones salientes y su estado, y elegir al destinatario con sugerencias, tanto al invitar a co-propiedad como a un Tipi.

- **REQ-INV15-001** (Invitaciones enviadas): en **Co-propiedad** (ficha de mascota, pestaña Propietarios) y en **Tipi** (pestaña de miembros) existe una lista **«Invitaciones enviadas»** con, por fila: destinatario (`username`), estado (`INVITED` «Pendiente», `EXPIRED` «Venció», `CANCELLED` «Cancelada»; `DECLINED` «Rechazada» según `Q15-04`), fecha de envío y fecha de vencimiento, y botón **Cancelar** solo en `INVITED` (acción ya existente: Tipi `cancelInvitation`; co-propiedad `CANCEL` de `STATE-COOWN12-001`). Ventana de historial visible según `Q15-04`.
- **REQ-INV15-002** (contrato): la lista saliente de co-propiedad se obtiene de un endpoint nuevo `GET /pets/{petId}/co-owner-invitations/sent` (propietario principal y co-propietarios `ACTIVE`); la del Tipi, de `GET /households/{householdId}/invitations/sent` (propietario/ADMIN del hogar). Ambos devuelven solo filas **creadas por el solicitante o por su hogar/mascota** y nunca datos de la cuenta del destinatario más allá del `username` que quien invita ya conoce (`INV-INV15-001`).
- **REQ-INV15-003** (autocompletado en ambos flujos): el componente `InviteeCombobox` (Tipis, ya existente) se generaliza para co-propiedad con un parámetro de **alcance** (`household` | `pet`), con el endpoint nuevo `GET /pets/{petId}/co-owner-invitees?q=` (solo titulares). Combobox ARIA 1.2 (`role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, lista `role="listbox"`), selección por mouse y teclado (`↑ ↓ Enter Esc`), anuncio `aria-live="polite"` del conteo de sugerencias, WCAG 2.2 AA.
- **REQ-INV15-004** (privacidad del autocompletado; **política en `Q15-03`**): mínimo de caracteres, tope de resultados, límite de tasa por usuario (reutiliza `INVITEE_SEARCH_LIMITS` = 30/min como base) y reglas de qué cuentas son sugeribles. Una sugerencia **nunca** revela estado de cuenta (`PENDING_APPROVAL`, eliminada, bloqueada) ni relaciones ajenas; el resultado vacío es indistinguible de «sin coincidencias».
- **REQ-INV15-005**: invitar desde una sugerencia ejecuta la **misma** operación y respuesta uniforme `202` que invitar escribiendo (`INV-OWN12-004`); el autocompletado no es un atajo de privilegios. El conteo `CO_OWNER_INVITES_PER_USER_PER_DAY = 5` se mantiene y el autocompletado **no** lo consume (la búsqueda tiene su propio límite).
- **INV-INV15-001**: la lista de invitaciones enviadas de co-propiedad no filtra información de cuentas que no correspondan: para destinos no resueltos (`username` inexistente o no elegible, `202` uniforme) **no existe fila**, de modo que la lista solo contiene filas reales; el estado visible no distingue «cuenta eliminada después» de «cancelada» (se muestra «Cancelada»).
- **INV-INV15-002**: toda lectura saliente es del propio titular/propietario del hogar; un tercero recibe `404` uniforme (`ERR-PET-NOT-FOUND` / `ERR-HOUSE-NOT-FOUND`), igual que una mascota ajena.
- **Edge**: `EDGE-015-009` (tecleo rápido: se cancela la petición anterior, solo vale la última; antirrebote de 250 ms), `EDGE-015-010` (alcanzar `429` en la búsqueda: mensaje con `Retry-After`, el campo sigue permitiendo escribir el `username` a mano), `EDGE-015-011` (invitación que vence mientras la lista está abierta: al recargar pasa a «Venció»; no se actualiza sola, sin sondeo), `EDGE-015-012` (sugerencia de un usuario que ya es miembro/co-propietario: no se ofrece; si se teclea, `ERR-OWN12-ALREADY-OWNER` solo a quien ya lo conoce).
- **SC-015-008..SC-015-012**.

## User Story 4 — Modo Cuidador: límites visibles, copy claro y próxima rutina `[GH:#89]` (P1, Bloque D)

- **REQ-CUI15-001** (límites): el editor y el listado de rutinas muestran un contador discreto `«X de 20 rutinas activas»` (`MAX_ROUTINES_PER_PET = 20`, `aria-live="polite"` al cambiar), un aviso de cercanía a partir de 18 activas («Te quedan 2») y, al llegar a 20, el botón «Nueva rutina» deshabilitado con la explicación; una nota breve explica el historial: «Cada cambio de dosis u horario guarda una versión; entre rutinas y versiones puede haber hasta 100 filas» (`MAX_ROUTINE_ROWS_PER_PET`); al alcanzar 100 filas el servidor responde `ERR-CAR12-ROUTINE-LIMIT` y la UI lo traduce sin jerga.
- **REQ-CUI15-002** (copy): el texto del nivel (VIEW_ONLY/BASIC_LOG) se reescribe en dos frases cortas, sin términos técnicos: «Ver: la persona ve las rutinas y lo ya registrado.» / «Registrar: además puede marcar tomas y comidas como hechas.» más una línea fija: «Sus permisos sobre pesos, vacunas, archivos y fotos no cambian.» El texto exacto queda en `EMERGENCY_TEXTS`/módulo de textos de cuidado y se valida en revisión UX de `/sati` (CC-015 de copy); nada de «gobierna», «nivel», «RBAC».
- **REQ-CUI15-003** (próxima rutina): cuando no quedan pendientes para hoy, la vista del Modo Cuidador muestra «Próxima: {título} · {día} {dd mmm} a las {HH:MM}» en `America/Bogota`, calculada con **`nextCareOccurrence`** de `care-view.ts` **sin duplicar lógica** (se importa; la función no se copia ni se re-implementa). Si no hay ninguna dentro del horizonte (`HCARE_HORIZON_DAYS`): «Sin rutinas programadas».
- **INV-CUI15-001**: ningún cambio de permisos de servidor ni de `REQ-RBAC-001`; el copy es solo presentación.
- **INV-CUI15-002**: `nextCareOccurrence` es la única fuente de la «próxima»; una prueba estructural verifica que no existe otra función con la misma responsabilidad en `src/presentation/web/`.
- **Edge**: `EDGE-015-013` (rutina inactiva o `careUntil` vencido: no cuenta como próxima), `EDGE-015-014` (cambio de día en Bogotá a medianoche con la vista abierta: recalcula solo al reabrir/actualizar, sin temporizador), `EDGE-015-015` (todas las rutinas en el horizonte ya registradas: «Sin rutinas programadas»), `EDGE-015-016` (19→20 activas: aviso y deshabilitado en el mismo render).
- **SC-015-013..SC-015-016**.

## User Story 5 — Enlace temporal para cuidadores ocasionales `[GH:#90]` (P1, Bloque E; Opción B)

Como titular, quiero dar a una persona sin cuenta un enlace temporal para ver las rutinas de hoy de una mascota y marcar tomas, con trazabilidad por nombre y revocación inmediata.

- **REQ-ENL15-001** (creación): solo **titulares** (propietario principal y co-propietario `ACTIVE`; el ADMIN de hogar **no**, igual que los niveles de cuidador `H-C3`) crean un enlace por mascota con `label` (nombre visible, 1–60 caracteres NFC, sin control ni bidi; ej. «María — fin de semana») y vigencia elegida de una lista cerrada (24, 48, 72 h y hasta el máximo de `Q15-06`). El servidor genera un token de 32 bytes `base64url` (43 car.), guarda **solo** `SHA-256` (`hashToken`) y lo devuelve **una única vez** en la respuesta de creación (cabeceras `no-store`). Alcance según `Q15-07`; tope de enlaces activos por mascota según `Q15-05`.
- **REQ-ENL15-002** (apertura sin cuenta): `GET /care-links/{token}` (y el lado SPA `/c/{token}`) resuelve el token sin sesión: devuelve **solo** `petName`, `label`, `expiresAt` y las **rutinas activas de cuidado** (título, clase `MEDICATION|MEAL|WALK|OTHER`, dosis y unidad, horarios, instrucciones) con pendientes de hoy y, si no quedan hoy, la próxima ocurrencia (misma lógica pura que `REQ-CUI15-003`). **No** devuelve microchip, foto, especie/raza, pesos, vacunas, archivos, álbum, dueños, hogar ni contacto de nadie.
- **REQ-ENL15-003** (registro): `POST /care-links/{token}/log` crea un registro `DONE` de una ocurrencia pendiente de hoy (misma regla de ventana de 24 h y tolerancia de `REQ-CAR12-*`); el enlace **no** registra `SKIPPED` (decisión de trabajo, a validar por `/maggie`). `POST /care-links/{token}/log/{entryId}/revert` deshace **únicamente** registros hechos por **ese mismo enlace** dentro de `CARE_LOG_UNDO_MINUTES = 10`.
- **REQ-ENL15-004** (autoría): cada registro guarda `performed_by_link_id` y un **snapshot** del nombre (`performed_by_label`); los titulares y los cuidadores con cuenta lo ven como **«{label} (enlace temporal)»** + hora exacta en el historial y en los conflictos de doble toma (`ERR-CAR12-ALREADY-LOGGED` incluye el nombre visible). Un registro por enlace vs un registro de un titular de la misma ocurrencia: gana el primero (unicidad por serie lógica ya vigente); el segundo recibe el `409` existente.
- **REQ-ENL15-005** (revocación y vencimiento): el titular revoca en **1 clic** desde la ficha de la mascota; la revocación es inmediata (siguiente petición: `404`). Vencido o revocado o inexistente: **404 uniforme** `ERR-ENL15-LINK-NOT-FOUND` con cuerpo idéntico y sin temporización distinguible (la consulta hace siempre el mismo trabajo). Los registros ya hechos se conservan.
- **REQ-ENL15-006** (límites de capacidad): el enlace **no** edita, crea ni desactiva rutinas, **no** ve historial clínico ni otros registros que los de cuidado del día de esa mascota, **no** ve `note` ajenas (solo las propias), **no** accede al QR ni a enlaces veterinarios (`INV-VET12-004`), **no** crea otros enlaces.
- **REQ-ENL15-007** (abuso y secreto): límite de tasa por IP (`CARE_LINK_READS_PER_IP_PER_MINUTE`) y por token (`CARE_LINK_WRITES_PER_TOKEN_PER_HOUR`), `429 ERR-RATE-LIMITED` con `Retry-After`; cabeceras `Cache-Control: no-store`, `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`; la SPA `/c/{token}` lleva `<meta name="robots" content="noindex">` y reemplaza la URL por `/c/` tras leerla (`history.replaceState`) para que el token no quede en el historial visible tras el primer render **(solo mejora; el token sigue siendo secreto)**; el token se **redacta** en logs de acceso y de error (`/care-links/***`), en la auditoría y en el reportador de errores; nunca en `Referer`.
- **REQ-ENL15-008** (auditoría): crear, revocar y vencer generan traza interna seudonimizada (quién, mascota, `label`, vigencia, sin token). El historial de la mascota muestra al titular los enlaces activos (label, creado, vence) y los revocados/vencidos de los últimos `CARE_LINK_AUDIT_VISIBLE_DAYS` (propuesta: 30).
- **REQ-ENL15-009** (retención): filas de `care_links` se purgan `CARE_LINK_PURGE_DAYS` (propuesta: 30) después de vencer o revocarse; los registros de cuidado conservan `performed_by_label` aunque el enlace se purgue (`performed_by_link_id` pasa a `NULL`). Los registros siguen la retención de `REQ-CAR12-007` (365/1095 días).
- **INV-ENL15-001**: el token nunca aparece en logs, auditoría, mensajes de error, respuesta de listados ni analítica; solo existe en claro en la respuesta de creación y en la URL que el titular comparte.
- **INV-ENL15-002**: la ruta de apertura es **sin sesión**: una cookie `argos_session` presente **no** altera su resultado ni su autoría (un titular que abre su propio enlace actúa como el enlace).
- **INV-ENL15-003**: nunca hay más de `CARE_LINK_MAX_ACTIVE_PER_PET` enlaces activos; el tope se verifica **dentro de la transacción** bajo el bloqueo por mascota (sin carrera).
- **INV-ENL15-004**: un enlace pertenece a **una** mascota (salvo `Q15-07` = B/C) y lee/escribe solo sobre ella.
- **Edge (`/lock`)**: `EDGE-015-017` (doble toque simultáneo del mismo enlace sobre la misma ocurrencia: una fila, el segundo recibe `ALREADY-LOGGED`), `EDGE-015-018` (el enlace vence entre cargar y marcar: `404` uniforme; el cliente muestra «Este enlace ya no está activo»), `EDGE-015-019` (revocar con una toma recién registrada: el registro se conserva), `EDGE-015-020` (dos enlaces activos con el mismo `label`: se permite; la autoría muestra el mismo nombre; el titular distingue por hora de creación), `EDGE-015-021` (la mascota se elimina o fallece: enlaces mueren en la misma transacción), `EDGE-015-022` (transferencia de principal o salida del titular que creó el enlace: el enlace **sigue vigente** hasta vencer; la revocación la hace cualquier titular), `EDGE-015-023` (la cuenta del creador se elimina: `created_by` pasa a `NULL` y el enlace sigue o muere según `Q15-05`/`research.md`; propuesta: muere con la cuenta), `EDGE-015-024` (token de 43 caracteres con formato válido pero inexistente = mismo `404` que mal formado), `EDGE-015-025` (tope de enlaces: crear el N+1 concurrente → exactamente uno gana), `EDGE-015-026` (reloj: `expiresAt` evaluado con el reloj del servidor, `now >= expiresAt` = vencido), `EDGE-015-027` (revertir un registro ajeno o fuera de ventana: `404` uniforme para ajeno, `ERR-CAR12-OUT-OF-WINDOW` para propio fuera de ventana).
- **Dictámenes previos a código**: `/maggie` (registro de medicación sin cuenta, `SKIPPED`, doble dosis), `/trinity` (token, tasa, cabeceras, redacción), `/rama` (retención, seudonimización de `label`), `/lock` (EDGE anteriores). Sin ellos no arranca `T2052`.
- **SC-015-017..SC-015-030**.

## User Story 6 — Gobernanza `/admin` `[GH:#91]` (P1, Bloque F)

- **REQ-ADM15-001** (parámetro): `ABSENCE_MIN_INACTIVE_DAYS` pasa a ser un **parámetro editable** de `/admin` (clave `care.absence_min_inactive_days` en el catálogo cerrado `admin-parameter-catalog.ts`, sin migración: `platform_parameters` ya guarda texto), editable por `SUPER_ADMIN` y `OPERATOR` (no `SUPPORT`), con auditoría inmutable (valor anterior, nuevo, quién, cuándo, motivo opcional) y **rango en servidor** según `Q15-09` (el piso nunca baja de 14: con TTL de 7 días el mínimo físico ya es 14). El cambio aplica **inmediatamente** al evaluador (`absence-trigger.ts` lee el parámetro vía `cached-platform-parameter.ts`, con el defecto de código si falta la fila; `INV-CFG9-003`). Una disputa **ya abierta** conserva el disparador sellado (no se reevalúa por el cambio, `REQ-OWN12-009`).
- **REQ-ADM15-002** (`person_id` desde el portal): solo el **`SUPER_ADMIN` raíz** asigna, cambia y consulta `person_id` de administradores en la sección **Administradores** (al invitar con `inviteAdminDelegate` o después con una operación nueva `setAdministratorPersonId`), y el suyo propio en un flujo guiado y auditado (primer uso). Validación: formato `^[A-Za-z0-9_-]{8,64}$`, `UNIQUE` (dos cuentas no comparten `person_id`), **step-up** vigente (`ADMIN_STEPUP_WINDOW_MINUTES = 5`), auditoría inmutable (el valor se muestra truncado `abcd…wxyz` en la auditoría; el valor completo solo al `SUPER_ADMIN` raíz). Cambiar un `person_id` ya usado en decisiones pasadas **no** reescribe las copias seudónimas congeladas (`resolved_by_person_id`). Política de origen del valor en `Q15-11`.
- **REQ-ADM15-003** (admin único): mientras exista **un solo** administrador activo con `person_id` (el `SUPER_ADMIN` raíz), una disputa `CHIP_APPROPRIATION` en `UNDER_REVIEW` puede resolverse por la vía **«arbitraje por administrador único»**: el raíz habilita la resolución con **step-up**, motivo obligatorio (`DECISION_REASON_MAX_CHARS = 500`) y una **ventana de aviso extendida** (valor en `Q15-10`: 72 h estándar vs 5 días) durante la cual la decisión es **cancelable** por el raíz y es visible al `target`/solicitante como «Revisión en curso» (mismo aviso derivado de 012); al terminar la ventana, el raíz ejecuta con un segundo step-up. En cuanto existan **≥ 2 administradores activos con `person_id` distinto**, toda disputa **no ejecutada** pasa automáticamente a **control dual estricto** (`STATE-ADMSOLO15-001`: `SOLO_*` → `SUPERSEDED_BY_DUAL`; la habilitación solitaria queda anulada y el aviso se reinicia con la ventana estándar).
- **REQ-ADM15-004** (límites del arbitraje solitario): no aplica a ninguna otra acción de `/admin`; el raíz **no** puede arbitrar una disputa en la que sea parte (el `SUPER_ADMIN` raíz no puede ser, a la vez, titular de una de las cuentas involucradas: se reutiliza la regla «el árbitro no es parte» de `REQ-CHP12-004`); si lo es, la vía queda **bloqueada** y se exige un segundo administrador.
- **INV-ADM15-001**: el parámetro nunca queda fuera de `[14, máximo]` (validación en servidor y `CHECK`/guarda de dominio; el cliente solo ayuda).
- **INV-ADM15-002**: sin permisos nuevos: `SUPER_ADMIN`/`OPERATOR`/`SUPPORT` conservan su matriz de 011/012; `OPERATOR` edita el parámetro pero **no** gestiona `person_id` ni habilita el arbitraje solitario.
- **INV-ADM15-003**: ninguna decisión solitaria se ejecuta sin step-up vigente **dos veces** (habilitar y ejecutar), motivo, ventana cumplida y auditoría inmutable (quién, `person_id` copia seudónima, instantes, motivo).
- **Edge (`/lock`/`/trinity`)**: `EDGE-015-028` (el segundo admin se crea **durante** la ventana solitaria → pasa a dual, ventana reiniciada), `EDGE-015-029` (el segundo admin queda sin `person_id` o desactivado: vuelve a contar como 1 activo solo si **no** tiene `person_id` válido; la transición es por conteo en lectura, sin cron), `EDGE-015-030` (cancelación y rehabilitación: tope de `ADMIN_SOLO_ENABLES_PER_DISPUTE` = 2, propuesta), `EDGE-015-031` (cambio del parámetro mientras corre un disparador: aplica solo a aperturas posteriores), `EDGE-015-032` (el `target` sale con `LEAVE` durante la ventana: disputa `moot` como hoy, sin efecto), `EDGE-015-033` (intento de `OPERATOR` de asignar `person_id`: `403`), `EDGE-015-034` (colisión de `person_id`: `409 ERR-ADM15-PERSON-ID-TAKEN` sin revelar a quién pertenece), `EDGE-015-035` (el raíz se auto-asigna `person_id` y luego invita a otro con el mismo valor: rechazado por `UNIQUE`), `EDGE-015-036` (expira el step-up entre habilitar y ejecutar: se pide de nuevo; no se pierde la habilitación).
- **SC-015-031..SC-015-045**.

## User Story 7 — SemVer, métricas públicas y QRs promocionales `[GH:#111]` (P2, Bloque G)

- **REQ-PUB15-001** (versión): una **única fuente de verdad** de la versión SemVer (`MAYOR.MENOR.PARCHE`): campo `version` de `package.json`, inyectado en build (`define` de Vite y variable de entorno del servidor) y expuesto por `GET /api/version` (público, sin datos) y visible de forma discreta en el pie del portal y en `/admin`. Valor inicial y política en `Q15-14` (formalmente `1.0.0` al cerrar la 019).
- **REQ-PUB15-002** (métricas públicas): `GET /api/public/stats` devuelve `{ owners, pets }` **agregados** (dueños únicos con cuenta `ACTIVE`; mascotas únicas registradas, no eliminadas) **redondeados a la baja** y solo si superan el **umbral** (`Q15-12`); por debajo devuelve `{ owners: null, pets: null }` y la landing no muestra el bloque. Cache de servidor `PUBLIC_STATS_CACHE_SECONDS` (propuesta: 3600), `Cache-Control: public, max-age=300`; sin datos personales, sin IDs, sin desglose.
- **REQ-PUB15-003** (fuentes `?src=`): la landing lee `?src=<fuente>` y envía **una** petición `POST /api/public/visits` (sin cookie, sin IP almacenada, sin `User-Agent` almacenado) con la fuente; el servidor valida contra `Q15-13` y suma a un contador **agregado por (fuente, día en Bogotá)**; fuentes inválidas se cuentan en una sola cubeta `OTRAS` sin guardar el valor. Sin `src` no se cuenta nada. Límite de tasa global por IP (hash efímero en memoria, no persistido) para frenar inflado.
- **REQ-PUB15-004** (`/admin`): sección de solo lectura para `SUPER_ADMIN`/`OPERATOR`/`SUPPORT` con visitas por fuente (día/semana/total), y generación y **descarga de QR promocional** (SVG/PNG por `data:` URI y hoja imprimible) con la URL `{origen}/?src={fuente}` reutilizando el codificador QR propio de 012; sin dependencia nueva.
- **INV-PUB15-001**: no se almacenan IP, agente, cookies, huella ni referencia por visita; solo `(src, día) → contador`.
- **INV-PUB15-002**: las métricas públicas no permiten inferir cuentas individuales (umbral + redondeo + agregados).
- **Edge**: `EDGE-015-037` (`src` con mayúsculas, espacios o caracteres no permitidos: cubeta `OTRAS`), `EDGE-015-038` (bots/repetición: tope por IP y día, aceptado como ruido), `EDGE-015-039` (el conteo cruza el umbral: aparece sin recargar el servidor tras la expiración de la cache), `EDGE-015-040` (descenso por debajo del umbral por bajas de cuenta: el bloque se oculta), `EDGE-015-041` (cambio de día en Bogotá: cubeta nueva).
- **SC-015-046..SC-015-052**.

---

## Requisitos no funcionales

- **NFR-015-001** (accesibilidad): WCAG 2.2 AA a `320/1024/1280 px` en toda pantalla nueva o modificada; combobox con patrón ARIA 1.2; foco visible; objetivos táctiles ≥ 44 px; contraste verificado por `/sati`.
- **NFR-015-002** (paridad): migraciones SQLite y PostgreSQL equivalentes, una por bloque con datos (`E`, `F`, `G`), numeradas sobre lo verificado en disco al escribirlas.
- **NFR-015-003** (sin dependencias): `package.json` intacto salvo el campo `version` (G); ninguna librería de combobox, de QR, de teléfono ni de analítica.
- **NFR-015-004** (zona horaria): día civil y horas en `America/Bogota`; reloj del servidor para vencimientos.
- **NFR-015-005** (logs): el token del enlace y el `person_id` completo nunca se registran (redacción verificada por prueba).
- **NFR-015-006** (verificación local primero): en cada tarea de implementación el orden es **local → dirigido → compuertas de etapa → e2e**, nunca e2e o compuertas antes de la prueba local del Keymaker (ver `tasks.md`).

## Constantes (módulo propio previsto `src/domain/platform/feature-015-limits.ts`; `app-config.ts` no se toca)

Valores de trabajo del Architect, **no decididos**: `CARE_LINK_MAX_ACTIVE_PER_PET` (`Q15-05`), `CARE_LINK_MAX_TTL_HOURS` (`Q15-06`), `CARE_LINK_TTL_OPTIONS_HOURS = [24, 48, 72, MAX]`, `CARE_LINK_LABEL_MAX_CHARS = 60`, `CARE_LINK_CREATES_PER_USER_PER_HOUR = 10`, `CARE_LINK_READS_PER_IP_PER_MINUTE = 30`, `CARE_LINK_WRITES_PER_TOKEN_PER_HOUR = 60`, `CARE_LINK_PURGE_DAYS = 30`, `CARE_LINK_AUDIT_VISIBLE_DAYS = 30`, `INVITEE_SEARCH_MIN_CHARS` y `INVITEE_SEARCH_MAX_RESULTS` (`Q15-03`), `ABSENCE_MIN_INACTIVE_DAYS_MIN = 14`, `ABSENCE_MIN_INACTIVE_DAYS_MAX` y `_DEFAULT` (`Q15-09`), `ADMIN_SOLO_NOTICE_HOURS` (`Q15-10`), `ADMIN_SOLO_ENABLES_PER_DISPUTE = 2`, `PUBLIC_STATS_THRESHOLD` (`Q15-12`), `PUBLIC_STATS_CACHE_SECONDS = 3600`, `PROMO_SRC_MAX_LEN = 24`, `PROMO_SRC_MAX_DISTINCT` (`Q15-13`). Se reutilizan sin redefinir: `MAX_ROUTINES_PER_PET`, `MAX_ROUTINE_ROWS_PER_PET`, `CARE_LOG_UNDO_MINUTES`, `CARE_LOG_BACKFILL_HOURS`, `CO_OWNER_INVITES_PER_USER_PER_DAY`, `ADMIN_STEPUP_WINDOW_MINUTES`, `DECISION_REASON_MAX_CHARS`, `ARBITRATION_DELAY_HOURS`.

## Trazabilidad con otras features

| 015 | Hereda / extiende | No toca |
|---|---|---|
| `REQ-SES15-*` | `REQ-AUTH2-001/002`, `INV-AUTH2-002`, `INV-AUTH-007` | cookie, TTL y contrato de sesión |
| `REQ-QR15-*` | `REQ-QR12-001..005`, `ERR-QR12-PHONE-INVALID` | endpoints de emergencia |
| `REQ-INV15-*` | `REQ-OWN12-002`, `INV-OWN12-004`, `REQ-INV8-003`, `REQ-HOUSE2-001`, `STATE-COOWN12-001` | `INVITEE_SEARCH_LIMITS` base |
| `REQ-CUI15-*` | `REQ-CAR12-001/004/006`, `nextCareOccurrence` (014) | permisos de cuidado |
| `REQ-ENL15-*` | `REQ-VET-003` (patrón token), `REQ-CAR12-*`, `INV-VET12-004`, `ERR-CAR12-*` | `care.openapi.yaml` |
| `REQ-ADM15-*` | `REQ-CHP12-004/009`, `REQ-OWN12-009`, `REQ-CFG9-*`, `INV-CFG9-003`, `inviteAdminDelegate` | `admin-disputes.openapi.yaml` |
| `REQ-PUB15-*` | codificador QR de 012 | landing existente |

---

## Decisiones de producto abiertas (`Q15-NN`) — resolver en bloque en la Fase 0 (Neo, Nivel 2)

> Estado de todas: **ABIERTA**. La recomendación es del Architect, no una decisión. Las tareas de cada bloque dependen de su `Q15-NN`.

### Q15-01 `[GH:#110]` — Política de persistencia de sesión al reiniciar el navegador
- **A. El servidor decide (cookie persistente de 24 h, inactividad 30 min)** — la sesión sobrevive al reinicio si sigue vigente; si no, limpieza + aviso. *Recomendada*: coincide con el comportamiento actual y con `REQ-AUTH2-001`; el arreglo es de cliente.
- **B. Cookie de sesión de navegador** (sin `Max-Age`; se pierde al cerrar el navegador) — más estricta, pero cambia `REQ-AUTH2-001`/contrato de sesión y obliga a re-login tras cada reinicio.
- **C. Híbrida con «Mantener sesión»** — casilla en login; añade UI y estados. No recomendada ahora.

### Q15-02 `[GH:#97]` — Lista de países del selector de indicativo
- **A. Lista corta + «Otro»**: Colombia `+57` (defecto), México `+52`, Estados Unidos/Canadá `+1`, España `+34`, Argentina `+54`, Chile `+56`, Perú `+51`, Ecuador `+593` y «Otro» (campo `+…` completo). *Recomendada* (KISS, sin dependencia, mantenible).
- **B. Lista ISO completa (~240 países)** con búsqueda — más cobertura, más datos y accesibilidad por mantener.
- **C. Solo `+57` y «Otro»**.

### Q15-03 `[GH:#88]` — Política anti-enumeración del autocompletado (co-propiedad y Tipis)
- **A. Prefijo mínimo + tope + sin estado + mismo límite** — mínimo 3 caracteres, máximo 8 sugerencias, solo cuentas `ACTIVE` elegibles, coincidencia por prefijo de `username` (no `contains`), sin revelar estado ni relaciones, `429` a 30/min por usuario (existente), y solo a titulares. *Recomendada*: equilibrio entre usabilidad y el oráculo ya aceptado por Neo en 012 (`INV-OWN12-004`, residual acotado a 5 invitaciones/día).
- **B. Solo conocidos**: sugiere únicamente usuarios con relación previa (comparten Tipi o co-propiedad); minimiza la enumeración; empobrece la utilidad para nuevos invitados.
- **C. Sin autocompletado en co-propiedad** (exacto, como hoy) y mantenerlo solo en Tipis — cero riesgo nuevo; incumple el criterio de aceptación del issue.

### Q15-04 `[GH:#88]` — Alcance del historial de «Invitaciones enviadas»
- **A. Pendientes + últimos 30 días de `EXPIRED`/`CANCELLED`/`DECLINED`** — *Recomendada*; alinea con la vida de datos efímeros (`E-3`) y no extiende retención.
- **B. Solo pendientes**.
- **C. Todo el historial** (requiere retención de datos de destinatarios: `/rama` desaconseja).

### Q15-05 `[GH:#90]` — Tope de enlaces temporales activos por mascota
- **A. 3** *Recomendada* (cubre fin de semana + paseador + guardería sin abrir superficie).
- **B. 5**.
- **C. 1** (más estricto; obliga a revocar para cambiar de persona).

### Q15-06 `[GH:#90]` — Vigencia máxima del enlace
- **A. 7 días** (opciones 24/48/72 h y 7 d) *Recomendada*.
- **B. 14 días** (opciones 24/48/72 h, 7 d, 14 d).
- **C. 72 h** (la más segura; poco útil para viajes).

### Q15-07 `[GH:#90]` — Alcance del enlace
- **A. Una mascota por enlace** *Recomendada* (menor superficie; el titular crea varios si hacen falta; `INV-ENL15-004`).
- **B. Un Tipi completo** (todas las mascotas del hogar; requiere definir qué titular puede crear y amplía el radio de una filtración).
- **C. Ambos** (más contrato y UI).

### Q15-08 `[GH:#90]` — Operaciones permitidas al enlace
- **A. Solo `DONE` + deshacer lo propio en 10 min** *Recomendada* (lo pedido en el issue; `SKIPPED` exige `note` y criterio clínico, pendiente de `/maggie`).
- **B. `DONE` y `SKIPPED` (con nota)**.

### Q15-09 `[GH:#91]` — Rango de `ABSENCE_MIN_INACTIVE_DAYS`
- **A. Mín 14, máx 180, defecto 30** *Recomendada* (la del issue; el defecto de 30 reduce el «residual de vacaciones» de 012 y **cambia el comportamiento vigente de 14 a 30** al sembrarse: requiere confirmación explícita).
- **B. Mín 14, máx 90, defecto 21**.
- **C. Mín 14, máx 180, defecto 14** (sin cambio de comportamiento hasta que el administrador lo edite).

### Q15-10 `[GH:#91]` — Arbitraje con administrador único (`CHIP_APPROPRIATION`)
- **A. Ventana de aviso de 72 h** (igual a `ARBITRATION_DELAY_HOURS`; step-up doble; cancelable).
- **B. Ventana de 5 días (120 h)** *Recomendada*: «extendida» respecto de la ventana estándar para compensar la ausencia de segundo revisor; step-up en habilitar y ejecutar; cancelable; paso automático a control dual con ≥ 2 administradores con `person_id` distinto.
- **C. No habilitar la vía**: mantener la disputa bloqueada hasta que exista un segundo administrador (cero riesgo; no resuelve el bloqueo operativo).

### Q15-11 `[GH:#91]` — Origen del valor de `person_id`
- **A. Lo escribe el `SUPER_ADMIN` raíz** (identificador opaco de 8–64 car., con botón «Generar» sugerido) tras verificar a la persona fuera de banda *Recomendada* (coincide con `0037`).
- **B. Lo genera siempre el servidor** (aleatorio; el raíz solo lo asocia).

### Q15-12 `[GH:#111]` — Umbral de conteo público
- **A. Un umbral único configurable en `/admin` (defecto 50 dueños y 50 mascotas, mínimo editable 10)**; el bloque se muestra solo si ambas cifras lo superan. *Recomendada*.
- **B. Umbral fijo de 100**.
- **C. No mostrar el bloque hasta cerrar la 019**.

### Q15-13 `[GH:#111]` — Fuentes `?src=`
- **A. Lista blanca editable en `/admin`** (alta explícita, máx. 20 fuentes, formato `^[a-z0-9_-]{1,24}$`; lo demás a `OTRAS`) *Recomendada*.
- **B. Formato libre acotado** (`^[a-z0-9_-]{1,24}$`, máx. 50 fuentes distintas por 30 días; permite inflar fuentes por ruido).
- **C. Lista fija en código** (cambios exigen release).

### Q15-14 `[GH:#111]` — Versión SemVer mientras no llegue la 019
- **A. `package.json` como fuente; pre-1.0 con `0.<feature>.0`** (p. ej. `0.15.0` al cerrar 015; `1.0.0` al cerrar 019) *Recomendada*.
- **B. Mostrar `1.0.0-beta` hasta la 019**.
- **C. Dejar `0.0.0` y no mostrar la versión hasta la 019**.

### Resumen de dependencias Q → tareas

| Q | Bloque | Tareas que bloquea |
|---|---|---|
| Q15-01 | A | T2012, T2013 |
| Q15-02 | B | T2022 |
| Q15-03, Q15-04 | C | T2032..T2035 |
| Q15-05..Q15-08 | E | T2052..T2060 |
| Q15-09..Q15-11 | F | T2072..T2080 |
| Q15-12..Q15-14 | G | T2092..T2096 |

---

## Escenarios de aceptación (Given/When/Then abreviados; cada uno tiene prueba en su bloque)

- **SC-015-001..003**: ver User Story 1 (sesión vigente, sesión vencida, red caída en `/auth/me`).
- **SC-015-004**: Given teléfono guardado en Mi cuenta, When se navega a Mascotas → Compartir sin F5, Then la ficha QR detecta el teléfono. **SC-015-005**: Given indicativo `+57` y número `3001234567`, Then se envía `+573001234567`; idem `+52`, `+1`, `+34` y «Otro». **SC-015-006**: Given QR recién emitido o regenerado, Then se ve en pantalla a 320/1024/1280 junto a SVG, PNG, Imprimir y Confirmar, y desaparece al confirmar. **SC-015-007**: Given Imprimir, Then el PDF tiene exactamente 1 página A6.
- **SC-015-008**: Given invitaciones enviadas en Co-propiedad, Then la lista muestra destinatario, estado, fechas y Cancelar solo en pendientes. **SC-015-009**: idem en Tipi. **SC-015-010**: Given escritura de 3 o más caracteres, Then aparecen hasta 8 sugerencias navegables por teclado en ambos flujos. **SC-015-011**: Given el límite de búsqueda superado, Then `429` con `Retry-After` y el campo sigue usable. **SC-015-012**: Given un tercero, Then 404 uniforme en toda lectura saliente.
- **SC-015-013**: Given 18, 19 y 20 rutinas activas, Then aviso, «Te quedan N» y botón deshabilitado en 20. **SC-015-014**: Given el copy del nivel, Then no contiene términos técnicos prohibidos. **SC-015-015**: Given sin pendientes hoy, Then «Próxima: título · día fecha a las HH:MM» en Bogotá. **SC-015-016**: Given ninguna ocurrencia en el horizonte, Then «Sin rutinas programadas».
- **SC-015-017**: Given un titular, When crea un enlace con nombre y vigencia, Then recibe el token una sola vez. **SC-015-018**: Given un ADMIN de hogar o un no titular, Then `403`/`404` al crear. **SC-015-019**: Given el tope de enlaces activos, Then `409 ERR-ENL15-LINK-LIMIT`. **SC-015-020**: Given el enlace abierto sin sesión, Then solo ve rutinas de cuidado de esa mascota. **SC-015-021**: Given que revoca en 1 clic, Then la siguiente petición del enlace es 404 uniforme. **SC-015-022**: Given enlace vencido, revocado, inexistente o mal formado, Then el mismo 404 y cuerpo. **SC-015-023**: Given marcar `DONE`, Then el historial muestra «Nombre (enlace temporal)» y la hora. **SC-015-024**: Given deshacer lo propio en 10 min, Then 200; fuera de ventana `ERR-CAR12-OUT-OF-WINDOW`; registro ajeno 404 uniforme. **SC-015-025**: Given un titular registró primero, Then el enlace recibe `ERR-CAR12-ALREADY-LOGGED` con nombre y hora. **SC-015-026**: Given el token, Then no aparece en logs, auditoría ni errores. **SC-015-027**: Given cabeceras, Then `no-store`, `noindex`, `no-referrer`. **SC-015-028**: Given tasa por IP/token superada, Then `429` con `Retry-After`. **SC-015-029**: Given cookie de sesión presente, Then no cambia el resultado ni la autoría. **SC-015-030**: Given el enlace, Then no edita rutinas ni lee nada fuera del cuidado de la mascota.
- **SC-015-031**: Given `OPERATOR` o `SUPER_ADMIN`, When edita el parámetro dentro del rango, Then se guarda, se audita y aplica de inmediato; `SUPPORT` recibe 403. **SC-015-032**: Given valor fuera de rango (`<14` o `>máximo`), Then 422. **SC-015-033**: Given disputa abierta, Then conserva el disparador sellado. **SC-015-034**: Given `SUPER_ADMIN` raíz con step-up, When asigna `person_id` válido, Then se guarda y audita truncado. **SC-015-035**: Given `person_id` repetido, Then `409 ERR-ADM15-PERSON-ID-TAKEN` sin revelar el dueño. **SC-015-036**: Given `OPERATOR`, When asigna `person_id`, Then 403. **SC-015-037**: Given un solo administrador activo y disputa `CHIP_APPROPRIATION`, When el raíz habilita con step-up y motivo, Then queda en ventana extendida cancelable. **SC-015-038**: Given ventana cumplida y segundo step-up, Then ejecuta. **SC-015-039**: Given ventana en curso, When el raíz cancela, Then vuelve a bloqueada sin efecto. **SC-015-040**: Given ≥ 2 administradores con `person_id` distinto, Then toda disputa no ejecutada pasa a control dual y la habilitación solitaria queda anulada. **SC-015-041**: Given el raíz es parte del conflicto, Then la vía solitaria queda bloqueada. **SC-015-042**: Given step-up expirado entre habilitar y ejecutar, Then se pide de nuevo sin perder la habilitación. **SC-015-043**: Given tope de rehabilitaciones, Then `ERR-ADM15-SOLO-LIMIT`. **SC-015-044**: Given ejecución solitaria, Then la auditoría guarda quién, copia seudónima del `person_id`, instantes y motivo. **SC-015-045**: Given matriz de roles, Then sin regresiones respecto de 011/012.
- **SC-015-046**: Given `package.json`, build y `/api/version`, Then la versión coincide en los tres. **SC-015-047**: Given conteo bajo el umbral, Then `{owners:null, pets:null}` y la landing oculta el bloque; sobre el umbral muestra cifras redondeadas a la baja. **SC-015-048**: Given `/?src=instagram`, Then un solo POST suma al contador (instagram, día Bogotá). **SC-015-049**: Given `src` inválido, Then cubeta `OTRAS` sin guardar el valor. **SC-015-050**: Given una visita, Then no se almacena IP, agente ni cookie. **SC-015-051**: Given `/admin`, Then se ven visitas por fuente y se descargan QR promocionales por `data:` URI. **SC-015-052**: Given tasa por IP superada, Then 429 sin sumar.
- **SC-015-053**: Given el paquete de 015, Then `verify-traceability.sh --feature 015` y `compile-contracts.sh --feature 015` salen con rc=0 y el cierre ejecuta `test:gate` una sola vez.
