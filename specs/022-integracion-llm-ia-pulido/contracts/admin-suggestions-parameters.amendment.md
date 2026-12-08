# Enmienda al contrato de administración 1.10.0 — claves `suggestions.*` en `/admin` (T3304) — APPROVED

- **Estado**: `1.10.0 APPROVED` (firmada por Neo, Nivel 2, 2026-12-08; defectos `suggestions.enabled=false` y `suggestions.header_text` vacío sin cambios). Ya puede compilarse e integrarse por `/keymaker`; no se toca `src/generated`. No edita `admin.openapi.yaml` 1.7.1 de 009 (intacto).
- Autor: `/architect`, 2026-12-08 · Feature 022, T3304 [CONTRACT] (Dep: T3303, hecho). Referencia de formato: `admin-ai-parameters.amendment.md` (1.9.0 APPROVED).
- Tipo de cambio propuesto: **MINOR aditivo** (1.9.0 -> 1.10.0 al integrarse): solo se amplía el enum cerrado `AdminParameterKey` y su descripción. Ninguna operación, propiedad ni código de error nuevos; `AdminParameterView`, `AdminParameterConstraints`, `listAdminParameters`, `updateAdminParameter` y `resetAdminSceneQuota` no cambian de forma.
- **Numeración**: 1.8.0 es la de 011 (administradores delegados, delta disjunto) y 1.9.0 la de `ai.*`; esta es 1.10.0 y es **acumulativa sobre 1.9.0** (el enum final tendría 6 + 9 + 4 = 19 claves). Debe integrarse después de 1.9.0 (T3271).

## 1. Enmienda al enum `AdminParameterKey`

```yaml
    AdminParameterKey:
      type: string
      enum:
        # existentes de 009 (sin cambio)
        - album.max_photos_per_pet
        - scene.enabled
        - scene.global_quota_max
        - scene.provider_model
        - scene.provider_driver
        - scene.prompt.blocks
        # 1.9.0 APPROVED (ai.*, sin cambio)
        - ai.owner.enabled
        - ai.owner.daily_quota
        - ai.global_daily_cap
        - ai.model
        - ai.embedding_model
        - ai.monthly_usd_cap
        - ai.usd_alert_threshold
        - ai.cost_input_micro_usd_per_mtok
        - ai.cost_output_micro_usd_per_mtok
        # nuevas (enmienda 022-F; 1.10.0 APPROVED)
        - suggestions.enabled
        - suggestions.daily_limit
        - suggestions.pending_cap
        - suggestions.header_text
```

## 2. Catálogo de las claves nuevas (se añade a la descripción de `AdminParameterKey`)

Fila ausente o ilegible = defecto del código (INV-CFG9-003), nunca error.

| Clave | `valueType` | Defecto | Restricciones (`constraints`) | `writable` | Notas |
|---|---|---|---|---|---|
| `suggestions.enabled` | BOOLEAN | `false` (**nace apagado**, ver decisión 1) | `allowed: [true, false]` | true | Interruptor de la sección de sugerencias; independiente de `ai.owner.enabled` (INV-022-005). Apagado: la sección se oculta por completo y la API responde 404 uniforme (REQ-SUG22-010). |
| `suggestions.daily_limit` | INTEGER | `2` | `min 1`, `max 20` | true | Sugerencias por usuario y día civil `America/Bogota`. |
| `suggestions.pending_cap` | INTEGER | `5` | `min 1`, `max 50` | true | Tope de sugerencias pendientes por grupo efectivo. |
| `suggestions.header_text` | STRING | cadena vacía (el código aporta el texto de cabecera por defecto) | longitud `max 600` (texto plano, sin dato personal ni identidad de operador) | true | Texto de la cabecera de la sección; la foto de cabecera vive en el almacén de medios (prefijo `suggestions/`). |

Reglas que aplican igual que las demás claves (sin cambio): escritura con `If-Match` (412 `ERR-ADMIN-PARAMETER-PRECONDITION-FAILED`), valor inválido o clave fuera del enum = 422 `ERR-SCHEMA-VALIDATION-FAILED` sin escribir, auditoría `parameterUpdate` con el autor nunca como `userId`, 404 uniforme sin sesión de administración, `403 ERR-AUTH-CSRF-REJECTED` antes de la sesión, roles `[SUPER_ADMIN, OPERATOR]`.

## 3. Fuera de la enmienda

- La retención de 12 meses de sugerencias **no** es parámetro (constante de código, data-model).
- `ai.vet.*` (G): enmienda propia en T3383.

## 4. Trazabilidad y efecto en tareas

- REQ-SUG22-002, REQ-SUG22-008, REQ-SUG22-010, INV-022-005, INV-CFG9-003, REQ-CFG9-001, AD-22-10.
- T3312 [IMPL] depende de la firma de esta enmienda: sin ella toda escritura de estas claves sería 422 por clave fuera del enum. Tras la firma, `/keymaker` integra, actualiza `admin-parameter-catalog.ts`, la siembra, los oráculos de conteo y compila.

## 5. Decisiones pendientes de Neo (Nivel 2)

1. Aprobar la enmienda aditiva MINOR 1.10.0 (DRAFT -> APPROVED) — FIRMADO por Neo 2026-12-08.
2. Confirmar defecto `suggestions.enabled = false` (nace apagado, coherente con `ai.owner.enabled`); la spec no fija el defecto.
3. Confirmar defecto de `suggestions.header_text` vacío con texto por defecto en código.
