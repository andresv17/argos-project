# Acta de /architect — 015 T2102, remediación de trazabilidad estricta (Caso B) — 2026-11-29

Solo lectura: no se editó script, código, test ni contrato; sin commit. Se verificó con una **copia del script en el scratchpad** (`.../scratchpad/vt.sh`), no con el original.
Estado de partida: `SDD_STRICT_EVIDENCE=1 bash scripts/verify-traceability.sh --feature 015` rc=1 con 9 IDs sin evidencia (7 `ERR-*15-*`, `NFR-015-006`, `SC-015-053`).

## 1. Los 7 ERR-* (defecto del script, no de la feature) — DICTAMEN: arreglo legítimo

Verificado:
- `scripts/verify-traceability.sh:150`: `const ERR_ID = /\bERR-[A-Z]+(?:-[A-Z0-9]+)+\b/g;` exige letras puras en el primer segmento. `ERR-ADM15-...` y `ERR-ENL15-...` no casan (el `15` rompe `[A-Z]+` seguido de `-`).
- El catálogo de 015 (`contracts/errors/error-catalog.json`, 0.2.0) declara exactamente esos 7 códigos; `catalogCodes` (línea 264) los mete en `candidates`, pero el escaneo de evidencia (`idsIn`, líneas 183, 361, 373-376) usa solo `ERR_ID`. Resultado: son **exigidos y a la vez invisibles** para el escaneo; ninguna etiqueta puede satisfacerlos. Es un defecto del script, confirmado.
- Es el mismo defecto latente ya conocido en 011 (comentario de línea 151) y 012; el parche `ERR_ID_015` de la línea 154 solo se aplicó a la rama spec→tasks (línea 415), no a la evidencia.

Prueba empírica (copia parcheada, 15 features, modos estricto y no estricto):
- rc idéntico en las 30 combinaciones (001..015 × strict 0/1). Cero regresiones de rc.
- 015 estricto: los 9 FAIL pasan a 2 (solo `NFR-015-006` y `SC-015-053`).
- Features 013, 014 y 001..009: salida idéntica (0 líneas de diferencia). 010, 011 y 012 mejoran de forma monótona (010: 49→50 trazados; 012: 202→211 trazados; ERR-ACE10-*, ERR-CAR12-*, ERR-CHP12-* dejan de figurar como «sin @implements»): el mismo defecto latente se corrige en gratuito.

Semántica del gate: **no se altera**. La compuerta sigue exigiendo `@implements` en `src/` y título `it/test`; solo deja de ser ciega a IDs de error cuyo prefijo lleva dígitos (esa ceguera nunca fue una decisión, es un bug de la expresión regular). No se relaja ninguna exigencia ni se excluye ningún ID. Es un cambio de infraestructura de gobernanza (`scripts/`), de la misma naturaleza que T2001.

Texto exacto de la corrección (línea 150):

```js
const ERR_ID = /\bERR-[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+\b/g;
```

(reemplaza `/\bERR-[A-Z]+(?:-[A-Z0-9]+)+\b/g`). Acompañar con actualización del comentario de la línea 151 (el patrón ya reconoce prefijos con dígitos; `ERR_ID_011/012/015` quedan redundantes pero inocuos, no tocarlos). Alternativa más conservadora, no recomendada porque deja la deuda latente en 010..012: añadir `...(FEAT15 ? (text.match(ERR_ID_015) ?? []) : [])` a `idsIn`.
Ejecutor: `/keymaker` (script de gobernanza, T2001 es precedente); validar con las 15 features como arriba y `t796/t801` (compuertas). Como toca la compuerta del Nivel 2 de gobernanza, conviene dejarlo asentado en el acta/log y que `/oracle` lo revalide en la corrida corta.

## 2. NFR-015-006 y SC-015-053 — sin evidencia en src/ (no implementables como código)

Hechos:
- `NFR-015-006` (spec.md:187): regla de proceso «local → dirigido → compuertas de etapa → e2e», cuyo cumplimiento está en `tasks.md`/CLAUDE.md §7. No hay código de producto que lo implemente.
- `SC-015-053` (spec.md:359): «`verify-traceability.sh --feature 015` y `compile-contracts.sh --feature 015` salen con rc=0 y el cierre ejecuta `test:gate` una sola vez». Es el resultado de la propia compuerta (circular si se exige como evidencia de sí misma) y de T2102.
- **La spec NO autoriza exclusión** de ninguno de los dos: ni la spec ni `claude/decisiones-neo-015-2026-11-29.md` los marcan como excluidos. `EXCLUDED_BY_DECISION` (script, línea 267) está vacío para 010..015 y su cabecera lo define como «decisión de producto o condición no disparada, con justificación escrita» (precedente: 007/008/009, todas decididas por Neo). Excluirlos, por tanto, **no es un arreglo técnico: es una decisión de Nivel 2 que cambia la semántica de la compuerta**.

Opciones:
- (A) `EXCLUDED_BY_DECISION` para 015 con ambos IDs y justificación escrita. Precedente claro, pero relaja la exigencia de 015 y debe firmarla Neo; además crea para los dos IDs una excepción que la spec no contempló.
- (B) Prueba de compuerta específica en `tests/integration/gates/` (patrón `t796`/`t801`/`t1621`: `spawnSync` del script real), con IDs en título de `it`:
  - `[NFR-015-006]`: verifica en `tasks.md` el orden documentado (cada bloque declara local → dirigido → compuertas de etapa → e2e, y que `test:gate` solo figura en T2102). Prueba documental de bajo costo.
  - `[SC-015-053]`: `compile-contracts.sh --feature 015` rc=0 (barato) y que T2102 contiene una sola ejecución de `test:gate`. **No** invocar `verify-traceability.sh --feature 015` estricto dentro de la prueba: recursivo (la compuerta dentro de `test:gate`, que a su vez la encadena) y haría la prueba dependiente de su propio resultado. Para el rc=0 de trazabilidad basta el encadenado del propio `test:gate` y el acta de `/oracle`.
  - Además se necesita `@implements NFR-015-006, SC-015-053` en `src/` (la compuerta lo exige): hay que anclarlo en un archivo de gobernanza ya existente de `src/`, o aceptar que el script admita esos dos IDs solo con evidencia en `tests/` (esto último cambia la semántica del gate: Nivel 2).

Recomendación del Architect: **(B)** para `NFR-015-006` y `SC-015-053`, porque preserva la exigencia y sigue el patrón existente de pruebas de compuerta; el único punto que requiere decisión de Neo es el requisito `@implements` en `src/` para IDs que no tienen código (ver «Decisión de Neo» abajo). Si Neo prefiere no añadir pruebas ni anclas artificiales, la salida limpia es (A), explícita y firmada.

**Requiere decisión de Neo (Nivel 2) — Validation Required**: elegir (A) exclusión firmada de `NFR-015-006` y `SC-015-053` para 015, o (B) prueba de compuerta + ancla `@implements` sin cambiar el script. Cualquier variante que haga que el script acepte «evidencia solo en tests/» para estos dos IDs, o que los excluya, cambia la semántica del gate y no puede decidirla ni `/keymaker` ni `/architect`.

## 3. STATE-SES15-001 — DICTAMEN: evidencia aceptable

- `spec.md:65` fija el modelo de estados del cliente como **normativo** y declara que sustituye a una máquina `STATE-SES15-001`; `contracts/README.md:34` documenta la justificación de la ausencia (comportamiento puramente de cliente, sin transición de servidor ni contrato).
- La evidencia: `src/presentation/web/session-core.ts:1` (`@implements ... STATE-SES15-001`), que es la implementación literal del modelo `LOADING/AUTHENTICATED/ANONYMOUS/UNVERIFIED` + `sessionGeneration`; y el `it` de `tests/unit/presentation/t2011-sesion-determinista-015.spec.ts:83` con `[STATE-SES15-001]` en el título (mutación con 401 ya no deja AUTHENTICATED). Es coherente con la spec. **Aceptada**; sin cambio. Observación menor (no bloqueante): un único `it` cubre el ID; si `/oracle` quisiera más peso, bastaría etiquetar también el `it` de `UNVERIFIED → retry()`; no lo exijo.

## 4. Desfases reportados por keymaker

a) **Títulos SC-015-047..052 con número equivocado.** Spec: 046 versión; 047 conteo bajo umbral (`null`/landing oculta; sobre umbral cifras a la baja); 048 un solo POST con `?src=`; 049 `src` inválido → `OTRAS`; 050 sin IP/agente/cookie; 051 `/admin` con visitas y QR `data:`; 052 tasa por IP → 429 sin sumar. Ejemplos de desfase verificados: `public-metrics-015.api.spec.ts:93` rotula `[SC-015-048]` una prueba de umbral/redondeo (es 047); `promo-visit-capture-015.spec.ts:37/52/93` rotula `[SC-015-050]` pruebas de «un POST» y «no repite POST» (es 048); `t2095-promo-ui-015.spec.ts:27` `[SC-015-047]` «copy es-CO» (no hay SC que lo ampare; es SC-015-047 solo en lo del bloque oculto). Veredicto: **defecto de rotulado de pruebas**, no de la spec. Corrección: `/keymaker` renumera títulos y líneas `Cubre`, sin tocar aserciones; no cambia código ni contrato; revalidar con `verify-traceability --feature 015` (los IDs siguen cubiertos mientras cada SC conserve al menos un `it` correcto: confirmar tras renumerar).

b) **Antirrebote EDGE-015-009: 250 ms (spec) vs 300 ms (código y test).** Hechos: `spec.md:97` dice «antirrebote de 250 ms»; `use-debounced-value.ts:9` `SEARCH_DEBOUNCE_MS = 300` existe desde 002 (commit `8da9bc1`) y lo fija además la prueba firmada `t1191` (`[SC-008-054] ... la espera es de 300 ms`); 015 no lo cambia (ni `plan.md`, ni `research.md`, ni las decisiones de Neo mencionan 250 ni 300). El test `t2032` solo **ratifica el valor vigente**. Dictamen: la spec **no admite 300 ms tal como está escrita**, pero tampoco hay decisión que sustituya a 008; el 250 es una cifra del Architect no ratificada contra el comportamiento heredado (error mío al redactar la spec; el valor correcto, por herencia, es 300). El test no es un defecto de implementación a corregir: cambiar a 250 rompería `t1191` (prueba firmada de 008) y alteraría también `PetsPage` (segundo consumidor).
Corrección recomendada: **errata de spec** (EDGE-015-009: «250 ms» → «300 ms, heredado de 008 `SC-008-054`, sin cambio»). La spec está `APPROVED` por Neo, así que la errata la **autoriza Neo**. Alternativa (cambiar el valor a 250 y actualizar t1191/t2032) es mayor alcance e implica relajar/modificar un oráculo firmado: no recomendada.

## Resumen de acciones y responsables

| # | Acción | Responsable | Requiere Neo |
|---|--------|-------------|--------------|
| 1 | `ERR_ID` → `/\bERR-[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+\b/g` (línea 150) + comentario | `/keymaker` (autorizado como remediación de T2102) | No (gobernanza técnica; sin cambio de semántica) |
| 2 | NFR-015-006 / SC-015-053: (A) exclusión firmada o (B) prueba de compuerta + ancla | Neo decide; luego `/keymaker` | **Sí** |
| 3 | STATE-SES15-001 | — (aceptado) | No |
| 4a | Renumerar títulos SC-015-047..052 | `/keymaker` | No |
| 4b | Errata EDGE-015-009: 250 → 300 ms | `/architect` redacta, Neo firma | **Sí** (spec `APPROVED`) |

Tras 1, 2 y 4a, la corrida estricta de 015 debe quedar en rc=0; después, revalidación corta de `/oracle` (CLAUDE.md §7.3, sin repetir `test:gate`).

FROM: Architect / Solutions Architect
TO: Morpheus (para trasladar a Neo)
STATUS: Validation Required
DETAILS: Punto 1 resuelto (regex legítimo, 30/30 combinaciones sin regresión de rc, 7 ERR cubiertos). Punto 3 aceptado. Punto 4a defecto de rotulado a corregir por keymaker. Puntos 2 (NFR-015-006/SC-015-053: exclusión o prueba de compuerta) y 4b (errata 250→300 ms en spec APPROVED) requieren decisión de Neo. Acta: claude/architect-015-T2102-trazabilidad-2026-11-29.md.
RECOMMENDED NEXT STEP: Morpheus aplica por /keymaker el punto 1 y 4a; escala a Neo (TO: Neo (Andrés Vallejo — Level 2)) la elección A/B del punto 2 y la firma de la errata del punto 4b; después /oracle revalida en corto con SDD_STRICT_EVIDENCE=1 bash scripts/verify-traceability.sh --feature 015.
