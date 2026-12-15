# Veredicto /oracle — Feature 024, Bloques E (fix e) y F (T4010..T4016) — 2026-12-14

Alcance: commits 3450415, 9192017, e03e069 (worktree ~/argos-wt-024, rama 024-pulido-ux-gestion-admin). Etapa 1 de compuertas. Sin [x], sin APPROVED, sin editar codigo.

## Veredicto: PASS CON CONDICIONES

## Gates (etapa 1, ejecutados por /oracle)
- npx tsc --noEmit: exit 0, sin errores.
- vitest dirigido (t4011, t4013, t4016, t3995, t1120, t3772, t3715, schema-parity, sqlite-repositories, postgres-pool, t831, postgres-repositories-part3): 16 archivos, 257 passed, 2 skipped (PG en vivo sin TEST_DATABASE_URL), 0 failed.
- verify-oracles.sh: 1291 archivos, 0 oraculos debiles, CUMPLE.
- verify-traceability.sh --feature 024: CUMPLE (39/152 trazados; spec->tasks 138/138; pureza 0).

## Verificacion por punto
1. Criterios: T4010 (6 claves en EMAIL_DELIVERY_KEYS, fila editable con Guardar; sin permiso solo lectura), T4012 (cuenta atras contra instante absoluto, limpieza al desmontar, anuncio sr-only solo al empezar y terminar), T4014 (PARAMETER_HELP, 18 claves), T4015/T4016 (ver 3 y 4) cumplen. T4011/T4013/T4016 existen y pasan.
2. Sin [x] nuevos en specs; cero cambios en specs/**/contracts/**, src/generated/**, legal/** ni privacy-content.ts (git diff 45bc5e6..e03e069 vacio para esas rutas).
3. Reserva atomica: claim = `UPDATE registration_summary_state SET next_due_at=NULL, pending_count=0 WHERE id=1 AND next_due_at=?` (SQLite changes===1; PG rowCount===1; memoria compara y limpia). Un solo ganador por vencimiento. hold usa upsert con COALESCE (primer vencimiento gana). El aviso inmediato consume lo retenido (claim tras enviar). Test "no duplica" lanza dos runRegistrationSummary con Promise.all: solo uno true; 2 correos en total.
4. Desviacion T4015: data-model.md:42 y plan.md ADR-024-09 dicen reserva en notification_email_dispatch; se implemento CAS en la fila de estado. No rompe ningun contrato (contracts/ intacto; la tabla es interna, sin API ni esquema publicado) y el architect ya la aprobo (registro 2026-12-14). Garantia equivalente o mejor (una sola sentencia atomica, sin tabla extra). Pide erratum documental.
5. Oraculos: T4013 es fuerte (reloj simulado, 59 decrementos uno a uno, conjunto de anuncios == solo START, READY al final, limpieza al desmontar, salto de reloj, 429 corto y largo, doble pulsacion). T4016 fuerte (estado en BD, texto sin PII, dos barridos, sin retenidas, pendientes decididas, aviso tardio). T4011 razonable pero acotado a render estatico.

## Hallazgos
- MEDIA-1 (condicion): erratum pendiente en specs/024-pulido-ux-gestion-admin/data-model.md:42 y plan.md (ADR-024-09) que aun dicen "notification_email_dispatch"; el codigo difiere. Corregir el texto (architect, Nivel documental; data-model no es contrato) antes del cierre.
- BAJA-1: T4011 no prueba el viaje guardar->PUT->recarga ni 320/1280 px distintos (render estatico unico); el guardado reutiliza EmailField de 023 (cubierto por t3772). Aceptable; la prueba [HUM] de Neo cubre responsive.
- BAJA-2: src/application/use-cases/admin-pending-notice.ts (runRegistrationSummary): el claim consume el resumen antes de verificar params.enabled/pendientes/envio; un fallo de entrega pierde ese resumen. Coherente con la politica "nunca mas de un aviso por intervalo" y documentado; solo anotar.
- BAJA-3: lastNoticeAt sigue siendo memoria por proceso; con varias instancias el aviso inmediato puede salir por instancia (preexistente 023). El resumen si es seguro entre instancias.
- INFO-1: PG 0081 no verificada en vivo (declarado en el archivo); paridad de esquema verde.
- INFO-2: AccountEmailVerification.tsx comentario antiguo citaba INV-AUTH2-002 como prohibicion de temporizadores (en realidad es vigencia de sesion); ya retirado en el diff. Sin accion.
- INFO-3: T4014 pide revision de lenguaje por /neb; no hay evidencia en disco. Pendiente operativa.
- INFO-4: fix e (3450415): role=status movido a div interno dentro de main, aserciones nuevas en t3995; correcto y contenido.
- Sin CRIT ni ALTA.

## Condiciones para cierre
1. Erratum de data-model.md:42 y plan.md ADR-024-09 (MEDIA-1).
2. Revision de lenguaje de /neb sobre PARAMETER_HELP (INFO-3).
3. Neo firma [x] y pruebas [HUM]; gate de cierre solo al final de la feature.
