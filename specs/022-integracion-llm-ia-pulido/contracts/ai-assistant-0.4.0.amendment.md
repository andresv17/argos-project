# Enmienda `ai-assistant` 0.4.0 — historial del asistente en base de datos (D22-17) — `APPROVED` (Architect 2026-12-09; aprobado por Neo (Nivel 2) 2026-12-09)
Aditiva MINOR sobre `ai-assistant` 0.1.0/0.2.0/0.3.0 (intactos). Archivo: `openapi/ai-assistant-0.4.0.openapi.yaml`. **No compilado** (`/keymaker`, tras la firma).

## Texto anterior → texto nuevo (obligatorio citar)
- **INV-022-004** (antes): «no se persisten preguntas ni respuestas del asistente.» → **INV-022-012** (nuevo): las preguntas y respuestas del asistente **del dueño** se guardan **solo** en la tabla `ai_assistant_turns` del servidor, por usuario y mascota, con retención N turnos o D días (lo primero), y **nunca** en web storage del navegador, logs, auditoría ni `ai_usage`. El asistente del veterinario por enlace (sin cuenta) **sigue sin persistir** (0.3.0 intacta).
- **REQ-IAD22-007** (antes): «no se persiste texto de preguntas ni respuestas; solo contadores de uso (INV-022-004). Sin registro de cuerpos en logs.» → **REQ-IAD22-007** queda así: solo contadores en `ai_usage`; el texto vive únicamente en `ai_assistant_turns` (REQ-IAD22-016); la prohibición de cuerpos en logs **se mantiene**.
- **REQ-IAD22-014** (antes): «cambiar de mascota reinicia los turnos previos en el cliente.» → ahora el cliente pide el historial de la mascota elegida al servidor; el cliente sigue sin mezclar turnos entre mascotas.
- **Aviso de proveedor** (`assistant-1`: «Tipi no guarda tus preguntas ni las respuestas»): deja de ser verdadero → sustituido por el aviso unificado `ai-1` (`ai-notice-unified.md`, diseño `APPROVED` 2026-12-09; no publicado, ver J1–J5).

## Operaciones
`GET /api/pets/{petId}/assistant/history` (`getAssistantHistory`), `DELETE /api/pets/{petId}/assistant/history` (`clearAssistantHistory`, derivada (h) descartable por Neo); `askPetAssistant` guarda el turno y devuelve `turn` opcional; `turns` del cuerpo queda **obsoleto** (se acepta e ignora). Sin códigos `ERR-*` nuevos.

## Revisión de `/rama` (acta `claude/acta-022-T3432-rama.md`) — condiciones incorporadas (`APPROVED`)
- **C4 / D22-20** (decisión de Neo): el historial se borra **de inmediato**, en la misma transacción, al perder el usuario el acceso a la mascota (salida o expulsión, pérdida de titularidad, eliminación o transferencia). REQ-IAD22-024; prueba PG y SQLite por causa (T3452). Derivada (e)(6) del contrato.
- **C2**: sin cifrado de columna en esta entrega; ningún endpoint de `/admin`, soporte o exportación lee los turnos (REQ-IAD22-025, INV-022-017); cifrado en reposo de Neon/GCS = verificación externa pendiente (no verificada); se revisa si cambia el acceso o J2 lo exige. Derivada (i).
- **C3**: copias `dumps/` 14 días y PITR 6 h pueden contener turnos; nota exacta en `ai-notice-unified.md` §1; reaplicar borrados tras restauración (REQ-IAD22-026, T3454).
- **C6**: el texto no aparece en `admin_audit_entries` ni en `ai_usage` (INV-022-016; canario en T3450).
- **J2** (datos de salud en texto libre) = condición previa de publicación en producción (D22-21), no bloquea la firma ni el desarrollo.

## Firma pendiente (Neo, Nivel 2)
Ver firmas 1 y 2 en `tasks.md` T3431 (resumen en el bloque «Resumen para la firma de T3431»).
