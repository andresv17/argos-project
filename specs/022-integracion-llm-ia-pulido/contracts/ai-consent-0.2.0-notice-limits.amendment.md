# Enmienda ai-consent 0.2.0 (propuesta ADITIVA) — N y D vigentes en el estado de IA del usuario

**Estado: APPROVED** (aprobado por Neo (Nivel 2) 2026-12-09; contrato `openapi/ai-consent-0.2.0.openapi.yaml`). Redactada por /keymaker el 2026-12-09 por orden de Neo (Nivel 2, punto a del Bloque I). Aplicada como contrato nuevo 0.2.0 (0.1.0 queda intacto, esquema cerrado). Keymaker implementa servidor, cliente y `compile-contracts.sh`.

## Problema
El aviso unico `ai-1` muestra N (mensajes, defecto 10) y D (dias, defecto 30), parametros de /admin (`ai.owner.history_max_turns`, `ai.owner.history_retention_days`). Hoy el cliente los lee de `GET /api/pets/{petId}/assistant/history` (`ai-assistant` 0.4.0, ya devuelve `maxTurns` y `retentionDays`) y por eso SOLO el aviso del chat/Manada (que tiene una mascota) muestra el valor vigente. El aviso del perfil, el banner de usuarios existentes y el de Sugerencias no tienen mascota: muestran el ultimo valor leido en la pestana o, si no hubo, los defectos. La casilla del alta (usuario sin sesion) siempre muestra los defectos.

## Propuesta (MINOR, aditiva)
`GET /api/ai-consent` (`getAiConsent`) y las respuestas de `grantAiConsent` / `withdrawAiConsent` ganan dos propiedades **requeridas en la respuesta** (el servidor siempre las envia):
- `historyMaxTurns`: integer 1..50 = valor vigente de `ai.owner.history_max_turns` (defecto 10).
- `historyRetentionDays`: integer 1..365 = valor vigente de `ai.owner.history_retention_days` (defecto 30).
Sin dato de usuario ni de mascota; mismo `Cache-Control: no-store`. La casilla del alta (sin sesion) seguiria con los defectos, o se evalua una lectura publica sin sesion (decision de Neo).

## Efecto en codigo (tras la firma)
`viewOf` de `ai-consent-use-cases.ts` agrega los dos campos desde `readAiParameters`; `ai-consent-api.ts` los parsea y llama `setAiNoticeLimits`; el perfil y el banner los leen al cargar; `compile-contracts.sh` y `src/generated` se regeneran. Pruebas: cambiar el parametro en /admin y ver el aviso del perfil.

## Mientras tanto (ya implementado en el Bloque I, sin tocar contratos)
`setAiNoticeLimits`/`currentAiNoticeLimits` (memoria de la pestana) alimentadas por `history`; el aviso del chat/Manada abre con los valores vigentes aunque aun no haya consentimiento (el chat consulta `history` tambien en la fase de aviso).
