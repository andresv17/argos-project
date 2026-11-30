# Acta /oracle — Revalidación corta T2102 (feature 015), 2026-11-29

Base: HEAD 947fad8 más cambios sin commit de la remediación (commit bloqueado por .git/index.lock, no tocado). Alcance: CLAUDE.md §7.3 (revalidación corta, sin test:gate). Neo: DECISIÓN 1 = A, DECISIÓN 2 = 300 ms.

## Gates de etapa 1

| # | Gate | rc | Resultado |
|---|------|----|-----------|
| 1 | SDD_STRICT_EVIDENCE=1 verify-traceability --feature 015 | 0 | CUMPLE, 218/218; 2 excluidos por decisión de Neo (NFR-015-006, SC-015-053); spec→tasks 189/189; pureza 0 violaciones |
| 2 | verify-traceability --feature 015 (no estricto) | 0 | CUMPLE, 218/218 |
| 3 | npx tsc --noEmit | 0 | sin errores |
| 4 | vitest dirigido (13 patrones) | 0 | 18 archivos pasan, 1 skipped; 250 tests pasan, 2 skipped; 0 fallos |
| 5 | verify-oracles.sh | 0 | 787 archivos, 0 oráculos débiles, CUMPLE |
| 6 | verify-ci-ready.sh | 1 | solo falla (iii), ver abajo |

Nota: los avisos stderr de `useLayoutEffect` (SSR) en promo-visit-capture-015 son ruido de renderToString preexistente, no fallo.

## verify-ci-ready por partes
- (i) SAST Semgrep de src/: PASA (sin hallazgos).
- (ii) tests/ sin lecturas de claude/ ni de archivos sin seguimiento: PASA.
- (iii) sin archivos rastreados modificados fuera de commit: FALLA, esperado. Lista los archivos modificados sin commit (src/ y tests/ de la remediación). Es consecuencia del index.lock, no un defecto de código; se resuelve al commitear.
- (iv) tests Vitest sin dependencia no protegida de Playwright: PASA.

## Diff de tests/ contra HEAD (38 archivos, +118/-97)
- No encontré aserciones relajadas. Las líneas eliminadas son renumeraciones de rótulos/IDs y reescrituras equivalentes o más estrictas.
- tests/unit/admin-person-id-015.spec.ts (TRI-F-17): más estricto. Antes: `generatePersonId(randomBytes?)` con valor por defecto y aserción `toMatch(/randomBytes|getRandomValues/)`. Ahora: entropía inyectada obligatoria (puerto `nextEntropyBytes`), se conservan las aserciones de 18 bytes pedidos y de `'_'x24`/`'A'x24`, la prueba con CSPRNG real usa `CryptoOneTimeTokenEntropyAdapter`, y se añaden `toMatch(/nextEntropyBytes/)` y `not.toMatch(/from 'node:crypto'|randomBytes\(/)` además de `not.toMatch(/Math\.random/)`.
- Observación INFO (no bloquea): en el test de ui-invitation-logs/api de fetch (lista blanca de módulos con fetch/XMLHttpRequest) se amplió la lista permitida con App.tsx, promo-visit.ts y use-public-stats.ts (archivos del Bloque G). Es una ampliación de una lista blanca, no relajación de una aserción de comportamiento; queda para ojo de Neo.
- Se añadieron casos (INV-ENL15-007 y EDGE-015-024, ui-invitation-logs.security +14 líneas). Sin `.skip`, `.only` ni `.todo` nuevos.

## Pureza de entropía
- src/domain/admin/person-id.ts: sin import de node:crypto ni randomBytes (única mención es un comentario que dice que el dominio no toca node:crypto). Recibe la entropía inyectada.
- src/infrastructure/http/admin-governance-stepup-store.ts: sin node:crypto ni randomBytes (grep sin coincidencias).
- verify-traceability confirma "Violaciones de pureza: 0".

## Veredicto T2102: CUMPLE
Los gates 1 a 5 pasan con rc=0. Las partes (i), (ii) y (iv) de verify-ci-ready pasan; (iii) falla únicamente por cambios sin commit pendientes del index.lock. Sin reservas de código. No se marcó [x] (potestad de Neo).

FROM: Oracle (/oracle, subagente)
TO: Morpheus
STATUS: Validation Required
DETAILS: T2102 CUMPLE. Gates 1-5 con rc=0 (218/218 estricto y no estricto, tsc, vitest dirigido 250 pass/2 skip, oracles 0 débiles). verify-ci-ready: (i), (ii), (iv) PASA; (iii) FALLA por archivos sin commit (lock), esperado. Tests sin relajaciones; TRI-F-17 más estricto; person-id.ts y admin-governance-stepup-store.ts sin node:crypto/randomBytes. Evidencia en claude/oracle-015-T2102-revalidacion-2026-11-29.md.
RECOMMENDED NEXT STEP: Neo retira el .git/index.lock y commitea la remediación; luego re-ejecutar solo verify-ci-ready.sh (debe quedar 4/4) y Neo firma T2102 [x].
