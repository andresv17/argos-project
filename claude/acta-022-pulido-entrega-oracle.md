# Acta /oracle — 022 entrega de /keymaker (puntos 1, 2, 4, 6, bloque H T3412..T3414, 0.4.0 T3415..T3420)
Fecha 2026-12-08. Árbol sin commitear (HEAD c59cb5e). Gates etapa 1: tsc rc 0; vitest dirigido 29 archivos / 512 pass / 22 omitidos (PG); verify-oracles 0 débiles CUMPLE; verify-traceability --feature 022 CUMPLE (116/118 informativo, pureza 0). `test:gate` NO ejecutado (orden de Neo). Compile-contracts no re-ejecutado (escribe src/generated); revisado por diff.

## Veredicto: CUMPLE CON ESCALADA (0 CRIT, 1 ALTA, 2 MEDIA, 3 BAJA, 3 INFO)

## Hallazgos
**ALTA-1 — POST /api/suggestions devuelve `category` fuera del contrato cerrado 0.1.0 (pregunta c).**
`specs/022-integracion-llm-ia-pulido/contracts/openapi/suggestions-0.1.0.openapi.yaml` L662-672: `CreateSuggestionResponse` tiene `additionalProperties: false` y `required` sin `category`. Código la emite: `src/application/use-cases/suggestions-use-cases.ts` L110/L154 (solo con ANALYZED) y la lee `src/presentation/web/suggestions-api.ts` L30/L95. Ningún contrato (0.2.0/0.3.0/0.4.0) la declara (grep: solo aparece en 0.4.0 como `required_unchanged`). Un cliente validador estricto del 0.1.0 rechazaría la respuesta. Es aditivo y opcional, pero requiere enmienda firmada por Neo (Nivel 2); /architect ya fue despachado (log keymaker: "hueco de contrato category"). Bloquea [x]/REVIEW de punto 1 hasta que exista la enmienda (p. ej. 0.5.0) y se integre.

**MEDIA-1 — Edición no autorizada de contrato APPROVED `suggestions-0.1.0.openapi.yaml` (pregunta a).**
Diff exacto (+10 líneas, sin borrados): (1) `RoadmapItem` (L721) +`publicDescription: $ref PublicDescription` opcional; (2) `AdminGroupSummary` (L745-748) +`publicDescription` oneOf(PublicDescription|null), no en `required`; (3) `UpdateGroupRequest` (L788-792) +`publicDescription` oneOf(...|null). Todo marcado `x-sdd-change: MODIFIED (0.4.0, T3420)`. No altera `required`, tipos ni errores existentes: es aditivo y no rompe consumidores 0.1.0 (`additionalProperties` de esos esquemas debe revisarse: si es false en 0.1.0, el cliente 0.1.0 SÍ rechazaría el campo nuevo, pero es lo previsto por 0.4.0). Autorización: 0.4.0 APPROVED (Neo) dice en (g) que se integra sobre 0.1.0 al implementar (T3418/T3420) con nota MODIFIED, pero su `amends` y su descripción dicen "NO se editan / ninguno se edita en su archivo": contradicción interna del 0.4.0. Se edita además una cabecera de documento APPROVED sin actualizar su `x-sdd-metadata` (versión sigue 0.1.0). Además `PublicDescription` solo se define en 0.4.0 (L63) y se referencia con `$ref` en 0.1.0: el archivo 0.1.0 ya no es resoluble por sí solo (solo vale por la unión del compile). Acción: Neo ratifica la integración o /architect revierte y deja el patch solo en 0.4.0 (`x-sdd-schema-patch`). Escalar a Neo.

**MEDIA-2 — Cambios de código en el árbol sin commit/ trazabilidad de tareas.** 84 archivos modificados + 14 sin seguimiento (migraciones PG 0055/SQLite 0059, PromptParameterEditor.tsx, prompt-parameters-view.ts, actas 1.12.0/0.4.0, pruebas) y `FotosSugerencias/` (fotos sueltas) sin commit; hay mezcla de gobernanza (logos.py, settings.json, bitácoras) con código. Recomendación: commits por bloque (1, 2, 4, 6, H, 0.4.0) antes de REVIEW; `FotosSugerencias/` fuera del repo o ignorada (peso/PII de fotos de operadores: verificar).

**BAJA-1 — `compile-contracts.sh` relajado (pregunta b): CORRECTO.** L2085: la condición pasó de "sin errores propios = die" a "sin errores propios Y sin `inherited` = die". Sigue fallando una enmienda sin ambos; la verificación `inherited ⊂ union ∪ e22` (L2087) se mantiene, así que `inherited` inexistentes siguen rechazados. Se agregó 0.4.0 a la lista de archivos (L158 y L2057). No debilita otras compuertas. Matiz: una enmienda con `inherited` no vacío pero sin cambios reales ya no se detecta (aceptable).

**BAJA-2 — `parseSent` (web) acepta `category` hasta 40 caracteres como texto y se pinta como texto React** (SuggestionsScreen L293-295, sin HTML): OK; sin enumeración cerrada del lado cliente (INFO si se quiere).

**BAJA-3 — Embeddings simulados con driver real** (`ai-composition.ts` L41, `embeddingLocal: true`): decisión funcional documentada en el comentario (solo el texto de la sugerencia llega al proveedor, INV-022-001); la calidad de agrupación por similitud queda degradada. Declarar en spec/handover.

**INFO-1 — Bloque H (T3412..T3414) CUMPLE.** `src/domain/ai/ai-prompt.ts`: bloque editable 20..2000, sin `<`/`>` ni controles, validado en escritura y lectura; sobre de seguridad FIJO `SYSTEM_PROMPT_SAFETY_ENVELOPE` SIEMPRE después (`composeSystemPrompt`); valor inválido en BD cae al defecto (`ai-parameters.ts` L73-74). `ownerSystemPrompt/vetSystemPrompt` solo se usan en `ai-assistant-use-cases.ts` L208 y `shared-assistant-use-cases.ts` L188; no aparecen en status, respuestas ni logs (grep). Auditoría registra la clave, no el valor (test t3412 L75-77). INV-022-011 CUMPLE por lectura y pruebas.

**INFO-2 — Token local (pregunta d): sin secretos.** `loadLocalAiAccessToken` (`ai-config.ts` L35-42): solo del entorno `ARGOS_AI_LOCAL_ACCESS_TOKEN`, ignorado con NODE_ENV=production, formato validado, devuelto aparte de AiConfig, vive solo en la clausura de `ai-composition.ts` L35; sin console/log del token (grep de diff: ningún log con token/secret/prompt; búsqueda de patrones de claves en el diff de src: 0). Ningún .env versionado. Riesgo residual: variable de entorno visible a procesos del mismo usuario; solo desarrollo.

**INFO-3 — Migraciones 0055 (PG) / 0059 (SQLite)** aditivas nullable `public_description`; paridad cubierta por t3417 persistence y schema-parity (verdes; PG omitido sin base real). Puntos 2, 4 y 6 (pestaña Asistente IA, panel Sugerencias, tarjeta SharedAssistant) cubiertos por t3279, t3313, t3385 verdes; verificación visual en navegador NO realizada por /oracle.

## Pendientes / no verificado
PostgreSQL real (22 omitidos); driver Vertex real (T3275 sin firma de Neo); no se ejecutó test:gate.

## Escalada a Neo (Nivel 2)
1. Firmar/ordenar enmienda aditiva de `category` en la respuesta de POST /api/suggestions (ALTA-1).
2. Ratificar o revertir la integración de publicDescription en el archivo 0.1.0 (MEDIA-1).
