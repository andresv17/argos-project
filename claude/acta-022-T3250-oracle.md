# Acta T3250 — Oracle, auditoría forense Bloque D (#151 «Manada») — 2026-12-07
HEAD 06bac54 (commits 67e221e..06bac54). Sin cambios en src/tests/specs; sin commit.

## Veredicto: CUMPLE CON ESCALADA (sin CRIT/ALTA/MEDIA)

## Verificado en disco
1. Paridad: `domain/shared/terms.ts`, `presentation/web/terms.ts`, `presentation/admin/terms.ts` idénticos (diff vacío salvo cabecera); t3241 la prueba. `NOTIFICATION_DELETED_ACTOR_LABEL` = `Un miembro de tu ${HOUSEHOLD_PHRASE.s}`. INV-ARCH: 0 imports de `presentation` en domain/application/infrastructure; dominio solo importa dominio; gate de pureza 0 violaciones.
2. Barrido «Tipi»: grep independiente en todo `src/` (sin generated): 36 apariciones visibles, todas marca/producto/operador/proveedor (BRAND_NAME, legal, Acerca de, QR, PRINT_NAME, scene-notice, pet-tips, emergency-texts, AccountStatus, ChooseUsername, PublicStats). 0 funcionales en texto visible. Restos solo en comentarios (OwnerBadge.tsx:13, PetsPage.tsx:322 «vista de un Tipi») e identificadores/anclas/rutas/archivos (`tipi`, TIPIS_TAB_ID, CarePurpose 'TIPI', tipi-*.svg): no visibles.
3. D22-13 / LOCKED: `git diff --name-only` sobre specs/, migrations, generated, .sql, scripts: vacío. En src/ solo presentation + 2 archivos de dominio (terms.ts nuevo, feature-016-limits.ts). Nada persistido migrado.
4. Oráculos: T3241 fuerte (toEqual de TERM y PHRASE en 3 módulos, toBe de la etiqueta del servidor, barrido AST con lista blanca, 0 hits exigidos, control de que la marca sigue). T3247: cambios de literal Tipi->Manada sin aserciones debilitadas (0 toBeTruthy/skip/only añadidos; fixtures legales cambian solo palabras del hogar). T3248 A1/A2/A3: toBe/toContain + not.toMatch literales; A3 deriva el esperado del texto del contrato LOCKED con replace (aceptable, estricto).
6. Gates etapa 1: `npx tsc --noEmit` 0; `vitest run tests/unit` 533 archivos, 7367 pass, 1 skip, 0 fail; `tests/security tests/integration` 395 archivos pass, 5 omitidos, 5447 pass / 691 omitidos (PG omitida: TEST_DATABASE_URL sin definir); verify-oracles 0 débiles CUMPLE; verify-traceability --feature 022 CUMPLE (pureza 0). No test:gate, no Docker, no e2e.
7. T3240..T3251 siguen `[ ]`.

## Hallazgos
- BAJA-1: la lista blanca del barrido es amplia (`(en|En) Tipi`, `acceso a Tipi`, `entrar a Tipi`) y el barrido solo cubre src/presentation + feature-016-limits.ts; un «en Tipi» funcional futuro pasaría. Mi grep independiente sobre todo src no halló restos.
- BAJA-2 (pendientes de Sati, no aplicados): B1 «Actividad de co-propietarios y Manada»; B2 SolicitudesPage:81 «unirte a uno» (probable «una»); B3 TransferOwnership «asignación a manadas». Sati los marcó estilo, no error.
- BAJA-3: comentarios con «Tipi» funcional (2) y 2 capturas Sati no tomadas (beto-manadas-1024, registro-1024).
- INFO-1: textos legales (privacy/terms) cambiaron el hogar a «Manada»; `LEGAL_DOCUMENTS.version` 0.1.0 y fecha placeholder sin cambio (documentos en PENDING_LEGAL_VALIDATION).
- INFO-2: `anonymizeActor` persistirá la etiqueta nueva en anonimizaciones futuras; las históricas conservan «Tipi» (D22-13 A, esperado).
- INFO-3: e2e no ejecutado (no es gate etapa 1, CLAUDE.md §7.1); aserciones e2e editadas (~35 specs) quedan para backlog de CI/PR, motivo: requiere Playwright en puertos aislados.
- INFO-4: commit 06bac54 firmado «Claude Haiku 5.5»; sin impacto.

## Decisiones a escalar a Neo (no decididas)
1. CARE_ACCESS_TITLE «Cuidadores registrados en tu Manada» (literal de Neo en T2819; Sati ratifica).
2. Regla D22-04 de mayúscula/minúscula en plurales (B5 de Sati: «tus Manadas»/«Mis Manadas» vs «propietario de manadas»; hoy mezcla coherente con la regla propuesta, falta ratificación expresa).
3. Identificadores internos sin renombrar (TipiPetsSelector, petTipis, tipi-pets.ts, anclas `tipi`): ¿deuda técnica diferida o renombre?
4. Aplicar o no B1-B3 de Sati antes de T3251.
