# Oracle 017 — Validación del lote DEUDA CERO (HEAD c92ea39, 2026-12-01)

Veredicto: **CUMPLE CON ESCALADA** (0 CRIT, 0 ALTA, 0 MEDIA, 1 BAJA, 4 INFO). Sin [x], sin APPROVED, sin push.

## Gates (etapa 1, CLAUDE.md §7; sin test:gate)
| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | 0 errores |
| `verify-oracles.sh` | 885 archivos, 0 débiles, CUMPLE (pureza 0) |
| `verify-traceability.sh --feature 017` | CUMPLE |
| vitest t2314 security, t601, t600 (registros y medios), t1429, t1613, notifications-migrations-016, promo-visits-persistence-015, codegen-drift, t1831, t2371 | 18 archivos, todos verdes (0 fallos; skips preexistentes por motor) |
| vitest ops-surface, precedence.api, t869 (problem-details) + tests/unit/presentation completo | 162 archivos, 2072/2072 |
| e2e 009 + 008 SIN PHONE_HMAC_KEY (puertos 3411/5411, base https://argos.example.test) | 7/7 |
| e2e 009 + 008 CON PHONE_HMAC_KEY (puertos 3421/5421) | 7/7 (antes fallaba: INFRA-T2374 resuelta) |
| e2e t2355 + t2374 + t2347 (con clave, puertos 3431/5431) | 57/57 |

## Forense por commit (git show --stat / diff)
- **08aa516** (1 archivo src): `household-pet-ids.ts`, tabla `REASONS` de textos constantes. Causa: interpolación `${reason}`/`${PET_IDS_MAX}` prohibida por NFR-017-002/H-17-05. Mensajes equivalentes; sin cambio de contrato. Prueba: t2314 (11/11 en esta corrida). OK.
- **ce93c4c** (5 tests): 4 suites de migración dejan de anclarse a la posición desde el final (`.at(-N)`) y pasan a unicidad por prefijo numérico (`startsWith('0029_')`...) u orden relativo; `codegen-drift` añade `v41` a los directorios ajenos. Cero cambios en src ni contratos. OK (ver (b) y (e)).
- **fe28a32** (1 archivo tests/e2e/support): el simulador pasa `ARGOS_PUBLIC_BASE_URL` de prueba; sin tocar src. 009/008 7/7 con y sin la clave. OK.
- **14f6a91** (2 e2e): `waitForTimeout` fuera. t2347: type-ahead con `expect(...).toPass` que reintenta la tecla hasta que cambia la opción (aserción final idéntica: «Otro», «Síntoma»); t2355: bucle de sondeo a `expect.poll(...).toBe(true)` con timeout 10 s (antes el bucle agotado seguía en silencio; ahora falla: más estricto). OK.
- **f49f1df** (3 src, 2 tests): `min-h-11`→`min-h-12` en `LEGAL_LINK_CLASS` (pie y panel Legal) y en el botón «Ver vista previa del resumen». Aserciones de t1831 y t2371 pasan de `min-h-11` a `min-h-12` (siguen verificando la clase concreta, ahora con el mínimo táctil de 48 px). OK.
- **5cb9a39** (1 src, 1 test): `lockOwnerThenPet` lanza `DomainErrorV31('ERR-REC-CONFLICT')`; se borran la subclase privada y el import del catálogo. Coincide con la misión del architect (d115942): sin Nivel 2, sin contrato. t2314 pasa de `not.toBe(INTERNAL)` a `toBe('ERR-REC-CONFLICT')` y añade aserción del `detail` del catálogo 3.1.0 (más estricta). t600/t601 verdes. OK.
- Docs b04a958, c92ea39, d115942: solo claude/.

## Verificaciones pedidas
**(a) Causa, cambio mínimo y prueba por deuda cerrada.** Las 6 deudas del mandato (PREEXIST-7-FALLOS, PRE-CODEGEN-DRIFT, PRE-T2314-HOUSEHOLD-PET-IDS, INFRA-T2374, E2E-WAIT-FIJO, INFO-T2364 con sus 2 INFO) y OWNER-CHANGED-CONFLICT tienen causa documentada en `deuda-017-pulido.md` (secciones «Estado lote 1/2»), cambio de 1..5 archivos y prueba que reproduje en verde. Cumple.

**(b) Ningún oráculo relajado.** Cambios de aserción: t2314 más estricta; t2355 más estricta (falla si el sondeo no converge); t1831/t2371 mismas comprobaciones con valor nuevo; t2347 misma aserción final con reintento. Migraciones (4 suites): se retiran anclajes frágiles a posición final y los negativos «no existe 0048/0044». Es cambio de forma justificado (017 añade 0048/0044+) y la garantía real («es la única pendiente sobre la base previa») sigue cubierta por `upgrade(db, dir)` en esas mismas suites. Ver INFO-1 e INFO-2. No hay relajación de oráculo.

**(c) 44 a 48 px.** Solo sube `min-h` (mínimo, no fijo) en tres enlaces/botón; `flex-wrap` y estructura intactos. Presentation 162 archivos 2072/2072 (incluye t2335 reflow y t2336 botón 48); e2e t2374/t2347 con axe y anchos 320/1024/1280 verdes. No rompe reflow ni presentación.

**(d) Deudas abiertas.** Ninguna bloquea T2390..T2393. Vigentes, todas explícitas o a explicitar (BAJA-1): COPY-SATI (ratificada por Neo, cerrada de hecho), E2E-CALENDARIO-NATIVO (comprobación manual de Neo, quickstart §D; no bloquea el test:gate), H-MOSTRAR-MAS-RUTINAS (decidida por Neo «no», tasks T2382 BAJA-1=A; sin marca de cierre en el archivo). Las líneas originales de las deudas resueltas siguen sin tachar arriba; el estado vive en las secciones finales.

**(e) codegen-drift y v41.** Compilé `compile-contracts.sh --feature 017 --out <scratch>` y `diff -r <scratch>/v41 src/generated/v41` = idéntico: no hay regeneración pendiente. v41 son 10 archivos versionados, compilados solo por `--feature 017` (el script 017 rechaza escribir sobre 002..016). Es el mismo patrón ya usado para v31, v33..v40; excluirlo es correcto y no oculta deriva (la deriva de v41 queda vigilada por la verificación de 017 y por `git diff src/generated`, que no muestra cambios).

## Hallazgos
- **BAJA-1** `claude/deuda-017-pulido.md` no marca en sitio el estado de H-MOSTRAR-MAS-RUTINAS ni de COPY-SATI y E2E-CALENDARIO-NATIVO; un lector que solo vea los encabezados las toma por abiertas. No cambia código. Acción: una línea de estado por entrada (RESUELTA/DECIDIDA/MANUAL-NEO) antes de T2396. Es la escalada.
- **INFO-1** t1429 (PG) y notifications-migrations-016 mantienen títulos «es la última / siguientes a» pero ya no prueban «última»; notifications usa `indexOf(...) > indexOf('0046_')` (orden, más débil que la adyacencia exacta de promo-visits). Cubierto por `upgrade()`; solo forma.
- **INFO-2** Se pierde la guarda negativa «no existen 0048/0044» en t2220; intencional (017 las crea).
- **INFO-3** `LEGAL_PANEL_LINK_CLASS = LEGAL_LINK_CLASS` queda como alias redundante en AccountPage; limpiable en T2396.
- **INFO-4** t2347 type-ahead depende de intervalos de 1100 ms (buffer ~1 s del navegador); estable en esta corrida, sin impacto en el gate.

## Escalada
A Neo (vía Morpheus): decidir si BAJA-1 se corrige ahora (una línea por entrada) o en T2396. No hay bloqueo para T2390..T2393.
