# Contratos — Feature 014 (APPROVED — Neo Nivel 2, 2026-11-29)

**Sin cambios de contrato.** La feature 014 no añade ni modifica esquemas, OpenAPI, máquinas de estado ni catálogo de errores; es presentación pura (más una extensión del script de trazabilidad, T1900).

- **#115, #92, #94**: solo presentación; `ActiveTab`, `RECORD_MODULES` y `HOUSEHOLD_TABS` son tipos de interfaz, no contratos.
- **#93**: consume operaciones **ya APPROVED** de `specs/012-multiduenio-microchip-cuidador/contracts/openapi/care.openapi.yaml` (v0.1.3), sin modificarlas: `getHouseholdCareToday` (`GET /households/{householdId}/care/today`), `getPetCareAccessMe`/`access/me`, `listCareRoutines`, `createCareLogEntry` y `revertCareLogEntry`. Hecho documental a anotar (no bloqueante, decisión de Neo): la descripción de `getHouseholdCareToday` dice «DIFERIDA al Bloque D #32… la UI no la consume»; con 014 ya la consume. Se puede cerrar con una nota MINOR/errata de 012 solo si Neo lo pide; no se edita 012 desde 014.
- **`Q14-06` = B (alternativa no recomendada)**: añadir `canLogCare` (o `level`) por mascota en `CareHouseholdToday` sería enmienda MINOR de un contrato APPROVED (Nivel 2) y requiere tarea de servidor; en ese caso `/keymaker` detiene el bloque C y escala a `/architect` (Caso B, `MAX_HOPS = 2`).
- **Si durante la implementación surge la necesidad de un cambio de contrato**, se detiene el bloque y se escala a `/architect` y a Neo antes de continuar.
