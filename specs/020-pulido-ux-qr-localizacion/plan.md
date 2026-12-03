# Implementation Plan: Pulido UX, QR/Medios y Localización (Feature 020)

**Estado**: `LOCKED` (firmado por Neo, Nivel 2, T2704) · **Spec**: `spec.md` · **Tasks**: `tasks.md` · **Input**: `claude/inbox-feature-020.md` (`[GH:#133]` `[GH:#134]` `[GH:#135]` `[GH:#136]` `[GH:#142]` `[GH:#143]`)

## Resumen técnico
Mayoría de cambios en `src/presentation/web/` y `src/presentation/admin/` (React + Vite + Tailwind v3, sin dependencias nuevas). Toca servidor en cinco puntos acotados, todos con contrato **incremental** (archivos nuevos en `contracts/`, sin editar 001..019):
1. Escena sin mascotas: guarda en `scene-use-cases.ts` + `ERR-SCENE-NO-PETS` (`[GH:#133]`).
2. Foto de la mascota en la ficha pública del QR: `GET /emergency/{token}/photo` y campo `photoUrl` (`[GH:#134]`).
3. Eliminar foto de «Acerca de»: `DELETE /admin/about/photo` (`[GH:#135]`; la foto de perfil ya tiene `DELETE /account/avatar` de 011).
4. País detectado: `GET /account/country-hint` desde `CF-IPCountry` sin IP; y `occurredTimeZone` del síntoma (`[GH:#136]`, según `Q20-01`).
5. Invitar por correo: variante `email` del cuerpo de invitación de Tipi y de co-propiedad, con `202` neutro (`[GH:#143]`).

## Constitution Check
- Capas (INV-ARCH): presentación sin imports hacia `domain`/`infrastructure`; las reglas (sin mascotas, país, correo) viven en `application`/`domain`, los adaptadores HTTP solo traducen.
- SDD: contratos nuevos `DRAFT 0.1.0`, `additionalProperties: false`, sin tocar `LOCKED`; el estado lo fija solo Neo.
- Nivel 2: **0 dependencias externas nuevas** (zoom/pinch con Pointer Events propios; zonas con `Intl.supportedValuesOf`; tooltips propios). Si un bloque exige una librería, escala a Neo.
- Cero *Dead UI*: ningún control sin respaldo funcional.
- Lecciones vigentes: sin `api = create*Api()` por defecto en props; puertos aislados `E2E_API_PORT`/`E2E_WEB_PORT`; sin `pkill`; barridos con `bash -c`; listas blancas de seguridad (`ui-invitation-logs.security.spec.ts`) solo se amplían; regla S-3 (límites en memoria ×2 con `max_instance_count = 2`).

## Decisiones de arquitectura (AD-20-NN)
- **AD-20-01 Diagnóstico antes de corrección**: los bugs de causa no evidente (`T2713` foto del hogar, `T2720` alertas, `T2773` foto de perfil, `T2811` edición de desparasitaciones) abren con una tarea `[LOCAL]` de reproducción y causa raíz; la corrección va en la tarea siguiente con prueba de regresión que falla primero.
- **AD-20-02 E antes que B..F**: `[GH:#142]` fija en el bloque E el cascarón móvil (cabecera, menú de perfil, `Button` con tamaño compacto y escala). B, C, D y F solo consumen esos tokens/variantes, para no rehacer botones por pantalla.
- **AD-20-03 Insignia Beta**: constante única `BETA_LABEL = 'Beta'` en `brand.ts` (web y admin); se dibuja en `AppShell`, `PublicHeader`/`LegalLayout` y el cascarón de `/admin`, como `<span>` con `aria-label="Plataforma en fase Beta"`; no es interactiva.
- **AD-20-04 Escena sin mascotas, doble guarda**: la UI deshabilita el botón con motivo (`blockedReason = NO_PETS`) y el servidor rechaza con `409 ERR-SCENE-NO-PETS` tras permisos y `ERR-SCENE-DISABLED` y **antes** de consentimiento, cuota y generador. El conteo usa las mascotas vivas asignadas al hogar con el mismo filtro del snapshot de escena (excluye `DECEASED`). `ERR-SCENE-NO-PETS` entra a una versión generada nueva posterior a v41 (T2709); `scene-use-cases.ts` hoy usa `DomainError` de `generated/v34` (congelado): T2709 fija la clase que lo lanza.
- **AD-20-05 Foto en el QR público**: ruta nueva `GET /emergency/{token}/photo` (misma guarda y `404` uniforme que `GET /emergency/{token}`, mismo contador por IP; modifica el enrutado de 012 `singleSegment()` admitiendo solo el segmento literal `photo` y sus pruebas SC-012-125/126), solo la foto principal; se sirven bytes saneados al subir (legadas: saneado con `image-metadata-stripper` sin decodificar píxeles, caché acotada, falla cerrado); `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'`, `Content-Disposition: inline`. Consentimiento/aviso: `Q20-07`. La vista pública añade `photoUrl` (`string | null`, siempre `/api/emergency/<token>/photo` relativa; nunca ids). El token ya va en la ruta pública vigente; no se agrega al log (hash vigente).
- **AD-20-06 Eliminar fotos**: perfil de usuario reutiliza `DELETE /account/avatar` (UI nueva «Eliminar foto» con `AlertDialog`); «Acerca de» añade `DELETE /admin/about/photo` con `If-Match` reutilizando el patrón de `PutAboutPhotoUseCase` (referencia anulada en la transacción, `mediaQueue.enqueue(key,'DELETE')` y purga tras confirmar), `version` incrementa, auditoría `ABOUT_PHOTO_DELETE` sin valores, responde 200 con vista y `etag`; idempotente sin foto tras validar `If-Match`. Borrado lógico inmediato, físico por cola.
- **AD-20-07 Badge de estado**: función pura `heroStatusBadge({ lifeStatus, emergencyCardOn })` en `view-model.ts` con prioridad `En memoria` > `Emergencia activa` > `Perfil activo`, probada de forma exhaustiva (tabla de verdad).
- **AD-20-08 Pestaña QR**: `PetSection` gana `'qr'` tras `'album'`; `URL_TAB_TO_SECTION` gana `qr`; `?tab=compartir` sigue válida; el contenido de `EmergencyCard` se monta solo en `qr`. Sin cambios de permisos: solo quien hoy ve el QR lo ve.
- **AD-20-09 Lightbox**: zoom/pan con Pointer Events y `wheel` (mínimo 1×, máximo 4×, paso 0,5×), `touch-action: none` en la imagen con zoom, doble toque/clic alterna 1×/2×, navegación por flechas, descarga con `Blob` + `<a download>` y revocación diferida (lección PR #102). Sin librerías.
- **AD-20-10 Tamaño de foto de perfil**: se reutiliza el mismo visor y la misma URL de resolución que las mascotas; si el fallo no se reproduce (T2773), se deja una prueba de regresión y se cierra como «no reproducible».
- **AD-20-11 Álbum**: constante de tanda = `min(10, cupo)`; el tope sale de `getAlbumLimits` (no se cablea 10). El nombre de archivo sigue guardándose, solo se oculta en tarjetas (cambio de presentación).
- **AD-20-12 `InfoTip` único**: componente `InfoTip` (botón de ayuda, `aria-expanded`, `aria-describedby`, clic/tap/teclado, `Esc` y clic fuera) reutilizado en Solicitudes (D) y Cuidadores (F). Panel con `role="note"` ancho máximo dentro del viewport en 320 px.
- **AD-20-13 Zona horaria**: `browserTimeZone()` (con respaldo `America/Bogota`, `EDGE-020-004`) y `TimeZoneSelect` (IANA buscable) en módulos puros; el servidor valida `occurredTimeZone` contra la lista IANA vigente en tiempo de ejecución (`Intl.supportedValuesOf`), no con un enum cableado. Solo el flujo de síntomas y los textos que hoy fijan Bogotá en la **vista del usuario** cambian; las cuotas de escena y los sellos del servidor siguen en `America/Bogota` (fuera de alcance).
- **AD-20-14 País detectado**: `GET /account/country-hint` lee `CF-IPCountry`; acepta solo `^[A-Z]{2}$` distinto de `XX`/`T1`; la aplicación nunca lee `req.ip` ni `X-Forwarded-For` para esto; respuesta `{ country: 'CO' | null }`, `no-store`, `X-Argos-Request` obligatoria, limitador por usuario **nuevo** para `/account` (no existe uno). La cabecera es de confianza donde `X-Origin-Verify` es obligatorio (production/staging, 018); en dev/test solo ordena un selector.
- **AD-20-15 Invitación por correo**: el cuerpo de `inviteMember` y `inviteCoOwner` acepta `username` **o** `email` (`oneOf`, objeto cerrado). El correo se normaliza (trim, minúsculas, NFC) y se resuelve SOLO con `findVerifiedByEmail` (índice único parcial; `listByEmail` no es único); sin titular verificado = inelegible con el mismo `202` neutro e igualado. No se envía correo. No se escribe el correo en log, auditoría, invitación ni notificación y **no se sella** en co-propiedad con varios propietarios (solo `targetUserId`; inelegible = texto genérico), sin DDL. `Q20-04 = 2` sustituiría esto y exige nueva revisión de `/trinity`.
- **AD-20-16 Cabecera estática en móvil**: `sticky` se aplica solo con `md:` (CSS); el panel de notificaciones se ancla al `<header>` con posicionamiento relativo, no `sticky` (ajuste de 016 T2274).
- **AD-20-17 Escala de botones**: `Button` gana `size: 'md' | 'sm'`; `sm` = `text-sm`, `px-4`, `min-h-9` visual con área táctil efectiva ≥ 44 px en móvil (`before:` expandido o `min-h-11 md:min-h-9`); las cuatro acciones de la ficha usan `sm`.
- **AD-20-18 Scroll estable en pestañas**: el cambio de pestaña no usa `scrollTo(0,0)`; se guarda `window.scrollY` antes y se restaura tras el render, y el contenedor de pestañas tiene `min-height` heredada de la anterior hasta montar la nueva.
- **AD-20-19 Trazabilidad**: `verify-traceability.sh` y `compile-contracts.sh` ganen `--feature 020` (`OWNED_020`, catálogo propio con 1 código, evidencia de código informativa hasta el cierre, `SDD_STRICT_EVIDENCE=1` solo en el cierre).

## Estructura de bloques y orden
`Fase 0 (T2700..T2709)` → `E #142 (T2730..T2742)` → `A #133 (T2710..T2724)` → `B #134 (T2750..T2760, T2755a)` → `C #135 (T2770..T2784)` → `D #136 (T2790..T2801)` → `F #143 (T2810..T2823)` → `Cierre (T2850..T2857)`.
Orden de ejecución real: Fase 0, **E**, A, B, C, D, F, Cierre (el cascarón de E antes que `Beta` T2715). Dependencias duras: T2709 (contratos sin `Q20-01`) antes de cualquier tarea de servidor; E antes de A(T2715), B, C, D, F; `InfoTip` (T2791) antes de T2819; T2708/T2801 (sobre 3.5.0) solo tras `Q20-01`. T2700 y T2701 corren en paralelo.

## Agentes por bloque
- `/trinity`: superficie nueva (QR público con foto, borrado de fotos, `country-hint`, invitar por correo, guarda de escena). Revisión de contratos en T2700 y validación al final de B, C, D y F.
- `/rama`: datos y borrado (T2701; fotos eliminadas, `occurredTimeZone` y respaldo, correo como dato personal).
- `/sati`: acta de fidelidad visual por bloque con UI (prototipos solo de cabecera móvil, pestaña QR y lightbox, aprobados por Neo en T2732).
- `/mifune` revisa el plan (T2702); `/mouse` valida la spec **una sola vez** (T2703); `/oracle` audita cada bloque con los 4 gates de etapa 1 y el cierre con la etapa 2.

## Compuertas (CLAUDE.md §7)
- Bloques intermedios: `npx tsc --noEmit`, `vitest run <specs del bloque>`, `bash scripts/verify-oracles.sh`, `bash scripts/verify-traceability.sh --feature 020`. **Sin** `test:gate`.
- Cierre (T2854, una sola vez): `npm run test:gate`.
- Auditoría: sin rondas por hallazgos BAJA/INFO; revalidación corta solo por CRIT/ALTA/MEDIA que cambie código o contrato.

## Riesgos
- **R20-01** Pruebas que fijan textos renombrados («Parámetros», «Perfil activo», mensaje de álbum lleno, `Hora de Bogotá`): se actualizan solo esas aserciones, con justificación.
- **R20-02** Oráculos de conteo de endpoints/acciones de auditoría (010/011/012): cada endpoint nuevo actualiza los suyos en la misma tarea (NFR-020-004).
- **R20-03** Cambio de modelo de datos y de respaldo (`Q20-01`): si Neo elige B, T2708 y T2801 se replantean; hasta responder solo ellas quedan bloqueadas (T2793, de cliente, y el resto avanzan).
- **R20-04** Exposición pública de la foto: depende de que la re-codificación sin metadatos ya exista para fotos de mascotas (T2755a lo verifica; si exige un pipeline nuevo, escala a Neo).
- **R20-05** `CF-IPCountry` solo existe tras Cloudflare con la transformación activa (`Q20-06`); sin ella, `country: null` (respaldo por locale).
- **R20-06** Pantallas grandes (`HouseholdsPage`, `AccountPage`, `PetDashboard`) con muchos cambios de A, E, B y F: tareas por sección; `[LOCAL]` de línea base por bloque.

## Fuera del plan
Envío de correos, alternativas A/B de la barra superior, campo `photoCaption` separado (salvo `Q20-02 = 2`), zonas horarias de plataforma, migraciones de DDL (no se prevén: `occurredTimeZone` vive en `data` JSON como `occurredTime`; correo ya indexado).
