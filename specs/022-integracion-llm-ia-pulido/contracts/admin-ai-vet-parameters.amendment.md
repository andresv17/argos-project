# Enmienda al contrato de administración 1.11.0 — claves `ai.vet.*` en `/admin` (T3380, Bloque G) — `DRAFT`

- **Estado**: `1.11.0 DRAFT` (Architect, 2026-12-08, orden literal de Neo). La firma `APPROVED` es de Neo (Nivel 2) en T3381. Archivo nuevo `openapi/admin-ai-vet-parameters.openapi.yaml`; sin renumerar nada: 1.8.0 es de 011, 1.9.0 de `ai.*`, 1.10.0 de `suggestions.*`; esta es **1.11.0, acumulativa** (el enum final tendría 6 + 9 + 4 + 2 = 21 claves). Debe integrarse después de 1.10.0 (T3312). `admin.openapi.yaml` 1.7.1 de 009 queda intacto. No compilado.
- Tipo de cambio: **MINOR aditivo**: solo se amplía el enum cerrado `AdminParameterKey` y su descripción; ninguna operación, propiedad ni código de error nuevos.
- Referencia de formato: `admin-suggestions-parameters.amendment.md`.

## 1. Claves nuevas

| Clave | `valueType` | Defecto | Restricciones | `writable` | Notas |
|---|---|---|---|---|---|
| `ai.vet.enabled` | BOOLEAN | `false` (**nace apagado**, coherente con `ai.owner.enabled`) | `allowed: [true, false]` | true | Interruptor **independiente** del asistente del veterinario por enlace (REQ-VET22-003, INV-022-005). Apagado: sección oculta en la vista y `404` uniforme `ERR-SHARE-NOT-FOUND` en la API. Efecto inmediato (caché ≤ 60 s). Con driver real, mismas validaciones de modelo y tope USD que `ai.owner.enabled` (1.9.0, decisión 4). |
| `ai.vet.daily_quota` | INTEGER | `10` (D22-09, orden de Neo 2026-12-08) | `min 1`, `max 1000` | true | Consultas por **hash del token** y por **IP**, día civil `America/Bogota` (REQ-VET22-004). |

Reglas heredadas sin cambio: `If-Match` (412), valor inválido o clave fuera del enum = 422 `ERR-SCHEMA-VALIDATION-FAILED` sin escribir, auditoría `parameterUpdate` sin el autor como `userId`, 404 uniforme sin sesión de administración, 403 CSRF antes de la sesión. Ningún valor lleva dato personal.

## 2. Panel
`/admin` (T3383): tarjeta «Asistente para veterinarios» con el interruptor `ai.vet.enabled` separado del de «Asistente IA» y el campo `ai.vet.daily_quota`.

## 3. Trazabilidad y decisiones para Neo (T3381)
REQ-VET22-003, REQ-VET22-004, INV-022-005, INV-CFG9-003, REQ-CFG9-001, D22-09. Neo: (1) aprobar 1.11.0 `DRAFT` → `APPROVED`; (2) confirmar defectos `false` y `10`; (3) confirmar rango máximo 1000 (igual que `ai.owner.daily_quota`).
