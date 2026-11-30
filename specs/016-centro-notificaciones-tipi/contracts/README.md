# Contratos de la Feature 016

**Estado**: `APPROVED` (firmado por Neo, Nivel 2, 2026-11-30; contratos de 016 en `0.1.1` `APPROVED`, **uniformes**: OpenAPI, `notification.schema.json`, `notification-preferences.schema.json`, `error-catalog.json` y `notification.machine.json`, tras la enmienda Caso B y las decisiones de Neo de 2026-11-30). Contratos **incrementales**: no editan los de 001..015. Compilan con `bash scripts/compile-contracts.sh --feature 016` (soporte en la tarea `T2201`, `/keymaker`) hacia `src/generated/v40/` (nunca se edita a mano).

## Índice por bloque

| Bloque | Issue | Contrato | Archivo |
|---|---|---|---|
| A | `[GH:#87]` | **Sin cambio de contrato** (la sección Solicitudes reutiliza `GET /api/owner-requests`, `/api/co-owner-invitations`, `/api/invitations`, `/api/chip-requests` y sus acciones de 012/008) | — |
| B | `[GH:#95]` | OpenAPI (bandeja), esquema, máquina de estados | `openapi/notifications.openapi.yaml`, `schemas/notification.schema.json`, `state-machines/notification.machine.json` (`STATE-NOTIF16-001`) |
| C, D | `[GH:#95]` | **Sin cambio de contrato** (emisión interna; no hay endpoint para crear notificaciones) | — |
| E | `[GH:#96]` | Esquema de preferencias (endpoints `getNotificationPreferences`/`putNotificationPreferences` en el mismo OpenAPI) | `schemas/notification-preferences.schema.json` |
| F | `[GH:#87]` | **Sin cambio de contrato** (consume B y E) | — |
| G | `[GH:#96]` | **Sin cambio de contrato** (la purga vive en `POST /internal/maintenance`; los 5 conteos del contrato 003 no cambian) | — |
| Todos | — | Catálogo de errores incremental (3 códigos) | `errors/error-catalog.json` (`ERR-NOT16-NOT-FOUND`, `ERR-NOT16-INVALID-CURSOR`, `ERR-PRE16-LOCKED-CATEGORY`) |

## Reglas de forma (verificadas por `/oracle`)
- Todo `object` con `properties` declara `"additionalProperties": false`; cotas numéricas y de longitud explícitas; `x-sdd-metadata` en cada archivo.
- `application/problem+json` (RFC 9457) para todos los errores; códigos heredados sin redefinir (ver `inherited` del catálogo).
- Toda respuesta autenticada, **incluidas `4xx`/`5xx`**, lleva `Cache-Control: private, no-store` y `X-Content-Type-Options: nosniff`; sin `ETag`/`Last-Modified`/`304`; mutaciones exigen `X-Argos-Request`; orden `403 CSRF → 401 → 429 → 404 → 422` (la cuota antes de resolver el id; los `404` cuentan). Limitador en memoria **por instancia** (efectivo hasta ×2).
- `params` de una notificación: **tabla cerrada por `type`** (`x-sdd-params-by-type`, `INV-NOT16-001`; sin `actorLabel` en disputas/reclamaciones/QR); el destino es enumerado con `target.ref` de **formato fijo por `kind`** (`oneOf`, `INV-NOT16-003`).
- `404 ERR-NOT16-NOT-FOUND` **byte-idéntico** también para `id` mal formado; cursor sin firma con parseo estricto.

## Decisiones de Neo que afectan a los contratos (firmadas 2026-11-30)
`Q16-01` = A (retención; predicado de vigencia único, no cambia la forma), `Q16-04` = A (`limit` por defecto 10 y máximo 30), `Q16-05` = C («pendiente» = fuente abierta, `resolved_at` interno; `read-all` no toca las pendientes abiertas; el resumen añade `attention`), `Q16-06` = A (preferencia apagada: no se emite), `Q16-07` = A (se mantiene `summary` como ruta propia), `Q16-08` = B (**se retiran** `medicationName` y `doseText`; `routineName` queda prohibido en `CARE_DOSE_*` y `CARE_ROUTINE_OVERDUE`), `Q16-10` = B («Cuidador temporal»), `Q16-16` = B (`actorLabel` sustituido por «Un miembro de tu Tipi» tras la baja del actor; `actor_user_id` no se expone). Cifras del limitador firmadas (120/60/30). `/trinity` (T2202) confirmó mantener `ERR-NOT16-NOT-FOUND` propio (no hay un 404 genérico reutilizable en 001..015).

## Versionado
`0.1.0` en la creación; `0.1.1` DRAFT tras la enmienda de 2026-11-30 (dictámenes de `/sati`, `/trinity`, `/rama`, `/lock`, `/mifune` y decisiones de Neo `Q16-01..Q16-16`), con todos los archivos en la misma versión; cada enmienda Caso B sube la versión y documenta el cambio en `x-sdd-metadata.change_note`. Ningún agente cambia el estado a `APPROVED`/`LOCKED`. **Caso B mínimo 2026-11-30 (R1 de `/trinity` y `/lock`, T2230)**: solo `notification.schema.json` sube a `0.1.2` DRAFT (`CARE_ROUTINE_DONE`: `routineName` opcional, solo rutinas que no son de medicación); el resto de contratos permanece en `0.1.1`.
