# Deuda de pulido — Feature 017 (registrada 2026-11-30, ratificada por Neo)

Sin ronda /oracle (CLAUDE.md §7.3). No bloquea el cierre de 017.

- **DEUDA-017-OWNER-CHANGED-CONFLICT** (origen oracle T2315 BAJA-1, commit 1e532e8): `lockOwnerThenPet` lanza una subclase privada `OwnerChangedConflict extends DomainError` que emite 409 `ERR-REC-CONFLICT` con texto del catálogo v31 sin tocar el catálogo 002. Limpieza futura: ampliar el constructor base o lanzar `DomainErrorV31`.
- **DEUDA-017-COPY-SATI** (commit 23347a8): copy de `UNAVAILABLE_MESSAGE`, `REJECTED_MESSAGE` y fallback de avatar aplicado por /sati; ratificado por Neo tal cual.
  - Estado: RATIFICADA.
- **Aceptado, sin reescritura de historia:** commits eb26b0d y 1e532e8 arrastran cambios ajenos de `claude/log-keymaker.md` y `claude/registro-proceso-argos.md`.
- **Fuera de alcance de 017:** `playwright.config.ts` con cambios ajenos; no se toca ni se commitea (lo revisa Neo; lo vigila el gate de Playwright de `verify-ci-ready`).
- **DEUDA-017-PRE-CODEGEN-DRIFT** (origen oracle T2344 BAJA-1, commit 98d5953): `codegen-drift.spec.ts` (2 tests: deriva de `src/generated` y `--feature 002`). Preexistente, no atribuible a 017. Pagar antes del `test:gate` de cierre (T2390).
- **DEUDA-017-PRE-T2314-HOUSEHOLD-PET-IDS** (origen oracle T2344 BAJA-1): `t2314-error-5xx-logs-017` falla por `household-pet-ids.ts:14` (interpola `${reason}`). Preexistente. Pagar antes de T2390.
- **DEUDA-017-E2E-CALENDARIO-NATIVO** (origen oracle T2348, pendiente manual H-17-D4): popup nativo del calendario y flecha del select de categoría en navegador real. Comprobación manual de quickstart §D, a cargo de Neo.
  - Estado: MANUAL-NEO.
- **DEUDA-017-E2E-WAIT-FIJO** (origen oracle T2348 BAJA-2): `t2347-bloque-d-e2e-axe.spec.ts:175,178` usan `waitForTimeout(1200)` para el type-ahead. Frágil, sin impacto actual.

## DEUDA-017-INFO-T2364 (Bloque F, hallazgos INFO del recorrido táctil)
- INFO-1: ShareLinks.tsx:404 «Ver vista previa del resumen» min-h-11 (44 px < 48). Preexistente, pestaña Compartir.
- INFO-2: LegalFooter.tsx:12 LEGAL_LINK_CLASS min-h-11 (44 px). Preexistente (sati 013).
- Decisión Morpheus: no bloquean Bloque F (INFO, CLAUDE §7.3). Se evalúan en el checklist final T2396 o con /sati.

## DEUDA-017-INFRA-T2374
- Specs con Google simulado (eliminar-cuenta-google-009, google-vincular-008) fallan si PHONE_HMAC_KEY está definido: startGoogleSim (tests/e2e/visual/google-sim-support.ts:96) no pasa base URL pública; loadEmergencyServices (emergency-config.ts:47) lanza EmergencyConfigError. Preexistente. Hoy se corren sin esas variables.
- Registrado por Morpheus tras T2374 (8a8c791).

## DEUDA-017-H-MOSTRAR-MAS-RUTINAS
- Acta sati T2380 §3.4 pide «Mostrar más rutinas» (10 en 10). No implementado en T2382 (tope 100 filas/mascota). Decidir si entra en 017 o queda para después. Origen: keymaker T2382 desvío 2.
- Estado: DECIDIDA (Neo): no implementar (BAJA-1 A).

## DEUDA-017-PREEXIST-7-FALLOS (registrada por Morpheus tras oracle punto B, 50a9489)
- 7 fallos preexistentes: t1429 x2, t1613 x1 (migraciones pinneadas a numeración vieja); notifications-migrations-016 x1, promo-visits-persistence-015 x1 (0046/0042 vs 0047/0043); codegen-drift x2 (INV-ARCH-003, T201 vs v41). Rompen test:gate. Deben resolverse antes de T2393.

## Estado lote 1 DEUDA CERO (keymaker, 2026-12-01)
- **DEUDA-017-PREEXIST-7-FALLOS: RESUELTA (ce93c4c).** Causa: pruebas pinneadas a posicion desde el final (`.at(-19)`, `.at(-15)`, `.at(-1)`, `.at(-2)`) de la cadena de migraciones, que crecio hasta 0049/0045; y `codegen-drift` no excluia el directorio `v41` (017, T2319) al comparar `src/generated` con la regeneracion de la 002. Cambio: comprobacion por numero unico (`startsWith('0029_')` etc.) y orden relativo; la prueba de unica pendiente sigue en `upgrade(...)`; se retiran los negativos «no existe 0048/0044». `codegen-drift`: `v41` anadido a la lista de directorios ajenos. Sin regenerar ni tocar contratos ni `src/generated`. 5 suites, 39 ok/1 skip/0 fallos. T2220 y T2091 incluidos.
- **DEUDA-017-PRE-CODEGEN-DRIFT: RESUELTA (ce93c4c)**, misma causa (v41).
- **DEUDA-017-PRE-T2314-HOUSEHOLD-PET-IDS: RESUELTA (08aa516).** Causa: `invalid()` construia el mensaje de `DomainError` con `${reason}` (la guardia NFR-017-002/H-17-05 prohibe interpolar). Cambio: tabla de textos constantes por motivo, mensajes identicos. t2314 37/37.

## Estado lote 2 DEUDA CERO (keymaker, 2026-12-01)
- **DEUDA-017-INFRA-T2374: RESUELTA (fe28a32).** Causa: `startGoogleSim` construia `loadAppConfig` sin `ARGOS_PUBLIC_BASE_URL`; con `PHONE_HMAC_KEY` definido `loadEmergencyServices` lanzaba `EmergencyConfigError`. Cambio: el simulador pasa `ARGOS_PUBLIC_BASE_URL: 'https://argos.example.test'` (solo tests/, sin tocar src/). 009 y 008: 7/7 con y sin `PHONE_HMAC_KEY`.
- **DEUDA-017-E2E-WAIT-FIJO: RESUELTA (14f6a91).** t2347: las dos `waitForTimeout(1200)` pasan a un reintento por aserciones (`expect(...).toPass`, reintenta la tecla hasta que cambia la opcion; el buffer de type-ahead del select no es observable). t2355: el bucle con `waitForTimeout(200)` pasa a `expect.poll`. t2374 no tenia esperas fijas.
- **DEUDA-017-INFO-T2364: RESUELTA (f49f1df).** `ShareLinks.tsx` «Ver vista previa del resumen» y `LEGAL_LINK_CLASS` (pie y panel Legal, ahora la misma clase) a `min-h-12` (48 px); `LEGAL_PANEL_LINK_CLASS` deja de hacer `replace`. Pruebas ajustadas: t1831 (2 asserts), t2371 (1). Presentation 2021/2021; e2e 57/57.
- **DEUDA-017-OWNER-CHANGED-CONFLICT: RESUELTA (5cb9a39).** `lockOwnerThenPet` lanza `new DomainErrorV31('ERR-REC-CONFLICT')` (409, texto del catalogo 3.1.0); se borra la subclase privada y el import del catalogo. Sin Nivel 2 ni cambio de contrato (architect d115942). t2314 asevera DomainErrorV31, code, 409 y detalle del catalogo.

## Estado final del lote de deuda cero (2026-12-01, oracle 881f06e)
- RESUELTAS: PREEXIST-7-FALLOS (ce93c4c), PRE-T2314 (08aa516), CODEGEN-DRIFT (ce93c4c, exclusión v41 verificada), INFRA-T2374 (fe28a32), E2E-WAIT-FIJO (14f6a91), INFO-T2364 (f49f1df), OWNER-CHANGED-CONFLICT (5cb9a39).
- DECIDIDA (Neo): H-MOSTRAR-MAS-RUTINAS = no implementar (BAJA-1 A).
- MANUAL-NEO (no bloquea): COPY-SATI (ratificada), E2E-CALENDARIO-NATIVO (quickstart §D), checklist T2396.

## Hallazgos de /mifune T2392 (9f14734), registrados como deuda post-cierre (no bloquean T2393)
- DUP-ORDEN-BLOQUEO: decideGenerationBlock (scene-limits.ts:152) solo lo usan t2403/t2445; producción ordena bloqueos en scene-use-cases.ts. Eliminar en post-cierre con pruebas de dominio ajustadas.
- DUP-PESTANAS-ADMIN: admin-url-tab-state.ts copia de use-url-tab-state (regla de portal t1235). Requiere /architect para módulo neutro.
- DUP-CIVIL: aritmética civil duplicada en care-history.ts y care-view.ts pese a domain/shared/date-utils.ts.
- EXPORTS-INTERNOS: alias countrySelectLabelOf y ~25 exportaciones sin uso externo.
- PAIS-RANKING: ranking de búsqueda de país más complejo de lo que pide la spec (opcional).
- HORA-SEGMENTOS: TimeField/time-segments frente a input type=time nativo; evaluar con el acta sati del Bloque D (T2340).
- CITA: comentario de care-view.ts cita REQ-UI-002 para «la UI no mide tiempo»; corregir la cita.
