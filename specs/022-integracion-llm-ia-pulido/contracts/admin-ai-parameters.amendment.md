# Enmienda al contrato de administración 1.9.0 — claves `ai.*` en `/admin` (T3271) — APPROVED por Neo

- **Estado**: `1.9.0 APPROVED` por Neo (Nivel 2), 2026-12-07 (numeración 1.9.0; la 1.8.0 es la de 011). No edita el contrato original (`admin.openapi.yaml` 1.7.1 `APPROVED` queda intacto); `/keymaker` lo integra como 1.9.0 en T3271.
- **Integración (Architect, 2026-12-07, orden de Neo):** redactada como archivo nuevo `openapi/admin-ai-parameters.openapi.yaml` 1.9.0 `APPROVED`; 1.7.1 de 009 intacto. Nota: 011 ya usa «1.8.0» (por eso esta enmienda es 1.9.0) en su propio delta (administradores delegados), disjunto de este.
- Contrato vigente (NO se toca): `specs/009-aprobacion-admin-correo/contracts/openapi/admin.openapi.yaml`, versión 1.7.1 (`x-sdd-status: DRAFT` en el archivo; aprobación de versiones previas por Neo en sus notas de cambio). Esquema afectado: `components.schemas.AdminParameterKey` (enum **cerrado**: `album.max_photos_per_pet`, `scene.enabled`, `scene.global_quota_max`, `scene.provider_model`, `scene.provider_driver`, `scene.prompt.blocks`) y, por «una clave nueva exige tocar dominio, siembra y este contrato» (REQ-CFG9-001), su descripción.
- Autor: `/architect`, 2026-12-07 · Feature 022, T3271 [IMPL] (depende de T3267, hecho: `src/domain/ai/ai-parameters.ts`). Compila al implementar (`/keymaker`, `scripts/compile-contracts.sh`).
- Tipo de cambio aprobado: **MINOR aditivo** (`admin.openapi.yaml` 1.7.1 → 1.9.0 al integrarse): solo se amplía un enum y su descripción; ninguna operación, propiedad ni código de error nuevos; `AdminParameterView`, `AdminParameterConstraints` y las tres operaciones de parámetros (`listAdminParameters`, `updateAdminParameter`, `resetAdminSceneQuota`) no cambian de forma. Verificación del código vigente: el catálogo de código (`src/domain/platform/admin-parameter-catalog.ts`) ya lleva claves de features posteriores; el `/keymaker` debe reconciliar el enum contra ese catálogo al integrar (esta enmienda lista solo las `ai.*`).

## 1. Enmienda al enum `AdminParameterKey`

```yaml
    AdminParameterKey:
      type: string
      enum:
        # existentes (sin cambio)
        - album.max_photos_per_pet
        - scene.enabled
        - scene.global_quota_max
        - scene.provider_model
        - scene.provider_driver
        - scene.prompt.blocks
        # nuevas (enmienda 022-A; 1.9.0 APPROVED)
        - ai.owner.enabled
        - ai.owner.daily_quota
        - ai.global_daily_cap
        - ai.model
        - ai.embedding_model
        - ai.monthly_usd_cap
        - ai.usd_alert_threshold
        - ai.cost_input_micro_usd_per_mtok     # aprobada, editable en /admin (decisión 2)
        - ai.cost_output_micro_usd_per_mtok    # aprobada, editable en /admin (decisión 2)
```

## 2. Catálogo de las claves nuevas (se añade a la descripción de `AdminParameterKey`)

Fuente de tipos, rangos y defectos: `src/domain/ai/ai-parameters.ts` y `ai-limits.ts` (T3267). Fila ausente o ilegible = defecto del código (INV-CFG9-003), nunca error.

| Clave | `valueType` | Defecto | Restricciones (`constraints`) | `writable` | Notas |
|---|---|---|---|---|---|
| `ai.owner.enabled` | BOOLEAN | `false` (**nace apagado**; INV-022-005) | `allowed: [true, false]` | true | Interruptor del asistente del dueño (REQ-IAD22-005). Efecto inmediato. |
| `ai.owner.daily_quota` | INTEGER | `20` (D22-09) | `min 1`, `max 1000` | true | Preguntas por usuario y día civil `America/Bogota`. |
| `ai.global_daily_cap` | INTEGER | `150` (D22-09) | `min 1`, `max 100000` | true | Consultas globales por día. |
| `ai.model` | STRING | **sin fijar** (`null` en dominio; la vista muestra «sin fijar») | patrón de código `^gemini-[a-z0-9][a-z0-9.-]{1,60}$`, sin `..` (anti-SSRF); lista `allowed` opcional del catálogo de código | true | Lo decide Neo (D22-10); el adaptador real falla cerrado sin modelo válido. El contrato no nombra ningún modelo. |
| `ai.embedding_model` | STRING | **sin fijar** | patrón `^[a-z0-9][a-z0-9._-]{2,80}$` | true | D22-02; cambiarlo dispara re-*embedding* solo con textos vivos (T3331, N-7). |
| `ai.monthly_usd_cap` | INTEGER (USD enteros, **aprobado**) | **sin fijar** | `min 1`, `max 100000` | true | Tope mensual en USD enteros; el dominio lo convierte a micro-USD. Sin fijar = el adaptador real no arranca (T3275). |
| `ai.usd_alert_threshold` | INTEGER (porcentaje) | `80` | `min 1`, `max 100` | true | Alerta cuando el costo estimado alcanza ese porcentaje del tope. |
| `ai.cost_input_micro_usd_per_mtok` | INTEGER | `0` | `min 0`, `max 1000000000` | true (aprobada, decisión 2) | Tarifa estimada de entrada (micro-USD por millón de tokens). |
| `ai.cost_output_micro_usd_per_mtok` | INTEGER | `0` | `min 0`, `max 1000000000` | true (aprobada, decisión 2) | Tarifa estimada de salida. |

Reglas que aplican igual que las demás claves (sin cambio): escritura con `If-Match` (412 `ERR-ADMIN-PARAMETER-PRECONDITION-FAILED`), valor inválido o clave fuera del enum = 422 `ERR-SCHEMA-VALIDATION-FAILED` sin escribir, auditoría `parameterUpdate` en `admin_audit_entries` con el autor nunca como `userId`, 404 uniforme sin sesión de administración, `403 ERR-AUTH-CSRF-REJECTED` antes de la sesión (`x-sdd-admin-mutation-csrf-order`). Ningún valor de estas claves lleva dato personal.

Regla adicional **aprobada (decisión 4)**: guardar `ai.owner.enabled = true` con `ai.model` o `ai.monthly_usd_cap` sin fijar **se permite** con el driver `fake` (por defecto), pero con driver real el servidor valida y rechaza con 422 `ERR-SCHEMA-VALIDATION-FAILED`, **además** de que el adaptador real falle cerrado (T3275).

## 3. Claves fuera de la enmienda

- `ai.max_output_tokens` (rango 16..2048, defecto 512 del contrato `ai-assistant`) existe en el dominio pero **no estaba en la lista pedida**; queda **fuera** del panel: **parámetro de código con valor 512** (decisión 3, aprobada).
- `suggestions.*` (F) y `ai.vet.*` (G): fuera de esta enmienda; F añadirá la suya al abrirse T3302 y G en T3383.

## 4. Trazabilidad y efecto en tareas

- REQ-IAD22-004, REQ-IAD22-005, REQ-IAD22-008, INV-022-005, INV-CFG9-003, REQ-CFG9-001, D22-09, D22-10, D22-15.
- T3271 (Panel «Asistente IA» en `/admin`) depende de esta enmienda para que el panel liste, lea y escriba estas claves; sin ella toda escritura sería 422 por clave fuera del enum.
- Antes de fijar `ai.model` inicial, `/link` verifica en solo lectura la disponibilidad de Flash-Lite 3.1 en `us-central1` (T3203 (iii)); no lo decide este documento.
- Aprobada: `/keymaker` integra a `admin.openapi.yaml` (nueva versión), actualiza `admin-parameter-catalog.ts`, la siembra y compila los contratos. Esta enmienda **no** cambia el estado del contrato original 1.7.1.

## 5. Decisiones de Neo (Nivel 2, 2026-12-07) — resueltas

1. Enmienda aditiva, MINOR 1.7.1 -> 1.9.0: **aprobada**.
2. `ai.cost_input_micro_usd_per_mtok` y `ai.cost_output_micro_usd_per_mtok`: **expuestas y editables en `/admin`**.
3. `ai.max_output_tokens`: **fuera del panel**, 512 como parámetro de código.
4. Interruptor con driver real: **validar 422** si `ai.model` o `ai.monthly_usd_cap` no están fijados, además de fallar cerrado en el adaptador.
5. `ai.monthly_usd_cap`: **dólares enteros**.
