# Contratos de la Feature 017

**Estado**: `APPROVED` (firmado por Neo, Nivel 2, 2026-12-01). Contratos **incrementales** y **mínimos**: no editan los de 001..016 (`LOCKED`/`APPROVED`) ni `src/generated/`. Compilan con `bash scripts/compile-contracts.sh --feature 017` (soporte en `T2301`) solo si se crean archivos.

| Bloque | Issue | Contrato | Estado |
|---|---|---|---|
| A | `[GH:#119]` | **Sin cambio de contrato** (correcciones; `REQ-BUG17-001` pasa a A2). T2302 resuelto: sin códigos nuevos de catálogo (`READER` = `alertsSummary` neutro + `alert: null` con esquema estable; `READ_ALERTS` es acción de código; traductor en cliente; `requestId` solo en log, `ProblemDetails` de 001 no se toca) | Resuelto (`AD-17-01..03`) |
| A2 | `[GH:#119]` | Límites de escenas administrables y remanentes del usuario: `schemas/scene-limits.schema.json`, `openapi/scene-limits.openapi.yaml`, `errors/error-catalog.json` (5 códigos por causa). Enmiendas propuestas a 006/009/constitución: `enmiendas-propuestas-a2.md` | Redactados `0.1.0` `DRAFT` (decisiones de Neo aplicadas; sin 009-D) |
| B | `[GH:#121]` | Sin cambio (solo cliente) | — |
| C | `[GH:#120]` | `petIds` opcional al crear Tipi y asignación en lote al editar (`openapi/households-pets.openapi.yaml`) | Redactado `0.1.0` `DRAFT` (T2302); ajuste solo por Caso B en `T2330` |
| D | `[GH:#126]` | `occurredTime` en el registro de síntoma (`schemas/symptom-time.schema.json`, delta sobre `medical-records` de 004) y sobre de respaldo `3.4.0` (`schemas/backup-envelope-v34.schema.json`); **sin DDL** | Redactados `0.1.0` `DRAFT` (T2303); ajuste solo por Caso B en `T2340` |
| E | `[GH:#122]` | Sin cambio (usa los endpoints de medios de 004/005) | — |
| F | `[GH:#125]` | Sin cambio | — |
| G | `[GH:#128]` | Sin cambio | — |
| H | `[GH:#123]` | Posible lectura de historial de rutinas (delta de `care.openapi.yaml`) | Se redacta en `T2380` si hace falta |

Regla: ningún contrato se crea sin que su tarea `[ARCH]` lo justifique y sin pasar `verify-traceability --feature 017`. La feature queda **exenta** del catálogo de errores propio (precedente 013/014, `NO_OWN_CATALOG`; aprobado por Neo) **salvo el bloque A2**, cuyo catálogo `0.1.0` **ratificado por Neo** (`Q17-A2-07` = A; exención levantada solo para A2, `AD-17-22`; `T2401` extiende scripts; los contratos siguen `DRAFT`): todos los códigos son heredados (`ERR-ACC-FORBIDDEN`, `ERR-PET-NOT-FOUND`, `ERR-SCHEMA-VALIDATION-FAILED`, `ERR-BACKUP-VERSION-UNSUPPORTED`).

## Notas de forma
- Contratos **incrementales** `0.1.0` `DRAFT`, archivos nuevos; no editan 001..016 (el `medical-records.schema.json` y el `backup-envelope.schema.json` de 004 quedan intactos; los deltas redefinen la forma completa porque ambos son objetos cerrados con `additionalProperties: false`, R1 del acta `/rama`).
- **Compilación pendiente**: `scripts/compile-contracts.sh --feature 017` hoy sale con 0 sin compilar (T2301). La tarea `T2319` `[GOV]` lo habilita; `src/generated/` solo lo escribe el script. Hasta entonces los tres archivos son contratos de diseño verificados por JSON/YAML bien formado.
- `READ_ALERTS` **no** es un valor del enum `RbacAction` de 004: es una acción de código anotada como `x-sdd-rbac-action` (precedente `READ_MEDIA`, `CREATE_SHARE_LINK`).
- `requestId` no se añade a `ProblemDetails` (contrato 001 `LOCKED`): vive solo en logs.
- El tope `maxItems: 20` de `petIds` es una cota de petición, no un límite de producto (no existe tope de mascotas por Tipi).
- Estado `APPROVED`/`LOCKED`: solo lo fija Neo.
