# Decision de trazabilidad estricta 017 (T2393) — /architect, 2026-12-01

**Situacion:** `SDD_STRICT_EVIDENCE=1 bash scripts/verify-traceability.sh --feature 017` = 156/158; FAIL solo `NFR-017-001` (spec.md:211, gates por etapa) y `SC-017-011` (spec.md:239, cierre estricto). Ambos son requisitos de proceso: describen como se ejecutan las compuertas, no un comportamiento de runtime. Sus titulos de test existen; falta `@implements` en `src/`.

## Hallazgos verificados en disco
- El script solo cuenta `@implements` bajo `src/` (verify-traceability.sh:381-392, `walk('src')`, excluye `src/generated/`). Un ancla en `scripts/verify-ci-ready.sh` NO satisface la regla; la opcion B exigiria un modulo TS en `src/` sin funcion real.
- **Ya existe precedente de Nivel 2 y mecanismo**: `EXCLUDED_BY_DECISION` (verify-traceability.sh:~314-328), por feature y por ID explicito: 015 (`NFR-015-006`, `SC-015-053`, decision de Neo adenda DECISION 1 = A) y 016 (`NFR-016-003`, `SC-016-025`, T2288). Imprime `EXCLUDED <id> <motivo>` en cada corrida (visible, no silencioso).
- No existe en el script un marcador generico "[GOV]" por ID; la opcion A literal (exencion por marca en spec) seria un mecanismo nuevo y mas amplio que el precedente: abre la puerta a esconder IDs de producto con solo etiquetarlos.

## Recomendacion: A acotada (mecanismo del precedente), no A generica ni B
Anadir 017 a la lista `EXCLUDED_BY_DECISION` con exactamente los dos IDs, igual que 015/016. Razones:
1. Cambio de herramienta, no de contrato; mismo patron ya aprobado dos veces por Neo.
2. Lista explicita de 2 IDs, acotada a `feature === '017'`: no puede ocultar IDs de producto (los 156 restantes siguen bloqueantes) ni exime a otros IDs futuros sin editar el script.
3. 001..016 no cambian: la rama es `feature === '017'`; para el resto el ternario sigue evaluando igual y `: []` se conserva como ultimo caso. 015/016 intactas.
4. B es artificial (codigo sin funcion solo para el gate) y contradice AD de no inventar runtime para requisitos de proceso.
5. Evidencia alternativa real de los dos IDs: T2301/T2304/T2356/T2366/T2375/T2386/T2393 ejecutan los gates y `verify-ci-ready.sh` 4/4; titulos de test existentes.

## Cambio exacto para keymaker (no ejecutado)
Archivo `scripts/verify-traceability.sh`, linea 328: reemplazar `            : [],` por
```
            : feature === '017'
              ? [
                  // T2393 (Neo, Nivel 2, <fecha de la decision>): NFR-017-001 y SC-017-011 son requisitos de proceso/gobernanza
                  // (gates por etapa y cierre estricto; sin artefacto de runtime en src/). Mismo precedente que 015/016. Acotado a --feature 017 y a estos dos IDs.
                  ['NFR-017-001', 'EXCLUIDO por decision de Neo (Nivel 2, T2393): requisito de proceso/gobernanza, sin codigo en src/.'],
                  ['SC-017-011', 'EXCLUIDO por decision de Neo (Nivel 2, T2393): criterio de proceso/gobernanza, sin codigo en src/.'],
                ]
              : [],
```
Tambien actualizar el comentario de cabecera de la linea 42 (nota de exclusiones 017). Opcional en spec.md: nota bajo NFR-017-001/SC-017-011 «excluido de evidencia de src/ por decision de Neo (T2393), precedente 015/016» (texto, sin cambiar contrato). No se edito spec ni script en esta tarea.
Verificacion esperada: `SDD_STRICT_EVIDENCE=1 ... --feature 017` rc=0 con 2 lineas EXCLUDED; `--feature 015` y `016` con salida identica a la previa; `bash scripts/verify-oracles.sh`, `tsc`.

## Nivel 2: SI
Toda exclusion previa se registro como decision de Neo (Nivel 2) y debilita una compuerta de cierre; debe constar autorizacion de Neo (fecha y texto) antes de que keymaker edite. Opcion C (escalar) = pedir esa unica confirmacion; recomendada como paso previo a A.
