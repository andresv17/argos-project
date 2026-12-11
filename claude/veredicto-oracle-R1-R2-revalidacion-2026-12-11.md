# Veredicto /oracle — Revalidación corta R1/R2 (feature 023, ampliación #76) — 2026-12-11

Alcance: e42b7fe (MEDIA-1, MEDIA-2 /trinity; S-R1-01 /seraph) y fc4c5e7 (C3 /rama). Solo lectura de código; sin [x], sin push.

## Veredicto: PASS (0 CRIT, 0 ALTA, 0 MEDIA de código; 1 MEDIA de producto ya declarada; 2 BAJA; 3 INFO)

## Verificación por punto
- MEDIA-1 (invalidación del token): cambio de clave `account-use-cases.ts:185`; clave temporal propia `:219`; cambio de correo local `:106`; vinculación Google `google-auth-use-cases.ts:324`; clave temporal admin `admin-users-use-cases.ts:306`; revocación admin `:262`. Todas dentro de la transacción. CUMPLE. Pruebas: t3738 (cambio de clave y de correo) y t3575 (admin revocar y clave temporal) verdes.
- MEDIA-2 (solo correo verificado): `password-reset-use-cases.ts:88-89` retorna `null` si no hay identidad Google con ese correo y `emailVerifiedAt === undefined`; el 202 vacío es idéntico (la rama se resuelve dentro del `runInTransaction`, antes de `deliverTransactional`). Prueba t3738 "correo local SIN verificar" comprueba 202, cuerpo vacío, no-store, 0 correos y 0 tokens. CUMPLE.
- S-R1-01 (CAS determinista): `t3738-compare-and-set-023.spec.ts` usa puerto falso con `consume()=false`. Mutación aplicada en copia temporal (`password-reset-use-cases.ts:119`: `consume` sin comprobar el retorno): la prueba FALLA (1 failed). Archivo restaurado byte a byte; `git status` de src/tests limpio. La carrera real de t3738 queda omitida sin TEST_DATABASE_URL (documentado). CUMPLE.
- C3: `scope` ALL (reset, `password-reset-use-cases.ts:128`) / OTHERS (Mi cuenta, `account-use-cases.ts:190`); plantilla `transactional-templates.ts:24,151`. `tsc --noEmit` limpio; t3747 (12) y t3745 (10) verdes. CUMPLE.
- Contratos: `git show --stat` de ambos commits sin `specs/**/contracts`. CUMPLE.

## Gates
tsc 0 errores; vitest dirigido: t3738 api (15 pasan, 1 omitida), t3738 CAS, t3740, t3575, t3745, t3747 = 55 pasan, 0 fallan; verify-oracles CUMPLE (0 débiles); verify-traceability --feature 023 CUMPLE; pureza 0. Sin test:gate.

## Hallazgos
- MEDIA (producto, ya reportada por keymaker; no bloquea): con `email.verification_required` apagado ningún correo local queda verificado, por lo que el restablecimiento por correo local no sale (`password-reset-use-cases.ts:89`). Decisión de Neo antes de activar T3624.
- BAJA-1: el contrato email-transactional 0.1.0 lista `[changedAt, supportHint]` y el código añade `scope` (`transactional-templates.ts:24`); sin editar contrato (correcto), pero /architect debe reflejarlo en una versión DRAFT.
- BAJA-2: sin prueba directa de invalidación en `ChangeTemporaryPasswordUseCase` (`account-use-cases.ts:219`) ni en vinculación Google (`google-auth-use-cases.ts:324`); cubiertos solo por revisión de código.
- INFO-1: `scope` ausente cae en el texto «otras sesiones» (`transactional-templates.ts:151`); hoy ambos llamadores lo pasan.
- INFO-2: diferencia de trabajo (escritura de token) entre cuenta verificada y no verificada es mínima y preexistente; no hay señal en la respuesta.
- INFO-3: S-R1-02 sigue pendiente de decisión de Neo (fuera de este alcance).

FROM: /oracle
TO: /morpheus
STATUS: Validation Required (PASS; sin bloqueos)
DETAILS: ver arriba; evidencia en disco.
RECOMMENDED NEXT STEP: /morpheus consolida a Neo: decisión de verificación de correo (MEDIA producto) y S-R1-02; BAJA-1 a /architect.
