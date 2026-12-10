# Acta /oracle 022 — Revalidación corta c4512ee, 32ea8ce, b973b04 (2026-12-09)

Veredicto: **CUMPLE** (0 CRIT, 0 ALTA, 0 MEDIA). Gates etapa 1; sin test:gate; sin cambios de código.

## Evidencia
- Commits locales presentes, 3 temas, sin claude/**, .claude/**, FotosSugerencias/, scripts/logos.py ni .env (git diff --name-only). specs/ y .specify/ sin cambios (git diff --stat vacío): ningún contrato APPROVED tocado.
- Gates: tsc 0; vitest dirigido 11 archivos / 158 pruebas verdes; verify-oracles 0 débiles; verify-traceability --feature 022 CUMPLE (pureza 0 violaciones).
- Defectos (c4512ee): ai.model=gemini-3.1-flash-lite, ai.embedding_model=text-multilingual-embedding-002, tope 5, tarifas 250000/1500000. ai.owner.enabled y ai.vet.enabled: líneas del catálogo intactas (defecto 'false'). assertAiRealReady: el valor pendiente se usa tal cual (un 0 escrito bloquea por `Number(raw) > 0`); fila guardada en 0 también bloquea; solo fila AUSENTE o ILEGIBLE cae al defecto, y solo dentro de esa función privada (el encendido sigue pasando por la validación; no hay atajo). interpretAiParameters aplica defectos solo a lectura de configuración.
- 422 (32ea8ce): `detail` solo si es string, trim, longitud 1..300; si no, genérico (SAVE_INVALID / AI_TOGGLE_BLOCKED). Se renderiza vía setMessage(text) en JSX (escapado por React), sin dangerouslySetInnerHTML. COST_CAP conserva prioridad. Prueba nueva en t1269.
- Embeddings (b973b04): host `us-central1-aiplatform.googleapis.com` y `locations/us-central1` literales; `:predict`; modelo debe estar en lista cerrada AI_EMBEDDING_MODELS + regex sin '..' (anti-SSRF); projectId validado por regex; `redirect: 'error'`; sin reintento; respuesta no-ok devuelve FAILED sin leer ni exponer cuerpo; lectura acotada a 1 MiB, vector finito ≤4096; carga útil = solo `content` (texto ya anonimizado, ≤8000 car.) + parámetros fijos; token solo en cabecera Authorization, el adaptador no registra nada (catch → FAILED; toJSON vacío; errores del cliente de metadatos con mensaje fijo sin token). Guarda 006 ampliada de forma acotada: EMBEDDING_ADAPTER exacto y una sola clase `VertexEmbedding`; la lista de archivos con `aiplatform.googleapis.com` suma solo ese archivo; las comprobaciones de Escenas (SDK, generativelanguage, implementadores del puerto de imagen) no se relajan.
- Rojos previos: en worktree desmontado en c4512ee^ fallan igual los 4 archivos (unit/absence-min-inactive-days-015 [T2073], security/t1525-registro-central-rutas-h7-011 [2 fallos], security/t2536-matriz-rol-accion-018, security/exploits/ui-invitation-logs): 5 fallos, idénticos a los de b973b04. No atribuibles a esta entrega.

## Hallazgos
- BAJA-1: los tres commits llevan `Co-Authored-By: Claude Haiku 5.5`; la atribución vigente de sesión es `Claude Sonnet 5.5`. Solo cosmético; no reescribir historia salvo orden de Neo.
- BAJA-2: el adaptador de embeddings sigue marcado NO VERIFICADO EN VIVO (formato según documentación pública; Neo verificó 200 OK de los modelos). Pendiente: prueba en vivo en argos-av-2026 antes de declarar T3275 cerrada.
- INFO-1: los 4 archivos rojos (5 fallos) son deuda preexistente en la rama; conviene que /morpheus los asigne antes del test:gate de cierre.
- INFO-2: con fila ilegible, assertAiRealReady ahora acepta el defecto (decisión de Neo 2026-12-09), cambio de comportamiento documentado en comentario.
