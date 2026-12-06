# Anexo — Delta aditivo 004/002: lectura de `GET /pets/{petId}/assignments` por todo rol con acceso `[GH:#148]`

> **Estado: `DRAFT — pendiente de firma de Neo` (Nivel 2: enmienda de contratos APPROVED 004 v3.5.0 y su copia en 002).** Autor: `/architect`, 2026-12-04. No se edita ningún contrato APPROVED/LOCKED hasta la firma (T3168); este anexo es la propuesta.

## 1. Contexto
El código ya hace esto desde `23e74e7` (`assignment-use-cases.ts`): listar asignaciones lo puede hacer **cualquier rol con acceso a la ficha**, filtrado a los Tipis de los que el usuario es miembro `ACTIVE`; asignar y desasignar siguen siendo **solo del Propietario Legal**. El contrato APPROVED dice «solo Propietario Legal» y declara 403 para el resto en el `GET`: **hay deriva entre contrato y código** (DD-21-02, REQ-PRF21-004, EDGE-021-021).

## 2. Delta propuesto (solo `GET`; `PUT`/`DELETE` intactos)
Dónde: `specs/004-catalogos-registros-archivos/contracts/openapi/pet-tracker-api.openapi.yaml` (`operationId: listPetAssignments`, línea ~1015) y su operación homónima en `specs/002-plataforma-v21/contracts/openapi/*.openapi.yaml` (copia en ~777). Versión 004: `3.5.0` → **`3.6.0` (MINOR)**; `change_type: MINOR`; `x-sdd-change: MODIFIED` en la operación.

| Campo | Antes | Después |
|---|---|---|
| `summary` | «Hogares a los que está asignada la mascota (solo Propietario Legal)» | «Hogares a los que está asignada la mascota; el Propietario Legal ve todas, cualquier otro rol con acceso ve solo las de sus Tipis [REQ-HOUSE2-003, REQ-UI2-005, REQ-PRF21-004]» |
| `description` | Solo el Propietario Legal; 403 al resto que ve la mascota | Todo rol con acceso de lectura a la ficha puede listar. El Propietario Legal recibe todas las asignaciones; los demás roles reciben únicamente las de hogares de los que son miembros `ACTIVE` (nunca el `householdId` de un Tipi ajeno). Quien no ve la mascota recibe 404 `ERR-PET-NOT-FOUND`. Escribir (`PUT`/`DELETE`) sigue siendo `ASSIGN_PET_TO_HOUSEHOLDS` = Propietario Legal. |
| Respuestas | 200, 401, 403, 404, 500 | 200, 401, 404, 500. El `403` **se conserva declarado** en el `GET` por compatibilidad de clientes generados, aunque el servidor ya no lo emite en esta operación (retirarlo sería cambio de forma; se difiere a una MAJOR). |
| Esquema `PetAssignment` | — | **Sin cambios.** |
| Matriz de roles | `GET` solo OWNER | `GET` = todo rol con lectura de la ficha (con filtro por pertenencia); `PUT`/`DELETE` = OWNER. |

## 3. Por qué es aditivo y seguro
- Ningún campo, tipo ni código de error nuevo; ningún cliente existente se rompe (un cliente que esperaba 403 para no propietarios recibe ahora 200 con subconjunto; el caso de uso de 002 no lo dependía).
- Es un **ensanchamiento de permiso de lectura acotado**: el filtro por membresía `ACTIVE` impide filtrar `householdId` ajenos (IDOR cubierto por `tests/security/exploits/idor-matrix.security.spec.ts`, actualizado en `23e74e7`).
- `requireReadablePet` conserva el orden «acceso antes que cualquier otra comprobación» (404 uniforme si no ve la mascota).

## 4. Qué NO cambia
Asignar/desasignar, auditoría ASSIGN/UNASSIGN, poda por pérdida de membresía del dueño (REQ-HOUSE2-002), esquema `PetAssignment`, errores, RBAC de escritura.

## 5. Siguiente paso tras la firma
T3168 (firma Neo) → T3169 (`/architect` aplica el delta a 004 y 002 y compila: `bash scripts/compile-contracts.sh`) → T3170 (prueba de contrato/matriz) → traza de T3171 (código ya hecho, pendiente de firma).
