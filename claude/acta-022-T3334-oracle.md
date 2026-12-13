# Acta T3334 [AUDIT] /oracle — F2 clasificador de Sugerencias (driver fake) — 2026-12-08
Commit db72898 (rama 022-integracion-llm-ia-pulido). Etapa 1. No se modifico codigo ni se marco [x].

## Gates (ejecutados)
tsc --noEmit rc 0; vitest suggestions-ai 2 archivos / 17 pass (9 unit + 8 integ); verify-oracles 1126 archivos, 0 debiles; verify-traceability --feature 022 CUMPLE (pureza 0); verify:notice rc 0 (sin PENDIENTE).

## Veredicto: CUMPLE (0 CRIT / 0 ALTA / 0 MEDIA; 3 BAJA, 3 INFO)

## Puntos auditados
1. INV-022-001: puerto cerrado {text,model,signal} (embedding.port.ts:8-13); user = solo texto delimitado + id/titulo de candidatos (domain/suggestion-classifier.ts:73-76); espias con capturePayloads en integ (:58). OK.
2. Consentimiento SUGGESTIONS vigente antes de embed/complete (use-cases/suggestion-classifier.ts:53, antes de :71). Test sin consentimiento sin llamadas. OK.
3. Sin reintento: una llamada por etapa; AbortController 6 s (:63-64, domain:11); tests de 1 sola llamada y de timeout. OK.
4. Tope 500 (domain:13,51) y 5 candidatos >= 0,6 (domain:14,16,54-62): unit. OK.
5. Respaldo Otro / grupo propio / UNCLASSIFIED (domain:86); parse con esquema cerrado (domain:89-105); si result nulo no se escribe nada salvo costo y vectores refrescados (:114). OK.
6. Escritura condicionada en una transaccion: verifica sugerencia viva, autor y grupo propio (:115-117); target borrado/fusionado cae a grupo propio; test de borrado durante la llamada. OK.
7. Real inactivo: model null con realDriver (:55) y sin puerto (:49) => NOT_ANALYZED sin llamada; el compositor real no inyecta embedding (ai-composition.ts, solo rama fake). Test cubre. OK.
8. Sin adaptador a Gemini API para Sugerencias (los adaptadores gemini-api existentes son de escenas, previos). OK.
9. Costo se suma a 'SUGGESTIONS' (:109) y tope USD se consulta antes (:57,41-44); con tope null y driver real no se llama. OK, ver B-02.
10. Re-embedding con textos vivos de listByGroups, max 3 por clasificacion (:77-91, domain:19); test de dimension distinta. OK.

## Hallazgos
| ID | Sev | Ubicacion | Detalle |
|---|---|---|---|
| B-01 | BAJA | use-cases/suggestion-classifier.ts:70-100 | Tras el timeout `work` sigue vivo (solo se abandona via Promise.race); un rechazo tardio de `work` seria unhandled rejection y result/cost pueden mutar tras la lectura. Con fake y adaptadores que respetan signal es inocuo; anadir `work.catch(()=>{})` y congelar cost/result al abortar antes de pasar a real. |
| B-02 | BAJA | tests/integration/.../clasificador-022.spec.ts | No hay prueba directa de tope USD excedido (usdAllows, :41-44) ni de tope null con driver real; la rama esta sin oraculo. |
| B-03 | BAJA | use-cases/suggestion-classifier.ts:53 vs :108-126 | El consentimiento se verifica una vez al inicio; una revocacion durante la llamada (max 6 s) no se revalida al escribir. Ventana minima; decidir si basta. |
| I-01 | INFO | domain:59, :74 | Titulos de grupos (generados de texto de otros usuarios) viajan como candidatos: sin PII estructurada, pero un usuario podria escribir PII en su texto; mitigado por consentimiento y aviso. |
| I-02 | INFO | fake-ai-assistant.adapter.ts (titulo slice 60) | Un texto con `<`/`>` produce titulo rechazado por parse => UNCLASSIFIED; solo fake. |
| I-03 | INFO | src/application/use-cases/suggestion-classifier.ts:55 | `FAKE_MODEL` fijo cuando embeddingModel es null con fake: coherente, pero el valor guardado de ai.embedding_model no se ejerce en fake. |

## Notas obligatorias
- Paridad PG de F2 NO ejecutada (sin TEST_DATABASE_URL): las suites contra PostgreSQL quedan omitidas; solo se valido sobre repositorios en memoria.
- El driver real de embeddings NO esta verificado ni implementado: no existe adaptador Vertex de embeddings; ai.embedding_model sigue sin verificar. Verificacion real = pendiente Nivel 2 / Neo.
- Trinity: el clasificador no cambia superficie HTTP (solo `analysis` ya existente), no se requiere revalidacion segun T3334 salvo criterio de Morpheus.
