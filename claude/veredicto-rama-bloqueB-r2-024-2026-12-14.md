# Acta /rama — T3937 · Re-auditoría de la baja administrativa forzada con transferencia y de la guarda de autobaja/última SUPER_ADMIN (T3942/T3943), 024

- **Fecha:** 2026-12-14
- **Worktree:** /Users/andresvalejo/argos-wt-024 (rama 024-pulido-ux-gestion-admin, HEAD 421f0de; árbol limpio al inicio)
- **Alcance:** account-use-cases.ts (eraseAccountInTransaction, forceTransfer), co-ownership-use-cases.ts (transferPetOnForcedAccountDeletion, withdrawDepartingOwner), domain/account/account-deletion-guards.ts (chooseHouseholdSuccessor), admin-user-deactivation-use-case.ts (assertNotSelfNorLastSuperAdmin), admin-quota-reset-log (puerto, SQL PG/SQLite, memoria), user-existence-trace (dominio y migraciones 0059/0077), privacy-content.ts (solo lectura), specs 023 (D23-05) y 024 (REQ-USR24-003/009/010, EDGE-024-004/026).
- **Restricciones respetadas:** no se editaron src, tests, specs ni contenido legal; no hubo commit ni push; único archivo escrito: esta acta. No se actualizaron claude/log-rama.md ni el bus por instrucción expresa de la orden (solo acta).

## 1. Veredicto en lenguaje llano

- **Historial de cuotas y `users.id`: PASS.** Tras la baja no queda `users.id` en `admin_quota_reset_log`: `target_ref` pasa a NULL en la misma transacción (account-use-cases.ts:464). Las filas nuevas de la baja (auditoría, traspaso de hogar, traspaso de mascota) usan el seudónimo HMAC. La única escritura con id en claro (`recordOwnershipAudit` con `leavingUserId`, co-ownership-use-cases.ts:389) se reescribe en el B8 de la misma transacción (account-use-cases.ts:391), que en PG (postgres-repositories.ts:942) y SQLite (sqlite-repositories.ts:1320) cubre toda fila con `executor_user_id` = ese id. PASS condicionado a que B8 siga dentro de la transacción.
- **Datos del propietario saliente a los miembros: PASS.** La salida no notifica a los miembros (co-ownership-use-cases.ts:357 y la rama forzada no llama a `notifyPetOwnerLeft`), las acciones de cuidado quedan con «Usuario eliminado» (account-use-cases.ts:447), los avisos ajenos se anonimizan (:449) y las auditorías de traspaso van con seudónimo (:377).
- **Membresías e interacciones en hogares compartidos: PASS.** `deleteMembershipsOfUser` (:419), invitaciones de y para la persona (`invitations.deleteForUser`, postgres-repositories.ts:877), invitaciones por correo anonimizadas (:413), enlaces de cuidado creados por la persona revocados con ACCOUNT_DELETED (:446), asistente y sugerencias borrados (:458-:460).
- **Transferencia de mascotas sin sucesor entre hogares: FAIL parcial (MEDIA-1).** La mascota pasa a un único sucesor elegido del primer hogar, y las asignaciones hechas por terceros en otros hogares no se tocan.
- **Retención (D23-05 y REQ-USR24-003/009): PASS en plazos, FAIL en la política.** Traza a 36 meses (user-existence-trace.ts:11, :29-36), reserva del nombre a 30 días (:38-42), historial de cuotas a 36 meses desde cada reinicio (admin-users-use-cases.ts:265), hogar y mascotas borrados si no hay miembro ACTIVE (account-use-cases.ts:415-420 y :351-352). La política no coincide (ALTA-1, ALTA-2, MEDIA-2, MEDIA-3).
- **Guarda de autobaja y última SUPER_ADMIN (T3942): PASS para el caso principal, con matices (BAJA-1, BAJA-2).** El candado de delegados va dentro de la transacción de la baja (admin-user-deactivation-use-case.ts:51, :73) y la comprobación de propia cuenta por correo funciona para la identidad raíz porque `adminId` es el id de la identidad de administración (admin-access.ts:26).

## 2. Hallazgos

### ALTA-1 · La política publica una reserva de 36 meses; el código y D23-05 (b) dicen 30 días
- Política: src/presentation/web/content/legal/privacy-content.ts:259 («queda reservado durante esos mismos 36 meses»).
- Código: src/domain/account/user-existence-trace.ts:38-42 (`reserved_until` = baja + 30 días); migración src/infrastructure/persistence/postgres/migrations/0077_user_existence_trace_reserva_motivo_023.sql.
- Spec: specs/023-invitaciones-carne-novedades-pulido/spec.md, D23-05 (b)/(c) y REQ-USR23-013 (30 días).
- Sigue abierto tal como lo registró H-RAMA-T3833-01. Es un texto publicado que contradice la regla real. Nivel 2 (legal).

### ALTA-2 · La política no describe la baja administrativa forzada ni la transferencia; su frase sobre la eliminación queda falsa en ese caso
- privacy-content.ts:251: «La eliminación borra tus mascotas con sus registros… Si eres propietario de [hogar] y su único miembro activo, [el hogar] se elimina con la cuenta. La eliminación se bloquea mientras seas propietario… antes debes transferirlas».
- Con la baja administrativa forzada (REQ-USR24-009, EDGE-024-004) ni se bloquea ni se borran: la propiedad del hogar y las mascotas sin sucesor pasan al miembro ACTIVE más antiguo (account-use-cases.ts:333-383; co-ownership-use-cases.ts:371-398). La política no lo dice y deja al titular sin saber que sus mascotas y registros siguen existiendo en otro hogar.
- La política tampoco menciona que la baja puede ser por motivo cerrado (ver MEDIA-2) ni que es ejecutada por la administración con un motivo. Nivel 2 (legal).

### MEDIA-1 · Transferencia de mascotas sin sucesor: la mascota puede quedar asignada a un hogar cuyo nuevo propietario no es miembro
- account-use-cases.ts:343-347: el sucesor se elige solo del primer hogar en orden de id (`.sort()` + `.find`), no de cada hogar donde la mascota está asignada.
- co-ownership-use-cases.ts:54-55: `withdrawDepartingOwner` solo recorre asignaciones con `assignedByUserId === leavingUserId`. Las asignaciones hechas por otro miembro en otro hogar se conservan aunque el nuevo propietario no sea miembro de ese hogar (`keepFor` solo se aplica a las del saliente).
- Efecto: la mascota pasa a una persona ajena a un hogar y sigue siendo visible para sus miembros y enlazada a sus vínculos (ENM-005-E no se ejecuta para ese hogar). Es el mismo criterio que 012 usa en la baja voluntaria, pero en la forzada el propietario se elige por hogar y el resultado puede cruzar hogares.
- Prueba: tests/unit/t3943-sucesor-hogar-baja-admin-024.spec.ts:198 cubre una sola asignación; no hay prueba con dos hogares, sucesores distintos o asignación hecha por tercero.
- Recomendación: decisión de /architect (REQ-USR24-009 no dice qué pasa con asignaciones de otros hogares). Si se mantiene, documentarlo y añadir la prueba.

### MEDIA-2 · El motivo de baja se guarda en la traza y no está en D23-05 (a) ni en la política
- account-use-cases.ts:462 escribe `deletion_reason` (migración 0077) en `user_existence_trace`.
- D23-05 (a) y privacy-content.ts:255 no lo listan (la política solo dice «el canal de la baja»). Es un enum cerrado sin texto libre, así que no es dato personal directo, pero sí un dato nuevo conservado 36 meses no declarado. Arrastra H-RAMA-T3833-02 sin cerrar.

### MEDIA-3 · La política omite lo que queda tras la baja en el historial de cuotas y en la auditoría
- privacy-content.ts:255 afirma que tras la baja solo se conserva la traza mínima.
- Quedan además: `admin_quota_reset_log` anonimizado 36 meses desde cada reinicio (función, instante, valores y referencia del administrador; account-use-cases.ts:464; REQ-USR24-003) y las filas de `admin_audit_entries` con objeto seudonimizado y motivo. Ninguno aparece en la política. Nivel 2 (legal).

### MEDIA-4 · Previous state de la auditoría ACCOUNT_DELETE contiene el perfil completo (preexistente)
- account-use-cases.ts:389 `previous: account`; el hash SHA-256 sin clave incluye el `id` UUID y el username (H-RAMA-T3833-03, todavía abierto). En la baja forzada el hash se reproduce con los mismos datos. No es fuga en claro, pero el hash sin clave permite verificar la identidad de una cuenta conocida. Requiere decisión de /architect.

### BAJA-1 · La autobaja depende solo de que el correo de la cuenta coincida con el de la identidad de administración
- admin-user-deactivation-use-case.ts:44-49: la comparación de la cuenta objetivo con el actor se hace solo por correo. No hay enlace entre la identidad de administración y la cuenta de usuario. Si el correo de la cuenta del administrador es distinto del de su identidad, la autobaja no se detecta (la regla de «última SUPER_ADMIN» tampoco, porque el actor siempre está en `superEmails`, admin-user-deactivation-use-case.ts:52-57).
- Además, la comprobación de «última» cuenta cuenta correos de delegados y raíz, no personas, y la baja de la cuenta de usuario no retira el rol SUPER_ADMIN de la identidad de administración. Es un criterio que /architect debe fijar por escrito (EDGE-024-026 dice «última cuenta SUPER_ADMIN»).

### BAJA-2 · Límite de lectura de delegados
- admin-user-deactivation-use-case.ts:52: `adminDelegates.list(1000)` fija un tope. Con más de 1000 delegados la guarda contaría mal. Riesgo teórico.

### BAJA-3 · Orden fragil del traspaso de propiedad
- account-use-cases.ts:375: el comparador `sort((a) => …)` usa un solo argumento. Con dos filas (la de la persona y la del sucesor) el resultado es correcto, pero depende del motor. Conviene un comparador de dos argumentos o tomar las dos filas por separado.

### BAJA-4 · El sucesor no recibe aviso del traspaso
- co-ownership-use-cases.ts:383-394: la rama forzada no llama a `notifyPromoted` (sí lo hace `applyLeave`, :343). El nuevo propietario no sabe que la mascota es ahora suya. No es fuga; es ausencia de aviso en un cambio de propiedad.

### INFO
- co-ownership-use-cases.ts:383: el hook `onPetOwnershipTransferred` se invoca antes del `compareAndSetOwner` y se repite si el reintento se activa; mismo patrón que `applyLeave` (:339). Verificar que el hook es idempotente.
- La prueba t3936 (REQ-USR24-005) cubre el 401 uniforme tras la baja; no se ha verificado de nuevo aquí.

## 3. Lo que queda verificado como PASS (resumen)

| Punto | Evidencia |
|---|---|
| `users.id` fuera del historial de cuotas | account-use-cases.ts:464; postgres-admin-users-024.ts:32; sqlite-admin-users-024.ts:37; in-memory-admin-users-024.ts:31 |
| Filas nuevas sin `users.id` | admin-users-use-cases.ts:207 (HMAC); account-use-cases.ts:377, :389, :391 (B8); postgres-repositories.ts:942; sqlite-repositories.ts:1320 |
| Sin datos del saliente a miembros | account-use-cases.ts:447, :449; co-ownership-use-cases.ts:357 |
| Membresías e invitaciones | account-use-cases.ts:413-420; postgres-repositories.ts:877 |
| Enlaces de cuidado y asistente | account-use-cases.ts:446, :458 |
| Traza 36 meses y reserva 30 días (código) | user-existence-trace.ts:11, :29-42 |
| Historial de cuotas 36 meses desde el reinicio | admin-users-use-cases.ts:265; user-existence-trace-maintenance.ts:13 |
| Hogar sin ACTIVE se borra | account-use-cases.ts:415-420; account-deletion-guards.ts:38-47 |

## 4. Tests

- Cubren: sucesor de hogar (t3943 :15-27), baja forzada con transferencia (t3943 :166, :187, :198 una sola asignación), hogar sin ACTIVE (t3943 :213), autobaja y última SUPER_ADMIN (t3943 :224, :234).
- No cubren: dos hogares con sucesores distintos y asignación de tercero (MEDIA-1); traza sin `deletion_reason` en política (MEDIA-2); el texto de la política (no es su alcance).

## 5. Veredicto

**BLOQUEADO para el cierre legal del Bloque B** por ALTA-1 y ALTA-2 (texto de la Política, Nivel 2 y abogado). El código de la baja forzada y de la guarda cumple las reglas de `users.id` y de retención; MEDIA-1 es una decisión de diseño para /architect. No se editó nada.

## 6. Siguiente paso recomendado

1. Neo y abogado: corregir privacy-content.ts:259 a 30 días (ALTA-1) y añadir a §5 (eliminación) el caso de baja administrativa con transferencia y el historial de cuotas y auditoría (ALTA-2, MEDIA-3); decidir si el motivo de baja se documenta (MEDIA-2).
2. /architect: fijar la regla de asignaciones de terceros en otros hogares tras la baja forzada (MEDIA-1), el criterio de «última cuenta SUPER_ADMIN» (BAJA-1) y el hash de la auditoría ACCOUNT_DELETE (MEDIA-4).
3. /keymaker: prueba de dos hogares con sucesores distintos (MEDIA-1) y comparador de BAJA-3, después de la decisión de /architect.
4. Sin revalidación de /oracle de los hallazgos BAJA o INFO, según la regla de gates de CLAUDE.md §7.3.
