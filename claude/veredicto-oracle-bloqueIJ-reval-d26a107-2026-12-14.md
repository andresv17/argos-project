# Veredicto /oracle — Revalidacion corta Bloques I y J (commit d26a107) — 2026-12-14

Veredicto: Bloque J = PASS. Bloque I = PASS CON CONDICIONES (solo H-X-01 abierta, ajena al codigo de I/J, conflicto de spec que decide Neo).

## Verificaciones
1. J-01 CERRADA. ADMIN_NOTIFICATION_DESTINATIONS esta en src/presentation/admin/admin-notification-destinations.ts:9 (tipado con AdminSectionId). src/presentation/web/notification-destinations.ts ya no contiene «/admin» (grep vacio). t1235 (tests/integration/api/t1235-portal-admin-ui-009.api.spec.ts) 8/8 verde.
2. J-04 CERRADA. t4096:38-58 acota scroll-mt a la etiqueta del elemento con el id del titulo; sin aserciones tautologicas (checked === 3); cruza la matriz con NOTIFICATION_TYPE_CATEGORY y NOTIFICATION_TARGET_KINDS (t4096:59-64); EDGE-024-016 probado con resolveNotificationTarget (ancla/uuid/destino inexistentes y null -> NEUTRAL). 10/10 verde.
3. I-01 CERRADA. t4082:25-40 invoca AboutPhoto, dispara el onError real de la imagen, vuelve a llamar y exige null (figura, imagen y pie desaparecen); sin regex para ese comportamiento. Mock de useState: ACEPTABLE, no exige jsdom ni dependencia nueva (no hay decision de Neo pendiente por esto). Limite (INFO-1): no prueba el cableado real de React (re-render), solo la logica del componente; suficiente para EDGE-024-015. 3/3 verde.
4. H-X-01 SIGUE ABIERTA, sin cambios en help-copy.ts desde cd2be7e (git diff vacio). Conflicto bien descrito: tests/unit/presentation/t3241-manada-terms-022.spec.ts:83 falla por src/presentation/web/help-copy.ts:33 («Gestionar Manadas», literal del Anexo 2 de 024) contra SC-022-005 (sin «Manada» como termino de hogar); t4037-ayuda-unica-024.spec.ts:45 exige ese texto palabra por palabra (verde). No se puede cerrar sin decidir cual spec prevalece: decision de Neo/Morpheus (enmienda al Anexo 2 o excepcion en t3241). No se toco.
5. Sin cambios en contratos, src/generated, legal/** ni privacy-content.ts (d26a107 solo toca 2 src, 2 tests y bitacoras). Arbol src/specs/legal limpio.

## Gates
- npx tsc --noEmit: OK (0 errores)
- vitest t1235, t4096, t4082, t2058, t4037: verdes (8+10+3+24+8 = 53). t3241: 6/7 (1 fallo = H-X-01, documentado, sin tocar).
- verify-oracles.sh: CUMPLE (1302 archivos, 0 debiles; pureza 0)
- verify-traceability.sh --feature 024: CUMPLE

## Hallazgos por severidad
CRIT 0 | ALTA 0 | MEDIA 1 (H-X-01, heredada, pendiente de decision) | BAJA 0 | INFO 1 (INFO-1 mock de useState).

RECOMENDACION: Morpheus escala H-X-01 a Neo (conflicto spec 022 vs 024 Anexo 2). I y J pueden pasar a REVIEW; [x] es de Neo.
