# Feature Specification: Pulido UX, QR/Medios y Localización (Feature 020)

**Feature Branch**: `020-pulido-ux-qr-localizacion` (a crear localmente desde `main` por `/morpheus`; la 019 cerró en `f4df784`, PR #140)
**Created**: 2026-12-03
**Status**: `APPROVED` (firmado por Neo, Nivel 2, T2704: `Q20-01=A`, `Q20-02=1`, `Q20-03=1`, `Q20-04=1`, `Q20-05=1`, `Q20-07=2`; enmienda `REQ-QR12-004`/`SC-012-043` y residuales aceptados aprobados).
**Input**: `claude/inbox-feature-020.md` (GitHub Project #5; 6 ítems: `[GH:#133]` P0, `[GH:#134]`, `[GH:#135]`, `[GH:#136]`, `[GH:#142]`, `[GH:#143]` P1), tratado como el prompt funcional de Neo. Lectura de apoyo: `.specify/memory/constitution.md`, `claude/entorno-y-lecciones.md`, `specs/019-rediseno-visual-2/` (formato) y los contratos vigentes de 004, 010, 011, 012, 015 y 017.

> Regla de redacción: la spec **no inventa decisiones de producto ni textos** que el inbox no fije. Donde el inbox deja una elección abierta o choca con una regla vigente se registra `Q20-NN` con valor por defecto y la tarea afectada lo indica. Los textos literales del inbox se copian tal cual.

## Alcance y no-alcance

**Dentro**: correcciones de UX y bugs del portal web y de `/admin` (Mascotas, Tipis, ficha, Compartir, Álbum, lightbox, Mi cuenta, Solicitudes, Modo cuidador, cabecera), insignia Beta, pestaña QR, foto en la ficha pública del QR, eliminación de fotos (perfil y «Acerca de»), zona horaria del navegador en síntomas, catálogo telefónico con país detectado, invitación por correo, y pulido responsive/escala móvil.

**Fuera**: rediseño visual nuevo (la 019 queda intacta salvo los ajustes de escala/cabecera de `[GH:#142]`), envío real de correos (la invitación por correo NO envía email: es identificar a la persona por su correo, `[GH:#143]` punto 4), nuevas funciones de IoT/clínica, cambio de las zonas horarias de **plataforma** (cuotas de escena y sellos del servidor siguen en `America/Bogota`), renombrar claves técnicas, Apple, y cualquier archivo `LOCKED` de 001..019 (los contratos de 020 son **incrementales**, archivos nuevos).

## Mapa GH → bloque

| Issue | Bloque | Prefijo de REQ | Contratos |
|---|---|---|---|
| `[GH:#133]` | A — Mascotas, Tipis, Beta y escena | `UXM20` | `scene-eligibility` + `ERR-SCENE-NO-PETS` |
| `[GH:#142]` | E — Responsive móvil y escala de botones | `RSP20` | ninguno |
| `[GH:#134]` | B — Ficha, QR y Compartir | `QRF20` | `emergency-photo` |
| `[GH:#135]` | C — Medios y visor de fotos | `MED20` | `about-photo-delete` |
| `[GH:#136]` | D — Tooltips y localización | `LOC20` | `country-hint`, `symptom-time-zone` |
| `[GH:#143]` | F — Ficha clínica, invitación por correo y Modo cuidador | `CLI20` | `invite-by-email` |
| (todos) | Cierre | `VER20` | — |

Orden de ejecución: E, A, B, C, D, F (E primero porque fija el cascarón y la escala de botones que consumen los demás; excepción: la insignia Beta T2715 de A espera a T2739; ver `AD-20-02`).

## User Stories

### US-020-A — Mascotas, Tipis, Beta y escena del hogar `[GH:#133]` (P0)
Como dueño, uso Mascotas y Tipis sin fricciones, sé que la plataforma está en Beta y no gasto cuota de escena sin mascotas.
- **REQ-UXM20-001**: el botón `+` del riel de mascotas alterna (abre/cierra) el formulario de alta; el segundo pulso lo cierra y devuelve el foco al `+` (`aria-expanded` coherente).
- **REQ-UXM20-002**: el aviso «Ficha de XXXX en Mis mascotas» (llegada desde `[NOMBRE-HOGAR]` → «Gestionar en Mis mascotas») se limpia al cambiar de pestaña o de mascota.
- **REQ-UXM20-003**: «Ver foto del hogar» abre la foto/escena sin mostrar «Ocurrió un error inesperado. No se realizaron cambios parciales.» (`ERR-INTERNAL-UNEXPECTED`). Se diagnostica la causa raíz (T2713) y se corrige con prueba de regresión; si el fallo es de servidor se registra el código real que lo origina.
- **REQ-UXM20-004**: insignia/texto `Beta`, discreta y accesible, visible en el cascarón compartido de **todas** las páginas: portal web autenticado, vistas públicas/legales y `/admin`. Texto de marca único en `brand.ts` (web y admin).
- **REQ-UXM20-005**: en «Para qué sirve la escena» se agrega literalmente: «Te sugerimos cargar las fotos de tus mascotas antes de generarla.». La generación queda deshabilitada en la UI con mensaje claro cuando el hogar no tiene ninguna mascota asignada.
- **REQ-UXM20-006**: el servidor rechaza generar una escena sin mascotas **antes** de consentimiento, consumo de cuota o llamada al generador (`409 ERR-SCENE-NO-PETS`, `INV-020-001`); `SceneView` anticipa el bloqueo con `blockedReason = NO_PETS` (precedencia: `NO_PETS` antes de `CONSENT_REQUIRED`). «Sin mascotas» usa el mismo filtro que el snapshot de escena (excluye `DECEASED`).
- **REQ-UXM20-007**: la burbuja `Dueño` en Tipis conserva el estilo neutro de «Mis mascotas» (no azul).
- **REQ-UXM20-008**: «Estado de vacunación» no repite `Dueño` al final del cuadro (queda el de junto a la foto).
- **REQ-UXM20-009**: en un Tipi ajeno solo se muestran las alertas sanitarias que el rol del visitante puede leer (`READ_ALERTS`, 017); sin permiso no se pinta ninguna alerta, ni su contador, ni el texto «Sin alertas» (falsa tranquilidad); se oculta el bloque (`INV-020-002`). Diagnóstico previo (T2720): 017 ya dejó `alertsSummary` neutro para `READER`; se verifica qué vista aún filtra mal.

### US-020-E — Responsive móvil y escala de botones `[GH:#142]` (P1)
Como usuario móvil (320–640 px), la cabecera, el riel y los botones ocupan lo justo.
- **REQ-RSP20-001**: el logo de Tipi aparece con tamaño legible en inicio/acceso y en la barra a 320–640 px.
- **REQ-RSP20-002**: campana de notificaciones y foto/nombre de usuario van a la derecha de la cabecera (como en escritorio), sin apiñarse a la izquierda; el nombre se muestra o se resume sin perder el área táctil.
- **REQ-RSP20-003**: el menú de la foto de perfil («Mi perfil»/«Cerrar sesión») no se sale de la pantalla (anclado a la derecha, dentro del viewport en 320 px).
- **REQ-RSP20-004**: el riel de mascotas es compacto en móvil: indicadores/iconos en lugar de textos largos de alerta; el texto completo sigue disponible como `aria-label`/tooltip.
- **REQ-RSP20-005**: escala general móvil un poco menor (tipografía, paddings, tarjetas) sin bajar el cuerpo de texto de 14 px ni el área táctil de 44×44 px (`Q20-03`).
- **REQ-RSP20-006**: `Editar`, `Compartir`, `Transferir propiedad` y `Eliminar` en la ficha pasan a una escala compacta (tipografía y altura similares a la burbuja `Dueño:`) en web y móvil, conservando área táctil mínima (≥ 44 px de alto efectivo en móvil, vía padding/`min-h`), contraste y foco.
- **REQ-RSP20-007**: la barra superior es estática en móvil (se mueve con la página) y `sticky` solo desde `md:` (opción principal del inbox, `Q20-03`). Las alternativas A/B del inbox NO se implementan sin respuesta de Neo.

### US-020-B — Ficha de mascota y QR `[GH:#134]` (P1)
- **REQ-QRF20-001**: la gestión/tarjeta del QR sale de «Compartir» y pasa a una pestaña propia **QR**, justo después de **Álbum**. Deep-link `?tab=qr`; los enlaces antiguos a `?tab=compartir` que apuntaban al QR siguen resolviendo a una pestaña existente.
- **REQ-QRF20-002** (enmienda a REQ-QR12-004/SC-012-043 de 012, que fijaban la vista pública «sin foto»; requiere firma de Neo en T2704): la ficha pública `/e/:token` muestra la foto principal de la mascota (si existe) cuando el QR está activo, sin exponer datos privados del dueño (`INV-020-003`: solo la imagen de la mascota; sin EXIF; sin URL adivinable).
- **REQ-QRF20-003**: «Compartir» muestra, visible, el aviso literal: «Si quieres compartir la información de varias de tus mascotas, puedes hacerlo desde tu tipi.».
- **REQ-QRF20-004**: el badge del hero deja de ser fijo: `Emergencia activa` (QR de emergencia encendido), `En memoria` (`lifeStatus = DECEASED`), `Perfil activo` (resto). Prioridad: `En memoria` > `Emergencia activa` > `Perfil activo` (una fallecida no tiene QR activo, `AD-20-07`).
- **REQ-QRF20-005**: «Vista previa del resumen» gana jerarquía visual (botón/enlace destacado) sin cambiar su destino.

### US-020-C — Medios y visor de fotos `[GH:#135]` (P1)
- **REQ-MED20-001**: el lightbox permite zoom (`+`/`-`, rueda, pinch), arrastre cuando hay zoom, y acciones: descargar, cerrar y navegar (anterior/siguiente con teclado y botones). Foco atrapado, `Esc` cierra, `prefers-reduced-motion` respetado.
- **REQ-MED20-002**: la foto de perfil de `Mi cuenta` abre en el visor con el mismo tamaño/resolución que las de mascotas; se valida si el fallo reportado se reproduce y se deja prueba (T2773).
- **REQ-MED20-003**: «Eliminar foto» en `Mi cuenta` (con confirmación) vuelve al avatar de iniciales; usa `DELETE /account/avatar` ya vigente (011).
- **REQ-MED20-004**: «Acerca de» en `/admin` permite eliminar la foto (`DELETE /admin/about/photo`, con `If-Match`; borrado lógico inmediato de la referencia y borrado físico del objeto por la cola de medios; auditoría `ABOUT_PHOTO_DELETE`; devuelve la vista y el `etag` nuevos).
- **REQ-MED20-005**: la página pública `AboutPage` muestra bajo la foto el texto que `/admin` guarda como «Texto alternativo de la foto» (`photoAlt`) como pie visible (`<figcaption>`), además de usarlo como `alt` (`Q20-02`).
- **REQ-MED20-006**: el selector/carga múltiple del Álbum admite como máximo 10 fotos por tanda y no más que el cupo disponible (`10 − fotos actuales`); lo sobrante se descarta con aviso, no se encola.
- **REQ-MED20-007**: el mensaje de «Álbum lleno» queda «N de 10 fotos. Elimina alguna foto.» (sin «o guarda las fotos médicas en Historial / archivos.»).
- **REQ-MED20-008**: las tarjetas del Álbum no muestran el nombre del archivo; solo la fecha.

### US-020-D — Tooltips y localización `[GH:#136]` (P1)
- **REQ-LOC20-001**: en Solicitudes, cada tipo (disputa de microchip, aprobación de propiedad, co-propiedad, invitación de Tipi, etc.) lleva un icono de ayuda accesible (botón con `aria-expanded`/`aria-describedby`; abre por clic/tap y teclado, cierra con `Esc` y clic fuera) con una explicación breve de ese tipo. Textos propuestos por `/sati` y fijados por Neo en la firma.
- **REQ-LOC20-002**: la hora del síntoma se captura y muestra en la zona horaria del navegador (`Intl.DateTimeFormat().resolvedOptions().timeZone`) y no en Bogotá fijo. Persistencia según `Q20-01` (defecto A: hora de pared + zona IANA del registro, de la que se deriva el instante UTC).
- **REQ-LOC20-003**: el selector de indicativo usa el catálogo ISO 3166-1/E.164 completo (ya en `phone-countries.ts`, 017), coloca primero el **país detectado de origen** (cabecera `CF-IPCountry` leída en servidor; respaldo: `navigator.language` del navegador) y elimina la lista de «frecuentes» (`FREQUENT_COUNTRY_IDS`) y el ítem «Otro país» (el catálogo ISO los hace innecesarios).
- **REQ-LOC20-004**: el país detectado se obtiene de `GET /account/country-hint` (autenticado, `no-store`, sin leer ni guardar IP, `INV-020-004`); sin cabecera válida devuelve `country: null` y el cliente usa el locale.
- **REQ-LOC20-005**: «Zona horaria» (donde se muestre o edite) es un selector con zonas IANA buscables (frecuentes primero, luego el resto de `Intl.supportedValuesOf('timeZone')`), no una entrada libre.

### US-020-F — Ficha clínica, invitación por correo y Modo cuidador `[GH:#143]` (P1)
- **REQ-CLI20-001**: se pueden editar los registros históricos de desparasitación (y se verifica la misma capacidad en vacunas, pesos, medidas, consultas y parámetros/salud). Diagnóstico previo (T2811): la causa puede estar en el formulario, el permiso o una invariante de dominio.
- **REQ-CLI20-002**: la pestaña/etiqueta «Parámetros» de la sección Registro pasa a «Salud» (solo texto visible; el id del módulo, rutas y claves técnicas no cambian; «Parámetros personalizados» del Respaldo no se toca).
- **REQ-CLI20-003**: cambiar de pestaña de la ficha (Registro ↔ Propietarios ↔ Modo cuidador ↔ Compartir ↔ Álbum ↔ QR) no salta el scroll al inicio: se preserva la posición (o una altura mínima estable del contenedor).
- **REQ-CLI20-004**: además del `username`, se puede identificar a la persona a invitar por **correo electrónico** (Tipi, co-propiedad y cuidadores). Sin envío de correo; respuesta neutra idéntica exista o no la cuenta (`INV-020-005`, `Q20-04`).
- **REQ-CLI20-005**: en «Cambiar contraseña» todas las etiquetas ocupan la misma estructura/altura para que las cajas queden alineadas con «Contraseña actual *».
- **REQ-CLI20-006**: en Modo cuidador se elimina el texto «Hora de Bogotá · YYYY-MM-DD».
- **REQ-CLI20-007**: el espacio entre «Historial de rutinas» y «Rutinas de cuidado» se iguala al del resto de tarjetas.
- **REQ-CLI20-008**: en Cuidadores: tooltip junto a «Para dar acceso, el cuidador debe ser miembro activo de un Tipi con rol Cuidador y tener esta mascota asignada.» explicando que debe tener cuenta en la plataforma y haber sido agregado antes al Tipi con rol **Cuidador**; la tarjeta superior se titula «Cuidadores registrados en tu tipi» con «Qué puede hacer cada cuidador» como subtítulo; y la sección inferior pasa a «Enlaces temporales para cuidadores no registrados».

### US-020-V — Verificación y cierre `[GH:#133]` `[GH:#134]` `[GH:#135]` `[GH:#136]` `[GH:#142]` `[GH:#143]` (P1)
- **REQ-VER20-001**: responsividad sin desbordes a 320, 640, 768, 1024 y 1280 px (web y admin).
- **REQ-VER20-002**: accesibilidad WCAG 2.1 AA con `axe-core` en pantallas tocadas (0 violaciones serias/críticas).
- **REQ-VER20-003**: no regresión: la suite existente pasa sin relajar aserciones; solo cambian pruebas que fijaban textos/etiquetas renombrados por esta feature (con justificación en el acta).
- **NFR-020-001** (proceso): etapas de compuerta según `CLAUDE.md` §7; `npm run test:gate` una sola vez en la tarea `[GOV]` de cierre.
- **NFR-020-002** (proceso): cada tarea es verificable en local con `npx tsc --noEmit` + `vitest run <spec dirigida>` antes de cualquier suite o compuerta.
- **NFR-020-003** (privacidad): ningún dato nuevo identificable en logs ni auditoría: ni IP, ni correo de invitado, ni `occurredTimeZone`, ni token de QR (solo hash ya vigente). `occurredTimeZone` se clasifica como `occurredTime` y no se expone en vistas nuevas.
- **NFR-020-004** (proceso): oráculos de conteo (`t1258`, `t1269`, `t1307` y los de tabla de endpoints/RBAC/auditoría de 010/011) se actualizan en la misma tarea que añade el endpoint o la acción.

## Invariantes
- **INV-020-001**: sin mascotas vivas asignadas en el hogar no hay intento de generación, consumo de cuota ni llamada al generador.
- **INV-020-002**: una alerta sanitaria, su contador o un «Sin alertas» nunca se muestran a quien no tiene `READ_ALERTS` sobre esa mascota.
- **INV-020-003**: la ficha pública del QR no incorpora campos del dueño ni de otras mascotas; la foto es solo la principal de la mascota (nunca el álbum), sale por una ruta con la misma guarda que la ficha (token válido, ficha ON, mascota viva), `404` uniforme, siempre sin EXIF/GPS (falla cerrado si no se puede sanear).
- **INV-020-004**: la aplicación no lee, registra ni persiste la dirección IP para localizar (el log de plataforma de Cloud Run queda fuera de su control); solo el código de país de 2 letras validado `^[A-Z]{2}$` (se descartan `XX` y `T1`) y solo para ordenar un selector; la cabecera solo es de confianza donde `X-Origin-Verify` es obligatorio (production/staging).
- **INV-020-005**: invitar por correo no confirma ni niega que la cuenta exista (misma respuesta `202` y mismo cuerpo y tiempo que por `username`); el correo no se devuelve, no se registra en logs, auditoría, invitaciones ni notificaciones, no se sella en co-propiedad, y solo se resuelve con la cuenta de correo **verificada** (`findVerifiedByEmail`).

## Edge cases
- **EDGE-020-001**: mascota sin foto: la ficha pública del QR no muestra imagen ni marco vacío; el hero conserva el avatar actual.
- **EDGE-020-002**: se elimina la foto del QR público mientras alguien la ve: la siguiente petición da `404` uniforme.
- **EDGE-020-003**: lightbox con una sola foto: sin botones anterior/siguiente; con zoom 1× no hay arrastre; `Esc` y botón cierran.
- **EDGE-020-004**: zona horaria del navegador no soportada o vacía: se usa `America/Bogota` como respaldo y el selector la marca.
- **EDGE-020-005**: sin cabecera `CF-IPCountry` (desarrollo local, Cloudflare sin la transformación activa): `country: null` y se usa `navigator.language`; si tampoco hay país, el selector mantiene el orden alfabético sin país primero.
- **EDGE-020-006**: correo mal formado, de más de 254 caracteres o con espacios: `422 ERR-SCHEMA-VALIDATION-FAILED` sin reflejar el valor.
- **EDGE-020-007**: álbum con 7 fotos y selección de 6: se aceptan 3 (cupo) y se avisa de las 3 descartadas.
- **EDGE-020-008**: eliminar la foto de «Acerca de» cuando no hay foto: idempotente (tras validar `If-Match`: obsoleto = `412`), sin auditoría duplicada ni error visible.
- **EDGE-020-009**: hogar cuyas mascotas están todas fallecidas: cuenta como «sin mascotas» (mismo filtro que el snapshot de escena, que excluye `DECEASED`); el requisito es al menos una mascota viva agregada.
- **EDGE-020-010**: enlaces antiguos `?tab=compartir` a un QR ya movido: llegan a «Compartir» (con el aviso) y el QR está en su pestaña; no hay 404 ni pestaña vacía.
- **EDGE-020-011**: cabecera estática en móvil con notificación abierta: el panel sigue anclado a la cabecera y no se sale del viewport.

## Preguntas abiertas para Neo (`Q20-NN`, con valor por defecto)
- **Q20-01 (persistencia de la hora del síntoma, `[GH:#136]` punto 2)** — el inbox pide «persistir en UTC»; el contrato vigente de 017 guarda `occurredTime` como **hora de pared** `HH:mm` del hogar, sin conversión (`symptom-time.schema.json`), y el sobre de respaldo 3.4.0 lo transporta. Opciones: **(A, defecto)** conservar `occurredTime` + añadir `occurredTimeZone` (IANA, nullable; ausente = `America/Bogota`): se conserva el día civil y el instante UTC se deriva sin ambigüedad; sobre de respaldo `3.5.0` aditivo. **(B)** guardar un instante UTC `occurredAtUtc` y mostrarlo en la zona del lector (el día civil puede cambiar según quién mire). Decide Neo (cambia modelo de datos y respaldo).
- **Q20-02 (pie de foto de «Acerca de»)** — `/admin` rotula el campo «Texto alternativo de la foto» (`photoAlt`); el inbox lo llama «texto debajo de la foto». Defecto **(1)**: mostrar `photoAlt` como pie visible y rotular el campo «Texto debajo de la foto (también es el texto alternativo)». **(2)**: campo nuevo `photoCaption` separado (cambia el contrato `about.openapi.yaml` de 010).
- **Q20-03 (cabecera y escala móvil)** — defecto **(1)**: opción principal del inbox (`static` en móvil, `md:sticky`). Alternativas A (desfijar en todo) y B (desvanecimiento por scroll) quedan fuera. Además Neo aprueba los prototipos de `/sati` (T2732) y confirma la escala móvil (cuerpo ≥ 14 px, táctil ≥ 44 px).
- **Q20-04 (invitar «buscando» por correo, `[GH:#143]` punto 4)** — el inbox dice «buscar y agregar por correo (búsqueda directa, sin envío de email)». Una búsqueda que devuelve la persona revela si un correo tiene cuenta (choca con `D8-11`, `EDGE-015-057` y `INV-HOUSE-003`). Defecto **(1)**: el campo acepta el correo completo y la invitación se crea con la **misma respuesta neutra `202`** que por `username` (la persona aparece como invitación pendiente en su bandeja si la cuenta existe). **(2)**: búsqueda que muestra coincidencia (Neo asume el riesgo de enumeración; Nivel 2 de privacidad).
- **Q20-05 (versión)** — `package.json` está en `1.0.0` desde 019. Defecto **(1)**: `1.1.0` (MINOR) en el cierre junto con los pins `version-unica-015` / `t778`. **(2)**: `1.0.1`.
- **Q20-07 (consentimiento de la foto en la ficha pública, `[GH:#134]` punto 2)** — la foto sale en una superficie anónima y las fichas ya activas pasarían a mostrarla sin aviso. Defecto **(2)**: se muestra solo la foto principal de la mascota y la pestaña QR avisa claramente al dueño (texto fijado en T2704). **(1, más protector)**: interruptor «Mostrar foto en la ficha pública», apagado en fichas existentes (campo nuevo en la tarjeta; amplía contratos y T2755). Decide Neo; `/rama` valida en T2701.
- **Q20-06 (Cloudflare, prerrequisito de operación)** — la cabecera `CF-IPCountry` exige la transformación «Add visitor location headers» activa en la zona. No bloquea (hay respaldo por locale), pero sin ella el país detectado será solo el del navegador. Acción de Neo/`/link` en T2707.

## Residuales aceptados (a firmar por Neo junto con `Q20-01`)
- Respaldos ya emitidos no se reescriben: contienen fotos, eventuales zonas y datos previos al borrado.
- Borrado de fotos: lógico inmediato; físico por la cola de medios (plazo de la mantención); caché residual ≤ 60 s en `/api/about/photo` (pública) y ≤ 300 s en el avatar.
- Sobre de respaldo `3.5.0` (si `Q20-01 = A`): builds anteriores lo rechazan con `ERR-BACKUP-VERSION-UNSUPPORTED`.
- El token de QR viaja en la ruta `/api/emergency/{token}/photo` y puede figurar en logs de borde (como ya ocurre con la ficha); `/link` confirma que el log del balanceador no se exporta.
- Con foto, cada visita gasta 2 de los 30 aciertos por IP y minuto del limitador (NAT compartido).

## Trazabilidad
IDs propios: `REQ-(UXM20|RSP20|QRF20|MED20|LOC20|CLI20|VER20)-NNN`, `(NFR|EDGE|SC|INV)-020-NNN` y el código de error `ERR-SCENE-NO-PETS` del catálogo propio (`contracts/errors/error-catalog.json`, 1 código nuevo; el resto son heredados). `scripts/verify-traceability.sh --feature 020` y `scripts/compile-contracts.sh --feature 020` requieren soporte nuevo (T2705, como T2604 en 019 y T2401 en 017). Los IDs de proceso `NFR-020-001/002/004` y los `SC-020-*` de verificación manual pueden entrar en una lista cerrada de exclusión fijada por Neo/`/oracle` en el cierre, como en 015..019.

## Success Criteria
- **SC-020-001**: los 6 issues (`#133`, `#134`, `#135`, `#136`, `#142`, `#143`) con cada punto de su alcance cubierto por al menos una tarea y una prueba dirigida.
- **SC-020-002**: 0 desbordes horizontales a 320 y 640 px en las pantallas tocadas; menú de perfil dentro del viewport.
- **SC-020-003**: 0 llamadas de generación de escena sin mascotas (prueba de aplicación y de ruta); cuota intacta.
- **SC-020-004**: la ficha pública del QR muestra la foto cuando existe y 0 campos nuevos del dueño (prueba de esquema cerrado).
- **SC-020-005**: ningún `username`/correo/IP aparece en logs ni auditoría por las funciones nuevas (barrido de pruebas de seguridad).
- **SC-020-006**: axe-core WCAG 2.1 AA sin violaciones serias/críticas.
- **SC-020-007**: `tsc`, `verify-oracles`, `verify-traceability --feature 020` en CUMPLE; `npm run test:gate` verde una sola vez al cierre.
