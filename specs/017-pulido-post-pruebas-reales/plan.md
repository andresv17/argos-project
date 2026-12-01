# Implementation Plan: Pulido Post-Pruebas Reales (Feature 017)

**Estado**: `DRAFT` (firma de Neo pendiente) · **Spec**: `spec.md` · **Rama**: `017-pulido-post-pruebas-reales` (desde `origin/main`, la crea `/morpheus` localmente; sin `git push` de agentes) · **Input**: `claude/inbox-feature-017.md`
**Orden de bloques**: `A (#119 P0) → A2 (#119 P0, tras T2324; el Bloque B en curso no se detiene) → B (#121) → C (#120) → D (#126) → E (#122) → F (#125) → G (#128) → H (#123) → Cierre`. B antes de G (Mi perfil reutiliza el estado en URL); C antes de H (filtro de mascotas del Tipi).

## Resumen técnico

Feature de **pulido y corrección** sin capacidad nueva de dominio salvo dos extensiones mínimas (`petIds` al crear/editar Tipi; `occurredTime` del síntoma) y una lectura de historial de rutinas. Reglas: cada bug (`A`) se reproduce con **prueba roja** antes del arreglo; cada cambio de UI pasa por `/sati` y se verifica a 320/1024/1280 px con axe; ninguna dependencia nueva; cero edición de contratos `LOCKED` y de `src/generated/`.

## Verificación de la Constitución (`.specify/memory/constitution.md`)

| Principio | Cumplimiento |
|---|---|
| II Arquitectura en capas | Reglas puras (orden de Tipis, filtro «propias», orden de categorías, validación del catálogo de países, política de acceso de alertas) en `src/domain/`/`application/` sin `node:`; la UI solo refleja. El servidor es la autoridad del filtrado RBAC (`INV-BUG17-001`). |
| III IDs y trazabilidad | Prefijos propios `BUG17|TAB17|MPT17|PAR17|MED17|UXC17|PRF17|CUI17|OPS17`; `verify-traceability.sh --feature 017` (T2301 añade el soporte) |
| IV TDD y compuerta por tarea | Pruebas rojas por bloque antes de implementar; `[LOCAL]` antes de toda compuerta; `test:gate` solo en T2393 |
| Contratos | Incrementales `0.1.0` `DRAFT` solo si el bloque lo exige: **creados** `households-pets.openapi.yaml` (`petIds`), `symptom-time.schema.json` y `backup-envelope-v34.schema.json` (`occurredTime`); lectura de historial solo si T2380 lo exige; `additionalProperties: false`; sin editar 001..016 ni `src/generated/` a mano (T2319 habilita su compilación por script); sin catálogo de errores propio (exención aprobada) |
| Dependencias (Nivel 2) | Ninguna nueva (`NFR-017-003`); la librería de países solo con autorización de Neo. **A2**: una migración aditiva (`provider_cost_micro_usd`, `Q17-A2-03`) es de Nivel 2 y **aprobada por Neo** (`T2400`, firma por Logos 2026-11-30); la Enmienda 009-D **no se aplica** |

## Decisiones de arquitectura (ADR)

- **ADR-017-01 — Estado en URL con un único hook.** `useUrlTabState(scope, allowed, default)` (módulo en `src/presentation/web/`, sin `pageshow`/`visibilitychange`/`focus`) lee `?tab`/`?sub`, valida contra lista cerrada **y** contra la autorización del rol, y cae al defecto. `push` al cambiar de pestaña, `replace` para subsecciones (`Q17-01`). Reutilizado por Mascotas, Tipis, `/admin`, Mi perfil y el filtro de mascotas de Modo cuidador. Coherente con `/?pet=<uuid>` (`pet-deep-link.ts`, 016). **Decisiones de Neo (Logos 2026-11-30, `AD-17-08`, acta `/sati` T2320)**: `?pet` sigue de un solo uso (tras F5 vuelve la primera mascota; limitación documentada en la spec, 016 intacto); `/admin` migra del `#hash` a `?tab` con lectura única del hash legado; `ctx` de Mis mascotas/Tipi se decide en el Bloque C (T2330); el defecto se omite de la URL. Listas cerradas por pantalla en `AD-17-08`. **Ubicación (ALTA-1 oracle T2322)**: el módulo canónico queda en `web/` (ficha, Tipis) y `/admin` usa una copia recortada propia en `src/presentation/admin/admin-url-tab-state.ts` (no existe carpeta neutra permitida: `presentation-architecture.spec` solo admite `web` y `admin`); paridad vigilada por prueba nueva (`AD-17-08`).
- **ADR-017-02 — El servidor decide qué alertas ve cada rol.** Acción `READ_ALERTS` (`OWNER`, `ADMIN`, `CAREGIVER`) como `AlertRbacAction` **en código** (`rbac.ts`, no en el enum `RbacAction` de 004), evaluada con el rol efectivo por petición en **un único helper** (`buildPetCard`, `GetPetDashboardUseCase`, `GetHouseholdPetsUseCase`) que neutraliza **antes** de `keepsCard`: `alertsSummary` neutro y `alert: null` por registro, sin cambio de esquema ni de catálogo (`AD-17-01`, `INV-BUG17-002`). El filtrado `READER` vive en el caso de uso/repositorio de lectura de alertas; una prueba de seguridad enumera endpoints que devuelven alertas y exige `0` filas para `READER` del Tipi destino. El barrido estático de «un único llamador del evaluador» excluye por allowlist `record-use-cases.ts` (escritores con `WRITE/DELETE_HEALTH_EVENTS` ⊂ `READ_ALERTS`; `AD-17-04`). La UI deja de pintar alertas sin dato, nunca las filtra por su cuenta.
- **ADR-017-03 — Mapeo de errores exhaustivo.** Causa raíz: la SPA traduce solo el catálogo 002 (41 códigos) frente a ~118 que emite el servidor. Un único traductor **en el cliente** con el catálogo generado vigente (texto siempre del catálogo, prueba `servidor ⊆ traducible`, `INV-BUG17-003`); red/502 con texto propio de interfaz. En servidor, todo `5xx` (incluido `DomainError('ERR-INTERNAL-UNEXPECTED')`) deja log estructurado con `code`, ruta con plantilla y `requestId`, **sin PII** (`redactSecrets` con correo). `requestId` queda **solo en log**: añadirlo a `ProblemDetails` sería editar el contrato 001 `LOCKED` (`AD-17-02/03`). La auditoría recorre los casos de uso que hoy lanzan errores sin código y los `409`/`412` (`record-actions.ts` en cliente muestra el texto del catálogo).
- **ADR-017-04 — Cuota de escenas (REABIERTO, sustituido por ADR-017-09..13).** La solución `min(hogar, global)` con `limitedByGlobal` (contrato 006 1.4.0) **se retira por orden de Neo** (`AD-17-09`; `T2411`); 1.4.0 no se firma. El bug se resuelve con cuotas individuales y límites administrables (A2).
- **ADR-017-09 — Límites en BD, individuales por usuario (A2).** 11 claves cerradas en `platform_parameters` (`scene-limits.schema.json`), leídas por solicitud con el único `PlatformParametersPort` (caché ≤ 60 s). Contadores indexados por `user_id` del actor (`INV-BUG17-007`): cuota (valor y período), intentos del actor, fallos y cerrados por usuario y escena, enfriamiento. `T_GEN`/`T_LEASE` en código (`AD-17-19`). Capa pura: `domain/scene/scene-limits.ts` (catálogo, rangos, semilla `SCENE_LIMITS_SEED`, regla de guardado `cupo × costo ≤ techo`, ventanas `DAY`/`WEEK`/`MONTH`); casos de uso orquestan; `/admin` solo refleja.
- **ADR-017-10 — Gasto reconstruible y orden de bloqueo.** Columna aditiva `provider_cost_micro_usd` por intento (Nivel 2, `Q17-A2-03`); gasto del mes = suma de esos costos. Orden: techo → cupo global → cuota propia → antiabuso; `tryConsume` del cupo global, reverificación del techo al marcar `provider_call_started_at` y `refund` idempotente (patrón de `EDGE-009-042`, `INV-BUG17-005`). Sin escritura de contador de otro usuario.
- **ADR-017-11 — Un código por causa.** Catálogo propio `0.1.0` (`Q17-A2-07` = A aprobada; exención levantada solo para A2, `AD-17-22`) y enmienda de 006; la fecha o ventana la compone el cliente con `GET /api/scene/allowances` (no se amplía `ProblemDetails`, 001 `LOCKED`). Traductor único de `AD-17-02` sin cambios de mecanismo.
- **ADR-017-12 — Constitución y Anexo A.** Anexo A = registro de fuentes oficiales y semilla; valor operativo en BD; techo editable acotado por el absoluto de código `SCENE_MONTHLY_CAP_ABSOLUTE_MICRO_USD` = 5 000 000 µUSD; Enmienda 009-D descartada por Neo (`Q17-A2-02`), la constitución no cambia (`AD-17-17`, `AD-17-21`). Ninguna firma de agente.
- **ADR-017-14 — Contrato interno de implementación A2 (no HTTP).** Ratifica los nombres que asumen las pruebas rojas T2403..T2406 (Oracle BAJA-3); son ratificables por el keymaker sin tocar el contrato HTTP ni `contracts/`: `domain/scene/scene-limits.ts` exporta `SCENE_LIMIT_CATALOG`, `SCENE_LIMITS_SEED`, `SCENE_MONTHLY_CAP_ABSOLUTE_MICRO_USD`, `evaluateSceneSaveRule`, `userQuotaWindow(period, today, offset)`, `decideGenerationBlock`, `sceneMonthSpend`, `isSpendCapReached` (regla del techo: bloquea si `gasto + costo > techo`, `==` acepta); `SceneServices.limits` objeto síncrono leído por solicitud; `attempt.providerCostMicroUsd`; `presentation/web/scene-allowances-view.ts` (`sceneAllowanceRows`, `sceneBlockMessage`); `getSceneAllowances` en `scene-api.ts`; `admin/SceneLimitsPanel.tsx` (props `{list}`) y `admin/scene-limits-view.ts` (`previewText`). Cualquier cambio de firma se renegocia con `/architect` (`MAX_HOPS = 2`).
- **ADR-017-13 — Tope de mascotas no congelado.** Lectura por solicitud (T1 mascotas visibles; T2 payload); sin columna ni constante de arranque (`AD-17-18`).
- **ADR-017-05 — Hora del síntoma opcional y aditiva, sin DDL.** `occurredTime` (`HH:mm`) nullable, solo dentro de `data` del registro `SYMPTOM` (memoria, SQLite `data TEXT`, PostgreSQL `data JSONB`); compatibilidad de lectura (ausente = `null`) y delta de contrato `symptom-time.schema.json` que sustituye a `CustomParameterRecord` de 004 en la frontera de validación de 017 sin editar el 004 (R1). Respaldo: sobre `3.4.0` (`backup-envelope-v34.schema.json`) con `liftEnvelopeV33ToV34` (`null`, sin inventar hora); compatibilidad hacia atrás únicamente (`AD-17-05`). La hora no se expone en enlaces públicos (`AD-17-06`).
- **ADR-017-06 — Lightbox propio y subida múltiple por cola.** Un `ImageLightbox` (dialog modal, foco contenido) usado por todas las superficies de imagen; el álbum encola archivos con concurrencia `ARGOS_MEDIA_MAX_CONCURRENT_UPLOADS`, resultado por archivo y reintento individual.
- **ADR-017-07 — Dataset de países estático** (`research.md`): módulo de datos puro (ISO alfa-2, nombre es, indicativo) más un `CountrySelect` combobox accesible; la validación E.164 permanece en `phone-e164.ts`/`domain/emergency/phone.ts`.
- **ADR-017-08 — Cron en el mismo PR.** El cambio de `terraform/scheduler.tf` viaja en el PR de la 017; el apply es por git con aprobación de Neo en `produccion`; la tarea nunca se marca `[x]` sin confirmación de Neo (`T2391`/`T2395`).

## Estructura de carpetas (solo lo nuevo o tocado)

```text
src/domain/            reglas puras: orden de Tipis, filtro "propias", orden de categorías, países, política de alertas
src/application/use-cases/   scene-use-cases (cuota), alertas (READER), traductor de errores, household (petIds), record (occurredTime), care (historial)
src/presentation/web/  use-url-tab-state.ts, ImageLightbox, CountrySelect, MultiPetFilter, Mi perfil por subsecciones, copys
src/infrastructure/    (sin migración: occurredTime vive en `data`; solo repositorios y validador tolerante)
terraform/scheduler.tf cron */15 (T2391)
specs/017-pulido-post-pruebas-reales/contracts/   incrementales, solo si se necesitan
```

## Riesgos y mitigación

| Riesgo | Mitigación |
|---|---|
| Valores iniciales de Neo incompatibles con su regla (250 × 0,045 USD > 5 USD) | Resuelto por Neo (`Q17-A2-01`): cupo inicial 80 (3,60 USD ≤ 5 USD); semilla en constante única |
| Cambio de período de la cuota a mitad de ventana | `EDGE-017-013`; T1 fija ventana y máximo |
| Causa raíz de la cuota está en datos de `diegov96` | `Q17-06`: paso de datos aprobado por Neo; la prueba de integración con usuario limpio sigue siendo el criterio |
| Fix de alertas rompe el Centro de notificaciones de 016 | Pruebas de 016 (`ui-invitation-logs.security`, centro) en el vitest dirigido de A |
| `step=0.1` y precisión de dominio | El paso es solo de UI; sin cambio de precisión de dominio (`REQ-PAR17-002`) |
| `occurredTime` y respaldo | Sin DDL (campo en `data`); delta de contrato + sobre `3.4.0`; ida y vuelta probada; `/rama` dictaminó (T2303, `AD-17-05`) |
| Cron `*/15` antes de la imagen | `/link` verifica orden (T2392); 016 ya sirve el barrido en `main` |
| Pulido masivo infla el PR | Bloques independientes; cierre de bloque con `/oracle` corto |
