# Acta /rama — Revalidación FINAL · Feature 015 (A-1 y N-1, coherencia con D1 y D2)

- **Fecha:** 2026-11-29 · **Rama:** `015-invitaciones-cuidador-qr-admin` · **Pedido por:** Morpheus (última revalidación permitida, MAX_RETRY = 1).
- **Alcance:** solo lectura en disco de `specs/015-invitaciones-cuidador-qr-admin/` (data-model, spec, tasks, plan, research, contracts), `claude/decisiones-neo-015-2026-11-29.md` (D1..D9), y de `src/application/use-cases/account-use-cases.ts`, `account-google-deletion-use-cases.ts` y migraciones 0039 (SQLite) y 0035 (PostgreSQL) de 012. No revisado: trinity, lock, N-2 (decisión de Neo), N-3 (ya tratado), B-n. No se editó `specs/015`, `contracts/`, `src/` ni `tests/`. Sin `[x]`, sin commit, sin push.

## Veredicto

**CONDICIONADO** por un único punto MEDIA de texto: `plan.md:27` y `research.md:30` siguen diciendo «exactamente una autoría» (usuario **o** enlace), lo que contradice el `CHECK` de tres casos de `data-model.md:44` y REQ-ENL15-009. Si `/keymaker` implementa el texto del plan, el caso «autoría anonimizada» no pasa el `CHECK` y se reabre A-1. Es una corrección de redacción, no requiere nueva ronda de `/rama`.

## Estado de los puntos pedidos

| Punto | Estado | Evidencia (archivo:línea) |
|---|---|---|
| **A-1** CHECK de autoría | **CERRADO en diseño** (condición de texto, ver M-1) | `data-model.md:44`: tres casos (usuario / enlace / anonimizada con `performed_by_label` no nulo). Caso anonimizado cubre enlace purgado («Cuidador temporal») y cuenta eliminada («Usuario eliminado»). Marcador escrito en la misma transacción **antes** del `DELETE` de `users`: `UPDATE ... WHERE performed_by_user_id = <id> AND performed_by_label IS NULL` (`data-model.md:44`, constante `CARE_AUTHOR_DELETED_LABEL`, `spec.md:179`, `spec.md:123`). Backfill de huérfanos previos a 012 incluido en la **misma** migración del `CHECK` (`data-model.md:44`). Cubre `ON DELETE SET NULL` de `0039_care_mode.sql:47` y `0035_care_mode.sql:47`: el `UPDATE` previo deja la etiqueta no nula, así que al ejecutarse el `SET NULL` la fila cumple el caso 3. |
| **A-1** Prueba de borrado | **CERRADO** | `tasks.md:104` (T2053) y `tasks.md:106` (T2055): crear registros como usuario, borrar la cuenta, comprobar autoría no nula (`'Usuario eliminado'`, usuario y enlace NULL), `CHECK` íntegro y que el borrado no falla; backfill verificado. |
| **A-1** Punto de inserción | **Verificado en código actual** | Los dos caminos de borrado de cuenta convergen en `eraseAccountInTransaction` (`src/application/use-cases/account-use-cases.ts:186`), llamado por `DeleteAccountUseCase` (`account-use-cases.ts:134-145`) y por `DeleteAccountWithGoogleUseCase` (`account-google-deletion-use-cases.ts:20`, `:142`). El `DELETE` de la cuenta va después del bloque de mascotas y hogares (`account-use-cases.ts:~259`). Punto único para el `UPDATE`: antes de `repositories.users.delete`. Ningún otro camino borra `users` en `src/application` o `src/infrastructure` distinto de estos. |
| **N-1** Hash del label en la traza | **CERRADO** | `spec.md:122` (REQ-ENL15-008): traza solo con `care_links.id`; «ni se copia ni se deriva (ni texto ni hash)». `data-model.md:47`: «sin `label` ni derivado alguno». `tasks.md:104` (T2053): prueba de que ningún campo de la traza contiene ni permite recuperar el `label`. `tasks.md:105` (T2054): «sin `label` ni hash». `tasks.md:106` (T2055): «solo con `care_links.id` (REQ-ENL15-008, N-1)». Búsqueda exhaustiva de `hash|sha|hmac|seudonim|pseudonym` en `specs/015` (incluye `contracts/`): el único hash es `token_hash` (`data-model.md:27`, `:37`; `research.md:28`; `plan.md:27`; `spec.md:47`), que es del token, no del label. `performed_by_label` no aparece en ninguna traza ni contrato. |
| **D1** coherencia | **COHERENTE** | `decisiones:38`; `spec.md:123` (REQ-ENL15-009), `spec.md:272`, `data-model.md:37` y `:43`, `care-link.machine.json` (`PURGED`, invariant: `performed_by_label = 'Cuidador temporal'`). La purga `UPDATE` + `DELETE` deja `performed_by_user_id` NULL y `performed_by_link_id` NULL con etiqueta no nula: caso 3 válido. El historial de la mascota (`REQ-ENL15-008`, ventana `CARE_LINK_AUDIT_VISIBLE_DAYS = 30`) y la purga a 30 d terminan a la vez, por lo que el nombre desaparece de la UI al mismo tiempo que de la BD. |
| **D2** coherencia | **COHERENTE** (sin cambios de esta revalidación) | `decisiones:39`; `spec.md:90` (REQ-INV15-002); `data-model.md:7-18` y `:18` (purga 30 d por job nuevo, `N-3`). No interactúa con el `CHECK` de autoría ni con la traza de enlaces. |

## Hallazgos nuevos

### MEDIA

**M-1 · Dos documentos contradicen el `CHECK` de tres casos.**
- `plan.md:27` (ADR-015-06): «restricción «exactamente una autoría» (usuario **o** enlace)».
- `research.md:30` (Autoría): «`CHECK` «exactamente una autoría»».
- En el caso 3 (anonimizada) no hay ninguna de las dos FK no nula, así que «exactamente una» rechaza exactamente las filas que D1 y A-1 exigen conservar.
- Recomendación (texto, `/architect`, sin decisión de Neo): sustituir en `plan.md:27` y `research.md:30` por «tres casos válidos de `data-model.md:44`». Debe quedar antes de T2055.

### BAJA

**B-A · Redacción que sugiere seudonimizar el `label`.**
- `tasks.md:40` (T2003, descripción): «seudonimización del `label`».
- `plan.md:64`: «traza de auditoría seudonimizada del enlace».
- Ambas frases contradicen N-1 aunque las tareas operativas (T2053–T2055) sí lo prohíben. Cambiar a «traza solo con `care_links.id`».

**B-B · Punto de inserción del marcador sin nombrar en tasks.**
- `tasks.md:106` (T2055) dice «cambio del borrado de cuenta» sin nombrar la función. Propuesta: nombrar `eraseAccountInTransaction` (`account-use-cases.ts:186`), antes de `repositories.users.delete`, que sirve a los dos caminos de borrado. Evita que solo se parchee uno.

**B-C · Condición de despliegue pendiente (no es un defecto del diseño).**
- `deploy-rolling-bloque-E.md` aún no existe (T2051 pendiente). Debe declarar que, al aplicar el `CHECK`, ninguna instancia sin el marcador puede borrar cuentas con registros de cuidado: el `SET NULL` fallaría con error de `CHECK` y la transacción se revierte (sin corrupción, pero el borrado de cuenta falla). Condición para cerrar T2051.

## Coherencia de constantes

`spec.md:179` incluye `CARE_AUTHOR_DELETED_LABEL = 'Usuario eliminado'`, `CARE_LINK_PURGED_LABEL = 'Cuidador temporal'`, `CARE_LINK_PURGE_DAYS`, `CARE_LINK_AUDIT_RETENTION_DAYS = 365`. Sin cambios respecto a la revalidación corta.

## Qué no se ha tocado

- Sin edición de `specs/015`, `contracts/`, `src/`, `tests/`. Sin `[x]` (T2003 sigue `[ ]`). Sin commit ni push. No se usó `logos.json`/`logos.py`.
