# Veredicto /lock — Feature 024 (casos límite EDGE-*)

**Fecha**: 2026-12-14
**Rama**: `024-pulido-ux-gestion-admin` (worktree `/Users/andresvalejo/argos-wt-024`)
**Alcance**: bloques A (024-01), B (#179), C (024-02/03), D (#180) y M (#181) de `specs/024-pulido-ux-gestion-admin/spec.md`.
**Método**: lectura de `spec.md` (requisitos, decisiones D24-01..16, EDGE-024-001..018), `plan.md` (ADR-024-03/04/06/07) y `contracts/openapi/*` para comprobar si un caso ya está cubierto en otro artefacto. No se editó ningún archivo del paquete. No hay commit ni push.
**Limitación**: el análisis es de especificación. No se reprodujo ningún caso en código ni en base de datos; los puntos que dependen de comportamiento real quedan marcados como "verificar en código".

## Cobertura actual

| Bloque | EDGE existentes | Cobertura |
|---|---|---|
| A (eliminar cuenta) | EDGE-024-001 | Parcial: solo caducidad del permiso de 10 min. |
| B (#179) | EDGE-024-002, 003, 004, 005, 006 | Parcial: paginación con baja concurrente, fallo de historial, hogares, `null`, ABUSE solo en registro por contraseña. |
| C (024-02/03) | EDGE-024-010 | Parcial: solo ticket ausente. |
| D (#180) | EDGE-024-007, 008, 009 | Parcial: secuencial, no concurrente; sin caso de desvinculación con correo local no verificado. |
| M (#181) | EDGE-024-017 | Parcial: solo BD ocupada; no cubre pérdida por concurrencia ni rangos. |

## Hallazgos

Cada hallazgo tiene un escenario reproducible (Entrada + Estado = Fallo). Los marcados **EDGE nuevo** deben formalizarse en `spec.md` > «Casos límite» (lo redacta `/architect`, no `/lock`).

### Bloque A — Eliminar mi cuenta (`spec.md` > Bloque A, REQ-CTA24-001..003)

1. **Red caída durante la descarga del respaldo deja la pantalla bloqueada.** Entrada: «Descargar respaldo» con corte de red a mitad de la descarga. Estado: `busy = true`, `token = null`. Fallo: el botón queda deshabilitado sin mensaje que diga qué hacer. El spec lista «`busy` que no se libera tras un error de descarga» solo como hipótesis (REQ-CTA24-001), sin EDGE. **EDGE nuevo: EDGE-024-019.** Mitigación: liberar `busy` en el bloque de cierre; error anunciado con `aria-live`; reintento manual.

2. **Eliminación duplicada entre pestañas.** Entrada: dos pestañas con el mismo permiso de respaldo; se confirma la eliminación en ambas. Estado: la primera borra la cuenta. Fallo posible: la segunda responde 500 o borra filas residuales. **EDGE nuevo: EDGE-024-020.** Exigir: la segunda petición responde 404 o 401 indistinto, sin error de servidor y sin efectos secundarios (sin segundo correo de confirmación de borrado). Verificar en código.

3. **Autoeliminación con mascotas co-propiedad y hogar compartido.** Entrada: un propietario elimina su propia cuenta (flujo de Bloque A) y tiene mascotas con co-propietarios y un hogar compartido. Estado: EDGE-024-004 solo cubre la **baja administrativa** (REQ-USR24-009). El spec no define qué pasa en la autoeliminación. Fallo: el hogar o las mascotas de terceros quedan huérfanos o se borran en cascada. **EDGE nuevo: EDGE-024-021**, con decisión previa de Neo o `/rama`/`/trinity`: la autoeliminación sigue el mismo tratamiento que la baja (sin cascada hacia datos del hogar ni de co-propietarios).

### Bloque B — Gestión de usuarios (`spec.md` > Bloque B, REQ-USR24-001..009)

4. **Cursor o límite anómalos en la paginación.** Entrada: `cursor` manipulado o caducado, o `limit` = 0, −1, 51, `abc`. Estado: REQ-USR24-001 solo fija el defecto de 20 y el contrato dice 1..50; no se dice qué responde el servidor. Fallo: 500 o volcado de error. **EDGE nuevo: EDGE-024-022.** Respuesta 400 con código del catálogo; cursor no reconocido se trata como inválido, no como inicio de lista. Verificar que `admin-users` 0.2.0 lo declara.

5. **Dos reinicios de cuota simultáneos dejan historial incoherente.** Entrada: dos administradores ejecutan `resetUserQuota` sobre el mismo usuario a la vez. Estado: ambos leen el valor previo `X`. Fallo: dos filas de historial con `antes = X, después = 0`; el encadenado antes/después se rompe. EDGE-024-003 trata solo el fallo de escritura, no la concurrencia. **EDGE nuevo: EDGE-024-023.** Serializar el reinicio por usuario (bloqueo o condición sobre el valor leído) y que el historial encadene antes/después.

6. **Bypass de la baja por ABUSE mediante alta con Google.** Entrada: usuario dado de baja con motivo `ABUSE` (D24-04 = B) intenta darse de alta con «Continuar con Google» usando el mismo correo. Estado: EDGE-024-006 y REQ-USR24-005 solo cubren el **registro por contraseña**. Fallo: se crea una cuenta nueva por la vía OAuth. Además, la normalización del correo para el HMAC (mayúsculas, espacios, Unicode, variantes de proveedor) no está especificada. **EDGE nuevo: EDGE-024-024.** El bloqueo aplica a todas las rutas de alta; la normalización queda definida y probada. Es un punto [TRINITY] y [RAMA], condicionado a que Neo elija D24-04 = B.

7. **Tokens y grants vigentes sobreviven a la baja.** Entrada: un enlace de restablecimiento o un grant de re-autenticación con Google emitido antes de la baja. Estado: el spec no dice si la baja los invalida (D24-01 solo habla de sesiones). Fallo: la persona dada de baja fija una contraseña después de la baja. **EDGE nuevo: EDGE-024-025.** La baja invalida tokens de restablecimiento y grants pendientes; ningún flujo posterior los revive.

8. **Autobaja del administrador y baja de la última cuenta SUPER_ADMIN.** Entrada: un `ADMIN` se da de baja a sí mismo, o se da de baja al único `SUPER_ADMIN`. Estado: el spec no lo menciona. Fallo: el sistema queda sin administrador que pueda operar. Verificar si 023 ya lo cubre; si no, **EDGE nuevo: EDGE-024-026** (409 con código propio; la última cuenta `SUPER_ADMIN` no se puede dar de baja).

9. **Dos bajas o una baja con cambio de cuota a la vez.** Entrada: dos administradores dan de baja al mismo usuario en el mismo instante, o uno da de baja mientras otro reinicia su cuota. Fallo: segunda baja con error de servidor o historial de cuota escrito sobre una cuenta ya eliminada. **EDGE nuevo: EDGE-024-027.** La baja es idempotente (la segunda responde el mismo resultado o 404 indistinto) y el reinicio sobre cuenta dada de baja se rechaza.

### Bloque C — Acceso y registro (`spec.md` > Bloque C, REQ-ACC24-001..004)

10. **Doble consumo del ticket «en revisión».** Entrada: dos pestañas del mismo navegador consultan `GET /auth/registration-status` con la misma cookie cuando la cuenta ya está aprobada (D24-09 = B). Estado: el ticket se consume en la primera. Fallo: la segunda consulta puede dar un error o una segunda redirección con estado inconsistente. Además, un ticket inexistente y uno caducado deben responder igual (INV-024-004), y el spec no lo fija. **EDGE nuevo: EDGE-024-028.** Consumo atómico del ticket; ticket inexistente, caducado o consumido responde igual al portador; ninguna segunda sesión.

11. **Aprobación revertida mientras la persona mira «en revisión».** Entrada: la solicitud pasa de `PENDING` a `REJECTED` mientras la pestaña está abierta. Fallo: la SPA muestra «en revisión» indefinidamente o un estado previo. Caso menor. Se puede cubrir con el sondeo de EDGE-024-028 (sin nuevo EDGE; anotar en el criterio de REQ-ACC24-002).

### Bloque D — Contraseña local y desvincular Google (`spec.md` > Bloque D, REQ-CRD24-001..005)

12. **Creación de contraseña concurrente.** Entrada: dos peticiones «Crear contraseña» con grants válidos llegan a la vez, o una pestaña reintenta tras un corte de red que ya había confirmado la primera. Estado: EDGE-024-008 cubre solo el caso secuencial (otra pestaña). Fallo: ambas pasan la comprobación y la segunda sobrescribe el hash; o el reintento tras éxito muestra un error al usuario cuando la contraseña ya quedó creada. **EDGE nuevo: EDGE-024-029.** Escritura condicionada (`WHERE password_hash IS NULL`); solo una gana; el reintento tras éxito se presenta como «ya creada», no como error. Verificar en código y contrato `account-credentials` 0.1.0.

13. **Cuenta sin método de acceso tras desvincular con correo local no verificado.** Entrada: cuenta solo-Google con correo local **sin verificar**; el usuario desvincula Google. D24-13 exige correo local, pero no que esté verificado. Estado: REQ-CRD24-001 exige correo verificado para el restablecimiento. Fallo: la cuenta queda sin contraseña y con un correo que no puede recibir el restablecimiento. Viola el espíritu de INV-024-005 (ninguna operación deja a una cuenta sin método de acceso). **EDGE nuevo: EDGE-024-030.** Desvincular exige correo local verificado (o la regla de D24-13 se amplía y se documenta).

14. **Grant de re-autenticación vigente tras desvincular.** Entrada: un grant de re-autenticación con Google sigue vivo cuando se desvincula la identidad de Google, o dos sesiones distintas hacen la misma acción. Fallo: el grant permite «Crear contraseña» sobre una identidad que ya no existe. **EDGE nuevo: EDGE-024-031.** Desvincular invalida los grants de Google emitidos para esa cuenta; el segundo intento responde 409 con código propio.

15. **Fallo del aviso previo a la desvinculación.** Entrada: el correo principal era el de Google y el proveedor de correo está caído cuando se desvincula (EDGE-024-009 presume que el aviso sale). Estado: REQ-CRD24-004 dice que el aviso se envía **antes** de quitar la identidad, pero no dice qué pasa si falla. Fallo: o se desvincula sin aviso (sin trazabilidad para el titular) o la operación falla sin explicación. **Decisión de producto/seguridad sin cerrar.** Propuesta: **EDGE nuevo: EDGE-024-032**, fail-closed: si el aviso no se encola, la desvinculación no se ejecuta y responde un error con código propio. Confirmar con `/trinity`.

### Bloque M — Estadísticas (`spec.md` > Bloque M, REQ-EST24-001..005; plan ADR-024-04)

16. **Pérdida silenciosa de contadores por lectura-modificación-escritura.** Entrada: dos instancias de Cloud Run incrementan el mismo `(día, métrica)` a la vez. Estado: la spec no exige atomicidad (REQ-EST24-001 solo dice «tabla con totales»); el plan sí fija `UPSERT … total = total + 1` (ADR-024-04). Fallo: si se implementa como leer y luego escribir, se pierden incrementos sin error. EDGE-024-017 acepta pérdida solo por BD ocupada, no por carrera. **EDGE nuevo: EDGE-024-033.** Incremento atómico obligatorio; la prueba concurrente debe mostrar el total exacto con N incrementos simultáneos. Trasladar la exigencia de ADR-024-04 a REQ-EST24-001, que es lo que ven `/keymaker` y `/seraph`.

17. **Día sin definir (zona horaria).** Entrada: un evento a las 23:58 hora local (Colombia, UTC−5) cae en otro día si `day` se calcula en UTC. Estado: la spec no dice en qué zona se agrupa `day` ni cómo se calcula el «activo diario». Fallo: el mismo evento cuenta en dos días según el servidor, o el «activo diario» sale desplazado. **EDGE nuevo: EDGE-024-034.** La zona de agregación se fija y documenta (propuesta: UTC, con la etiqueta visible en la vista). Un evento cerca de medianoche cae en un solo día.

18. **Rango de fechas anómalo.** Entrada: `GET /admin/stats/usage` con `from > to`, fechas no ISO, rango de 367 días, o días sin datos. Estado: REQ-EST24-004 fija el máximo de 366 días, pero no el resto. Fallo: 500, o días sin registro omitidos, o confundidos con `null`. **EDGE nuevo: EDGE-024-035.** Entradas inválidas responden 400 con código del catálogo; los días sin datos se devuelven como `0` explícito; 366 días se aceptan y 367 no.

19. **Usuarios activos calculados dos veces o no calculados.** Entrada: el cálculo diario de «activos» corre en dos instancias a la vez, o falla a mitad. Estado: REQ-EST24-003 dice «una sola vez por día» sin mecanismo. Fallo: el número se cuenta doble, o falta el día y la vista muestra `0` en lugar de «sin dato». Además, `last_active_at` se escribe como máximo una vez por hora (D24-16), así que el dato es hasta una hora desfasado; esto debe declararse. **EDGE nuevo: EDGE-024-036.** Reserva por clave (mismo patrón que EDGE-024-014); día sin cálculo se muestra como «sin dato».

## Resumen de EDGE nuevos propuestos

| Propuesta | Bloque | Tema | Depende de decisión |
|---|---|---|---|
| EDGE-024-019 | A | Red caída en descarga de respaldo | No |
| EDGE-024-020 | A | Eliminación duplicada entre pestañas | No |
| EDGE-024-021 | A / B | Autoeliminación con hogares compartidos | Sí (Neo / `/rama`) |
| EDGE-024-022 | B | Cursor o límite anómalos | No |
| EDGE-024-023 | B | Reinicios de cuota concurrentes | No |
| EDGE-024-024 | B | Bypass de ABUSE por alta con Google | Sí (D24-04 = B) |
| EDGE-024-025 | B | Tokens y grants tras la baja | No |
| EDGE-024-026 | B | Autobaja y última cuenta SUPER_ADMIN | No (verificar 023) |
| EDGE-024-027 | B | Bajas o cuotas concurrentes | No |
| EDGE-024-028 | C | Doble consumo del ticket | Sí (D24-09 = B) |
| EDGE-024-029 | D | Creación de contraseña concurrente | No |
| EDGE-024-030 | D | Desvincular con correo local no verificado | Sí (D24-13) |
| EDGE-024-031 | D | Grant de re-autenticación tras desvincular | No |
| EDGE-024-032 | D | Fallo del aviso previo a desvincular | Sí (`/trinity`) |
| EDGE-024-033 | M | Pérdida de contadores por carrera | No |
| EDGE-024-034 | M | Zona horaria del día | Sí (Neo: zona) |
| EDGE-024-035 | M | Rango de fechas anómalo | No |
| EDGE-024-036 | M | Usuarios activos duplicados o ausentes | No |

Son 18 propuestas. Los pares 024-021, 024-024, 024-028, 024-030, 024-032 y 024-034 dependen de decisiones de Neo y deben esperar a su respuesta.

## Recomendaciones de proceso

- Los EDGE que no dependen de decisión (019, 020, 022, 023, 025, 026, 027, 029, 031, 033, 035, 036) pueden entrar al spec en la próxima enmienda de `/architect`, con su prueba en `/seraph`.
- La regla de `/lock` es que cada EDGE tenga reproducción. Para 023, 029 y 033 la reproducción exige una prueba de concurrencia real; se propone a `/seraph` como prueba de propiedad.
- No se hallaron contradicciones entre `spec.md` y los contratos. La diferencia que sí existe es que ADR-024-04 (atomicidad de contadores) y ADR-024-03 (escritura de `last_active_at` una vez por hora) están en el plan y no en la spec.

## Estado

- Ningún archivo de `spec.md`, `plan.md` o `tasks.md` fue modificado.
- Sin commit ni push.
- Escalaciones: los puntos marcados con decisión pendiente van a Neo a través de Morpheus; no se resuelven aquí.
