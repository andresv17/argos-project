# Feature Specification: Invitaciones por correo, carné, novedades y pulido (Feature 023)

**Feature Branch**: `023-invitaciones-carne-novedades-pulido` (a crear localmente desde `main` @ `f63f426` por `/morpheus`; la 022 cerró y fusionó el PR #172)
**Created**: 2026-12-09
**Status**: `APPROVED` (2026-12-10, firmado por Neo, T3509). **Enmienda E1 (2026-12-10)** incorporada por `/architect` a partir de decisiones firmadas hoy por Neo (Nivel 2): D23-19..D23-22 y la reconciliación de D23-01, D23-06 y D23-07 (ver tabla). **Enmienda E2 (2026-12-10, D23-23):** Neo retira la fecha de nacimiento del registro para reducir fricción; queda opcional en «Mi cuenta». **Enmienda E3 (2026-12-10, D23-24):** el perfil propio expone solo el booleano `birthDateSet` para que «Mi cuenta» muestre que la fecha ya está guardada (nunca la fecha); `auth-registration` 0.4.0 `DRAFT`, firma T3816. Neo puede ratificar E1 y E2 re-firmando T3509.
**Input**: `claude/inbox-feature-023.md` (367 líneas, 10 requerimientos de GitHub Project #5), tratado como el prompt funcional de Neo. Lectura de apoyo: `CLAUDE.md`, `claude/entorno-y-lecciones.md`, `claude/registro-proceso-argos.md`, `claude/log-architect.md`, `specs/022-integracion-llm-ia-pulido/*`.

> Regla de redacción: la spec **no inventa decisiones de producto ni autoriza dependencias de Nivel 2**. Las decisiones `D23-NN` fueron **aprobadas por Neo (Nivel 2) el 2026-12-09** y figuran con su texto final abajo; eso no cambia el estado de este documento: spec, plan, tasks y contratos siguen `DRAFT` hasta sus firmas. La versión de cierre es `1.4.0` (MINOR sobre `1.3.0`, D23-16).

## Mapa GH → bloque

| Issue | Prioridad | Bloque | Prefijo de REQ | Contratos |
|---|---|---|---|---|
| [GH:#169] | P1 | A — Auth: correo obligatorio, mayoría de edad por declaración, login dual | `AUT23` | `auth-registration` 0.3.0 (DRAFT; 0.2.0 firmada) |
| [GH:#163] | P1 | B — Cupo mensual y vista de límites del Asistente IA | `CUP23` | `ai-assistant` 0.5.0 + `admin-parameters` 1.14.0 (DRAFT) |
| [GH:#164] | P1 | C — Gestión de usuarios y trazabilidad en `/admin` | `USR23` | `admin-users` 0.1.0 (DRAFT) |
| [GH:#165] | P1 | D — Parámetros y Sugerencias en `/admin` | `ADM23` | `admin-parameters` 1.14.0 (resets de cuota; mismo archivo que B) |
| [GH:#160] | P1 | E — Pulido UX/UI y copy del portal | `UXP23` | ninguno |
| [GH:#76] | P2 | F — Invitaciones por correo (alcance base, D23-01) | `INV23` | `email-invitations` 0.1.0 (DRAFT) |
| [GH:#141] | P2 | G — Datos de contacto del lector del QR | `QRC23` | `emergency-finder-contact` 0.1.0 (DRAFT) |
| [GH:#103] | P3 | H — Carné digital descargable | `CAR23` | ninguno (cliente; D23-13) |
| [GH:#112] | P3 | I — Foto opcional del cuidador | `FOT23` | `care-action-photo` 0.1.0 (DRAFT) |
| [GH:#113] | P3 | J — Novedades / Changelog | `NOV23` | ninguno (contenido estático versionado) |
| **sin GH** | P1 (bug reportado por Neo 2026-12-09) | K — Caché de sesión de «Deja tu sugerencia» | `SUG23` | ninguno (solo cliente; memoria de sesión) |

Orden de ejecución recomendado: gobierno → A → B → C → D → E → F → G → H → I → J → K → cierre (A precede a C por el correo y la baja; B precede a D por los resets; K es independiente y puede ir en paralelo a E, coordinando con T3559).

## Decisiones de Neo (Nivel 2) — `D23-NN` (texto final, aprobadas 2026-12-09)

Neo aprobó D23-01..D23-18 el 2026-12-09 (con los ajustes de D23-12, D23-14 y D23-18) D23-19..D23-22 el 2026-12-10 (Enmienda E1, tras las auditorías T3522 y T3523) y D23-23 el 2026-12-10 (Enmienda E2). La aprobación de las decisiones **no** pasa los documentos a `APPROVED`: spec, plan, tasks y contratos siguen `DRAFT` hasta sus firmas (T3509 y las tareas `[CONTRACT]`).

| ID | Tema | Decisión final |
|---|---|---|
| D23-01 | Alcance de #76 | **A.** Solo invitación por correo (`EmailSenderPort`, interruptor de pausa, límites). Restablecer contraseña, notificaciones por correo y listas con baja RFC 8058 quedan fuera de la 023 (feature propia futura; #76 sigue abierto con el resto). **E1:** la verificación de correo por enlace de los registros NUEVOS entra en la 023 (D23-19, Bloque F); la verificación de cuentas previas y la recuperación de acceso siguen fuera. |
| D23-02 | Invitado con token vigente | **A.** Entra `PENDING` marcado «Invitado por X» (conserva Feature 009). |
| D23-03 | Proveedor de correo real (dependencia Nivel 2) | El proveedor real se elige **tras el veredicto de `/merovingian` (T3623)**. Hasta entonces solo adaptadores de prueba (nulo y memoria) para desarrollo y CI. DNS (SPF/DKIM/DMARC) y secreto en Secret Manager por `/link` bajo `[HUM]` (T3637), condición previa de producción. |
| D23-04 | Fecha de nacimiento | **A.** Se persiste la fecha completa en la cuenta (dato personal), solo para cuenta viva; nunca en logs, auditoría ni API pública. **E2 (D23-23):** ya NO se pide en el registro; es opcional en «Mi cuenta» (estadísticas futuras). |
| D23-05 | Trazabilidad de usuarios eliminados | Registro mínimo con **retención de 36 meses (3 años) contados desde la baja**, luego purga. Campos: ver (a). Sin correo, sin fecha de nacimiento, sin mascotas, sin IP. Reserva del nombre de usuario: ver (b). |
| D23-06 | Mención de la fecha de nacimiento en Términos | **A.** Nueva versión de Términos para los registros nuevos. **E2:** la mención pasa a «fecha opcional en Mi cuenta, para estadísticas y confirmar la edad si se ingresa». **E1:** ya NO hay pantalla ni flujo de re-aceptación (D23-21: las cuentas de la beta cerrada se asumen aceptadas), y la Política de Datos SÍ se actualiza (D23-22). |
| D23-07 | Login por correo | **A.** Se acepta el correo local o el de Google (únicos y normalizados); error uniforme. **E1:** la regla «duplicados históricos entran solo por usuario» queda SUSTITUIDA por D23-19 (el correo es único en el sistema; con 0 duplicados en las 18 cuentas locales verificados el 2026-12-10 no hay cuentas que tratar; en producción la consulta previa de duplicados es obligatoria y, si devolviera alguno, bloquea el despliegue de la migración hasta que Neo decida cuál conserva el correo). |
| D23-08 | Usuarios existentes sin correo | **A.** No se bloquean; se les pide el correo en «Mi cuenta» (banner y campo). |
| D23-09 | Cupos | **A.** Nueva clave `ai.owner.monthly_quota`, **valor por defecto 200**; homogeneización de presentación sin renombrar claves existentes. **Ajuste D23-25:** el Asistente IA del usuario también tiene Período (igual que Escena) y su tope global diario pasa a «Consultas globales por período»; el veterinario tiene tope total por enlace (D23-25 a, b). |
| D23-10 | Baja y restablecimiento desde `/admin` | Baja = eliminación de cuenta (canal «Dado de baja») con step-up. Restablecer contraseña: **A.** clave temporal válida hasta completar el cambio obligatorio o caducar a las 24 h, mostrada una vez; cambio forzado y revocación de sesiones. |
| D23-11 | Roles de Gestión de usuarios | Lectura: `ADMIN` y `SUPER_ADMIN`. **Nota (D-1, confirmado por Neo 2026-12-10):** `ADMIN` = rol de plataforma `OPERATOR` (no existe un rol `ADMIN` literal; `SUPPORT` no lee usuarios). Baja, clave temporal y resets: solo `SUPER_ADMIN`. **Ajuste D23-25 c:** los usuarios se reinician desde Gestión de usuarios, no desde Parámetros; el reinicio de Parámetros es solo de administradores. |
| D23-12 | Foto del cuidador (ajustada) | Se conserva **hasta que termine o se revoque el enlace de cuidador, o 90 días, lo que ocurra primero**, y luego se purga (fila y objeto). Tope 2 MB tras recompresión, 1 foto por acción, sin EXIF, gratuita con cuota diaria. Plan anual diferido. |
| D23-13 | Carné | **A.** PNG generado en el cliente (canvas, sin dependencia), compartir con Web Share y descarga de respaldo; PDF diferido (exigiría librería → `/merovingian`). Microchip y fecha de nacimiento con interruptor antes de descargar. |
| D23-14 | Contacto del lector del QR (ajustada) | Campos: nombre o apodo, medio de contacto (teléfono o texto), nota ≤ 300. **Retención de 45 días.** **3 envíos por IP y token por hora.** **Aviso solo dentro de la app** (016, `QR_CONTACT_LEFT`). Solo con QR activo; el lector no ve datos del dueño que no vea hoy. Sin correo (D23-01 A). |
| D23-15 | Novedades | Fuente en Git (`content/novedades.json`), página pública `/novedades`, enlace discreto en el pie, indicador solo al cambiar MINOR/MAJOR (en `localStorage` solo la versión vista). Lista de correo diferida. |
| D23-16 | Versión de cierre | `1.4.0` (MINOR sobre `1.3.0`). |
| D23-17 | Modelos `NO VERIFICADO` | **Ya resuelta en 022**: los modelos están verificados y no queda la marca. T3602 deja de ser pendiente (resuelta por referencia, sin `[x]`); T3608 queda solo como verificación de que no reaparece. |
| D23-18 | Vaciado masivo de sugerencias (ajustada, opción B) | **B.** El botón de vaciado masivo **se conserva**, protegido con **confirmación escrita** (la frase `VACIAR SUGERENCIAS` de suggestions 0.3.0, ya exigida por el servidor) y visible/operable **solo para `SUPER_ADMIN`**. No se deprecia la operación `cleanup`. **Ajuste D23-25 e:** el botón vive ahora dentro de la tarjeta Sugerencias de Parámetros (limpieza de bandeja), no en la pestaña Sugerencias. |
| D23-19 | Correo único y verificación (M-1, Neo 2026-12-10) | **Todo correo es ÚNICO en el sistema**: un solo titular por correo normalizado, contando el correo local y el de Google de todas las cuentas. Registro, alta con Google, vinculación de Google y cambio de correo en «Mi cuenta» con un correo ya en uso responden `409 ERR-AUTH23-EMAIL-IN-USE` con «El correo seleccionado ya está en uso» y un enlace a «Iniciar sesión» (el enlace a «Recuperar acceso» solo se muestra cuando exista ese flujo; hoy no, D23-01 A). **Verificación:** cuando el envío del Bloque F esté integrado y `email.verification_required` activo, todo registro nuevo exige confirmar el correo con un enlace y la cuenta no puede aprobarse sin ello; el parámetro nace apagado y lo enciende Neo con T3637. Portal cerrado sin usuarios públicos reales: sin cuentas afectadas; las cuentas previas no se obligan a verificar. **Excepción documentada a INV-023-004:** registro y vinculación SÍ revelan «correo en uso» (decisión de Neo); login, invitación y nombre de usuario siguen uniformes. |
| D23-20 | Conservar ambos correos al vincular Google (M-2, Neo 2026-12-10) | **Nunca se borra ni se sobrescribe el correo local** al vincular Google (se elimina `releaseUnverifiedEmail`). Una cuenta puede tener usuario, correo local y correo de Google; los tres sirven para iniciar sesión y los tres son únicos. El usuario elige en su perfil cuál es su **correo PRINCIPAL** (local o Google) para notificaciones y actividad. Si el correo de Google ya pertenece a otra cuenta, la vinculación se rechaza (D23-19); si coincide con el correo local de la MISMA cuenta, se acepta y ese correo queda verificado. |
| D23-21 | Sin re-aceptación de Términos (H-A2, Neo 2026-12-10) | **No se implementa pantalla ni flujo de re-aceptación.** Las cuentas existentes de la beta cerrada se asumen aceptadas; la nueva versión de Términos aplica a los registros nuevos. |
| D23-22 | Política de Privacidad (H-A1, Neo 2026-12-10) | **Se actualiza en esta fase** (Bloque A): correo obligatorio y fecha de nacimiento opcional (solo para estadísticas; E2: ya no se usa para validar 18+ en el registro y no hay edad visible en `/admin` por este dato). La traza de 36 meses y la reserva del username se añaden en el Bloque C (una sola tarea, T3809). Texto final sujeto a la validación de Neo (T3808). |
| D23-23 | Registro sin fecha de nacimiento (Neo 2026-12-10, reducción de fricción) | **Registro (local y Google): se RETIRA `birthDate` del formulario, de `POST /auth/register` y de `chooseGoogleUsername`; se mantiene solo `adultDeclaration: true` (checkbox obligatorio «Soy mayor de edad (18+)»).** **Perfil («Mi cuenta»): `birthDate` queda OPCIONAL, para estadísticas futuras;** si se ingresa se valida ≥ 18 años (huso `America/Bogota`) y nunca se expone en logs ni API pública. Se mantienen M-1, M-2 y H-A2 (D23-19..D23-21). Contrato: `auth-registration` 0.3.0 `DRAFT`, requiere firma de Neo (T3813). |
| D23-25 | Parámetros rediseñado: seis tarjetas, topes del veterinario y del asistente, reinicio de administradores (Neo 2026-12-10) | **(a) Veterinario:** el enlace del veterinario tiene un tope de consultas de por vida (por defecto 10) y un tope diario (por defecto 5); ambos se ajustan desde Parámetros. Cada consulta hecha con el enlace cuenta, incluidas las que se rechazan por estar fuera del tema; al llegar al tope total el enlace se agota. **(b) Asistente IA del usuario:** tiene un Período, igual que la Escena. El tope «Consultas por día en toda la plataforma» (clave `ai.global_daily_cap`) se reemplaza por «Consultas globales por período»; el valor viejo se migra y la clave se retira, sin más preguntas a Neo. **(c) Reinicio de cuota de administradores:** reinicia a todos los `SUPER_ADMIN` a la vez; solo tiene efecto donde los administradores usan la cuota (Escena y Asistente IA del usuario). Los usuarios no se reinician aquí: están en Gestión de usuarios. **(d) Estructura:** Parámetros tiene seis tarjetas contraíbles, en pares (Escena | Asistente IA usuario; Sugerencias | Asistente IA veterinario; Cuentas estadísticas y visitas; Parámetros generales). Las tarjetas de uso comparten las MISMAS secciones en el mismo orden; la que no aplica a una tarjeta no aparece o se muestra como «no aplica». **(e) Sugerencias:** dentro de Parámetros viven la cabecera (texto y foto), el modelo, los textos y fotos de operadores y la limpieza de bandeja (solo `SUPER_ADMIN`); la pestaña Sugerencias fuera de Parámetros queda solo para gestionar las recibidas. Contratos en borrador (`admin-parameters` 1.15.0, `error-catalog` 0.2.3), sin firma. |

### D23-05 — detalle (respuesta a Neo)
**(a) Campos mínimos que quedan tras la baja** (tabla `user_existence_trace`, sin FK a `users`): `username_pseudonym` (el nombre de usuario, único dato identificador conservado; es el que el admin busca), `username_key` (forma normalizada para la reserva), `requested_at`, `accepted_at`, `removed_at`, `deletion_channel` (`ADMIN_BAJA` | `SELF_PORTAL`) y `purge_after` (= `removed_at` + 36 meses). **No quedan**: correo, fecha de nacimiento, contraseña ni hash, mascotas, hogares, IP, textos de IA o sugerencias, ni el id interno de la cuenta.
**(b) Reserva del nombre de usuario (regla propuesta por `/architect`, Neo la confirma al firmar T3572):** SÍ queda reservado, para evitar suplantación (que otra persona tome el nombre de alguien que se fue y se haga pasar por él ante su Manada, cuidadores o contactos). Plazo: **el mismo de la traza, 36 meses desde la baja**, y se libera automáticamente en la purga de la traza (una sola fecha, `purge_after`, sin segundo reloj). Reglas: (1) comparación por forma normalizada (minúsculas, sin acentos), no solo igualdad exacta; (2) el registro y el cambio de usuario con Google responden con el mismo error uniforme de «usuario no disponible» que ya existe, sin revelar que está reservado ni si la cuenta fue eliminada (INV-023-004); (3) sin recuperación del nombre por parte de la misma persona durante la reserva (evita un camino de toma de control; soporte humano fuera de alcance de 023); (4) la reserva cae con la purga o, si Neo lo decide, antes. Alternativa más corta (12 meses) descartada por dejar abierta la suplantación mientras la traza aún existe.

## Alcance y no-alcance

**Dentro**: los bloques A..J del mapa GH (diez requerimientos: #169, #163, #164, #165, #160, #76, #141, #103, #112, #113) y el bloque K (caché de sesión de «Deja tu sugerencia», sin GH, bug reportado por Neo 2026-12-09). **Límite de #76: D23-01 A**, solo la invitación por correo (`EmailSenderPort`, interruptor de pausa y límites). **Fuera**:
- Restablecer contraseña por correo, recuperación de acceso, verificación de correos de cuentas previas, notificaciones por correo y listas con baja RFC 8058 (D23-01 A): feature propia futura; #76 sigue abierto con ese resto. (Entra por E1 solo la verificación por enlace de los registros nuevos, D23-19.)
- Pantalla o flujo de re-aceptación de Términos (D23-21).
- Proveedor real de correo antes del veredicto de `/merovingian` (D23-03): hasta entonces solo adaptadores nulo y memoria; ninguna dependencia de Nivel 2 se autoriza aquí.
- Carné en PDF (D23-13; exigiría librería), plan anual de fotos del cuidador (D23-12) y lista de correo de novedades (D23-15): diferidos.
- Aviso por correo al dueño cuando el lector del QR deja contacto (D23-14: solo dentro de la app) y cualquier dato del dueño que el lector no vea hoy.
- Persistir en `localStorage` o `sessionStorage` la caché de «Deja tu sugerencia» (bloque K, INV-023-008): solo memoria de sesión.
- Cambiar el modelo `households`, renombrar claves de parámetros existentes o editar contratos ya firmados (los siete contratos 023 son aditivos y nacen `DRAFT`).

## Requisitos funcionales

### Bloque A — Auth [GH:#169]
- **REQ-AUT23-001**: el correo es obligatorio al crear cuenta, validado en UI y backend (formato, máx. 254, normalizado).
- **REQ-AUT23-002**: cualquier dominio válido; sin restricción a Gmail.
- **REQ-AUT23-003** (E2, D23-23): el registro local y la elección de usuario en alta con Google NO piden fecha de nacimiento; exigen solo el checkbox «Soy mayor de edad (18+)» (`adultDeclaration: true`) en UI y backend. La fecha de nacimiento enviada al registro se rechaza (`additionalProperties: false`).
- **REQ-AUT23-004**: Términos y Condiciones mencionan que la fecha de nacimiento es opcional, se ingresa en «Mi cuenta» y sirve para estadísticas y para confirmar la edad si se ingresa (D23-06, E2); sin pantalla de re-aceptación (D23-21). La Política de Datos se actualiza en este bloque (correo obligatorio y fecha de nacimiento opcional para estadísticas; D23-22, E2) y deja de decir «No pedimos fecha de nacimiento».
- **REQ-AUT23-005** (E2): la fecha de nacimiento, si el titular la ingresa en «Mi cuenta», se persiste en su cuenta (opcional, `users.birth_date` NULL por defecto) para estadísticas futuras; no hay visualización de edad en `/admin` derivada de este requisito (D23-04, D23-23).
- **REQ-AUT23-006**: tras vincular Google, la cuenta local conserva Google SSO y usuario/correo + contraseña, y **conserva su correo local** (D23-20).
- **REQ-AUT23-007**: el inicio de sesión tradicional acepta nombre de usuario, correo local o correo de Google (D23-07, D23-20), con error uniforme.
- **REQ-AUT23-008**: las cuentas existentes sin correo no se bloquean; se les ofrece completarlo (D23-08), sujeto a la unicidad de REQ-AUT23-009.
- **REQ-AUT23-009**: unicidad global del correo normalizado entre correos locales y de Google; correo en uso = `409 ERR-AUTH23-EMAIL-IN-USE` con el mensaje «El correo seleccionado ya está en uso» y enlace a iniciar sesión (D23-19). Aplica a registro, alta con Google, vinculación de Google y cambio de correo.
- **REQ-AUT23-010**: con `email.verification_required` activo, todo registro nuevo recibe un enlace de confirmación (vigencia 24 h, un solo uso, reenviable con límite); la cuenta no puede aprobarse sin correo verificado y `/admin → Solicitudes` muestra su estado. Las cuentas con Google nacen verificadas (D23-19).
- **REQ-AUT23-011**: vincular Google nunca borra ni sobrescribe el correo local; la cuenta guarda el correo de Google aparte y ambos son únicos (D23-20).
- **REQ-AUT23-012**: el usuario elige en «Mi cuenta» su correo principal (local o Google) para notificaciones y actividad; si el elegido deja de existir (p. ej. se desvincula Google), vuelve al local.
- **REQ-AUT23-013**: la Política de Datos describe correo obligatorio, fecha de nacimiento opcional (solo para estadísticas, nunca pública ni en `/admin`) y, desde el Bloque C, la traza de 36 meses y la reserva del nombre de usuario (D23-22).
- **REQ-AUT23-014** (E2, D23-23): en «Mi cuenta» el titular puede ingresar, cambiar o borrar su fecha de nacimiento de forma OPCIONAL (`PUT /account/birth-date`); si la ingresa se valida ≥ 18 años en UI y backend (año bisiesto, fecha futura, mayor de 120 años, huso civil `America/Bogota`); la respuesta nunca devuelve la fecha y no se registra en logs ni auditoría. **E3 (D23-24):** el perfil propio (sesión y «Mi cuenta») expone únicamente `birthDateSet: boolean`; al recargar, el titular ve que su fecha ya está guardada y puede cambiarla o borrarla, sin verla (INV-023-001).

### Bloque B — Cupo del Asistente IA [GH:#163]
- **REQ-CUP23-001**: cupo mensual por persona del Asistente IA (`ai.owner.monthly_quota`, defecto 200), configurable en `/admin → Parámetros` y aplicado en backend junto al diario y al tope global.
- **REQ-CUP23-002**: los campos de cupos de Escena y Asistente IA se presentan con nomenclatura y estructura homogéneas en `/admin` (D23-09 A, sin renombrar claves).
- **REQ-CUP23-003**: el usuario ve en el Asistente IA su límite y cupo restante (diario y mensual) en un bloque equivalente a `SceneAllowancesPanel`.
- **REQ-CUP23-004**: `GET /api/assistant/status` expone `monthlyQuota` y `monthlyRemaining` sin datos de otros usuarios.

### Bloque C — Gestión de usuarios [GH:#164]
- **REQ-USR23-001**: pestaña `/admin → Gestión de usuarios` con búsqueda por `username`, listado paginado (cursor) y conteo de resultados al final. Filtro de estado: solo `Activo`, `Inactivo` o `Todos` (ACTIVE/INACTIVE/ALL); NO hay «Pendiente» (las solicitudes pendientes viven en «Solicitudes»; REJECTED no entra a la traza ni a esta lista).
- **REQ-USR23-002**: por usuario: fecha y hora de solicitud, de aceptación, estado `Activo`/`Inactivo` (sin edad, D23-23) y consumo de cuotas (Escenas, Asistente IA, Sugerencias).
- **REQ-USR23-003**: filtro/sección de usuarios eliminados con fecha de eliminación y canal (`Dado de baja` o `Eliminación voluntaria por portal web`).
- **REQ-USR23-004**: al eliminar una cuenta por cualquier canal se conserva el registro mínimo de trazabilidad (D23-05).
- **REQ-USR23-005**: el registro de trazabilidad no conserva datos operativos ni personales distintos de los listados en D23-05 (a) y se purga a los 36 meses de la baja.
- **REQ-USR23-013**: el nombre de usuario de una cuenta eliminada queda reservado hasta la purga de su traza (D23-05 b); el registro y la elección de usuario con Google lo rechazan con el error uniforme de usuario no disponible.
- **REQ-USR23-006**: `/admin → Solicitudes` muestra el historial de los últimos 10 usuarios aceptados (usuario, solicitud, aceptación).
- **REQ-USR23-007**: reinicio individual de cuota de Escenas, Asistente IA y Sugerencias por usuario, con confirmación y auditoría.
- **REQ-USR23-008**: baja del usuario (solo `SUPER_ADMIN`) con doble confirmación (`confirm` + `confirmUsername`), motivo cerrado (`reason`: ABUSE, DUPLICATE_ACCOUNT, OWNER_REQUEST, LEGAL_REQUEST, OTHER), step-up (el mecanismo vigente de `/admin`, 5 min, un solo uso, 403 genérico), límite de tasa, auditoría sin datos personales (ni username ni texto libre) y canal `Dado de baja`. Si la cuenta es propietaria de hogar o mascotas compartidas se bloquea con `ERR-ACCOUNT-OWNS-SHARED-HOUSEHOLD`/`-PETS` (409); sin cascada ni transferencia en 023.
- **REQ-USR23-009**: restablecimiento administrativo de contraseña (D23-10), revocando sesiones.
- **REQ-USR23-010**: revocar sesiones activas y desbloquear cuenta son DOS acciones y DOS endpoints separados (`revokeUserSessions`, `unlockUserAccount`).
- **REQ-USR23-011**: control de acceso por rol (D23-11); sin dato de contacto ni contraseña en la vista.
- **REQ-USR23-012**: RETIRADO (D23-23, decisión de Neo 2026-12-10): `/admin` no muestra edad ni fecha de nacimiento; `admin-users` no expone `ageYears`. El identificador se conserva por trazabilidad.

### Bloque D — Parámetros y Sugerencias [GH:#165]
- **REQ-ADM23-001**: (ajustada por D23-25 c) en `/admin → Parámetros` hay un reinicio de la cuota de los administradores, con confirmación en línea y auditoría; ver REQ-ADM23-010 para su alcance (todos los `SUPER_ADMIN`).
- **REQ-ADM23-002**: (ajustada) el reinicio de la cuota de Sugerencias nunca borra sugerencias almacenadas; la cuota de Sugerencias es el tope de «Sugerencias pendientes por persona» (cuántas puede tener a la vez, no mensual) y los usuarios se reinician desde Gestión de usuarios.
- **REQ-ADM23-003**: el vaciado masivo de sugerencias se conserva blindado (D23-18 B): botón visible y operable solo para `SUPER_ADMIN`, confirmación escrita (frase `VACIAR SUGERENCIAS`) y sin clic único; el reinicio de cuota nunca lo invoca. Vive en la limpieza de bandeja de la tarjeta Sugerencias (REQ-ADM23-013).
- **REQ-ADM23-004**: (ajustada por D23-25 d) todas las tarjetas de uso de `Parámetros` comparten las mismas secciones, en el mismo orden, con la estructura de valor vigente / por defecto; ver REQ-ADM23-009.
- **REQ-ADM23-005**: (ajustada) «Texto base de la escena» es contraíble, como sección estándar de las tarjetas.
- **REQ-ADM23-006**: (ajustada) ninguna mención visible a «Bogotá», «día civil de Bogotá» u «hora de Bogotá» en textos de usuario o admin; se usa «hora local», incluidos los avisos de cuota del asistente, de sugerencias y del veterinario.
- **REQ-ADM23-007**: ningún modelo muestra `NO VERIFICADO` (resuelta en 022, D23-17); la 023 solo verifica que no reaparezca.
- **REQ-ADM23-008**: (ajustada por D23-25 e) la pestaña `/admin → Sugerencias` queda solo para gestionar las recibidas; el botón de cargar foto de operadores pasa a Parámetros; ambas vistas quedan alineadas y consistentes (escritorio y móvil).
- **REQ-ADM23-009** (D23-25 d): `Parámetros` muestra seis tarjetas contraíbles, en pares: Escena y Asistente IA del usuario; Sugerencias y Asistente IA del veterinario; Cuentas estadísticas y visitas; Parámetros generales. Las tarjetas de uso tienen las mismas secciones en el mismo orden; una sección que no aplica a una tarjeta no aparece o se muestra como «no aplica». No hay secciones distintas por tarjeta.
- **REQ-ADM23-010** (D23-25 c): el reinicio de cuota de administradores aparece en todas las tarjetas de uso, pero solo tiene efecto en Escena y Asistente IA del usuario. Lo puede usar solo un `SUPER_ADMIN`, reinicia a TODOS los `SUPER_ADMIN` a la vez, pide confirmación y deja auditoría. Nunca reinicia a usuarios.
- **REQ-ADM23-011** (D23-25 b): el Asistente IA del usuario tiene un campo Período, igual que Escena, y un tope «Consultas globales por período» en lugar de «Consultas por día en toda la plataforma». El valor del tope diario anterior se migra al nuevo y la clave vieja se retira.
- **REQ-ADM23-012** (D23-25 a): el enlace del veterinario permite por defecto 5 consultas al día y 10 en total durante toda la vida del enlace; ambos valores se ajustan desde Parámetros. Cuenta cada consulta hecha con el enlace, incluidas las rechazadas por estar fuera del tema; al llegar al tope total el enlace se agota y se avisa con un mensaje claro.
- **REQ-ADM23-013** (D23-25 e): dentro de `Parámetros`, la tarjeta Sugerencias contiene la cabecera (texto y foto), el modelo, los textos y fotos de operadores y la limpieza de bandeja (solo `SUPER_ADMIN`). La pestaña Sugerencias fuera de Parámetros solo gestiona las recibidas.

### Bloque E — Pulido UX/UI [GH:#160]
- **REQ-UXP23-001**: «Solicitudes» muestra el banner estándar de sección.
- **REQ-UXP23-002**: «Agregar mascota» con jerarquía, espaciado y selector de foto legibles.
- **REQ-UXP23-003**: la conversación del Asistente IA (dueño y vista compartida) va en una tarjeta diferenciada; se valida primero si la 022 ya lo resolvió.
- **REQ-UXP23-004**: sin imagen de escena se muestra un estado vacío ilustrativo, no el cuadro con «?».
- **REQ-UXP23-005**: la pestaña «Compartir» pasa a «Compartir con veterinario» sin desbordar la barra en 320 px.
- **REQ-UXP23-006**: en Registro, los requisitos «Falta: …» aparecen solo al escribir y únicamente los pendientes.
- **REQ-UXP23-007**: la tarjeta vacía bajo la caja de «Deja tu sugerencia» no se renderiza.
- **REQ-UXP23-008**: «Acerca de» es una sección nativa y entrar o salir no hace parpadear ni desaparecer «Deja tu sugerencia»; primero se diagnostica si la causa es Acerca de o Sugerencias (la pestaña tampoco carga al recargar).
- **REQ-UXP23-009**: el consentimiento de IA del registro empieza por «Acepto activar…» y los `*` tienen leyenda; se verifica contra lo ya hecho en 022 y solo se corrige la diferencia.

### Bloque F — Invitaciones por correo [GH:#76]
- **REQ-INV23-001**: `EmailSenderPort` hexagonal con adaptadores nulo y memoria (CI/desarrollo); el proveedor real queda tras puerto (D23-03).
- **REQ-INV23-002**: invitar por correo desde «Mi cuenta» y desde el flujo de invitar a Manada/co-propiedad/cuidador cuando el correo no tiene cuenta; respuesta neutra `202`, correo ≤ 254.
- **REQ-INV23-003**: token opaco de un solo uso con vigencia configurable (7 días por defecto); solo se guarda su hash.
- **REQ-INV23-004**: el correo sale del dominio `tipi.pet`, indica quién invita y lleva el enlace `/registro?invite=<token>`; sin mascotas ni datos clínicos.
- **REQ-INV23-005**: listar invitaciones pendientes, reenviar (rota el token) y revocar.
- **REQ-INV23-006**: `/registro?invite=` con token vigente precarga el correo y valida coincidencia con Google SSO.
- **REQ-INV23-007**: al completar el alta el token se consume; si la invitación venía de una Manada o co-propiedad, queda en Solicitudes.
- **REQ-INV23-008**: el invitado entra `PENDING` marcado «Invitado por X» (D23-02).
- **REQ-INV23-009**: tope de invitaciones por usuario y limitador por IP editables en `/admin → Parámetros`; interruptor de pausa de envíos en caliente.
- **REQ-INV23-010**: sin correos ni tokens en claro en logs, auditoría ni respuestas.
- **REQ-INV23-011**: condición previa de producción: dominio, SPF/DKIM/DMARC y secreto del proveedor (`/link`, `[HUM]`).

### Bloque G — Contacto del lector del QR [GH:#141]
- **REQ-QRC23-001**: formulario público acotado en `/e/:token` (nombre o apodo, medio de contacto, nota opcional).
- **REQ-QRC23-002**: aviso in-app a propietario y co-propietarios (tipo nuevo `QR_CONTACT_LEFT`), sin exponer datos de la cuenta del dueño al lector.
- **REQ-QRC23-003**: solo con el QR activo; limitador de 3 envíos por IP y token por hora; validación y saneo estrictos; aviso al dueño solo dentro de la app.
- **REQ-QRC23-004**: los datos del lector se retienen 45 días y se purgan (D23-14).
- **REQ-QRC23-005**: el lector ve un aviso breve del uso de sus datos antes de enviar.

### Bloque H — Carné [GH:#103]
- **REQ-CAR23-001**: carné visual de cada mascota con identidad Tipi, descargable como PNG y compartible (D23-13).
- **REQ-CAR23-002**: contenido: foto o avatar, nombre, especie, raza, edad o fecha de nacimiento, sexo, microchip opcional y QR de emergencia si está activo.
- **REQ-CAR23-003**: el QR solo aparece con la tarjeta de emergencia activa; sin teléfono ni datos del dueño.
- **REQ-CAR23-004**: la generación es una función pura reutilizable (adopciones futuras, Feature 025) sin acoplarse a la ficha.
- **REQ-CAR23-005**: accesible por quien ve la mascota, según permisos existentes.

### Bloque I — Foto del cuidador [GH:#112]
- **REQ-FOT23-001**: foto opcional al completar una acción de cuidado (cuidador con cuenta o con enlace temporal).
- **REQ-FOT23-002**: reutiliza el almacén de medios con URL firmada, sin EXIF/GPS, con tope de peso y resolución.
- **REQ-FOT23-003**: la foto se conserva hasta que termine o se revoque el enlace de cuidador, o 90 días, lo que ocurra primero, y se purga (fila y objeto) (D23-12). Tope 2 MB, 1 foto por acción.
- **REQ-FOT23-004**: la ruta pública del enlace temporal no amplía superficie (sin cookie ni CSRF según 015; token en el cuerpo, no en la ruta).
- **REQ-FOT23-005**: cuota diaria por enlace/cuenta y sin foto el flujo existente no cambia.

### Bloque J — Novedades [GH:#113]
- **REQ-NOV23-001**: página pública `/novedades` sin sesión.
- **REQ-NOV23-002**: fuente de verdad en Git (D23-15), sin tabla en BD.
- **REQ-NOV23-003**: enlace discreto en el pie e indicador solo al publicarse una versión MINOR o MAYOR.
- **REQ-NOV23-004**: redacción para dueños de mascotas, sin jerga.
- **REQ-NOV23-005**: la versión más reciente del contenido coincide con `package.json` (prueba).

### Bloque K — Caché de sesión de «Deja tu sugerencia» [sin GH]
Origen: bug reportado por Neo el 2026-12-09 (al cambiar de pestaña, «Deja tu sugerencia» no queda en caché y vuelve lenta). No tiene Issue en GitHub Projects: **no se inventa un `[GH:#N]`**; sus tareas llevan la marca `[sin GH]` y `gh-project-sync.mjs` no las sincroniza. Base técnica existente: `src/presentation/web/swr-cache.ts` y `about-cache.ts`. Borrador sin versionar solo de referencia: `claude/archivo/023-borrador-suggestions-cache.ts.txt`.
- **REQ-SUG23-001**: al volver a la pestaña «Deja tu sugerencia», la vista pinta al instante el último estado conocido (configuración, consentimiento, «Tus sugerencias» y zona pública) guardado en memoria de sesión, sin spinner bloqueante.
- **REQ-SUG23-002**: al pintar lo guardado, la vista refresca en segundo plano (stale-while-revalidate) y reemplaza lo mostrado cuando llega lo fresco; un fallo del refresco no vacía ni oculta lo ya pintado.
- **REQ-SUG23-003**: la caché vive solo en la memoria del módulo (`swr-cache`), con clave usuario + recurso; se vacía al cerrar sesión y al cambiar de cuenta; tras enviar, aceptar el aviso o borrar una sugerencia, se descarta lo afectado.
- **REQ-SUG23-004**: el texto que se escribe en la caja (borrador) no se guarda en la caché ni en ningún almacenamiento y se descarta al salir.
- **REQ-SUG23-005**: con la función apagada por interruptor, la vista no queda pintada desde la caché (EDGE-023-013) y entrar o salir de «Acerca de» no la hace parpadear (coordinado con REQ-UXP23-008).

### No funcionales e invariantes
- **NFR-023-001**: toda tarea se prueba en local (puertos aislados, sin `pkill`) antes de cualquier test o gate.
- **NFR-023-002**: `npm run test:gate` una sola vez, en la tarea de cierre (CLAUDE.md §7).
- **NFR-023-003**: ninguna dependencia nueva sin veredicto de `/merovingian` y firma de Neo.
- **NFR-023-004**: prototipos de `/sati` en 320/1024/1280 aprobados por Neo antes de implementar UI nueva.
- **INV-023-001**: la fecha de nacimiento (opcional, solo en «Mi cuenta», E2) no aparece en logs, auditoría, telemetría ni API pública; `/admin` no recibe la fecha.
- **INV-023-002**: el registro de trazabilidad de bajas no contiene correo, fecha de nacimiento ni datos de mascotas, y se purga a los 36 meses.
- **INV-023-003**: de los tokens de invitación solo se almacena el hash.
- **INV-023-004**: las respuestas de invitación y login, y las de nombre de usuario no disponible, no permiten enumerar cuentas ni correos. **Excepción de Neo (D23-19):** el registro y la vinculación de Google SIGUEN revelando «El correo seleccionado ya está en uso»; se compensa con limitador por IP en el alta y el 202 neutro de invitaciones.
- **INV-023-005**: el lector del QR no obtiene datos del dueño más allá de lo que la tarjeta ya expone.
- **INV-023-006**: las fotos del cuidador no sobreviven a su plazo de retención (fin o revocación del enlace de cuidador, o 90 días, lo que ocurra primero).
- **INV-023-007**: ninguna acción destructiva masiva es alcanzable con un solo clic; el vaciado masivo de sugerencias exige `SUPER_ADMIN` y confirmación escrita.
- **INV-023-008**: está **prohibido** guardar texto de preguntas o de sugerencias en `localStorage` o `sessionStorage` (ni IndexedDB, Cache API o cookies); la caché de «Deja tu sugerencia» y del Asistente IA vive solo en memoria de sesión (invariantes INV-022-003 y INV-021-004 de 022, vigentes). Una prueba estática lo fija.

- **INV-023-009**: ninguna operación (vincular Google, cambiar correo, restablecer) borra o sobrescribe el correo local de una cuenta sin orden explícita de su titular (D23-20).
- **INV-023-010**: un correo normalizado tiene un solo titular en todo el sistema, local o de Google (D23-19); lo garantizan índices únicos por columna más una comprobación cruzada dentro de la misma transacción.

## Casos límite
- **EDGE-023-001**: invitar un correo que ya tiene cuenta (respuesta idéntica, sin envío distinguible).
- **EDGE-023-002**: token vencido, ya consumido o revocado (mensaje uniforme).
- **EDGE-023-003**: registro con invitación y Google con otro correo.
- **EDGE-023-004** (E2): fecha de nacimiento ingresada en «Mi cuenta» exactamente a 18 años hoy, 29 de febrero, futura, mayor de 120 años; y un registro que envíe `birthDate` es rechazado (422).
- **EDGE-023-005**: dos cuentas históricas con el mismo correo (E1: imposible tras D23-19; si la consulta previa de producción encontrara alguna, la migración se detiene y Neo decide cuál conserva el correo).
- **EDGE-023-006**: baja administrativa y eliminación voluntaria simultáneas (un solo registro de trazabilidad).
- **EDGE-023-007**: usuario con invitaciones pendientes que elimina su cuenta (se revocan).
- **EDGE-023-008**: el QR se desactiva mientras el lector llena el formulario.
- **EDGE-023-009**: lector inunda el formulario o envía HTML/enlaces en la nota.
- **EDGE-023-010**: carné con nombre largo, sin foto, sin microchip o sin QR activo.
- **EDGE-023-011**: la foto del cuidador vence o se revoca el enlace mientras se está viendo (la URL firmada devuelve 404).
- **EDGE-023-012**: versión de `package.json` sin entrada en novedades.
- **EDGE-023-013**: «Deja tu sugerencia» desactivada por interruptor (no debe confundirse con el parpadeo).
- **EDGE-023-014**: cupo mensual agotado con cupo diario disponible, y reinicio por admin en medio de una consulta.
- **EDGE-023-015**: Google ya vinculado sin contraseña local y se intenta iniciar con usuario.
- **EDGE-023-016**: dos cuentas en el mismo navegador (cambio de cuenta o cierre de sesión): la segunda nunca ve lo cacheado de la primera; una respuesta en vuelo de antes del cambio no se pinta.
- **EDGE-023-018**: usuario A con correo local b@hotmail.com vincula Google c@gmail.com: ambos se conservan, los tres identificadores inician sesión y A elige el principal.
- **EDGE-023-019**: el correo de Google a vincular ya es local o de Google de OTRA cuenta (rechazo 409 sin cambios) o es el correo local de la MISMA cuenta (se acepta y queda verificado).
- **EDGE-023-020**: dos registros simultáneos con el mismo correo (con distinta capitalización o puntos de alias): solo uno gana; el otro recibe 409 (comprobación cruzada transaccional, bloqueo consultivo por correo en PostgreSQL).
- **EDGE-023-021**: enlace de verificación vencido, reutilizado o de un correo que el usuario ya cambió (respuesta uniforme 404); reenvío rotando el token y con límite.
- **EDGE-023-022**: correo ocupado por una cuenta `PENDING` sin verificar que nunca se aprueba (riesgo de ocupación de correo ajeno): la resuelve el administrador rechazando y dando de baja la cuenta, que libera el correo; riesgo residual aceptado, a revisar por `/trinity` (T3805).
- **EDGE-023-017**: alguien intenta registrar el nombre de usuario de una cuenta eliminada dentro de los 36 meses (variantes con mayúsculas o acentos incluidas).

## Criterios de éxito
- **SC-023-001**: registro con correo obligatorio y único y checkbox «Soy mayor de edad (18+)» en UI y backend (sin fecha de nacimiento), con login dual comprobado (usuario, correo local y correo de Google tras vincular) y correo principal elegible.
- **SC-023-002**: el Asistente IA muestra límites y aplica cupo mensual.
- **SC-023-003**: Gestión de usuarios consulta, lista eliminados y conserva trazabilidad tras la baja.
- **SC-023-004**: Parámetros y Sugerencias de `/admin` con resets seguros y presentación homogénea.
- **SC-023-005**: los 9 puntos de pulido del portal cumplen sus criterios en 320 y 1280 px.
- **SC-023-006**: una invitación por correo recorre envío (adaptador memoria), registro y consumo del token.
- **SC-023-007**: un lector deja contacto y el dueño recibe el aviso in-app.
- **SC-023-008**: el carné se descarga y comparte con la identidad Tipi.
- **SC-023-009**: la foto del cuidador se adjunta, se ve y se purga.
- **SC-023-010**: `/novedades` publica la versión vigente y el cierre `1.4.0` pasa `test:gate` una vez.
- **SC-023-012**: con el correo `fake`/memoria y `email.verification_required` activo, un registro nuevo recibe el enlace, lo confirma y solo entonces puede aprobarse; sin el parámetro, el registro funciona como antes.
- **SC-023-011**: al volver a «Deja tu sugerencia» la vista pinta al instante el último estado en memoria de sesión, refresca en segundo plano y no guarda texto en `localStorage` ni `sessionStorage`.

## Trazabilidad con features anteriores
Se apoya en 009 (aprobación de cuentas), 012 y 020 (co-propiedad e invitar por correo, `#143`), 015 (cuidador y enlaces temporales), 016 (notificaciones), 018 (seguridad y eliminación de cuenta), 021 (aceptación de Términos y declaración de mayoría de edad), 022 (IA, cupos, Sugerencias). Ningún contrato firmado se edita.
