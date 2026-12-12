# Veredicto /oracle T3734 — Bloque K caché de «Deja tu sugerencia» (c01a269, 2858b0b, 62dcfbc, d0bf1fd)
Fecha: 2026-12-11 · Rama 023-invitaciones-carne-novedades · HEAD 9026963 · **PASS CON CONDICIONES** (0 CRIT, 0 ALTA, 0 MEDIA, 2 BAJA, 4 INFO)

## Gates de etapa 1 (CLAUDE.md §7.1)
- `npx tsc --noEmit`: 0 errores.
- vitest dirigido (t3733, t3315 x2, t3470, t3022, t3561): 6 archivos, 91 pruebas verdes.
- `verify-oracles.sh`: 1250 archivos, 0 débiles, CUMPLE. `verify-traceability.sh --feature 023`: CUMPLE. Pureza: 0 violaciones.
- No se ejecutó `ui-invitation-logs.security` (preexistente) ni `test:gate`.

## Verificaciones pedidas
1. **INV-023-008: CUMPLE.** grep sobre suggestions-cache.ts, SuggestionsScreen.tsx, suggestions-api.ts y SuggestionsPage.tsx: las únicas coincidencias de localStorage/sessionStorage/IndexedDB/Cache API/cookies están en comentarios. La prueba estática de T3733 quita comentarios y exige ausencia en los cuatro archivos (es real, no decorativa); además comprueba que la pantalla usa `sessionCache` y que el módulo no nombra `text` (borrador fuera). Solo memoria del módulo (`createSwrCache`).
2. **Aislamiento y época: CUMPLE.** Clave `len:userId+recurso`; prueba cruzada u1/u2 y `discard(u2)` no toca u1; `bindSessionToCache` con `identityEpoch` vacía todo y la respuesta en vuelo posterior no se pinta ni se guarda (`swrRead` compara `cache.epoch()`). Misma garantía tras mutación (`invalidate` sube la época; prueba con `mine` en vuelo).
3. **Fallo del refresco: CUMPLE.** `loadSuggestionsScreen` devuelve el error sin lanzar ni tocar lo guardado; en la pantalla `LOAD_ERROR` solo si `!painted.current`; fallo de mine/roadmap/consent es complementario (no tumba config). Prueba de módulo cubre la lógica; el cableado del componente (ref `painted`) se verificó por lectura (ver H-ORC-K-02).
4. **EDGE-023-013 (H-ORC-K-01): BAJA, no MEDIA.** Con algo guardado y el interruptor apagado a mitad de sesión, la pantalla pinta lo guardado hasta que llega el primer 404 (un viaje de red); entonces `discardSuggestionsCache` + `onDisabled` redirigen a Mascotas y la caché queda vacía. Estado final correcto, solo se ve el contenido propio del usuario ya mostrado antes, y requiere apagado en caliente y entrar por URL/atrás (con la función apagada la entrada de la barra no existe, AppShell la da por `disabled`). En una carga en frío con la función apagada no hay nada guardado, por lo que no se pinta nada. No hay fuga de datos ni de otra cuenta. Corrección mínima si Neo la exige: que `AppShell` (estado `suggestionsState === 'disabled'`) llame a `discardSuggestionsCache` al detectar el 404, y/o que la pantalla no pinte desde la caché cuando ese estado sea `disabled`. Sí toca AppShell (pages/AppShell.tsx, el efecto de la línea ~324). Costo/beneficio: consultar el interruptor ANTES de pintar anula REQ-SUG23-001 (pintado instantáneo), por eso se recomienda solo la limpieza desde AppShell. No bloquea.
5. **`invalidate(userId)` borra también lo de Mascotas del usuario (H-ORC-K-03): INFO, aceptable.** Efecto: tras enviar/aceptar/borrar, la próxima visita a Mascotas relee sin pintar lo guardado una vez (más la época global sube, pero solo afecta a lecturas en vuelo y el usuario está en Sugerencias). Es el contrato de `invalidate` de swr-cache (T3022), correcto por seguridad; una mutación de sugerencias es poco frecuente. Mejora opcional futura: `evict` por los cuatro recursos de Sugerencias (no sube época, así que habría que cuidar la lectura en vuelo).
6. **ui-invitation-logs.security: preexistentes, ajenos al bloque.** Los 4 commits tocan solo research.md, SuggestionsScreen.tsx, suggestions-cache.ts y t3733; `pet-card-render.ts` (Bloque H) no aparece en el diff del bloque (último cambio 8641e46). No se corrió.
7. **Integridad de Neo: CUMPLE (sin CRIT).** `git status`: siguen modificados FinderContactsPanel.tsx (+23), finder-contact-texts.ts, notification-routes.ts, t3656-contacto-lector-ui-023.spec.ts y .claude/settings.json (36 inserciones, 17 borrados). `git stash list`: 4 entradas, todas anteriores (8 dic, 5 dic, 20 y 18 nov, ramas 022/021/006); ninguna nueva de este bloque.
8. **Contratos y versión: CUMPLE.** `git diff c01a269^..HEAD` sobre contratos de 023, src/generated, package.json y content/ (privacy-content.ts): vacío; package.json sigue en 1.3.0 (sin bump 1.4.0).

## Hallazgos por severidad
- CRIT/ALTA/MEDIA: ninguno.
- BAJA H-ORC-K-01: flash de lo guardado antes del 404 de función apagada (ver 4). Decisión de Neo si se endurece vía AppShell.
- BAJA H-ORC-K-02: T3733 prueba el módulo (`loadSuggestionsScreen`, `refreshMine`, snapshot) pero no monta `SuggestionsScreen`: el cableado (`initial`, `painted` ref, `LOAD_ERROR` solo sin nada pintado, `handleDisabled` con descarte) lo cubre tsc y lectura, no una prueba de componente. Riesgo bajo; la prueba local de T3732/T3790 (cambiar de pestaña, cortar red, apagar interruptor) lo cubre.
- INFO H-ORC-K-03: `invalidate` también limpia Mascotas (ver 5).
- INFO H-ORC-K-04: tras borrar, `deleteMine` relee con `api.mine()` directo (no por la caché), así que esa lista fresca no se guarda hasta la siguiente visita; inocuo.
- INFO H-ORC-K-05: la prueba estática no incluye swr-cache.ts (cubierto por t3022, preexistente) y su limpieza de comentarios es por regex (aceptable).
- INFO H-ORC-K-06: AppShell mantiene su propia lectura de `config` (duplicación aceptada y documentada en T3730).

Sin push, sin [x]. T3734 queda en REVIEW; Neo marca [x] tras su prueba local.
