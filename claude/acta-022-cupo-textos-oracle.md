# Acta Oracle 022 - revalidacion corta: commit 5bf48aa + pasos 2a (cupo) y 2b (textos)
Fecha 2026-12-09. Veredicto: **CUMPLE** (0 CRIT, 0 ALTA, 0 MEDIA, 2 BAJA, 3 INFO). Sin cambios de codigo por Oracle.

## Gates etapa 1 (sin test:gate)
- npx tsc --noEmit: verde. verify-oracles: 0 debiles, CUMPLE. verify-traceability --feature 022: CUMPLE (pureza 0).
- vitest dirigido: 24 archivos/225 tests (t3312, t3315, t3317..., t3455) + t1810, t3268 y 2 suites legales: 69 tests verdes (14 + 9 skipped, ver B1).

## 1. Commit 5bf48aa
Existe; mensaje "feat(022): aviso de IA lee de /admin ... (ai-consent 0.2.0)"; 11 archivos, ninguno en claude/**, .claude/**, scripts/logos.py, FotosSugerencias/ ni .env. Trailer Co-Authored-By presente (INFO-1: dice "Claude Haiku 5.5", la directriz de sesion indica Sonnet 5.5; cosmetico, sin reescribir).

## 2. Paso 2a cupo diario
- (a) Sin evasion: el envio incrementa el contador (ai_usage OWNER, sug:<userId>, CALL, dia Bogota, tope 1.000.000) dentro de la misma transaccion tras lockUser; dailyUsed = max(contador, filas vivas); borrar no baja el contador. Prueba t3312 nueva: 2 enviados, 1 borrado, tercero 429 ERR-SUG-DAILY-LIMIT y dailyRemaining 0. Verde.
- (b) deleteOwner: memoria filtra subjectKey === userId o sug:userId; SQLite usa IN (?, 'sug:' || ?) con 2 parametros; PG usa IN ($1, 'sug:' || $1) parametrizado (sin interpolacion: segura contra inyeccion). Riesgo solo de inferencia de tipo de $1 en PG (BAJA-1: sin prueba ejecutada, las pruebas PG de t3268 estan skipped sin base).
- (c) AI_USAGE_RETENTION_DAYS = 35 y purgeBefore por dia: el contador (clave por dia) se purga a los 35 dias; cubre el uso diario.
- (d) ai_usage solo guarda scope/subject_key/day/kind/count/cost_micros; el contador no escribe texto (INV-022-004/012 intactos).
- BAJA-2: ninguna prueba cubre que deleteOwner elimine la clave sug:<id> (t3268 solo prueba la clave del usuario). Verificado por lectura en memoria/SQLite/PG; recomendado agregar caso en t3268.

## 3. Paso 2b textos
- Quitados: "Segun la documentacion oficial de Google Cloud, " (ai-consent-view y privacy-content), aviso visible de LegalLayout.tsx y 4 notas "(pendiente de validacion legal)" tras {jurisdiction} (privacy x2, terms x2).
- Sin tocar contratos APPROVED (git diff de specs/ y .specify vacio) ni datos personales (solo textos y plantilla {jurisdiction}).
- Permanecen: validationStatus PENDING_LEGAL_VALIDATION (legal-documents.ts, LegalReferencePanel), nota de respaldos (privacy l.250) y plazo de respuesta (l.273), edad, licencias, responsabilidad. Riesgo registrado: J1-J5 sigue como condicion previa de publicacion (INFO-2: el texto visible al usuario ya no avisa; la condicion queda solo en el proceso, decision de Neo).
- INFO-3: nuevo texto visible "N sugerencias al dia" (dailyQuotaNote) leido del servidor, probado en t3315.

## 4. Fixtures legal-013
privacy/terms-baseline.html regeneradas (1 linea cada una) coinciden con el render: t1810 y suites legales verdes.

## Hallazgos
BAJA-1 PG sin prueba ejecutada de 'sug:' || $1. BAJA-2 falta prueba de deleteOwner con sug:. INFO-1 trailer Haiku. INFO-2 aviso legal visible retirado (J1-J5 vigente). INFO-3 texto de cupo.
Sin ronda adicional (CLAUDE.md 7.3).
