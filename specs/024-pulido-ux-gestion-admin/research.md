# Research — Feature 024

Diagnósticos del Architect (2026-12-14, solo lectura de código) y espacios reservados para lo que `/keymaker` debe medir en local. Lo no verificado se rotula **hipótesis**; nada aquí es un hecho de producción.

## R-CTA24 — «Eliminar mi cuenta» no se habilita (024-01, T3910)
**Hecho de código** (`src/presentation/web/pages/AccountPage.tsx`, `DeleteAccountView`): el botón se renderiza con `disabled={form.busy || token === null}` y el campo de la frase y la contraseña son `required` pero no gobiernan `disabled`. `token` solo se llena al completar «Paso 1: descarga tu respaldo» y el permiso de respaldo dura 10 minutos y sirve una vez. La pantalla no explica junto al botón qué falta.
**Hipótesis principal**: la persona escribió contraseña y frase sin haber descargado el respaldo (o el permiso venció) y el botón sigue deshabilitado sin explicación. **Hipótesis alternativas a descartar en T3911**: (a) `busy` queda en verdadero tras un error de la descarga; (b) la frase se compara con espacios o minúsculas distintas de las del guarda de dominio (`account-deletion-guards.ts`); (c) el estado `token` se pierde al re-renderizar; (d) en cuentas solo-Google se muestra la vista equivocada.
**Salida esperada de T3910/T3911**: causa raíz, condición exacta y prueba de regresión. **No** se elimina el requisito del respaldo (INV-024-001).

## R-USR24-01 — Paginación actual (#179.1, T3922)
`users-api.ts:161` construye `limit=20`. El contrato 0.1.3 ya define cursor y `limit` (1..50, defecto 20) y «la UI muestra el conteo (total) al final». **Por medir**: si la UI precarga páginas, si ofrece Anterior/Siguiente o «Cargar más», y de dónde sale el total. Resultado en la tabla de la tarea.

## R-USR24-02 — Efecto de «Revocar sesiones» (#179.2, T3925)
Hecho: la ruta `revokeUserSessions` existe desde admin-users 0.1.0 y la pantalla dice «Revocar sesiones y desbloquear son acciones distintas» (`UsersPanel.tsx:472`). **Por confirmar en código**: qué almacenes limpia (sesiones, grants de step-up, enlaces de cuidador, tokens de Google), si bloquea el inicio de sesión y si avisa por correo. La redacción final del copy espera esa tabla y D24-01.

## R-USR24-03 — Usuario dado de baja: login y correo (#179.4, T3928)
Hecho conocido por 023: la traza `user_existence_trace` guarda `deletion_reason`, `reserved_until` (30 días) y **no** guarda correo (INV-023-002). **Por medir**: respuesta del login (esperado 401 uniforme `ERR-AUTH-INVALID-CREDENTIALS`) y si el mismo correo puede volver a registrarse (esperado: sí, pasa por aprobación). Neo ya decidió D24-03 = A (401 uniforme) y D24-04 = A (sin bloqueo de correo); esta medición confirma el comportamiento actual.

## R-ACC24-03 — Dictamen de fricción de «confirmar correo antes de la cola» (024-03, D24-08)
**Qué ya existe (023)**: `email.verification_required` (REQ-AUT23-010): con la bandera encendida el registro envía un enlace de 24 h, la cuenta no se aprueba sin correo verificado y `/admin → Solicitudes` muestra el estado; verificación bajo demanda desde «Mi cuenta» (REQ-AUT23-015). Hoy la bandera es solo lectura en `/admin` (bug #188) y por eso no se ha podido activar.
| Aspecto | A) Activar lo existente | B) Paso nuevo previo a la cola |
|---|---|---|
| Correos inválidos o con errata en la cola | Siguen entrando, pero el administrador ve «sin verificar» y puede no aprobar | No entran |
| Fricción para quien se registra | Ninguna adicional antes de la revisión | Un paso más antes de aparecer ante el administrador; quien no abre su correo nunca llega |
| Visibilidad para el administrador | Ve todas las solicitudes y su estado de correo | No ve las no confirmadas (pueden ser reales con correo mal escrito) |
| Cambios técnicos | Ninguno de código (la bandera pasa a editable en T4010) | Estado nuevo en `STATE-ACCT9-001`, token, reenvío, copy, migración y revisión de `/rama` y `/trinity` |
| Riesgo de seguridad | Sin cambios | Más superficie: token, reenvío, estados públicos distinguibles (enumeración) |
**Recomendación**: A. **Decisión de Neo (D24-08 = A, 2026-12-14)**: se activa `email.verification_required` (editable desde T4010); no se construye el paso B. La verificación local está en T3956.

**Guía de activación en producción (T3956, decisión operativa de Neo; sin código nuevo)**: (1) confirmar que el correo saliente está conectado (`/admin → Parámetros`, modo de envío distinto de `nulo`) y `email.sending_paused` apagado; (2) en `/admin → Parámetros` poner `email.verification_required = true` (editable desde T4010; hasta entonces solo por SQL de operaciones); (3) registrar una cuenta de prueba: debe llegar el enlace de 24 h (`email.verification.ttl_hours`); (4) en `/admin → Solicitudes` intentar aprobarla sin verificar: responde 409 `ERR-AUTH23-EMAIL-NOT-VERIFIED`; tras abrir el enlace se aprueba; (5) reversible apagando la bandera: las cuentas ya registradas sin verificar se aprueban como antes. Cubierto por `tests/integration/api/t3810-verificacion-correo-023.api.spec.ts` (T3810 y T3812). No existe estado `PENDING_EMAIL`.

## R-OAU24 — Callback de Google (#190, T3992)
**Hecho de código (según el Issue)**: `landingPage(path)` responde HTML con `<meta http-equiv="refresh" content="0;url=${path}">` y texto «Continuando en ARGOS…»; razón original: no filtrar `code`/`state` por `Referer` y forzar una navegación de primer nivel hacia `/` para la cookie `SameSite=Strict` tras volver de `accounts.google.com`. **Hipótesis a falsar**: un `302` directo hace que el navegador trate la cadena como iniciada desde un sitio distinto y no envíe la cookie `Strict` en la petición final.
**Plan del spike (T3992)**, sin tocar producción: en una rama local descartable, cambiar el callback a `302`, iniciar sesión con Google (modo `fake` del proveedor o credenciales de desarrollo) y registrar si la petición final a `/` lleva la cookie.
**Resultado del spike (T3992, 2026-12-14, ejecutado; arnés y salida en `claude/evidencia-024-bloque-e/spike-t3992.mjs` y `spike-t3992-salida.txt`)**. Método: dos orígenes locales de sitios distintos (`localhost` hace de Google y `127.0.0.1` de ARGOS); el callback fija `argos_session` con `SameSite=Strict`, `Cache-Control: no-store` y `Referrer-Policy: no-referrer` y navega a `/final`, que registra si la cookie llegó. Dos entradas: clic en un enlace del sitio ajeno y `302` del sitio ajeno. Navegadores de Playwright: Chromium 1254, Firefox 1572 (build 1572), WebKit 2388 (motor de Safari); «móvil» = emulación de dispositivo (Pixel 7 sobre Chromium, iPhone 14 sobre WebKit), **no** hardware real.

| Navegador | A `302` (clic ajeno) | A `302` (redirección ajena) | B `meta refresh` (ambas entradas) |
|---|---|---|---|
| Chromium escritorio | NO | SI | SI |
| Chromium móvil (Pixel 7, emulado) | NO | SI | SI |
| Firefox escritorio | NO | NO | SI |
| WebKit/Safari escritorio | NO | NO | SI |
| WebKit/Safari móvil (iPhone 14, emulado) | NO | NO | SI |

**Conclusión**: la opción A (`302` directo) pierde la cookie `Strict` en Firefox y Safari en las dos entradas, y en Chromium cuando la persona llega por un clic; no cumple el criterio «conserva la sesión en Chrome, Safari y Firefox». La opción B (pantalla intermedia con `meta refresh`, navegación de primer nivel iniciada por el propio sitio) conserva la cookie en todos los casos medidos. **Decisión: D24-10 = B**. Limitaciones: Firefox móvil y Chrome/Safari en hardware real no se midieron; el resultado de B no depende de ellos para la decisión porque A ya falla en escritorio.

## R-COS24 — Costo mensual (#182, T4150)
Rubros y fórmulas (por usuario y mes, al 100 % de cada tope). Nombres exactos verificados en lectura contra `src/domain/platform/admin-parameter-catalog.ts` y `src/domain/ai/ai-parameters.ts` ([DECISION-NEO-2026-12-14] R-COS24):

| Rubro | Parámetro (nombre exacto) | Origen | Fórmula |
|---|---|---|---|
| Escenas (topes) | `scene.user_monthly_quota_max` | catálogo admin (`DELTA_1151_ADMIN_KEYS`) | tope × costo unitario por escena (tarifa de escena y región vigentes) |
| Asistente IA del dueño | `ai.owner.monthly_quota` | catálogo admin (`AI_MONTHLY_ADMIN_KEYS`) | cupo × (`<TOKENS-ENTRADA-MEDIOS>` × tarifa de entrada + `ai.max_output_tokens` × tarifa de salida) / 1 000 000 |
| Asistente del veterinario | `ai.vet.daily_quota` | catálogo admin (`AI_VET_ADMIN_KEYS`) | `ai.vet.daily_quota` × 30, misma fórmula de tokens |
| Fórmula de tokens (salida) | `ai.max_output_tokens` | `ai-parameters.ts`; **fuera del panel** de admin (solo lectura, decisión 3 de 022) | tokens de salida máximos por consulta |
| Correos | `email.cost_micro_usd_per_email` | **clave nueva (T4152)**, aún no existe en el catálogo; defecto 0 | topes de correo del usuario × tarifa (micro-USD, se muestra en USD, INV-024-007) |

**Constantes y campos decididos:** `<TOKENS-ENTRADA-MEDIOS>` es una **constante documentada** (no parámetro de catálogo): `/keymaker` la fija en código con comentario de su fuente (T4153) y se declara en la vista. `<N-RANGO>` = 1..100000, defecto 100, campo del cliente que no se persiste (D24-07). Ya no hay «por confirmar» en nombres de topes de escenas ni de tokens. **Sin cifras de tarifa:** las tarifas de escena, de entrada y de salida y de correo se leen de los parámetros y de la región vigentes; este documento no inventa ninguna (la de correo parte en 0). `/keymaker` ya implementó la función pura con estas magnitudes como entradas explícitas (T4153). **Notas de lectura para keymaker (sin cambiar código aquí):** (a) el tope de correos por usuario no tiene hoy clave de catálogo: se pasa como entrada explícita de la función hasta que exista un tope; (b) `ai.max_output_tokens` no está en el panel, así que la vista lo muestra como dato leído, no editable. El «tope de usuarios existentes» = costo por usuario × número de cuentas activas leídas de `/admin`.

## R-NAV24 — Logo y notificaciones (#178)
- **R-NAV24-01 (T4090)** — layouts y logo (auditoría de `/keymaker`, Bloque J, transcrita desde `claude/log-keymaker.md`; commit 10323c4):

| Layout | Antes | Ahora | Nota |
|---|---|---|---|
| `PublicHeader` (about, novedades, enlace del veterinario, ficha QR, cuidador, resumen compartido; ya SSR sin Router) | logo sin enlace | `<a href="/" referrerPolicy="no-referrer">` | navegación completa (sin estado de router con token) |
| `AppShell` | `Link` a `/` | `Link` a `/` + `referrerPolicy="no-referrer"` | redundante en SPA, inofensivo (acta `/trinity` INFO-1) |
| `AdminPortal` (cabecera) | logo sin enlace | `<a href="/admin">` | el portal no enlaza a la app |
| `LegalLayout` | `Link` a `/` | sin cambio | fixture `legal-013` byte a byte |
| `AuthLayout` (login, registro, estado de solicitud) | logo sin enlace | sin enlace, a propósito | `t1249` y NFR-009-001 prohíben enlace a `/` en pantallas de estado |
| `/admin` login y forzar cambio de clave | logo sin enlace | sin enlace | es el destino mismo |

- **R-NAV24-02 (T4093)** — matriz de destinos de notificaciones: dato puro en `src/presentation/web/notification-destinations.ts` (`WEB_NOTIFICATION_DESTINATIONS`, `ADMIN_NOTIFICATION_DESTINATIONS`); el mapeo real de rutas sigue en `notification-routes.ts`. «Título ancla» es el `id` del título al que se hace scroll (`scroll-mt` bajo la barra fija).

| Portal | `target.kind` | Tipos de aviso | Informativa | Destino (ruta · pestaña) | Título ancla |
|---|---|---|---|---|---|
| web | `PET_QR` | `QR_CONTACT_LEFT`, `QR_SCANNED`, `QR_AUTO_DEACTIVATED` | no | `/?pet=<id>&tab=qr#contactos-qr` · pestaña QR → «Contactos del QR» | `finder-contacts-title` (`FinderContactsPanel.tsx`) |
| web | `SOLICITUDES` | `OWNER_REQUEST_PENDING`, `OWNER_REQUEST_DECIDED`, `CHIP_CLAIM_RECEIVED`, `DISPUTE_OPENED`, `DISPUTE_RESOLVED`, `ABSENCE_DISPUTE_AGAINST_ME`, `CO_OWNER_INVITE_RECEIVED` | no | `/solicitudes#<grupo>` | `<grupo>-title` (`SolicitudesPage.tsx`) |
| web | `ACCOUNT_NOTIFICATIONS` | (ninguno directo; preferencias de cuenta) | no | `/cuenta#notificaciones` | `notificaciones-title` (`NotificationPreferences.tsx`) |
| web | `PET_ALBUM` | `ALBUM_PHOTO_ADDED` | sí (pantalla completa, sin ancla) | `/mascotas/<id>/album` | — |
| web | `HOUSEHOLD` | `HOUSEHOLD_INVITE_RECEIVED`, `INVITE_ACCEPTED`, `MEMBER_LEFT`, `SCENE_CHANGED` | sí (sin ancla) | `/households` | — |
| web | `PET` | `PROMOTED_TO_PRINCIPAL`, `RECORD_CREATED`, `VACCINE_DUE_SOON`, `DEWORMING_DUE_SOON` | sí (sin ancla) | `/?pet=<id>` | — |
| web | `PET_CARE` | `CARE_DOSE_LOGGED`, `CARE_DOSE_REVERTED`, `CARE_ROUTINE_DONE`, `CARE_ROUTINE_OVERDUE`, `CARE_LINK_FIRST_USE`, `CARE_LINK_EXPIRING` | sí (sin ancla) | `/?pet=<id>` (ficha en la pestaña por defecto; no hay mapa de pestaña de cuidado definido y no se improvisó) | — |
| web | `PET_RECORDS` | (ninguno directo) | sí (sin ancla) | `/?pet=<id>` (ficha en la pestaña por defecto, igual que `PET_CARE`) | — |
| admin | `REGISTRATION` | solicitud de registro | no | sección `solicitudes` | contenedor de sección con `scroll-mt-28`; `scrollIntoView` tras activar el aviso (también si ya era la sección activa) |
| admin | `DISPUTE` | disputa | no | sección `solicitudes` | ídem |

Scroll (T4094..T4096): `lg:scroll-mt-24` en los títulos de Solicitudes, `NotificationPreferences`, `NotificationEmailPreferences` y `FinderContactsPanel` (el scroll llega al título, no a la sección). Pruebas: `t4096` (nuevo) y `t2058` ajustado (único enlace permitido = logo). Acta de seguridad: `claude/acta-trinity-bloqueJ-024-2026-12-14.md` (APTO).
- **Seguridad**: el enlace del logo apunta a `/` sin parámetros y con `referrerPolicy: no-referrer`; en páginas con token en el fragmento (`/c/#<token>`) el fragmento nunca viaja por `Referer`, pero la ruta sí lo haría sin la política, de ahí la política explícita.

## R-UXS24 — Fondos crema (#191, T4060)
Inventario inicial del Issue: `UsersPanel.tsx` (380, 490, 530), `RegistrationsPanel.tsx` (235), `PromptParameterEditor.tsx` (49), `GroupDeleteButton.tsx` (50), `SuggestionsPanel.tsx` (180), `SceneLimitsPanel.tsx` (79), `SoloArbitrationPanel.tsx` (175), `LegalLayout.tsx` (15), `ShareLinks.tsx` (117). Tokens vigentes en `tailwind.config.ts`: `cream` (`#EFE8D8`), `admin-cream` (`#FAF9F6`), `pastel.cream` (`#fbf5dc`). El fondo de página crema `clay` (`styles.css:82`) es identidad de marca y queda fuera del barrido salvo que `/sati` indique lo contrario. **Inventario completo (T4060, keymaker `32ad83a`, 2026-12-14)**: `grep -rnE "bg-cream|bg-pastel-cream|bg-admin-cream|bg-amber-50" src` = **36 coincidencias** (fuente: `claude/inventario-crema-024-2026-12-14.md`). Nota: la lista inicial del Issue estaba desfasada en líneas (p. ej. `UsersPanel` 380/490/530 pasa a 419/539/579).
| Clase | n | Archivos:línea | Tratamiento |
|---|---|---|---|
| Fondos de página (fuera del barrido) | 7 | `EmergencyPublicPage:159`, `SharedPage:45`, `CareLinkPublic:29`, `LegalLayout:15` (`min-h-screen`), `AdminPortal:113,227,347` | No se migran (identidad de marca, salvo indicación de `/sati`). |
| Cuadros interiores (a migrar a los tokens de T4061) | 17 | `UsersPanel:419,539,579`, `RegistrationsPanel:235`, `GroupDeleteButton:50`, `SuggestionsPanel:180`, `SceneLimitsPanel:79`, `PromptParameterEditor:49`, `SoloArbitrationPanel:175`, `AdministratorsPanel:131,142,238`, `AboutPanel:272`, `PasswordAdminCreate:118`, `PasswordAdminList:18`, `DisputesPanel:216`, `ShareLinks:118` (chip `EXPIRED`, `bg-pastel-cream`) | Migrar a superficie/borde/radio de `/sati` (T4061) en T4062..T4065. |
| Avisos `bg-amber-50` (advertencia semántica) | 12 | `CareLinksPanel:23,498`, `StatusBubble` (web y admin):60, `BackupPage:136`, `EmergencyCard:124,149`, `PetForm:118`, `CarePanel:93,94`, `ChipRegisteredDialog:45`, `SoloArbitrationPanel:151` | Decisión de `/sati`: conservar el ámbar como aviso o unificar; no se tocan sin su veredicto. |
Aclaración para `/keymaker`: `DisputesPanel:216` combina `border-amber-100` con un fondo ámbar condicionado a `decisionPhase`; confirmar el token exacto al migrar. `SoloArbitrationPanel` aparece en dos clases (151 aviso, 175 panel). Total 7 + 17 + 12 = 36.

## R-UXC24 — Acciones críticas de Propietarios (#176, T4033, D24-05)
Verificado contra `src/domain/pet/co-ownership.ts` (`OwnerRequestAction`, `requiresJointApproval`, `sealApproverSet`), `owner-request-use-cases.ts` (`CreateOwnerRequestUseCase`, `executeCritical`), `chip-claim-use-cases.ts`, `co-ownership-use-cases.ts` (invitación) y `REQ-OWN12-004/006` de la spec 012 (la 021 no redefine la regla). Con **2 o 3 propietarios `ACTIVE`** la solicitud nace `PENDING`, sella `approver_set` = todos los propietarios salvo el solicitante y se ejecuta solo cuando todos aprueban; con **1** propietario no hay aprobación en las acciones propias (eliminar, transferir, cambiar principal, invitar); la excepción es `CLAIM_CO_OWNERSHIP`, que sí requiere al único propietario (el reclamante no es propietario).
| Acción (`OwnerRequestAction`) | ¿Exige aprobación de todos los demás propietarios? | Qué ve la persona |
|---|---|---|
| `DELETE_PET` | Sí | Eliminar la mascota |
| `TRANSFER_PRINCIPAL` | Sí (solo la inicia el principal; el destino aún no es propietario) | Transferir la mascota a otra persona |
| `CHANGE_PRINCIPAL` | Sí (el destino es un co-propietario activo) | Cambiar quién es el propietario principal |
| `INVITE_CO_OWNER` | Sí (con 2+ propietarios la invitación pasa por solicitud) | Invitar a un nuevo propietario |
| `CLAIM_CO_OWNERSHIP` | Sí (`approver_set` = todos los propietarios `ACTIVE`) | Aceptar a quien reclama la mascota con su microchip |
| `CHIP_DISPUTE` | **No** es aprobación entre propietarios: la resuelve `/admin` (REQ-OWN12-009) | No se lista |
**Sin aprobación (no son acciones críticas):** salir de la co-propiedad (`LEAVE`, también el principal si queda un co-propietario `ACTIVE`, REQ-OWN12-006), eliminar la cuenta propia, y el uso diario (editar datos, registros, archivos). **No existe expulsión** de un propietario por otro (D12-04). Lista usada en el Anexo 3 de `spec.md`: eliminar la mascota, transferirla, cambiar el propietario principal, invitar a un nuevo propietario y aceptar a quien la reclama con su microchip.

## R-SEC24 — Consolidación de secretos en Secret Manager (`DEUDA-024-CONSOLIDAR-SECRETS-GCP`)
**Inventario (15 secretos en `terraform/secret_manager.tf`)**
| Grupo | Secretos | ¿Derivable? | Por qué |
|---|---|---|---|
| Emitidos por terceros o con rotación externa (7) | `database-url`, `google-oauth-client-secret`, `resend-api-key`, `email-webhook-secret`, `gemini-api-key`, `admin-emails`, `origin-verify-secret` | **No** | Los fija un proveedor o una configuración externa; derivarlos no tiene sentido. |
| Propios del servicio, HMAC o cifrado (8) | `audit-hmac-secret`, `share-ip-hmac-secret`, `phone-hmac-key`, `scene-quota-hmac-secret`, `invite-hmac-secret`, `invite-email-enc-key`, `unsubscribe-hmac-secret`, `suppression-hmac-secret` | **Sí** | Son bytes aleatorios que el propio servicio genera y usa con un único propósito. |

**Inventario por secreto, propósito HKDF y estado `_PREV`** (transcrito desde `claude/log-keymaker.md`, T4170, y contrastado con el acta `/trinity` T4171)

| # | Secreto (Terraform) | Clasificación | Propósito del enum | `_PREV` hoy | `_PREV` requerido en T4174 |
|---|---|---|---|---|---|
| 1 | `audit-hmac-secret` | derivable | `audit` | no | **sí**, hasta la purga más larga (36 meses) |
| 2 | `share-ip-hmac-secret` | derivable | `share-ip` | no | **sí**, hasta la purga del dato |
| 3 | `phone-hmac-key` | derivable | `phone` | no | **sí**, hasta la purga del dato |
| 4 | `scene-quota-hmac-secret` | derivable | `scene-quota` | no | sí, solo durante la ventana de la cuota; mantener la prueba de distinción con `audit` |
| 5 | `invite-hmac-secret` | derivable | `invite` | no | **sí**, hasta la purga del dato |
| 6 | `invite-email-enc-key` (AES-GCM, doble lectura por versión) | derivable | `invite-email-enc` | sí | conservar el mecanismo existente con el legado como `_PREV` |
| 7 | `unsubscribe-hmac-secret` | derivable | `unsubscribe` | sí | conservar; el legado pasa a `_PREV` |
| 8 | `suppression-hmac-secret` | derivable | `suppression` | sí | conservar; una dirección suprimida sigue suprimida (EDGE-024-018) |
| 9 | (sin secreto propio; hoy `auditHmacSecret`, interino) | derivable | `registration-ticket` [ENMIENDA-TRINITY-HKDF-024] | no aplica | verificar con la derivada y luego con la clave legada durante 14 días; después retirar |
| 10 | `database-url` | no derivable | — | — | — |
| 11 | `google-oauth-client-secret` | no derivable | — | — | — |
| 12 | `gemini-api-key` | no derivable | — | — | — |
| 13 | `resend-api-key` | no derivable | — | — | — |
| 14 | `email-webhook-secret` (lo emite Resend, `whsec_`) | no derivable | — | — | — |
| 15 | `origin-verify-secret` (compartido con Cloudflare) | no derivable | — | — | — |
| 16 | `admin-emails` (configuración y PII, no clave) | no derivable | — | — | — |

Los secretos de Terraform son 15 (filas 1-8 y 10-16); la fila 9 es el noveno propósito, que no añade secreto. Hallazgo de seguridad asociado: `invite-email-enc-config.ts` declara «NUNCA derivado de otra clave» y `email-lists-config.ts` exige secretos distintos entre sí; T4174 debe pasar esas reglas a «derivados con propósitos distintos» (MEDIA-2 del acta).

**Diseño A (recomendado)**: una clave maestra nueva `argos-master-key` (32 bytes aleatorios) y, para cada propósito, `clave = HKDF-SHA256(ikm = master, salt = constante del servicio, info = "argos/<propósito>/v<versión>", L = 32)`. Con `info` distinto por propósito las claves derivadas son computacionalmente independientes: conocer una no revela otra ni la maestra. **Qué se pierde**: el compromiso de la clave maestra expone todos los propósitos derivables a la vez (hoy el compromiso es por secreto). **Mitigaciones**: acceso a la maestra solo para la cuenta de servicio de Cloud Run, versión de la maestra en el `info`, rotación documentada y `*_PREV` durante la ventana de vida de cada hash.
**Diseño B (descartado como recomendación)**: un solo secreto JSON agrupado con todos los valores. Reduce el número de secretos pero no la separación (el servicio ya lee todos) y cualquier cambio versiona todo el JSON.
**Costo (a verificar en la página de precios vigente)**: Secret Manager cobra por versión activa y por accesos, con un nivel gratuito de 6 versiones activas y 10 000 accesos al mes. Con 15 secretos activos hay ≈ 9 versiones facturables; con el diseño A quedarían 7 + 1 = 8 secretos (≈ 2 facturables). El ahorro estimado es de **centavos de dólar al mes**; el valor real de la consolidación es **operativo** (menos secretos que rotar, auditar y montar en Cloud Run), no económico. `/mifune` debe pesar esto en T3902.
**Riesgos de migración**: (1) los hashes ya guardados (IP, teléfono, invitaciones, supresión, baja) se verifican con la clave **actual**; la derivada no los valida. Transición: durante la ventana de vida de cada dato se prueba la derivada y luego la vieja como `*_PREV` (el patrón de rotación existente `*_PREV`/`*_PREV_VERSION`). (2) `invite-email-enc-key` cifra con AES-GCM y versión de clave: los textos cifrados viejos se descifran con la versión vieja hasta su purga. (3) `DEUDA-023-AUDIT-HMAC` (el hash de baja guardado sin clave) se corrige en un PR aparte y no se mezcla aquí.
**Noveno propósito (enmienda)**: `registration-ticket` (ticket de registro, T3952) no corresponde a ningún secreto de Terraform: hoy firma con `auditHmacSecret` (interino) y con T4173 se deriva del maestro. Al migrar se verifica con la derivada y luego con la clave legada durante los 14 días de vigencia de la cookie, y después se retira. Origen: MEDIA-1 del acta `claude/acta-trinity-hkdf-024-2026-12-14.md`.
**Secretos nuevos necesarios**: **uno** (`argos-master-key`). Cualquier HMAC futuro se deriva de él y no añade secretos (`email-blocklist` se retiró con D24-04 = A). La estadística (#181) y el costo (#182) no necesitan secretos.
**Orden** (decisión de Neo, D24-14 = A, implementada en 024): diseño (T4170) → `/trinity` (T4171) → orden de Neo (T4172) → código y migración gradual (T4173..T4174) → pruebas (T4176) → Terraform solo con orden de Neo (T4175; no retira los secretos legados, que permanecen hasta la purga más larga).
**Reglas fijadas** (dictamen `/trinity` T24-03, T24-12, T24-13, T24-14): maestra de 32 bytes aleatorios decodificados (base64url); `info = argos|v1|<propósito>|k<N>` con **enum cerrado de 9 propósitos** (los 8 derivables más `registration-ticket`, [ENMIENDA-TRINITY-HKDF-024]; no reutiliza `audit`) y `info` distintos; la versión de la maestra no va en `info`; datos etiquetados `(versión de maestra, versión de propósito)`; búsquedas por hash con `IN (h_nueva, h_prev)`; falla cerrada en producción sin caer a secretos legados; maestra constante de desarrollo con prueba de que ninguna clave de producción coincide.

## R-CAR24-DATOS — Reverso del carné: datos y origen (D24-17, [ENMIENDA-NEO-2026-12-14 iter 45], T4122)
Orden de Neo (Nivel 2): reverso como `Carné/` (`index.html` líneas 153-230, `react/PetIdCard.tsx` props `owner`, `badges`, `medicalAlerts`). Verificado en disco (solo lectura) contra `pet-card-view.ts` (`PetCardInput`, 023), `0037_emergency_card.sql`, `medical-records.schema.json` (001) y el contrato 012 `emergency.openapi.yaml` 0.3.0 (APPROVED).

**Regla de 023 que se enmienda:** REQ-CAR23-003 («sin teléfono ni datos del dueño») e INV-023-005 («el lector del QR no obtiene datos del dueño más allá de lo que la tarjeta ya expone»). Se redefine el alcance: INV-023-005 **sigue vigente para el QR y la vista pública**; REQ-CAR23-003 se **revierte para el PNG** bajo INV-024-010. Es una decisión de producto de Neo; la directiva de la iteración 42 (puntos d, e, f) queda sustituida.

| Dato del reverso | Origen | ¿Existe hoy? | Regla |
|---|---|---|---|
| Responsable: nombre | `users.display_name` de la propietaria/o (perfil de la cuenta; ya visible como «Dueño: …» en la vista compartida, `view-model.ts`) | Sí | Fila siempre visible; vacía si no hay dato. Con co-propiedad, la propietaria/o **principal** de la mascota (decisión por defecto de `/architect`; confirmar con Neo si debe ser quien descarga). |
| Responsable: teléfono | `users.phone` (columna añadida en `0037_emergency_card.sql`; `PUT /account/phone`) | Sí, **opcional** | Fila siempre visible; vacía si la cuenta no lo tiene. **Distinto** del consentimiento por mascota que gobierna la vista pública: imprimir el teléfono en el PNG no lo publica en el QR ni lo cambia; el consentimiento de 012 no se toca. |
| Responsable: correo | correo principal de la cuenta (`users`, 023 verificación de correo) | Sí | Fila siempre visible; vacía si no existe; cuentas solo-Google tienen el de Google. |
| Responsable: dirección | **No existe** ningún campo de dirección en `users` ni en `data-model.md` | **No** | **Fila visible y vacía** (orden de Neo iter 46; reemplaza «no se dibuja»). Añadir el campo real exige migración, contrato, texto legal y RAMA: decisión aparte de Neo; no entra en 024 salvo orden expresa. |
| Alergias | `pets.critical_allergies` (0037; lista 0..5, ya capturada para la tarjeta de emergencia de 012) y, si no hay, registros `ALLERGY` de la categoría del módulo de registros (`medical-records.schema.json`) | Sí | Primero las críticas; sin ellas, el último registro `ALLERGY` (título). Máx. 3 líneas, texto ya saneado por `TEXT_POLICY`. Fila siempre visible; vacía si no hay dato. |
| Dieta | último registro de categoría `DIET_CHANGE` de la mascota | Sí (registros, 001) | Título del último registro; sin registro, la fila queda visible y vacía. |
| Condición | **No existe** un campo «condición» ni «condición crónica» | **No** | **Fila visible y vacía** (iter 46; el «Ninguna activa» de la referencia es de maqueta, no se usa). Una condición real exigiría campo nuevo o regla de derivación desde `BEHAVIOR`/`SURGERY`/consultas: **decisión adicional de Neo (D24-17-a)**. |
| Insignias (p. ej. «Vacunas al día», «Microchip registrado») | Derivadas del cliente: estado de `STATE-ALERT-001` de vacunación y presencia de `microchipId` (ya modelada con el interruptor de 023) | Sí, derivables | Solo insignias verdaderas calculadas; nunca texto fijo de la maqueta. El microchip respeta su interruptor. |

**(a) Contratos APPROVED afectados.**
- **Vista pública del QR / escáner (012 `emergency.openapi.yaml` 0.3.0 y `emergency-card.schema.json`; 020 `emergency-photo`; 023 `emergency-finder-contact` 0.2.1): NO se afectan.** El PNG no cambia ni la URL del QR ni la respuesta de `GET /api/emergency/{token}`. No hay endpoint nuevo, ni campo nuevo en ninguna respuesta.
- Contratos que **se leen sin cambio** desde el cliente autenticado: perfil de la cuenta (nombre, teléfono, correo), registros médicos 001/004 y `critical_allergies` (012 `getEmergencyCardStatus`/vista del propietario). Si alguna lectura necesaria **no existe hoy para el rol que descarga** (p. ej. el cuidador o el co-propietario no ven el teléfono de la cuenta de la propietaria principal; el cuidador no lee registros), eso sí exigiría **enmienda MINOR aditiva** de la lectura correspondiente: `/keymaker` lo comprueba en T4122 y, si ocurre, escala a `/architect` (MAX_HOPS) en lugar de ampliar permisos. Default seguro: el rol que no puede leer el dato **ve la fila vacía** (REQ-CAR24-004 iii, iter 46); el reverso se adapta al rol, sin ampliar permisos.

**(b) ¿Enmendar contratos o basta el DTO interno?** Basta el **DTO interno** (REQ-CAR24-004) **mientras todas las lecturas ya existan para el rol del descargador**. Ningún contrato APPROVED se enmienda por esta orden. **No se crea borrador DRAFT**: no hay cambio de contrato que redactar. Condicional: solo si T4122 demuestra una lectura inexistente para un rol permitido (OWNER, CO_OWNER, ADMIN del Tipi, cuidador; READER ya está excluido, REQ-CAR23-005), `/architect` redactará entonces el DRAFT aditivo; con dirección o condición nuevas sí habría contrato (D24-17-a).

**(c) Riesgo de privacidad (R-CAR24-PRIV), marcado sin bloquear.**
1. **Exposición por el archivo, no por el QR.** El PNG puede compartirse (Web Share, descarga, impresión): quien lo reciba, o quien encuentre el carné impreso, ve nombre, teléfono, correo y, si se dibujan, alergias y dieta, **sin consentimiento por teléfono ni límite de tasa, sin revocación** (el QR se puede regenerar o desactivar; la imagen ya entregada, no) y sin trazabilidad. Es más permisivo que la vista pública de 012, que exige opt-in por teléfono y se cae a OFF al perder la guarda.
2. **Contradice el principio previo de 012/023** (consentimiento por teléfono y «sin datos del dueño»); queda como decisión de Neo (D24-17), que lo asume.
3. **Datos de terceros:** si el carné lo descarga un cuidador o un co-propietario, el PNG contiene datos personales de **otra persona** (la propietaria principal). Mitigación propuesta: nombre/teléfono/correo del responsable solo si descarga la propietaria/o titular, o interruptor con aviso (D24-17-b). Decidir con Neo.
4. **Datos de salud de la mascota** no son datos personales por sí mismos, pero el conjunto «mascota + alergias + dirección del titular» puede facilitar identificación y contacto; la dirección ausente reduce el riesgo.
5. **Mitigaciones sin bloqueo:** interruptores apagados por defecto (REQ-CAR24-005), aviso breve en pantalla antes de descargar con datos («Este archivo incluye tus datos de contacto; cualquier persona que lo reciba podrá verlos»), render local sin subida, sin registrar el contenido (LOG_REDACTION), sin telemetría de los datos.
6. **Revisión legal: SÍ la requiere, pero no bloquea.** Se **extiende `DEUDA-LEGAL-PRIVACIDAD-024`** con (i) la política de privacidad no menciona que la app genera un archivo con datos de contacto y salud que el titular decide compartir, (ii) base de legitimación (consentimiento del titular al activar el interruptor) y (iii) datos de terceros (cuidador/co-propietario). Sin tocar `legal/**` ni `privacy-content.ts` (orden de Neo); queda anotada en `claude/entorno-y-lecciones.md` por `/morpheus`, que es dueño de ese archivo. `/rama` debe dictaminar antes de T4208 (cierre), sin bloquear la implementación de T4122.

**Enmienda iter 46 (Neo, Nivel 2): regla de filas.** Las secciones «Información de contacto y salud» y «Alertas médicas y alergias» se muestran **siempre con todas sus filas**; sin dato, la fila queda visible con valor vacío. **Efecto en privacidad: ninguno que cambie el riesgo.** Una fila vacía no muestra datos inexistentes ni revela nada nuevo; solo expone las etiquetas (estáticas). Los puntos 1 a 6 de R-CAR24-PRIV no cambian. Efecto marginal: el PNG ya no delata por omisión qué datos faltan, y una etiqueta «Dirección» vacía no implica que exista el dato. **Nota para `/rama`:** sin acción nueva; no requiere cambiar la extensión de `DEUDA-LEGAL-PRIVACIDAD-024`; basta confirmar al dictaminar que las filas vacías no introducen texto de relleno que pudiera leerse como dato (p. ej. «Ninguna»).

**Alcance adicional que exige decisión de Neo:** D24-17-a (**resuelta en iter 46**: no se crean campos; filas de dirección y condición visibles y vacías; crearlos de verdad sería decisión aparte), D24-17-b (¿interruptores apagados por defecto, y quién puede incluir datos del responsable?, default: apagados y solo titular), y quién es «el responsable» con co-propiedad (default: propietaria/o principal). Mientras Neo no responda, `/keymaker` y `/sati` aplican los defaults; nada de esto bloquea el prototipo ni T4122.

## R-ORD24 — Orden de Neo 2026-12-14: «Manada» en la UI y registro sin ayuda de novedades ([ORDEN-NEO-2026-12-14], Nivel 2)

**(1) Término del hogar.** Neo ordena que la UI vuelva a «Manada / Manadas» para el grupo/hogar; «Tipi» queda solo como marca de la plataforma. Es una **orden directa de Neo**, no una enmienda técnica de `/architect`; revierte `38ee5ea`/`f5c6d50` (Anexo 2: «Gestionar Tipis» -> «Gestionar Manadas»). Efecto en `spec.md`: Anexo 2 restituido y constancia en «Decisiones adicionales de Neo». `tasks.md`, `plan.md` y `quickstart.md` no contienen «Gestionar Tipi» (verificado con grep), sin cambios. Los textos de `src/` que aún digan «Tipis» para el hogar los corrige `/keymaker`.

**(2) SC-022-005 (spec 022, solo lectura; no se modifica ni sus contratos).** SC-022-005 exige «0 usos funcionales de «Tipi» fuera de la lista blanca de marca» (US-022-D, REQ-MAN22-001..005, D22-04: término único «Manada» en `terms.ts`). La orden de Neo **es coherente** con 022: el término de hogar es Manada/Manadas y «Tipi» es marca. Lo que **no** debe hacerse es leer la lista blanca de marca de forma amplia: **excepción decidida por Neo** = la marca es Tipi («cuenta de Tipi», «novedades de Tipi», «Tipi no envía recordatorios…», logo, `BRAND_NAME`) y se mantiene; el hogar es Manada. El cambio de 38ee5ea había abierto una **regresión de SC-022-005** (un uso funcional de «Tipi» para el hogar) que esta orden cierra. Nota: algunas descripciones de contratos LOCKED conservan «Tipi» (spec 022, fila #151) y no se tocan. Regla tipográfica de D22-04: «Manada» con mayúscula en títulos y botones; minúscula en prosa genérica y plurales de uso general. En el Anexo 2 la frase queda «Gestionar Manadas» (nombre de la sección, mayúscula). Pendiente menor para `/keymaker`: el barrido de 022 debe seguir en verde; no se añaden usos de «Tipi» como hogar.

**(3) Checkbox de novedades sin ayuda.** **Sí: queda sin ayuda.** Nuevo **REQ-UXC24-011** (Bloque G): el registro no muestra texto bajo «Quiero recibir las novedades de Tipi»; se elimina `NEWSLETTER_CHECKBOX_HINT` (`AuthPages.tsx:319`) y su uso en `AuthPages.tsx:482`. **Impacto en `aria-describedby`: EDGE-024-039.** Con `hint` ausente, `CheckboxField` no debe renderizar el párrafo ni emitir `aria-describedby` a un id inexistente; si el campo tiene error, solo se conserva el id del error. `/keymaker` verifica en `CheckboxField` que `aria-describedby` se calcule condicionalmente (no es contrato; no hay cambio de API). **Aviso de producto, no bloqueante:** el texto eliminado decía «Opcional», «Te escribiremos desde tipi.pet» y «Puedes darte de baja cuando quieras desde cualquier correo o en Mi cuenta». La baja sigue disponible en el pie de cada correo y en «Mi cuenta», pero se pierde la información previa al consentimiento; `/rama` puede considerarlo en `DEUDA-LEGAL-PRIVACIDAD-024` (sin bloquear). Es decisión de Neo y se aplica tal cual.

**(4) Excepción de scroll de pestañas SUPERIORES a REQ-CLI20-003 / AD-20-18 (spec 020, solo lectura).** Orden directa de Neo (Nivel 2, [ORDEN-NEO-2026-12-14], aclarada), no enmienda técnica: **solo las pestañas superiores de la barra de la app** recargan la página (o suben al inicio sin recargar) al hacer clic en la activa, y al cambiar de pestaña superior la página nueva empieza arriba; el ancla explícita (`#cuidados`, `#registros`, ancla de notificaciones) se respeta. Las pestañas **internas** (ficha de mascota, subpestañas de Gestionar Manadas y de Cuenta, contexto Mis mascotas/Tipis, login y registro) **no** recargan ni suben al inicio: scroll estable según REQ-CLI20-003 / AD-20-18 (T2814), que **sigue vigente en 024** salvo para las pestañas superiores. La spec 020 y su contrato no se tocan. Implementación inicial `96b1fd3` (`reloadAtTop`) ajustada por `fd2a942`..`aabb244`; supera a `a5dfa10` (HUM-7) y `14e26a3` solo en la barra superior. Sin riesgo de seguridad ni de contrato.
