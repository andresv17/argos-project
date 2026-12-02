# Acta /oracle — Feature 017, Cierre de Bloque A, etapa 1 (T2316 + T2317)
Fecha: 2026-11-30 · Rama 017-pulido-post-pruebas-reales · Commit validado: 91ea547 (T2317); T2316 sin commit propio.

## Veredicto: CUMPLE
0 CRIT / 0 ALTA / 0 MEDIA / 0 BAJA / 4 INFO. T2316 y T2317 quedan en REVIEW; el [x] es de Neo.

## Gates etapa 1 (ejecutados por Oracle)
- npx tsc --noEmit: exit 0
- verify-oracles.sh: 818 archivos, 0 oráculos débiles, CUMPLE
- verify-traceability.sh --feature 017: CUMPLE (pureza 0 violaciones)
- Playwright dirigido (E2E_API_PORT=4317 E2E_WEB_PORT=4318, chromium): 3/3 verdes (9.6 s)
- No se ejecutó test:gate (según §7).

## Verificaciones
1. Alcance del commit: `git show 91ea547 --stat` toca solo tests/e2e/pulido-017/pulido-017-bloque-a.spec.ts (138 inserciones). OK.
2. Aserciones de valor exacto:
   - SC-017-001: cuota inicial `[10,10]` por toEqual (API), UI «10 de 10.» -> «9 de 10.», API remaining === 9, sin role=alert, imageTag string.
   - SC-017-002: READER por UI (Resumen «Ninguna mascota requiere atención», 0 «Alertas: », fila «Alertas: 0 vencidas · 0 próximas», sin regex [1-9] vencidas/próximas), por API (`/pets`, `/households/:id/pets`, `/pets/:id/dashboard`) con toEqual contra el resumen neutro exacto y globalAlertStatus null, `alert === null` en todas las vacunas; control de ana: «1 vencida» en UI y overdueCount === 1 en API (descarta sobre-filtrado y falso verde por falta de datos).
   - SC-017-003: toHaveText exacto «No existe ningún hogar accesible con el identificador proporcionado.», idéntico al detailTemplate de ERR-HOUSE-NOT-FOUND (404, error-catalog.json:162) y not.toHaveText(/sin cambios parciales/). Carrera real (DELETE por otra sesión, luego clic en confirmar). Sin oráculo débil: el scanner reporta 0 y no hay toBeTruthy/length>0 sin valor.
   - El commit es único (no hay historial previo del oráculo débil en git); el fichero actual ya no contiene los patrones débiles y los aserciones de valor exacto se confirmaron en disco.
3. Aislamiento: puertos 4317/4318 por variables de entorno; DATABASE_PATH = SQLite en mkdtemp del tmpdir (`playwright.config.ts:15`), sin tocar base real ni producción. Cuentas nuevas con sufijo aleatorio.
4. PII/secretos: sin correos, tokens ni claves reales; solo la contraseña de fixture `ClaveE2E2026!` (ya usada por otros specs e2e) y nombres sintéticos `ana.p17.<tag>`. OK.
5. Honestidad de cobertura: el spec declara en cabecera lo que prueba y no afirma más. Límites que quedan documentados aquí: (a) la cuota global > 0 (min(hogar, global), limitedByGlobal) no es forzable en e2e; la cubre t2310. (b) Las notificaciones de vencimiento no se pueden forzar en e2e (se generan por proceso programado): la aserción de notificaciones es un control de ausencia, válido pero no demuestra por sí sola el filtrado; la sustentan t2312. (c) 409/412 (ERR-REC-CONFLICT, carrera lockOwnerThenPet) y PII en logs 5xx no se cubren en e2e; quedan en t2314 (unit + security). (d) T2316: el keymaker declaró que el recorrido manual de quickstart §A no se hizo y lo cubre T2317; la verificación local fue tsc 0 + vitest dirigido 5 ficheros/88 verdes (reportado por keymaker en log-keymaker.md; Oracle no la repitió por completo, solo los 4 gates de etapa más el e2e).

## Hallazgos
- INFO-1: la aserción de notificaciones (SC-017-002) es de ausencia sobre una lista que puede estar vacía por no haber disparo; no es falso verde grave porque la sustenta t2312, pero no debe presentarse como prueba e2e de ese canal.
- INFO-2: T2316 era en parte «recorrido §A manual»; se sustituyó por T2317 automatizado. Aceptable; Neo puede pedir recorrido manual con Rama/Kid si lo desea.
- INFO-3: `playwright.config.ts` tiene cambios sin commitear ajenos al commit (proyectos firefox/android/ios opcionales). No afectan al e2e (solo chromium y puertos ya existían en HEAD); decidir su commit aparte.
- INFO-4: tareas T2316/T2317/T2318 siguen `[ ]`; T2318 (cierre GOV, `gh-project-sync`) la ejecuta Morpheus; no se marcó nada.

## Estado
- Sin push, sin commit, sin [x], sin git stash (2 stashes preexistentes de ramas antiguas, intactos).
