# Acta Oracle 017 — T2348 [GOV] Cierre del Bloque D (HEAD 4c33214) — 2026-12-01

Veredicto: CUMPLE (sin CRIT/ALTA/MEDIA; 2 BAJA, 2 INFO). Una sola ronda. Pendiente manual de Neo: H-17-D4 y flecha del select en navegador real (no es fallo).

## Gates etapa 1 (una vez; sin test:gate, sin suite completa, sin stash)
- `npx tsc --noEmit`: 0 errores.
- `verify-oracles.sh`: 862 archivos, 0 debiles, CUMPLE.
- `verify-traceability.sh --feature 017`: CUMPLE (77/135 IDs, spec->tasks 99/99, pureza 0).
- vitest dirigido (9 archivos, 174 tests, 174 verdes, 0 rojos): t2341-fecha-peso-categorias 17, t2341-grafica-peso-ejes 33, t2341-hora-sintoma-ui 13, t2341-hora-sintoma (records) 57, t2346-grafica-peso-medicion-tardia 2, t1033-date-field-007 25, t532-medidas-enteras 8, view-model.spec 15, presentation-architecture 4. e2e no reejecutado (fuera de la mision).

## (1) Evidencia por tarea y hallazgos previos
- T2340 acta sati (0942e54) + AD-17-35 (4d42d4b). T2341 e074e7c / oracle 801b616 / fixes c35d171, 09820a6. T2342 49d234e, T2343 b811b52, T2345 20ebee1 (oracle 1b7ddd1). T2344 887e45f, cc8ea36 (oracle 98d5953). T2346 keymaker acta + H1 73871f6, H2 1e2ca59 (oracle 790762a). T2347 4c33214. Todas con commit y acta en disco.
- MEDIA-1 T2341 (orden): cerrada en c35d171 (t2341-hora-sintoma esperado corregido; INV-SORT-001), confirmada por oracle T2344 y verde ahora (57/57).
- MEDIA-2 (categoria, decision B): sati c020628; implementada (placeholder solo en customParameters.category, valor inicial ''); e2e t2347:165-169 (marcador deshabilitado, valor '') y :246-247 (edicion sin marcador).
- MEDIA-3 (ajustes declarados): cc8ea36 + oracle T2344 (arnes legitimo) + acta T2342/45 seccion 5. Cerrada.
- ALTA ajena t826 (T2416): 92a2508; reval CUMPLE (66ba051); `verify-traceability` pureza 0 hoy.
- H1 (73871f6): WeightChart.tsx `useMeasuredWidth(entries.length > 0)` con dependencia `[present]` (mide al aparecer el figure); prueba t2346-medicion-tardia verde. H2 (1e2ca59): `clampChartWidth` [240,720]; spec registra rango (bc0d534). Cerradas.

## (2) e2e t2347 (tests/e2e/pulido-017/t2347-bloque-d-e2e-axe.spec.ts, 255 lineas)
- `grep skip|fixme|.only`: 0 coincidencias. 4 pruebas x 3 anchos = 12 (serial, cuenta/mascota por ancho via API, Chromium real). Sin aserciones condicionadas: los unicos `if` (l.79, 162, 227-229) son de navegacion/relleno de selects ajenos, no gobiernan `expect`.
- Respaldo en codigo: escala 0,95-1,05 y fuente >= 11.99 (l.128-131, 146-148) se miden en navegador (rect/viewBox, `fontSize*scale`); vbW = clamp(container) = formula de `clampChartWidth` [240,720]; los textos del eje usan `fontSize={12}` en WeightChart.tsx:69 con svg w-full (escala 1:1 por diseno); solapes calculados por interseccion de rects de `<text>` (l.54-59) = 0 exigido; marcas X 2-8 / Y 3-5; sin `<title>`; axe wcag2a/aa/21aa/22aa, filtro serious/critical, 5 vistas por ancho. Medidas del acta del keymaker (escala 1.000, 12 px, 0 solapes, axe 0) son coherentes con el codigo; no las reejecute.
- Limite honesto: el popup nativo no se opera; el test dispara `input`+`change` en el input oculto (contrato observable: foco al boton, sr-only, valor). Declarado en el JSDoc (l.9).

## (3) Fuera del cierre / manual (pendiente de Neo, NO fallo)
- H-17-D4 (sati T2340 l.16 y l.121; quickstart §D): elegir fecha en el calendario nativo real cierra el popup y conserva valor/foco.
- Flecha/flechas del select de categoria en navegador real (en macOS la flecha abre el popup nativo; e2e cubre type-ahead S/O l.171-180, no la flecha).

## (4) tasks.md y marcas [x]
- HEAD: 0 marcas `[x]` en T2340..T2348; el HEAD no contiene marcas nuevas (todas las 15 `[x]` committed son de Neo previas: T2304..T2325/T2400/T2419...). Working tree: `git diff` muestra solo las marcas `[x]` de T2311, T2319, T2330..T2337 y T2401..T2423 (Neo, sin commitear). Ninguna de Bloque D.
- INFO-1: el texto AD-17-36 en T2343/T2345/T2347 (2 a 8 marcas, marcador «Elige una categoria») vive SOLO en el working tree (`git show HEAD:...tasks.md | grep -c "2 a 8 marcas"` = 0): el commit de architect no incluyo tasks.md por estar mezclado con las marcas de Neo. Se publicara al commitear Neo sus marcas; no bloquea.

## (5) Deuda preexistente
- codegen-drift (2 tests) y t2314 (household-pet-ids.ts:14) siguen declarados SOLO en acta oracle T2344 (BAJA-1) y bus; NO estan en claude/deuda-017-pulido.md. No son de este bloque. BAJA-1: registrarlos en deuda antes de `test:gate` de T2390/cierre. e2e pet-dashboard:122-123 ya esta en deuda-011-e2e-visual-obsoletos.md:6.

## Hallazgos
- BAJA-1: ver (5), claude/deuda-017-pulido.md sin entradas codegen-drift/t2314.
- BAJA-2: tests/e2e/pulido-017/t2347-bloque-d-e2e-axe.spec.ts:175,178 `waitForTimeout(1200)` (espera fija por buffer type-ahead; fragilidad potencial, sin impacto actual).
- INFO-1: ver (4). INFO-2: BAJA-2 de oracle T2342/45 (marcador desaparece al elegir) sigue admitido por sati.
- Sin [x] mio; sin push; sin escalada a sati/architect.
