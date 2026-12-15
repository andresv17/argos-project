# Acta /rama — Feature 024 (datos personales, retención y ciclo de vida)

- **Fecha:** 2026-12-14
- **Rol:** Rama Kandra (`/rama`), subagente dispatchado por Morpheus
- **Worktree:** `/Users/andresvalejo/argos-wt-024` (rama `024-pulido-ux-gestion-admin`)
- **Alcance:** bloques [RAMA] de `spec.md` (#179, #181, 024-02, 024-03), D24-15, D24-16, retención (baja con aceptados, historial de cuotas, estadísticas).
- **Restricciones respetadas:** no se editó `spec.md`, `plan.md`, `tasks.md` ni `data-model.md`; no hay commit ni push; único archivo escrito: esta acta.
- **Aviso de método:** dictamen técnico-funcional de privacidad, no asesoría jurídica. Las referencias a Ley 1581/2012 y su decreto reglamentario deben validarse por asesoría legal antes de publicar texto.

---

## 1. Veredicto resumido

| ID | Tema | Dictamen |
|---|---|---|
| D24-15 | Última vez activo sin mención al usuario vs. deber de informar | **CONDICIONADO.** La orden de Neo (cero referencias al campo) es compatible con la ley si se declara la **finalidad** en términos genéricos, sin nombrar el dato. Hoy la política **no** declara esa finalidad. El respaldo descargable **no** debe incluir el dato. Detalle en §2. |
| D24-16 | Frecuencia de escritura de `last_active_at` | **APROBADO CON CONDICIONES.** Una escritura por hora por usuario es proporcionada. Sin embargo, el diseño actual (cálculo diario desde la columna sobrescrita y compuerta solo por hora) produce estadísticas incorrectas. Condiciones en §3. |
| Retención | Baja con aceptados (024 #6 / REQ-USR24-009) | **Consistente con D23-05 y con la política, con una redacción peligrosa** (riesgo de conservar la cuenta completa). Ver hallazgo A-3. |
| Retención | Historial de cuotas, 36 meses | **No aprobado tal como está.** Conserva el identificador interno de la cuenta tras la baja y datos de uso de una persona identificable fuera del mínimo de D23-05. Ver A-1 y A-2. |
| Retención | Estadísticas, 24 meses | **Aprobable** como agregados por día y métrica, con dos condiciones menores (M-7, B-3). |

**Hallazgos por severidad:** CRIT 0 · ALTA 5 · MEDIA 7 · BAJA 3 · INFO 2. No hay bloqueo de seguridad crítico. Los ALTA deben resolverse antes de que `/keymaker` implemente los bloques B y M, y antes de cualquier escritura real de `last_active_at`.

---

## 2. D24-15 — Última vez activo frente a Ley 1581/2012 y al respaldo

### 2.1 Marco aplicable (referencia, validar con asesoría)
- **Art. 12 de la Ley 1581/2012:** el responsable debe informar al titular, de forma clara y expresa, el tratamiento al que se someten sus datos y **la finalidad**. La exigencia es sobre la finalidad, no sobre el nombre técnico del campo. Así, el espíritu de la orden de Neo (no nombrar el dato) es compatible con la ley.
- **Art. 9 (autorización previa) y art. 8, lit. e (acceso gratuito a sus datos):** el tratamiento necesita base y el titular puede pedir acceso. La política ya usa una base por tratamiento («Base: ejecutar el servicio y la seguridad de tu cuenta», líneas 311-315 de `privacy-content.ts`). Se debe seguir esa convención.
- El reglamento (Decreto 1377/2013, hoy Decreto 1074/2015) exige que la política de tratamiento contenga finalidades y derechos. Confirmar la cita exacta con asesoría.

### 2.2 Estado actual de la política publicada
Archivo: `/Users/andresvalejo/argos-wt-024/src/presentation/web/content/legal/privacy-content.ts`

- Línea 43, sección «Cuenta»: lista nombre de usuario, contraseña, nombre, correo, idioma y zona horaria. **No** declara ningún dato de actividad.
- Línea 63, «Técnicos»: «datos mínimos de funcionamiento y seguridad del servicio, como la dirección IP para limitar abusos». **Cubre, en términos genéricos, la finalidad de seguridad y funcionamiento**, pero solo como ejemplo de IP.
- Línea 75, «Para qué»: «mantener el servicio seguro». **No** cubre la finalidad de estadística interna (#181).
- Línea 233: «no usamos analítica de terceros». Correcto, pero no excluye la estadística propia.
- Línea 298: declara el contador de preguntas al Asistente por día y mes. Es el único contador de uso declarado; la estadística de #181 es otra finalidad.

**Conclusión:** la finalidad de seguridad y funcionamiento está parcialmente cubierta por la línea 63 y la línea 75. La finalidad de **estadística interna agregada** no está declarada. Con Neo la orden se cumple si el texto no nombra el campo.

### 2.3 Respaldo descargable: no es el instrumento de acceso del dato
- El spec (D24-15) dice que «el respaldo descargable de la cuenta es el derecho de acceso del titular». **Esto no es exacto.** El respaldo exporta solo mascotas y registros: `src/application/use-cases/backup-use-cases.ts`, línea 3 («solo las mascotas del usuario autenticado») y la política, línea 305 («no incluye tu historial del asistente, tus sugerencias, tu consentimiento ni tus contadores de uso»).
- Consecuencia: el correo, el idioma y la zona horaria de la cuenta tampoco están en el respaldo. Es una brecha previa a 024 (ver M-2).
- **Recomendación:** `last_active_at` **no entra al respaldo**. Es coherente con INV-024-002 (que incluye «exportación») y con la política línea 305. El acceso a este dato se atiende por solicitud a `{contact}` (política, línea 265 y 266 aprox.), y el texto debe decirlo sin mencionar el campo.

### 2.4 Propuesta de finalidad genérica (para que Neo decida; no es texto definitivo)
Texto propuesto, sin nombrar el campo ni la última actividad:

> «Datos técnicos de funcionamiento y seguridad de tu cuenta: los usamos para proteger el servicio y para medir su uso con cifras agregadas que no identifican a nadie. Base: ejecutar el servicio y la seguridad de tu cuenta.»

**Dónde debe declararse:**
1. `privacy-content.ts`, línea 63 (ítem «Técnicos» de la sección 3): añadir la frase anterior.
2. `privacy-content.ts`, línea 75 (sección «Para qué»): añadir «y medir el uso agregado del servicio».
3. Versión: subir `privacy` en `src/domain/legal/legal-documents.ts` (MINOR) y revalidar el texto con Neo y asesoría legal. El texto se trata como versionado, igual que en 023 (T3519, T3808).

**No** debe declararse en la sección «Cuenta» (línea 43), porque nombraría el conjunto de datos de la cuenta y el dato quedaría a la vista.

### 2.5 Dictamen D24-15
- La orden de Neo («cero texto que nombre el dato») **se puede cumplir** si el texto declara solo la finalidad genérica de §2.4.
- **Sin** esa cláusula, el tratamiento no está declarado: **no es compatible** con art. 12. Hallazgo A-5.
- La política aún tiene el aviso «Borrador pendiente de revisión» (líneas 309-310). Se debe retirar en la misma versión (B-1).
- La jurisdicción no está definida: `legal-documents.ts` líneas 28 y 36 tienen `[PAÍS / JURISDICCIÓN]` sin resolver. Ver M-1.

---

## 3. D24-16 — Frecuencia de escritura de `last_active_at`

**Aprobado en principio.** Una escritura por hora y usuario minimiza y es suficiente. Condiciones:

1. **Escritura atómica condicional, no leer-y-escribir.** Un `UPDATE users SET last_active_at = :now WHERE id = :id AND (last_active_at IS NULL OR last_active_at < :now - 1 h OR <día civil de last_active_at> <> <día civil de :now>)` que devuelva el valor anterior. Evita carreras entre instancias de Cloud Run (×2, ver S-3 de la spec).
2. **La compuerta debe disparar también al cambiar de día civil (America/Bogota).** Con solo «una vez por hora» se pierde la transición de día: un usuario activo a las 23:30 y a las 00:20 no escribe la segunda vez (50 min < 1 h), y su actividad del día siguiente no cuenta. Ver A-4.
3. **Las estadísticas de usuarios activos se cuentan en el momento de escritura** (ver A-4). No se recalculan en lote desde la columna.
4. **Best-effort:** la escritura nunca debe fallar ni retrasar la petición (mismo criterio de REQ-EST24-002). Si falla, la sesión sigue válida y se registra un error sin identificador de persona.
5. **Sin DTO, sin log con el valor, sin inclusión en auditoría** (INV-024-002). Solo se lee en `AdminUserSummary.lastActiveAt`.
6. Precisión de minuto en UTC: aceptable.
7. Para cuentas que nunca volvieron a entrar tras 024: `NULL` («Sin dato»), nunca la fecha de registro (EDGE-024-005, correcto).

---

## 4. Retención

### 4.1 Baja administrativa que conserva aceptados (024 #6, REQ-USR24-009)
- Fuente: D23-05 (spec de 023, líneas 62-64) y política línea 255. La traza `user_existence_trace` conserva, por 36 meses desde la baja, nombre de usuario, `requested_at`, `accepted_at`, `removed_at`, canal y motivo. **No** conserva correo, fecha de nacimiento, mascotas, hogares, IP ni el id de la cuenta.
- Verificado en código: `DeactivateUserUseCase` (`src/application/use-cases/admin-user-deactivation-use-case.ts`, líneas 29-70) borra la cuenta con `eraseAccountInTransaction` y la auditoría solo registra `reason`. `ListAcceptedSignupsUseCase` lee `userExistenceTrace.listAccepted(10)` (`admin-users-use-cases.ts`, líneas 173-178).
- **La retención es coherente**, pero la redacción de REQ-USR24-009 («los usuarios aceptados **no** se eliminan al darlos de baja») puede leerse como conservar la cuenta. Ver A-3.

### 4.2 Historial de cuotas (`admin_quota_reset_log`, 36 meses)
Ver A-1 y A-2. Resumen: la fila guarda `target_ref` (que hoy es `users.id` mientras la cuenta vive y el id de la traza tras la baja), `actor_ref` y valores. Problemas:
- Tras la baja, el `users.id` **no debe permanecer** en la fila (la política, línea 255, y D23-05 a) excluyen el id interno de la cuenta). El modelo dice «si fue dado de baja, id de su fila de traza», pero no obliga a reescribir la fila dentro de la transacción de baja.
- El historial es un dato de uso de una persona identificable durante 36 meses, fuera del mínimo de D23-05 («ni textos de IA ni sugerencias»), y no está declarado en la política.
- El plazo se cuenta desde `reset_at` (`purge_after`), mientras la traza se cuenta desde la baja (`removed_at`). Son plazos distintos para el mismo registro relacionado.

### 4.3 Estadísticas (`usage_daily_counters`, 24 meses)
Aprobable: agregados por día y métrica, sin identificador de persona, retención 24 meses con purga en el barrido. Condiciones en M-7 (celdas pequeñas) y B-3 (la cifra no está en la política; no hace falta si es anónima, pero debe documentarse en la spec).

---

## 5. Hallazgos

Severidad: CRIT / ALTA / MEDIA / BAJA / INFO. Referencias: rutas relativas a `/Users/andresvalejo/argos-wt-024`.

### ALTA

**A-1. El historial de cuotas puede conservar el id interno de la cuenta tras la baja.**
- `specs/024-pulido-ux-gestion-admin/data-model.md`, sección `admin_quota_reset_log`: `target_ref` es `users.id` «si sigue vivo». No obliga a reescribirlo al dar de baja, y la sección dice «no se eliminan en cascada», lo que puede interpretarse como «se queda el id».
- Contradice `privacy-content.ts`, línea 255 («no guarda … el identificador interno de la cuenta») y D23-05 a (spec 023, línea 62).
- **Recomendación:** dentro de la misma transacción de `DeactivateUserUseCase`, reescribir `target_ref` a la referencia de traza o a `NULL` (ver A-2). Añadir prueba: tras la baja, ninguna fila de `admin_quota_reset_log` contiene `users.id`. Esto va a EDGE-024-004 y a INV-023-002.

**A-2. Dato de uso de una persona dada de baja, conservado 36 meses sin declarar.**
- El historial de cuotas guarda, tras la baja, qué cuota se reinició y valores antes y después, durante 36 meses (D24-02 recomendado, data-model).
- **Recomendación (elegir una, Neo decide):** (a) al dar de baja, anonimizar (`target_ref = NULL`, conservar `feature`, `reset_at`, valores y referencia de administrador) y mantener 36 meses; o (b) purgar las filas de esa persona en la misma transacción de baja. La opción (a) cumple la trazabilidad interna sin identificar a la persona. Si se elige conservar identificada, debe declararse en la política.
- Unificar el plazo: `purge_after` desde `reset_at` no coincide con la traza (desde baja). Recomiendo que la fila anonimizada se cuente desde la baja.

**A-3. Redacción de REQ-USR24-009 que puede llevar a conservar la cuenta.**
- Texto actual: «los usuarios aceptados **no** se eliminan al darlos de baja (el registro de aceptados se conserva como historial, D23-05)».
- Lo que se quiere conservar es la **fila de traza** (`username`, `accepted_at`), no la cuenta (correo, fecha de nacimiento, contraseña). Una lectura literal de «no se eliminan los usuarios aceptados» contradice la política (líneas 251 y 255) y D23-05.
- **Recomendación de redacción:** «al dar de baja, la cuenta y sus datos se eliminan; se conserva la fila de trazabilidad de D23-05 (nombre de usuario, fecha de solicitud y de aceptación, fecha y canal de la baja) durante 36 meses, aunque la persona hubiera sido aceptada». Esto afecta a `spec.md`, REQ-USR24-009 (línea 95).

**A-4. Estadística de usuarios activos calculada desde una columna sobrescrita.**
- REQ-EST24-003 (bloque M): «usuarios activos diario y mensual se calculan una sola vez por día desde `last_active_at`». Una columna que solo guarda el último instante no permite reconstruir qué usuarios estuvieron activos un día pasado: el valor queda con la última actividad. Un usuario activo el día D y de nuevo el D+1 aparece solo como «activo el D+1».
- Combinado con la compuerta horaria de D24-16 (§3.2), también se pierde la transición de día.
- **Recomendación:** contar en la escritura. Cuando la escritura condicional de §3 cambie el día civil (o el mes civil, para MAU), incrementar `usage_daily_counters` (`ACTIVE_USERS_DAILY`, `ACTIVE_USERS_MONTHLY`) en la misma operación. Cada usuario cuenta una vez por día porque el día de `last_active_at` cambia una sola vez por día. Es exacto y no guarda identificadores.
- Actualizar REQ-EST24-003 en `spec.md`.

**A-5. D24-15 sin finalidad declarada: incumplimiento de deber de informar al desplegar.**
- La política publicada (`privacy-content.ts`) no declara la finalidad de estadística interna ni explícitamente la de seguridad sobre actividad de cuenta. Sin esa cláusula, desplegar `last_active_at` supone un tratamiento no informado.
- **Recomendación:** condicionar el despliegue de `last_active_at` (y de los contadores de M) a la publicación de la cláusula de §2.4, validada por Neo. Es una dependencia de bloque B y M, no de código.

### MEDIA

**M-1. Jurisdicción sin resolver en la política.**
- `src/domain/legal/legal-documents.ts`, líneas 28 y 36: `jurisdiction: '[PAÍS / JURISDICCIÓN]'`. La política (`privacy-content.ts`, línea 265) depende de ese dato para los derechos y plazos, y no nombra la ley ni la autoridad. Afecta a D24-15.
- **Recomendación:** Neo fija país y marco. Es decisión de producto/legal, no de código.

**M-2. El respaldo no cubre el dato de cuenta; la spec afirma lo contrario.**
- `backup-use-cases.ts`, línea 3 (solo mascotas). Política, línea 305. Spec D24-15: «respaldo = derecho de acceso».
- Brecha previa a 024: correo, idioma y zona horaria no están en el respaldo. Se debe corregir la frase de D24-15 y registrar la brecha para decisión de Neo. No es un cambio de 024.
- **No** añadir `last_active_at` al respaldo (INV-024-002).

**M-3. Bloqueo de correo (`email_blocklist`, D24-04 B): plazo sin definir, sin declarar y sin vía de corrección.**
- Data-model: `purge_after` = 36 meses, sin decir desde cuándo (¿creación o baja?).
- La huella HMAC de un correo sigue siendo dato personal seudonimizado (quien conoce el correo y la clave puede verificarlo). Debe declararse en la política, con el mismo formato de «Supresión» (líneas 307-308).
- La etiqueta `ABUSE` es un juicio sobre la persona. El spec excluye apelación de bajas (sección «Fuera»). Sin vía de corrección, hay un riesgo de exactitud (art. 4, principio de veracidad) y de trato injusto.
- **Recomendación:** (1) fijar el plazo desde `created_at`, justificado por el propósito; (2) declarar el tratamiento en la política; (3) prever que un administrador pueda retirar la entrada a petición; (4) la clave HMAC debe derivarse con HKDF y `info` propio (`email-blocklist`), como indica D24-14. La opción B es aceptable con estas condiciones.

**M-4. Visibilidad de `lastActiveAt` por rol no definida.**
- `src/infrastructure/http/admin-role-registry.ts`, líneas 115-118: `GET /api/admin/users` y el detalle son `OPERATIONS` (SUPER_ADMIN y OPERATOR, a confirmar por Neo). Las estadísticas de M excluyen a OPERATOR (REQ-EST24-004 y D24-06). La spec no dice si `lastActiveAt` se ve a OPERATOR.
- **Recomendación:** que Neo decida explícitamente. Si el dato debe ser de uso interno restringido, `lastActiveAt` debe ir a SUPER_ADMIN y ADMIN, o su visibilidad debe quedar escrita en `admin-users` 0.2.0 (INV-024-002 lo menciona solo como «/admin»).

**M-5. Nueva cookie de D24-09 (opción B) no declarada en la política.**
- `privacy-content.ts`, sección 8, líneas 203-213: lista las cookies técnicas. La cookie de ticket de registro debe añadirse (nombre, finalidad, vigencia de 14 días, `HttpOnly; Secure; SameSite=Strict`).
- Atributos: la spec (D24-09) dice `HttpOnly; SameSite=Strict`, y data-model dice además `Secure` y `Path=/api/auth/registration-status`. Unificar en `registration-status` 0.1.0 y `spec.md`.

**M-6. Retención de solicitudes en `PENDING_EMAIL` (024-03, D24-08 B) sin plazo.**
- data-model y spec dicen «retención corta» sin número. Debe fijarse: plazo de vencimiento del token (24 h) más un plazo de purga de solicitudes no confirmadas (por ejemplo 7 días). Un plazo indefinido no es compatible con la minimización.
- Si Neo elige A (D24-08, recomendado), este punto se elimina.

**M-7. Estadísticas con celdas pequeñas en beta.**
- Con pocos usuarios, un contador de 1 en un día (p. ej., `HOUSEHOLDS_CREATED`) puede enlazarse con la fecha de alta de la traza (`requested_at`, visible para administradores). El riesgo es bajo porque la vista es solo de administración, pero no es nulo.
- **Recomendación:** en la vista, no mostrar cifras individuales por día cuando el total sea menor de un umbral (p. ej. 5), o mostrarlas solo en agregado semanal/mensual. Decisión de producto de Neo.

### BAJA

**B-1. Aviso de borrador en la política publicada.**
- `privacy-content.ts`, líneas 309-310: «Borrador pendiente de revisión». Debe retirarse en la misma versión que añade la cláusula de §2.4 (ligado a T3808, que sigue pendiente).

**B-2. Plazos de historial y traza no unificados.** Ver A-2. Unificar definiciones de `purge_after` en todas las tablas nuevas (data-model) y en la política.

**B-3. Retención de estadísticas (24 meses) no documentada en la política.**
- Son agregados sin persona, así que no es obligatorio declararlos. Sí debe quedar en la spec y, si se publica un plazo, en la política (línea 298 tiene el precedente del contador de IA).

### INFO

**I-1. `last_active_at` se purga con la cuenta.** Es columna de `users` (data-model), y la baja la elimina con `eraseAccountInTransaction`. Confirmado que el valor no entra en la traza ni en la auditoría (la auditoría de baja registra solo `reason`, `admin-user-deactivation-use-case.ts`). Mantener esa condición en la implementación.

**I-2. Consistencia de la lista de cuenta de la política (línea 43) con el dato nuevo.** Al añadir `last_active_at`, no se debe editar la sección «Cuenta». Ver §2.4.

---

## 6. Acciones recomendadas (sin editar spec, plan, tasks ni data-model)

Estas acciones son para Morpheus y el Architect, no para este agente:

1. **Neo:** decidir la finalidad genérica de §2.4 (texto y ubicación), la jurisdicción (M-1), el rol que ve `lastActiveAt` (M-4), el destino del historial de cuotas tras la baja (A-2, opción a o b), la vía de corrección del bloqueo de correo (M-3) y el umbral de celdas pequeñas (M-7). Validar el texto con asesoría legal.
2. **Architect:** enmendar `spec.md` REQ-USR24-009 (A-3) y REQ-EST24-003 (A-4); fijar en `data-model.md` la regla de reescritura de `target_ref` en la baja (A-1), el plazo de `email_blocklist` (M-3), el plazo de `PENDING_EMAIL` (M-6) y la unificación de plazos (B-2).
3. **Keymaker:** no implementar los bloques B y M hasta cerrar A-1 a A-5 y la decisión de Neo.
4. **Trinity:** revisar la cookie de D24-09 (M-5) y la derivación HKDF de la blocklist (M-3).
5. **Oracle:** tras la enmienda, validar en disco que EDGE-024-004 y EDGE-024-005 tienen prueba, y que existe prueba estática de INV-024-002 que cubra también el respaldo y los logs.

---

## 7. Lo que no verifiqué

- No ejecuté pruebas ni consulté producción. Los hallazgos son de lectura de código y de spec.
- No confirmé el texto legal vigente de la Ley 1581 y su decreto reglamentario; las citas de §2.1 son de referencia y deben validarse.
- No comprobé en tiempo real la visibilidad de `lastActiveAt` (decisión de rol pendiente, M-4).
- No revisé el detalle de `eraseAccountInTransaction` más allá de su llamada en `admin-user-deactivation-use-case.ts`. La conclusión de I-1 depende de que no escriba `last_active_at` en la traza; debe confirmarse en la implementación.
