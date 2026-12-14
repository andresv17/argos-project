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
Rubros y fórmulas propuestas (por usuario y mes, al 100 % de cada tope): **escenas** = tope mensual de escenas × costo unitario por escena (tarifa de escena y región vigentes); **Asistente IA del dueño** = cupo mensual (`ai.owner.monthly_quota`) × (tokens de entrada medios × tarifa de entrada + `ai.max_output_tokens` × tarifa de salida) / 1 000 000; **Asistente del veterinario** = igual con `ai.vet.daily_quota` × 30 (o su tope mensual si existe); **correos** = topes de correo del usuario × `email.cost_micro_usd_per_email`. **Por confirmar en T4150**: nombres exactos de los topes de escenas y de correos y si «tokens de entrada medios» ya existe como parámetro o debe fijarse como constante documentada. Las tarifas se guardan en micro-USD y se muestran en USD (INV-024-007). El «tope de usuarios existentes» = costo por usuario × número de cuentas activas leídas de `/admin`.

## R-NAV24 — Logo y notificaciones (#178)
- **R-NAV24-01 (T4090)**: tabla de layouts y si el logo es un enlace (por llenar).
- **R-NAV24-02 (T4093)**: matriz de tipos de notificación. Punto de partida del Issue: `QR_CONTACT_LEFT` → pestaña QR → «Contactos del QR». Columnas: portal (web/admin), tipo, ¿informativa?, destino (pestaña, sección, subpestaña), ancla, estado. Por llenar con el catálogo de `notification-center-logic.ts` y el de `/admin`.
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

**Diseño A (recomendado)**: una clave maestra nueva `argos-master-key` (32 bytes aleatorios) y, para cada propósito, `clave = HKDF-SHA256(ikm = master, salt = constante del servicio, info = "argos/<propósito>/v<versión>", L = 32)`. Con `info` distinto por propósito las claves derivadas son computacionalmente independientes: conocer una no revela otra ni la maestra. **Qué se pierde**: el compromiso de la clave maestra expone todos los propósitos derivables a la vez (hoy el compromiso es por secreto). **Mitigaciones**: acceso a la maestra solo para la cuenta de servicio de Cloud Run, versión de la maestra en el `info`, rotación documentada y `*_PREV` durante la ventana de vida de cada hash.
**Diseño B (descartado como recomendación)**: un solo secreto JSON agrupado con todos los valores. Reduce el número de secretos pero no la separación (el servicio ya lee todos) y cualquier cambio versiona todo el JSON.
**Costo (a verificar en la página de precios vigente)**: Secret Manager cobra por versión activa y por accesos, con un nivel gratuito de 6 versiones activas y 10 000 accesos al mes. Con 15 secretos activos hay ≈ 9 versiones facturables; con el diseño A quedarían 7 + 1 = 8 secretos (≈ 2 facturables). El ahorro estimado es de **centavos de dólar al mes**; el valor real de la consolidación es **operativo** (menos secretos que rotar, auditar y montar en Cloud Run), no económico. `/mifune` debe pesar esto en T3902.
**Riesgos de migración**: (1) los hashes ya guardados (IP, teléfono, invitaciones, supresión, baja) se verifican con la clave **actual**; la derivada no los valida. Transición: durante la ventana de vida de cada dato se prueba la derivada y luego la vieja como `*_PREV` (el patrón de rotación existente `*_PREV`/`*_PREV_VERSION`). (2) `invite-email-enc-key` cifra con AES-GCM y versión de clave: los textos cifrados viejos se descifran con la versión vieja hasta su purga. (3) `DEUDA-023-AUDIT-HMAC` (el hash de baja guardado sin clave) se corrige en un PR aparte y no se mezcla aquí.
**Noveno propósito (enmienda)**: `registration-ticket` (ticket de registro, T3952) no corresponde a ningún secreto de Terraform: hoy firma con `auditHmacSecret` (interino) y con T4173 se deriva del maestro. Al migrar se verifica con la derivada y luego con la clave legada durante los 14 días de vigencia de la cookie, y después se retira. Origen: MEDIA-1 del acta `claude/acta-trinity-hkdf-024-2026-12-14.md`.
**Secretos nuevos necesarios**: **uno** (`argos-master-key`). Cualquier HMAC futuro se deriva de él y no añade secretos (`email-blocklist` se retiró con D24-04 = A). La estadística (#181) y el costo (#182) no necesitan secretos.
**Orden** (decisión de Neo, D24-14 = A, implementada en 024): diseño (T4170) → `/trinity` (T4171) → orden de Neo (T4172) → código y migración gradual (T4173..T4174) → pruebas (T4176) → Terraform solo con orden de Neo (T4175; no retira los secretos legados, que permanecen hasta la purga más larga).
**Reglas fijadas** (dictamen `/trinity` T24-03, T24-12, T24-13, T24-14): maestra de 32 bytes aleatorios decodificados (base64url); `info = argos|v1|<propósito>|k<N>` con **enum cerrado de 9 propósitos** (los 8 derivables más `registration-ticket`, [ENMIENDA-TRINITY-HKDF-024]; no reutiliza `audit`) y `info` distintos; la versión de la maestra no va en `info`; datos etiquetados `(versión de maestra, versión de propósito)`; búsquedas por hash con `IN (h_nueva, h_prev)`; falla cerrada en producción sin caer a secretos legados; maestra constante de desarrollo con prueba de que ninguna clave de producción coincide.
