# Acta /oracle T2473 — Cierre del Bloque J (Feature 017, rama 017-pulido-post-pruebas-reales)

Fecha: 2026-12-01 · HEAD auditado: cd707af · Etapa 1 (CLAUDE.md §7), sin `test:gate` (es T2476). No se marca `[x]` ni `APPROVED`; sin `git push`.

## Veredicto: CUMPLE CON ESCALADA
0 CRIT, 0 ALTA, 0 MEDIA, 2 BAJA, 3 INFO. La escalada a Neo es informativa (BAJA-1) y no bloquea T2474.

## Gates (rc reales)
| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | rc=0 |
| `bash scripts/verify-oracles.sh` | rc=0; 894 archivos, 0 oráculos débiles |
| `bash scripts/verify-traceability.sh --feature 017` | rc=0 CUMPLE; pureza 0 violaciones |
| vitest `tests/unit/presentation` | 164 archivos, 2087/2087 |
| vitest t1407, t2321, t2322, t1831, t1269-009, t2371 (incluye t2464) | 6 archivos, 292/292 |
| e2e dirigidos (t2472, t1269, t1305, fecha-segmentos-007, t1270, modo-cuidador-014) con puertos 3993/5993, `ARGOS_PUBLIC_BASE_URL=https://argos.example.test`, sin `PHONE_HMAC_KEY` | 72/72 (5.7 min) |

`git diff f812148..HEAD` sobre `src/generated`, `package.json`, `.specify`, contratos 001: vacío (no se tocaron). `react-dom` ya era dependencia (18.3.1).

## Verificaciones pedidas
(a) **D-J1 / D-J2: cumple.** `DateField` abre `CalendarDialog` (portal modal, `aria-modal`, resto de la página `inert`, foco atrapado). `handlePick` hace `commit` y `close()` en el mismo evento; `useIsomorphicLayoutEffect` devuelve el foco al botón en el mismo commit del desmontaje. `Escape` (con `stopPropagation`), «Cerrar» y clic en el fondo cierran sin cambiar el valor; el fondo usa `preventDefault` en mousedown (7f44c24) para que el foco no caiga a `body`. Celdas: `h-12 w-11 min-[360px]:w-12`; medidas e2e (`claude/evidencia-t2472/medidas-j.json`): 44×48 a 320, 48×48 a 1024/1280, sin scroll horizontal. Solo un calendario a la vez (`activeCalendarClose`). `grep` en `src/`: ningún `showPicker` ni `<input type="date">` real (las ocurrencias `type="date"` son props de `TextField` que delegan en `DateField`, y comentarios). `openNativePicker`/`closeNativePicker` eliminados.
(b) **SC-017-028..032 y EDGE-017-027..032: cubiertos.** SC-028 (t2461 + e2e Parámetros), SC-029 (t2462 x2 + e2e calendario 3 anchos + axe), SC-030 (t2463 + e2e), SC-031 (t2371/t2464 + t2374 + e2e), SC-032 (t2465 + e2e). EDGE-027 (min/max, t2462-date-calendar), 028 (apertura en hoy/valor), 029 (Escape/fondo/uno solo), 030 (`?tab=legal` replace, t2371 + t2374 + e2e), 031 (t2465: vacío, cargando, fallo con Reintentar), 032 (ver INFO-2). Anclas `@implements` presentes en `src/`; traza CUMPLE.
(c) **Parámetros: cumple.** `h2#parameters-heading` «Parámetros»; tres `section` hermanas (`AdminCard` con `h3`: «Parámetros de la plataforma», «Límites de escenas», «Texto base de la escena»), ninguna ancestro de otra (e2e lo mide con `closest`/`contains`); un solo h3 «Texto base»; acordeones plegados con `aria-expanded`/`aria-controls`/panel `hidden` (siempre montado: conserva borrador).
(d) **Mi perfil: cumple.** `ACCOUNT_TABS` = datos/seguridad/preferencias; `LegalSection` y `legal-title` retirados; Términos/Privacidad siguen en el pie (`LegalFooter`) y «Acerca de» en la barra (AppShell). `?tab=legal`, `?tab=legal&x=1`, mayúsculas y repetidos normalizan con `replace` a Datos; `?tab=legal#notificaciones` abre Preferencias y conserva el hash (t2371 y t2374 reales).
(e) **Modo cuidador de la ficha: cumple.** `CarePanel` en `CareBlock`: finalidad (con notas de hora y avisos) → «Pendientes de hoy» → «Historial de rutinas» (`RoutineHistoryBlock`, solo lectura, `sr-only` en vez de `h4` de nombre con una sola mascota) → gestión solo con `canManageRoutines`. La rama `!access.canViewRoutines` se conserva; el historial se pinta para todo rol con acceso (VIEW_ONLY y BASIC_LOG incluidos) y el permiso lo sigue decidiendo el servidor por lectura; sin llamadas nuevas (`listRoutines`/`listLog`). El `h4` de `CarePanel:138` es el de hora del grupo, anterior al bloque.
(f) **b45a758: cumple.** Diff solo de clases Tailwind (`min-w-0`, `max-w-full`, `[overflow-wrap:anywhere]`, `grid-cols-[minmax(0,1fr)]`, `break-words`) en 9 archivos; sin cambio de copy, lógica ni acceso. 6661338 solo cambia anchos/padding de segmentos y botón de `DateField`; be42615 una clase (`text-cream`, paleta 010).
(g) **Pruebas reescritas: no se debilitan.** t1033: se retiran solo las pruebas de `openNativePicker` (función eliminada por D-J2) y se sustituyen por aserciones equivalentes o más fuertes (sin `type="date"`, `aria-haspopup="dialog"`, 3 inputs, sin `-picker`, regex de `handlePick` y `onClick setOpen`). t530: mismo orden de foco, más prueba nueva de que no hay `role="dialog"` cerrado. t2341: de «≤1 dueño» a «0 archivos» (más estricto). t2371/t1831/t2374: 4→3 pestañas con las mismas aserciones y casos nuevos de `?tab=legal`; el acceso legal se verifica en pie/AppShell. fecha-segmentos-007, t2347, t2341-e2e: el helper `elegirFecha` pulsa el calendario real en lugar de inyectar `change` (más fiel), y verifican foco, valor y cierre. t1270: cuenta ajena exclusiva (`foreignReset`), misma aserción de reinicio. modo-cuidador-014: sustituye el select «Mascota» por el grupo de casillas del Bloque H (checked/uncheck equivalente) y añade `exact: true`; los casos VIEW_ONLY/BASIC_LOG/READER/Tipi vacío intactos. `presentation-architecture.spec` amplía la lista permitida con `react-dom` (mismo paquete ya instalado; INFO-3).

## Hallazgos
- **BAJA-1 (escalar a Neo, informativa)**: 6661338 reduce los segmentos de `DateField` a `w-10`/`w-10`/`w-12` encogibles (40/40/48 px nominales) para caber a 320 px. D-J1 de Neo aprobó 44×48 solo para las celdas del calendario, no para los segmentos del campo; no hay medida e2e de su ancho real a 320. Alto 48 px y WCAG 2.5.8 (24 px) se cumplen. Pedir a Neo que extienda D-J1 a los segmentos, o que keymaker mida y ajuste. No bloquea.
- **BAJA-2**: etiquetas de trazabilidad de `t2472` desfasadas respecto de la spec: «calendario» se etiqueta SC-017-028 y Parámetros SC-017-029 (la spec dice lo contrario); EDGE-017-027 se asigna a celdas 44×48 y EDGE-017-028 a teclado/Escape (spec: min-max y apertura en hoy). La traza pasa por presencia de IDs, no por semántica. Corregir nombres al aire libre; sin impacto funcional.
- **INFO-1**: `playwright.config.ts` modificado sin commit (proyectos Firefox/móvil opcionales por variable de entorno), ajeno a J; no se evalúa ni se commitea aquí.
- **INFO-2**: EDGE-017-032 tiene prueba unitaria del `locked`/`aria-disabled` y la garantía estructural (panel siempre montado con `hidden`, borrador conservado); falta una prueba e2e explícita de borrador+error de guardado. Aceptable en etapa 1.
- **INFO-3**: relajar la lista de la prueba de arquitectura con `react-dom` es coherente (portal) y no añade paquete.

## Pendientes ajenos al acta
T2474 (cierre), T2475 (Neo autoriza `test:gate`), T2476 (única corrida de `test:gate`, `SDD_STRICT_EVIDENCE=1`), T2477 ya resuelta por Neo (D-J1/D-J2). `/link` no aplica: el diff no toca `public/` ni build.

FROM: Oracle
TO: Morpheus
STATUS: Validation Required
