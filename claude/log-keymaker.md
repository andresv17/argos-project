# Bitácora Incremental — The Keymaker (`/keymaker` — Desarrollador SDD)

> **Regla Write-Ahead Log:** Cada vez que `/keymaker` edite archivos, ejecute compuertas o realice un commit local en la rama de trabajo, debe añadir una entrada fechada al final de este archivo antes de responder en el chat.
> **Regla de Modelo:** Corre en `sonnet` por defecto. Solo usa `/model opus` bajo demanda en turnos quirúrgicos de algoritmos complejos.


> Rotada el 2026-12-13 (cierre 023). Entradas completas en claude/archivo/log-keymaker-hasta-023-2026-12-13.md. Esta bitácora conserva las últimas 200 líneas.

- Hallazgos: almacén y URL firmada existen; saneo EXIF/GPS por lista blanca sin dependencia (falta recompresión en servidor: solo en cliente, B-1); clave y tabla propias necesarias (M-1); espacio público `/api/care-links` solo JSON de 4 KiB, el multipart del contrato exige excepción (B-4); no hay cuota diaria de fotos (tabla de contador propuesta, B-7); retención de cuenta sin enlace sin regla (B-9).
- Decisiones para Neo: D-I-01 (librería, recomendado NO), D-I-02, D-I-03, D-I-04 y las 7 de Sati. Sin [x], sin firmas, sin push.

## 2026-12-11 — Tres ajustes UX ordenados por Neo (feature 023, Bloque H)
- `dd547e4` texto introductorio del carné retirado (`PET_CARD_UI.intro` y su `<p>`); `ccb777b` edición: `PetForm` recibe `photoSlot` (AvatarEditor) en la celda izquierda de «Foto de perfil», junto a «URL del avatar»; `0b8da9b` pestaña «Carné» (`?tab=carne`) tras «QR»: `PetSection 'card'`, flag `showCard`, `PET_TABS`, `cardSlot` retirado del hero (una sola instancia), visibilidad intacta (QR-1, qrCardOff); prueba nueva t3692 y t3674 ajustada.
- Gates etapa 1: tsc 0; 95 suites relacionadas (1474 pruebas): 4 fallos PREEXISTENTES ajenos (t2618 por pet-card-render/view; t3014 tope PetCardDownload 8, NotificationEmailPreferences 9, UnsubscribePage 1); oráculos 1237 CUMPLE; trazabilidad 023 CUMPLE. Sin push, sin [x], archivos de Neo intactos.

## 2026-12-11 — Deuda Bloque H: t2618 y t3014 en verde
- t2618: `cardCaps` (única conversión a mayúsculas del PNG, en pet-card-view.ts) usada por render y por la inicial; excepciones acotadas y documentadas en la suite (paleta hex del canvas solo en pet-card-render.ts; línea de `cardCaps`). PNG idéntico.
- t3014: PetCardDownload, NotificationEmailPreferences y UnsubscribePage migran a `StatusBubble` (mensajes) o `aria-live="polite"` (estados/cargas); 0 estilos manuales. Cambia la apariencia de esos mensajes a la burbuja del catálogo.
- Gates etapa 1: tsc 0; 10 suites dirigidas verdes (t2618 12, t3014 4, carné, t3692, t3754, t3764); oráculos y trazabilidad 023 CUMPLE. Sin push ni [x].

## 2026-12-11 — Bloque I, T3693 (foto opcional del cuidador, [GH:#112]; base `cc18f6d`)
- Migraciones confirmadas libres y creadas: PG `0074_care_action_photos_023.sql` / SQLite `0078_care_action_photos_023.sql` (`care_action_photos`: 1 foto por accion UNIQUE, `care_access_ref`, `hard_purge_at`, FK CASCADE a accion/mascota/cuenta/enlace; `care_action_photo_daily`: contador por ambito y dia de Bogota). Paridad PG/SQLite verde.
- Dominio puro `care-action-photo.ts` (saneo B1 sin recomprimir, regla de fin B2, ventana B4), clave `care/<petId>/photo/<objectId>` (media-keys, guardas, conciliacion `care/`), puerto + repos memoria/SQLite/PG, lector multipart acotado `care-photo-multipart.ts` (3 campos, extras = 400), constantes en `feature-023-limits.ts` (cuota 10, 90 d, 16 KiB). Sin libreria de imagenes nueva.
- Tests de paridad/esquema actualizados (schema-parity, sqlite-repositories, postgres-pool, t831, media-keys-escena-006).

## 2026-12-11 — Bloque I, T3694 (endpoints y cuota)
- `care-action-photo-use-cases.ts` (adjuntar por cuenta y por enlace, URL firmada 300 s, listado de metadatos), rutas `PUT/GET /api/care-actions/{id}/photo` y `GET /api/pets/{id}/care-photos` (`care-photo.routes.ts`, no-store) y `POST /api/care-links/photo` (multipart, bodyLimit 2 MiB + 16 KiB solo ahi; orden: X-Argos-Request, IP, disponibilidad, tipo 415, lectura 413, multipart 400, token 404, limite por token, cuota, accion/ventana, 409, saneo). Cuota 10/dia (Bogota) por `user:`/`link:`; 409/413/415 no consumen. 413 -> ERR-FOT23-TOO-LARGE tambien por limite de lectura.
- INTERRUPTOR: `deps.carePhotoEnabled` (`ARGOS_CARE_PHOTO_ENABLED`, solo `true` exacto, APAGADO por defecto); apagado = 404 uniforme en los 4 endpoints. La UI tendra su propia constante apagada. No se toco privacy-content.ts ni contracts/generated.

## 2026-12-11 — Bloque I, T3695 (purga y recalculo)
- `care-action-photo-maintenance.ts` (`purgeCareActionPhotos`: lotes con lock_timeout, fila + clave a `media_deletion_queue` en la misma transaccion y borrado inmediato del objeto; contadores de > 2 dias), enganchado a la mantenimiento diario; conciliacion del prefijo `care/` (objeto sin fila = huerfano a los 15 min).
- Recalculo de `purgeAfter` al revocar: `recordRevoked` (todas las rutas de revocacion de enlaces), `RemoveCaregiverAccessUseCase` y `care_until` nuevo del acceso de cuenta. Limite conocido: la perdida implicita del rol CAREGIVER en el hogar (sin borrar la fila de acceso) no recalcula; rige `care_until`/90 d.

## 2026-12-11 — Bloque I, T3696 (UI opcional) y T3697 (suites dirigidas)
- T3696: `care-photo-view.ts` (textos, `CARE_PHOTO_UI_ENABLED = false`, retenciones PENDIENTE DE APROBACION DE NEO), `care-photo-reduce.ts` (el cliente reduce a <= 2 MiB reutilizando `exportFullImage`), `CarePhoto.tsx` (selector con camara directa y galeria, panel Reintentar/Marcar sin foto/Cancelar, miniatura de 80 px del dueno con `ImageLightbox`), clientes en `care-api.ts` (`CarePhotoApi`) y `care-link-public-api.ts` (`attachPhoto` multipart, token en el cuerpo). Integrado en `CareOccurrences` (ficha y Tipi), `CareLinkPage`/`CareLinkPublic` y `RoutineHistoryBlock`; sin cliente de fotos no se pinta nada y el flujo de siempre no cambia.
- T3697: suites `care-action-photo-023` (dominio, clave, multipart), `care-action-photo-memoria-023`, `t3694-foto-cuidador-023.api` (SQLite: cuenta, enlace, cuota, 409/413/415, revocacion, 90 dias, conciliacion, interruptor), `t3696-foto-cuidador-ui-023` (UI, clientes, reduccion). Gates etapa 1: tsc 0; 18 archivos 322 verdes; oraculos 0 debiles; trazabilidad 023 CUMPLE. Preexistente ajeno: `ui-invitation-logs.security` (2 pruebas) por `pet-card-render.ts` (Bloque H).
- Sin push, sin [x], sin tocar contracts, generated, firmas, `privacy-content.ts` ni el WIP de Neo.

## 2026-12-11 — Bloque I, lote de correcciones (/rama T3699, /trinity T3698, /oracle T3693-T3697)
- Definicion vigente aplicada: «acceso de cuidador» = acceso EFECTIVO (CAREGIVER ACTIVE con la mascota asignada, BASIC_LOG o mas, sin `care_until` vencido); termina en el primer instante en que deja de cumplirse.
- ALTA-1 `c61a5c8`: la baja de cuenta usa `recordRevoked` (traza + `capPurgeForLink` con `revokedAt = now` + avisos). ALTA-2 `4465514`: `care-photo-access-loss.ts` (recalculo con el acceso efectivo POSTERIOR a la mutacion) en salida/expulsion, cambio de rol, desasignacion, transferencia con poda, salida de co-propiedad y fin de co-propiedad por disputa, y baja a VIEW_ONLY; el test de t3694 sobre VIEW_ONLY cambia (el titular tambien deja de ver la foto: vence en ese instante).
- MEDIA-1 `0fc094e`: `enqueueObjectsOfPet` (PG/SQLite/memoria) incluye `care_action_photos.object_key`; puerto `listObjectKeysByUser` para la baja de cuenta cuidadora. B-3 `f322a5a`: `bumpDay(scope, day, limit)` atomico (UPSERT con `WHERE uploaded < limit`) en vez de candado de usuario (evita orden de candados pet/usuario). B-4 + BAJA-2 `c7224e5`: 403, 429 IP, 429 token y chunked real en `/api/care-links/photo`.
- NO tocado por orden de Neo: MEDIA-2, ALTA-3/textos de retencion, BAJA-1 oracle, contratos, generated, WIP de Neo. Interruptores siguen apagados. Gates etapa 1 verdes (tsc 0; 250 pruebas en 14 archivos dirigidos; oraculos 0 debiles; trazabilidad 023 CUMPLE). Sin push, sin [x].

## 2026-12-11 — Bloque I, cierre (ordenes firmadas de Neo; H-ORC-FOT-01 de /oracle T3700)
- MEDIA-2 `64648b5`: `purgePhotoOfRevertedAction` (care-photo-access-loss.ts) en `RevertCareLogEntryUseCase` y `RevertViaCareLinkUseCase`: en la misma transaccion borra la fila y encola la clave `DELETE`; el objeto se borra tras el commit con `purgeObjects`. Prueba `care-photo-deshacer-023` (3).
- Textos `5c9bb3d`: retirados `_PENDING` y la leyenda PENDIENTE (cuenta, titular, aviso del dueno); constantes renombradas; t3696 ajustada. Texto del dueno queda con «si se revoca su acceso» (la vista no tiene el nombre del cuidador; el doc de /rama lo daba como sugerencia). Variante de enlace sin cambios.
- H-ORC-FOT-01 `5108443`: `listCaregiverPetsOfHousehold` (antes de borrar) + `capCaregiverPetPairs` (despues) en `DeleteHouseholdUseCase` y `eraseAccountInTransaction`. Prueba `care-photo-baja-hogar-023` (3). En la baja de cuenta la guarda impide cuidadores activos en un hogar en cascada: gancho defensivo.
- Gates etapa 1: tsc 0; 16 archivos, 281 verdes (1 omitido); oraculos 0 debiles; trazabilidad 023 CUMPLE. Sin push, sin [x]; flags apagados; privacy-content, contracts, generated y WIP de Neo intactos.

## 2026-12-11 — T3710 (Bloque J, [GH:#113]) diagnóstico de la página pública de Novedades (solo lectura)
- Sección «T3710 diagnóstico de la página pública de Novedades» en `specs/023-.../research.md`: no existe fuente ni módulo de versiones (propuesta `content/novedades.json` + `COPY content content` en el Dockerfile); fallback SPA sirve `/novedades`; hallazgo: `/novedades/1.4.0` da 404 por el punto del último segmento (static-assets.ts y Vite), alternativas `/novedades/v1-4-0` o fragmento.
- Indicador: primera escritura de `localStorage` en la SPA (sin precedente; pedir revisión de `/rama`); brechas del aviso por correo B-1..B-3 (versión no validada contra el JSON, titular manual, sin UI en `/admin`); ocho decisiones para Neo (el sobre de `/sati` no está en disco).
- Sin src/tests/contratos/tasks, sin [x], sin firmas, sin push.

## 2026-12-11 — Bloque J, T3712..T3715 (página pública de Novedades, [GH:#113]) + B-1..B-3
- T3712 `efec0ee`: `content/novedades.json` (solo 1.3.0, 2026-12-09, texto para dueños MARCADO PARA REVISIÓN DE NEO), `src/domain/novedades/{novedades,novedades-content}.ts` (slug `v1-4-0`, fecha con mes en letras, tope 10, regla MINOR/MAYOR), `COPY content content` en el Dockerfile y prueba de alineación con `package.json` (EDGE-023-012; rojará al bump si falta la entrada 1.4.0).
- T3713 `6761b6d`: `/novedades` y `/novedades/:slug` dentro de `PortalLayout` junto a `/acerca-de` y en `PORTAL_PATHS`; vistas lista (última resaltada), versión, vacío y «No encontramos esa versión»; sin formulario ni fetch. T3714 `508369c`: enlace «Novedades» en `LegalFooter` (nav propio; el pie sigue puro) con indicador punto + «Nuevo» solo MINOR/MAYOR; `localStorage` `tipi.novedades.visto` solo la versión, módulo `novedades-seen.ts`, escrito solo al abrir la página.
- B-1..B-3 `930fdb0`: `deps.novedadesCatalog` (inyectado desde `server.ts` con el JSON): versión inexistente = 422 de esquema, titular tomado del JSON; bloque mínimo `NovedadesNoticeBlock` en /admin → Parámetros → Correo de Tipi (solo SUPER_ADMIN). Contrato `admin-novedades-notice` 0.1.0 no tocado. T3715: suites `tests/unit/novedades/*`, `t3715-aviso-novedades-ui-023`, `t3715-aviso-novedades-catalogo-023.api`.
- Gates etapa 1: tsc 0; vitest dirigido verde; oráculos 0 débiles; trazabilidad 023 CUMPLE. Sin push, sin [x], sin bump, sin tocar contracts/generated/privacy-content ni el WIP de Neo.

## 2026-12-11 — Bloque J, lote de limpieza (T3716 mifune B-1..B-9, H-ORC-NOV-04 de oracle)
- Aplicado: B-1 (NOVEDADES_HEADLINE_MAX borrada; t3712 usa NEWS_HEADLINE_MAX), B-2 (NovedadesRoute.tsx borrado, `NovedadesPage` elige por `useSession`, t3713 reescrito), B-3 (PAGE_MAX y FOOTER_CLASS ya no se exportan), B-4 (un try por funcion en novedades-seen.ts), B-5 (`formatCivilDateLong`), B-6 (`NoticeResult` = tipo generado v46), B-7 (`novedadesCatalog` obligatorio, `| null` explicito en 5 composiciones de prueba; produccion pasa NOVEDADES), B-8 (children en `EmailParametersCard`, gate `canSeeAdministrators(self)`), B-9 (`<div>` en lugar de `<nav>`; el pin de t3714 se invierte; t1831 y version-unica intactos), H-ORC-NOV-04 (copy de baja: «Abres el enlace y confirmas con «Confirmar baja».»).
- No aplicado por orden: B-10, B-11, M-1, B-12, H-ORC-NOV-01/-02, contenido 1.3.0. Gates etapa 1 verdes (tsc 0; 23 archivos, 219 pruebas; oraculos 0 debiles; trazabilidad 023 CUMPLE). Sin push, sin [x].

## 2026-12-11 — Bloque J, ajuste de cierre (ordenes firmadas de Neo)
- H-ORC-NOV-01: `content/novedades.json` 1.3.0 reformulado: titular y resumen sin prometer asistente ni sugerencias (nacen apagados); esos dos puntos pasan a la seccion «Próximamente» en tono condicional («Cuando esté activo/disponible…»); retirado «las leemos y las ordenamos». t3712 sin cambios (forma, jerga, alineacion en verde).
- B-10: quitado `SubscribeBlock` y `NOVEDADES_TEXT.subscribe*`/`unsubscribe` de `NovedadesPage`; prop `authenticated` de `NovedadesView` eliminada; t3713 ahora afirma que no hay bloque ni enlaces de suscripcion. El alta sigue solo en Mi cuenta → Preferencias y registro.
- tasks.md: commit de los [x] ya marcados por Neo (sin marcar nada). Gates etapa 1 verdes (tsc 0; 6 archivos, 61 pruebas; oraculos 0 debiles; trazabilidad 023 CUMPLE). Sin push.

## 2026-12-11 — Bloque K, T3730..T3733 (caché de sesión de «Deja tu sugerencia», [sin GH])
- T3730 `c01a269`: diagnóstico en research.md (4 lecturas por visita en 2 viajes, spinner hasta `config`, el componente SÍ se desmonta al cambiar de pestaña, `swr-cache` no lo usaba Sugerencias y un 404 de `SuggestionsApiError` no evicta). Sin medir en navegador.
- T3731 `2858b0b`: `suggestions-cache.ts` (snapshot, `loadSuggestionsScreen`, `refreshMine`, `discardSuggestionsCache` = `invalidate(userId)`, 404 descarta lo del usuario). T3732 `62dcfbc`: `SuggestionsScreen` pinta el snapshot en el primer render, refresca en segundo plano, un fallo no vacía lo pintado, descarta tras enviar/aceptar/borrar/apagada.
- T3733: `t3733-cache-sugerencias-023.spec.ts` (17). Gates etapa 1: tsc 0; 6 archivos dirigidos 95 verdes + 2 fallos PREEXISTENTES de ui-invitation-logs.security (pet-card-render.ts, confirmado sin mis cambios); oráculos 0 débiles; trazabilidad 023 CUMPLE. Sin push, sin [x].

## 2026-12-11 — Lote de cierre 023 (H-CONS-01 + trazabilidad estricta)
- A (`4ed13e5`): la UI no tenía copia de «quién la ve» (solo retención); se añade `CARE_PHOTO_VISIBILITY` = «La ven el titular o co-propietario de la mascota y quien la subió.» junto al aviso del selector (Modo Cuidador, ficha) y de la miniatura del dueño; t3696 la afirma. Sin cambio de lógica.
- B: `SDD_STRICT_EVIDENCE=1 --feature 023` pasa de FALLA (50/205 trazados, 155 FAIL) a CUMPLE (201/201). Exclusión acotada a 023 (NFR-023-001..004, procesos [GOV]/[HUM]) en `EXCLUDED_BY_DECISION`. El resto: `@implements` en src/ (comentarios) e ID en el título de `it` en tests/ (sin cambio funcional). Débiles: REQ-INV23-030 (solo ancla de la clave HMAC y prueba de IaC; resto es [HUM]/terraform), SC-023-006/007/008 (anclas de escenario).
- Gates etapa 1: tsc 0; 58 archivos de prueba tocados, 565 verdes; oráculos 0 débiles; trazabilidad 023 CUMPLE (estricta y no estricta). Sin push, sin [x], sin tocar WIP de Neo.

## 2026-12-11 — Porte de la alternativa B (aprobada por Neo) a /novedades y al carné (UI + PNG)
- `NovedadesPage.tsx`: quitado `lead` («Lo nuevo que hicimos… Sin tecnicismos.») y su render; hero `bg-hero-gradient` con h1 blanco, tarjetas `rounded-panel border-hairline p-card shadow-glass`, última versión con `ring-2 ring-lime` + pastilla `bg-lime text-forest`, botones primario (midnight, hover forest) y secundario (border-primary); fondo público `bg-slate-50`.
- `PetCardDownload.tsx`: tarjeta panel/hairline, título `font-display`, interruptores en bloque slate-50, «Ver a tamaño completo» como `<Button variant="secondary">`. `pet-card-render.ts`: `drawPetCard` según theme 'b' (degradado midnight→forest, pastilla lime/blanca en memoria, tarjetas blancas hairline sobre slate-50, QR midnight). Lógica de negocio, flags y modelo intactos.
- Tests relacionados ajustados (geometría/colores/mock de canvas en t3674-render; `ring-2 ring-lime` en t3713). Gates etapa 1 verdes (ver commit). Sin push, sin [x], sin bump, sin tocar WIP de Neo.

## 2026-12-11 — Anillos terracota a lima (orden de Neo)
- Inventario grep ring-terracota en src: 166 apariciones; 164 son focus-visible:/focus-within: y 2 son [&_a:focus-visible]: (AboutPage, AboutPanel LINK_RING). Todas de foco de teclado (WCAG 1.4.11).
- Decorativas con ring-terracota: 0. Las decorativas ya son lima (NovedadesPage:143 ring-2 ring-lime, PetCards:151 ring-lime/50).
- Sin cambios de codigo, sin commit, sin gates (nada que validar). Pendiente decision de Morpheus/Neo.

## 2026-12-11 — Keymaker: chat del asistente, paleta A (orden de Neo)
- Commit 8365581: AssistantChat.tsx (140,144,284) y SharedAssistant.tsx (47,56,61,62) solo clases de color.
- Sin pins de test afectados. Gates etapa 1 CUMPLE (tsc, 8 specs 84 tests, oracles, trazabilidad 023 estricta).
- Boton Enviar: usa Button compartido (hover forest), no se toco; ver reporte.

## 2026-12-12 — Foto sin purga (care-action-photo 0.2.0) + correo cifrado (email-invitations 0.2.0), órdenes de Neo vía Morpheus
- Commit A `3ea27b9`: retirados job de purga, purgeAfter, hard_purge_at, capPurge* y listDue/listObjectKeysByUser; migración PG 0075 / SQLite 0079 (DROP hard_purge_at; FK de autoría a SET NULL; CHECK de autoría relajado, tabla reconstruida en SQLite). Lectura y listado solo OWNER/CO_OWNER (404 uniforme al resto, también a quien subió). Se conserva solo la purga por deshacer la acción (MEDIA-2) y la cascada de la mascota. UI: fuera aviso de retención (T3696); visibilidad «La ven el titular y los co-propietarios de la mascota.» (texto propuesto, pendiente de Neo). `care-photo-access-loss.ts` pasa a `care-photo-revert.ts`.
- Commit B `62f19db`: migración PG 0076 / SQLite 0080 (email_ciphertext, email_key_version, CHECK de ciclo de vida); cifrador AES-256-GCM (dominio puro `email-cipher.ts`, adaptador, config `invite-email-enc-config.ts`, puerto `inviteEmailCipher` en deps); M-1 (expireDue en mantenimiento), M-2 (NULL en la misma sentencia en memoria/SQLite/PG), M-3 (método dedicado, COLUMNS sin la columna); lista `{id,email,status,expiresAt}` con no-store; fallo cerrado; redactor del logger; resend re-cifra y cura filas sin ciphertext; UI de pendientes muestra el correo. Clave local solo en .env (ignorado).
- Gates etapa 1: tsc 0; vitest dirigido verde salvo 4 fallos PREEXISTENTES ajenos (ui-invitation-logs.security x2 por pet-card-render.ts/email-lists-api.ts; t2536 x2 por email-lists.routes.ts y /care-links/photo apagado en la prueba); oráculos 0 débiles; trazabilidad 023 estricta CUMPLE. Sin push, sin [x], sin bump, sin tocar WIP de Neo ni contratos.
- Pendiente fuera de mi alcance: secreto `argos-invite-email-enc-key` (Secret Manager), IAM, inyección en deploy-argos.yml y terraform (/link); sin ello la app NO arranca en producción.
- 2026-12-12 Keymaker: PASO 0 versionar contratos 0.2.0 + README en worktree argos-wt-023 (orden Morpheus/Neo).

## 2026-12-12 — Paso 1 ítem 1 (worktree argos-wt-023): pet-card-render sin fetch/setTimeout
- pet-card-render.ts usa browserScheduler.after (temporizadores) y fetchImageBlob de media-api.ts (E/S, lista blanca); fetchImageBlob gana parámetro opcional signal.
- Specs arquitectura/session-client/ui-invitation-logs/t3674/t2618 en verde. Residuo: presentation-architecture test imports de domain/novedades (NovedadesPage etc.) -> decisión, se reporta.
- tsc: 1 error preexistente PetsPage scrollSignal (depende de WIP de Neo en FinderContactsPanel, no presente en worktree).

## 2026-12-12 — Paso 1 ítem 2a: email-cipher fuera del dominio
- git mv src/domain/invitations/email-cipher.ts -> src/infrastructure/adapters/invite-email-cipher.ts (usa node:crypto; el puerto InviteEmailCipherPort ya existía en application). Sin cambio de comportamiento ni de contrato; imports y t3790 unit actualizados.
- Pendiente BLOCKED 2b: domain/novedades/novedades-content.ts importa JSON fuera de src y presentación (web/admin) importa domain/novedades/*: requiere decisión de arquitectura (enmienda de allow-lists). Se reporta a Morpheus.

## 2026-12-12 — Paso 1 ítems 3 y 4 (tests desactualizados, el código es la intención)
- audit-secret.security.spec: en production ahora son obligatorios ARGOS_INVITE_EMAIL_ENC_KEY (3bcf6c5) + HMAC invite/unsubscribe/suppression (fail-closed por diseño); el test de arranque válido los aporta (valores distintos). 19/19 con build-server.
- build-server.spec: stderr admite solo líneas `[email] ` (avisos de diseño: correo desconectado / sin ENC_KEY); cualquier otra línea sigue fallando.
- Suites terraform/deploy (30 archivos con terraform/ o deploy-argos) pasan en verde en 3bcf6c5+: no requerían cambios.

## 2026-12-12 — Paso 1 ítem 5
- postgres-repositories-part3: RepositorySet real tiene 8 repos nuevos de 023 (careActionPhotos, emailInvitations/Subscriptions/Suppressions/Verifications, finderContacts, notificationEmail, passwordResets); expectativa 54->62 claves. 21/21.
- t1407: excepción de lime para el canvas de pet-card-render (misma que t2618 REQ-VIS19-002). Quedan 3 fallos de t1407 que son código UI (no test): NovedadesPage:100 marker:text-terracota; NotificationEmailPreferences:127,159 bg-primary+text-white (círculo ✓, no botón); PasswordResetPage:162 botón primario text-white. Decisión de diseño -> se reporta (no se toca).
- Persistencia: 21 archivos postgres-/sqlite-/backup-/schema-parity/platform-parameter/notifications-migrations + 7 de 023 pasan; las "5 suites de conteo/orden de parámetros" NO identificadas sin correr la suite completa.

## 2026-12-12 — Paso 2 (cobertura de ramas) módulos 1 y 2
- t3801 (disputa por ausencia): cooldown 90 d y 7 variantes que lo desactivan, tope 3 disputas, parámetro de plataforma, entrada no objeto, NFC, carreras (STALE/404). absence-dispute-use-cases.ts ramas 44/60 (73.3%) -> 63/65 (96.9%) con absence-dispute-012+absence-param-015+co-ownership-012.security.
- t3802 (foto del cuidador): flujo por enlace completo, titularidad/ventana de cuenta, fallos de storage put/createReadUrl, colisión única (23505/SQLITE_CONSTRAINT), bumpDay=false, validación entryIds. care-action-photo-use-cases.ts 79/93 (84.9%) -> 113/114 (99.1%) con las 6 suites 023 previas + t3694.

## 2026-12-12 — Paso 2 módulo 3: notification-email-dispatch
- cov23-ramas-despachador-correo.spec.ts: compuertas (tema, cuenta, verificado, modo ALL, enlace de cuidado, supresión, baja/requireUnsubscribe), dedupe (clave y ventana día civil Bogotá), fallo proveedor, microtarea sin emitAfterResponse, decorador UoW.
- Ramas 81/94 (86.2%) -> 107/109 (98.2%) con t3753/t3761/t3767/t3752/t3772/t3810/t3755 + nueva.

## 2026-12-12 — Paso 2 módulo 4: email-verification-use-cases
- cov23-ramas-verificacion-correo.spec.ts: parámetros (ttl 1..168/defecto), emisión condicionada, token anterior consumido, entrega diferida (pausa/supresión/fallos/microtarea), verify (forma, vencido, usado, correo cambiado, cuenta ausente), resend sin enumeración, approvalBlockedByVerification.
- Ramas 55/67 (82.1%) -> 97/98 (99.0%) con t3810/t3761/t3752/t3801-correo-unico/t3772 + nueva.

## 2026-12-12 — Paso 2 módulo 5: email-invitation-use-cases
- cov23-ramas-invitaciones-correo.spec.ts (13 tests): validación de cuerpo, pausa/topes/IP, neutralidad (cuenta existente), sin cifrador, entrega diferida, lista con rotación/ilegible/rewrap fallido, reenvío (404 uniforme, cooldown, tope 5, tope activas, sin cifrador), revocación, validate token, issueForIntegration.
- Ramas 128/145 (88.3%) -> 164/164 (100%) con 20 suites 023 previas + nueva.

- 2026-12-13 [keymaker] Lote Neo en worktree 023: ITEM A enmienda listas blancas novedades (layer-dependencies + presentation-architecture), pares exactos; 2 specs verdes.

- 2026-12-13 [keymaker] ITEM B1 cherry-pick 9abd3fd (build-server.mjs).

- 2026-12-13 [keymaker] B1 commit 73cadb6 build-server; B2 ERROR_CATALOG dedupe parcial (api.ts, error-translator.ts) sin App/vite.

- 2026-12-13 [keymaker] B3 commit 4e8a568 (sin static-assets); B4 exports muertos neto sin 3 views admin (quedan suggestions/vet-parameters-view, a reportar).

- 2026-12-13 [keymaker] ITEM C: bg-slate-500 -> slate-600 en estado bloqueado (2 lineas) NotificationEmailPreferences.

- 2026-12-13 [keymaker] LOTE Neo ítem 1 (BUG): aprobar solicitud en /admin->Solicitudes refresca «Últimos aceptados».
  RegistrationsPanel.onApproved -> SolicitudesSection (AdminPortal) incrementa refreshKey -> AcceptedHistory recarga. Sin DOM en repo: test de cableado + render.
  Spec nuevo lote-13dic-item1-historial-aceptados-023.spec.ts (4) + t1250 (11) + t3580 (13) verdes; tsc limpio.

- 2026-12-13 [keymaker] LOTE Neo ítem 4 (BUG VISUAL): RegistrationsPanel y UsersPanel sin mt-6 (las demás pestañas de /admin sí) -> salto de 24 px al cambiar de pestaña. Añadido mt-6 en ambas.
  Spec lote-13dic-item4-alineacion-cabeceras-admin-023 (8) + t1250 + t3580 verdes; tsc limpio.

- 2026-12-13 [keymaker] LOTE Neo ítem 5 (UX): asterisco de requeridos -> text-danger (#b91c1c, token existente; 6,47:1 sobre blanco, 5,30:1 sobre crema #EFE8D8). 6 archivos web + t1033 actualizado.
  Opción más "vino" propuesta sin aplicar: #9f1239 (8,02:1 blanco). Spec lote-13dic-item5 (7) + 10 specs afectados verdes; tsc limpio.

- 2026-12-13 [keymaker] LOTE Neo ítem 6 (COPY): «Recuperar acceso» -> «Olvidé mi contraseña» en AuthPages.tsx, PasswordResetPage.tsx y t3740/t3803. Sin enlace a /novedades.
  Quedan menciones de «Recuperar acceso» en specs/023 (spec.md, tasks.md, openapi auth-password-reset) -> a /architect (no tocado). t3740 (6) y t3803 (5) verdes; tsc limpio.

- 2026-12-13 [keymaker] LOTE Neo ítem 8 (BUG): causa raíz = la foto SÍ se persiste (t3694 integración 19 verdes) pero el dueño solo la veía en RoutineHistoryBlock (rutinas cerradas); la tarjeta «Hecho» de la rutina activa (OccurrenceCard) no tenía render.
  Fix: CardEntryPhoto en CareOccurrences.tsx (consulta metadatos por entryId y pinta CarePhotoThumb solo si existe); cardPhoto expone api. Cuidador NO la ve (contrato 0.2.0: solo OWNER/CO_OWNER; la nota de tasks.md dice "y quien la subió" -> discrepancia a /architect).
  Spec lote-13dic-item8-foto-tarjeta-023 (3) + t3696 (18) + memoria (5) + cov23 (13) + t3674 (15) verdes; tsc limpio.

- 2026-12-13 [keymaker] LOTE Neo ítem 9 (BUG): aviso «Reintentar foto» del carné solo ante fallo real de foto existente. loadPetCardPhoto: 404 => 'none' (antes 'failed'); photoFailureVisible exige avatarVersion != null.
  Causa exacta no reproducible solo por lectura (el código ya daba 'none' sin avatarVersion); se cubren las dos vías: version obsoleta/404 y guardia en el componente. t3674-render ajustado (404 => none, 503 => failed).
  Spec lote-13dic-item9 (3) + t3674-render (15) + t3674-ficha (11) + t3692 (7) verdes; tsc limpio.

- 2026-12-13 [keymaker] LOTE Neo: verify-oracles marcó toBeDefined débil en spec ítem 4; sustituido por toContain(marker). Ítem 7 BLOQUEADO (MEDIA-2 /trinity aceptado por Neo + REQ-AUT23-010/INV-023-004 "apagado no escribe nada"; requiere /architect y contrato).

- 2026-12-13 [keymaker] LOTE Neo (ítems 2, 3, 7): verificados en disco los 3 contratos en APPROVED (account-email-verification 0.1.0, auth-password-reset 0.1.1, admin-users 0.1.3).
  scripts/compile-contracts.sh: FILES23/REPLACES23 pasan a admin-users 0.1.3 (reemplaza 0.1.2) y suman account-email-verification 0.1.0; el guardia de errores admite 4xx genéricos de /account/email/verification (401/403 sin código, como /admin/**).
  Regenerado solo src/generated/v46/api/openapi-types.ts (ruta nueva, deletionReason, TEST_ACCOUNT); auth-password-reset 0.1.1 solo cambia texto (sin impacto en código).

- 2026-12-13 [keymaker] FRENTE B (migración conjunta aprobada por Neo): PG 0077 y SQLite 0081 user_existence_trace_reserva_motivo_023 (última previa: 0076 / 0080, verificado en disco). Añaden reserved_until (relleno removed_at + 30 días) y deletion_reason (enum cerrado, NULL en SELF_PORTAL/históricos); el único de username_key pasa a parcial sobre filas vivas + índice de reserva.
  Dominio: RESERVATION_DAYS=30, reservedUntilOf, TEST_ACCOUNT en DEACTIVATION_REASONS. Puerto: isUsernameReserved(key, now) con reserved_until > now; recordDeletion con reason y reservedUntil. Repos sqlite/postgres/memory con ON CONFLICT (username_key) WHERE removed_at IS NULL.
  Specs: schema-parity (17 + 1 skip), sqlite-repositories (83), postgres-pool (9 + 1 skip), t3573 (6), nuevo t3830 reserva/historial (10, memoria y SQLite). NO probado contra PG real (migración 0077 pendiente de Neo).

- 2026-12-13 [keymaker] FRENTE C (T3832 ítem 2, T3830 ítem 3; admin-users 0.1.3 APPROVED): TEST_ACCOUNT («Usuario de prueba») en DEACTIVATION_REASONS, users-api, users-view; la baja admin persiste deletion_reason (eraseAccountInTransaction recibe deletionReason) y AdminUserSummary devuelve deletionReason (null en ACTIVE, SELF_PORTAL e históricos).
  UsersPanel: fila «Motivo de la baja» SIEMPRE en el detalle de un dado de baja (código traducido, «Sin motivo registrado» o «No aplica: eliminación voluntaria»). Historial por nombre: varias filas por username con id distinto, consultables con q/status (cubierto en t3830).
  Specs: t3578 (8), t3575 (11), t3580 (15) verdes; tipos de contrato solo vía compile-contracts (commit previo).

- 2026-12-13 [keymaker] FRENTE A T3835 (account-email-verification 0.1.0 APPROVED): POST /api/account/email/verification con sesión y CSRF (restringida = 403 ERR-ACC-FORBIDDEN, patrón de /account/*), solo sobre request.userId, cuerpo con propiedades = 422, 202 vacío uniforme con no-store.
  RequestOwnEmailVerificationUseCase: emite con email.verification_required apagada (token de un solo uso, solo hash, 24 h, envío tras la respuesta); límite por IP 10/h (InvitationIpLimiter) y enfriamiento 60 s con latestCreatedAt (lectura aditiva en puerto, sqlite, postgres y memory). password-reset-use-cases y approvalBlockedByVerification sin cambios.
  Spec nuevo t3835 (8) + t3810 (8) + cov23 verificación (11) verdes. t2536 falla por rutas ajenas (care-links/photo y email/unsubscribe), no por esta.

- 2026-12-13 [keymaker] FRENTE A T3836: componente AccountEmailVerification (vista pura + sección) en «Mi cuenta» sobre el correo local; «Sin verificar» + botón «Verificar correo» SIEMPRE (la SPA no lee la bandera), «Verificado» sin botón, sin correo local no se muestra.
  Tras pulsar llama la ruta nueva por el cliente tipado v46 (requestOwnEmailVerification en self-emails.ts) y muestra mensaje uniforme sin revelar envío; enfriamiento visible de 60 s o el Retry-After del 429 (límite por IP: mensaje de error, sin segundos).
  Spec nuevo t3836 (7) + t3803 (5) + t3811 (4) verdes; tsc limpio.
- 2026-12-13 [keymaker] AJUSTES M-1 de /oracle: texto admin «reservado 36 meses» -> «reservado 30 días» (users-view.ts deactivatedDone, UsersPanel.tsx aviso de baja); el registro mínimo sigue en 36 meses.
  Comentarios alineados a «reserva 30 días; historial/purga 36 meses» en user-existence-trace-maintenance.ts, maintenance-use-cases.ts y domain user-existence-trace.ts. Sin cambio de lógica.
- 2026-12-13 [keymaker] AJUSTE B-1 de /oracle: el 429 con espera <= 60 s ya no muestra VERIFICATION_SENT_MESSAGE; usa VERIFICATION_WAIT_MESSAGE «Espera un momento antes de volver a pedirlo.» vía cooldownNotice() (pura, exportada).
  Spec t3836 (+1 caso, 8 verdes): texto exacto, ausencia del texto de envío y de «enlace/bandeja»; >60 s sigue siendo el error del límite por IP. tsc limpio, oráculos y trazabilidad CUMPLE.
- 2026-12-13 [keymaker] t2536: PUBLIC_BY_DESIGN +4 rutas confirmadas por Neo (POST /api/care-links/photo, /api/email/unsubscribe, /api/email/unsubscribe/validate, /api/email/webhooks/:provider); claves = `METODO ruta` con `:provider` tal cual la imprime Fastify.
  El barrido estático (3) también marcaba email-lists.routes.ts: añadido a STATIC_EXEMPT_FILES (mismo archivo; rutas públicas por diseño).
  Solo t2536: 21/21 verdes.
- 2026-12-13 [keymaker] t2536 (3): revertida la exención de archivo `email-lists.routes.ts`; nueva `STATIC_EXEMPT_ROUTES` (archivo+método+ruta) con POST /api/email/unsubscribe, /unsubscribe/validate y /webhooks/:provider (RFC 8058 / HMAC / firma del proveedor). Aprobado por Neo (opción a).
  Hallazgo: el regex consumía 400 caracteres tras cada ruta y se «comía» la siguiente (validate, y PUT quedaba sin vigilar); ahora el cuerpo va en lookahead. Oráculo de sensibilidad nuevo: sin exenciones marca solo las 3 públicas; quitando `onRequest` a GET y PUT email-subscriptions las marca.
  Solo t2536: 22/22 verdes; commit 5decca7 local, sin push.
- 2026-12-13 [keymaker] Lote post-[HUM]: VerifyEmailPage lee el token en useState inicial y guarda la promesa de verifyEmail en un ref; en StrictMode se llama una sola vez y muestra «Listo. Tu correo quedó confirmado.». Test nuevo t3811b (mini-ejecutor de hooks, sin DOM): 3/3; falla 2/3 contra el código viejo.
  Revisión del patrón #token=+replaceState: PasswordResetPage (token en useState inicial; el efecto solo limpia la URL, idempotente) y UnsubscribePage /baja-correo (token en useRef inicial; el efecto solo limpia y valida, sin efecto de un solo uso) NO tienen el defecto; sin cambios.
  «Correo de Tipi»: Disclosure anidado reemplazado por sección abierta (h5 + contenido); t3715 ajustado con oráculo fuerte (sin <Disclosure, h5 con título). t3811 4/4, t3715 9/9, t3772 6/6; tsc limpio; verify-oracles CUMPLE. Hallazgo previo (no mío): t3618 falla 2/9 también en HEAD (h3 de NovedadesNoticeBlock cuenta como tarjeta).
- 2026-12-13 [keymaker] t3618: fallo preexistente (7/9) por el `h3` de «Avisar de una versión por correo» que el parser contaba como 7ª tarjeta y robaba las 6 filas de invitaciones/verificación a «Parámetros generales».
  Fix solo en el parser de `labelsByCard`: un `h3` abre tarjeta únicamente si su título está en los seis del prototipo (constante CARD_TITLES). Aserciones intactas (6 tarjetas, filas, nombres y orden).
  t3618 9/9, t3715 9/9, t3772 6/6; tsc limpio; verify-oracles CUMPLE (0 débiles).
- 2026-12-13 [keymaker] cierre local 023: bump 1.4.0 (29bcf28), hechos fijos (6aaaaf1), trazabilidad REQ-AUT23-015/EDGE-023-031/SC-023-015 (6db3072); 1.er test:gate: 25 fallos, todos pines viejos o deuda de 023.
  Correcciones por archivo: pines de conteo (5eb7e06), verificacion sin temporizador en UI y carne con browserFetch (bcaab30, e42a595), listas de migraciones SQLite 0080..0081 (3c11c54), t2406/t3263/t2538 (cupo 66, v46, /password-reset en clase 403 generico).
  t2538: sin hueco de origen/CSRF; la ruta /users/:userRef/password-reset vive en admin-governance.routes.ts:40 y responde 403 generico como /deactivate.

- 2026-12-14 [keymaker] 024 T3901: rama OWNED_024/FEAT24 en scripts/verify-traceability.sh (patrón 023; contracts opcional; evidencia informativa). `--feature 024` ya no dice «desconocida»; corre y FALLA el 1:1 spec->tasks por 5 IDs huérfanos de spec.md (EDGE-024-024, ERR-CRD24-PASSWORD-ALREADY-SET, ERR-CRD24-REAUTH-REQUIRED, ERR-CRD24-LAST-ACCESS-METHOD, ERR-EST24-RANGE-INVALID): a /architect. Commit b5f56e9.
- 2026-12-14 [keymaker] 024 Bloque A (#192): causa por lectura de código = botón `disabled={busy||token===null}` sin explicar qué falta ni avisar el vencimiento de 10 min; frase/contraseña no gobernaban el estado. Nuevo account-deletion-readiness.ts (puro) + DeleteAccountView exportada (aria-describedby, role=status, descarga con `downloading` liberado en finally, token descartado al vencer). Guardas del backend sin tocar.
  T3916: verificado en código: hogar propio con otro miembro ACTIVE => 409 OWNS-SHARED-HOUSEHOLD; mascota asignada a hogar compartido => 409 OWNS-SHARED-PETS; co-propietaria no principal => applyLeave y sigue. DISCREPANCIA a /architect: el principal con co-propietario ACTIVE en una mascota NO recibe 409, la hereda el sucesor (012 REQ-OWN12-008(c)); la decisión EDGE-024-021 dice 409. No cambié nada.
  T3913/T3917: t3913-eliminar-cuenta-habilitacion-024 (9) y t3917-autoeliminacion-copropiedad-024 (5) verdes; account-deletion (26), t1220 (21), t2371/aviso-008/t3836 (46) verdes; tsc y verify-oracles limpios.

## 2026-12-14 T3916 verificado (EDGE-024-021=B)
Codigo ya cumple B (account-use-cases.ts eraseAccountInTransaction + applyLeave). Sin cambio de produccion. Prueba nueva de sucesion en t3917 spec; gates tsc/oracles/traceability PASS. Commit 3fbc67c.

## 2026-12-14 024 T3908 + Bloque B servidor (#179) — HEAD 9823993
- T3908: `compile-contracts.sh` no conocia la 024; se agrego la rama 024 (reutiliza la fusion de catalogos 004..023, anade el catalogo 024 y compila SOLO los 5 OpenAPI APPROVED de 024 a `src/generated/v47`; en 024 los 4xx con descripcion no vacia son validos como en 023 /admin). Solo cambia `src/generated/v47/` (nuevo); api/v31..v46 intactos. Commit dfe0ffc.
- Decisiones: `users.last_active_at` es TEXT (ISO UTC, convencion del esquema; data-model decia TIMESTAMPTZ); la condicion de dia civil Bogota se resuelve con el parametro `bogotaDayStart` (sin SQL de zonas horarias); la escritura va en `AuthenticateRequestUseCase` (best-effort, solo sesiones no pasivas). `dumpSqlite` ignora `users.last_active_at` (telemetria).
- T3927/T3929/T3930/T3931/T3933/T3935/T3936: migraciones 0082/0083 (SQLite) y 0078/0079 (PG), repos PG/SQLite/memoria, historial en la misma tx del reinicio, anonimizacion en `eraseAccountInTransaction` (cubre baja admin y voluntaria), ruta `GET /api/admin/users/:userRef/quota-resets` (OPERATIONS), `lastActiveAt` en lista/detalle solo para SUPER_ADMIN y OPERATOR, purga a 36 meses en el barrido. Commit a1a9221.
- T3940: politica (frase, «medir el uso agregado», cookie del estado de la solicitud), jurisdiccion Republica de Colombia, paquete legal 0.3.0 (terms y privacy). Commit 9823993.
- NO hecho (bloqueado por T3920, /sati + Neo): T3923, T3924 (pila de cursores UI), T3926 (copy revocar), UI de historial (T3930) y columna «Ultima vez activo» (T3933), T3932 (auditado en codigo: cumple). Ver claude/evidencia-task-024-bloqueB-2026-12-14.md.

## 2026-12-14 — Remediación Bloque B 024 (actas trinity y lock)
- MEDIA-1 trinity: scope `USER_QUOTA_RESETS_READ` (120/min) en `admin-governance-rate-limit.ts` y ruta GET quota-resets; prueba 429+Retry-After en t3936. Commit 91504b9. Sin cambio de contrato.
- MEDIA-2/3 lock: `touch` PG en SAVEPOINT (`postgres-admin-users-024.ts`) y reordenado antes de `sessions.save` (`auth-use-cases.ts`). Commit 6b48a15.
- Pruebas lock (t3940): fallo de touch, SAVEPOINT PG simulado, touch concurrente/día Bogotá, baja vs reset, purga 36 m, limit=050, cursor ajeno, SCENES EDGE-024-003. Commit d5f2401.
- ALTA lock H-1 (baja admin forzada): NO implementada; requiere decisión de Neo (ver reporte a Morpheus). Gates etapa 1 PASS.

## 2026-12-14 024 Bloque B: T3943 + T3942 + UI (T3923/T3924/T3926/T3930/T3933 UI), HEAD 3993f25
- T3943: `eraseAccountInTransaction` gana `forceTransfer` (solo baja admin). Propiedad del hogar compartido -> sucesor (`chooseHouseholdSuccessor`: ACTIVE mas antiguo, ADMIN primero, desempate userId); mascotas sin sucesor asignadas a un hogar con ACTIVE -> `transferPetOnForcedAccountDeletion` (CAS de version, mantiene asignaciones donde el nuevo principal es miembro). Sin ACTIVE se borra como 023. Autobaja voluntaria intacta (409). Commit bf04898.
- T3942: guarda en `DeactivateUserUseCase` (autobaja por correo de la identidad del actor / ultima persona SUPER_ADMIN, con `lockForGuard`) -> 409 ERR-USR24-LAST-SUPER-ADMIN. Catalogo 0.2.1 APPROVED: `compile-contracts.sh` lee 0.2.1 si existe; `v47` regenerado; `problem-details` acepta DomainErrorV47. Commit 4265931.
- T3925 (lectura de codigo): `RevokeUserSessionsUseCase` revoca todas las sesiones y llama `passwordResets.invalidateForUser`; NO toca contrasena, bloqueo, enlaces de cuidador ni tokens de Google. El copy de Neo es exacto. Falta que /architect lo deje en research.md R-USR24-02 (no edito specs).
- UI (3993f25): users-api (lastActiveAt, quota-resets), users-view (copy, countText «Mostrando N de TOTAL», mergeUnique), UsersPanel (tabla con columna «Última vez activo» solo SUPER_ADMIN/OPERATOR, historial con «Cargar más», copy revocar, sin mensajes de bloqueo).
- Pruebas: t3936 (23), t3578 (8), t3943 unit (4), t3923 ui (10), t3580 (15), t3940, account-deletion, t3917, codegen-drift: verdes. Gates etapa 1 PASS.
- 2026-12-14 [keymaker] 024 remediacion acta /lock r2 + enmiendas Neo/architect 340433d: guarda por identidad (sub de Google) en admin-user-deactivation-use-case.ts (H-2/H-3), users.email ignorado si otra cuenta lo tiene como identidad Google, H-4 list(max(1000,countRows)); H-1=A: baja desactiva delegado en la misma transaccion; T3943 hogares/asignaciones (memberships candidatas), notifyPromoted + hook unico (BAJA-4), comparador 2 args (BAJA-3); T3944 ACCOUNT_DELETE previous minimo + HMAC (audit-support keyedHash). Pruebas t3942-guarda-identidad-baja-admin-024.api.spec.ts (10). Commit 9dd5d73. Gates etapa 1 PASS. CONFLICTO spec: EDGE-024-026 dice "rol no se retira / H-1 pendiente"; Neo resolvio H-1=A despues: /architect debe actualizar spec.

## 2026-12-14 024 Bloque C (#193/#194): T3952/T3953/T3954/T3955/T3956/T3962/T3963 — HEAD 7b2c78a
- Ticket «en revisión» SIN tabla (alternativa B del mifune): cookie `argos_reg_ticket` HttpOnly/Strict/Path propio/14 d con `v1.<userId>.<exp>.<HMAC>`; clave HKDF-SHA256 (`info=argos|v1|registration-ticket`) derivada de `auditHmacSecret` (el maestro de Bloque O aún no existe; se migrará). `registration-ticket.ts`, `RegisterUserUseCase.executeWithAccount`, `GetRegistrationStatusUseCase`.
- Consumo: login con éxito borra la cookie; además el estado devuelve 404 si la cuenta tiene sesión con actividad >= emisión (sin tabla). GET idempotente, 404 text/plain idéntico + Set-Cookie de borrado, tope 60/min por IP.
- Pruebas previas ajustadas (alta ya no es «sin Set-Cookie» sino «sin sesión»): fixture active-accounts, auth.api, t1244, t1245, t3514, web-client, credentials, t2536 (ruta pública cerrada).
- NO hecho: T3950 (diseño /sati) sin aprobación de Neo: SPA con estilos existentes; T3956 solo verificado vía t3810 (T4010 pendiente).

## 2026-12-14 024 Bloque C punto 8 (T3950): copy 409 «Olvidé mi contraseña»
- El texto «restablece tu contraseña» solo existía en el prototipo de /sati (claude/prototipos-024-bloque-c/index.html:53); la SPA real ya usa «Olvidé mi contraseña» -> /restablecer-clave (EmailInUseLink, AuthPages.tsx:354-368; probado en t3803 y t3740, 11 pruebas OK). Sin cambio de código fuente.
- tasks.md T3950: texto de estado «REVIEW (aprobado visualmente por Neo 2026-12-14)», sin [x]. Gates etapa 1: tsc, vitest dirigido, oracles, traceability 024 PASS.

## 2026-12-14 024 PASO 1 (fallos preexistentes) + Bloque D (#180): T3972/T3973/T3974/T3975/T3976/T3978
- PASO 1: (a) AccountPage.tsx temporizador de 10 min via `browserRenewal.scheduler.after` (browser-scheduler.ts, ya autorizado por INV-AUTH2-002; mismo comportamiento) f23c2f0. (b) t3014: UsersPanel `role="status"` de carga -> `aria-live="polite"` y la pista de AccountPage (`data-deletion-hint`, tambien manual desde Bloque A) sin role (aria-live ya la anuncia), mismo texto visible 2c43d60. Pruebas dirigidas verdes.
- T3976 plantillas PASSWORD_CREATED/GOOGLE_UNLINKED (CRITICAL, campos de email-transactional 0.1.5) c89096e. T3972/T3973 reset para solo-Google con correo verificado (mismo enlace; PASSWORD_CREATED a principal y local distinto; copy PasswordResetPage) 672ed8c.
- T3974 CREATE_PASSWORD: migraciones 0084 sqlite / 0080 pg (CHECK de intent; conserva invitation_id), puerto `findDeletionProof/markDeletionProof/consumeDeletionProof(..., intent)`, `deleteProofsByUser`, `users.setFirstPasswordHash` (UPDATE condicional del centinela), casos `StartCreatePasswordReauth`/`CreateLocalPassword`, rutas `/api/account/password/create(/reauth)`; pins de migraciones/tablas/claves actualizados (incl. 3 preexistentes de Bloque B: 81 tablas, 64 claves, userActivity) 43fa7c1.
- T3975 DELETE /api/account/google: 409 LAST-ACCESS-METHOD, `verifyCurrentPassword` (contador compartido; 429 antes del hash), 409 NO-LOCAL-EMAIL, destinatario resuelto antes de quitar la identidad, pruebas invalidadas, aviso post-commit 3069eba. T3978 suites (t3972, t3974, t3975, t3978, contrato de repos, t3976).
- GAPS para /architect (no implementados): (1) ruta de inicio de la re-autenticacion CREATE_PASSWORD no esta en account-credentials 0.1.0 (implementada `/api/account/password/create/reauth`, contract:false); (2) 413 del contrato sin codigo de catalogo: hoy 422 generico; (3) EDGE-024-031 «409 con codigo propio» no tiene codigo: interino ERR-AUTH-GOOGLE-LINK-CONFLICT en `googleNotLinked()`. T3977 (UI) bloqueada por T3970 (prototipo /sati + aprobacion de Neo).

## 2026-12-14 024 Bloque D remediacion (actas trinity/lock) + T3977 UI Mi cuenta
- Contratos: `compile-contracts.sh` ahora toma `error-catalog-0.2.2` (APPROVED) y `account-credentials-0.1.1` en lugar de 0.1.0 (FILES24/CAT24_FILE). Solo cambian `src/generated/v47/{api/openapi-types.ts,errors/error-codes.ts}` (+ERR-CRD24-GOOGLE-NOT-LINKED, +ruta create/reauth).
- `googleNotLinked()` ahora es `DomainErrorV47('ERR-CRD24-GOOGLE-NOT-LINKED')` (409). BAJA-1/H5: `deleteByUserAndProvider` === 0 -> googleNotLinked (rollback: sin aviso ni auditoria). Prueba con trigger SQLite `RAISE(IGNORE)` en t3975. H2: nota en t3978 y comentario del use case (el «fallo de resolucion del destinatario» no es alcanzable). H1/H3: ya es envio unico post-commit solo al correo local; sin cambios de comportamiento.
- T3977: `account-credentials-api.ts` (cliente crudo POST/DELETE), `components/AccountCredentials.tsx` (vistas + contenedor), `PasswordField` gana `revealable`/`disabled`/`hint`; `createRawTransport` admite DELETE; `AccountPage` monta `AccountCredentialsSection`. Retorno de Google de CREATE_PASSWORD aterriza en `/cuenta?tab=seguridad&reauth=password` (use case devuelve `intent`; ruta google-auth) para abrir el paso 2 sin almacenamiento en el navegador. Prueba t3977 (27) + t3974.

## 2026-12-14 024 Bloque E (#190): T3992 spike, T3991/T3994 impl, T3995 pruebas
- T3992 (77fd1d0): spike con Playwright (Chromium, Firefox, WebKit; moviles emulados) en dos sitios locales. 302 directo (A) pierde la cookie Strict en Firefox y WebKit en ambas entradas y en Chromium por clic; meta refresh (B) la conserva siempre. Decision: B. Evidencia: claude/evidencia-024-bloque-e/, research.md §R-OAU24. Sin hardware real ni Firefox movil.
- T3991/T3994: `oauth-landing.ts` (CSP exacta INV-024-008, destinos cerrados, cabeceras, logo con referrerpolicy) + `public/oauth-continuando.css`; ambos callbacks lo usan. T3990 (prototipo sati) y T3993 (confirmacion de Neo) NO existen: diseno sobrio provisional con tokens del ADN, pendiente de sati/Neo.
- T3995: t3995-callback-continuando-tipi-024 (6) + ajuste CSP en t1120. Gates etapa 1 PASS.

## 2026-12-14 024 Bloque E fix e) (T3993 e): role="status" fuera de <main>
- oauth-landing.ts: `role="status" aria-live="polite"` pasa de `<main>` a un `<div>` interno; t3995 gana aserción (sin role en main). Sin barra animada (b), sin 'ARGOS' (a), T3993 = B.
- Estado de fallo (c/d) NO aplicado: /architect dijo A (sin contrato), pero el contrato OpenAPI de GET /auth/google/callback (specs 002/004) fija el 400 como problem+json y t1120 valida contra él (4 fallos al probar). Revertido; requiere enmienda de contrato (Neo/architect). Vista de fallo queda solo en el prototipo.
- Gates etapa 1: tsc limpio; t3995+t1120 24/24; oracles 0 débiles CUMPLE; traceability 024 CUMPLE.

## 2026-12-14 024 Bloque F (#188) parte 1: T4010/T4011/T4012/T4013/T4014
- T4010: 6 claves (invitations.email.*, email.sending_paused, email.verification_required/ttl_hours) en el panel «Correo de Tipi» vía `EMAIL_DELIVERY_KEYS` (aparte de `EMAIL_OPS_KEYS`, fijada por t3772 al orden del contrato 1.16.0); sin permiso de escritura la fila queda en solo lectura (antes se ocultaba).
- T4012: cuenta atrás de «Verificar correo» (<=60 s) contra instante absoluto, tick 1 s por `browserRenewal.scheduler`, limpieza al desmontar, botón deshabilitado hasta cero, anuncio sr-only solo al empezar/terminar; espera larga (IP, >60 s) sin cuenta atrás.
- T4014: `PARAMETER_HELP` (18 claves) pintada bajo el título (ParameterHelp); pendiente revisión de lenguaje por /neb.
- Pruebas: t4011 (6), t4013 (6), t3836 ajustada (8), t3772/t3715/t3618 verdes.

## 2026-12-14 024 Bloque F (#188) parte 2: T4015/T4016 resumen de solicitudes (D24-12 = A)
- Migraciones aditivas SQLite 0085 / PG 0081 `registration_summary_state` (una fila: next_due_at, pending_count; sin datos de solicitantes). Puerto `registration-summary-state.port.ts` (hold/find/claim) + repos sqlite/postgres/memoria; `RepositorySet.registrationSummaryState` (65 claves).
- Lógica en admin-pending-notice.ts: solicitud dentro del intervalo => `hold(dueAt)` (el primer vencimiento gana); `runRegistrationSummary` (último paso de `runNotificationSweep`) reserva con `claim(dueAt)` (UPDATE condicional atómico = reserva por clave `REGISTRATION_SUMMARY:<next_due_at>`) y envía UN aviso con el conteo real de pendientes. Un aviso inmediato posterior cubre/limpia lo retenido.
- DESVIACION declarada para /architect: la reserva usa escritura condicional sobre la propia fila de estado y NO `notification_email_dispatch` (esa tabla es por usuario con FK; los destinatarios del aviso son correos de ARGOS_ADMIN_EMAILS, sin user id). Mismo efecto (at-most-once entre instancias).
- Pines actualizados: schema-parity, sqlite-repositories (0085, 82 tablas), postgres-pool (81), t831 (82), postgres-repositories-part3 (65 claves). NO probado contra PG real.
- Pruebas: t4016 (5), t3745 (10), t2312/t3767/notification-sweep-budget verdes.

## 2026-12-14 024 Bloque G parte 1 (#175): T4030/T4031/T4032
- T4030: nota de «Foto del Hogar» (HouseholdPhoto.tsx) sin `max-w-prose` (medida en `ch` que cortaba el texto antes del ancho de la tarjeta) -> `min-w-0 break-words`; t879 ajustada. Verificacion visual 320/1024/1280 pendiente de Neo/sati (sin navegador en este bloque).
- T4031: etiqueta «Fecha de nacimiento» y ayuda «No se muestra a nadie. Debes tener 18 años o más.» (birth-date.ts); `EMAIL_HINT` eliminado de registro y Mi cuenta. privacy-content.ts (legal, no tocar) aun dice «Fecha de nacimiento (opcional)»: avisar a Neo.
- T4032: unicos rotulos visibles con micro-USD: ai-parameters-view.ts (tarifas de entrada/salida) -> «USD por millón de tokens». La descripcion del catalogo de dominio (admin-parameter-catalog.ts:199-200) dice micro-USD pero la UI no la pinta; no se toca (contrato/catalogo).
- Pruebas: t4031 (2), t4032 (3), t879/t3815 ajustadas. Gates etapa 1 PASS.

## 2026-12-14 024 Bloque G parte 2 (#176): T4033 lista de acciones criticas
- Verificado en co-ownership.ts / owner-request-use-cases.ts / chip-claim-use-cases.ts y spec 012 (REQ-OWN12-004/006). Con 2+ propietarios exigen aprobacion de todos los demas: DELETE_PET, TRANSFER_PRINCIPAL, CHANGE_PRINCIPAL, INVITE_CO_OWNER, CLAIM_CO_OWNERSHIP. CHIP_DISPUTE la resuelve /admin; LEAVE, borrar cuenta y uso diario sin aprobacion; no hay expulsion.
- Escrito en research.md (R-UXC24) y Anexo 3 de spec.md (marca «verificar en T4033» resuelta).
- BLOQUEADAS: T4035/T4036/T4037(resto) dependen de T4034 (prototipo /sati + aprobacion de Neo, NFR-024-004); no existe claude/prototipos-024-bloque-g. No se implementa UI sin diseno aprobado.

## 2026-12-14 024 Bloque G parte 3 (#176): T4035/T4036/T4037 + T4014 (textos architect)
- T4034 (prototipo aprobado por Neo a..n) -> REVIEW: el marcador en tasks.md (specs/**) lo escribe /architect; no se toco.
- T4035: `components/HelpCard.tsx` (tarjeta #F1F6F2, borde izq. 6px Bosque, icono ?, h3, 65ch, ul viñetas, ol numerada; `<aside aria-labelledby>` para no anidar `<section>` en los tabpanel que las pruebas viejas recortan). T4036: `help-copy.ts` con Anexos 1..5 literales («tú recibirás»); cableado en CarePurpose (ficha y Tipi), ShareLinks, OwnersPanel (arriba), tabpanel Registro, QR (reemplaza el aviso de la foto). Retirados CARE_PURPOSE_BODY/TIPI/OWNER/CAREGIVER, SHARE_INTRO*, SHARE_PURPOSE_TITLE, QR_PUBLIC_PHOTO_NOTICE. SectionPurpose se conserva (Escena e Historial/archivos, fuera de las cinco secciones).
- T4037: t4037-ayuda-unica-024.spec.ts (textos contra el Anexo leido de disco). Pruebas viejas ajustadas: t2361, t2442, t2463, t2465, t2751, t4011.
- T4014: PARAMETER_HELP reemplazada por los 18 textos de claude/ayudas-parameter-help-024.md. Verificado en codigo: (1) album: el tope solo se lee al subir y en el contador, nada borra fotos (media-use-cases.ts:51,153,233); (2) ausencia: «continuos» (absence-trigger.ts:9,73); (3) envio: readEmailSendingMode lee la fila en cada envio (transactional-email.ts:27). Las tres frases se conservan.
- Gates etapa 1: tsc 0; vitest --changed 104/105 archivos, 1324/1325 tests (rojo preexistente t3618, falla tambien en HEAD); oracles 0 debiles; traceability CUMPLE.

## 2026-12-14 MEDIA-1 t3618
- Spec t3618 :112 actualizado: 5 rotulos de invitaciones/verificacion alineados con EMAIL_FIELD (9192017). Orden y toEqual estricto intactos; src sin cambios.
- Gates: tsc 0, t3618 9/9, verify-oracles CUMPLE (1294, 0 debiles), traceability 024 CUMPLE.

2026-12-14 [keymaker] 024 Bloque E fallo c/d del callback (T3993, #190): 400 HTML por Accept en oauth-landing.ts + google-auth.routes.ts (catch), CSS tarjeta en public/oauth-continuando.css, test t4040 (3). Gates: tsc 0; vitest 53/53 (t4040,t3995,t1120,t1125,t1134); oracles 0 debiles; trazabilidad CUMPLE. Nota: DomainError de use-cases es v31, se detecta por code (duck typing).

## 2026-12-14 Bloque K Novedades (T4110, T4111 borrador, T4112 parcial, T4113, T4114; #189)
- NOVEDADES_TEXT.all = «Volver a Novedades» (detalle y not-found). «Próximamente» de 1.4.0 en content/novedades.json (5 ítems, sin fechas). Checklist nuevo claude/checklist-novedades.md con la regla REQ-NOV24-003. Borrador claude/borrador-proximamente-024-2026-12-14.md (1.4.0 y propuesta 1.5.0).
- Entrada 1.5.0 NO publicada: rompe alineación con package.json hasta T4203 (bump) y requiere texto/fecha aprobados por Neo. Test nuevo t4114 (6). Tareas en REVIEW, no [x].

## 2026-12-14 Bloque H parcial (T4060 inventario, T4066, T4067; #191/#195)
- T4066 (#195): causa raiz del recorte: desde 640 px la tarjeta `sm:w-[21rem]` (336 px, interior 312) era menor que 7 celdas de 48 px (336) + relleno; `overflow-y-auto` recortaba a la derecha. Fix: `sm:w-[23.5rem] sm:max-w-full` (CalendarDialog.tsx); medidas puras en `calendar-layout.ts`. t2462 ajustada (21rem -> 23.5rem). Verificacion visual 320/1024/1280 pendiente de Neo (sin navegador).
- T4067: t4067-calendario-posicion-024.spec.ts (14).
- T4060: inventario en claude/inventario-crema-024-2026-12-14.md (specs/** vedado; /architect debe volcarlo a research.md R-UXS24).
- BLOQUEADAS: T4061 (/sati + aprobacion de Neo; no existe claude/prototipos-024-bloque-h) y por dependencia T4062..T4065 (T4068 es de /oracle).
- Gates etapa 1: tsc 0; vitest 4 archivos/82 tests; oracles 0 debiles (1297); traceability 024 CUMPLE.

## 2026-12-14 Bloque L carne digital (#183) T4121-T4123 (REQ-CAR24-001/002)
- Prototipo APROBADO por Neo (claude/prototipos-024-bloque-l/). pet-card-view.ts: caras CR80 2022x1276 (600 ppp), lienzo 2144x2735 con frente y reverso apilados; modelo con back (qr|noQr|memorial), brandLine, backTitle; nombre 174/133/101 px por tramos.
- pet-card-render.ts: drawFront/drawBack/drawFace; paleta Tipi (terracota solo en linea de cabecera y aviso), sin LIME; QR negro con zona de silencio de 4 modulos; foto con recorte cover de caja vertical; aviso M-02 literal; sin datos de dueno ni insignias. PetCardDownload.tsx: dims y proporcion de la vista previa.
- Tests t3674-carne-render/vista actualizados. Carne/ NO se sube. Gates: tsc 0; vitest 7 archivos/76; oracles 0 debiles; traceability 024 CUMPLE. T4122/T4123 en REVIEW.

## 2026-12-14 Bloque H color (#191) T4062..T4065 (REQ-UXS24-001..003)
- Prototipo/tokens aprobados por Neo. tailwind.config.ts: tokens surface-sunken, border-panel, border-disabled, aviso.{bg,border,text}; plugin con UNA fuente de clases panel-box, inset-box, confirm-box, field, aviso; retirado pastel.cream. `cream` se CONSERVA solo como color de texto (text-cream sobre botones primarios: t1407 exige no usar text-white en bg-primary); ninguna superficie lo usa.
- Migrados los 36 del inventario: cuadros a inset-box/confirm-box/panel-box, avisos ambar a `aviso` (StatusBubble web+admin incluidos), chips EXPIRED/NONE neutros, LegalLayout bg-clay (fixtures legal-013: solo el atributo class del div exterior), campos (Field.tsx + FIELD admin/web) a `field`. Fondos de pagina sin cambio. Calendario T4066/T4067 no tocado.
- Tests: t4065-superficies-sin-crema-024.spec.ts (nuevo, 5) y ajustes de t1131, t1528, t3012, t1411, (t2361 y t2794 NO se tocaron; la mencion previa era erronea, corregida en BAJA-H2). Gates: tsc 0; vitest --changed 219 archivos/2642 tests 0 fallos; oracles CUMPLE; traceability 024 CUMPLE; vite build ok.

## 2026-12-14 — 024 Bloque H, correccion MEDIA-H1 / BAJA-H2 (acta veredicto-oracle-bloqueLH)
- Field.tsx: AUTH_INPUT login/registro ahora usa la clase `field` (48 px, foco terracota 3 px); retirados bg-clay/30, focus:ring-4 y AUTH_FOCUS.
- Cuadros a inset-box/confirm-box: HouseholdPhoto, NotificationCenter, NotificationBell, SolicitudCards x2, SolicitudesPage, AiConsentBanner, FinderContactsPanel, FinderContactForm, SceneBlock (estado vacio). DateField: bg-clay/50 -> bg-surface-solid.
- Controles a `field`: PetDashboard, ChipRegisteredDialog (textarea), CareLinksPanel, ShareLinks:295.
- Sin migrar (estados/marcadores, listados en t4065): hover:bg-*, opciones activas de combobox/listas, conmutador activo, insignias rounded-full, marcos/placeholder de imagen.
- t4065 ampliada (+2 tests, 7): detecta bg-clay/xx, bg-meadow, bg-accent-soft y campos con fondo propio, con lista blanca explicita; fondos de pagina (min-h-screen) intactos.
- BAJA-H2: corregida la frase sobre t2361/t2794 en la entrada anterior (no se tocaron).
- PetCards:95 NO migrado: t3055 (REQ-PRF21-001) exige borde forest 2 px y fondo accent-soft en el estado vacio destacado; queda como excepcion explicita en t4065. Fallos previos ajenos (presentation-architecture x2, t3014 x2 por AccountPage/AccountEmailVerification/registration-status-api) no tocados.

## 2026-12-14 keymaker — fix 4 fallos previos ()
- presentation-architecture: reloj AccountPage -> browserRenewal.now(); allowlist +generated/v47/api/client.ts (precedente v45/v46).
- t3014: AccountEmailVerification max 1 (WHY.A, region sr-only de cuenta atras 024). Gates etapa 1 OK, 215 tests.

## 2026-12-14 Bloque I «Acerca de» sin imagen (#177) T4080..T4082 (REQ-ABO24-001/002)
- AboutPage: nuevo AboutPhoto (key por URL, onError oculta figura y pie; sin fallback de Escenas). AboutPanel: onError oculta la img y queda el texto neutro «Aún no hay foto.», sin cuadro/«?».
- Test t4082 (3). Gates: tsc 0; vitest 4 archivos/43; oracles 0 debiles; traceability 024 CUMPLE. T4080..T4082 en REVIEW (T4083 es de /oracle).

## 2026-12-14 Bloque J logo y scroll de notificaciones (#178) T4090..T4096 (REQ-NAV24-001..004)
- R-NAV24-01 (auditoria, NO escrita en research.md por la regla de no tocar specs/**; pendiente de transcribir): PublicHeader (about/novedades/enlace vet/ficha QR/cuidador/resumen compartido; ya SSR sin Router) logo SIN enlace -> ahora <a href="/" referrerPolicy=no-referrer>; AppShell Link a / -> + no-referrer; AdminPortal cabecera logo sin enlace -> <a href="/admin"> (portal sin enlaces a la app); LegalLayout ya era Link a / (SIN cambio: fixture legal-013 byte a byte); AuthLayout (login/registro/estado de solicitud) logo SIN enlace a proposito: t1249/NFR-009-001 prohiben enlace a / en pantallas de estado; admin login/forzar cambio: es el destino mismo.
- R-NAV24-02: matriz en src/presentation/web/notification-destinations.ts (datos) con kinds->ruta/pestana/titulo. Informativas sin ancla: PET, PET_CARE, PET_RECORDS, PET_ALBUM, HOUSEHOLD (pantalla completa). PET_CARE/PET_RECORDS abren la ficha en la pestana por defecto (sin mapa de pestana de cuidado definido: no improvisado).
- Scroll: lg:scroll-mt-24 en titulos de Solicitudes, NotificationPreferences, NotificationEmailPreferences y FinderContactsPanel (ahora scroll al TITULO, no a la seccion); /admin: contenedor de seccion scroll-mt-28 + scrollIntoView tras activar un aviso (tambien si ya era la seccion activa).
- Tests: t4096 (nuevo), t2058 ajustado (unico enlace permitido = logo). Gates: tsc 0; vitest --changed 61 archivos/768; oracles 0 debiles; traceability 024 CUMPLE. T4090..T4096 en REVIEW (T4097 /trinity y T4098 /oracle pendientes).

## 2026-12-14 Bloque M estadisticas de uso (#181) backend T4132..T4135, T4136 (API), T4137, T4138 (REQ-EST24-001..005)
- Migraciones 0086 SQLite / 0082 PG usage_daily_counters (day, metric, total; sin FK ni persona). Puerto UsageCounterRepository + adaptadores sqlite/pg(SAVEPOINT)/memoria; RepositorySet.usageCounters (66 claves).
- Dominio usage-stats.ts (dia/mes Bogota, rango <=366, retencion 24m, activos). usage-recorder.ts best-effort. Instrumentado: LOGINS (startSession), PETS_CREATED, HOUSEHOLDS_CREATED, LINKS_VET, LINKS_CARE, LINKS_QR (activar), CARE_ACTIONS, SCENES_GENERATED, ASSISTANT_QUERIES_OWNER/VET, correos por familia (UsageCountingEmailSender en server.ts), ACTIVE_USERS_DAILY/MONTHLY en recordUserActivity.
- GET /api/admin/stats/usage (OPERATIONS; SUPPORT 403; limitador USAGE_STATS_READ; ERR-EST24-RANGE-INVALID 422). Purga 24m en NOTIFICATION_SWEEP.
- PENDIENTE: T4130 prototipo /sati + aprobacion de Neo y la VISTA de /admin (T4136 parte web). T4139 /rama y T4140 /oracle son de otros roles. Fuera de MVP: QR_SCANS.
- Tests: t4138 (14), ajustes de paridad/migraciones (5 archivos persistence). Gates: tsc 0; vitest 64 archivos/910 (filtros de los casos de uso tocados) + persistence 107; oracles 0 debiles; traceability 024 CUMPLE. `vitest --changed` excede 590 s (suite muy amplia): no se uso completo.

## 2026-12-14 Bloque N costo mensual (#182) parcial: T4153, T4155 (parte pura) (REQ-COS24-001)
- monthly-cost-estimate.ts: estimateMonthlyUserCost con bigint (sin coma flotante), rubros escenas/asistente dueno/asistente vet/correos, rubro sin tarifa = 0 y rotulado, total, tope de existentes y proyeccion N; textos en USD (usdText). Entradas explicitas: tokens de entrada medios y tope de correos quedan como INPUT (su valor/constante lo fija T4150).
- BLOQUEADAS: T4150 (inventario/formula en research.md §R-COS24: spec dir + decisiones por confirmar: nombres de topes de correo y tokens medios), T4151 (prototipo /sati + aprobacion de Neo), T4152 (clave email.cost_micro_usd_per_email: depende de las decisiones de T4150), T4154 (vista; requiere T4151). 
- Gates: tsc 0; vitest t4155 (5); oracles 0 debiles; traceability 024 CUMPLE. T4153 en REVIEW.

## 2026-12-14 Bloque O HKDF (DEUDA-024-CONSOLIDAR-SECRETS-GCP) T4170 inventario; T4173..T4176 NO iniciadas
- T4170 (inventario; NO escrito en research.md §R-SEC24 por la regla de no tocar specs/**; transcribir): 15 secretos de terraform/secret_manager.tf. Derivables (HMAC/clave simetrica, propositos del enum cerrado): audit-hmac-secret -> `audit`; share-ip-hmac-secret -> `share-ip`; phone-hmac-key -> `phone`; scene-quota-hmac-secret -> `scene-quota`; invite-hmac-secret -> `invite`; invite-email-enc-key -> `invite-email-enc` (AES-GCM, doble lectura por version); unsubscribe-hmac-secret -> `unsubscribe`; suppression-hmac-secret -> `suppression`. NO derivables (credenciales de terceros o config): database-url, google-oauth-client-secret, admin-emails, gemini-api-key, origin-verify-secret, resend-api-key, email-webhook-secret (secreto compartido con el proveedor). Existente con `_PREV` en config: invite-email-enc, suppression, unsubscribe (el resto sin patron `_PREV` aun: T4174 debe agregarlo para audit, share-ip, phone, scene-quota, invite). Ticket de registro `argos|v1|registration-ticket` hoy usa auditHmacSecret (interino, ENMIENDA-BLOQUE-C-024).
- NO implementados T4173 (modulo HKDF), T4174, T4176: dependen de T4171 (confirmacion de /trinity del diseno, acta en claude/) y T4172 (orden explicita de Neo); sin ellas no estan habilitados. T4175 (Terraform argos-master-key) NO tocado ni terraform apply (orden de Neo).

## 2026-12-14 — Reintento único bloques I/J (024), MAX_RETRY=1
- J-01: matriz ADMIN movida a src/presentation/admin/admin-notification-destinations.ts; notification-destinations.ts (web) sin «/admin». t1235 completo verde.
- J-04: t4096 reescrita (scroll-mt acotado a la etiqueta del título, sin tautología, matriz contrastada con NOTIFICATION_TYPE_CATEGORY y NOTIFICATION_TARGET_KINDS, EDGE-024-016 vía resolveNotificationTarget, avisos admin derivados reales).
- I-01: t4082 prueba el onError real de AboutPhoto (useState mockeado, sin DOM en el entorno).
- H-X-01: NO corregido: conflicto de specs (t4037/spec 024 Anexo 2 exige «Gestionar Manadas» literal; t3241/022 lo prohíbe). Se deja el texto y se escala.

## 2026-12-14 (A) H-X-01 Anexo 2 «Gestionar Tipis»
- help-copy.ts HELP_SHARE: «Gestionar Manadas» -> «Gestionar Tipis» (spec.md 38ee5ea). t4037 compara con spec (ya verde) + asercion explicita; t3241 verde sin cambios.

## 2026-12-14 (B) Resolucion 6: PET_CARE/PET_RECORDS a su pestana con ancla (REQ-NAV24-003)
- notification-routes.ts: PET_CARE -> `/?pet=<id>&tab=cuidador#cuidados`; PET_RECORDS -> `/?pet=<id>&tab=registro#registros`. notification-destinations.ts: ambas filas con pestana/titulo; RECORD_CREATED, VACCINE_DUE_SOON, DEWORMING_DUE_SOON movidas de PET a PET_RECORDS (es el target real que emiten activity-notifications y notification-sweep).
- Scroll: PetsPage (efecto tras urlTab) hace scrollIntoView al titulo `care-title-<petId>` (CarePanel, scroll-mt-6 lg:scroll-mt-24) o a `section-panel-registro` (PetDashboard, mismo scroll-mt). t4096 ajustado (5 titulos) + 2 pruebas nuevas.
- PENDIENTE para /architect: la fila PET_CARE/PET_RECORDS de R-NAV24-02 en research.md (spec dir, no tocado) debe actualizarse con estas rutas/pestanas/anclas.
- Gates: tsc 0; vitest 13 archivos/211 + t4096/center/policy 133; oracles 0 debiles; traceability 024 CUMPLE.

## 2026-12-14 (C) Resolucion 10: botones con estandar de Field.tsx y paleta Tipi (REQ-UXS24-002)
- Auditoria (rg de hover:bg-* y constantes BUTTON/PRIMARY/OUTLINE en src/presentation): restos crema = hover:bg-meadow/accent-soft/accent-30/clay en Button secondary (Field.tsx; cubre «Compartir» del Carne, que ya usa Button secondary), «Mostrar contrasena», botones de subida/foto/escena/aviso, NotificationCenter/Bell, filas de CoOwners/SentInvitations/Households, AppShell, AuthPages (Google). Todos -> hover:bg-admin-meadow (token existente, menta; sin hex nuevo).
- /admin: BUTTON/PRIMARY/OUTLINE rounded-xl -> rounded-full; PRIMARY text-cream -> text-white (estandar Field: midnight, hover forest). Web: NovedadesPage (rounded-panel/slate) y EmergencyPublicPage (slate-900) y PasswordResetPage (bg-primary text-cream) al estandar.
- Nuevo: tests/unit/presentation/res10-botones-paleta-tipi-024.spec.ts (4). t4065/t3014/t1617/t3055/t1407 verdes; vitest admin+notification-center: 79 archivos OK, 1 FALLO AJENO: tests/integration/t1846-rutas-admin-por-rol-013.spec.ts (conteo «80 operaciones» del registro; vendra de GET /api/admin/stats/usage del Bloque M backend; no tocado por este commit; pendiente de actualizar por quien dueno del contrato).

## 2026-12-14 T4122 Bloque L reverso del carne como la referencia (D24-17, REQ-CAR24-003..005, INV-024-010) -> REVIEW
- pet-card-view.ts: PetCardInput.owner?/medicalAlerts?/includeOwner?/includeMedicalAlerts? (DTO interno, sin tocar contratos); `back` ahora {ownerRows, alerts, emptyText} (filas solo con dato, max 3 alergias + «Dieta: …», sin direccion/condicion/insignias); medicalAlertsFromRecords (criticas > ultimo ALLERGY; dieta = ultimo DIET_CHANGE). pet-card-render.ts: drawBack nuevo (cabecera «Información de contacto y salud», RESPONSABLE, caja roja con vinetas, sin QR ni insignias ni pie). PetCardDownload: 2 interruptores apagados por defecto + aviso de privacidad; PetsPage pasa `owner` solo si dashboard.owner.userId === user.id y `dashboard.customParameters`.
- Permisos verificados: nombre/correo/telefono vienen de la sesion propia (solo la titular/principal; co-propietario, ADMIN y cuidador no ven la fila). Alergias criticas y customParameters llegan en GetPetDashboard para todo rol no READER (card excluye READER). Sin lecturas faltantes: nada que escalar a /architect.
- PENDIENTE a Neo/Morpheus: el QR ya no se dibuja en ninguna cara (orden de Neo); la nota UI «El código QR se incluye al activar…» y qrSvg/qrCardOff quedan huerfanos (no tocados).
- Gates: tsc 0; vitest t3674 (3 specs) + lote-13dic-item9 + t1407 + t2618 + res10 verdes; oracles 0 debiles; traceability 024 CUMPLE.

## 2026-12-14 T4122 correcciones de Neo sobre 53f2f30 (REVIEW)
- Reverso: secciones RESPONSABLE (Nombre, Teléfono, Correo, Dirección) y ALERTAS MÉDICAS Y ALERGIAS (Alergias, Dieta, Condición) siempre visibles; fila sin dato = valor vacío; sin texto neutro ni insignias. Dirección/Condición siempre vacías (no existen en el modelo).
- QR restaurado en el FRENTE (columna derecha 22U; nombre/píldora/celdas ceden ancho; píldora baja de letra hasta 2 líneas; NAME_MIN_PX 40->36 por el caso extremo de 170 caracteres). Reverso sin QR. Notas de UI del QR sin tocar.
- Interruptores del reverso ENCENDIDOS por defecto (visibles para apagarlos). Roles sin lectura (co-propietario/ADMIN/cuidador no reciben `owner`): filas del responsable vacías.
- Gates: tsc 0; vitest 7 archivos/81; oracles 0 débiles; traceability 024 CUMPLE.

## 2026-12-14 T4122 correcciones de la revision visual de /sati sobre 3357c3f (REVIEW)
- ALTA: celdas del frente con QR: una celda cuyo valor no cabe en media columna a 2,3 U (microchip, edad) ocupa el ancho completo; todas las celdas comparten tamano de letra y linea base (cierra MEDIA edad desalineada); con 3+ lineas las celdas se compactan (7 U / hueco 1 U); NAME_MIN_PX 36->32 solo para el caso extremo de 170 caracteres.
- MEDIA QR: `dim` ya incluye la zona de silencio de 4 modulos; antes se sumaban 8 mas (65 %). Ahora escala fraccionaria qrBox/dim con bordes redondeados a pixel: la matriz llena 84 % de la caja, sin salirse ni solaparse.
- Textos como la referencia de Neo: «Propietaria:», «Email:», «INFORMACIÓN DE CONTACTO & SALUD», «ALERTAS MÉDICAS & ALERGIAS»; icono de direccion 'pin' (evenodd). Filas y secciones siempre visibles, valor vacio.
- BAJA-1: t3674-render acota el QR al frente (y dentro de la caja, >= 75 %, margen de 4 modulos) + prueba nueva de microchip/edad.
- Gates: tsc 0; vitest 7 archivos/82 verdes; oracles 0 debiles; traceability 024 CUMPLE.

## 2026-12-14 (A) Bloque M web, T4136 parte web (#181) -> REVIEW
- Parche guardado aplicado (solo src/*; el hunk de claude/log-oracle.md se omite, es de otro rol) + copias usage-stats-api.ts, usage-stats-view.ts, UsageStatsPanel.tsx. AdminPortal: caso `estadisticas`; admin-sections: entrada «Estadisticas» tras «Visitas y QR», visible solo con canSeeParameters (SUPPORT no la ve; por URL cae al primero).
- Prototipo con defectos a..i: rango 30 dias, Bogota, <=366, mes agrupado en cliente, detalle 31 filas, 403/429/422/vacio. Ajuste: sin role=alert/status manuales (StatusBubble los trae; t3014).
- Pruebas: nueva tests/unit/presentation/t4136-estadisticas-web-024.spec.ts; ajustados t1841, t2078, t2667 (10 secciones).
- Gates: tsc 0; vitest 8 archivos/108; oracles 0 debiles; traceability 024 CUMPLE. PENDIENTE ajeno: t1846 (conteo de operaciones) depende del backend M, no tocado.

## 2026-12-14 (B) T4152 clave email.cost_micro_usd_per_email (#182) -> REVIEW
- Catalogo: EMAIL_COST_ADMIN_KEYS (INTEGER, defecto 0, rango 0..1 000 000 micro-USD, writable) al final de ADMIN_PARAMETER_KEYS (53 claves); PARAMETER_KEYS, KEY_LABEL y ayuda en parameters-view. Sin contrato nuevo (contracts/README: N entra por la via normal de claves).
- UI: fila «Costo por correo enviado» en «Correo de Tipi» (EMAIL_COST_KEYS tras las de entrega); se escribe y se ve en USD (kind 'usd', parseUsdToMicro/usdAmount), 0 valido; nunca micro en pantalla (t4032 verde).
- Oraculos de conteo/offset: 52->53 y desplazamientos en 9 specs (promo-catalog-015, absence, t3618, t3772, t3437, suggestions-admin-catalog, t3630 api, t1307, t1269) + t4011 y t3618 fila a fila. Nuevo t4152-clave-costo-correo-024.spec.ts (5).
- Gates: tsc 0; vitest 30+ archivos verdes; oracles 0 debiles; traceability 024 CUMPLE.

## 2026-12-14 (B) T4153 constantes del costo mensual (#182) -> REVIEW
- monthly-cost-estimate.ts: TOKENS_ENTRADA_MEDIOS = ceil((AI_SUMMARY_MAX_CHARS 12 000 + AI_QUESTION_MAX_CHARS 500) / 4) = 3125, constante documentada (no parametro); VET_DAYS_PER_MONTH 30 + vetMonthlyQueries; N: PROJECTED_USERS_RANGE 1..100000, defecto 100, parseProjectedUsers; emailsPerMonth documentado como entrada explicita.
- PENDIENTE para Neo/architect: 3125 es una estimacion prudente derivada de los topes de contexto (no medida); si Neo prefiere otra cifra, es una sola constante. Se declara en la vista (T4154).
- Gates: tsc 0; vitest t4153 + t4155 (9); oracles 0 debiles; traceability 024 CUMPLE.

## 2026-12-14 (B) T4154 vista de costo mensual (#182) -> REVIEW
- cost-estimate-view.ts (entradas puras desde parametros vigentes + borradores) y CostEstimateCard.tsx: 7a tarjeta de /admin → Parametros (prototipo T4151, defectos: tarjeta propia al final, N=100 visible, «Sin tarifa», vista previa sin guardar + «Cancelar cambios», sin boton de guardado propio: cada tope se guarda en su tarjeta (g)).
- Fuentes: tarifa de escena = scene.cost_micro_usd.<modelo vigente>; tarifas IA de los parametros ai.cost_*; correo = email.cost_micro_usd_per_email (0 = sin tarifa); cuentas activas = total de GET /admin/users?status=ACTIVE; maxOutputTokens = AI_ANSWER_MAX_OUTPUT_TOKENS (512, ai.max_output_tokens esta fuera del panel).
- Tests: t4154-vista-costo-mensual-024.spec.ts (6); t3618 seis tarjetas -> siete. Gates: tsc 0; vitest 7 specs tocados verdes; oracles 0 debiles; traceability 024 CUMPLE.
- PENDIENTE: tope de correos por usuario sin clave de catalogo: campo del cliente (defecto 0).

## 2026-12-14 Orden de Neo: UI vuelve a «Manada/Manadas»; registro sin ayuda de novedades (REQ-UXC24-011, EDGE-024-039) -> REVIEW
- (1) Revertido 1c8965a en src/: terms.ts de web, admin y servidor (HOUSEHOLD_TERM Manada/Manadas + frases femeninas), parameters-view, account-deletion-google, ShareLinks, SharedSummary, TransferOwnership, household-limit, AccountPage, HouseholdsPage, SolicitudesPage, schema-messages; help-copy (Anexo 2 «Gestionar Manadas»); SceneBlock «tu manada». Menu «Gestionar {HP.p}» y «Mis {HP.p}» salen de terms.ts. «Tipi» queda como marca (cuenta de Tipi, novedades de Tipi, BRAND_NAME).
- Tests: revertidos los de 1c8965a (45 unit + 27 e2e) incl. t2801, t2802, t1506, t3241 (lista blanca de marca ampliada con los usos de marca de 023/024), t4037; fixtures tests/fixtures/legal-013 regeneradas (solo cambia Tipi->Manada en frases del hogar).
- (2) NEWSLETTER_CHECKBOX_HINT eliminado de AuthPages.tsx y su paso hint=; CheckboxField ya no emite aria-describedby sin hint (probado en t3764).
- NO tocados: legal/**, privacy-content.ts, terms-content.ts (su salida cambia solo por HP en terms.ts: «6. Manadas compartidas», etc.; la fixture se regenero). e2e (Playwright) no ejecutados.
- Gates: tsc 0; vitest 161 archivos/2434 verdes; oracles 0 debiles; traceability 024: FALLA ajena (REQ-UXC24-011 y EDGE-024-039 aun sin tarea en tasks.md; lo cierra /architect).

## 2026-12-14 (C) T4173 modulo HKDF y clave maestra (#sin GH, DEUDA-024) -> REVIEW
- src/infrastructure/config/master-key.ts: SECRET_PURPOSES (enum cerrado de 9, con registration-ticket; C1), deriveSecret/deriveSecretHex (hkdfSync, salt unico `argos|hkdf-salt|v1` C5, info `argos|v1|<proposito>|k<N>` con k 1..999 C3), decodeMasterKey (base64url de 32 bytes exactos, C2), taggedVersion(maestra, k)=maestra*1000+k en 1001..9999 (C4), loadMasterKeyConfig con falla cerrada en produccion o con EMAIL_DRIVER=resend (sin retorno a legados) y maestra constante de desarrollo rechazada en produccion (C7), derivedKeyring con ARGOS_MASTER_KEY_PREV para rotar la maestra.
- server.ts: carga la maestra al arrancar (aborta sin ella en produccion/resend). Pruebas t4173 (10): RFC 5869 vector 1 + referencia manual, unicidad por pares, enum cerrado, formato, falla cerrada, desarrollo != produccion (C8).
- Orden: Neo emitio la orden via /morpheus (dispatch). T4172 (crear el secreto) y T4175 (Terraform) NO se tocan.
- Gates: tsc 0; vitest t4173 + 4 suites de composicion/produccion (52); oracles 0 debiles; traceability 024: FALLA ajena (REQ-UXC24-011/EDGE-024-039 sin tarea en tasks.md).

## 2026-12-14 (C) T4174 migracion gradual a claves derivadas (DEUDA-024) -> REVIEW PARCIAL
- HECHO (vigente = derivada con version etiquetada (maestra,k); legado = _PREV; doble verificacion): unsubscribe y suppression (email-lists-config `loadDerived`; suppression IN via previa existente: EDGE-024-018), invite-email-enc (doble lectura por version; propositos distintos de todo HMAC), invite HMAC (invite-key.ts `matchesEmailHash` con previa, `findActiveDuplicate` h_nueva/h_prev, `retireOtherKeyVersions(current, keep)` en 3 adaptadores x 2 puertos), phone (`phoneHmacKeyPrevious`; clasificacion STALE y recalculo con h_nueva/h_prev), registration-ticket (codec: derivada firma, legada verifica 14 dias; `deps.registrationTicketKey`).
- MEDIA-2: invite-email-enc-config y email-lists-config pasan a «propositos distintos derivados» cuando hay `master`; sin `master` rigen las reglas previas (sus pruebas siguen verdes). Nuevos tests t4174 (14).
- PENDIENTE (no cerrado, motivo): `_PREV` + busqueda `IN (h_nueva, h_prev)` de audit, share-ip y scene-quota. `auditHmacSecret` se usa en ~15 sitios (chip_hmac unico, limites por IP, pseudonimos de auditoria de 36 meses, ai-audit, scene-audit...), `shareIp` y `sceneQuotaKey` en lecturas por ventana: cada uno exige tocar repositorios y casos de uso (PG/SQLite/memoria) con riesgo de dejar datos huerfanos si se deriva sin doble busqueda. NO se cambio su clave vigente (siguen usando el secreto legado); queda para una tarea aparte con /trinity (decision de Neo si se desea en 024).
- Limitacion: con maestra anterior (rotacion) Y legado presente solo cabe un slot `previous`; gana el legado (la derivada de la maestra anterior se usa solo si no hay legado).
- NO tocados: T4175, Terraform, T4172. Produccion exige ARGOS_MASTER_KEY (T4175/orden de Neo antes del despliegue).
- Gates: tsc 0; vitest 35 archivos/346 (+32 skipped PG); oracles 0 debiles; traceability 024 FALLA ajena (REQ-UXC24-011/EDGE-024-039 sin tarea).

## 2026-12-14 — Correcciones del veredicto MNO (ALTA-1, BAJA-1, BAJA-4)
- ALTA-1: t1846 sube a 81 operaciones (GET /api/admin/stats/usage, OPERATIONS: SUPER_ADMIN y OPERATOR; SUPPORT 403, cubierto por la matriz por registro) + aserción explícita y prefijo /api/admin/stats.
- BAJA-1: comentarios de admin-sections.ts y usage-stats-view.ts corregidos (SUPPORT por URL se redirige; el aviso 403 solo si el servidor lo devolviera). Sin cambio de código.
- BAJA-4: email-lists loadDerived rechaza versión legada == etiquetada vigente (baja y supresión); prueba nueva en t4174; t4173 'errores sin valor' ahora niega el valor crudo y citado.
- Gates etapa 1: tsc 0; vitest 6 archivos/81 verdes; oracles CUMPLE; traceability 024 CUMPLE. No tocados: MEDIA-1, BAJA-5.

## 2026-12-14 BAJA-5 rótulo «Manadas creadas» (orden de Neo, Nivel 2)
- usage-stats-view.ts: METRIC_LABEL.HOUSEHOLDS_CREATED 'Hogares creados' -> 'Manadas creadas'. Ninguna prueba fijaba el texto; t4136 gana una aserción (rótulo y ausencia de «Hogares creados» en el HTML).
- Gates etapa 1: tsc 0; vitest t4136 (10) verde; oracles CUMPLE; traceability 024 CUMPLE.

## 2026-12-14 MEDIA-1 legadas obligatorias con la maestra en produccion (orden de Neo, Nivel 2)
- master-key.ts: MIGRATION_WINDOW_OPEN (true; cerrarla = cambio de codigo aprobado por Neo), LEGACY_SECRET_ENVS (audit/ticket, unsubscribe, suppression, invite, PHONE_HMAC_KEY, INVITE_EMAIL_ENC_KEY), missingLegacySecrets y assertLegacySecretsPresent (solo NODE_ENV=production; registra el motivo con nombres, nunca valores, y lanza). server.ts la llama tras loadMasterKeyConfig.
- Tests: t4174 (+3: lista, falta/vacia por variable con motivo registrado sin valor, fuera de produccion/ventana cerrada); audit-secret.security (produccion valida lleva PROD_MASTER + caso sin PHONE_HMAC_KEY que no arranca); build-server tolera el aviso `[secrets]` (fallo previo de T4173).
- NO incluidas share-ip ni scene-quota (ya obligatorias por app-config). Gates: tsc 0; vitest config + build-server + audit-secret + t951/validate-secrets/t873 verdes; oracles CUMPLE; traceability 024 CUMPLE.

## 2026-12-14 T4172 IaC de argos-master-key (orden de Neo, Nivel 2) -> REVIEW (codigo; sin aplicar)
- secret_manager.tf: contenedor master_key (argos-master-key; auto replication, prevent_destroy, sin version ni valor en repo/state; carga manual por Neo con gcloud, comando en el comentario). iam.tf: run_master_key (secretAccessor argos-run) y deployer_secret_viewer_master_key (viewer). deploy-argos.yml: version numerica obligatoria (aborta), add-mask, ARGOS_MASTER_KEY=argos-master-key:<v> en EMAIL_SECRET_FLAG. cloud_run.tf: solo comentario del contrato.
- Tests: nuevo t4172-master-key-iac-024.spec.ts (3); conteos 15->16 en terraform-iam, terraform-iam-secrets, terraform-secret-manager, terraform-labels.
- terraform fmt -check OK; terraform validate OK (init -backend=false en copia del scratchpad; sin plan ni apply).
- Gates etapa 1: tsc 0; vitest 12 archivos tocados/afines verdes; oracles CUMPLE; traceability 024 CUMPLE.
- PENDIENTE (Neo): crear la version 1 de argos-master-key y el apply ANTES del despliegue; PHONE_HMAC_KEY es opcional en deploy-argos.yml pero MEDIA-1 la exige en produccion.

## 2026-12-14 MEDIA-1 deploy (PHONE_HMAC_KEY)
- deploy-argos.yml: sin version numerica de argos-phone-hmac-key aborta (exit 1) mientras master-key.ts tenga MIGRATION_WINDOW_OPEN = true (grep en el checkout); mensaje nombra PHONE_HMAC_KEY y el comando gcloud secrets versions add (sin valor). Cerrada la ventana vuelve a opcional.
- deploy-argos-workflow.spec.ts: nueva asercion de aborto (43 tests verdes) + t4172 (3). Nada debilitado: solo se anade.

## 2026-12-14 HUM-1 (orden de Neo, Nivel 2): eliminar cuenta sin exigir respaldo
- account-deletion-readiness.ts: el boton solo exige contrasena y frase; AccountPage.tsx avisa que se pierde todo y sugiere respaldo; la via Google ya no deshabilita por respaldo.
- Backend sin cambios (INV-024-001): la via con contrasena exige token; la SPA lo pide al enviar si no se descargo respaldo (descarta el archivo).
- AuthPages.tsx: aviso «Tu cuenta fue eliminada.» en /login (reason 'deleted'). Pruebas t3913, t3913b (nueva), t1220 ajustadas.

## 2026-12-14 HUM-2: «Cerrar sesión en todo dispositivo»
- UsersPanel.tsx/users-view.ts: boton, titulo y confirmacion renombrados; se eliminan el parrafo «Revocar sesiones y desbloquear...» y REVOKE_HELP (con su aria-describedby). Pruebas t3923 y t3580 ajustadas.

## 2026-12-14 HUM-3: historial de reinicios con nombre del administrador
- admin-users-use-cases.ts: QuotaResetItemView + actorName (perfil.displayName, o usuario de credencial; nunca correo). users-api.ts parsea actorName; UsersPanel usa resetActorLabel (users-view.ts).
- DESVIACION a informar: el contrato admin-users 0.2.0 (APPROVED, additionalProperties:false) NO se modifico; la respuesta lleva un campo aditivo actorName. Requiere enmienda de /architect. Pruebas t3923 y t3936 (+1 caso).

## 2026-12-14 HUM-4: backfill historico de usage_daily_counters
- Migraciones NUEVAS aditivas: SQLite 0087_usage_daily_backfill_024.sql y PG 0083_usage_daily_backfill_024.sql (paridad). Dia civil Bogota (UTC-5) desde la fecha de creacion; ON CONFLICT DO NOTHING (sin doble conteo, repetible).
- Rellena: HOUSEHOLDS_CREATED, PETS_CREATED, LINKS_VET, LINKS_CARE, CARE_ACTIONS, SCENES_GENERATED, LINKS_QR (activated_at vigente), LOGINS (sessions.created_at), EMAILS_NOTIFICATION (notification_email_dispatch). Sin origen: ACTIVE_USERS_*, EMAILS_TRANSACTIONAL/LIST, ASSISTANT_QUERIES_* (ai_usage mezcla ventanas).
- Pruebas: t4132b (nueva), conteos en postgres-pool y sqlite-repositories. PG no ejecutado contra un servidor real (solo lectura de texto y paridad).

## 2026-12-14 HUM-5: carne digital sin tres textos
- PetCardDownload.tsx / pet-card-view.ts: eliminados privacyNote, cardOffNote y noQrNote (y sus renders). Se conserva el cableado de qrCardOff en PetsPage (sin efecto visual). Pruebas t3674-ficha ajustadas.

## 2026-12-14 HUM-6: HelpCard
- Diagnostico en la app real (Playwright, 320/1024): no hay recorte por overflow; el tope max-w-[65ch] partia las lineas muy antes del borde (texto «cortado», p. ej. «…información»). Se quita (w-full max-w-none) y las descripciones pasan de text-base a text-sm. Prueba t4037 ajustada.

## 2026-12-14 HUM-7: clic en la pestaña activa
- Controladores de pestañas por URL ya no escriben si es la misma pestaña (probado, t4200). Corregido: PetsPage.onSelectContext salia a reiniciar modo/error aun en el mismo contexto (ahora retorna antes); AuthPages: pestañas Iniciar sesion/Crear cuenta no navegan a su propia ruta. t2712b ajustada.
- Hallazgo ajeno: t2462 y t3607 fallan por UsageStatsPanel.tsx / usage-stats-view.ts (bloque M, no tocados por mi); queda para oracle/morpheus.

## 2026-12-14 fix bloque M (keymaker)
- UsageStatsPanel: type=date nativo -> DateField propio (T2462). usage-stats-view STATS_INTRO: la cadena ofensora era «Bogotá» (T3607 /Bogot/i), no «nómina»; ahora «huso horario de Colombia (UTC−5)». Gates OK.

## 2026-12-14 — Revierte a5dfa10: clic en pestaña activa RECARGA (orden de Neo «b»)
- TabEnv.navigate opcional (web y admin): selectTab/selectSub sobre la activa navegan al mismo URL (window.location.assign); PetsPage.onSelectContext y AuthPages recargan. Inactivas sin cambio.
- t4200 y t2712b ajustados. Gates: tsc, vitest (7 suites, 327), oráculos, trazabilidad 024 OK. Playwright en /login: clic en «Iniciar sesión» activa destruyó el contexto y perdió marcador window (recarga).

## 2026-12-14 — fix(024) recarga sin #fragmento y scroll arriba (orden de Neo)
- Causas: navegar a la misma URL con #ancla no recarga; el navegador restauraba el scroll; el cambio de pestaña conservaba el scroll (PetDashboard, T2814).
- Nuevo `web/reload-at-top.ts` (sin fragmento, scrollRestoration manual, scrollTo(0,0)); usado por use-url-tab-state, PetsPage, AuthPages; copia inline en admin-url-tab-state. Hooks y PetDashboard suben al inicio al cambiar de pestaña; el ancla #cuidados/#registros la reaplica PetsPage después.
- Tests t4200, t2712b, t4096, t2814 ajustados. NOTA: t2814/REQ-CLI20-003 (conservar scroll) queda superado por la orden de Neo; spec no tocada.
- Playwright /login#algo: clic en pestaña activa -> URL sin #, marcador JS borrado (recarga real), scrollY 0.

## 2026-12-14 — Barra superior: enlace de la pagina actual recarga y sube (orden de Neo)
- AppShell: logo, 6 NavLink y «Perfil» llaman reloadIfSameRoute (nuevo en reload-at-top.ts); mismo pathname+search => preventDefault + reloadAtTop; otro destino => react-router normal. Test t4201. Gates tsc/vitest dirigido/oracles/trazabilidad OK. Sin verificacion en navegador.

## 2026-12-14 — Aclaracion de Neo: recarga/subida SOLO en pestañas superiores
- Pestañas INTERNAS revertidas al estado previo a 14e26a3 (use-url-tab-state web, PetsPage.onSelectContext, PetDashboard con planTabScroll/T2814, AuthPages): sin recarga ni subida al inicio. Superiores intactas (AppShell fd2a942). Portal /admin (admin-url-tab-state) NO tocado: se trata como superior (duda para Neo).
- Tests: t4200 reescrito; t2712b, t2814, t4096 restaurados; t4096 patron del logo admite onClick (roto por fd2a942).

## 2026-12-14 — Cursor de mano global (orden de Neo)
- Regla `@layer base` con `:where(...)` (especificidad 0) en web/styles.css y admin/styles.css: button, [role=button], a[href], summary, input[type=file], label con checkbox/radio; excluye :disabled y aria-disabled. ::file-selector-button con pointer (not-allowed si disabled).
- Prueba tests/unit/presentation/t4300-cursor-mano-controles-024.spec.ts. Verificado en Chromium (Playwright, CSS compilado): file, file-selector-button, button, a = pointer; disabled = default.

## 2026-12-14 — Barra superior: misma ruta solo sube al inicio (orden de Neo)
- reloadIfSameRoute ahora llama scrollToTop() (window.scrollTo(0,0)); sin location.assign. reloadAtTop queda solo para pestañas internas. t4201 ajustado; t4200 intacto (cubre pestañas, que siguen recargando).

## 2026-12-14 — AppShell: scroll arriba al cambiar de pathname
- Efecto en AppShell (prevPathname + window.scrollTo(0,0), omitido con #ancla; solo pathname, no search). t4201 lo afirma.

## 2026-12-14 — Bump 1.5.0 y Novedades 1.5.0 publicadas (orden de Neo)
- package.json 1.4.0 -> 1.5.0 (solo version). Pines: tests/unit/version-unica-015.spec.ts (1.5.0, v1.5.0 en pies) y hash SHA-256 de package.json en t778 (11fe8aec...). t3767 usa fixture propio, sin cambio.
- content/novedades.json: entrada 1.5.0 (15 items nuevos incl. los 4 condicionales entregados; Próximamente de Fundaciones/Adopción); 1.4.0 intacta.
- Pruebas dirigidas 9 archivos / 81 tests verdes; tsc, verify-oracles, verify-traceability 024 CUMPLE. Sin test:gate.

## 2026-12-14 Keymaker — Novedades 1.5.0 recortada (orden de Neo)
- content/novedades.json: 8 ítems en «Qué hay de nuevo», 3 breves en «Próximamente»; sin pines que cambiar.
- Pruebas dirigidas Novedades/t3715/t3767/t3768 OK; tsc, oracles y trazabilidad 024 CUMPLE. Commit 46f1a52.

## 2026-12-14 Keymaker — Novedades Próximamente naturales (orden de Neo)
- content/novedades.json: quitado "Cuando esté…" (1.3.0, 1.4.0) y "Estamos trabajando en…" (1.5.0); frases naturales.
- Pin t4114 ajustado (ya no exige prefijo "Cuando esté"; prohíbe ambos giros).
- Gates: tsc, verify-oracles, verify-traceability 024 CUMPLE; vitest novedades + t3715 UI + t3767 unit OK.

## 2026-12-14 Keymaker — Evidencia estricta 024 (orden de Neo, rigor SDD completo)
- Anclados 101 IDs (53 -> 154/163) añadiendo IDs a líneas @implements existentes en 36 archivos de src/ y a títulos it() en ~31 specs de tests/ (sin tocar lógica, gate, spec, tasks, contracts ni generated).
- Quedan 9 sin ancla, para decisión de Neo: EDGE-024-006, EDGE-024-024 (retirados por D24-04), EDGE-024-023 y EDGE-024-038 (sin prueba/implementación real), NFR-024-001/002/003/005 y SC-024-014 (proceso [GOV]/[HUM]).
- Gates: tsc OK; verify-oracles CUMPLE (0 débiles); vitest dirigido 31 archivos 282/282; trazabilidad estricta 024 FALLA solo por los 9 IDs listados. Sin commit.

## 2026-12-14 — EDGE-024-023 (T3936) y EDGE-024-038 (T3960)
- `ResetUserQuotaUseCase`: ya serializado por la unidad de trabajo (SQLite cola + `BEGIN IMMEDIATE`; PG `pg_advisory_xact_lock`); solo se anotó `@implements EDGE-024-023` (sin cambio de lógica).
- Prueba de concurrencia real (dos `resetQuota` con `Promise.all`) en t3936-gestion-usuarios-bloque-b-024.api.spec.ts: historial 5->0 y 0->0, cuota 0.
- Prueba EDGE-024-038 en t3962-doble-consumo-ticket-024.api.spec.ts: tras purgar la sesión el ticket vuelve a validar APPROVED (comportamiento = spec). tsc 0, oráculos 0 débiles, traza estricta 024 CUMPLE.

## 2026-12-14 22:49 — T4205 test:gate Feature 024
- Corrida única de `npm run test:gate`: exit 1; vitest 15 archivos / 20 tests fallidos, 14922 pasados, 742 saltados.
- Acta: claude/acta-keymaker-T4205-2026-12-14.md; salida: claude/acta-keymaker-T4205-testgate-024-2026-12-14.txt.
- Sin cambios de código, sin commit, sin [x] en tasks.md. Reportado a Morpheus.

## 2026-12-14 — T4205 triaje de fallos del test:gate (keymaker, sin commit)
- G1 (admin importaba web/DateField): copia propia en admin/ (DateField, CalendarDialog, date-segments, date-calendar, civil-days; reloj = systemClock); UsageStatsPanel la usa. G3: `reload-at-top.ts` base URL `tipi.invalid`. G9: master-key.ts `report` por defecto con redactSecrets. G10: account-credentials-use-cases.ts mensaje fijo (la clave queda en el 3er argumento).
- Specs dirigidos de G1/G3/G9/G10 + calendario + master-key: 12 archivos, 170 tests en verde; `npx tsc --noEmit` = 0.
- No corregidos (la prueba esta desfasada o no se pedia tocar): G2 t1525 (falta registrar contrato admin-usage-stats-0.1.0 y admin-users 0.2.x en la prueba), G4 (offset -46 -> -47 por `email.cost_micro_usd_per_email`), G5 (spy cuenta userActivity.touch/usageCounters.increment), G6/G7/G8/G11 (ver reporte). No se corrio test:gate (la autorizacion llego solo por el coordinador).

## 2026-12-14 — T4205 corrida r2 del test:gate (keymaker, sin commit)
- Orden de Neo: G2/G4/G5/G7 pruebas actualizadas (t1525 lee admin-users-0.2.0 y admin-usage-stats-0.1.0; offset -47; spies excluyen userActivity/usageCounters; t3263 con v47). G8: co-ownership-use-cases.ts:381 usa isPrincipalOfPet (sin excepcion semgrep). G6: t556 x2 toman la cookie argos_session (el login emite tambien el borrado del ticket). G11: backup-chaos hace una peticion autenticada de calentamiento antes de la linea base (last_active_at/contadores 024).
- Dirigidos + tsc 0 en verde; gate r2: EXIT=1. 1170 archivos pasan, 5 saltados; 14942 tests pasan, 0 fallan. Unica causa: cobertura de ramas 94.91% (13397/14115) < 95% (faltan 13 ramas). Salida: claude/acta-keymaker-T4205-testgate-024-2026-12-14-r2.txt

## 2026-12-14 — T4205 corrida r3 VERDE (keymaker, sin commit)
- Specs nuevos de ramas: t4205-credenciales-ramas-024.spec.ts (account-credentials 12 -> 1 ramas sin cubrir) y t4205-guarda-baja-ramas-024.spec.ts (admin-user-deactivation 7 -> 0). tsc 0.
- `npm run test:gate` r3: EXIT=0; 1172 archivos / 14953 tests pasados, 0 fallidos; ramas 95.04 % (13445/14146). Acta actualizada.

## 2026-12-15 — T4174 al 100% (HKDF 9/9) y ventana cerrada (keymaker, sin commit)
- Orden de Neo: deuda HKDF residual rechazada. `server.ts` deriva `audit`, `share-ip` y `scene-quota` de la maestra (`derivedKeyring`, k1); `app-config.ts` ya no exige `ARGOS_AUDIT_HMAC_SECRET` ni `ARGOS_SCENE_QUOTA_HMAC_SECRET` (si vienen, se valida su formato); `startServer` ya no lee `ARGOS_SHARE_IP_HMAC_SECRET`. `MIGRATION_WINDOW_OPEN = false`.
- Pruebas: nuevo `tests/unit/config/t4174-hkdf-audit-share-quota-024.spec.ts`; actualizadas deploy-argos-workflow, t4174-migracion, app-config-audit-secret, t2420. Deuda quitada de inbox-feature-025 y handover. T4174 = REVIEW.
- Etapa 1: tsc 0, verify-oracles CUMPLE, traceability 024 CUMPLE; 8 specs dirigidos 201 tests verdes. Lanzando test:gate -> claude/acta-keymaker-T4174-testgate-024-2026-12-15.txt.

## 2026-12-15 — T4174 gate r2 VERDE (keymaker)
- test:gate r2 T4174 (orden Morpheus): EXIT=0; 1173 archivos / 14961 tests pasan, 0 fallan, 5 archivos y 742 tests saltados; ramas 95.04% (13449/14150). Etapa 1 previa: tsc 0, oracles CUMPLE, traza 024 CUMPLE. Acta: claude/acta-keymaker-T4174-testgate-024-2026-12-15-r2.txt. Sin commit ni [x].
