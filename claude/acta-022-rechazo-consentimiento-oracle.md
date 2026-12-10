# Acta /oracle 022 — revalidacion corta 954481c + e568fd2 (2026-12-09)

Veredicto: CUMPLE CON ESCALADA (1 ALTA de producto/spec para Neo; 0 CRIT; 0 MEDIA; 1 BAJA; 2 INFO).

## Verificacion en disco
1. Commits 954481c y e568fd2 existen; 8 archivos (src 5, tests 3). Cero archivos de claude/, .claude/, FotosSugerencias/, scripts/logos.py, .env; git diff sobre specs/ y .specify/ vacio. Trailer: ambos dicen "Co-Authored-By: Claude Haiku 5.5" (la atribucion vigente de la sesion es Sonnet 5.5) -> INFO-1.
2. parseAssistantOutput(raw, system, refusalText?): esquema cerrado (2 claves, tipos) se exige antes de todo; lo inutilizable (vacio, largo, eco) con refused=true y refusalText definido devuelve el texto fijo (200, refused=true); con refused=false o sin refusalText devuelve null (503). echoesPrompt y WINDOW intactos; el sobre INV-022-011 no se toco. El answer del modelo se descarta, el eco nunca llega al cliente. Contabilidad: refused=true libera la unidad de preguntas (cuota no baja) y consume tope de rechazos (REQ-IAD22-010). Ambos casos de uso (owner y veterinario/compartido) pasan su REFUSAL_TEXT.
3. El texto fijo es una constante del servidor (REFUSAL_TEXT), no del modelo; no revela sobre ni prompt; la regla de dominio (localGuard, cuotas, tope de rechazos) no se evade: sigue contando rechazos. Sin hallazgo.
4. Sugerencias: consent!==null && granted===false => blocked; textarea y Enviar disabled, burbuja SUGGESTION_CONSENT_FIRST ("primero acepta el aviso de IA"), aria-describedby enlazado. Con granted=true o consent null el flujo no cambia; la cuota sigue con su propio mensaje; contenido del mensaje del operador igual (solo se quita max-w-prose).
5. CONTRADICCION: REQ-SUG22-005 (spec.md l.139, aprobado) dice "rechazarlo no impide enviar la sugerencia, solo la deja sin clasificar"; REQ-SUG22-004 y D22-16 igual (sin consentimiento queda Otro/UNCLASSIFIED). El texto visible del aviso (SUGGESTIONS_NOTICE_LEGAL_LEAD: "Si no aceptas, puedes enviarla igual; solo no se analiza con IA") ahora es falso en pantalla.

## Hallazgos
- ALTA-1 (escalada a Neo, no corregida): e568fd2 bloquea el envio sin consentimiento, contra REQ-SUG22-005/004 y D22-16. Fue orden de Neo (B), por lo que requiere enmienda formal del spec (REQ-SUG22-005, D22-16, regla de no bloquear) y de tests T3315 ya aprobados, y corregir SUGGESTIONS_NOTICE_LEGAL_LEAD (copia visible ya incoherente). Server sigue aceptando envios sin consentimiento (el bloqueo es solo de UI): decidir si tambien se endurece en API. Decision y firma son de Neo.
- BAJA-1: el flujo del veterinario (AskSharedAssistantUseCase) no tiene prueba de integracion propia del rechazo-vacio/eco; solo lo cubre la unitaria de dominio compartida.
- INFO-1: trailer Co-Authored-By "Claude Haiku 5.5" distinto del indicado en la sesion.
- INFO-2: logs de NotificationCenter en t3315 son ruido preexistente, tests verdes.

## Gates etapa 1
tsc --noEmit OK; vitest dirigido (ai-domain-022, t3269b, t3315, t3269) 70 + 29 verdes; verify-oracles CUMPLE (0 debiles); verify-traceability --feature 022 CUMPLE. test:gate no ejecutado.
