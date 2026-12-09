# Enmienda `suggestions` 0.6.0 — Sugerencias requieren consentimiento de IA (D22-18) — `APPROVED` (Architect 2026-12-09; aprobado por Neo (Nivel 2) 2026-12-09)
Aditiva MINOR sobre `suggestions` 0.1.0..0.5.0 (intactos). Archivo: `openapi/suggestions-0.6.0.openapi.yaml`. **No compilado** (`/keymaker`, tras la firma).

## Texto anterior → texto nuevo (obligatorio citar)
- **D22-16** (antes): «sin consentimiento vigente no hay llamada al proveedor» y «Rechazarlo **no** impide enviar una sugerencia; solo desactiva la clasificación/agrupación con IA.» → **D22-18** (nuevo): sin consentimiento de IA vigente **no se puede enviar** (UI deshabilitada y servidor `403`); el consentimiento es el único de IA (`ai-consent` 0.1.0).
- **REQ-SUG22-004** (antes, parte): «Sin consentimiento vigente (D22-16), ante fallo, tiempo agotado (6 s) o JSON inválido, la sugerencia queda `Otro`, en grupo propio y `UNCLASSIFIED`.» → «Ante fallo, tiempo agotado (6 s) o JSON inválido…» (se **elimina** «Sin consentimiento vigente»: ese caso ya no llega a clasificar porque no se envía).
- **REQ-SUG22-005** (antes, parte): «rechazarlo **no impide enviar** la sugerencia, solo la deja sin clasificar.» → «sin consentimiento de IA vigente **no se puede enviar** (REQ-SUG22-017); el aviso lo da el flujo único de IA.»
- **Contrato `suggestions` 0.1.0** (antes): «se retiran `ERR-SUG-CONSENT-REQUIRED` (403) y `requireAnalysis`: enviar sin consentimiento siempre guarda con `201`» → código **nuevo** `ERR-SUG-AI-CONSENT-REQUIRED` (403); `requireAnalysis` sigue retirado.
- **Aviso** `SUGGESTIONS_NOTICE_LEGAL_LEAD` (antes): «Si no aceptas, puedes enviarla igual; solo no se analiza con IA. Más detalle en los» → deja de ser verdadero; reemplazo propuesto en `ai-notice-unified.md` §3 («Las sugerencias se clasifican y agrupan con inteligencia artificial, por eso necesitas activar las funciones de IA. Más detalle en los»).

## Cambio de contrato
`createSuggestion` gana `403 ERR-SUG-AI-CONSENT-REQUIRED` (orden: tras `422` de forma, antes de límites). Nada se guarda ni se consume. Sin campos ni operaciones retirados.

## Condiciones de `/rama` T3432 incorporadas (`APPROVED`, 2026-12-09)
- **C5.3 — operación nueva `deleteMySuggestion`** (`DELETE /api/suggestions/mine/{suggestionId}`, REQ-SUG22-018, aditiva MINOR): el usuario borra una sugerencia propia (texto y vector). Grupo sin autores = borrado completo; con otros autores se anula `embedding` y título generado (misma regla que REQ-SUG22-012). `204`; `404` uniforme si no es propia; responde con la función apagada o sin consentimiento. **Descartable por Neo en la firma 3** (derivada (h)); si se descarta, `/rama` reabre C5.3.
- **C5.1**: el retiro del consentimiento (`ai-consent` 0.1.0) anula `embedding` y título generado de los grupos con sugerencias del usuario; texto y `public_title` se conservan (derivada (e)).
- **C5.2**: texto «Tus sugerencias ya enviadas se conservan hasta 12 meses, salvo que las borres o elimines tu cuenta» en el aviso y en la confirmación de retiro (`ai-notice-unified.md`).
- **C5.4 / J3**: base jurídica de conservar sugerencias tras el retiro = condición previa de publicación en producción (D22-21).

## Firma pendiente (Neo, Nivel 2)
Ver firma 3 en `tasks.md` T3431 (resumen en el bloque «Resumen para la firma de T3431»).
