# Acta de /oracle — Feature 016, Bloque A completo (T2210..T2215), previo al cierre T2216

**Fecha**: 2026-11-30 · **Rol**: Oracle (auditoría forense en disco; solo lectura y compuertas) · GH #87 · HEAD 7016cb6 + árbol de trabajo sin commit.
**Veredicto**: **NO CUMPLE** (1 hallazgo MEDIA que rompe una compuerta de etapa 1; corrección de una línea). Sin ediciones, sin commit, sin `[x]`, sin `test:gate`.

## Compuertas de etapa 1
| Compuerta | Resultado |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `vitest run` dirigido (t2211, no-unstable-default-api-prop, components, t1506, t1550, t1554, t1617, t1911) | 8 archivos, 95/95 verdes |
| `bash scripts/verify-oracles.sh` | **FALLA**: 789 archivos, 1 oráculo débil: `tests/e2e/solicitudes-016/solicitudes-016.spec.ts:81` `expect(bruma.id).toBeTruthy()` |
| `bash scripts/verify-traceability.sh --feature 016` | CUMPLE (spec→tasks 115/115; pureza 0 violaciones) |
| e2e dirigido (3951/5951, chromium) `solicitudes-016.spec.ts` + `household-counter.spec.ts` | 26/26 verdes (24 de solicitudes a 320/1024/1280 + 2 de contador) |

## Fallos e2e declarados preexistentes: comparación HEAD 7016cb6 (worktree temporal, 3952/5952) vs árbol de trabajo (3951/5951)
Mismas 4 pruebas, mismo error, mismos 16 verdes / 4 fallidos / 14 no ejecutados (serial) en ambos lados. Worktree eliminado; sin procesos residuales en los puertos; sin pkill.
| Prueba | HEAD | Árbol 016 | Clasificación |
|---|---|---|---|
| wcag.spec.ts:77 (ficha, 6 módulos) | falla: axe `label-content-name-mismatch` (`.max-w-full`, 18 hallazgos) | idéntico | **PREEXISTENTE** |
| household.spec.ts:321 (ADMIN ve «Editar») | falla: botón «Editar» 0 elementos (esperado 1) | idéntico | **PREEXISTENTE** |
| biografia-008.spec.ts:88 (antes L86) | falla: espera `Editar` y expira | idéntico | **PREEXISTENTE** |
| roles-ayuda-008.spec.ts:100 (antes L98) | falla: espera pestaña `Compartir` y expira | idéntico | **PREEXISTENTE** |
Ninguno es regresión de 016. Los `beforeAll` de biografia/roles-ayuda (aceptar Tipi en `/solicitudes#tipi`) pasan en el árbol 016; los tests posteriores de esos serial (y wcag :93..:206) no se ejecutan en ninguno de los dos lados, así que su cobertura queda sin comprobar, no verde. Adicional: wcag.spec.ts:110 ejecutado aislado en 016 solo reporta `label-content-name-mismatch` (mismo criterio que el fallo de HEAD, también sobre `/solicitudes` con selector `.max-w-full`, probablemente el chip de usuario del shell); no hay otra regla axe nueva.

## Verificación en disco del diff
- `tests/e2e/visual/household-counter.spec.ts`, `household.spec.ts`, `wcag.spec.ts`, `biografia-008.spec.ts`, `roles-ayuda-008.spec.ts`: el diff solo migra `data-pending-invitations` -> `data-pending-requests` (con `toHaveCount(0)` cuando hay 0) y el clic de Aceptar/Rechazar a `/solicitudes#tipi`; no se debilitan aserciones ni se borran pruebas. Bien.
- `tests/e2e/solicitudes-016/solicitudes-016.spec.ts` (210 líneas): cubre los 4 grupos, ancla y foco, insignia, enlaces desde `/` y `/households`, INV-NOT16-001 (chip completo ausente, solo 4 últimos dígitos), 0 pendientes sin insignia, sin scroll horizontal, objetivos >= 44 px, a 3 anchos.
- Acta del Keymaker T2215 coincide con el disco: household-counter 2/2, solicitudes 24/24, 12/13 household, fallos 008 declarados.

## Hallazgos
- **H-A2-01 (MEDIA)**: `solicitudes-016.spec.ts:81` usa `toBeTruthy()` como aserción (oráculo débil); `verify-oracles.sh` FALLA. Corregir con una aserción fuerte (p. ej. `expect(typeof bruma.id).toBe('string')` + `expect(bruma.id.length).toBeGreaterThan(0)`, o un `toMatch` del formato de id). Cambia un test, no código de producción: revalidación corta de verify-oracles tras el arreglo (§7.3).
- **H-A2-02 (BAJA)**: `playwright.config.ts` modificado en el árbol con perfiles Firefox/Android/iOS (E2E_FIREFOX/E2E_MOBILE, marca «007 T1035»): cambio ajeno a 016, sin commit; confirmar con Neo/Morpheus si pertenece a este commit de cierre o se separa. No afecta a los e2e ejecutados (perfiles solo bajo variable).
- **H-A2-03 (BAJA)**: heredado H-A-01 (vestigio `lastLimitAction 'ACCEPT'` en HouseholdsPage); sin cambio.
- **H-A2-04 (INFO)**: cuatro fallos e2e preexistentes (tabla arriba) más el eje de deuda: «Editar»/«Compartir» ausentes en la ficha desde 014 y axe `label-content-name-mismatch` del chip de usuario. Recomendado registrarlos como deuda propia (fuera de 016) para que `test:gate` de cierre no los atribuya a 016; los tests serial posteriores a cada fallo quedan sin cobertura efectiva.
- **H-A2-05 (INFO)**: el tag de H-A-02 (e2e household/wcag a actualizar) queda resuelto por T2215; H-A-04 (recorrido visual 3 anchos) cubierto por el e2e a 320/1024/1280.

## Condición antes de T2216
Corregir H-A2-01 (Keymaker, una línea) y repetir `verify-oracles.sh`. Luego T2216 es de Neo (`[x]` reservado). El `test:gate` completo se corre una sola vez al cierre de la feature.
