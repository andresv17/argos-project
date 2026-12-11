# Plan de ampliación del Bloque F al alcance completo de #76 (PROPUESTA)

Autor: /architect · 2026-12-11 · Estado: PROPUESTA (no toca spec.md ni tasks.md; nada firmado; sin `[x]`).
Origen: Neo anuló el recorte D23-01 A; el Bloque F debe cubrir todo lo que pide el Issue #76 (`gh issue view 76`, solo lectura).

## 1. Cobertura actual frente al Issue #76

| Issue #76 | Estado en spec.md / tasks.md |
|---|---|
| §1 Invitación por correo (token hash, 202 neutro, pendientes/reenvío/revocar, registro del invitado, PENDING «Invitado por X») | CUBIERTO (REQ-INV23-001..011; T3620..T3638) |
| §3 Verificación de correo de registros nuevos | CUBIERTO (D23-19; T3810..T3812; solo registros nuevos) |
| Control de abuso: tope de invitaciones, limitador por IP, pausa en caliente, sin tokens en logs, puerto + adaptadores, DNS/SPF/DKIM/DMARC | CUBIERTO para invitaciones y verificación (REQ-INV23-009..011; T3630, T3637). Falta extenderlo a los endpoints nuevos y el modo «solo críticos» |
| §2 Restablecimiento de contraseña | FALTA |
| §3 Correo de aprobación/rechazo al usuario; correo al administrador (`ARGOS_ADMIN_EMAILS`) con pendientes; avisos de seguridad (cambio de clave, vinculación de Google, eliminación de cuenta) | FALTA |
| §4 Canal de correo en preferencias de notificaciones (todo apagado salvo QR) | FALTA |
| §5 Listas de suscripción, baja RFC 8058, `/baja-correo`, `POST /api/email/unsubscribe`, rebotes y quejas | FALTA |
| §6 Correo al invitar a existentes (Manada, co-propiedad, cuidador), recordatorios sanitarios y de cuidador, microchip y disputas, lista de Novedades | FALTA |

## 2. Requisitos faltantes: clasificación, contrato y tareas

Numeración nueva: **T3735..T3789** (rango libre; verificado contra tasks.md, spec.md y plan: no colisiona con T3670..T3734 ni T3790..T3829). Requisitos propuestos: REQ-INV23-012..030 (a numerar en spec.md).

### R1. Restablecimiento de contraseña por correo (Issue §2) — tipo: restablecimiento de contraseña
- Qué falta: `POST /api/auth/password-reset/request` (202 neutro, limitador por IP y correo), `POST /api/auth/password-reset/confirm`, token opaco de un solo uso, solo hash SHA-256, vigencia 15–30 min (propuesta 30, editable en Parámetros), enlace `/restablecer-clave#<token>` (en fragmento, regla 015), política de contraseñas vigente, al confirmar: consumir token, revocar todas las sesiones y enviar aviso de cambio. Cuentas solo-Google: sin filtrar estado en HTTP; el correo explica «ingresa con Google» (decisión de Neo). Habilita el enlace «Recuperar acceso» que D23-19 condiciona a este flujo.
- Contrato nuevo: `auth-password-reset` 0.1.0 (DRAFT). Amienda menor `auth-registration` (solo si el login muestra «Recuperar acceso»; sin cambio de esquema). Errores en `error-catalog` 0.2.6: `ERR-AUTH23-RESET-TOKEN-INVALID` (uniforme: inexistente, vencido o usado), reutiliza política de contraseña existente.
- Interacción: la clave temporal administrativa de D23-10 sigue; el reset por correo no debe pisar `passwordChangeRequired` pendiente (EDGE a definir).
- Tareas: T3735 [ARCH] diagnóstico (hash/limitadores/sesiones/rutas) · T3736 [DESIGN] `/sati` (solicitar, correo, definir clave, estado vencido; Neo aprueba) · T3737 [CONTRACT] Neo firma `auth-password-reset` 0.1.0 · T3738 [IMPL] migración `password_reset_tokens` + solicitud 202 neutra con limitador · T3739 [IMPL] confirmación (consumo, política, revocar sesiones, aviso) · T3740 [IMPL] UI `/restablecer-clave` y enlace «Recuperar acceso» · T3741 [TEST] suites dirigidas · T3742 [AUDIT] `/trinity` (enumeración por tiempo de respuesta, token, fuerza bruta, fijación de sesión) y `/seraph` (carreras y reuso).

### R2. Confirmaciones y correos de cuenta (Issue §3 resto) — tipo: correos de cuenta
- Qué falta: correo al usuario cuando su cuenta pasa a `ACTIVE`/`REJECTED`; correo opcional al administrador cuando hay solicitudes pendientes (resumen con tope de frecuencia, destinos `ARGOS_ADMIN_EMAILS`, retoma D9-01); avisos de seguridad: cambio de contraseña, vinculación de Google, eliminación de cuenta. Son transaccionales: siempre se envían (sin lista), salvo pausa total.
- Contrato nuevo: `email-transactional` 0.1.0 (catálogo cerrado de tipos de plantilla y de campos permitidos por tipo; sin PII extra; sin endpoint). Enmienda `admin-parameters` (R7) para el límite de aviso a administradores. El rechazo no revela motivo interno.
- Tareas: T3743 [DESIGN] `/sati` plantillas (sobrio, sin datos de mascota) · T3744 [CONTRACT] Neo firma `email-transactional` 0.1.0 · T3745 [IMPL] aprobación/rechazo + resumen a administradores · T3746 [IMPL] avisos de seguridad (clave, Google, baja de cuenta; el de baja se envía antes de borrar el correo) · T3747 [TEST] suites · T3748 [AUDIT] `/rama` (el correo de baja y retención; el correo de aviso va al correo principal, D23-20).

### R3. Notificaciones por correo con opt-in (Issue §4) — tipo: notificaciones por correo (desactivadas por defecto excepto QR)
- Qué falta: canal de correo independiente del in-app en «Mi cuenta → Preferencias». Defecto `false` en todo salvo `QR_SCANNED` (incluye `QR_CONTACT_LEFT`) en `true`. Cinco temas del Issue: `QR_SCANNED`, `ACTION_REQUIRED`, `HEALTH_QR` restante, `CAREGIVER`, `ACTIVITY`.
- **Conflicto a resolver por Neo**: 016 define 4 categorías (QR_SCANNED vive dentro de `HEALTH_QR`; `ACTION_REQUIRED` no es silenciable in-app, INV-NOT16-005). El canal de correo usa su propio mapa tema→tipos y no cambia las categorías in-app (propuesta). También D23-14 («sin correo») y la privacidad del lector: el correo de `QR_CONTACT_LEFT` NO lleva el texto, nombre ni medio de contacto del lector (solo «alguien dejó un mensaje, míralo en Tipi»). Cuentas existentes: la excepción QR en `true` es un cambio de comportamiento sobre usuarios previos → decisión de Neo y revisión de `/rama`.
- Contrato nuevo: `notification-email-preferences` 0.1.0 (`GET/PUT /notifications/email-preferences`; esquema nuevo; 016 queda intacto, sin enmendar APPROVED). Errores: sin nuevos.
- Tareas: T3749 [ARCH] diagnóstico (emisor 016, tipos, mapa tema→tipo, cola y reintentos) · T3750 [DESIGN] `/sati` preferencias de correo · T3751 [CONTRACT] Neo firma `notification-email-preferences` 0.1.0 · T3752 [IMPL] migración y preferencias con defecto y respaldo · T3753 [IMPL] despachador: suscribirse al emisor 016 → `EmailSenderPort` con dedupe, sin PII del lector, respeta pausa y bajas · T3754 [IMPL] UI · T3755 [TEST] suites · T3756 [AUDIT] `/rama` (defecto QR, correos sin datos sensibles).

### R4. Listas de suscripción y baja en un clic RFC 8058 (Issue §5) — tipo: listas de suscripción con baja
- Qué falta: separación transaccional / lista; temas opcionales (actividad/salud, resumen periódico, Novedades) todos en `false`; alta/baja en «Mi cuenta → Preferencias de correo»; checkbox NO premarcado de Novedades en el registro; cabeceras `List-Unsubscribe` y `List-Unsubscribe-Post: List-Unsubscribe=One-Click` en todo correo de notificación o lista; enlace visible al pie hacia `/baja-correo#<token>`; `POST /api/email/unsubscribe` público, token opaco o HMAC por `(userId, tema)` (clave propia, no compartida con otros HMAC), idempotente, 202/204 neutro; fuente de verdad en BD de Tipi; rebotes y quejas por webhook del proveedor suspenden el envío a esa dirección.
- Contratos nuevos: `email-subscriptions` 0.1.0 (`GET/PUT /account/email-subscriptions`, `POST /email/unsubscribe` público, `GET /email/unsubscribe/validate` sin revelar cuenta); `email-provider-webhooks` 0.1.0 (`POST /email/webhooks/{provider}` con firma verificada, 202, 401 uniforme; depende del proveedor de T3624); enmienda `auth-registration` 0.6.0 (`newsletterOptIn?: boolean`, default false; amienda 0.5.0 APPROVED con versión nueva). Errores 0.2.6: `ERR-EML23-UNSUBSCRIBE-INVALID` (uniforme).
- Tareas: T3757 [ARCH] diagnóstico (firma del webhook del proveedor, cabeceras en el adaptador) · T3758 [DESIGN] `/sati` preferencias de correo, `/baja-correo` y checkbox · T3759 [CONTRACT] Neo firma `email-subscriptions` 0.1.0 y `email-provider-webhooks` 0.1.0 · T3760 [CONTRACT] Neo firma `auth-registration` 0.6.0 · T3761 [IMPL] migración `email_subscriptions` + `email_suppressions` y servicio de baja idempotente · T3762 [IMPL] cabeceras RFC 8058 y pie en el adaptador y las plantillas de lista · T3763 [IMPL] webhook de rebotes/quejas con verificación de firma y supresión · T3764 [IMPL] UI de suscripciones, `/baja-correo` (exclusión de logs: token en fragmento) y checkbox del registro · T3765 [TEST] suites (idempotencia, HMAC, cabeceras, supresión) · T3766 [AUDIT] `/trinity` (firma del webhook, HMAC, enumeración, CSRF en baja con POST público) y `/rama` (consentimiento, supresión, retención).

### R5. Otras acciones con correo (Issue §6) — tipo: notificaciones por correo (temas de R3) y lista de Novedades (R4)
- Qué falta: correo al invitar a un existente (Manada/co-propiedad/cuidador) según preferencia `ACTION_REQUIRED`; recordatorios `VACCINE_DUE_SOON`, `DEWORMING_DUE_SOON`, `CARE_ROUTINE_OVERDUE`, `CARE_LINK_EXPIRING`; `CHIP_CLAIM_RECEIVED`, `DISPUTE_OPENED`, `DISPUTE_RESOLVED`; lista opcional de Novedades al publicar versión (anula «lista de correo diferida» de D23-15). Reutilizan R3 y R4; sin contrato nuevo, salvo tipos de plantilla en `email-transactional`/lista (enmienda 0.1.1 del catálogo de plantillas).
- Tareas: T3767 [IMPL] plantillas y mapeo de los tipos de §6 (sin datos clínicos ni microchip ni identidad de la contraparte, INV-NOT16-001) · T3768 [IMPL] envío del aviso de Novedades al publicar (manual por el operador con tope; sin cron nuevo) · T3769 [TEST] suites · T3770 [AUDIT] `/lock` (casos límite: usuario sin correo verificado, preferencia cambiada en vuelo, recordatorio duplicado, cuenta en baja).

### R6. Control operativo ampliado — tipo: parámetros de `/admin`
- Qué falta: modo de envío `ALL | CRITICAL_ONLY | PAUSED` (hoy solo existe pausa), vigencia del token de reset, límites por IP y por correo de reset/baja/reenvío, tope del aviso a administradores.
- Contrato: `admin-parameters` 1.16.0 (MINOR aditiva sobre 1.15.5, DRAFT; el catálogo de 44 claves sube al total que fije T3771; oráculos de conteo `t1258`, `t1269`, `t1307` y los de 023 se actualizan). Errores: ninguno nuevo.
- Tareas: T3771 [CONTRACT] Neo firma `admin-parameters` 1.16.0 · T3772 [IMPL] claves, UI de `/admin → Parámetros` y oráculos de conteo · T3773 [TEST] suites.

### R7. Dependencias de plataforma y cierre — tipo: infraestructura / gobierno
- T3624 (proveedor real) debe resolverse antes de R4 webhook y de cualquier envío real; `/link` extiende T3637 con el secreto de firma del webhook y la clave HMAC de baja (Secret Manager) y las exclusiones de logs de `/baja-correo` y `/restablecer-clave`: T3774 [HUM] `/link` prepara y Neo ejecuta.
- T3775 [AUDIT] `/merovingian` revalida el proveedor con el volumen ampliado (cabeceras List-Unsubscribe, webhooks, cuotas).
- T3776 [AUDIT] `/oracle` valida R1..R6 con los cuatro gates de la etapa 1 (sin suite completa, CLAUDE.md §7).
- T3777 [GOV] `/architect` aplica a spec.md/tasks.md/plan.md la ampliación aprobada (D23-26, REQ-INV23-012..030, nuevas filas del mapa GH y del bloque, ajuste de D23-01/D23-14/D23-15, no-alcance línea 66, T3716 «sin lista de correo», dependencias de T3790) y renumera el README de contratos.
- T3778..T3789: reservadas (holgura para hallazgos de `/trinity`, `/lock` y `/rama`).
- Dependencia: T3790 (recorrido integral) y T3638 deben listar T3776; no se marca `[x]` sin orden de Neo.

## 3. Contratos: resumen

Nuevos (todos DRAFT, `approval: null`, firma de Neo): `auth-password-reset` 0.1.0; `email-transactional` 0.1.0; `notification-email-preferences` 0.1.0; `email-subscriptions` 0.1.0; `email-provider-webhooks` 0.1.0.
Enmiendas por versión nueva (nunca editar APPROVED): `auth-registration` 0.6.0 (newsletterOptIn); `admin-parameters` 1.16.0; `error-catalog` 0.2.5 (`ERR-QRC23-DAILY-CAP-REACHED`, Parte A de esta orden) y 0.2.6 (`ERR-AUTH23-RESET-TOKEN-INVALID`, `ERR-EML23-UNSUBSCRIBE-INVALID`); `emergency-finder-contact` 0.2.0 (ajustado hoy).
Compilación: añadir a la rama `--feature 023` de `compile-contracts.sh` (T3817) una versión nueva `src/generated/v46` (orden de Neo/keymaker).

## 4. Decisiones que necesita Neo (Nivel 2)
1. D23-26: anular D23-01 A y D23-15 (lista diferida) y la línea «Sin correo» de D23-14; ampliar el Bloque F a #76 completo.
2. Reset: vigencia (30 min propuesta), comportamiento de cuentas solo-Google, aviso de cambio y revocación de sesiones.
3. Canal de correo: mapa de los 5 temas del Issue frente a las 4 categorías de 016; defecto `true` de QR también para cuentas existentes; contenido mínimo del correo de `QR_CONTACT_LEFT`.
4. Resumen periódico de salud/vacunas: ¿dentro o fuera? (el Issue lo menciona solo como ejemplo; propuesta: fuera, solo recordatorios puntuales).
5. Rutas: el Issue dice `/registro` y `/restablecer-clave`; el código usa `/register?invite=` (T3637). Propuesta: mantener las rutas existentes y registrar en spec la equivalencia.
6. Tope diario de 10 contactos por mascota (Parte A): código nuevo `ERR-QRC23-DAILY-CAP-REACHED` o reutilizar `ERR-RATE-LIMITED`; si el borrado devuelve cupo (propuesta: no).

## 5. Riesgos
Alcance grande en un solo bloque (≈ 43 tareas nuevas): ejecutar por sub-bloques R1 → R2 → R3/R4 → R5 → R6 con `/oracle` por sub-bloque; la retención y consentimiento de listas (`/rama`) y el webhook sin firma (`/trinity`) son las dos puertas críticas; el proveedor real (T3624) bloquea R4 en producción. Sin cambios hechos en `src/`, `tests/` ni `src/generated`.
