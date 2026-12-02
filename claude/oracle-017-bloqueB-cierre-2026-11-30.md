# Acta /oracle — Feature 017, cierre Bloque B (T2323 + T2324 + T2325) — 2026-11-30

Veredicto: **CUMPLE** (0 CRIT, 0 ALTA, 0 MEDIA, 2 BAJA heredadas de T2324, 3 INFO). Etapa 1 (CLAUDE.md §7); sin test:gate.

## Gates (ejecutados por oracle)
- tsc --noEmit: 0. t2321: 93/93. verify-oracles: 820 archivos, 0 debiles. traza 017: CUMPLE (pureza 0).
- e2e dirigido (4317/4318, chromium): bloque-b 7/7 + t1847 6/6 = 13/13 en 56 s.

## Verificaciones
1. `8cbe44a --stat`: 32 ficheros = solo claude/evidencia-017-T2323/ (21 png, 3 resultados, 1 copia del script .txt) + claude/log-keymaker.md. Sin src/tests/specs. Sin PII: usuarios sinteticos (ana.m<vw>.<tag>, clave E2E de prueba ya usada en el repo), mascotas Luna/Mishi, Tipi M; admin con sesion simulada.
2. Recorrido §B: resultados-{320,1024,1280}.txt, 82 lineas c/u, 0 FALLA. Ficha: 5 subsecciones + 4 pestanas con click, URL (?sub= / ?tab=) y F5 conserva; Atras/Adelante; ?tab=zzz, ?sub=zzz, %3Cscript%3E -> defecto sin alertas. Tipis: 6 pestanas F5, Atras/Adelante, ?tab=zzz y %00. /admin: 6 secciones F5, Atras/Adelante, hash legado #perfiles -> ?tab=perfiles, ?tab=zzz y %3Cscript%3E -> Solicitudes. Reflow: sin scroll horizontal, controles dentro del viewport, fuente min 14px, foco visible, en los tres anchos. Los tres archivos difieren solo en metricas de filas/anchos. Criterio de aceptacion de quickstart §B (F5, Atras/Adelante, ?tab=zzz y pestana sin permiso al defecto sin error): SE CUMPLE. "Pestana sin permiso" cubierta por e2e T2324 (READER, SUPPORT) y unit t2321, no por el recorrido manual (el manual usa un OWNER); aceptable.
3. App real con puertos aislados 4317/4318 (log-keymaker; playwright.config toma E2E_*_PORT), SQLite temporal; admin con sesion/API simulada en navegador (metodo T1847). El script esta retirado de tests/ (git ls-files tests no lo contiene; solo copia .txt en evidencia): no entra a vitest/playwright ni a verify-oracles (820 archivos sin cambio). No altera el gate.
4. Gates: ver arriba, todos verdes.
5. A2 no implementado: `git diff ba8e812 -- src` vacio; `git diff HEAD -- src tests` vacio; `git status -- src tests` limpio; el unico cambio relacionado es specs/017-.../contracts/ sin trackear (docs/contratos DRAFT de architect, esperado). HEAD = 8cbe44a, 1 commit sobre ba8e812 (solo evidencia). Sin hallazgos de codigo A2. Stash list tiene 2 entradas previas, no tocadas.

## Hallazgos
- BAJA-1 / BAJA-2 (heredadas, T2324): ramas condicionales en vacio en Atras/Adelante de ficha; pageerror solo en un test. No bloquean.
- INFO-1: el manual no usa un rol sin permiso; cubierto por e2e/unit.
- INFO-2: la evidencia incluye una FALLA espuria del script (aria-current leido antes de render) corregida y repetida limpia, declarada por keymaker; resultados finales 0 FALLA.
- INFO-3: tasks.md T2323/T2325 siguen `[ ]` (techo agente = REVIEW); playwright.config.ts y logos sin commit son preexistentes.

## Estado
T2323 y T2325 listos para la firma de Neo (Nivel 2). T2325 requiere ademas el sync real a GitHub por Morpheus tras la firma. Sin [x], sin commits, sin push, sin stash.
