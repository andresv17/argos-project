# Acta /oracle — Feature 015 Bloque B cierre (T2020..T2026, GH #97) — 2026-11-29
HEAD verificado: 98ed44e (995cebc, 40b5d54, f06ab9d, e03c177, 9eb1051, f576919 presentes). Sin ediciones en src/, tests/ ni specs/.

Veredicto: CUMPLE CON RESERVAS. 0 CRIT / 0 ALTA / 0 MEDIA / 4 BAJA (+2 INFO). Bloque B puede pasar a REVIEW (T2027 lo cierra Neo; sin [x] ni APPROVED).

## Gates etapa 1
- npx tsc --noEmit: rc=0
- vitest dirigido (t2021, t1676 x2, t2011 x2, session-client, no-unstable-default-api-prop, ui-invitation-logs.security): 8 archivos / 93 tests, rc=0
- e2e `tests/e2e/ficha-qr-015 --project=chromium` (puertos aislados 3917/5917, env de /private/tmp/claude-501/e2e-env.sh): 7/7 verdes, rc=0
- verify-oracles: rc=0 (738 archivos, 0 débiles). verify-traceability --feature 015: rc=0 CUMPLE. test:gate NO ejecutado (§7).

## Verificación por punto
1. Selector: phone-e164.ts puro (sin red/DOM), 9 opciones en el orden del acta (phone-e164.ts:21-31), fieldset/legend, labels y autoComplete tel-country-code / tel-national / tel, error role=alert + aria-invalid + aria-describedby (AccountPhone.tsx:55-107), «Otro país» con missing-plus. Validación de cliente solo normaliza y detecta prefijo repetido/no dígitos (EDGE-015-005/006); longitud y país los manda el servidor. Sin duplicar lógica de negocio. OK.
2. savePhone (AccountPhone.tsx:127-146): await refresh(); ok:false o excepción -> «Teléfono guardado. No pudimos actualizar tu cuenta; recarga…» (texto literal del acta, emergency-texts.ts:35); div role=status siempre montado (AccountPhone.tsx:99). AccountPage.tsx:507,516 pasa refresh. OK.
3. Vista previa: `<img src=data:…>` alt literal (EmergencyCard.tsx:99-107); qrSrc=null en confirmar/regenerar/desmontar; sin blob:, new Image() ni createObjectURL añadidos (grep de diff src: solo comentario). downloadBlobAs y descargas sin tocar (H-B1). OK.
4. Tamaño: ver B-1. Aceptable.
5. Foco: openFormRef + useEffect(focusOpenForm) en EmergencyCard.tsx:236-263; Button con forwardRef (Field.tsx:213-246) sin cambiar props públicas. Sin setTimeout/listeners. e2e verifica toBeFocused. OK.
6. Impresión A6: e2e 1 página 105x148 mm (+-1) a 320/1024/1280 y nombre de 50 car.; styles.css no tocado. Ver B-2, B-3, I-1.
7. INV-AUTH2-002: grep sobre el diff de src (setTimeout|setInterval|addEventListener|visibilitychange|onBecameVisible|requestAnimationFrame|localStorage|sessionStorage|blob:|new Image|createObjectURL) = solo 1 coincidencia, un comentario. Cero nuevas. ui-invitation-logs.security verde. OK.
8. Props api: AccountPhone.tsx:156 y EmergencyCard.tsx:225 usan `api?: EmergencyApi` con useMemo; ningún `api = create*Api()` por defecto. no-unstable-default-api-prop verde. OK.
9. Límite declarado: e2e solo chromium (no Safari/Firefox); la impresión nativa (diálogo) no se ejercita.

## Hallazgos
- B-1 BAJA (desvío aceptable, documentado): EmergencyCard.tsx:96,99 — panel p-3 lg:p-4 y marco p-1 lg:p-4 en lugar de los 16 px de marco del acta §3. Motivo: a 320 px la imagen medía 152 px (<180 mínimo duro NFR-015-001). El SVG (qr-encoder.ts:314-320) ya trae zona de silencio de 4 módulos (QR_QUIET_ZONE=4, rect blanco); con v6 41x41 +8 = 49 módulos y 192 px = ~3,9 px/módulo, ~15,7 px de zona de silencio interna + 4 px de marco ≈ 20 px, equivalente a los 16 px pedidos. Escaneabilidad conservada; la zona de silencio blanca de REQ-QR15-003 se cumple por el SVG. Propuesta: aceptar y anotar en el acta de sati. Salvedad: t2021:186 aserta clases CSS (frágil), BAJA. Decisión de Neo/Morpheus.
- B-2 BAJA: el control negativo (sin printing-qr = varias páginas) que cita el log de keymaker NO está en tests/e2e/ficha-qr-015/ficha-qr-015.spec.ts (7 tests, ninguno lo contiene). Verificado ad hoc que inspectPdf discrimina (HTML de 3000 px = 3 páginas), pero no queda en repo. Sugerencia: añadirlo en un test o anotar.
- B-3 BAJA: ficha-qr-015.spec.ts:57 `.click().catch(() => page.goBack())` tolera fallo de navegación y lo oculta; y el e2e añade body.printing-qr a mano (spec:~86) en vez de pulsar «Imprimir hoja A6» (por no abrir el diálogo nativo). Cobertura real del manejador de Imprimir = unit, no e2e.
- B-4 BAJA: spec de sati/tasks: el acta §4 pedía nombre de 60 car.; el e2e usa 50 (máximo de la API, spec.ts:102). T2025 en tasks.md NO menciona 60 (grep 0), así que no hace falta corregir tasks.md; solo anotar el desvío del acta sati (se anota aquí).
- I-1 INFO: acta §3 pedía dos columnas a >=1024 px; la implementación es una columna (EmergencyCard.tsx:96-109). Sin impacto en REQ/NFR.
- I-2 INFO: useEffect con setFocusOpenForm(false) dentro (EmergencyCard.tsx:258-263) es un patrón válido pero setState-en-efecto; sin riesgo.

## Estado
tasks.md sin marcar. Pendiente de Neo: T2027 [x], decidir B-1 (aceptar desvío) y B-2 (añadir control negativo o no).
