# Contratos de la Feature 022 (por redactar, tras las decisiones de Neo)
No hay contratos escritos todavía: su forma depende de D22-05, D22-06 y D22-07. Cada uno nace `DRAFT` por tarea `[CONTRACT]` de `/architect` y solo Neo lo pasa a `APPROVED`. Nada de esto toca `specs/001..021/contracts/**` ni `src/generated/**`.

| Contrato | Tarea | Contenido previsto |
|---|---|---|
| `ai-assistant` 0.1.0 | T3261 (sirve a la ficha y al selector de una mascota en la Manada, T3279; sin contrato nuevo) | `POST /api/pets/{petId}/assistant` (pregunta, turnos previos ≤ 6 → `{answer, refused, remainingQuota}`), `GET /api/assistant/status` (estado del interruptor, cuota restante, versión del aviso), consentimiento; errores `ERR-AI-DISABLED`, `ERR-AI-QUOTA-EXCEEDED`, `ERR-AI-UNAVAILABLE`, `ERR-AI-CONSENT-REQUIRED`, `ERR-AI-QUESTION-INVALID`; `x-sdd-role-matrix` |
| `ai-assistant` 0.2.0 | T3380 | `POST /api/shared/{token}/assistant` (aditivo, mismo cuerpo/forma de respuesta; `404` uniforme) |
| `suggestions` 0.1.0 | T3300 | usuario: `GET /api/suggestions/config`, `POST /api/suggestions`, `GET /api/suggestions/roadmap`; admin: listado/filtros, grupo, `PATCH` de estado/prioridad/categoría/título público, fusión, operadores (CRUD + foto), cabecera, parámetros; errores `ERR-SUG-DAILY-LIMIT`, `ERR-SUG-PENDING-CAP`, `ERR-SUG-INVALID`; `x-sdd-role-matrix` |
