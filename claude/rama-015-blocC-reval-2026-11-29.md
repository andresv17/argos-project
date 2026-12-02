# Revalidación corta /rama — Feature 015 Bloque C (GH #88) tras Caso B C1..C8 · 2026-11-29

- **Rol**: `/rama` (Data Lifecycle & Privacy), revalidación de `claude/rama-015-blocC-2026-11-29.md` (T2030, BLOQUEADO). Solo lectura en `src/`, `tests/`, `specs/`, `contracts/`. Sin `[x]`, sin APPROVED, sin commit, sin push.
- **HEAD**: `3ca237e` (Caso B C1..C8 aplicado por `/architect`). Contratos `invitations-*` 0.3.0 en DRAFT.
- **Fuentes verificadas en disco**: `specs/015-invitaciones-cuidador-qr-admin/data-model.md` (13, 18-23, 26-28, 31-33), `spec.md` (89-90, 95, 289-297), `tasks.md` (77-78), `contracts/schemas/invitations-sent.schema.json` (7-11, 20-40), `terraform/logging.tf` (17-23, 86-92), `src/application/use-cases/co-ownership-support.ts` (100-108), `src/application/use-cases/co-ownership-use-cases.ts` (168-179, 346-359), `src/infrastructure/persistence/sqlite/migrations/0002_account_identity.sql` (41-42), `src/infrastructure/config/app-config.ts` (379), `src/application/ports/audit-pseudonym.port.ts` (3), `src/application/use-cases/maintenance-use-cases.ts` (279-292).

## Dictamen por punto

### A-1 Retención uniforme de 30 días — CERRADO EN DISEÑO (con un hallazgo nuevo, R-1)
- Cerrado: `data-model.md:21` fija la clave única `min(expires_at, cancelled_at)` (en `pet_co_owners` = `COALESCE(left_at, expires_at)`) y 30 días para filas reales y no resueltas. `data-model.md:22` limita el cambio a `DECLINED`/`CANCELLED`/`EXPIRED`; `LEFT`, `PROMOTED` y `ENDED` siguen a 90 d. `spec.md:289` (C3 = A) lo recoge. `tasks.md:77` (12) y `:78` (T2033) lo incluyen como paso de `purgeOwnershipData` sin job nuevo.
- **R-1 (MEDIA, nuevo)**: la purga de `pet_co_owners` filtra por estado **almacenado** (`DECLINED`/`CANCELLED`/`EXPIRED`). Pero `EXPIRED` no siempre se persiste: `co-ownership-support.ts:100-108` lo deriva al leer y solo lo materializa al tocar la mascota bajo bloqueo. Una invitación `INVITED` vencida y nunca tocada conserva `status = 'INVITED'` en BD; el paso de 30 d no la alcanza y el de 90 d (`maintenance-use-cases.ts:279-292`, estados terminales) tampoco. Resultado: el `username` de un tercero puede quedar indefinidamente. Corrección de texto para la spec, no de producto: la purga debe incluir `status = 'INVITED' AND expires_at < cutoff` (o materializar `EXPIRED` en la pasada diaria). Hasta que se escriba, A-1 queda cerrado solo para las filas ya materializadas.

### A-2 Forma en minúsculas — CERRADO EN DISEÑO
- `data-model.md:13` (`username_typed` normalizado a minúsculas); `data-model.md:19` (caja en ambos tipos de fila, `LOWER` en lectura); `spec.md:290` (C4 = A); `invitations-sent.schema.json:31` (username siempre en minúsculas); `tasks.md:77` (13) para ambos tipos.
- Pendiente de implementación (esperado): `src/domain/auth/auth-policies.ts:4` sigue guardando y devolviendo la caja tecleada. No es hallazgo de diseño.

### A-3 Contrato — CERRADO EN DISEÑO
- `invitations-sent.schema.json:8`: `x-sdd-metadata.status` = `DRAFT` (ya no APPROVED). `:11` change_note 0.3.0 con la nota de corrección.
- `:31`: `username` nullable (`["string","null"]`, 3..32). `:32`: `ownerNotice` obligatorio, enum `SENT_BY_OTHER_OWNER` o null (`:20-22`). `:39-40`: invariante `oneOf` (username string XOR ownerNotice no nulo).
- El marcador de 35 caracteres no aparece como valor del schema (solo en `change_note` y en la descripción del enum, `:23`).
- Pendiente: firma de Neo del contrato 0.3.0 (sigue DRAFT, correcto).

### M-1 Exclusión de logs de `co-owner-invitees?q=` — CERRADO
- `terraform/logging.tf:86-92` (`co_owner_invitees_search_requests`, filtro `requestUrl:"/co-owner-invitees"`). Cubre la ruta nueva; la exclusión antigua (`:19-23`, `/invitees?q=`) no la cubría porque falta la barra. Cierre C5 = A, commit `eb918e3`.
- Limitación: el disco prueba que el recurso está en el Terraform; que esté aplicado en GCP no se verifica desde aquí (le corresponde a Neo / `/link`).

### M-2 Prueba de purga — CERRADO EN TAREAS
- `tasks.md:77` ítem (12): día 29 se conserva, día 31 se borra, clave `min(expires_at, cancelled_at)`, idempotencia, no toca `LEFT`/`PROMOTED`/`ENDED` ni otras tablas, paridad SQLite/PostgreSQL. Debe incluir también el caso R-1 al corregirse la spec.

### M-3 Tope diario por IP con HMAC — CERRADO EN DISEÑO, sin secreto nuevo
- `data-model.md:26-28`: ámbito `INVITEE_SEARCH_DAILY_IP`, `subject_ip_hmac` (64 hex), retención 2 días civiles, IPv6 por `/64`, IP en claro no se guarda.
- Clave: **no es secreto nuevo**. Reutiliza `ARGOS_AUDIT_HMAC_SECRET`, ya existente (`src/infrastructure/config/app-config.ts:379`; puerto `audit-pseudonym.port.ts:3`), con prefijo de dominio. Decisión que no requiere escalado. Si el puerto solo admite `userId`, el Keymaker lo eleva como Caso B, según el propio data-model.
- Estado actual de código, esperado: `0002_account_identity.sql:41` (`CHECK scope IN ('EXPORT','INVITE')`) y `:42` (`subject_user_id NOT NULL`) sin cambiar; la migración va en T2033.

### M-4 Base legal (Ley 1581/2012) — CERRADO COMO NOTA, validación pendiente de Neo
- `data-model.md:31-32` (finalidad y marco; «nota de diseño, no un dictamen jurídico»); `spec.md:293` (C7 = A). Decisión de validación: Neo o su asesoría. No es dictamen de `/rama`.

### M-5 Exportación del invitador — CERRADO EN DISEÑO
- `data-model.md:33`: la exportación excluye `username_typed` de terceros y el `username` de filas reales ajenas; solo recuento y fechas. `spec.md:293` (C7); `tasks.md:77` (20). Sin implementación todavía (T2033).

## C10 (dependencia pendiente de Neo, NO aprobada)
- `GetPetOwnershipUseCase` (`co-ownership-use-cases.ts:346-359`): `shown` incluye las filas `INVITED` vivas, y `coOwnerView` (`:168-179`) devuelve `userId` y `username` de la cuenta invitada, más `invitedByUsername`, a cualquier titular que pase `requireOwner` (principal o co-propietario `ACTIVE`). `CoOwners.tsx` pinta la cancelación para todas ellas.
- **Impacto de privacidad: SÍ.** Revela a titulares que no invitaron el `username` real y el `userId` interno de una cuenta de tercero, lo que contradice `N2` = A (`spec.md:90`, `INV-INV15-001`). Es un dato de cuenta ajeno, no de quien invita. El defecto vive hoy en 012 (contrato `pet-co-owner.schema.json` 0.1.0 APPROVED).
- Efecto en 015: bloquea el cierre de T2035 y de la prueba `T2032` (17), que ya la marca como rojo esperado. No es un bloqueo de diseño de Bloque C, pero sí de privacidad real. Decisión de Neo, Caso B de 012.

## Hallazgos abiertos
- **R-1 MEDIA** (nuevo): purga de `pet_co_owners` por estado almacenado; `INVITED` vencida sin materializar queda fuera de 30 d y de 90 d. Corregir texto de `data-model.md:23` y `spec.md:289`; añadir caso a `tasks.md:77` (12).
- **C10 ALTA para el cierre de T2035** (dependencia de Neo, impacto de privacidad sí).
- **M-4** validación de base legal por Neo.
- Sin ALTA abierta de diseño en A-1, A-2, A-3, M-1..M-5.

## Veredicto
**CONDICIONADO**. A-1, A-2, A-3 y M-1..M-5 cerrados en diseño y en disco; R-1 (MEDIA) exige una línea más en la spec antes de T2033; C10 queda pendiente de Neo y sí tiene impacto de privacidad.

## Lo que pido
1. Neo: decidir C10 (Caso B de 012) antes de cerrar T2035.
2. Architect: añadir a `data-model.md:23`, `spec.md:289` y `tasks.md:77` (12) el caso `INVITED` vencido sin materializar (R-1).
3. Neo: validar la nota de base legal (M-4); firmar el contrato 0.3.0 cuando proceda.
4. Neo / `/link`: confirmar que `terraform/logging.tf:86-92` está aplicado en GCP.

## Notas de proceso
- Sin edición de `src/`, `tests/`, `specs/`, `contracts/`. Sin `[x]`, sin APPROVED, sin commit, sin push. No se tocó `logos.json` / `logos.py`.
