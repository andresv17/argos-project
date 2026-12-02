# Handover Morpheus — cierre de sesión Feature 017 / A2 (2026-11-30)

## Estado del repo
- Rama `017-pulido-post-pruebas-reales` (desde origin/main bb678f3). HEAD `a2ab0c0`. Sin push.
- Commits de la sesión: revert T2311 (`ba8e812`), bloque B (`79cfa35`, `8cbe44a`, `3e011b0` spec 017), A2 docs (`f4d6351`, `9071e54`, `b353bec`, `04c488c`, `839def9`, `18adfe8`, `f37e24b`, `8bc8f40`), A2 código (`b5f5668` T2412, `9b38595` T2413, `9750bce` AD-17-27, `e490225` T2414, `a2ab0c0` MEDIA-2/3).
- Stash antiguos (no de esta sesión): `pre-checkout-007-logs` y `cierre-local-005`. No tocar.
- `playwright.config.ts` y logs ajenos (`claude/log-*.md`, `claude/registro-proceso-argos.md`): cambios sin commitear de otros roles. No commitear sin orden de Neo.
- `logos.json`: estado OFF (iteración 81), apagado fuera de este agente. No reactivar sin orden.

## Tareas (specs/017-pulido-post-pruebas-reales/tasks.md)
- Bloque A (#119): T2310 y T2311 [x]; T2311 revertida en código (ba8e812) y reabierta por Neo. T2312..T2318 [x] por Neo.
- Bloque B (#121): T2320..T2325 [x] por Neo. Sync GitHub hecho (#121 6/18 firmadas).
- Bloque A2: T2400 [x]. Hechas en código: T2410 (dominio, REVIEW), T2412 (BD y endpoints, REVIEW), T2413 (migración PG/SQLite, REVIEW, PG sin ejecutar), T2414 (generación, REVIEW, con decisiones (a)-(e) pendientes de implementar).
- Pendientes: T2415 (UI y portal), T2416 (getSceneAllowances servidor), T2417 (38 pruebas legacy por modelo por escena), T2418 (e2e), T2419 (cierre), T2409 (enmiendas E-006/E-009 en DRAFT, firma de Neo).

## Decisiones de Neo (Nivel 2) pendientes de implementar
Ver `claude/decisiones-neo-017-A2-2026-11-30.md`: (a) bloqueos sin 409 al usuario, con texto y fecha; (b) fila ausente = defecto en código, presente inválida = fallo cerrado; (c) cuota ligada al correo, tabla de consumo por correo; (d) eliminar ARGOS_SCENE_QUOTA_MAX y ARGOS_SCENE_MAX_PETS en todo (inventario por /link, borrado en GitHub con gh por Morpheus); (e) cupo global 80 editable con fila sembrada.
Decisión Q17-A2-09 = (a): techo absoluto configurable solo hacia abajo, tope duro 5 000 000 en código. Roja 4 = (a): 009 intacto.

## Gates
- Verde en último commit: tsc, verify-oracles (827, 0 débiles), verify-traceability 017 CUMPLE, pruebas dirigidas de T2403..T2414.
- Pendiente: pruebas PG con TEST_DATABASE_URL (migraciones 0044 de T2413 y persistencia de T2414); test:gate solo en T2393/CI.
- Rojos legacy: 38 en suites de escena (T2417). t2406 (UI y servidor, 15) hasta T2415/T2416.

## Próximo paso
Próxima sesión: 1) /architect Caso B para (b), (c), (a) y spec de la tabla de consumo por correo; 2) /rama dictamen de privacidad de la cuota por correo; 3) /link inventario de ARGOS_SCENE_* en GitHub/Terraform/workflows y Morpheus borra con gh tras confirmación de Neo; 4) keymaker implementa a, c, d, e y T2417; 5) oracle revalida T2413/T2414; luego T2415 y T2416.

Para reanudar: "Morpheus: enciende la Logos" o pedir la tarea directamente.
