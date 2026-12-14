# Feature Specification: Pulido UX/UI y gestión de `/admin` (Feature 024)

**Feature Branch**: `024-pulido-ux-gestion-admin` (worktree `/Users/andresvalejo/argos-wt-024`, rama canónica de la feature, rebaseada sobre `origin/main` [ENMIENDA-024-A] (Mifune H-02); la 023 cerró con el PR #185 y su cierre administrativo con el PR #187)
**Created**: 2026-12-14
**Status**: `DRAFT` (Architect, 2026-12-14). Nada en este paquete está `APPROVED` ni `LOCKED`: ese estado y toda marca `[x]` son decisión exclusiva de Neo (Nivel 2). Las decisiones de producto sin resolver están en «Decisiones pendientes de Neo (Nivel 2)».
**Input**: `claude/inbox-feature-024.md` (versión regenerada de la carpeta principal: 13 ítems de GitHub Project #5, `[GH:#179]`, `#175`, `#176`, `#177`, `#178`, `#180`, `#181`, `#182`, `#183`, `#188`, `#189`, `#190`, `#191`) más los requerimientos directos de Neo del 2026-12-13 `024-01..04`, marcados `[sin GH]` (sin Issue; `024-05` es alias de `[GH:#191]`). La fuente canónica del inbox es la copia de la carpeta principal (13 `[GH:#N]`); las copias del worktree y de `docs/cierre-023` están obsoletas y no son fuente [ENMIENDA-024-A] (Mifune H-01). Ver nota de reconciliación. Los cuerpos de #188..#191 se leyeron de GitHub (`gh issue view`, solo lectura). Lectura de apoyo: `CLAUDE.md`, `claude/entorno-y-lecciones.md`, `claude/log-architect.md`, `specs/023-invitaciones-carne-novedades-pulido/*`.

> **Regla de redacción**: la spec no inventa decisiones de producto ni autoriza dependencias de Nivel 2. Lo que el inbox no resuelve va a «Decisiones pendientes de Neo (Nivel 2)» con recomendación; las tareas que dependen de una decisión llevan la marca `[BLOQ D24-NN]` y no se ejecutan hasta que Neo responda.

## Reconciliación del inbox (hallazgo para Morpheus)

| Origen | Estado en 024 |
|---|---|
| Inbox regenerado (carpeta principal, 2026-12-14): 13 ítems con `[GH:#N]` | Todos incluidos. Es la única fuente canónica del 13 GH [ENMIENDA-024-A]. |
| `[SIN-GH:024-01]` bug «Eliminar mi cuenta» (P1) | Incluido como Bloque A (sin Issue; **no se inventa `[GH:#N]`**). |
| `[SIN-GH:024-02]` «cuenta en revisión» ya aprobada | Incluido como Bloque C (sin Issue). |
| `[SIN-GH:024-03]` correo de confirmación previo a la aprobación (`needs-decision`) | Incluido como Bloque C, condicionado a D24-08 (sin Issue). |
| `[SIN-GH:024-04]` calendario cortado a la derecha | Incluido en Bloque H (sin Issue). |
| `[SIN-GH:024-05]` cajas de texto crema | **Duplicado funcional de `[GH:#191]`**: se trabaja bajo `[GH:#191]` y la etiqueta `[SIN-GH:024-05]` queda como alias de trazabilidad. Recomiendo cerrarlo como duplicado. |
| `[SIN-GH:024-01..04]` | Recomiendo a Neo/Morpheus crearles Issue en GitHub para sincronizarlos; mientras tanto sus tareas llevan la marca literal `[sin GH]` y `gh-project-sync.mjs` no las toca. |

## Mapa GH → bloque

| Issue | Bloque | Prioridad | Prefijo de IDs |
|---|---|---|---|
| `[sin GH]` (024-01) | A — Bug: no se habilita «Eliminar mi cuenta» | P1 | `CTA24` |
| `[GH:#179]` | B — Gestión de usuarios en `/admin` | P1 | `USR24` |
| `[sin GH]` (024-02, 024-03) | C — Acceso y registro: «cuenta en revisión» y confirmación de correo | P2 | `ACC24` |
| `[GH:#180]` | D — Contraseña local para cuentas solo-Google y desvincular Google | P2 | `CRD24` |
| `[GH:#190]` | E — Callback de Google OAuth («Continuando en ARGOS») | P2 | `OAU24` |
| `[GH:#188]` | F — Parámetros de correo editables, cooldown de «Verificar correo» y resumen de solicitudes | P2 | `PAR24` |
| `[GH:#175]`, `[GH:#176]` | G — Copy, formularios, USD y textos guía | P2 | `UXC24` |
| `[GH:#191]` (alias `[SIN-GH:024-05]`), `[sin GH]` (024-04) | H — Fondos crema (Superdesign) y calendario cortado | P2 | `UXS24` |
| `[GH:#177]` | I — «Acerca de» sin imagen | P2 | `ABO24` |
| `[GH:#178]` | J — Logo como enlace y scroll exacto de notificaciones | P2 | `NAV24` |
| `[GH:#189]` | K — Novedades: «Volver a Novedades» y «Próximamente» | P2 | `NOV24` |
| `[GH:#183]` | L — Carné digital: nuevo diseño visual | P2 | `CAR24` |
| `[GH:#181]` | M — Estadísticas agregadas de uso | P2 | `EST24` |
| `[GH:#182]` | N — Costo mensual estimado por usuario | P2 | `COS24` |
| (sin Issue; deuda aprobada por Neo) | O — `DEUDA-024-CONSOLIDAR-SECRETS-GCP` | obligatoria | `SEC24` |
| (ninguno) | Gobierno T3900..T3908 y Cierre T4200..T4210 | — | `NFR-024` |

## Clasificación de sensibilidad (para `/rama` y `/trinity`)

| Marca | Dónde | Qué toca |
|---|---|---|
| **[RAMA]** datos personales o persistencia | `#179`: baja administrativa con hogares compartidos, historial de cuotas (`admin_quota_reset_log`), `users.last_active_at` («última vez activo»), fila de trazabilidad de aceptados conservada tras la baja (la cuenta se elimina) [ENMIENDA-024-A], bloqueo de correo (D24-04); `#181` (contadores derivados de actividad); `024-02` (ticket de registro, si D24-09 = B); `024-03` (estado previo a la cola, si D24-08 = B) | Persistencia nueva o retención de datos de personas. |
| **[TRINITY]** autenticación y criptografía | `#180` (contraseña local para cuentas solo-Google, desvincular Google, re-autenticación con Google); `#190` (callback OAuth: cookie `SameSite=Strict`, `Referer`, CSP); `024-01` (guardas de eliminación de cuenta); `024-02` (ticket de registro); `024-03` (token de confirmación); `DEUDA-024` (derivación HKDF de claves) | Credenciales, sesiones, tokens y secretos. |

## Decisiones pendientes de Neo (Nivel 2)

Ninguna se resuelve en este paquete. Cada una lleva mi recomendación. Hasta la respuesta de Neo, sus tareas quedan bloqueadas (`[BLOQ D24-NN]`).

1. **D24-01 — Definición de «Revocar sesiones»** (#179.2). Hoy `revokeUserSessions` (admin-users 0.1.0) invalida las sesiones activas del usuario, y la pantalla ya aclara que «Revocar sesiones y desbloquear son acciones distintas» (`UsersPanel.tsx:472`). Opciones: **A)** mantener el efecto (cierra la sesión del usuario en todos sus dispositivos; no cambia contraseña, no bloquea, no toca enlaces de cuidador ni tokens de Google) y solo aclarar copy; **B)** ampliar el efecto (también enlaces temporales, tokens de Google). **Recomiendo A**: etiqueta «Cerrar sesión en todos sus dispositivos», confirmación «Esta persona tendrá que volver a iniciar sesión. No cambia su contraseña ni bloquea su cuenta» y resultado «Sesiones cerradas». `/keymaker` confirma el efecto real en T3925 antes de redactar el copy final.
2. **D24-02 — Lugar del historial de reinicios de cuota** (#179.3, `needs-decision`). **A)** subsección «Historial de cuotas» dentro del detalle del usuario; **B)** pestaña global de trazabilidad en `/admin`; **C)** ambas. **Recomiendo A**: es donde el administrador ya está mirando la cuota, no añade navegación y evita una lista global que cruza usuarios. Retención recomendada: 36 meses (igual que la traza de existencia de usuarios, `INV-023-002`), purga con el barrido existente.
3. **D24-03 — Qué ve un usuario dado de baja al iniciar sesión** (#179.4). Hoy (a confirmar en T3928) el inicio de sesión responde el 401 uniforme `ERR-AUTH-INVALID-CREDENTIALS`. **A)** mantener el 401 uniforme (no enumera cuentas, `INV-023-004`); **B)** mensaje específico «tu cuenta fue dada de baja» (enumera). **Recomiendo A.** Sin correo ni enlace de apelación por defecto; si Neo quiere un canal de apelación, es otra decisión.
4. **D24-04 — Bloqueo del correo tras una baja administrativa** (#179.4). **A)** no bloquear (la persona puede volver a registrarse y pasa por aprobación; el nombre de usuario sigue reservado 30 días, D23-05 c); **B)** bloquear el correo solo cuando el motivo es `ABUSE`, guardando únicamente un HMAC del correo normalizado (sin correo en claro), con purga a los 36 meses; **C)** bloquear siempre. **Recomiendo B.** Es una persistencia nueva sobre datos de una persona: **[RAMA]** debe dictaminarla; y es el único punto de 024 que necesitaría una clave HMAC adicional (ver D24-14: se deriva por HKDF, sin secreto nuevo).
5. **D24-05 — Acciones críticas de «Propietarios»** (#176.3, la ficha dice «PENDIENTE»). El dominio declara `OwnerRequestAction = DELETE_PET | TRANSFER_PRINCIPAL | CHANGE_PRINCIPAL | INVITE_CO_OWNER | CLAIM_CO_OWNERSHIP | CHIP_DISPUTE` (`src/domain/pet/co-ownership.ts:70`). **No todas exigen la aprobación de todos** (a validar por `/keymaker` en T4033 contra `co-ownership.ts` y el spec 021). **Recomiendo** que el texto cite solo las acciones que el código realmente somete a aprobación de todos los propietarios (candidatas: eliminar la mascota, transferir o cambiar al propietario principal) y que Neo apruebe la lista final antes de publicar. Hasta entonces el bloque lleva el marcador `[PENDIENTE-NEO]` y no se publica.
6. **D24-06 — Alcance de las estadísticas** (#181, «extensible», sin acotar). **Recomiendo** un MVP de 9 contadores diarios agregados: inicios de sesión, correos enviados (por familia: transaccional / notificación / lista), escenas generadas, consultas al Asistente IA (dueño y veterinario), enlaces creados (veterinario, cuidador temporal, QR), escaneos de QR, altas de mascotas, altas de hogares y acciones de cuidado; más «usuarios activos» diario y mensual calculados **una sola vez por día** desde `last_active_at` y guardados solo como número. Retención 24 meses. Visible solo para `SUPER_ADMIN` y `OPERATOR` (grupo `OPERATIONS`, `src/infrastructure/http/admin-role-registry.ts:28`; los roles reales son `SUPER_ADMIN | OPERATOR | SUPPORT`, `src/domain/admin/platform-role.ts:13`; no existe `ADMIN`), y `SUPPORT` recibe 403 con prueba negativa por rol [ENMIENDA-024-A], con filtro de rango (máx. 366 días). Cualquier métrica fuera de la lista queda en `backlog`.
7. **D24-07 — Alcance del costo mensual** (#182). **Recomiendo**: rubros = escenas, Asistente IA del dueño, Asistente IA del veterinario y correos; las tarifas de IA y escenas ya existen en `/admin → Parámetros`; **correos** necesita un parámetro nuevo `email.cost_micro_usd_per_email` (defecto 0, plan Free de Resend) para no inventar una tarifa. Proyección para *N* usuarios: *N* es un campo de la vista previa (no se persiste; defecto 100, rango 1..100000). El cálculo es una **función pura en el cliente** sobre los parámetros que `/admin` ya recibe: **sin ruta nueva** (sí una clave nueva de catálogo: sube el conteo de los oráculos de parámetros).
8. **D24-08 — Confirmar el correo antes de la cola de aprobación** (`[SIN-GH:024-03]`, `needs-decision`). Hallazgo: 023 ya entregó `email.verification_required` (REQ-AUT23-010: con la bandera activa el registro recibe un enlace de 24 h y la cuenta no puede aprobarse sin correo verificado, y `/admin → Solicitudes` muestra el estado) y la verificación bajo demanda (REQ-AUT23-015). Dictamen de fricción: ver `research.md` §R-ACC24-03. Opciones: **A)** no construir un paso nuevo; activar `email.verification_required` en producción (parámetro ya editable desde T4010 con el bloque F); **B)** paso nuevo: la solicitud no entra a la cola hasta confirmar (estado `PENDING_EMAIL` en la máquina de estados `STATE-ACCT9-001`, token de un solo uso, reenvío limitado). **Recomiendo A**: cubre el objetivo (cola sin correos inválidos) sin tocar la máquina de estados, sin persistencia nueva y sin que la persona «desaparezca» del radar del administrador. Con A, las tareas T3956..T3958 no se ejecutan.
9. **D24-09 — Cómo sabe «cuenta en revisión» que la cuenta ya fue aprobada** (`[SIN-GH:024-02]`). La pantalla es pública y sin sesión: no sabe de quién es la solicitud (INV-024-004). **A)** botón «Ya me aprobaron: iniciar sesión» y enlace `/login` en el correo de aprobación (cero estado nuevo, cero enumeración; no es redirección automática); **B)** ticket opaco: al registrarse se emite una cookie `HttpOnly; SameSite=Strict` con un identificador aleatorio de 256 bits (solo se guarda su SHA-256, vigencia 14 días) y `GET /auth/registration-status` responde solo `PENDING`/`APPROVED`/`REJECTED` al portador; si `APPROVED`, la SPA redirige a `/login`. El `GET` **no** consume el ticket (es idempotente: un reintento, prefetch o doble pestaña no lo pierde); `consumed_at` se marca al **iniciar sesión con éxito**, y la respuesta que lo consume borra la cookie con `Set-Cookie` de `Max-Age=0`. El 404 es idéntico byte a byte (cuerpo, cabeceras y latencia) para ticket ausente, inválido, vencido o consumido, y el ticket nunca se emite en el 409 `EMAIL-IN-USE` [ENMIENDA-024-A] (Trinity T24-07). **Recomiendo B** porque es la única forma de cumplir literalmente el criterio de Neo («redirige a login») sin enumerar; es **[RAMA] y [TRINITY]**. Si Neo prefiere A, se ahorra una migración y una ruta.
10. **D24-10 — Pantalla intermedia del callback de Google** (#190, opción A o B). **A)** `302` directo; **B)** conservar la pantalla y re-marcarla como Tipi con el ADN de Superdesign. Hipótesis a probar en el spike T3992: la página con `meta refresh` existe porque Chrome trata una cadena de redirecciones iniciada desde `accounts.google.com` como navegación entre sitios y no envía la cookie `SameSite=Strict` en la petición final; si el spike lo confirma, A rompe la sesión. **Recomiendo B** (pantalla mínima de marca Tipi, sin script inline ni recursos externos); A solo si el spike demuestra que conserva la sesión en Chrome, Safari y Firefox, escritorio y móvil.
11. **D24-11 — Contenido de «Próximamente» y versión** (#189, `needs-decision`). Entrada de Neo requerida: qué ítems van en «Próximamente» de `1.4.0` (hoy ausente) y de la nueva versión. **Recomiendo** que 024 se publique como **`1.5.0`** (MINOR, mismo criterio que D23-16) y que `/neb` proponga el borrador a partir de las secciones de esta spec, pero Neo escribe el texto final. Regla permanente (REQ-NOV24-003): si al cerrar no hay dato de la siguiente feature, se pregunta a Neo.
12. **D24-12 — Resumen de solicitudes tras el enfriamiento** (#188.4). Hoy el aviso se espera a que entre otra solicitud. **A)** el barrido existente de notificaciones (016, `NOTIFICATION_SWEEP`) también revisa la marca `summary_due_at` y envía el resumen al vencer `min_interval_minutes`; **B)** Cloud Scheduler (infra nueva y costo). **Recomiendo A** (sin infraestructura nueva). Con 2 instancias de Cloud Run el barrido ya es ×2 (S-3): el envío se reserva por clave para no duplicar (patrón `notification_email_dispatch`).
13. **D24-13 — Desvincular Google en cuentas sin correo local** (#180.3). Si la cuenta nació con Google y no tiene correo local, al desvincular quedaría sin correo principal. **Recomiendo** bloquear la desvinculación (409) con el texto «Agrega primero un correo a tu cuenta» y no inventar un correo. Tiene efecto en INV-024-005.
14. **D24-14 — `DEUDA-024-CONSOLIDAR-SECRETS-GCP`: estrategia**. **A)** derivación HKDF-SHA256 desde **una clave maestra nueva** (`argos-master-key`) con `info` distinto por propósito y versión, para los secretos derivables (HMAC y claves de cifrado propias); los secretos emitidos por terceros (URL de base de datos, secreto de OAuth de Google, clave de Resend, secreto del webhook, clave de Gemini, correos de administradores, `origin-verify`) **no se derivan**; **B)** un secreto JSON agrupado (menos secretos, pero cualquier cambio rota el JSON completo y una sola versión expone todo: no conserva la separación). **Recomiendo A.** Necesita **un secreto nuevo** (`argos-master-key`) y **un lote de migración**: los hashes ya guardados (IP, teléfono, invitaciones, supresión) se verifican con la clave vieja durante su ventana de vida (`*_PREV` del patrón de rotación existente). Detalle en `research.md` §R-SEC24 y en el Bloque O. **Esta spec no implementa nada de esto.**
15. **D24-15 — Conflicto entre «cero referencias al usuario» y el deber de informar** (#179.5). Neo ordena no mencionar en ningún texto visible al usuario la «última vez activo». Es una orden de producto vigente. Aun así, la política de datos personales exige informar finalidades de tratamiento (Ley 1581/2012, art. 12) y el derecho de acceso del titular se atiende hoy por solicitud a `{contact}` (política, líneas 265-266), **no** por el respaldo descargable: el respaldo exporta solo mascotas y registros (`src/application/use-cases/backup-use-cases.ts:3`; política, línea 305). Es una **brecha previa a 024**, anotada y sin implementar [ENMIENDA-024-A] (Rama). **No decido**: **[RAMA]** dictamina en T3934 si el dato (con la finalidad «seguridad y operación interna») queda cubierto por la cláusula genérica de la política vigente y si el respaldo debe incluirlo. **Recomiendo** cumplir la orden de Neo al pie de la letra (cero texto) **solo si** `/rama` lo valida; si no, Neo decide.
16. **D24-16 — Frecuencia de escritura de `last_active_at`** (#179.5). **Recomiendo** actualizar a lo sumo **una vez por hora por usuario** (no en cada petición) y guardar el instante UTC con precisión de minuto; reduce escrituras y el valor es suficiente para trazabilidad interna. **[RAMA]**.

**Entradas pendientes de Neo que no son decisiones**: (i) imagen o guía visual final del carné (#183, bloqueante de L); (ii) texto final de «Próximamente» (D24-11); (iii) lista final de acciones críticas (D24-05); (iv) Issue de GitHub para `024-01..04` (opcional).

## Alcance y no-alcance

**Dentro**: los 13 `[GH:#N]` del inbox regenerado, los 4 requerimientos directos de Neo no duplicados (024-01..04), `DEUDA-023-VERIFICAR-COOLDOWN-UI` (máximo de 024, dentro del Bloque F) y `DEUDA-024-CONSOLIDAR-SECRETS-GCP` (Bloque O, obligatorio, solo diseño en 024: T4170..T4172) [ENMIENDA-024-A].

**Fuera** (no se diseña): red social o cualquier uso de `last_active_at` hacia el usuario (Neo lo definirá después); métricas nominales de comportamiento; apelación de bajas; rediseño de la máquina de estados de cuentas salvo D24-08 = B; nuevas dependencias de paquetes (`NFR-024-003`); activación de Vertex u otro proveedor; cualquier despliegue (`/link` y Neo).

## Requisitos funcionales

### Bloque A — Bug «Eliminar mi cuenta» [sin GH] (024-01, P1)
- **REQ-CTA24-001**: con respaldo descargado (Paso 1), contraseña no vacía y el texto exacto `ELIMINAR MI CUENTA` (sin recorte distinto del definido por el guarda de dominio), el botón «Eliminar mi cuenta» se habilita y ejecuta el flujo completo. Estado actual del código (a reproducir en T3911, no asumido): `AccountPage.tsx` deshabilita el botón con `disabled={form.busy || token === null}`; `token` solo existe tras «Descargar respaldo» y expira a los 10 minutos, y la pantalla no dice en el botón qué falta. **Hipótesis principal**: el paso 1 no se completó o el permiso venció sin aviso. Otras hipótesis a descartar: comparación de la frase con espacios o minúsculas, estado `busy` que no se libera tras un error de descarga, y la ruta de cuentas solo-Google.
- **REQ-CTA24-002**: el botón permanece deshabilitado si falta la contraseña, el texto no coincide o no hay permiso de respaldo vigente, y la pantalla indica **cuál** requisito falta (texto asociado con `aria-describedby`, sin depender del color) y avisa cuando el permiso de 10 minutos venció.
- **REQ-CTA24-003**: la causa raíz queda en `research.md` y cubierta por una prueba de regresión; el flujo de cuentas solo-Google (`delete-google-confirmationPhrase`) no cambia.

### Bloque B — Gestión de usuarios en `/admin` [GH:#179] (P1)
- **REQ-USR24-001**: `/admin → Gestión de usuarios` muestra **20 usuarios por página** y consulta la página siguiente al servidor solo al cambiar de página; el cliente nunca precarga el resto. Estado actual: el contrato `admin-users` 0.1.3 ya pagina por cursor con `limit` (defecto 20, REQ-USR23-001) y `users-api.ts` envía `limit=20`; lo que falta es verificar que la UI cumple «bajo demanda» (Anterior/Siguiente con pila de cursores, sin precarga) y que el total sale del servidor. Sin ruta nueva.
- **REQ-USR24-002** (D24-01): etiqueta, confirmación y resultado de «Revocar sesiones» sin ambigüedad.
- **REQ-USR24-003** **[RAMA]**: cada reinicio de cuota de un usuario (`resetUserQuota`) se guarda: administrador que lo ejecutó (referencia opaca, no correo), usuario afectado (referencia opaca), función de cuota, instante, valor antes y después. Solo si el reinicio termina bien. Sin texto libre.
- **REQ-USR24-004** (D24-02): el historial se consulta en el lugar acordado de `/admin` (`GET /admin/users/{userRef}/quota-resets`, paginado, solo lectura), más reciente primero.
- **REQ-USR24-005** (D24-03, D24-04): comportamiento de inicio de sesión y de bloqueo de correo de un usuario dado de baja desde `/admin`, documentado en el contrato y cubierto por prueba. El motivo `ABUSE` con bloqueo de correo (si Neo elige B) usa solo HMAC.
- **REQ-USR24-006**: el selector de **motivo de baja** (`ABUSE`, `DUPLICATE_ACCOUNT`, `OWNER_REQUEST`, `LEGAL_REQUEST`, `TEST_ACCOUNT`, `OTHER`) ya se entregó en 023 (T3830..T3833, admin-users 0.1.3). Aquí se **audita** que la UI lo muestre obligatorio, en español claro y alineado con el flujo de baja; solo se corrige lo que no cumpla.
- **REQ-USR24-007** **[RAMA]**: se persiste la **última vez activo** (`users.last_active_at`, D24-16) y se muestra **solo** en `/admin → Gestión de usuarios` (`AdminUserSummary.lastActiveAt`).
- **REQ-USR24-008**: la restricción de Neo es estricta: `lastActiveAt` no aparece en ninguna respuesta, vista, aviso, texto legal ni mensaje dirigido al usuario (ni para decir que no se guarda); una prueba estática lo comprueba (INV-024-002). El conflicto con el deber de informar se resuelve con D24-15.
- **REQ-USR24-009** **[RAMA]**: la **baja administrativa con hogares compartidos** conserva el comportamiento de 023 (el hogar y sus otros miembros no se borran; las mascotas con co-propietarios pasan a los demás; solo se retira a la persona dada de baja). Al dar de baja, **la cuenta y sus datos se eliminan, incluso si la persona había sido aceptada**; lo único que se conserva es la **fila de trazabilidad** de D23-05 (nombre de usuario, fecha de solicitud y de aceptación, fecha y canal de la baja) durante 36 meses, no la cuenta (correo, fecha de nacimiento, contraseña) [ENMIENDA-024-A] (Rama A-3). 024 no altera esa regla y `/rama` verifica que ningún cambio de 024 (historial de cuotas, `last_active_at`, bloqueo de correo) rompa esa regla: todo lo nuevo se purga por la regla de retención de la traza, sin cascada hacia datos del hogar.

### Bloque C — Acceso y registro [sin GH] (024-02, 024-03)
- **REQ-ACC24-001** (D24-09): una cuenta ya aprobada que llega a «Tu solicitud está en revisión» es redirigida a `/login`, con un aviso opcional «Tu cuenta ya fue aprobada».
- **REQ-ACC24-002**: pendiente o rechazada conserva el comportamiento actual; las respuestas públicas no revelan el estado de cuentas ajenas ni si un correo o usuario existe (INV-024-004).
- **REQ-ACC24-003**: el dictamen de fricción de la confirmación de correo previa a la aprobación queda por escrito en `research.md` (§R-ACC24-03) y Neo lo resuelve con D24-08 antes de cualquier código.
- **REQ-ACC24-004** (solo si D24-08 = B): el registro envía un correo de confirmación (token de un solo uso, vigencia 24 h, solo hash SHA-256, reenvío con límite y respuesta neutral); la solicitud entra a la cola de `/admin → Solicitudes` solo tras confirmar, y el texto posterior al registro se actualiza.

### Bloque D — Contraseña local para cuentas solo-Google [GH:#180] [TRINITY]
- **REQ-CRD24-001**: una cuenta solo-Google (sin `passwordHash`) con **correo verificado** (el de Google cuenta, `password-reset-use-cases.ts:91` hoy solo envía `PASSWORD_RESET_GOOGLE_ONLY`) recibe un enlace de restablecimiento de un solo uso para fijar su primera contraseña local; la respuesta pública sigue siendo el 202 neutro (INV-023-012). Al confirmarla se cierran las demás sesiones y se envía el aviso de **creación** (`PASSWORD_CREATED`), no `PASSWORD_CHANGED`.
- **REQ-CRD24-002**: «Mi cuenta» ofrece «Crear contraseña» **solo** a cuentas sin contraseña local, protegido por **re-autenticación previa con Google** reutilizando el patrón de «eliminar cuenta con Google» (`account-google-deletion-use-cases.ts`). La prueba de re-autenticación **no viaja en el cuerpo** (sin `reauthGrantId`): vive en el servidor, ligada al resumen de la sesión de origen y al `sub` vinculado, de un solo uso y 900 s, con una intención nueva `CREATE_PASSWORD` distinta de `DELETE` (el consumo comprueba intención + sesión + `sub` + usuario). El consumo de la prueba y el `UPDATE` del hash, condicional `WHERE password_hash IS NULL`, van en la **misma transacción** [ENMIENDA-024-A] (Trinity T24-01).
- **REQ-CRD24-003** (D24-13): «Desvincular Google» está permitido en backend **y** en UI solo si la cuenta ya tiene contraseña local (y, por D24-13, correo local); si no, 409 con código propio. Hoy `AccountPage.tsx:595` solo muestra el estado (`DEUDA-008-DESVINCULAR`). Exige confirmar con la contraseña actual.
- **REQ-CRD24-004**: alertas de seguridad al correo principal por `PASSWORD_CREATED` y `GOOGLE_UNLINKED`; para `GOOGLE_UNLINKED` el destino se resuelve **antes** de quitar la identidad (si el correo principal era el de Google). Plantillas en `email-transactional` 0.1.5 DRAFT. Sin contraseña, sin token y sin identificador de Google en el correo.
- **REQ-CRD24-005**: toda acción deja auditoría sin datos personales (`PASSWORD_CREATED`, `GOOGLE_UNLINKED`) y el limitador existente de cuenta protege las rutas nuevas.

### Bloque E — Callback de Google OAuth [GH:#190] [TRINITY]
- **REQ-OAU24-001**: cero menciones visibles a «ARGOS» en `<title>` o cuerpo del HTML de los callbacks de Google (`google-auth.routes.ts:62-64`) y de `/admin` (`admin.routes.ts:65-66`): pasan a «Tipi».
- **REQ-OAU24-002** (D24-10): spike documentado de la opción A (302 directo) frente a la sesión `SameSite=Strict` en Chrome, Safari y Firefox, escritorio y móvil, con `ADR-008-03` y `no-referrer` intactos.
- **REQ-OAU24-003**: si se mantiene la pantalla intermedia, se rediseña con identidad Tipi y el ADN de Superdesign, sin script inline ni recurso externo, con `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, la navegación de primer nivel hacia `/` y la CSP exacta de INV-024-008 [ENMIENDA-024-A].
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
- **REQ-UXC24-007**: texto de Compartir, que menciona explícitamente la **IA de veterinario** (Anexo 2).
- **REQ-UXC24-008** (D24-05): texto de Propietarios con las acciones críticas validadas contra el dominio (Anexo 3).
- **REQ-UXC24-009**: texto de Registro (Anexo 4).
- **REQ-UXC24-010**: texto de QR que reemplaza al actual, con la lista numerada 1..3 (Anexo 5). Pruebas unitarias de copy actualizadas.

### Bloque H — Fondos crema (Superdesign) y calendario [GH:#191] (alias `[SIN-GH:024-05]`), [sin GH] (024-04)
- **REQ-UXS24-001**: auditoría completa de `src/presentation/web/` y `src/presentation/admin/` de cuadros, paneles, modales y cajas de confirmación con `bg-cream`, `bg-pastel-cream`, `bg-admin-cream` o `bg-amber-50` usados como tarjeta interior; inventario inicial del Issue: `UsersPanel.tsx` (380, 490, 530), `RegistrationsPanel.tsx` (235), `PromptParameterEditor.tsx` (49), `GroupDeleteButton.tsx` (50), `SuggestionsPanel.tsx` (180), `SceneLimitsPanel.tsx` (79), `SoloArbitrationPanel.tsx` (175), `LegalLayout.tsx` (15), `ShareLinks.tsx` (117, `bg-pastel-cream`). El fondo de página crema `clay` de `styles.css` es la identidad de la página y **no** entra en el barrido (se confirma con `/sati`).
- **REQ-UXS24-002**: los cuadros migrados usan las superficies, bordes, radios y contraste (WCAG AA) del ADN de Superdesign, con foco y estado deshabilitado coherentes; verificación a 320, 1024 y 1280 px.
- **REQ-UXS24-003** (024-05): los tres flujos reportados (baja de usuario, reverificación de identidad, aprobación de solicitudes) y todo `input`, `textarea` y `select` residual siguen el estándar, mediante un componente o clase compartida y una prueba estática que impide reintroducir el fondo crema en cajas de texto.
- **REQ-UXS24-004** (024-04): el selector de fecha (`DateField`, `CalendarDialog.tsx`) se muestra completo, sin recorte a la derecha ni a la izquierda, a 320, 1024 y 1280 px, incluso cerca del borde o dentro de un modal o tarjeta con `overflow` restringido.

### Bloque I — «Acerca de» sin imagen [GH:#177]
- **REQ-ABO24-001**: `/admin` sin imagen de «Acerca de» no muestra el cuadro con «?»: estado neutro y limpio sin ese signo.
- **REQ-ABO24-002**: en la pestaña «Acerca de» de la web, sin imagen, con imagen eliminada o ante `onError`, el contenedor de la imagen se oculta por completo y **no** se reutiliza el fallback de Escenas. Pruebas de los estados «sin imagen» y «error de carga».

### Bloque J — Logo como enlace y scroll de notificaciones [GH:#178]
- **REQ-NAV24-001**: en toda página (internas, públicas y compartidas: enlace de veterinario, ficha pública del QR, enlace de cuidador, `/novedades`, páginas de estado) el logo de Tipi es un enlace a Tipi; en páginas con token no se filtra el token por `Referer` ni se rompe el aislamiento de la vista (`referrerPolicy: no-referrer`, destino `/` sin parámetros). Auditoría de todos los layouts.
- **REQ-NAV24-002**: matriz de todos los tipos de notificación (portal web y `/admin`) que distingue las solo informativas de las que llevan dato o acción, con su pestaña, sección, subpestaña y ancla de destino.
- **REQ-NAV24-003**: en el portal web cada notificación aplicable navega a la pestaña/sección/subpestaña y hace scroll exacto al **título de la sección**, sin que la barra fija en escritorio lo tape (`scroll-mt`); referencia: `QR_CONTACT_LEFT` → pestaña QR → «Contactos del QR».
- **REQ-NAV24-004**: el mismo comportamiento en las notificaciones del portal `/admin` (alcance agregado por Neo el 2026-12-13). Pruebas del mapeo de rutas/anclas y del scroll destino en ambos portales.

### Bloque K — Novedades [GH:#189]
- **REQ-NOV24-001**: el botón inferior del detalle de una novedad dice **«Volver a Novedades»** (`NOVEDADES_TEXT.all`, hoy «Ver todas las novedades»); el estado `not-found` usa el mismo texto, salvo que `/sati` indique otra cosa.
- **REQ-NOV24-002** (D24-11): `content/novedades.json` incluye la sección «Próximamente» para `1.4.0` y para la versión de 024 con el contenido aprobado por Neo; la prueba de alineación versión/catálogo se mantiene.
- **REQ-NOV24-003**: regla permanente documentada en el checklist de Novedades: si al preparar las novedades no hay información de la siguiente feature, se pregunta a Neo qué poner en «Próximamente» antes de cerrar la entrega.

### Bloque L — Carné digital [GH:#183]
- **REQ-CAR24-001**: nuevo diseño del PNG descargable (render Canvas, `pet-card-view.ts`) a partir de la imagen o guía visual que entregue Neo, manteniendo resolución, proporciones, nitidez del QR y accesibilidad. **Bloqueado hasta que Neo entregue la guía.**
- **REQ-CAR24-002**: se conservan las opciones de 023: microchip apagado por defecto, fecha de nacimiento, descarga y compartir, aviso `M-02` con el QR desactivado y los interruptores. Pruebas unitarias y capturas actualizadas.

### Bloque M — Estadísticas agregadas [GH:#181] **[RAMA]**
- **REQ-EST24-001** (D24-06): tabla de contadores diarios agregados `usage_daily_counters (day, metric, total)` con paridad SQLite/PostgreSQL; **solo totales por métrica y día**, sin identificador de persona; el incremento es atómico (`UPSERT … total = total + 1`, ADR-024-04), nunca lectura y luego escritura [ENMIENDA-024-A] (Lock).
- **REQ-EST24-002**: instrumentación de los casos de uso clave **sin bloquear ni fallar** la operación principal (efecto secundario best-effort, con límite de tiempo y sin reintento que bloquee).
- **REQ-EST24-003**: «usuarios activos» diario y mensual se calculan una sola vez por día desde `last_active_at` y se guardan solo como número.
- **REQ-EST24-004**: vista en `/admin` con filtro de rango de fechas (máx. 366 días) y totales por métrica; `GET /admin/stats/usage`, solo `SUPER_ADMIN` y `OPERATOR` (`SUPPORT` → 403, prueba negativa por rol) [ENMIENDA-024-A] (INV-024-003); nada en el portal de usuarios.
- **REQ-EST24-005**: retención de 24 meses con purga en el barrido existente.

### Bloque N — Costo mensual estimado por usuario [GH:#182]
- **REQ-COS24-001** (D24-07): función pura de cálculo (`estimateMonthlyUserCost`) que, con los topes y tarifas vigentes, devuelve el desglose por rubro y el total mensual **en USD** por usuario si consume el 100 % de cada tope, el tope máximo para los usuarios existentes y el tope proyectado para *N* usuarios activos.
- **REQ-COS24-002**: el desglose y el total se muestran en USD en `/admin → Parámetros`.
- **REQ-COS24-003**: al editar cualquier tope, modelo, región o tarifa, **incluso antes de guardar** (vista previa), el cálculo se actualiza de inmediato. Pruebas de cambio de modelo, región y topes.

### Bloque O — `DEUDA-024-CONSOLIDAR-SECRETS-GCP` (obligatorio)
**Alcance en 024: solo diseño (T4170, T4171, T4172).** La implementación (T4173..T4176) pasa a «Fuera de alcance 024 — deuda propia» en `tasks.md` y no cambia el estado de D24-14, que sigue pendiente de Neo [ENMIENDA-024-A] (Mifune H-03).
- **REQ-SEC24-001** (D24-14): diseño aprobado de consolidación de secretos en Secret Manager que baja el costo **sin perder la separación criptográfica** (una clave de propósito comprometida no revela otra): inventario de los 15 secretos de `terraform/secret_manager.tf`, clasificación derivable/no derivable, derivación HKDF-SHA256 con `info` único por propósito y versión.
- **REQ-SEC24-002**: la migración no invalida datos existentes: los hashes ya guardados se verifican con la clave vieja (`*_PREV`) durante su ventana de vida.
- **REQ-SEC24-003**: `/trinity` revisa el diseño antes de implementar; `/link` ejecuta Terraform solo con orden de Neo. **Esta spec no implementa nada.**

### No funcionales e invariantes
- **NFR-024-001**: toda tarea se prueba en local (puertos aislados `E2E_API_PORT`/`E2E_WEB_PORT`, IA y correo en `fake`/nulo, sin `pkill`) antes de cualquier test o gate.
- **NFR-024-002**: `npm run test:gate` una sola vez, en la tarea de cierre (CLAUDE.md §7); el checklist previo al `test:gate` y al PR es obligatorio (T4201..T4208).
- **NFR-024-003**: ninguna dependencia nueva sin veredicto de `/merovingian` y firma de Neo.
- **NFR-024-004**: prototipos de `/sati` en 320/1024/1280 aprobados por Neo antes de implementar UI nueva o rediseñada.
- **NFR-024-005**: versión de la feature en `package.json` y sus pines antes del `test:gate` final (D24-11; recomendada `1.5.0`).
- **INV-024-001**: las guardas del backend de eliminación de cuenta (respaldo vigente, contraseña, frase literal) no se debilitan; solo cambia la presentación.
- **INV-024-002**: `last_active_at` y `lastActiveAt` solo existen en `/admin → Gestión de usuarios`; ninguna respuesta, vista, texto legal, aviso, correo, exportación ni log dirigido al usuario lo contiene ni lo menciona (orden de Neo).
- **INV-024-003**: las estadísticas son agregados por métrica y día, sin identificador de persona ni dato nominal; solo accesibles con sesión de administrador.
- **INV-024-004**: las respuestas públicas de estado de solicitud, restablecimiento y login no revelan si una cuenta, correo o usuario existe ni su estado ni su método de acceso (extiende INV-023-004 e INV-023-012). **El registro es la excepción vigente (D23-19)**: responde 409 `EMAIL-IN-USE` cuando el correo ya existe, y 024 no cambia ese comportamiento; 024 no añade ninwhere otra señal de existencia, estado o método de acceso, y el ticket de D24-09 nunca se emite en ese 409 [ENMIENDA-024-A] (Trinity T24-17).
- **INV-024-005**: ninguna operación deja a una cuenta sin método de acceso ni sin correo principal (desvincular Google solo con contraseña local, y por D24-13 con correo local).
- **INV-024-006**: la consolidación de secretos conserva separación por propósito: dos propósitos distintos nunca comparten clave derivada (`info` distinto), y ningún secreto de un tercero se deriva.
- **INV-024-007**: ningún valor visible en la interfaz se muestra en micro-USD; el código convierte.
- **INV-024-008**: en la aplicación, el callback de Google no incluye script inline ni recurso externo, responde `no-referrer`, `no-store` y `X-Content-Type-Options: nosniff`, y la app no registra `code` ni `state`. **Límite explícito**: la URL completa con `?code=…&state=…` **sí** queda en el log de petición de la plataforma (`run.googleapis.com/requests`), fuera del control de la app (`cloud-logging.ts:8-9`); el riesgo es bajo porque el `code` es de un solo uso y está atado a PKCE y a la cookie `argos_oauth`, y `/link` confirma si el query del callback puede excluirse o enmascararse en el sink. Si D24-10 = B, la CSP es exactamente `default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` (sin `'unsafe-inline'`: el CSS de marca va en una hoja del mismo origen o con hash) y el destino del `meta refresh` o enlace es una constante del servidor, nunca derivada de entrada (prueba estática) [ENMIENDA-024-A] (Trinity T24-08).
- **INV-024-009**: el borrador de una caja de texto, un token o una contraseña nunca se guardan en `localStorage` ni `sessionStorage` (extiende INV-023-008); la bandera de aviso de aprobación, si existiera, no contiene identidad.

## Casos límite
- **EDGE-024-001**: el permiso de respaldo de 10 minutos vence con la frase y la contraseña ya escritas: el botón se deshabilita y la pantalla pide repetir el paso 1.
- **EDGE-024-002**: se pagina `/admin → Gestión de usuarios` mientras otro administrador da de baja a un usuario: el cursor no repite ni salta filas y el total se refresca.
- **EDGE-024-003**: reinicio de cuota con fallo de escritura del historial: el reinicio y el registro son una sola transacción; si falla el registro, falla el reinicio.
- **EDGE-024-004**: usuario dado de baja con hogares compartidos y co-propiedad: no se borran los datos del hogar ni de los co-propietarios (REQ-USR24-009).
- **EDGE-024-005**: `last_active_at` de una cuenta que nunca volvió a entrar tras la 024: `null` («Sin dato»), nunca la fecha de registro inventada.
- **EDGE-024-006**: el correo de un usuario dado de baja por `ABUSE` intenta registrarse (D24-04 = B): respuesta indistinta de un registro normal pendiente de aprobación o rechazo uniforme, sin revelar el bloqueo.
- **EDGE-024-007**: restablecimiento de una cuenta solo-Google con correo de Google **sin verificar** (no ocurre: el de Google nace verificado) o sin correo: 202 neutro sin envío.
- **EDGE-024-008**: se pide «Crear contraseña» en una cuenta que ya la tiene (otra pestaña): 409 `ERR-CRD24-PASSWORD-ALREADY-SET`, sin sobrescribir.
- **EDGE-024-009**: se desvincula Google con el correo principal puesto en el de Google: el aviso se envía **antes** y el principal vuelve al correo local (REQ-AUT23-012).
- **EDGE-024-010**: la persona aprobada abre «en revisión» sin cookie de ticket (otro navegador o dispositivo): ve el botón «Iniciar sesión» (D24-09 = B degrada a A, nunca un error).
- **EDGE-024-011**: el callback de Google falla o `code` caduca: el mensaje de error de Tipi sigue sin mencionar «ARGOS» y sin filtrar parámetros.
- **EDGE-024-012**: se edita un parámetro de correo con valor fuera de límites o con `email.sending_paused` en verdadero: el servidor rechaza con el código del catálogo y la vista muestra el error sin guardar.
- **EDGE-024-013**: el cálculo del costo recibe un tope vacío, cero o una tarifa ausente: el rubro cuenta 0 y la vista lo rotula «sin tarifa», nunca `NaN`.
- **EDGE-024-014**: varias instancias de Cloud Run ejecutan el barrido del resumen de solicitudes a la vez: una sola reserva por clave; ningún correo duplicado.
- **EDGE-024-015**: la imagen de «Acerca de» se elimina mientras la pestaña está abierta: al fallar la recarga el contenedor se oculta sin parpadeo del fallback de Escenas.
- **EDGE-024-016**: una notificación apunta a una sección que ya no existe o a un recurso borrado: navega a la pestaña y no hace scroll a un ancla inexistente, sin error.
- **EDGE-024-017**: instrumentación de estadísticas con la base ocupada: la operación principal termina bien y el contador se pierde (se acepta, documentado) en lugar de fallar.
- **EDGE-024-018**: rotación de la clave maestra de secretos con hashes vivos: la verificación prueba la clave nueva y luego `*_PREV`.
- **EDGE-024-019** [ENMIENDA-024-A]: corte de red a mitad de la descarga del respaldo: `busy` se libera en el bloque de cierre, el error se anuncia con `aria-live` y el reintento es manual, sin dejar el botón bloqueado. Prueba: T3913 (Lock).
- **EDGE-024-020** [ENMIENDA-024-A]: eliminación de cuenta duplicada entre dos pestañas con el mismo permiso de respaldo: la segunda petición responde 404 o 401 indistinto, sin error de servidor y sin efectos secundarios (sin segundo correo de borrado). Verificar en código. Prueba: T3913 (Lock).
- **EDGE-024-021** [ENMIENDA-024-A]: autoeliminación con mascotas co-propiedad y hogar compartido. **Pendiente de decisión** (sin número D24 asignado aún; Neo con `/rama` y `/trinity`); sin número final de prueba (Lock).
- **EDGE-024-022** [ENMIENDA-024-A]: `cursor` manipulado o caducado, o `limit` = 0, −1, 51 o no numérico en `admin-users`: 422 `ERR-SCHEMA-VALIDATION-FAILED`; un cursor no reconocido se trata como inválido, nunca como inicio de lista. Prueba: T3936 (Lock).
- **EDGE-024-023** [ENMIENDA-024-A]: dos `resetUserQuota` simultáneos sobre el mismo usuario: el reinicio se serializa por usuario (bloqueo o condición sobre el valor leído) y el historial encadena antes y después sin filas duplicadas. Prueba de concurrencia real. Prueba: T3936 (Lock).
- **EDGE-024-024** [ENMIENDA-024-A]: alta con Google con el correo de una baja por `ABUSE`. **Pendiente de decisión D24-04**; sin número final de prueba (Lock; incluye la normalización del correo para el HMAC).
- **EDGE-024-025** [ENMIENDA-024-A]: la baja invalida los enlaces de restablecimiento y las pruebas de re-autenticación pendientes del usuario; ningún flujo posterior los revive. Prueba: T3936 (Lock).
- **EDGE-024-026** [ENMIENDA-024-A]: un administrador se da de baja a sí mismo, o se da de baja a la última cuenta `SUPER_ADMIN`: 409 con código propio por añadir al catálogo, sin dejar al sistema sin administrador. Verificar primero si 023 ya lo cubre. Prueba: T3936 (Lock).
- **EDGE-024-027** [ENMIENDA-024-A]: dos bajas simultáneas del mismo usuario, o una baja mientras otro reinicia su cuota: la baja es idempotente (mismo resultado o 404 indistinto) y el reinicio sobre una cuenta dada de baja se rechaza. Prueba: T3936 (Lock).
- **EDGE-024-028** [ENMIENDA-024-A]: doble consumo del ticket «en revisión» entre pestañas. **Pendiente de decisión D24-09**; sin número final de prueba (Lock; con el cambio de T24-07 el `GET` ya no consume).
- **EDGE-024-029** [ENMIENDA-024-A]: «Crear contraseña» concurrente, o reintento tras una primera petición ya confirmada: escritura condicionada (`WHERE password_hash IS NULL`), solo una gana y el reintento tras éxito se presenta como «ya creada», no como error. Prueba: T3978 (Lock).
- **EDGE-024-030** [ENMIENDA-024-A]: desvincular Google con correo local sin verificar. **Pendiente de decisión D24-13**; sin número final de prueba (Lock).
- **EDGE-024-031** [ENMIENDA-024-A]: desvincular Google invalida las pruebas de re-autenticación con Google emitidas para esa cuenta; un segundo intento responde 409 con código propio. Prueba: T3978 (Lock).
- **EDGE-024-032** [ENMIENDA-024-A]: fallo del aviso previo a desvincular Google (proveedor de correo caído). **Pendiente de decisión** (sin número D24 asignado aún; confirmar con `/trinity`: fail-closed propuesto); sin número final de prueba (Lock).
- **EDGE-024-033** [ENMIENDA-024-A]: incrementos simultáneos del mismo `(día, métrica)` desde varias instancias: el total es exacto con N incrementos concurrentes (`UPSERT … total = total + 1`). Prueba de propiedad: T4138 (Lock).
- **EDGE-024-034** [ENMIENDA-024-A]: zona horaria del día de agregación. **Pendiente de decisión de Neo** (sin número D24 asignado aún; relacionada con D24-06); sin número final de prueba (Lock).
- **EDGE-024-035** [ENMIENDA-024-A]: rango anómalo en `GET /admin/stats/usage` (`from > to`, fechas no ISO, 367 días, días sin datos): 422 `ERR-EST24-RANGE-INVALID` para entradas inválidas, 366 días aceptados, 367 no, y los días sin datos se devuelven como `0` explícito. Prueba: T4138 (Lock).
- **EDGE-024-036** [ENMIENDA-024-A]: el cálculo diario de «usuarios activos» corre en dos instancias a la vez o falla a mitad: reserva por clave (patrón de EDGE-024-014) y el día sin cálculo se muestra como «sin dato», no como `0`. Prueba: T4138 (Lock).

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

**Anexo 2 — Para qué sirve compartir con tu veterinario** (debe mencionar la IA de veterinario; **el texto de Neo no la menciona todavía**, la frase final es propuesta del Architect y la aprueba Neo)
> Aquí puedes generar un enlace que puedes compartir a tu veterinario con toda la información de tu mascota sin que tenga que crear una cuenta de Tipi.
>
> Puedes decidir qué información incluir, la vigencia del enlace y puedes revocarlo cuando quieras.
>
> Desde la sección Mascotas puedes compartir la información de cada mascota de forma individual.
>
> Desde la sección Gestionar Manadas puedes compartir la información de varias mascotas agrupadas.
>
> `[PROPUESTA-ARCHITECT]` Quien abra el enlace también puede usar la IA de veterinario para hacer preguntas sobre la información que compartiste.

**Anexo 3 — Propietarios** (`[PENDIENTE-NEO]`, D24-05)
> Sabemos que tu mascota puede pertenecer a más de una persona, por eso Tipi te permite agregar hasta 3 propietarios para cada una, para que cada uno pueda gestionarla.
>
> Solo ten en cuenta que para cada acción crítica (`[PENDIENTE-NEO: lista validada contra el dominio]`) necesitarás la aprobación de todos.

**Anexo 4 — Registro**
> Lleva aquí el control de los datos de tu mascota.

**Anexo 5 — QR** (reemplaza «La ficha pública que se abre al escanear el QR muestra la foto principal…»)
> Aquí puedes generar un QR con datos de tu mascota y tuyos que puedes imprimir y poner en su plaquita.
>
> Al escanear el QR:
> 1. El lector podrá abrir un enlace con la foto y alergias críticas de tu mascota así como tus datos en caso de pérdida.
> 2. El lector podrá dejar sus datos para ser contactado.
> 3. Cuando alguien lea el QR, tu recibirás una notificación en tu página de Tipi indicando que alguien ha leído el QR, independiente de si deja datos o no.

(El texto de Neo dice «tu recibirás»; se conserva literal porque es copy exacto de Neo. Se avisa a Neo de la tilde faltante en «tú» sin corregirla por cuenta propia.)

## Trazabilidad con features anteriores
| Origen | Relación con 024 |
|---|---|
| 023 Bloque C (T3570..T3585, T3830..T3833) | Base de #179: paginación por cursor, historial de aceptados, `deletionReason`, `TEST_ACCOUNT`, reserva de 30 días. |
| 023 R1/R2 (T3737.., T3834..T3838) | Base de #180, `024-03` y cooldown: restablecimiento, verificación bajo demanda, alertas `PASSWORD_CHANGED`, `GOOGLE_LINKED`, `ACCOUNT_DELETED`. |
| 023 Bloque H (carné), J (Novedades) | Base de #183 y #189. |
| 016 (notificaciones y barrido) | Base de #178 (tipos de notificación) y de D24-12. |
| 022 (parámetros `ai.*`, topes) y 006 (escena) | Base de #182. |
| `DEUDA-008-DESVINCULAR`, `DEUDA-023-VERIFICAR-COOLDOWN-UI`, `DEUDA-024-CONSOLIDAR-SECRETS-GCP` | Cerradas en D, F y O. |
