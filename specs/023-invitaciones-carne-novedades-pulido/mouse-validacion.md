# Compuerta estructural SDD — Feature 023 (/mouse, T3503)

- **Fecha**: 2026-12-09
- **Alcance**: `spec.md`, `plan.md`, `tasks.md`, `data-model.md`, `contracts/README.md`, `contracts/openapi/*.yaml`, `contracts/errors/error-catalog.json`. Solo lectura. Sin tests, sin gates de suite, sin `[x]`, sin `APPROVED`/`LOCKED`, sin commit ni push.
- **Gates ejecutados**: `bash scripts/verify-traceability.sh --feature 023` → **CUMPLE** (128/128 IDs propios mapeados; "IDs trazados 9/138" es evidencia de código informativa). `bash scripts/verify-oracles.sh` → **CUMPLE** (1144 archivos, 0 oráculos débiles).
- **Veredicto**: **BLOCKED (Requires correction by Architect)**

## Resultados por criterio

| # | Criterio | Resultado |
|---|---|---|
| 1 | Trazabilidad 1:1 spec → tasks | PASS. 118 IDs definidos en `spec.md` (REQ, NFR, INV, EDGE, SC); los 118 aparecen en `tasks.md`. Huérfanos: 0. IDs citados en `tasks.md` no definidos en `spec.md`: 0. |
| 2 | Historias sin tarea / tareas sin historia | PASS (0 y 0). Bloques A..K y Fase 0 / Cierre presentes en `tasks.md` (líneas 48, 65, 78, 97, 112, 128, 149, 162, 172, 185, 195; Fase 0 en 37; Cierre en 203). 150 tareas, sin IDs duplicados, rango T3501..T3798. |
| 3 | Etiquetas `[GH:#N]` | PASS en bloques. Encabezados A..J con sus 10 issues (#169, #163, #164, #165, #160, #76, #141, #103, #112, #113). Bloque K sin número inventado: encabezado `[sin GH]` (`tasks.md:195`) y tareas T3730..T3734 con `[sin GH]` (líneas 197-201). Observación no bloqueante: Fase 0 (T3501..T3509, líneas 38-46) y Cierre (T3790..T3798, líneas 204-212) no llevan GH; `tasks.md:5` lo declara a propósito. |
| 4 | Contratos existen, DRAFT, README coherente | PARCIAL. Los 7 OpenAPI referenciados existen en `contracts/openapi/` con `x-sdd-status: DRAFT` y el catálogo `contracts/errors/error-catalog.json` tiene `status: DRAFT` (11 `ERR-*`, coincide con `contracts/README.md:13`). Las firmas referenciadas (T3512, T3532, T3572, T3622, T3652, T3692) existen como `[CONTRACT]`. **Falla la sintaxis cerrada**: ninguno de los 7 OpenAPI declara `additionalProperties` (ver D-1). |
| 5 | Plantilla igual que 022 | PARCIAL (ver D-3). `tasks.md` conserva las secciones de 022 (Reglas transversales, Mapa GH, Fase 0, bloques, Cierre). `spec.md` y `plan.md` no tienen todas las secciones de 022. |
| 6 | «Prueba local:» antes de test/gate; ninguna `[x]` | `[x]`: 0 (PASS). «Prueba local» presente en 150/150 tareas (PASS), pero el literal «Prueba local:» falta en 54 (ver D-2). |

## Defectos (para `/architect`)

**D-1 — ALTA (contratos, sintaxis cerrada).** Ninguno de los 7 contratos nuevos define objetos cerrados. `grep additionalProperties` devuelve 0 en:
- `specs/023-invitaciones-carne-novedades-pulido/contracts/openapi/admin-parameters-1.14.0.openapi.yaml`
- `.../admin-users-0.1.0.openapi.yaml`
- `.../ai-assistant-0.5.0.openapi.yaml`
- `.../auth-registration-0.1.0.openapi.yaml`
- `.../care-action-photo-0.1.0.openapi.yaml`
- `.../email-invitations-0.1.0.openapi.yaml`
- `.../emergency-finder-contact-0.1.0.openapi.yaml`

Las enmiendas de 022 (p. ej. `specs/022-integracion-llm-ia-pulido/contracts/openapi/ai-assistant-0.4.0.openapi.yaml`) sí los declaran. La regla de `/mouse` exige objetos cerrados. Corrección: añadir `additionalProperties: false` a los esquemas de entrada y respuesta; `/architect` lo hace en borrador DRAFT, sin firmar.

**D-2 — MEDIA/ALTA (literal de la regla 6).** 54 tareas usan «Prueba local previa:» en lugar de «Prueba local:». Varias son solo un puntero de dependencia y no describen una verificación local concreta, por ejemplo T3524 (`tasks.md:63`), T3734 (201), T3791 (205), T3792 (206). Otras sí tienen verificación real y solo cambian la etiqueta, por ejemplo T3501 (38) o T3622 (131). Líneas afectadas: 38, 40, 46, 51, 60-63, 68, 73, 75, 76, 81, 91-95, 100, 108-110, 124-126, 131, 133, 142-145, 147, 152, 157-160, 167, 169, 170, 175, 180-183, 191, 193, 200, 201, 205-207, 209, 210. Corrección: renombrar a «Prueba local:» y dar en cada tarea una verificación local concreta antes del gate. En T3524, T3734, T3791 y T3792 indicar qué se verifica en local antes de correr el gate. Además, T3502 (línea 39) y T3524 (63) nombran los gates antes de su «Prueba local»: aceptable si el gate es el propio trabajo de la tarea, pero conviene aclararlo.

**D-3 — MEDIA (plantilla frente a 022).**
- `spec.md` no tiene la sección «Alcance y no-alcance» que sí tiene 022 (`specs/022-integracion-llm-ia-pulido/spec.md:82`). El alcance vive en D23-01 (`spec.md:34`), pero no como sección.
- `plan.md` no tiene «Constitution Check» (022 `plan.md:13`) ni «Estrategia de pruebas» (022 `plan.md:57`). Hay «Compuertas» (`plan.md:29`) y no referencia a `.specify/memory/constitution.md`. La alineación constitucional queda sin verificar en el plan.
- Corrección: añadir ambas secciones con el mismo esquema que 022.

## Observaciones no bloqueantes
- Fase 0 y Cierre sin `[GH:#N]`: intencional según `tasks.md:5`.
- Conteos distintos entre script (128/128 y 9/138) y mi recuento (118 IDs de la spec): el script cuenta también IDs de catálogo. No es un defecto.
- Campo de cabecera `tasks.md:9` y Mapa GH correctos. Ningún `Dep:` apunta a un ID inexistente.

## Restricciones respetadas
- No modifiqué `spec.md`, `plan.md`, `tasks.md`, `data-model.md`, contratos, `src/**` ni `tests/**`.
- No ejecuté `npm run test:gate`. No marqué nada. No firmé nada.
- No toqué `logos.json` ni `logos.py`.

## Revalidación
Tras corregir D-1..D-3, `/mouse` hace una sola revalidación corta de los puntos afectados (CLAUDE.md §7.3). Sin nueva ronda por observaciones.

## Revalidación corta — D-1, D-2, D-3 (2026-12-09, CLAUDE.md §7.3)

- **Alcance**: solo D-1..D-3 y no-regresión de trazabilidad y etiquetas GH. Solo lectura; sin tests, sin `test:gate`, sin `[x]`, sin commit ni push. Los archivos se revisan en disco.
- **Gates**: `bash scripts/verify-traceability.sh --feature 023` → exit 0, CUMPLE (128/128; purity 0 violaciones). `bash scripts/verify-oracles.sh` → exit 0, CUMPLE (1144 archivos, 0 oráculos débiles).

| Defecto | Verificación en disco | Resultado |
|---|---|---|
| D-1 | Parseo YAML (Ruby `YAML.load_file`) de los 7 `contracts/openapi/*.yaml`: los 7 válidos. Objetos de esquema detectados (`type: object` o `properties`, incluidos los inline en flow style): 20, **20 con `additionalProperties: false`, 0 abiertos**. `grep` de `additionalProperties: false`: 20 líneas, una por objeto. Sin `additionalProperties` como esquema ni `true`. Quedan `type: [string, 'null']` (escalares, no objetos). | PASS. Nota: el informe previo decía 22 objetos; el recuento reproducible en disco da 20. No cambia el veredicto porque todos los objetos detectados están cerrados. Si `/architect` cuenta 22 con otro criterio, debe indicar cuáles son. |
| D-2 | `grep -c 'Prueba local previa:'` = 0. 150 líneas de tarea (`- [ ] T3501`…`T3798`, sin duplicados, rango completo). Las 150 llevan `Prueba local:` en la misma línea. `[x]` en líneas de tarea: 0. Sin `Dep:` solo T3501 (primera tarea `[HUM]`, sin predecesora; no verificable contra versión previa porque `specs/023…/` es untracked). Dependencias `Dep:` apuntan a IDs existentes. `[GH:#N]` en 132 tareas; las 18 restantes son Fase 0 (T3501..T3509) y Cierre (T3790..T3798), intencional según `tasks.md:5`; Bloque K con `[sin GH]` (T3730..T3734). Revisadas T3524, T3734, T3791, T3792, T3501 y T3622: verificación local concreta. | PASS |
| D-3 | `spec.md:57` «## Alcance y no-alcance». `plan.md:8` «## Constitution Check» y `plan.md:39` «## Estrategia de pruebas». | PASS |

- **No-regresión**: trazabilidad 1:1 y etiquetas GH de encabezados (A=#169, B=#163, C=#164, D=#165, E=#160, F=#76, G=#141, H=#103, I=#112, J=#113, K=`[sin GH]`) presentes y sin cambios visibles. No se revalidó en profundidad.
- **Observaciones no bloqueantes**: (1) recuento de objetos 20 vs 22 del informe previo, ver D-1; (2) T3501 sin `Dep:`, intencional por ser la primera tarea.

**Veredicto de revalidación: PASS** (D-1, D-2 y D-3 corregidos y verificados en disco). Sin nueva ronda de `/mouse` salvo cambio posterior de contrato o de estructura. No firma nada: `APPROVED`/`LOCKED` y `[x]` siguen siendo de Neo.
