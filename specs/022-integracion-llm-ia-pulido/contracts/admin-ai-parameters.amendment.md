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

---

## 6. Enmienda aditiva 1.9.1 `DRAFT` — selector cerrado de `ai.model` y `ai.embedding_model` (propuesta de `/architect`, 2026-12-08; NO APPROVED, firma Neo)

- **Estado**: `DRAFT`. Cambio **PATCH aditivo** sobre 1.9.0 (sin tocar el enum `AdminParameterKey`, ni operaciones, ni códigos de error): solo se concreta la lista `allowed` que §2 ya admitía como «lista `allowed` opcional del catálogo de código». La lista **queda PENDIENTE de la llamada de listado de modelos que Neo no ha autorizado**; hasta entonces ninguna opción se da por disponible.
- **Evidencia de verificación**: `claude/diag-022-T3281-vertex-control.md` (`/link`): 4 llamadas de solo lectura (`gemini-2.5-flash-lite` y `gemini-2.5-flash` en `us-central1`; `gemini-3.1-flash-lite` en `us` y `global`) devolvieron **404 con HTML genérico de Google Front End**, no JSON de Vertex: **NO CONCLUYENTE**. No prueba que existan ni que no existan. `grep -rn "gemini-" src` (excluye `src/generated`): solo `gemini-2.5-flash-image` y `gemini-3.1-flash-image` (modelos de **imagen** de la Escena, 009; no sirven como modelo de texto ni de embeddings) y el nombre de driver `gemini-api`. **Ningún modelo de texto ni de embeddings está en uso en el código.**

### 6.1 Lista cerrada propuesta para `ai.model` (candidatos de texto; ninguno verificado)

| Valor | Origen | Estado de verificación | Nota |
|---|---|---|---|
| `gemini-3.1-flash-lite` | decisión D22-10 de la spec («Flash-Lite 3.1»), no usado en código | **NO VERIFICADO** (404 HTML en `us` y `global`; en `us-central1` no se probó) | Candidato preferido por la spec; condición previa T3203 (iii) sigue abierta. |
| `gemini-2.5-flash-lite` | probado por `/link` | **NO VERIFICADO** (404 HTML en `us-central1`) | Alternativa de respaldo. |
| `gemini-2.5-flash` | probado por `/link` | **NO VERIFICADO** (404 HTML en `us-central1`) | Alternativa de mayor costo. |
| `gemini-2.5-flash-image`, `gemini-3.1-flash-image` | usados en código (Escena) | **EXCLUIDOS** | Son de imagen; no entran en el selector del asistente. |

Valor por defecto: **se mantiene «sin fijar» (`null`, falla cerrado)**. No se propone ningún valor inicial de la lista porque la regla «defecto solo entre modelos ya usados en el código» no deja candidato de texto (los únicos usados son de imagen) y la disponibilidad real es no concluyente. Si Neo quiere un valor sugerido, el candidato es `gemini-3.1-flash-lite` y **solo tras** una verificación concluyente.

### 6.2 `ai.embedding_model`

Ningún nombre de modelo de embeddings aparece en `src/`, en la spec ni en las pruebas de `/link`: **no se propone ninguna opción** (no se inventa). Lista cerrada y defecto: **vacíos y pendientes** (defecto «sin fijar»; sin fijar, las sugerencias no se agrupan con IA, ya aprobado). Se completa tras el listado.

### 6.3 Reglas del selector (al aprobarse)

1. El campo de `/admin` pasa de texto libre a selección de la lista cerrada del catálogo de código; el servidor rechaza con 422 `ERR-SCHEMA-VALIDATION-FAILED` un valor fuera de la lista, además del patrón anti-SSRF vigente.
2. Cada opción lleva su estado (VERIFICADO / NO VERIFICADO) en el catálogo; el panel advierte «no verificado» y el interruptor `ai.owner.enabled` con driver real exige un modelo `VERIFICADO` (o confirmación explícita de Neo, a decidir).
3. Añadir u ocultar una opción es un cambio de código (catálogo cerrado), no de configuración.

### 6.4 Decisiones que quedan a Neo (Nivel 2)

1. Autorizar la llamada de listado de modelos (solo lectura, `/link`) para completar la lista y pasar opciones a VERIFICADO.
2. Aprobar o no esta enmienda 1.9.1 (`DRAFT` → `APPROVED`); hasta entonces `ai.model`/`ai.embedding_model` siguen en texto libre validado por patrón.
3. Confirmar el defecto «sin fijar» o indicar otro tras la verificación.
