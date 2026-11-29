# Contratos de la Feature 015

**Estado**: `DRAFT 0.1.0` (Architect, 2026-11-29). Ningún contrato es `APPROVED`: solo Neo (Nivel 2) los firma. Contratos **incrementales**: no editan los de 001..014 (los de 012 y 014 quedan intactos). Compilan con `bash scripts/compile-contracts.sh --feature 015` (soporte en la tarea `T2001`) hacia `src/generated/` (nunca se edita a mano).

## Índice por bloque

| Bloque | Issue | Contrato | Archivo |
|---|---|---|---|
| A | `[GH:#110]` | **Sin cambio de contrato** (comportamiento del cliente: manejo global del `401` y arranque tripartito; `GET /auth/me` y la cookie de sesión no cambian) | — |
| B | `[GH:#97]` | **Sin cambio de contrato** (el teléfono se compone en cliente; el endpoint de 012 y `ERR-QR12-PHONE-INVALID` no cambian) | — |
| C | `[GH:#88]` | OpenAPI + esquemas | `openapi/invitations.openapi.yaml`, `schemas/invitations-sent.schema.json` |
| D | `[GH:#89]` | **Sin cambio de contrato** (presentación; reutiliza `nextCareOccurrence` y las constantes de 012) | — |
| E | `[GH:#90]` | OpenAPI, esquema, máquina de estados | `openapi/care-links.openapi.yaml`, `schemas/care-link.schema.json`, `state-machines/care-link.machine.json` (`STATE-CARELINK15-001`) |
| F | `[GH:#91]` | OpenAPI, esquema, máquina de estados | `openapi/admin-governance.openapi.yaml`, `schemas/admin-governance.schema.json`, `state-machines/admin-solo-arbitration.machine.json` (`STATE-ADMSOLO15-001`) |
| G | `[GH:#111]` | OpenAPI + esquema | `openapi/public-metrics.openapi.yaml`, `schemas/public-metrics.schema.json` |
| Todos | — | Catálogo de errores incremental | `errors/error-catalog.json` (7 códigos: `ERR-ENL15-*`, `ERR-ADM15-*`) |

## Reglas de forma (verificadas por `/oracle`)
- Todo `object` con `properties` declara `"additionalProperties": false`; cotas numéricas y de longitud explícitas; `x-sdd-metadata` en cada archivo.
- `application/problem+json` (RFC 9457) para todos los errores; códigos heredados sin redefinir (ver `inherited` del catálogo).
- Cabeceras: toda respuesta autenticada lleva `Cache-Control: private, no-store` (o `no-store`); las rutas públicas del enlace añaden `X-Robots-Tag: noindex` y `Referrer-Policy: no-referrer`.

## Decisiones abiertas que condicionan el contrato (no decididas)
`Q15-03` (mínimo y tope de sugerencias), `Q15-04` (historial), `Q15-05..Q15-08` (enlace: tope, vigencia, alcance, `SKIPPED`), `Q15-09..Q15-11` (rango del parámetro, ventana solitaria, origen del `person_id`), `Q15-12..Q15-14` (umbral, fuentes, versión). Si Neo elige una opción distinta de la recomendada, el Architect enmienda el contrato (MINOR) **antes** de que el Keymaker lo consuma. Cifras de trabajo en los esquemas: vigencias `24/48/72/168 h`, sugerencias `≤ 8`, parámetro `[14, 180]`.

## Extensiones sin edición de contratos firmados
- `care.absence_min_inactive_days` se añade al **catálogo cerrado** de parámetros de `/admin` (`admin-parameter-catalog.ts`, 009/011) y a `listAdminParameters`; la operación `updateAdminParameter` no se redefine.
- `care_log_entries` gana autoría por enlace (`data-model.md`); la lectura del historial de 012 (`listCareLog`) mostrará el nombre visible de la autoría por enlace sin cambiar su esquema público (el campo de autor ya es un nombre visible); si el esquema de 012 no admite el sufijo «(enlace temporal)», se registra como enmienda MINOR de 012 **a firmar por Neo** (Caso B, `T2054`).

## Riesgo de contrato abierto
El cuerpo de `CareLinkOccurrence.loggedBy` y el historial de 012 deben coincidir en el formato del nombre visible; `/trinity` valida en `T2002` que no se filtre `username`, correo ni id.
