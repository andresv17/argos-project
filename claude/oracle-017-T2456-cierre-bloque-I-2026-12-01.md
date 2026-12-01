# Acta /oracle T2456 — Cierre del Bloque I (Feature 017) — 2026-12-01

HEAD auditado: f8e1e33 (rama 017-pulido-post-pruebas-reales). Commits revisados: 1e3a0f7, 6c56ba8, e8d3c80, 07628b1, 796449f, 3a529e3, 3308c75, 89bc9cb, bfcc78e, f8e1e33.
Veredicto: **CUMPLE CON ESCALADA** (0 CRIT, 0 ALTA, 0 MEDIA, 2 BAJA, 4 INFO). Sin [x], sin APPROVED, sin push.

## Gates (etapa 1, ejecutados por /oracle en disco; sin test:gate)
| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `verify-oracles.sh` | 885 archivos, 0 debiles, CUMPLE |
| `verify-traceability.sh --feature 017` | CUMPLE (pureza 0) |
| vitest `tests/unit/presentation` + t2445 (x2) + t2442 (x2) + t2455 (correccion plegado) | 160 archivos, 2027/2027 |
| e2e (`env -u PHONE_HMAC_KEY`, `ARGOS_PUBLIC_BASE_URL=https://argos.example.test`, puertos 3991/5991) t2455 + t2418 + t1305 | 22/22 (t2455 8/8: acordeon, techo 100 USD con confirmacion, Modo cuidador, Escena, axe 320/1024/1280, plegado oculto) |
| e2e t2365 (requiere `PHONE_HMAC_KEY`; puertos 3995/5995) | 12/12. Nota: sin la clave fallan 6 (telefono), no es defecto del bloque |

## Verificaciones solicitadas
(a) **Criterio 1 de sati §6 (plegados no visibles ni enfocables): CUMPLE con evidencia.** `LimitBlock` aplica `hidden` y, desde f8e1e33, `className = open ? 'grid' : 'hidden'` (antes `grid` pisaba el atributo). La prueba e2e «un bloque plegado queda realmente oculto» (t2455:314) mide `getComputedStyle(panel).display === 'none'` en los cuatro paneles y afirma `toBeHidden` para la region y para el campo «Techo mensual de gasto (USD)»; el test unitario t2455-correccion-plegado cubre el marcado. `display:none` saca el contenido del arbol de accesibilidad y del orden de tabulacion. El panel sigue montado (borradores sobreviven a plegar; probado en el e2e de acordeon). Abierto, el bloque vuelve a `grid`. El defecto lo detecto T2455 y se corrigio sin relajar aserciones.
(b) **Cambio en `AdminPortal.tsx` (fuera del brief literal): ACEPTABLE, registrado como BAJA-2.** Un solo cambio de clases en la cabecera (`min-w-0 flex-wrap` en el `<p>` del logo): sin copy, sin logica, sin contrato. Corrige un desborde real a 200 %/320 px (WCAG 1.4.10, NFR-017-004) hallado por la propia e2e de T2455 en la cabecera compartida de /admin; la pestaña Parametros no podia pasar el criterio de reflow sin ese ajuste. Junto con `SceneParameterEditors.tsx` (select modelo `min-w-0 max-w-full truncate`, grids `minmax(0,1fr)`, `break-words`) son solo clases. t1305 11/11 y presentation 2027/2027 en verde. Queda como BAJA para que Neo vea el alcance ampliado; no pide cambio.
(c) **Copy «Sí, subir a 100,00 USD» y salvaguarda (c): cumple en la forma, BAJA-1 sigue para Neo.** `capConfirmYes(v)` = «Sí, subir a {v} USD» con `v` = `usdAmount` («100,00»); el cuerpo muestra el valor en USD, el nombre accesible es «Confirmar techo mensual de 100,00 USD», Esc/Cancelar no guardan y Enter no confirma (e2e). La constitucion 3.12.0 (c) dice «texto con el valor en USD y su equivalente» y no se muestra equivalente en pesos (decision por defecto H-17-I6; la constitucion mantiene «sin conversion a COP en codigo»). No hay incumplimiento tecnico; Neo debe confirmar si «equivalente» se satisface sin pesos o pedir el parametro de tasa. El texto de tasks T2455 dice «100 USD» y la UI «100,00 USD» (formato es-CO): INFO-1.
(d) **SC-017-023..027 y EDGE-017-022..026: cubiertos.** SC-023/025: t2442-parametros + e2e acordeon/resumen/periodo; SC-024 y EDGE-022: t2445 (x2) + e2e 100 USD; EDGE-023 (fila absoluta inerte): t2445, t2420, t2405 integracion; EDGE-024: t2442-parametros + e2e (alcance por `periodDraft`); SC-026: t2442-cuidador-escena + e2e Modo cuidador (parrafo central identico en Tipi y ficha, Cuidadores antes de Enlaces); SC-027, EDGE-025, EDGE-026: t2442 + e2e Escena + t2418. NFR-017-004: axe sin serious/critical y sin scroll horizontal a 320/1024/1280 (medidas: encabezados 244 px de ancho, 320 = 320; campos y botones 48 px; confirmacion 152x48 a 320).
(e) **Modo cuidador, Escena y bloqueo sin cifras: CUMPLE.** Escena: titulo «Tu disponibilidad», linea directa con fecha de renovacion, sin fila de plataforma, sin «Generaciones tuyas», «Tus generaciones» ni «de {global}» (t2418, t2455). `ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED`: titulo «Por ahora no hay imágenes disponibles» y cuerpo «...entre todos. Podrás generar de nuevo más adelante. Tu imagen actual sigue disponible.» sin digitos (scene-allowances-view.ts:124/135; verificado en e2e interceptando el 409). Modo cuidador: finalidad visible al inicio, mismo parrafo central en las dos superficies, historial/filtro/permisos sin regresion (t2385 incluido en la corrida de presentation y t2365 12/12).

## Otras comprobaciones de gobierno (T2456)
- **Constitucion sin firma:** `.specify/memory/constitution.md` no tiene cambios sin commitear ni desde 362c7d8 (Enmienda 017-A, T2441 `[x]` de Neo). Ningun commit de Bloque I posterior la toca.
- **Punto B no se implemento sin T2441:** 796449f (primer commit del punto B) es posterior a 362c7d8 y a 1e3a0f7 (opcion U firmada).
- **AD-17-42:** el copy de Escena solo cambia el texto del cupo global y del rotulo; el contrato `GET /api/scene/allowances` no se toco (Q17-I-04).
- **Debilitamiento de pruebas:** bfcc78e/f8e1e33 solo cambian especificacion (rotulos nuevos, bloques que se abren antes de interactuar) y suman casos; los dos fixtures de t1305 (3 claves del catalogo de 9 y `/api/admin/me`) restituyen el entorno simulado, no relajan aserciones.
- **Deuda previa:** los 7 fallos preexistentes (migraciones pinneadas y codegen-drift v41) ya estan registrados en `claude/deuda-017-pulido.md` (linea 27): la BAJA-2 del punto B queda saldada.

## Hallazgos
- **BAJA-1 (Neo, Nivel 2, via /morpheus):** «equivalente» de la salvaguarda (c) sin pesos colombianos (heredada de punto B). Neo confirma o pide parametro de tasa.
- **BAJA-2:** cambio de cabecera `AdminPortal.tsx` (y clases de `SceneParameterEditors.tsx`) fuera del brief literal de T2455; justificado por reflow WCAG 1.4.10; solo clases. Informativo para Neo, sin accion.
- INFO-1: tasks T2455 dice «Sí, subir a 100 USD»; la interfaz muestra «100,00 USD» (formato es-CO). Es la forma de `usdAmount`.
- INFO-2: no hay una aserción de recorrido con Tab que pruebe «no enfocable» en plegados; `display:none` + `toBeHidden` es suficiente y concluyente para el criterio.
- INFO-3: t2365 exige `PHONE_HMAC_KEY` (6 casos de telefono fallan sin ella); t2455/t2418/t1305 se corren sin la clave. Documentar el comando por suite.
- INFO-4: la confirmacion >5 USD es solo de interfaz (constitucion (c) lo permite); verificacion manual de Neo con teclado real y lector de pantalla sigue siendo recomendable en el cierre.

## Estado
T2442..T2448 y T2455 con evidencia en disco; T2456 emitido. Los agentes no marcan [x]: la marca `[x]` de T2442..T2448, T2455, T2456 y T2457, y la respuesta a BAJA-1, son de Neo. T2390+ no arranca sin T2457.
