# Veredicto /oracle — Revalidación corta: _PREV (H-R4-A/B), Política §9/§12 y fallos preexistentes — Feature 023 (2026-12-11)

Alcance: commits 6a2f71b, 4254a13, 0ffb779, 7b7bca6, cec3660. Sin cambios de código. Compuertas etapa 1.

## Veredicto: PASS (0 CRIT, 0 ALTA, 0 MEDIA, 0 BAJA, 3 INFO). B-R4-ORA-01 queda CERRADO en código.

## Gates
- `npx tsc --noEmit`: 0 errores (el error ajeno preexistente de ui-invitation-logs ya no aparece).
- vitest dirigido (maxForks 2): 13 archivos, 125/125 (t3761 api y repos, t3765, t3764, t3752, t3753, t1810, t3519, t2651, ui-invitation-logs.security, presentation-architecture, tests/integration/presentation).
- `verify-oracles.sh`: CUMPLE (1226 archivos, 0 débiles). `verify-traceability.sh --feature 023`: CUMPLE, pureza 0.
- Sin test:gate ni suite completa.

## Verificación por punto
- (a) PASS. `_PREV` solo por entorno: `src/infrastructure/config/email-lists-config.ts:17-21,57-70`. `.env.example` (+5 líneas, comentadas) solo nombres, sin valores. `readPrevious`: versión obligatoria con la clave, distinta de la vigente, clave >=32 ASCII visibles, distinta de la vigente y de audit, invite y demás claves; errores sin revelar el valor. Sin `_PREV` devuelve null.
- (b) PASS. `src/domain/email/unsubscribe-token.ts:60-70` acepta `v<vigente>` o `v<anterior>`; cualquier otro fallo devuelve null (404 uniforme intacto, `email-lists.ts:99-100,125-126`). El firmado usa solo la vigente (`email-lists.ts:83`, `this.key()`; el servidor pasa `() => emailLists.unsubscribeKey`).
- (c) PASS. `RepositoryEmailSuppression.isSuppressed` (`email-lists.ts:60-70`) consulta la huella vigente y, si hay `_PREV`, la anterior, con el mismo alcance (`hardOnly`). Cableado en `server.ts:273` con `() => emailLists.previousSuppressionKey`.
- (d) PASS. t3761 api: 204 con `_PREV` (y vigente), 404 sin `_PREV` sin bajar nada, supresión con clave anterior bloquea con `_PREV` y se olvida sin él. t3765: config (ausente, versión faltante, igual a vigente, clave repetida o corta) y verify con/sin previous.
- (e) PASS. `privacy-content.ts:233` ahora «No procesamos pagos ni suscripciones. Existe una lista opcional de Novedades…»; sin «no enviamos boletines» en ningún texto legal. `privacy-content.ts:316` punto «Lista de Novedades» dentro del bloque BORRADOR; el aviso (`:310`) pasa a «seis puntos» y sigue declarando el retiro en T3808 (T3808 abierta `[ ]` en tasks.md:73). Versión legal 0.2.0 sin cambio (`legal-documents.ts:25,33`). Huella de t3519 y fixture `privacy-baseline.html` actualizados y verdes (t1810, t3519).
- (f) PASS. `ui-invitation-logs.security.spec.ts:64` incluye `finder-contact-api.ts` en la lista blanca (1 ocurrencia, con nota en la línea 62). `FinderContactsPanel.tsx:14-15` sin `new Date` (`Date.parse(iso)` y `ms`); presentation-architecture verde.

## Hallazgos
### INFO
- **I-PREV-01** `email-lists-config.ts:~69` la lista prohibida de `PREV` de baja no incluye la clave `PREV` de supresión (la de supresión sí excluye la de baja `PREV`). Asimetría menor; con claves aleatorias es inocua. No requiere acción.
- **I-PREV-02** La ventana de rotación depende del runbook: `_PREV` debe retirarse tras la ventana (enlaces de baja viejos y supresiones de la huella anterior siguen valiendo mientras exista). Anotar en T3774/runbook de despliegue; la supresión solo se consulta con la anterior, no se re-escribe con la nueva (límite aceptado de diseño).
- **I-PREV-03** Texto de Política §9/§12 sigue siendo BORRADOR sujeto a la firma de Neo en T3808 antes de T3624; este acta no lo aprueba (Nivel 2).

## Pendientes heredados (sin cambio)
M-R4-02 (condición R5), H-R4-C (exclusión de logs de `?token=`, T3774), B-R4-ORA-02 (trustProxy), T3808 y T3624 de Neo.

Sin [x], sin push, sin logos.json.
