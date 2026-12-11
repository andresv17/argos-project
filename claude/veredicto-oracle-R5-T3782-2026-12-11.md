# Veredicto /oracle — R5 otras acciones con correo (T3782) — 2026-12-11

- **Feature 023, Bloque F, sub-bloque R5** (T3767, T3768, T3769; auditoría T3770 de `/lock`).
- **Commits verificados:** `3cf297d`, `cbcc256`, `42769e5`, `737ae70`, `476ba54`, `152c326` (`git show --stat`).
- **Veredicto: PASS CON CONDICIONES** (0 CRIT, 0 ALTA, 0 MEDIA nuevas bloqueantes). Tres condiciones abiertas que no son fallo técnico de R5: M-05 (firma de `admin-novedades-notice` 0.1.0), M-02 y M-03 (decisiones de Neo). No marca `[x]`; no push.

## Conteo

| Nivel | Cantidad |
|---|---|
| CRIT | 0 |
| ALTA | 0 |
| MEDIA | 0 nuevas. 3 heredadas de `/lock` quedan como condiciones abiertas no bloqueantes (M-02, M-03, M-05) |
| BAJA | 3 heredadas (B-01..B-03), aceptadas |
| INFO | 5 |

## Gates de etapa 1 (CLAUDE.md §7; sin `test:gate`, sin suite completa)

| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | exit 0, sin salida |
| `vitest run` dirigido (15 archivos: t3767 unit y api, t3768 api, t3755, t3753, t3752, t3754, t3761 api y persistencia, t3765, t1810, t3519, t2651, notification-emission-016, notifications-016; `maxForks 2` por `vite.config.ts`) | 15/15 archivos pasan; 206 pasan, 17 omitidos, 0 fallos |
| `bash scripts/verify-oracles.sh` | 1231 archivos, 0 oráculos débiles: CUMPLE |
| `bash scripts/verify-traceability.sh --feature 023` | 179/179 IDs de la 023 mapeados; pureza 0 violaciones: CUMPLE |

El acta de T3770 existe: `claude/informe-lock-T3770-r5-2026-12-11.md` (prueba local de T3782).

## Higiene de commits

- `contracts/**` y `src/generated/**`: ninguno de los seis commits los toca (`git show --stat`). Los únicos cambios de `contracts/` en el rango son los de `546f5db` y `a477109` (`/architect`, DRAFT), fuera de la lista pedida.
- Alcance de archivos: `3cf297d` (8 archivos de dominio, aplicación y pruebas), `cbcc256` (10 archivos), `42769e5` (Política §12 + fixture + sha de t3519), `476ba54` (`novedades-notice.ts` + t3768), `737ae70` y `152c326` (solo bitácoras y bus). Sin archivos ajenos: no hay señal de `git add -A`.
- Claves: búsqueda de `api_key`, `secret`, `password`, `sk_`, `re_...` en las líneas añadidas de `src/` del rango: sin coincidencias.

## (a) Plantillas y mapa tipo -> plantilla frente a `email-transactional-0.1.3` (APPROVED, firma de Neo 2026-12-11)

Conforme. Contraste de `src/domain/email/notification-templates.ts` con el contrato (líneas 64-72 y `x-sdd-derived` (i), (j), (k)):
- Las 8 plantillas NOTIFICATION coinciden en tema y campos: `INVITE_EXISTING_USER [username, inviteKind, appLink]`, `CHIP_CLAIM_RECEIVED`, `DISPUTE_OPENED` y `DISPUTE_RESOLVED [username, petName, appLink]`, `VACCINE_DUE_SOON`, `DEWORMING_DUE_SOON`, `CARE_ROUTINE_OVERDUE`, `CARE_LINK_EXPIRING [username, petName, occurredAt, petLink]`. `NEWS_PUBLISHED` (LIST) vive en `news-template.ts` con `[username, version, headline, newsLink]`.
- Mapa `TEMPLATE_OF_NOTIFICATION_TYPE`: `CO_OWNER_INVITE_RECEIVED` y `HOUSEHOLD_INVITE_RECEIVED` -> `INVITE_EXISTING_USER` con `inviteKind` CO_OWNER/HOUSEHOLD; los otros 9 tipos uno a uno; un tipo fuera del mapa devuelve `null` y no se envía ni reserva.
- El despachador solo rellena claves del catálogo: `notification-email-dispatch.ts:70-77` itera `NOTIFICATION_TEMPLATE_CATALOG[type].fields`; no hay campo de microchip, valor o nombre de vacuna, dosis, contraparte, invitador, hogar ni dato del lector. `INVITE_EXISTING_USER` no recibe `petName` aunque 016 lo tenga.
- Los textos ACTION_REQUIRED son genéricos y el botón apunta a `/solicitudes`; los enlaces fallan cerrado si no nacen del origen de la app (`requireOwnLink`).

## (b) Deduplicación y fallo cerrado

Conforme.
- Clave de 016 reservada con `INSERT ... ON CONFLICT DO NOTHING` (`notification-email-dispatch.ts:85`).
- Ventana `W:<plantilla>:<mascota>:<vencimiento>` solo en los cuatro recordatorios (`:83`, `REMINDER_TEMPLATES`), en la misma transacción que la clave de 016 (`:84-87`).
- `CARE_LINK_EXPIRING` sin `emailCareLinkId` (o sin `petId`) devuelve `null` (`:60-62`), y un enlace revocado, vencido o inexistente al entregar tampoco sale (`:63-64`). Emisor `notification-emitter.ts:102` y barrido `notification-sweep.ts:83` fijan el id.
- Cuenta no ACTIVE, correo no verificado, tema apagado (recargado al entregar) y modo distinto de `ALL`: no sale (`:54-59`).
- Supresión con alcance `MARKETING` (`:69`), coherente con la Política §12 (C-1, `42769e5`).
- Cubierto por `t3767-plantillas-r5-023.spec.ts` y `t3767-correo-tipos-r5-023.api.spec.ts` (verdes).

## (c) Envío de Novedades

Conforme (`src/application/use-cases/novedades-notice.ts`).
- Exige `SUPER_ADMIN` (`:62`), cuerpo cerrado con `confirm: true` (`:48`, `:53`) y modo `ALL` antes de empezar (`:67-68`).
- **M-01 cerrada** (`476ba54`): el modo se relee antes de cada destinatario (`:87-93`); si deja de ser `ALL`, registra auditoría, avisa en el log y lanza `ERR-INV23-SENDING-PAUSED`; los ya enviados quedan reservados. Prueba `t3768 ... M-01` (línea 139) verde.
- **M-04 cerrada** (`476ba54`): al llegar al límite de escaneo se consulta si quedan suscritos y se informa `capReached` (`:103-108`). Prueba `t3768 ... M-04` (línea 153) verde.
- Tope: cuenta solo correos enviados (`:83-86`); repetir la misma versión no duplica (reserva `NEWS_PUBLISHED:<version>`, `:134`).
- Destinatario: `subscribed = 1` con `consent_at <> ''` en SQLite (`sqlite-email-lists-repository.ts:15`) y Postgres (`postgres-email-lists-repository.ts:26`); nueva comprobación de `NOVEDADES` y cuenta ACTIVE (`:120-122`); correo principal verificado (`:124`); supresión `MARKETING` (`:128`).
- Baja: `listUnsubscribeHeaders` solo con URL https y, con `requireUnsubscribe`, sin enlace válido el aviso no sale (`:129-131`); pie de baja de lista.
- Auditoría sin datos personales: `objectRef: news:<version>` (`:90`, `:111`).

## (d) Ruta HTTP de Novedades inexistente (condición, no fallo de R5)

`src/infrastructure/http/routes/use-cases.ts:244-245` instancia el caso de uso sin ruta montada, declarado en el comentario. Ningún contrato APPROVED declara el endpoint: `admin-novedades-notice` 0.1.0 y `email-transactional` 0.1.4 están en DRAFT (`546f5db`). **Condición pendiente (M-05):** la firma de Neo de `admin-novedades-notice` 0.1.0 y el montaje de la ruta por `/keymaker`. El ítem no bloquea esta validación técnica; REQ-INV23-028 queda con el caso de uso y sus pruebas verdes, pero sin disparo operable desde la app hasta ese montaje. Deberá revisarse en T3776 (R1..R6 consolidados).

## (e) Decisiones de Neo (no bloquean)

- **M-02 (decisión de Neo):** `CARE_ROUTINE_OVERDUE` usa `occurredAt = dueAt` (instante exacto, `notification-sweep.ts:124-125`), de modo que dos rutinas de la misma mascota vencidas el mismo día a horas distintas envían dos correos (`notification-email-dispatch.ts:83`). El comentario del módulo (`:10`, «dos objetos del mismo dia no duplican») no coincide para esa plantilla; sí coincide para vacunas y desparasitaciones (medianoche de Bogotá). Decidir ventana: instante exacto o día civil de Bogotá.
- **M-03 (decisión de Neo / `/architect`):** la purga de 45 días de `notification_email_dispatch` (`maintenance-use-cases.ts:516`; `sqlite-notification-email-repository.ts:14`) también borra las reservas `NEWS_PUBLISHED:<version>`; pasados 45 días un reenvío repetiría la versión. El contrato 0.1.4 DRAFT define la reserva; falta decidir exclusión de la purga o tabla propia.

## Hallazgos heredados aceptados (BAJA)

- B-01 ventana entre comprobación y envío en el canal de notificaciones (`notification-email-dispatch.ts:53-89`).
- B-02 baja de suscripción entre el recheck y el envío en Novedades (`novedades-notice.ts:120`, `:134-135`).
- B-03 reserva antes del envío: un fallo del proveedor no se reintenta (`novedades-notice.ts:134-135`; `notification-email-dispatch.ts:85-89`); documentar en el runbook.

## INFO

- I-01 La comparación de caducidad de enlaces (`notification-email-dispatch.ts:64`) es por cadena; el reloj entrega ISO UTC canónico (`system-clock.adapter.ts:43-45`), por lo que la duda I-09 de `/lock` queda resuelta para el reloj del sistema.
- I-02 El tope es por invocación, no por versión; cada repetición avanza otros `cap` correos nuevos.
- I-03 Un valor inválido del tope cae al defecto 500 sin aviso (`email-lists.ts:96`).
- I-04 Salida de pruebas de `t1810` imprime advertencias de React (`act`/DOM anidado) sin fallo; preexistente, fuera de R5.
- I-05 `152c326` y `737ae70` solo tocan bitácoras y bus; coherentes con la regla de Write-Ahead Log.

## Siguiente paso

R5 queda validado técnicamente. Neo: firmar `admin-novedades-notice` 0.1.0 y `email-transactional` 0.1.4 (M-05), decidir M-02 y M-03, y marcar `[x]` de T3767..T3770 y T3782 cuando corresponda. El bump C-3 de versión sigue siendo condición de cierre de la feature. No se corrió `test:gate`.
