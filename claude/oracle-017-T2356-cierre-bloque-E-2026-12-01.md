# Oracle 017 — T2356 [GOV] Cierre del Bloque E (HEAD f2ce6bb) — 2026-12-01

Veredicto: **CUMPLE** (0 CRIT/ALTA/MEDIA; 2 BAJA, 2 INFO). Una sola ronda.

## Gates (una vez; sin test:gate)
- `npx tsc --noEmit`: 0 errores.
- vitest dirigido (8 archivos): 138/138 verdes (t2351-cola 30, t2351-lightbox-adopcion 21, t2352-superficies 14, t2355-archivos-cableado 3, t1033 25, t2341 17, t732-t733 10, t611 18).
- `verify-oracles.sh`: 870 archivos, 0 debiles, CUMPLE.
- `verify-traceability.sh --feature 017`: 82/135 IDs, pureza 0, CUMPLE.
- e2e no reejecutados (keymaker: t2355 36/36, medios-csp-wcag 4/4, t2347 12/12).

## Revision de los 6 puntos
1. **f2ce6bb no debilita smallTargets/unnamed.** `DateField.tsx` (SEGMENT_WIDTH): dia/mes `w-12 shrink-0`, anio `w-14 min-w-12`, con `min-h-12` => segmentos reales miden 48 px y siguen medidos. El filtro de smallTargets (medios-csp-wcag.spec.ts:79) exige `closest('[aria-hidden=true]')` Y `pointer-events:none`; el input oculto (DateField.tsx:192-198: type=date, tabIndex -1, aria-hidden, `pointer-events-none h-0 w-0`) cumple ambos; los segmentos no estan bajo aria-hidden. El filtro de unnamed (spec:139) exige aria-hidden ancestro Y tabIndex -1; condicion estricta pero generica (no atada a birthDate-picker): INFO-1.
2. **d471801 / SC-017-007 Archivos.** ClinicalFilesPanel.tsx (~98-112): imagenes (`opensInLightbox('FILES', mime)`, solo `image/*`) montan `ImageLightbox` con acceso nuevo `api.access`; PDF y otros tipos siguen en `onView`/visor. Sin `onResolveImage` vuelve al visor. Descarga/visor del PDF intactos (e2e medios-csp-wcag:224-229 sigue verificando visor PDF + enlace + iframe). El e2e de imagen pasa a verificar `dialog[open]`==1, foco en Cerrar, axe 320/1024/1280, objetivos 44 px y Escape devolviendo foco.
3. **INFO-1.** f2ee0d8 solo cambia `retryable: true -> false` en upload-queue.ts:165; el texto «No cabe: el album solo admite N foto(s) mas.» queda identico; 2 aserciones nuevas `retryable false` en t2351-cola (reales). Copy sin cambios.
4. **Pruebas de estado real.** Sin `skip/only/.catch` en t2355 e2e ni en medios-csp-wcag. El `if` de t2355 (spec:521-525: `width<640` columna / `>=640` topDelta y rightToContent) es criterio legitimo por ancho segun sati U11; el `if (g.nBtn===2)` (520) solo exige separacion cuando hay 2 botones; el `if` del hogar (143) es setup (sube foto si no hay) y el `if` de :79 un sondeo con `waitForTimeout(200)` acotado. Todos los `if` guardan setup o geometria, no aserciones de comportamiento. Ajustes a album.spec.ts (d1b2d1c): cambio de forma, misma intencion (409 ahora texto de fila, 0 alert).
5. **Estado del bloque.** T2350..T2356 siguen `[ ]` en tasks.md (git diff del working tree no los toca); evidencia en disco: actas sati (T2350, H-E7, M1, INFO-1, U11), oracle T2351 y T2352/T2353, keymaker T2354, e2e T2355 (d1b2d1c) y fix pack. Hay `[x]` sin commitear en el working tree (T2311, T2319 y otras del Bloque A2/T24xx) ajenas al Bloque E y no hechas por este rol; Morpheus/Neo deben confirmar autoria (fuera de alcance de E).
6. **U11.** Aserto vigente: `|rightToContent|<=1` con rightToContent = borde interior (right - borderRight - paddingRight) menos right de acciones (spec:504, 524), conforme al acta U11; `liToList<=1`, botones>=48, gap>=8.

## Hallazgos
- BAJA-1: tests/unit/presentation/t2355-archivos-lightbox-cableado-017.spec.ts:28-33 — la 1.a prueba no distingue lightbox de visor (la etiqueta FILES coincide con «Ver <nombre>»; regex laxa). El cableado lo cubren la 2.a prueba (grep de fuente) y el e2e `dialog[open]`. Sin accion obligatoria.
- BAJA-2: medios-csp-wcag.spec.ts (d471801) retiro para imagenes los chequeos del enlace «Abrir o descargar» (noopener) y Enter en «Cerrar visor»; el lightbox no tiene enlace por diseno (sati) y su cierre se prueba con Escape/foco. Se conserva para PDF.
- INFO-1: filtro unnamed (spec:139) generico (aria-hidden+tabIndex -1), no limitado a birthDate-picker.
- INFO-2: t2355 e2e:80 `waitForTimeout(200)` en sondeo acotado (setup de escena).

## Pendientes manuales de Neo
- Recorrido visual/tactil real del lightbox y del cargador multiple en movil (Bloque E no tiene H-17-* abiertos nuevos); marcar T2350..T2356 `[x]` solo Neo; revisar procedencia de los `[x]` del working tree ajenos al Bloque E.
