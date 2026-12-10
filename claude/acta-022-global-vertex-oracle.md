# Acta /oracle — 022 revalidacion corta e96d39c^..a193160 (region global, selector, privacidad)
Fecha: 2026-12-09 · Veredicto: **CUMPLE** (0 CRIT / 0 ALTA / 0 MEDIA; 2 BAJA; 3 INFO). Sin cambios de codigo.

## Verificacion en disco
1. Commits: e96d39c, 4b08abe, a193160 existen con mensajes previstos y Co-Authored-By: Claude Sonnet 5.5. 12 archivos (src, tests, ai-notice-retention.md, fixture privacy-baseline). Sin claude/**, .claude/**, FotosSugerencias/, scripts/logos.py ni .env.
2. Global: AI_GLOBAL_LOCATION_ENABLED = true; isAllowedAiLocation acepta solo 'global' exacto (ademas de us-central1); URL global https://aiplatform.googleapis.com/v1/projects/{p}/locations/global/publishers/google/models/{m}:generateContent; us-central1 conserva `us-central1-aiplatform.googleapis.com`. Token solo en cabecera Authorization; sin console/log ni mensajes de error con token (ai-config.ts lo documenta y lo devuelve aparte).
3. Seguridad: ARGOS_AI_DRIVER defecto 'fake' (tambien en production); real exige AI_REAL_DRIVER_ACTIVATED y variable explicita; ai.owner.enabled y ai.vet.enabled defaultValue 'false'; ARGOS_AI_LOCAL_ACCESS_TOKEN devuelve null si NODE_ENV=production.
4. Selector: AI_MODEL_OPTIONS = [gemini-3.1-flash-lite, gemini-3.5-flash-lite]; sin gemini-3.5-flash; ai.model sin sufijo NO VERIFICADO ni AI_OPTIONS_HELP; embeddings siguen con AI_OPTION_UNVERIFIED.
5. Privacidad: Politica §12 (privacy-content.ts, bloque asistente) y ai-notice-retention.md (aviso corto l.38) dicen «global» sin region/pais fijos, con transferencia internacional; el aviso corto no cita us-central1. Fixture privacy-baseline actualizada; t1810 y t2651 pasan.
6. Coherencia: D9-27 (escenas: SCENE_GLOBAL_LOCATION_ENABLED = true, constante de codigo, global solo por cadena exacta) es el precedente directo; mismo patron y sin clave en platform_parameters. Condicion previa D22-15 (revision juridica del texto «global» sin garantia de residencia) anotada en log-keymaker (l.~5012) solo para PRODUCCION; no bloquea local.

## Gates etapa 1
tsc --noEmit rc 0 · verify-oracles CUMPLE (0 debiles) · verify-traceability --feature 022 CUMPLE · vitest dirigido (12 specs tocados + t1810 + t2651): 82 + 25 pass. No se ejecuto test:gate.

## Hallazgos
- BAJA-1: ai-notice-retention.md l.90 (tabla de retencion) aun dice «misma region (us-central1)»; contradice la Politica §12 («ubicacion donde se procesan»). Documental, sin efecto en UI.
- BAJA-2: comentarios de cabecera obsoletos «region unica us-central1» en src/infrastructure/http/ai-composition.ts l.3 y src/application/ports/ai-assistant.port.ts l.4.
- INFO-1: la anomalia 404 HTML de /link (sondas T3342) queda explicada por la verificacion de Neo con gcloud (200 OK); sin accion.
- INFO-2: privacy-content.ts l.169 (escenas) conserva us-central1 correctamente: es de otra feature (escenas), no del asistente.
- INFO-3: acta-022-ia-activacion.md conserva historico us-central1; es registro historico.
No se repite ronda por BAJA/INFO (CLAUDE.md §7.3).
