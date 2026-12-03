# Contratos de la Feature 020

**Estado**: `APPROVED` (firmado por Neo Nivel 2 en T2704). Contratos **incrementales** y **mínimos** `0.1.0`: archivos nuevos, no editan los de 001..019 (`LOCKED`/`APPROVED`) ni `src/generated/`. Compilan con `bash scripts/compile-contracts.sh --feature 020` cuando `T2705` añada el soporte; hasta entonces son contratos de diseño verificados por JSON/YAML bien formado.

| Bloque | Issue | Contrato | Extiende (sin editar) |
|---|---|---|---|
| A | `[GH:#133]` | `schemas/scene-eligibility.schema.json`, `errors/error-catalog.json` (`ERR-SCENE-NO-PETS`) | 006 `scene.schema.json`, `scene.openapi.yaml` (`startSceneGeneration`) |
| B | `[GH:#134]` | `schemas/emergency-photo.schema.json`, `openapi/emergency-photo.openapi.yaml` | 012 `emergency-card.schema.json`, `emergency.openapi.yaml` |
| C | `[GH:#135]` | `openapi/about-photo-delete.openapi.yaml` | 010 `about.openapi.yaml`, 011 `admin.openapi.yaml` |
| D | `[GH:#136]` | `openapi/country-hint.openapi.yaml`, `schemas/symptom-time-zone.schema.json` (`Q20-01 = A`) | 017 `symptom-time.schema.json`; sobre de respaldo `3.5.0` se redacta en `T2708` tras `Q20-01` |
| F | `[GH:#143]` | `schemas/invite-by-email.schema.json`, `openapi/invite-by-email.openapi.yaml` | 004 `InviteMemberInput`, 012 `inviteCoOwner` |
| E | `[GH:#142]` | **Sin cambio de contrato** (solo cliente) | — |

Regla: la feature usa **catálogo de errores propio con 1 código** (`ERR-SCENE-NO-PETS`); todos los demás códigos son heredados (`ERR-ACC-FORBIDDEN`, `ERR-PET-NOT-FOUND`, `ERR-SCHEMA-VALIDATION-FAILED`, `ERR-RATE-LIMITED`, `ERR-MEDIA-STORAGE-UNAVAILABLE`, `ERR-ACE10-PRECONDITION-FAILED`, `ERR-INTERNAL-UNEXPECTED`). Ningún contrato se da por válido sin pasar `verify-traceability --feature 020`.
