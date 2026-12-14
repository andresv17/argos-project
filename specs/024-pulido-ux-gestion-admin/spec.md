# Feature Specification: Pulido UX/UI y gestión de `/admin` (Feature 024)

**Feature Branch**: `024-pulido-ux-gestion-admin` (worktree `/Users/andresvalejo/argos-wt-024`, rama canónica de la feature, rebaseada sobre `origin/main` (Mifune H-02); la 023 cerró con el PR #185 y su cierre administrativo con el PR #187)
**Created**: 2026-12-14
**Status**: `DRAFT` (Architect, 2026-12-14; cierre del paquete tras las decisiones de Neo del 2026-12-14 [DECISION-NEO-2026-12-14]). Nada en este paquete está `APPROVED` ni `LOCKED`: ese estado, la firma de los contratos DRAFT y toda marca `[x]` son decisión exclusiva de Neo (Nivel 2). Las decisiones de producto están resueltas en «Decisiones de Neo (Nivel 2)».
**Input**: `claude/inbox-feature-024.md` (versión regenerada de la carpeta principal: 13 ítems de GitHub Project #5, `[GH:#179]`, `#175`, `#176`, `#177`, `#178`, `#180`, `#181`, `#182`, `#183`, `#188`, `#189`, `#190`, `#191`) más los requerimientos directos de Neo del 2026-12-13 `024-01..04`, con Issue ya creado: `024-01` = `[GH:#192]`, `024-02` = `[GH:#193]`, `024-03` = `[GH:#194]`, `024-04` = `[GH:#195]` (`024-05` es alias de `[GH:#191]`). La fuente canónica del inbox es la copia de la carpeta principal (13 `[GH:#N]`); las copias del worktree y de `docs/cierre-023` están obsoletas y no son fuente (Mifune H-01). Ver nota de reconciliación. Los cuerpos de #188..#191 se leyeron de GitHub (`gh issue view`, solo lectura). Lectura de apoyo: `CLAUDE.md`, `claude/entorno-y-lecciones.md`, `claude/log-architect.md`, `specs/023-invitaciones-carne-novedades-pulido/*`.

> **Regla de redacción**: la spec no inventa decisiones de producto ni autoriza dependencias de Nivel 2. Neo resolvió todas las decisiones pendientes el 2026-12-14 [DECISION-NEO-2026-12-14]; son definitivas y ya no hay tareas `[BLOQ D24-NN]`.

## Reconciliación del inbox (hallazgo para Morpheus)

| Origen | Estado en 024 |
|---|---|
| Inbox regenerado (carpeta principal, 2026-12-14): 13 ítems con `[GH:#N]` | Todos incluidos. Es la única fuente canónica del 13 GH. |
| `[GH:#192]` (024-01) bug «Eliminar mi cuenta» (P1) | Incluido como Bloque A. |
| `[GH:#193]` (024-02) «cuenta en revisión» ya aprobada | Incluido como Bloque C. |
| `[GH:#194]` (024-03) correo de confirmación previo a la aprobación | Incluido como Bloque C; resuelto por D24-08 = A (se cumple con `email.verification_required`, sin paso nuevo). |
| `[GH:#195]` (024-04) calendario cortado a la derecha | Incluido en Bloque H. |
| `[SIN-GH:024-05]` cajas de texto crema | **Duplicado funcional de `[GH:#191]`**: se trabaja bajo `[GH:#191]` y la etiqueta `[SIN-GH:024-05]` queda como alias de trazabilidad. Recomiendo cerrarlo como duplicado. |
| Issues `#192..#195` | Creados con autorización de Neo (2026-12-14) y presentes en Project #5; `gh-project-sync.mjs` los sincroniza por su `[GH:#N]`. |

## Mapa GH → bloque

| Issue | Bloque | Prioridad | Prefijo de IDs |
|---|---|---|---|
| `[GH:#192]` (024-01) | A — Bug: no se habilita «Eliminar mi cuenta» | P1 | `CTA24` |
| `[GH:#179]` | B — Gestión de usuarios en `/admin` | P1 | `USR24` |
| `[GH:#193]` (024-02), `[GH:#194]` (024-03) | C — Acceso y registro: «cuenta en revisión» y confirmación de correo | P2 | `ACC24` |
| `[GH:#180]` | D — Contraseña local para cuentas solo-Google y desvincular Google | P2 | `CRD24` |
| `[GH:#190]` | E — Callback de Google OAuth («Continuando en ARGOS») | P2 | `OAU24` |
| `[GH:#188]` | F — Parámetros de correo editables, cooldown de «Verificar correo» y resumen de solicitudes | P2 | `PAR24` |
| `[GH:#175]`, `[GH:#176]` | G — Copy, formularios, USD y textos guía | P2 | `UXC24` |
| `[GH:#191]` (alias `[SIN-GH:024-05]`), `[GH:#195]` (024-04) | H — Fondos crema (Superdesign) y calendario cortado | P2 | `UXS24` |
| `[GH:#177]` | I — «Acerca de» sin imagen | P2 | `ABO24` |
| `[GH:#178]` | J — Logo como enlace y scroll exacto de notificaciones | P2 | `NAV24` |
| `[GH:#189]` | K — Novedades: «Volver a Novedades» y «Próximamente» | P2 | `NOV24` |
| `[GH:#183]` | L — Carné digital: nuevo diseño visual | P2 | `CAR24` |
| `[GH:#181]` | M — Estadísticas agregadas de uso | P2 | `EST24` |
| `[GH:#182]` | N — Costo mensual estimado por usuario | P2 | `COS24` |
| (sin Issue; deuda aprobada por Neo) | O — `DEUDA-024-CONSOLIDAR-SECRETS-GCP` (HKDF implementado en 024) | obligatoria | `SEC24` |
| (ninguno) | Gobierno T3900..T3908 y Cierre T4200..T4210 | — | `NFR-024` |

## Clasificación de sensibilidad (para `/rama` y `/trinity`)

| Marca | Dónde | Qué toca |
|---|---|---|
| **[RAMA]** datos personales o persistencia | `#179`: baja administrativa con hogares compartidos, historial de cuotas (`admin_quota_reset_log`, anonimizado en la baja), `users.last_active_at` («última vez activo»), fila de trazabilidad de aceptados conservada tras la baja (la cuenta se elimina); `#181` (contadores agregados; activos contados al escribir); `#193` (ticket de registro, D24-09 = B) | Persistencia nueva o retención de datos de personas. |
| **[TRINITY]** autenticación y criptografía | `#180` (contraseña local para cuentas solo-Google con correo verificado, desvincular Google, re-autenticación con Google); `#190` (callback OAuth: cookie `SameSite=Strict`, `Referer`, CSP); `#192` (guardas de eliminación de cuenta); `#193` (ticket de registro); `DEUDA-024` (derivación HKDF de claves, implementada en 024) | Credenciales, sesiones, tokens y secretos. |

## Decisiones de Neo (Nivel 2) — resueltas el 2026-12-14 [DECISION-NEO-2026-12-14]

Neo respondió todas las decisiones pendientes; son **definitivas** y este paquete no las reabre. Quedan para Neo únicamente la firma de los contratos DRAFT, el estado `APPROVED`/`LOCKED` y toda marca `[x]`.

| ID | Resolución | Dónde se aplica |
|---|---|---|
| D24-01 | **A**: «Revocar sesiones» mantiene su efecto (cierra la sesión en todos los dispositivos; no cambia contraseña ni bloquea). Etiqueta «Cerrar sesión en todos sus dispositivos»; confirmación «Esta persona tendrá que volver a iniciar sesión. No cambia su contraseña ni bloquea su cuenta» ([ENMIENDA-NEO-2026-12-14]: texto de ayuda final «Cierra todas sus sesiones y anula sus enlaces de restablecimiento de contraseña. No cambia su contraseña ni bloquea la cuenta.»); resultado «Sesiones cerradas». T3925 confirma el efecto real antes del copy final. | T3925, T3926 |
| D24-02 | **A**: «Historial de cuotas» dentro del detalle del usuario; retención 36 meses. El historial se **anonimiza en la baja** del usuario (sin `users.id` ni dato personal; se conservan función, instante, valores y referencia del administrador). | T3929..T3931 |
| D24-03 | **A**: el inicio de sesión de un usuario dado de baja sigue respondiendo el 401 uniforme `ERR-AUTH-INVALID-CREDENTIALS`. | T3931 |
| D24-04 | **A**: **no se bloquea el correo** tras una baja administrativa (la persona puede volver a registrarse y pasa por aprobación; el nombre de usuario sigue reservado 30 días). Se retiran `email_blocklist`, EDGE-024-006, EDGE-024-024 y el propósito `email-blocklist` de HKDF. | T3931 |
| D24-05 | Las acciones críticas de «Propietarios» se **verifican en T4033** (`co-ownership.ts` y spec 012) por `/keymaker`; sin espera de Neo. | T4033, T4036 |
| D24-06 | MVP con los **8 contadores existentes** (inicios de sesión, correos por familia, escenas, consultas del Asistente IA, enlaces, altas de mascotas, de hogares y acciones de cuidado) más un **contador propio de usuarios activos** diario y mensual. **Escaneos de QR fuera del MVP (backlog)**. Visible para `SUPER_ADMIN` y `OPERATOR` (`SUPPORT` = 403); retención 24 meses; rango máximo 366 días. | Bloque M |
| D24-07 | **Aprobada**: rubros escenas, Asistente IA del dueño y del veterinario y correos; clave `email.cost_micro_usd_per_email` (defecto 0); *N* de la proyección es un campo del cliente (defecto 100, rango 1..100000, no se persiste); función pura en el cliente, sin ruta nueva. | Bloque N |
| D24-08 | **A**: sin paso nuevo ni `PENDING_EMAIL`; se usa `email.verification_required` (ya existente, editable desde T4010). | T3956, T4010 |
| D24-09 | **B**: ticket opaco `HttpOnly; Secure; SameSite=Strict`; `GET /auth/registration-status` con 404 idéntico; el ticket se consume al iniciar sesión (el `GET` es idempotente). | T3951..T3955 |
| D24-10 | **B sujeto al spike T3992**: pantalla Tipi sin script inline; A (`302`) solo si el spike demuestra que conserva la sesión en Chrome, Safari y Firefox, escritorio y móvil. | T3992..T3994 |
| D24-11 | Versión **`1.5.0`**. El texto de «Próximamente» queda **pendiente de redacción por `/neb`** (lenguaje claro, sin jerga). | T4111, T4203 |
| D24-12 | **A**: el barrido existente (`NOTIFICATION_SWEEP`) envía el resumen al vencer `min_interval_minutes`, con reserva por clave. | T4015 |
| D24-13 | Desvincular Google exige contraseña local **y correo local verificado**; si no, 409 «Agrega y verifica primero un correo local en tu cuenta» (EDGE-024-030). | T3975 |
| D24-14 | **A**: HKDF-SHA256 desde `argos-master-key`, **implementado dentro de 024** (T4170..T4176). Migración gradual con `*_PREV` y doble cálculo `IN (h_nueva, h_prev)` en búsquedas por hash (T24-03); la clave vieja no se retira hasta la purga más larga; maestra de 32 bytes aleatorios decodificados; falla cerrada en producción sin caer a secretos legados (T24-12, T24-13); enum cerrado de 9 propósitos (incluye `registration-ticket`, [ENMIENDA-TRINITY-HKDF-024]); `info` distintos con formato `argos|v1|<propósito>|k<N>`. La creación del secreto en producción (T4175) solo con orden explícita de Neo. | Bloque O |
| D24-15 | Frase genérica de finalidad interna y de seguridad aprobada (acta de `/rama` §2.4, sin nombrar el campo); jurisdicción **República de Colombia**. No se toca T3808. | T3940 |
| D24-16 | Escritura de `last_active_at` como máximo una vez por hora UTC por usuario, más la compuerta de **cambio de día civil `America/Bogota`** para contar activos (una escritura adicional al día como máximo); los activos diario y mensual se cuentan al escribir. | T3933, T4135 |
| D24-17 | **[ENMIENDA-NEO-2026-12-14 iter 45, Nivel 2]** Reverso del carné como la referencia de `Carné/` (`README.md`, `index.html`, `CarnéReferencia.webp`): sección «Información de contacto y salud» con **RESPONSABLE** (nombre, teléfono, correo, dirección) y **«Alertas médicas y alergias»** (alergias, dieta, condición), más insignias derivadas. **Revierte** la exclusión de datos del dueño, insignias y alertas médicas de la directiva de la iteración 42 (puntos d, e, f del prototipo L) y **enmienda** REQ-CAR23-003 e INV-023-005 solo en lo que toca al **PNG** (no al QR ni a la vista pública). Neo asume la decisión y el riesgo de privacidad (ver INV-024-010, R-CAR24-PRIV y `DEUDA-LEGAL-PRIVACIDAD-024` extendida). Origen de cada dato en R-CAR24-DATOS. **[ENMIENDA-NEO-2026-12-14 iter 46, Nivel 2]** Ambas secciones se muestran **siempre con todas sus filas**; si el dato no existe, la fila queda visible con valor vacío (nunca se oculta). Reemplaza la regla «fila solo si el dato existe» y el default de omitir dirección y condición (D24-17-a queda resuelta: filas visibles y vacías, sin campo nuevo). |

**Decisiones adicionales de Neo (2026-12-14)**
- **Reset de clave en cuentas solo-Google** (T24-04): se **exige correo verificado** (el de Google nace verificado).
- **Zona horaria de estadísticas** (EDGE-024-034): `America/Bogota`.
- **`lastActiveAt`** visible solo para `SUPER_ADMIN` y `OPERATOR`; nunca para el usuario ni para `SUPPORT`.
- **Brecha del respaldo** (solo mascotas): feature propia, `DEUDA-024-RESPALDO-CUENTA`, sin implementar en 024.
- **Autoeliminación con co-propiedad** (EDGE-024-021 = B, [DECISION-NEO-2026-12-14]): 409 solo por hogar compartido `ACTIVE` del que es propietario principal único; las mascotas con co-propietario `ACTIVE` pasan a él por la sucesión de REQ-OWN12-008(c), sin 409; co-propietario no principal → se retira su vínculo (T3916).
- **Bypass `ABUSE` por Google** (EDGE-024-024): no aplica (D24-04 = A).
- **Aviso al desvincular Google** (EDGE-024-032) [DECISION-NEO-2026-12-14-D]: aviso único best-effort post-commit al correo local, sin reintento ni outbox; el destinatario es siempre el correo local verificado (precondición EDGE-024-030), por lo que no hay fallo de resolución.
- **Copy de Compartir (#176)**: frase sobre la IA de veterinario aprobada.
- **Carné (#183, Bloque L)**: desbloqueado; ADN de Superdesign y paleta Tipi vigente; `/sati` prototipa en HTML para la validación visual posterior de Neo.
- **Issues 024-01..04**: creados (`#192..#195`).
- **[ENMIENDA-TRINITY-HKDF-024] (2026-12-14, `/architect`, a raíz de MEDIA-1 del acta `claude/acta-trinity-hkdf-024-2026-12-14.md`)**: el enum cerrado de propósitos de REQ-SEC24-001 pasa de 8 a **9** al añadir `registration-ticket` (ticket de registro `argos|v1|registration-ticket`, T3952, hoy firmado con `auditHmacSecret` interino). Cambios: REQ-SEC24-001, fila D24-14, ADR-024-11 de `plan.md` y `research.md` §R-SEC24. INV-024-006 no cambia de texto: «propósitos de enum cerrado» ya incluye el noveno. Regla añadida: `registration-ticket` **no reutiliza** `audit`; al migrar se verifica con la derivada y luego con la clave legada (la derivada de `audit`) durante 14 días y se retira. Los 8 secretos derivables y los 15 secretos de Terraform no cambian. Es una enmienda de especificación, no una decisión de Nivel 2 nueva (D24-14 = A sigue ratificada por Neo).

**Pendientes de Neo que no son decisiones**: firma de los contratos DRAFT (T3921, T3951, T3971, T4131), orden de crear `argos-master-key` (T4172/T4175), validación visual de los prototipos de `/sati` y el spike de D24-10 (T3993).

## Alcance y no-alcance

**Dentro**: los 13 `[GH:#N]` del inbox regenerado, los 4 requerimientos directos de Neo no duplicados (024-01..04), `DEUDA-023-VERIFICAR-COOLDOWN-UI` (máximo de 024, dentro del Bloque F) y `DEUDA-024-CONSOLIDAR-SECRETS-GCP` (Bloque O, obligatorio, **diseño e implementación** dentro de 024: T4170..T4177; la creación del secreto en producción, T4175, solo con orden de Neo) [DECISION-NEO-2026-12-14].

**Fuera** (no se diseña): red social o cualquier uso de `last_active_at` hacia el usuario (Neo lo definirá después); métricas nominales de comportamiento; apelación de bajas; rediseño de la máquina de estados de cuentas (D24-08 = A: sin `PENDING_EMAIL`); bloqueo de correos tras una baja (D24-04 = A); escaneos de QR en las estadísticas (backlog); la brecha del respaldo de cuenta (`DEUDA-024-RESPALDO-CUENTA`, feature propia); nuevas dependencias de paquetes (`NFR-024-003`); activación de Vertex u otro proveedor; cualquier despliegue (`/link` y Neo).

## Requisitos funcionales

### Bloque A — Bug «Eliminar mi cuenta» [GH:#192] (024-01, P1)
- **REQ-CTA24-001**: con respaldo descargado (Paso 1), contraseña no vacía y el texto exacto `ELIMINAR MI CUENTA` (sin recorte distinto del definido por el guarda de dominio), el botón «Eliminar mi cuenta» se habilita y ejecuta el flujo completo. Estado actual del código (a reproducir en T3911, no asumido): `AccountPage.tsx` deshabilita el botón con `disabled={form.busy || token === null}`; `token` solo existe tras «Descargar respaldo» y expira a los 10 minutos, y la pantalla no dice en el botón qué falta. **Hipótesis principal**: el paso 1 no se completó o el permiso venció sin aviso. Otras hipótesis a descartar: comparación de la frase con espacios o minúsculas, estado `busy` que no se libera tras un error de descarga, y la ruta de cuentas solo-Google.
- **REQ-CTA24-002**: el botón permanece deshabilitado si falta la contraseña, el texto no coincide o no hay permiso de respaldo vigente, y la pantalla indica **cuál** requisito falta (texto asociado con `aria-describedby`, sin depender del color) y avisa cuando el permiso de 10 minutos venció.
- **REQ-CTA24-003**: la causa raíz queda en `research.md` y cubierta por una prueba de regresión; el flujo de cuentas solo-Google (`delete-google-confirmationPhrase`) no cambia.
- **REQ-CTA24-004** ([DECISION-NEO-2026-12-14], EDGE-024-021 = B): la autoeliminación con hogar o mascotas compartidos sigue la regla B: se mantiene la sucesión automática de REQ-OWN12-008(c) (la mascota con co-propietario `ACTIVE` pasa a él, sin 409) y el 409 aplica SOLO si la persona es propietaria principal única de un hogar compartido `ACTIVE` (con otros miembros `ACTIVE`); si es solo co-propietaria no principal, se retira su vínculo y la eliminación continúa. Las guardas de respaldo, contraseña y frase no cambian (INV-024-001).

### Bloque B — Gestión de usuarios en `/admin` [GH:#179] (P1)
- **REQ-USR24-001** [ENMIENDA-NEO-2026-12-14]: `/admin → Gestión de usuarios` muestra **20 usuarios por página** con un botón **«Cargar más»** acumulativo (cada pulsación añade los 20 siguientes a la lista, sin Anterior/Siguiente ni pila de cursores; el cliente guarda solo el último cursor) y consulta al servidor solo al pulsarlo; nunca precarga el resto. Debajo, «Mostrando N de TOTAL» con el total del servidor. Alineado con el prototipo aprobado `claude/prototipos-024-bloque-b/`. Estado actual: el contrato `admin-users` 0.1.3 ya pagina por cursor con `limit` (defecto 20, REQ-USR23-001) y `users-api.ts` envía `limit=20`; lo que falta es verificar que la UI cumple «bajo demanda» (sin precarga) y que el total sale del servidor. Sin ruta nueva.
- **REQ-USR24-002** (D24-01) [ENMIENDA-NEO-2026-12-14]: etiqueta, confirmación y resultado de «Revocar sesiones» sin ambigüedad. Texto de ayuda/confirmación: «Cierra todas sus sesiones y anula sus enlaces de restablecimiento de contraseña. No cambia su contraseña ni bloquea la cuenta.» (prototipo aprobado). T3925 confirma en código que anula los enlaces de restablecimiento; si no lo hiciera, se escala antes de publicar el copy.
- **REQ-USR24-003** **[RAMA]**: cada reinicio de cuota de un usuario (`resetUserQuota`) se guarda: administrador que lo ejecutó (referencia opaca, no correo), usuario afectado (referencia opaca), función de cuota, instante, valor antes y después. Solo si el reinicio termina bien. Sin texto libre. **Al dar de baja al usuario, el historial se anonimiza** en la misma transacción (`target_ref` = NULL; sin `users.id` ni dato personal) y se conserva hasta su `purge_after` (36 meses desde `reset_at`) [DECISION-NEO-2026-12-14].
- **REQ-USR24-004** (D24-02): el historial se consulta en el lugar acordado de `/admin` (`GET /admin/users/{userRef}/quota-resets`, paginado por cursor, solo lectura), más reciente primero. [ENMIENDA-NEO-2026-12-14]: la UI lo muestra con «Cargar más» acumulativo y «Mostrando N de TOTAL», igual que el listado (prototipo aprobado).
- **REQ-USR24-005** (D24-03 = A, D24-04 = A): el inicio de sesión de un usuario dado de baja desde `/admin` responde el 401 uniforme `ERR-AUTH-INVALID-CREDENTIALS`, y **su correo no se bloquea** (puede volver a registrarse y pasa por aprobación; el nombre de usuario sigue reservado 30 días). Documentado en el contrato y cubierto por prueba. No hay persistencia nueva.
- **REQ-USR24-010** [ENMIENDA-NEO-2026-12-14] (EDGE-024-026): la baja administrativa rechaza con 409 `ERR-USR24-LAST-SUPER-ADMIN` la autobaja y la baja de la última cuenta `SUPER_ADMIN`; el chequeo y la baja ocurren en la misma transacción (sin carrera entre dos bajas simultáneas).
- **REQ-USR24-006**: el selector de **motivo de baja** (`ABUSE`, `DUPLICATE_ACCOUNT`, `OWNER_REQUEST`, `LEGAL_REQUEST`, `TEST_ACCOUNT`, `OTHER`) ya se entregó en 023 (T3830..T3833, admin-users 0.1.3). Aquí se **audita** que la UI lo muestre obligatorio, en español claro y alineado con el flujo de baja; solo se corrige lo que no cumpla.
- **REQ-USR24-007** **[RAMA]**: se persiste la **última vez activo** (`users.last_active_at`, D24-16) y se muestra **solo** en `/admin → Gestión de usuarios` (`AdminUserSummary.lastActiveAt`), **solo para `SUPER_ADMIN` y `OPERATOR`**; nunca para el usuario ni para `SUPPORT` [DECISION-NEO-2026-12-14]. La escritura es condicional y atómica: como máximo una vez por hora UTC por usuario, más la que ocurre al cambiar el día civil `America/Bogota` (para contar activos, REQ-EST24-003).
- **REQ-USR24-008**: la restricción de Neo es estricta: `lastActiveAt` no aparece en ninguna respuesta, vista, aviso, texto legal ni mensaje dirigido al usuario (ni para decir que no se guarda); una prueba estática lo comprueba (INV-024-002). El deber de informar se cubre con la **frase genérica de finalidad** aprobada por Neo (D24-15, acta de `/rama` §2.4), que declara la finalidad sin nombrar el campo (T3940).
- **REQ-USR24-009** **[RAMA]**: la **baja administrativa con hogares compartidos** [ENMIENDA-NEO-2026-12-14] es una baja administrativa **forzada con transferencia, sin 409** (solo para la baja admin; la autobaja voluntaria sigue con EDGE-024-021 = B): si la persona es propietaria de un hogar compartido con miembros `ACTIVE`, la propiedad pasa al miembro `ACTIVE` más antiguo (prioridad al `ADMIN` del hogar); las mascotas sin sucesor en un hogar con miembros `ACTIVE` pasan al mismo miembro `ACTIVE` más antiguo; si no hay miembros `ACTIVE`, el hogar y sus mascotas se borran con la cuenta como en 023. Las mascotas con co-propietarios pasan a los demás y solo se retira a la persona dada de baja; el hogar y sus otros miembros no se borran. Sustituye al 409 `ERR-ACCOUNT-OWNS-SHARED-*` de 023 en la baja admin (SPEC prevalece). Al dar de baja, **la cuenta y sus datos se eliminan, incluso si la persona había sido aceptada**; lo único que se conserva es la **fila de trazabilidad** de D23-05 (nombre de usuario, fecha de solicitud y de aceptación, fecha y canal de la baja) durante 36 meses, no la cuenta (correo, fecha de nacimiento, contraseña) (Rama A-3). 024 no altera esa regla y `/rama` verifica que ningún cambio de 024 (historial de cuotas, `last_active_at`, bloqueo de correo) rompa esa regla: todo lo nuevo se purga por la regla de retención de la traza (el historial de cuotas queda anonimizado, sin `users.id`), sin cascada hacia datos del hogar. [ENMIENDA-RAMA-R2-024] **Regla por hogar (MEDIA-1)**: cada hogar afectado tiene su propio sucesor (el miembro `ACTIVE` más antiguo de ESE hogar, prioridad al `ADMIN`), no un único sucesor global. La mascota sin sucesor pasa al sucesor del hogar donde estaba asignada la persona dada de baja. Las asignaciones a otros hogares hechas por terceros se **conservan solo si el nuevo propietario es miembro `ACTIVE` de ese hogar**; si no lo es, se **retiran** (la mascota deja de estar asignada a ese hogar, como ENM-005-E). **Aviso (BAJA-4)**: el sucesor recibe el aviso de traspaso (`notifyPromoted`) también en la rama forzada, y el hook `onPetOwnershipTransferred` debe ser **idempotente** (se puede repetir en un reintento sin duplicar efectos ni avisos).

### Bloque C — Acceso y registro [GH:#193] (024-02), [GH:#194] (024-03)
- **REQ-ACC24-001** (D24-09 = B): una cuenta ya aprobada que llega a «Tu solicitud está en revisión» es redirigida a `/login`, con un aviso opcional «Tu cuenta ya fue aprobada».
- **REQ-ACC24-002**: pendiente o rechazada conserva el comportamiento actual; las respuestas públicas no revelan el estado de cuentas ajenas ni si un correo o usuario existe (INV-024-004).
- **REQ-ACC24-003**: el dictamen de fricción de la confirmación de correo previa a la aprobación queda por escrito en `research.md` (§R-ACC24-03); Neo resolvió D24-08 = A: no se construye un paso nuevo y `024-03` se cumple con `email.verification_required` (T3956).
- **REQ-ACC24-004** (D24-08 = A): con `email.verification_required` activada (editable desde T4010), el registro envía el enlace de 24 h y la cuenta no se aprueba sin correo verificado (REQ-AUT23-010). **No hay** estado `PENDING_EMAIL`, token ni reenvío nuevos (T3957 y T3958 retiradas). Lo cubre T3956.

### Bloque D — Contraseña local para cuentas solo-Google [GH:#180] [TRINITY]
- **REQ-CRD24-001**: una cuenta solo-Google (sin `passwordHash`) con **correo verificado** (el de Google cuenta, `password-reset-use-cases.ts:91` hoy solo envía `PASSWORD_RESET_GOOGLE_ONLY`) recibe un enlace de restablecimiento de un solo uso para fijar su primera contraseña local; **sin correo verificado no se envía nada** (decisión de Neo sobre T24-04: se exige correo verificado); la respuesta pública sigue siendo el 202 neutro (INV-023-012). Al confirmarla se cierran las demás sesiones y se envía el aviso de **creación** (`PASSWORD_CREATED`), no `PASSWORD_CHANGED`.
- **REQ-CRD24-002**: «Mi cuenta» ofrece «Crear contraseña» **solo** a cuentas sin contraseña local, protegido por **re-autenticación previa con Google** reutilizando el patrón de «eliminar cuenta con Google» (`account-google-deletion-use-cases.ts`). La prueba de re-autenticación **no viaja en el cuerpo** (sin `reauthGrantId`): vive en el servidor, ligada al resumen de la sesión de origen y al `sub` vinculado, de un solo uso y 900 s, con una intención nueva `CREATE_PASSWORD` distinta de `DELETE` (el consumo comprueba intención + sesión + `sub` + usuario). El consumo de la prueba y el `UPDATE` del hash, condicional `WHERE password_hash IS NULL`, van en la **misma transacción** (Trinity T24-01).
- **REQ-CRD24-003** (D24-13): «Desvincular Google» está permitido en backend **y** en UI solo si la cuenta ya tiene contraseña local **y correo local verificado**; si falta la contraseña, 409 `ERR-CRD24-LAST-ACCESS-METHOD`; si falta el correo local verificado, 409 `ERR-CRD24-NO-LOCAL-EMAIL` con «Agrega y verifica primero un correo local en tu cuenta» (EDGE-024-030). Hoy `AccountPage.tsx:595` solo muestra el estado (`DEUDA-008-DESVINCULAR`). Exige confirmar con la contraseña actual.
- **REQ-CRD24-004**: alertas de seguridad al correo principal por `PASSWORD_CREATED` y `GOOGLE_UNLINKED`; para `GOOGLE_UNLINKED` el aviso se envía **una sola vez, best-effort, post-commit**, solo al correo local, sin reintento ni outbox (EDGE-024-032) [DECISION-NEO-2026-12-14-D]. Plantillas en `email-transactional` 0.1.5 DRAFT. Sin contraseña, sin token y sin identificador de Google en el correo.
- **REQ-CRD24-005**: toda acción deja auditoría sin datos personales (`PASSWORD_CREATED`, `GOOGLE_UNLINKED`) y el limitador existente de cuenta protege las rutas nuevas.

### Bloque E — Callback de Google OAuth [GH:#190] [TRINITY]
- **REQ-OAU24-001**: cero menciones visibles a «ARGOS» en `<title>` o cuerpo del HTML de los callbacks de Google (`google-auth.routes.ts:62-64`) y de `/admin` (`admin.routes.ts:65-66`): pasan a «Tipi».
- **REQ-OAU24-002** (D24-10 = B sujeto al spike): spike documentado de la opción A (302 directo) frente a la sesión `SameSite=Strict` en Chrome, Safari y Firefox, escritorio y móvil, con `ADR-008-03` y `no-referrer` intactos.
- **REQ-OAU24-003**: si se mantiene la pantalla intermedia, se rediseña con identidad Tipi y el ADN de Superdesign, sin script inline ni recurso externo, con `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, la navegación de primer nivel hacia `/` y la CSP exacta de INV-024-008.
- **REQ-OAU24-004**: las pruebas de integración del callback (usuario y admin) cubren cookie de sesión y cabeceras `no-referrer` y `no-store`.

### Bloque F — Parámetros de correo editables, cooldown y resumen [GH:#188]
- **REQ-PAR24-001**: las 6 claves `invitations.email.ttl_days`, `invitations.email.max_active_per_user`, `invitations.email.ip_limit_per_hour`, `email.sending_paused`, `email.verification_required` y `email.verification.ttl_hours` son **editables** en `/admin → Parámetros` (enteros con los límites del catálogo y booleanos), con guardado, recarga y permisos de `SUPER_ADMIN`; hoy `ParametersPanel.tsx` (`others.map`) las muestra solo como `<Chips>` aunque el catálogo las declara `writable: true`. Pruebas a 320 y 1280 px.
- **REQ-PAR24-002** (`DEUDA-023-VERIFICAR-COOLDOWN-UI`, ítem máximo de 024): el texto de espera de «Verificar correo» **decrementa** cada segundo hasta cero y reactiva el botón; `AccountEmailVerification.tsx:72` guarda `cooldown` sin temporizador. Se calcula contra un instante absoluto (no un contador acumulado), se limpia al desmontar y se anuncia a lectores de pantalla al empezar y al terminar (no cada segundo).
- **REQ-PAR24-003**: los parámetros generales de `/admin → Parámetros` tienen una descripción clara, no técnica: qué hace y qué efecto tiene cambiarlo.
- **REQ-PAR24-004** (D24-12): si durante `min_interval_minutes` entraron solicitudes nuevas, el resumen se envía solo al vencer el intervalo, sin esperar otro registro.

### Bloque G — Copy, formularios, USD y textos guía [GH:#175, GH:#176]
- **REQ-UXC24-001**: «Foto del Hogar» se lee sin corte forzado en «aparezca» a 320, 1024 y 1280 px (revisar ancho y flujo del contenedor).
- **REQ-UXC24-002**: «Cualquier dominio sirve.» (`EMAIL_HINT`, `birth-date.ts:21`) desaparece del registro y de «Mi cuenta».
- **REQ-UXC24-003**: la etiqueta es exactamente **«Fecha de nacimiento»** y la ayuda exactamente **«No se muestra a nadie. Debes tener 18 años o más.»**.
- **REQ-UXC24-004**: ninguna etiqueta ni cifra visible en la interfaz usa micro-USD; el portal y `/admin` muestran USD. Hallazgo: `ai-parameters-view.ts:64-65` rotula «Tarifa de entrada (micro-USD por millón de tokens)». La conversión se hace en código (aritmética de texto, sin coma flotante, igual que `scene-limits-view.ts`); la clave y el contrato siguen en micro-USD (INV-024-007).
- **REQ-UXC24-005**: las 5 secciones guía (Cuidador, Compartir, Propietarios, Registro, QR) usan **un mismo componente** de ayuda con el mismo formato visual.
- **REQ-UXC24-006**: texto del Modo cuidador (Anexo 1).
- **REQ-UXC24-007**: texto de Compartir, que menciona explícitamente la **IA de veterinario** con la frase aprobada por Neo (Anexo 2).
- **REQ-UXC24-008** (D24-05): texto de Propietarios con las acciones críticas que `/keymaker` verifica en T4033 contra `co-ownership.ts` y la spec 012 (Anexo 3).
- **REQ-UXC24-009**: texto de Registro (Anexo 4).
- **REQ-UXC24-010**: texto de QR que reemplaza al actual, con la lista numerada 1..3 (Anexo 5). Pruebas unitarias de copy actualizadas.

### Bloque H — Fondos crema (Superdesign) y calendario [GH:#191] (alias `[SIN-GH:024-05]`), [GH:#195] (024-04)
- **REQ-UXS24-001**: auditoría completa de `src/presentation/web/` y `src/presentation/admin/` de cuadros, paneles, modales y cajas de confirmación con `bg-cream`, `bg-pastel-cream`, `bg-admin-cream` o `bg-amber-50` usados como tarjeta interior; inventario inicial del Issue: `UsersPanel.tsx` (380, 490, 530), `RegistrationsPanel.tsx` (235), `PromptParameterEditor.tsx` (49), `GroupDeleteButton.tsx` (50), `SuggestionsPanel.tsx` (180), `SceneLimitsPanel.tsx` (79), `SoloArbitrationPanel.tsx` (175), `LegalLayout.tsx` (15), `ShareLinks.tsx` (117, `bg-pastel-cream`). El fondo de página crema `clay` de `styles.css` es la identidad de la página y **no** entra en el barrido (se confirma con `/sati`).
- **REQ-UXS24-002**: los cuadros migrados usan las superficies, bordes, radios y contraste (WCAG AA) del ADN de Superdesign, con foco y estado deshabilitado coherentes; verificación a 320, 1024 y 1280 px.
- **REQ-UXS24-003** (024-05): los tres flujos reportados (baja de usuario, reverificación de identidad, aprobación de solicitudes) y todo `input`, `textarea` y `select` residual siguen el estándar, mediante un componente o clase compartida y una prueba estática que impide reintroducir el fondo crema en cajas de texto.
- **REQ-UXS24-004** (024-04): el selector de fecha (`DateField`, `CalendarDialog.tsx`) se muestra completo, sin recorte a la derecha ni a la izquierda, a 320, 1024 y 1280 px, incluso cerca del borde o dentro de un modal o tarjeta con `overflow` restringido.

### Bloque I — «Acerca de» sin imagen [GH:#177]
- **REQ-ABO24-001**: `/admin` sin imagen de «Acerca de» no muestra el cuadro con «?»: estado neutro y limpio sin ese signo.
- **REQ-ABO24-002**: en la pestaña «Acerca de» de la web, sin imagen, con imagen eliminada o ante `onError`, el contenedor de la imagen se oculta por completo y **no** se reutiliza el fallback de Escenas. Pruebas de los estados «sin imagen» y «error de carga».

### Bloque J — Logo como enlace y scroll de notificaciones [GH:#178]
- **REQ-NAV24-001**: en toda página (internas, públicas y compartidas: enlace de veterinario, ficha pública del QR, enlace de cuidador, `/novedades`, páginas de estado) el logo de Tipi es un enlace a Tipi; en páginas con token no se filtra el token por `Referer` ni se rompe el aislamiento de la vista (`referrerPolicy: no-referrer`, destino `/` sin parámetros). Auditoría de todos los layouts. **Excepción explícita (enmienda [DECISION-NEO-2026-12-14] J-03):** quedan excluidas del requisito de logo como enlace las páginas de estado de solicitud (`AuthLayout`: login, registro y estado de solicitud), donde el logo permanece sin enlace a propósito por `t1249` y `NFR-009-001` (feature 009, que prohíben enlace a `/` en pantallas de estado); no se modifica `t1249` ni `NFR-009-001`.
- **REQ-NAV24-002**: matriz de todos los tipos de notificación (portal web y `/admin`) que distingue las solo informativas de las que llevan dato o acción, con su pestaña, sección, subpestaña y ancla de destino.
- **REQ-NAV24-003**: en el portal web cada notificación aplicable navega a la pestaña/sección/subpestaña y hace scroll exacto al **título de la sección**, sin que la barra fija en escritorio lo tape (`scroll-mt`); referencia: `QR_CONTACT_LEFT` → pestaña QR → «Contactos del QR».
- **REQ-NAV24-004**: el mismo comportamiento en las notificaciones del portal `/admin` (alcance agregado por Neo el 2026-12-13). Pruebas del mapeo de rutas/anclas y del scroll destino en ambos portales.

### Bloque K — Novedades [GH:#189]
- **REQ-NOV24-001**: el botón inferior del detalle de una novedad dice **«Volver a Novedades»** (`NOVEDADES_TEXT.all`, hoy «Ver todas las novedades»); el estado `not-found` usa el mismo texto, salvo que `/sati` indique otra cosa.
- **REQ-NOV24-002** (D24-11): `content/novedades.json` incluye la sección «Próximamente» para `1.4.0` y para la versión de 024 con el contenido aprobado por Neo; la prueba de alineación versión/catálogo se mantiene.
- **REQ-NOV24-003**: regla permanente documentada en el checklist de Novedades: si al preparar las novedades no hay información de la siguiente feature, se pregunta a Neo qué poner en «Próximamente» antes de cerrar la entrega.

### Bloque L — Carné digital [GH:#183]
- **REQ-CAR24-001**: nuevo diseño del PNG descargable (render Canvas, `pet-card-view.ts`) con el ADN de Superdesign y la paleta Tipi vigente, manteniendo resolución, proporciones, nitidez del QR y accesibilidad. **Desbloqueado por Neo**: no requiere imagen de referencia; `/sati` prototipa en HTML y Neo valida visualmente después.
- **REQ-CAR24-002**: se conservan las opciones de 023: microchip apagado por defecto, fecha de nacimiento, descarga y compartir, aviso `M-02` con el QR desactivado y los interruptores. Pruebas unitarias y capturas actualizadas.
- **REQ-CAR24-003** (D24-17, [ENMIENDA-NEO-2026-12-14]): el reverso del PNG sigue la referencia de `Carné/`: cabecera «Información de contacto y salud»; bloque **RESPONSABLE** (nombre, teléfono, correo, dirección) y bloque **«Alertas médicas y alergias»** (alergias, dieta, condición). Ambos bloques y **todas** sus filas se dibujan **siempre** ([ENMIENDA-NEO-2026-12-14 iter 46]): RESPONSABLE (nombre, teléfono, correo, dirección) y Alertas (alergias, dieta, condición); si el dato no existe, la fila queda **visible con valor vacío** (etiqueta presente, sin texto de relleno: ni «—», ni «Ninguna», ni ejemplos de la maqueta). No se oculta ninguna fila ni ningún bloque. Reemplaza la regla anterior «solo si el dato existe» (023). Origen de cada dato en `research.md` R-CAR24-DATOS. **Dirección** y **condición** no existen hoy como campo estructurado: su fila se dibuja siempre y queda vacía; no se inventan ni se rellenan (el «Ninguna activa» de la referencia es de maqueta). Crear los campos sigue siendo decisión aparte de Neo.
- **REQ-CAR24-004** (D24-17): los datos del responsable y de las alertas médicas llegan al render por un **DTO interno de la web** (extensión opcional de `PetCardInput`, `owner?` y `medicalAlerts?`), armado en el cliente con lecturas **autenticadas ya existentes** y los permisos actuales; **no** se añade ningún campo a una respuesta pública ni al QR. El QR sigue codificando solo la URL `/e/{token}`. Pruebas: (i) el payload del QR no contiene ningún dato del responsable; (ii) `GET /api/emergency/{token}` no cambia (`petName`, `criticalAllergies[0..5]`, `contactPhones[0..2]`); (iii) sin permiso de lectura del dato, la fila se dibuja **vacía** (no se oculta, REQ-CAR24-003) y el dato no llega al render.
- **REQ-CAR24-005** (D24-17, propuesta de `/architect` a confirmar por Neo, D24-17-b): un interruptor «Incluir mis datos de contacto en el reverso» y otro «Incluir alertas médicas», **apagados por defecto** (misma regla que el microchip), conservando el estado solo en memoria de la sesión (INV-024-009). Sin interruptor, el PNG compartido entregaría datos personales sin gesto explícito en cada descarga. Si Neo prefiere encendidos por defecto o sin interruptor, basta cambiar la constante; el DTO no cambia.

### Bloque M — Estadísticas agregadas [GH:#181] **[RAMA]**
- **REQ-EST24-001** (D24-06): tabla de contadores diarios agregados `usage_daily_counters (day, metric, total)` con paridad SQLite/PostgreSQL; **solo totales por métrica y día** (día civil `America/Bogota`), sin identificador de persona; el incremento es atómico (`UPSERT … total = total + 1`, ADR-024-04), nunca lectura y luego escritura (Lock). Métricas del MVP: los 8 contadores existentes y los dos de usuarios activos; **los escaneos de QR no entran** (backlog).
- **REQ-EST24-002**: instrumentación de los casos de uso clave **sin bloquear ni fallar** la operación principal (efecto secundario best-effort, con límite de tiempo y sin reintento que bloquee).
- **REQ-EST24-003**: «usuarios activos» diario y mensual se cuentan **al escribir** `last_active_at`: cuando la escritura condicional (T3933) cambia el día o el mes civil `America/Bogota`, se incrementa el contador correspondiente; cada persona cuenta una vez por día y por mes. Se guardan solo como número; no se recalculan desde la columna, que al ser sobrescrita no reconstruye días pasados (dictamen `/rama` A-4).
- **REQ-EST24-004**: vista en `/admin` con filtro de rango de fechas (máx. 366 días) y totales por métrica; `GET /admin/stats/usage`, solo `SUPER_ADMIN` y `OPERATOR` (`SUPPORT` → 403, prueba negativa por rol) (INV-024-003); nada en el portal de usuarios.
- **REQ-EST24-005**: retención de 24 meses (rango máximo de consulta: 366 días) con purga en el barrido existente.

### Bloque N — Costo mensual estimado por usuario [GH:#182]
- **REQ-COS24-001** (D24-07): función pura de cálculo (`estimateMonthlyUserCost`) que, con los topes y tarifas vigentes, devuelve el desglose por rubro y el total mensual **en USD** por usuario si consume el 100 % de cada tope, el tope máximo para los usuarios existentes y el tope proyectado para *N* usuarios activos.
- **REQ-COS24-002**: el desglose y el total se muestran en USD en `/admin → Parámetros`.
- **REQ-COS24-003**: al editar cualquier tope, modelo, región o tarifa, **incluso antes de guardar** (vista previa), el cálculo se actualiza de inmediato. Pruebas de cambio de modelo, región y topes.

### Bloque O — `DEUDA-024-CONSOLIDAR-SECRETS-GCP` (obligatorio)
**Alcance en 024: diseño e implementación (T4170..T4177)**, por decisión de Neo (D24-14 = A, [DECISION-NEO-2026-12-14]). La creación del secreto `argos-master-key` en producción (T4175) solo con orden explícita de Neo.
- **REQ-SEC24-001** (D24-14): consolidación de secretos en Secret Manager que baja el costo **sin perder la separación criptográfica** (una clave de propósito comprometida no revela otra): inventario de los 15 secretos de `terraform/secret_manager.tf`, clasificación derivable/no derivable y derivación HKDF-SHA256 desde `argos-master-key` con `info` distinto por propósito y formato `argos|v1|<propósito>|k<N>`, **enum cerrado de 9 propósitos** (`audit`, `share-ip`, `phone`, `scene-quota`, `invite`, `invite-email-enc`, `unsubscribe`, `suppression`, `registration-ticket`) [ENMIENDA-TRINITY-HKDF-024]: `registration-ticket` es el noveno propósito (ticket de registro, T3952) y no reutiliza `audit`; los 8 primeros corresponden a los 8 secretos derivables y el noveno no tiene secreto legado propio (hoy firma con `auditHmacSecret`, interino). La maestra son **32 bytes aleatorios decodificados** (formato único base64url); la versión de la maestra no va en `info` sino en la versión del secreto y en `ARGOS_MASTER_KEY_VERSION`.
- **REQ-SEC24-002**: la migración es **gradual y no invalida datos existentes**: los datos nuevos usan la clave derivada y se etiquetan `(versión de maestra, versión de propósito)`; la verificación prueba la clave nueva y luego `*_PREV`; las **búsquedas por hash** calculan ambos hashes y consultan `IN (h_nueva, h_prev)` (T24-03); el cifrado AES-GCM usa un propósito distinto de los HMAC y doble lectura por versión. La clave vieja **no se retira hasta la purga más larga** (36 meses).
- **REQ-SEC24-003**: la maestra es obligatoria en producción y **falla cerrada**: sin maestra válida la aplicación no arranca y **no cae a los secretos legados** (T24-12, T24-13); en desarrollo se deriva de una maestra constante y ninguna clave de producción coincide con la de desarrollo. `/trinity` revisa el diseño (T4171) y `/link` ejecuta Terraform solo con orden de Neo (T4175), que no retira los secretos legados en 024.

### No funcionales e invariantes
- **NFR-024-001**: toda tarea se prueba en local (puertos aislados `E2E_API_PORT`/`E2E_WEB_PORT`, IA y correo en `fake`/nulo, sin `pkill`) antes de cualquier test o gate.
- **NFR-024-002**: `npm run test:gate` una sola vez, en la tarea de cierre (CLAUDE.md §7); el checklist previo al `test:gate` y al PR es obligatorio (T4201..T4208).
- **NFR-024-003**: ninguna dependencia nueva sin veredicto de `/merovingian` y firma de Neo.
- **NFR-024-004**: prototipos de `/sati` en 320/1024/1280 aprobados por Neo antes de implementar UI nueva o rediseñada.
- **NFR-024-005**: versión de la feature **`1.5.0`** (decidida por Neo, D24-11) en `package.json` y sus pines antes del `test:gate` final.
- **INV-024-001**: las guardas del backend de eliminación de cuenta (respaldo vigente, contraseña, frase literal) no se debilitan; solo cambia la presentación.
- **INV-024-002**: `last_active_at` y `lastActiveAt` solo existen en `/admin → Gestión de usuarios` y solo para `SUPER_ADMIN` y `OPERATOR` (nunca `SUPPORT`); ninguna respuesta, vista, texto legal, aviso, correo, exportación ni log dirigido al usuario lo contiene ni lo menciona (orden de Neo).
- **INV-024-003**: las estadísticas son agregados por métrica y día, sin identificador de persona ni dato nominal; solo accesibles con sesión de administrador.
- **INV-024-004**: las respuestas públicas de estado de solicitud, restablecimiento y login no revelan si una cuenta, correo o usuario existe ni su estado ni su método de acceso (extiende INV-023-004 e INV-023-012). **El registro es la excepción vigente (D23-19)**: responde 409 `EMAIL-IN-USE` cuando el correo ya existe, y 024 no cambia ese comportamiento; 024 no añade ninguna otra señal de existencia, estado o método de acceso, y el ticket de D24-09 nunca se emite en ese 409 (Trinity T24-17).
- **INV-024-005**: ninguna operación deja a una cuenta sin método de acceso ni sin correo principal (desvincular Google solo con contraseña local, y por D24-13 con correo local).
- **INV-024-006**: la consolidación de secretos conserva separación por propósito: dos propósitos distintos nunca comparten clave derivada (`info` distinto, propósitos de enum cerrado), la clave de cifrado y las HMAC usan propósitos distintos, ningún secreto de un tercero se deriva y la maestra ausente o inválida en producción aborta el arranque sin caer a secretos legados.
- **INV-024-007**: ningún valor visible en la interfaz se muestra en micro-USD; el código convierte.
- **INV-024-008**: en la aplicación, el callback de Google no incluye script inline ni recurso externo, responde `no-referrer`, `no-store` y `X-Content-Type-Options: nosniff`, y la app no registra `code` ni `state`. **Límite explícito**: la URL completa con `?code=…&state=…` **sí** queda en el log de petición de la plataforma (`run.googleapis.com/requests`), fuera del control de la app (`cloud-logging.ts:8-9`); el riesgo es bajo porque el `code` es de un solo uso y está atado a PKCE y a la cookie `argos_oauth`, y `/link` confirma si el query del callback puede excluirse o enmascararse en el sink. Si D24-10 = B, la CSP es exactamente `default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` (sin `'unsafe-inline'`: el CSS de marca va en una hoja del mismo origen o con hash) y el destino del `meta refresh` o enlace es una constante del servidor, nunca derivada de entrada (prueba estática) (Trinity T24-08).
- **INV-024-009**: el borrador de una caja de texto, un token o una contraseña nunca se guardan en `localStorage` ni `sessionStorage` (extiende INV-023-008); la bandera de aviso de aprobación, si existiera, no contiene identidad.
- **INV-024-010** (D24-17, enmienda de INV-023-005 y REQ-CAR23-003 **solo para el PNG**): el PNG del carné puede contener datos del responsable (nombre, teléfono, correo, dirección si existiera; las filas sin dato se muestran vacías, REQ-CAR24-003) y alertas médicas **únicamente** porque el titular con permiso de descarga lo genera y lo comparte; **el lector que escanea el QR no obtiene más datos que hoy** (INV-023-005 y la vista pública de 012 siguen intactos: `petName`, alergias críticas y teléfonos con consentimiento por teléfono). Ninguno de estos datos entra en el QR, en una URL, en un log, en una auditoría ni en un correo; el render es local (Canvas) y no sube el PNG a ningún servidor.

## Casos límite
- **EDGE-024-001**: el permiso de respaldo de 10 minutos vence con la frase y la contraseña ya escritas: el botón se deshabilita y la pantalla pide repetir el paso 1.
- **EDGE-024-002** [ENMIENDA-NEO-2026-12-14] (cargas acumulativas con «Cargar más»): se pagina `/admin → Gestión de usuarios` mientras otro administrador da de baja a un usuario: el cursor no repite ni salta filas y el total se refresca.
- **EDGE-024-003**: reinicio de cuota con fallo de escritura del historial: el reinicio y el registro son una sola transacción; si falla el registro, falla el reinicio.
- **EDGE-024-004** [ENMIENDA-NEO-2026-12-14]: usuario dado de baja por un administrador con hogares compartidos y co-propiedad: sin 409, con transferencia de la propiedad del hogar y de las mascotas sin sucesor al miembro `ACTIVE` más antiguo (prioridad al `ADMIN`; sin miembros `ACTIVE`, se borran como en 023); no se borran los datos del hogar ni de los co-propietarios, y el historial de cuotas queda anonimizado (sin `users.id`) (REQ-USR24-009, REQ-USR24-003). [ENMIENDA-RAMA-R2-024] Con dos o más hogares compartidos: sucesor propio por hogar; asignaciones de terceros en otros hogares conservadas solo si el nuevo propietario es miembro `ACTIVE` de ese hogar, y retiradas si no; el sucesor recibe aviso y el hook de traspaso es idempotente (REQ-USR24-009).
- **EDGE-024-005**: `last_active_at` de una cuenta que nunca volvió a entrar tras la 024: `null` («Sin dato»), nunca la fecha de registro inventada.
- **EDGE-024-006**: **RETIRADO** (D24-04 = A, [DECISION-NEO-2026-12-14]): no hay bloqueo de correo tras la baja; el mismo correo puede volver a registrarse y pasa por aprobación. El ID se conserva solo para trazabilidad.
- **EDGE-024-007**: restablecimiento de una cuenta solo-Google con correo de Google **sin verificar** (no ocurre: el de Google nace verificado) o sin correo: 202 neutro sin envío.
- **EDGE-024-008**: se pide «Crear contraseña» en una cuenta que ya la tiene (otra pestaña): 409 `ERR-CRD24-PASSWORD-ALREADY-SET`, sin sobrescribir.
- **EDGE-024-009**: se desvincula Google con el correo principal puesto en el de Google: el destinatario del aviso se resuelve **antes** de quitar la identidad, el aviso se envía post-commit y el principal vuelve al correo local (REQ-AUT23-012).
- **EDGE-024-010**: la persona aprobada abre «en revisión» sin cookie de ticket (otro navegador o dispositivo): ve el botón «Iniciar sesión» (D24-09 = B degrada a A, nunca un error).
- **EDGE-024-011**: el callback de Google falla o `code` caduca: el mensaje de error de Tipi sigue sin mencionar «ARGOS» y sin filtrar parámetros.
- **EDGE-024-012**: se edita un parámetro de correo con valor fuera de límites o con `email.sending_paused` en verdadero: el servidor rechaza con el código del catálogo y la vista muestra el error sin guardar.
- **EDGE-024-013**: el cálculo del costo recibe un tope vacío, cero o una tarifa ausente: el rubro cuenta 0 y la vista lo rotula «sin tarifa», nunca `NaN`.
- **EDGE-024-014**: varias instancias de Cloud Run ejecutan el barrido del resumen de solicitudes a la vez: una sola reserva por clave; ningún correo duplicado.
- **EDGE-024-015**: la imagen de «Acerca de» se elimina mientras la pestaña está abierta: al fallar la recarga el contenedor se oculta sin parpadeo del fallback de Escenas.
- **EDGE-024-016**: una notificación apunta a una sección que ya no existe o a un recurso borrado: navega a la pestaña y no hace scroll a un ancla inexistente, sin error.
- **EDGE-024-017**: instrumentación de estadísticas con la base ocupada: la operación principal termina bien y el contador se pierde (se acepta, documentado) en lugar de fallar.
- **EDGE-024-018**: rotación de la clave maestra de secretos con hashes vivos: la verificación prueba la clave nueva y luego `*_PREV`, y las búsquedas por hash calculan ambos hashes (`IN (h_nueva, h_prev)`) hasta la purga más larga.
- **EDGE-024-019**: corte de red a mitad de la descarga del respaldo: `busy` se libera en el bloque de cierre, el error se anuncia con `aria-live` y el reintento es manual, sin dejar el botón bloqueado. Prueba: T3913 (Lock).
- **EDGE-024-020**: eliminación de cuenta duplicada entre dos pestañas con el mismo permiso de respaldo: la segunda petición responde 404 o 401 indistinto, sin error de servidor y sin efectos secundarios (sin segundo correo de borrado). Verificar en código. Prueba: T3913 (Lock).
- **EDGE-024-021** ([DECISION-NEO-2026-12-14]): autoeliminación con mascotas co-propiedad y hogar compartido, regla B: se mantiene la sucesión automática de REQ-OWN12-008(c) (la mascota con co-propietario `ACTIVE` pasa a él, sin 409) y el 409 aplica SOLO si la persona es propietaria principal única de un hogar compartido `ACTIVE` (con otros miembros `ACTIVE`); si es solo co-propietaria no principal, se retira su vínculo y la eliminación continúa. Prueba: T3913 y T3916.
  - **[DECISION-NEO-2026-12-14 EDGE-024-021 = B** [ENMIENDA-KEYMAKER-024]: Neo (Nivel 2) resolvió el conflicto con REQ-OWN12-008(c) eligiendo la lectura B: sucesión como en 012 (la mascota pasa al co-propietario `ACTIVE`, sin 409) y 409 solo por hogar compartido `ACTIVE`. La lectura A queda descartada. T3916 desbloqueada.
- **EDGE-024-022**: `cursor` manipulado o caducado, o `limit` = 0, −1, 51 o no numérico en `admin-users`: 422 `ERR-SCHEMA-VALIDATION-FAILED`; un cursor no reconocido se trata como inválido, nunca como inicio de lista. Prueba: T3936 (Lock).
- **EDGE-024-023**: dos `resetUserQuota` simultáneos sobre el mismo usuario: el reinicio se serializa por usuario (bloqueo o condición sobre el valor leído) y el historial encadena antes y después sin filas duplicadas. Prueba de concurrencia real. Prueba: T3936 (Lock).
- **EDGE-024-024**: **NO APLICA** (D24-04 = A, [DECISION-NEO-2026-12-14]): sin bloqueo de correo no hay bypass por alta con Google. El ID se conserva solo para trazabilidad.
- **EDGE-024-025**: la baja invalida los enlaces de restablecimiento y las pruebas de re-autenticación pendientes del usuario; ningún flujo posterior los revive. Prueba: T3936 (Lock).
- **EDGE-024-026** [ENMIENDA-NEO-2026-12-14]: un administrador se da de baja a sí mismo, o se da de baja a la última cuenta `SUPER_ADMIN`: 409 `ERR-USR24-LAST-SUPER-ADMIN`, sin efectos y sin dejar al sistema sin administrador. Verificado: 023 NO lo cubre (`admin-user-deactivation-use-case.ts` solo conserva el bloqueo por hogar o mascotas compartidas; `ERR-ADM11-LAST-SUPER-ADMIN` de 011 aplica solo a delegados). Código en `contracts/errors/error-catalog-0.2.1.json` (DRAFT, `approval: null`, `[PENDIENTE-FIRMA-NEO]`, T3941). Implementación: T3942. Prueba: T3942 y T3936 (Lock). La baja forzada con transferencia (REQ-USR24-009) se implementa en T3943. [ENMIENDA-RAMA-R2-024] **Criterio de «última cuenta SUPER_ADMIN» (BAJA-1)**: la guarda cuenta **personas**, no correos: una persona es una identidad de administrador `SUPER_ADMIN` (raíz o delegado) **vinculada a una cuenta de usuario activa**; dos correos de la misma persona cuentan una sola vez. La autobaja se detecta por esa vinculación (identidad del actor ↔ cuenta objetivo), no solo por coincidencia de correo. [ENMIENDA-H1-R3-024] (sustituido por H-1 = A, ver abajo) Una identidad sin cuenta activa no se cuenta. [ENMIENDA-H1-R3-024] **Regla H-1 = A (decisión definitiva de Neo, 2026-12-14)**: al dar de baja a una persona que es `SUPER_ADMIN` delegado, su fila de delegado pasa a `DISABLED` en la **misma transacción** de la baja y se borran sus sesiones de administración. La raíz no es fila de delegado y no se toca. La última cuenta `SUPER_ADMIN` sigue protegida por la guarda. La guarda cuenta **personas** por identidad (`provider_subject` o correo de identidad), no por correos de cuenta; esto reemplaza el criterio anterior de que la baja no retira el rol del delegado.
- **EDGE-024-027**: dos bajas simultáneas del mismo usuario, o una baja mientras otro reinicia su cuota: la baja es idempotente (mismo resultado o 404 indistinto) y el reinicio sobre una cuenta dada de baja se rechaza. Prueba: T3936 (Lock).
- **EDGE-024-028** ([DECISION-NEO-2026-12-14] D24-09 = B): doble consumo del ticket «en revisión» entre pestañas: el `GET` no consume el ticket (idempotente) y `consumed_at` se marca al iniciar sesión con éxito; la segunda pestaña recibe el 404 indistinto y degrada al botón «Iniciar sesión». Prueba: T3955.
- **EDGE-024-029**: «Crear contraseña» concurrente, o reintento tras una primera petición ya confirmada: escritura condicionada (`WHERE password_hash IS NULL`), solo una gana y el reintento tras éxito se presenta como «ya creada», no como error. Prueba: T3978 (Lock).
- **EDGE-024-030** ([DECISION-NEO-2026-12-14]): desvincular Google sin correo local verificado → 409 `ERR-CRD24-NO-LOCAL-EMAIL` con «Agrega y verifica primero un correo local en tu cuenta». Prueba: T3978.
- **EDGE-024-031**: desvincular Google invalida las pruebas de re-autenticación con Google emitidas para esa cuenta; un segundo intento responde 409 con código propio. Prueba: T3978 (Lock). [ENMIENDA-BLOQUE-D-024] [APPROVED por Neo 2026-12-14] El código propio es `ERR-CRD24-GOOGLE-NOT-LINKED` (409, no reintentable) en `contracts/errors/error-catalog-0.2.2.json` (APPROVED por Neo 2026-12-14); el contrato `contracts/openapi/account-credentials-0.1.1.openapi.yaml` (APPROVED por Neo 2026-12-14) añade `POST /api/account/password/create/reauth` (inicio de la re-autenticación con intención `CREATE_PASSWORD`, prueba ligada a sesión, `sub` y usuario) y documenta el 409. El 413 del cuerpo mayor de 1024 bytes usa el genérico `ERR-SCHEMA-VALIDATION-FAILED` con status 413 (precedente 001/010; sin código nuevo). 0.1.0 y 0.2.1 APPROVED no se editan.
- **EDGE-024-032** ([DECISION-NEO-2026-12-14] [DECISION-NEO-2026-12-14-D]): aviso `GOOGLE_UNLINKED` de un único envío best-effort post-commit, solo al correo local, sin reintento ni outbox. Si el proveedor de correo falla tras el commit, se registra el fallo y no se revierte la desvinculación ni se reenvía. El destinatario (correo local verificado) está garantizado por EDGE-024-030, así que no existe fallo de resolución del destinatario. Si falla la auditoría, la desvinculación no queda a medias (misma transacción). Prueba: T3978.
- **EDGE-024-033**: incrementos simultáneos del mismo `(día, métrica)` desde varias instancias: el total es exacto con N incrementos concurrentes (`UPSERT … total = total + 1`). Prueba de propiedad: T4138 (Lock).
- **EDGE-024-034** ([DECISION-NEO-2026-12-14]): zona horaria del día de agregación = `America/Bogota`: el día civil de cada contador y de la compuerta de cambio de día de `last_active_at` se calcula en esa zona; un acceso a las 23:30 y otro a las 00:20 (Bogotá) cuentan en días distintos. Prueba: T4138.
- **EDGE-024-035**: rango anómalo en `GET /admin/stats/usage` (`from > to`, fechas no ISO, 367 días, días sin datos): 422 `ERR-EST24-RANGE-INVALID` para entradas inválidas, 366 días aceptados, 367 no, y los días sin datos se devuelven como `0` explícito. Prueba: T4138 (Lock).
- **EDGE-024-036** ([DECISION-NEO-2026-12-14]): conteo de usuarios activos con dos instancias o con falla: solo una escritura condicional gana el cambio de día y por tanto solo ella incrementa el contador; si el incremento falla, el conteo de esa persona ese día se pierde (best-effort, EDGE-024-017) y el día sin ningún conteo se muestra como «sin dato», no como `0`. Prueba: T4138.
- **EDGE-024-037** ([DECISION-NEO-2026-12-14], D24-14): producción sin `argos-master-key` o con una maestra inválida (no son 32 bytes decodificados): la aplicación aborta el arranque y **no cae** a los secretos legados; en desarrollo se usa la maestra constante. Prueba: T4173, T4176.
- **EDGE-024-038** ([ENMIENDA-BLOQUE-C-024], D24-09 = B sin tabla): la purga de sesiones borra la sesión del usuario aprobado antes de que venza la cookie del ticket (hasta 14 días): el ticket puede volver a validar y mostrar «aprobada» una vez más. **Riesgo aceptado**: solo revela el estado de la propia solicitud al portador de la cookie; se borra en el siguiente 404 o inicio de sesión.

## Criterios de éxito
- **SC-024-001**: reproducida y corregida la causa del botón «Eliminar mi cuenta»; con los tres requisitos cumplidos el flujo completa; falta uno, queda deshabilitado y se explica cuál.
- **SC-024-002**: `/admin → Gestión de usuarios` pide 20 filas por página y la red muestra una consulta solo al cambiar de página.
- **SC-024-003**: reiniciar una cuota deja una fila de historial visible en el lugar acordado, y ninguna vista o respuesta del usuario contiene `lastActiveAt`.
- **SC-024-004**: una cuenta solo-Google crea su primera contraseña por restablecimiento y por «Mi cuenta» (con re-autenticación), desvincula Google solo si tiene contraseña, y recibe los dos avisos.
- **SC-024-005**: el callback de Google no muestra «ARGOS» y la sesión se conserva en los navegadores probados.
- **SC-024-006**: las 6 claves de correo se editan y persisten; el texto de espera de «Verificar correo» decrementa hasta cero.
- **SC-024-007**: cero cadenas «micro-USD» y cero «Cualquier dominio sirve.» en la interfaz; los cinco textos guía comparten componente.
- **SC-024-008**: cero cajas crema residuales en `web` y `admin` (prueba estática), y el calendario se ve completo a 320/1024/1280 px.
- **SC-024-009**: «Acerca de» sin imagen no muestra cuadro en web ni `?` en `/admin`.
- **SC-024-010**: cada notificación aplicable de ambos portales deja el título visible bajo el header fijo.
- **SC-024-011**: «Volver a Novedades» visible y «Próximamente» publicado con el texto de Neo.
- **SC-024-012**: el panel de estadísticas muestra totales por rango sin exponer personas, y el costo mensual se recalcula al editar un tope sin guardar.
- **SC-024-013**: diseño de consolidación de secretos aprobado por Neo y revisado por `/trinity`, con el plan de migración sin pérdida de datos.
- **SC-024-014**: tras el `test:gate` único, la versión en `package.json` y sus pines coinciden y el `Linked PR` está asociado.

## Anexos — textos exactos (Neo, #176)

**Anexo 1 — Para qué sirve el Modo cuidador**
> Aquí puedes crear rutinas de alimentación, cuidados, toma de medicamentos, paseos, entre otros. Puedes marcar lo que ya se hizo y ver lo que pasó antes.
>
> Como propietario, puedes crear las rutinas, compartirlas, asignar cuidadores, decidir qué pueden hacer y puedes dar un enlace temporal a alguien sin cuenta de Tipi.
>
> Tipi no envía recordatorios ni notificaciones: revisa esta pantalla a la hora de cada tarea.

**Anexo 2 — Para qué sirve compartir con tu veterinario** (menciona la IA de veterinario; la frase final fue **aprobada por Neo** el 2026-12-14)
> Aquí puedes generar un enlace que puedes compartir a tu veterinario con toda la información de tu mascota sin que tenga que crear una cuenta de Tipi.
>
> Puedes decidir qué información incluir, la vigencia del enlace y puedes revocarlo cuando quieras.
>
> Desde la sección Mascotas puedes compartir la información de cada mascota de forma individual.
>
> Desde la sección Gestionar Tipis puedes compartir la información de varias mascotas agrupadas.
>
> Quien abra el enlace también puede usar la IA de veterinario para hacer preguntas sobre la información que compartiste.

**Anexo 3 — Propietarios** (D24-05: lista de acciones críticas verificada en T4033)
> Sabemos que tu mascota puede pertenecer a más de una persona, por eso Tipi te permite agregar hasta 3 propietarios para cada una, para que cada uno pueda gestionarla.
>
> Solo ten en cuenta que para cada acción crítica necesitarás la aprobación de todos. Son acciones críticas: eliminar la mascota, transferirla a otra persona, cambiar quién es el propietario principal, invitar a un nuevo propietario y aceptar a quien reclama la mascota con su microchip.

(T4033, `/keymaker`, 2026-12-14: lista verificada contra `co-ownership.ts`, `owner-request-use-cases.ts` y la spec 012; detalle en `research.md` R-UXC24. La primera frase, con «la aprobación de todos», es literal de Neo (restituida por /architect tras la MEDIA-1 del acta de Oracle); la segunda frase, con la lista de cinco acciones, es la concreción delegada a T4033; «todos» significa todos los demás propietarios activos distintos del solicitante.)

**Anexo 4 — Registro**
> Lleva aquí el control de los datos de tu mascota.

**Anexo 5 — QR** (reemplaza «La ficha pública que se abre al escanear el QR muestra la foto principal…»)
> Aquí puedes generar un QR con datos de tu mascota y tuyos que puedes imprimir y poner en su plaquita.
>
> Al escanear el QR:
> 1. El lector podrá abrir un enlace con la foto y alergias críticas de tu mascota así como tus datos en caso de pérdida.
> 2. El lector podrá dejar sus datos para ser contactado.
> 3. Cuando alguien lea el QR, tú recibirás una notificación en tu página de Tipi indicando que alguien ha leído el QR, independiente de si deja datos o no.

(Corregido por directiva de Neo, 2026-12-14: «tú recibirás» con tilde; punto f del prototipo en `claude/prototipos-024-bloque-g/`.)

## Trazabilidad con features anteriores
| Origen | Relación con 024 |
|---|---|
| 023 Bloque C (T3570..T3585, T3830..T3833) | Base de #179: paginación por cursor, historial de aceptados, `deletionReason`, `TEST_ACCOUNT`, reserva de 30 días. |
| 023 R1/R2 (T3737.., T3834..T3838) | Base de #180, `024-03` y cooldown: restablecimiento, verificación bajo demanda, alertas `PASSWORD_CHANGED`, `GOOGLE_LINKED`, `ACCOUNT_DELETED`. |
| 023 Bloque H (carné), J (Novedades) | Base de #183 y #189. |
| 016 (notificaciones y barrido) | Base de #178 (tipos de notificación) y de D24-12. |
| 022 (parámetros `ai.*`, topes) y 006 (escena) | Base de #182. |
| `DEUDA-008-DESVINCULAR`, `DEUDA-023-VERIFICAR-COOLDOWN-UI`, `DEUDA-024-CONSOLIDAR-SECRETS-GCP` | Cerradas en D, F y O. |
