# Acta /oracle T2473 — Revalidación corta, traza estricta Bloque J (Feature 017)

Fecha: 2026-12-01 · HEAD auditado: 65a0bec · Etapa 1 (CLAUDE.md §7), sin `test:gate`. Sin `[x]`, sin `APPROVED`, sin push.

## Veredicto: CUMPLE
0 CRIT, 0 ALTA, 0 MEDIA, 0 BAJA, 2 INFO. Cierra BAJA-2 del acta cd707af.

## Gates (rc reales)
| Gate | Resultado |
|---|---|
| `SDD_STRICT_EVIDENCE=1 verify-traceability.sh --feature 017` | rc=0 CUMPLE, 181/181, 2 EXCLUDED (NFR-017-001, SC-017-011, decisión de Neo), pureza 0 |
| `npx tsc --noEmit` | rc=0 |
| `verify-oracles.sh` | rc=0, 894 archivos, 0 débiles |
| `verify-ci-ready.sh` | rc=0, 4/4 LISTO PARA CI |
| vitest `tests/unit/presentation` | 164 archivos, 2087/2087 |
| traza `--feature 015` / `016` | rc=0 CUMPLE, 218/218 y 124/124; `git diff HEAD~1 HEAD -- scripts specs` vacío, el commit solo toca 6 comentarios de `src/` y 1 test e2e |

t2472 es e2e (no hay suite unitaria); sus cambios son solo títulos de `test(...)` (12 líneas), sin aserciones tocadas.

## Anclas @implements (diff 65a0bec, solo líneas de comentario JSDoc)
- `AccordionBlock`: +REQ-ADM17-011, EDGE-017-032. Real: panel siempre montado con `hidden` (borrador conservado) y `locked`/`aria-disabled`; es el componente de la sin-regresión de Parámetros. Verdadera.
- `CalendarDialog`: +SC-017-029 (calendario propio, Escape/fondo/Cerrar, foco). Verdadera.
- `SectionPurpose`: +SC-017-030 (descripción introductoria común). Verdadera.
- `RoutineHistoryBlock`: +EDGE-017-031; tiene «Reintentar» por grupo y manejo de error por rutina (línea 149). Verdadera.
- `AccountPage`: +REQ-PRF17-004/005/006, EDGE-017-030, SC-017-031; 3 grupos `ACCOUNT_TABS`, `LegalSection` retirada, pie `LegalFooter`. Verdadera.
- `use-url-tab-state`: +EDGE-017-030; normaliza `?tab=legal` fuera de lista con `replace`. Verdadera.
Ninguna ancla falsa; no se tocó código ejecutable.

## Etiquetas t2472 vs spec
SC-017-028 = Parámetros (spec l.260), SC-017-029 = calendario (l.261), EDGE-017-029 = Escape/fondo/Cerrar (l.253). Corregidas: calendario ->SC-029 (3 tests + fondo), Parámetros ->SC-028, teclado y fondo ->EDGE-029, axe 3 anchos ->SC-028/030..032. Coinciden con spec.md.

## INFO
- INFO-1: sigue `[EDGE-017-027]` en el test de celdas 44x48 por ancho; la spec define EDGE-027 como min/max deshabilitado (cubierto en t2462-date-calendar). Etiqueta secundaria, sin efecto en traza.
- INFO-2: BAJA-1 del acta cd707af (segmentos DateField) ya fue extendida por Neo (D-J1, iter 118); su medida e2e a 320 sigue sin ejecutar en esta etapa (el e2e se corre en T2476/gate).

FROM: Oracle
TO: Morpheus
STATUS: Validation Required
