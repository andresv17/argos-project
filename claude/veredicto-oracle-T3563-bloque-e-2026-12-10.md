# Veredicto /oracle T3563 — Bloque E (dcc8c2c + 71d0213) — 2026-12-10

Resultado: **FAIL** (1 MEDIA que exige cambio de código y revalidación corta). 0 CRIT, 0 ALTA, 1 MEDIA, 2 BAJA, 3 INFO.

## Gates de etapa 1
- `npx tsc --noEmit`: exit 0.
- `vitest` dirigido (147 archivos: los 15 specs tocados por dcc8c2c + todo spec de tests/unit que referencia SceneBlock, AppShell, PasswordStrengthMeter, SuggestionsScreen, PetForm, SolicitudesPage, pet-sections, HouseholdsPage, PetDashboard, ShareLinks, PetsPage, AboutRoute, App; maxForks 2): 146 pasan, **1 falla** (ver M-1). t3561 y t875 verdes.
- `bash scripts/verify-oracles.sh`: CUMPLE (0 oráculos débiles).
- `bash scripts/verify-traceability.sh --feature 023`: CUMPLE.
- Actas previas del bloque en `claude/`: informe-sati-T3562 y veredicto-oracle-T3618-* existen. e2e no ejecutadas.

## Hallazgos
### M-1 (MEDIA) — T3555 introduce hex de marca sueltos en SceneBlock.tsx y rompe `t2618-base-global-019`
`src/presentation/web/components/SceneBlock.tsx:81-88` (SVG de `SceneEmptyState`) usa `#1F3D36` y `#C4552D` literales. `tests/unit/presentation/t2618-base-global-019.spec.ts:64-67` (REQ-VIS19-002, «sin hex sueltos en las pantallas», regex `#(121623|1F3D36|F4EFE8|C5F35A|D97757)`) falla con `["src/presentation/web/components/SceneBlock.tsx"]`. Es una regresión del commit dcc8c2c (no existía antes); el 71d0213 no la corrige. t3561 no la cubre, y la corrida de keymaker («33 specs verdes») no incluyó t2618. Rompería `npm run test:gate` y el CI del PR. Corrección sugerida (keymaker, solo src): usar clases Tailwind del token (`fill-forest`, `stroke-forest`, `fill-terracota`) en el SVG en vez de atributos hex (`#F6F1E4` no está en la regex, puede quedarse o pasar a token). Revalidación corta: `vitest run t2618 t3561 t875` + tsc.

### B-1 (BAJA) — Riesgo 404 en caliente (punto 3 de la orden): riesgo aceptable, no bloquea
`AppShell.tsx` (efecto de `suggestionsState`, solo corre mientras `unknown`): con el layout compartido, si el interruptor se apaga con la sesión viva, el enlace «Deja tu sugerencia» queda visible hasta recargar. Mitigación real: `/sugerencias` hace su propia lectura de `config` y con 404 navega a `/` (`SuggestionsScreen` `onDisabled`), de modo que la vista nunca se pinta con la función apagada (EDGE-023-013 se cumple; REQ-SUG23-005 sigue a cargo de T3730). Impacto: un clic a un enlace que redirige; no hay fuga de datos ni error visible. Antes del bloque el efecto reintentaba en cada ruta (remonte), por eso es un cambio de comportamiento consciente y documentado. Severidad BAJA; sin ronda adicional. Opcional para T3730.

### B-2 (BAJA) — Spec e2e/text: heading y pestaña comparten el nombre «Compartir con veterinario»
`getByText('Compartir con veterinario')` con `toHaveCount(0)` es correcto; pero si algún e2e usara `getByText(...)` sin conteo en visible, el modo estricto de Playwright vería pestaña y título. Los 7 archivos actuales no lo hacen. Sin acción; no ejecutadas.

### INFO
- I-1 Verificación por tarea: T3552 (PortalHero con h1, burbuja «Bandeja», descripción por estado, enlace «Ver mis mascotas» solo en estado vacío; REQ-UXP23-001 OK). T3553 (PetForm en secciones con aria-labelledby; REQ-002 OK, hallazgos B-3/B-4 de sati son BAJA ya asumidos). T3554 cerrada por referencia sin diff en código (OK, aprobada por Neo). T3555 OK salvo M-1. T3556 etiqueta unificada en `pet-sections.ts`, `HouseholdsPage`, `PetDashboard`, `ShareLinks`, `PetsPage` con `max-w-full` (REQ-005 OK). T3557 medidor: vacío no muestra barra ni lista, solo pendientes; región viva siempre montada (REQ-006 OK). T3558 tarjeta no se pinta con `consent.granted` (REQ-007 OK; coincide con `ConsentBlock` que devuelve null si granted, línea 111). T3560 sin diff de código; test t3561 protege `AI_CHECKBOX_LABEL.startsWith('Acepto activar')`, `<RequiredLegend />` y la leyenda de `*` (REQ-009 OK). T3561 suites nuevas presentes.
- I-2 M-1 de sati corregido: `role="img"` y `aria-label` ahora en el `<svg>`; `<ellipse aria-hidden="true">` decorativa; el `<p>` con título y cuerpo vuelve a ser legible por lectores; t3561:80 (`role="img"`, `aria-hidden="true"`) sigue cumpliéndose. El único problema del archivo es M-1 (hex).
- I-3 T3559 cumple el diagnóstico T3550: `PortalLayout` (App.tsx) es el layout único de `AppShell` para `/acerca-de` y el portal (solo con sesión AUTHENTICATED, sin cambio de clave pendiente y ruta en `PORTAL_PATHS`); estado `unknown/enabled/disabled`; solo `SuggestionsApiError` con `SUGGESTIONS_DISABLED_CODE` (404 uniforme) apaga; otros fallos conservan `unknown` y reintentan al navegar; sin caché ni temporizadores (caché queda para T3730).
- I-4 Ediciones e2e (7 archivos: enlace-veterinario, ficha-qr-015, pulido-017 bloque-b, t2365, t2472, ficha-tipi-consulta-014, roles-ayuda-008): solo sustituyen «Compartir»/«Compartir con mi veterinario» por «Compartir con veterinario»; coherentes con la UI nueva. Clasificación: cambio de texto, no ejecutadas, sin ronda adicional.

## Revalidación exigida
Solo por M-1: tras el arreglo de keymaker, correr `vitest run` de t2618, t3561, t875 y `npx tsc --noEmit`. B-1, B-2 e INFO no exigen ronda.
