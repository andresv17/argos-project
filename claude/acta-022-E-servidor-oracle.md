# Acta /oracle — Feature 022, Bloque E (#27), PARTE DE SERVIDOR (T3263..T3269, T3272 servidor)
Fecha 2026-12-07. HEAD f5f17e1 (25aeb2e solo docs). Auditoría forense en disco; sin edición de src/tests/specs. Sin commit.

## Gates literales
- `npx tsc --noEmit`: exit 0.
- `npx vitest run tests/unit/ai tests/security/ai-assistant-022.security.spec.ts tests/integration/api`: 102 archivos, 1293 tests, 0 fallos.
- `bash scripts/verify-oracles.sh`: 1087 archivos, 0 oráculos débiles, CUMPLE.
- `bash scripts/verify-traceability.sh --feature 022`: CUMPLE (93/93 IDs propios mapeados; pureza 0 violaciones).
- Extra: `tests/integration/contracts` completo 24 archivos / 629 tests verdes; `gates-004.spec.ts` 12/12 en HEAD y en el baseline 5aa6915 (worktree temporal, eliminado). Sin test:gate, sin Docker, sin llamadas reales.

## Veredicto: CUMPLE CON ESCALADA (sin CRIT/ALTA vigentes; 3 MEDIA, 4 BAJA/INFO; 3 decisiones para Neo)

## Verificación por punto
1. Contrato: 4 rutas exactas (POST /api/pets/:petId/assistant, GET /api/assistant/status, GET/POST /api/assistant/consent), ninguna fuera de contrato; `deps.ai` indefinido => rutas no existen (404 del servidor). Apagado: ask/consent 404 ERR-AI-DISABLED, status 200 enabled=false (derivada c). Orden (d) respetado (404 apagado -> acceso -> 422 -> 403 consentimiento -> guardia -> 429 -> proveedor -> 503). ERR-AI-* y ERR-AI-NOTICE-OUTDATED (400) presentes en v44; READER 403 ERR-ACC-FORBIDDEN, sin relación 404 ERR-PET-NOT-FOUND, probados en t3269. no-store, referrer-policy y nosniff en todas las rutas. OK.
2. Driver real: `AI_REAL_DRIVER_ACTIVATED=false` (const, probado); `ARGOS_AI_DRIVER` por defecto `fake`; `real` lanza al arrancar mientras no esté activado. Adaptador Vertex: host `us-central1-aiplatform.googleapis.com` único, región de lista cerrada, modelo por regex, `redirect:'error'`, sin reintento, sin SDK, sin `generativelanguage` (grep limpio; guarda-driver-real-escena-006 ampliada exige que solo 2 archivos nombren el host). Pruebas con `fetch` inyectado; cero red. OK.
3. Parámetros ai.* (T3267): `ai.owner.enabled` solo `'true'` lo enciende (fila ausente = apagado); `ai.model`, `ai.embedding_model` y `ai.monthly_usd_cap` = null; modelo validado por forma. Ver M-1, M-2, M-3.
4. Persistencia (T3268): migraciones PG 0052/0053 y SQLite 0056/0057 aditivas, sin ALTER/DROP, numeración libre y paridad verificada en schema-parity. `ai_consents` FK users ON DELETE CASCADE en ambos motores. `deleteOwner` invocado en account-use-cases (L298) y probado; `purgeBefore` (35 días) cableado en ai-maintenance/maintenance-use-cases. Consumo atómico UPDATE ... WHERE count < max; prueba de 40 concurrentes con tope 20. PG real OMITIDA sin TEST_DATABASE_URL: **PENDIENTE DE /link, no es verde**. Ver M-3 (day TEXT).
5. Seguridad/privacidad: IDOR (ajena = inexistente, mismo cuerpo salvo instance; hogar LEFT/REMOVED; dueño degradado) con 404 idéntico y 0 llamadas al proveedor. Prompt por lista blanca: sin nombre, microchip, veterinario, clínica ni ids de archivo (prueba de dominio con centinelas de veterinario/clínica/archivo; prueba HTTP con ids, nombres, hogar, usernames, microchips). Centinela ausente de logs (nivel trace), cuerpos de error y volcado completo de la BD; fallo del proveedor devuelve cuota y no deja gasto. Texto de notas hostil neutralizado (`<`,`>` -> ‹ ›) y delimitado. Web storage del navegador/logs de cliente NO cubiertos (UI T3270 pendiente; declarado por el keymaker, correcto).
6. Oráculos: nuevos son fuertes (igualdades exactas de [status, code, llamadas], volcado de BD, bordes de cuota). Modificaciones a pruebas antiguas (sqlite-repositories, schema-parity, postgres-pool, part3, t831, t3112, t3156, guarda-driver-real, codegen-drift): solo actualizan conteos (61->63 tablas, 47->49 claves, listas de migraciones y slices desplazados por 2) y añaden v44 a la lista de exclusión del codegen; la guarda de driver conserva la regla (lista cerrada de archivos que nombran el host, exactamente una clase Vertex/Gemini por archivo) y solo admite el nuevo adaptador. No debilitan nada de más.
7. Regresión gates-004: los 4 fallos reportados NO se reproducen: 12/12 en HEAD y 12/12 en 5aa6915 (anterior al bloque E); suite de contratos completa verde. Causa probable: flake por carga en la corrida completa (la prueba lanza bash/compilador con timeout 180 s). No lo causa el bloque E; no es ALTA. Reconfirmar en el test:gate de cierre.
8. Gates: ver arriba.
9. T3263..T3272 siguen en [ ] (confirmado en tasks.md; solo T3262 y T3278 en [x], firmadas por Neo).

## Hallazgos
- **M-1 (MEDIA, latente hasta T3275) tope USD ineficaz con tarifas en 0**: con tarifas por defecto 0, `costMicros` = 0 y el corte USD jamás dispara aunque Neo fije `ai.monthly_usd_cap`. Con `monthlyUsdCapMicros=null` el real falla cerrado, pero con tope fijado y tarifas 0 no. Recomendación: en driver real, tratar tarifas 0 como no configuradas (falla cerrado) o exigir tarifas en el acta T3275. No bloquea (driver real apagado).
- **M-2 (MEDIA) T3267 incompleto frente a su texto**: las claves ai.* no están registradas en `admin-parameter-catalog.ts` ni se actualizaron los oráculos de conteo (t1258/t1269/t1307); la lectura es por fila con defecto del código y sin caché (relee 10 filas en cada petición; más estricto que el "≤ 60 s", pero 10 SELECT por pregunta). Aceptable porque el panel/catálogo es T3271 (enmienda DRAFT admin-ai-parameters pendiente de Neo); T3267 no debe darse por cerrada hasta T3271. Pendiente en tasks: anotar.
- **M-3 (MEDIA, documental) `ai_usage.day` TEXT vs DATE del data-model**: desviación justificada y mínima; `costOfMonth` usa `${m}-32` como cota superior de cadena, que fallaría con DATE en PG; TEXT mantiene paridad exacta y la migración está comentada. No requiere Neo (data-model no es Nivel 2): /architect debe alinear data-model.md a TEXT y a la cota por prefijo antes de cerrar el bloque.
- **B-1 (BAJA)** claves `ai.cost_input_micro_usd_per_mtok` / `ai.cost_output_micro_usd_per_mtok` fuera de AD-22-10: técnicamente necesarias para estimar USD (AD-22-10 pide "tope USD con corte") y son solo defectos 0 sin valores inventados; no son desviación de Nivel 2 (Nivel 2 = constitución/stack). Ya figuran como decisión 2 en el DRAFT de enmienda: se acepta, pendiente de que Neo decida exponerlas en /admin o dejarlas fijas (ver M-1).
- **B-2 (BAJA)** la guardia local responde 200 refused sin sumar rechazo ni consumir cuota: solo el limitador por usuario/IP la frena (sin llamada al proveedor, sin costo). Aceptable.
- **B-3 (BAJA)** la prueba HTTP de carga útil no incluye centinela de veterinario/clínica (lo cubre la prueba de dominio sobre `buildPetContext`; el servidor llama `buildClinicalSummary` con `files: []`). Sugerir un centinela en el fixture HTTP en T3273.
- **I-1 (INFO)** `ai.model` queda null (no "Flash-Lite 3.1" inicial de AD-22-10/data-model): consistente con T3271 (/link verifica disponibilidad) y D22-10; el real falla cerrado sin modelo.
- **I-2 (INFO)** con `ARGOS_AI_DRIVER=fake` (defecto) y el interruptor encendido en producción los usuarios recibirían respuestas simuladas; mitigación: el interruptor nace apagado y el panel/T3275 lo gobiernan. Recomendar que T3271 avise "driver fake" en el panel.

## Decisiones para Neo (Nivel 2 / producto)
1. (Decisión 2 del DRAFT ya abierto) ¿Exponer en /admin las tarifas `ai.cost_*_micro_usd_per_mtok` o fijarlas en código? Mi recomendación: exponerlas y exigir tarifas > 0 para activar el real (cierra M-1).
2. Confirmar que el valor inicial de `ai.model` y `ai.monthly_usd_cap` (US$ 5/mes, plan) se fijan en T3271/T3275 y no en código (estado actual).
3. Nada escala por `day TEXT` (M-3): informativo para /architect.

## Pendientes de otros roles
- /link: ejecutar la paridad PG real (TEST_DATABASE_URL) de T3268 y t3268; verificar Flash-Lite 3.1 en us-central1 (T3271).
- /architect: alinear data-model.md (`day` TEXT) y registrar claves en el catálogo con T3271.
- UI/web storage/logs de cliente: T3270, T3272 parte cliente (fuera de este alcance).
