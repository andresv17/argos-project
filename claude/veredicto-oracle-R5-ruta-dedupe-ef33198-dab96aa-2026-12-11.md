# Veredicto /oracle — R5 ruta Novedades (M-05) y dedupe M-02/Tipi (T3767, T3768)

Fecha: 2026-12-11 · Rama 023-invitaciones-carne-novedades · HEAD auditado dab96aa
Commits: ef33198 (ruta POST /api/admin/email/novedades-notice), dab96aa (M-02 dia civil Bogota + termino Tipi)

## Conclusión: PASS CON CONDICIONES (0 CRIT, 0 ALTA, 0 MEDIA, 0 BAJA, 2 INFO)
La única condición es una desviación conocida y aceptada (ruta síncrona), no un defecto nuevo.

## Verificación contra contratos y decisiones de Neo
- admin-novedades-notice 0.1.0 (APPROVED): ruta `POST /api/admin/email/novedades-notice` registrada en `ADMIN_ROUTE_REGISTRY` como SUPER_ONLY (403 ERR-ADM11-ROLE-NOT-AUTHORIZED a OPERATOR, probado); sin sesión 404 uniforme (política de 011, probado); respuesta 200 `{sent, cap, capReached, failed}` sin direcciones; auditoría ADMIN_NEWS_NOTICE_SENT sin dato personal, solo en 200, no en 400/403/422/503 (probado).
- Sin step-up (contrato (f)): la ruta usa `requireAdminSession` sin concesión; conforme.
- 400 ERR-ADM23-CONFIRM-REQUIRED para confirm ausente/false con cuerpo válido; 422 solo para cuerpo inválido (no objeto, propiedad extra, version fuera de MAYOR.MENOR.PARCHE, headline vacío/solo espacios). Validación antes de confirm en `novedades-notice.ts` (líneas 44-53). Probado.
- 503 ERR-INV23-SENDING-PAUSED con correo desconectado o modo distinto de ALL; sin envío ni auditoría. Probado.
- email-transactional 0.1.4: clave NEWS_PUBLISHED:<version> por usuario; repetir la versión no duplica (probado: segunda llamada sent 0).
- M-02: la ventana `W:` de los cuatro recordatorios usa `bogotaCivilDate(occurredAt)` en lugar del instante completo; prueba t3767 cubre mismo día civil a horas distintas (un correo) y otro día (otro correo). Conforme con decisión de Neo.
- M-03 aceptado: sin cambio de código; sin regresión.
- Término Tipi: cuerpo de ACTION_REQUIRED/HOUSEHOLD dice "un Tipi" (notification-templates.ts:166); comentarios y t3629/t3630/t3767 actualizados. Cambios de dab96aa solo en comentarios, la línea de plantilla, la clave de ventana y pruebas.
- Contratos y src/generated: no tocados por ambos commits. Los 5 archivos sin commitear de Neo (FinderContactsPanel, finder-contact-texts, notification-routes, PetsPage, t3656) intactos.

## Desviación conocida (no defecto nuevo)
- DEV-R5-SYNC: la ruta es síncrona (200 con conteos finales) frente a la preferencia de Neo de ejecución en segundo plano. El contrato 0.1.0 firmado fija 200 con `sent/cap/capReached/failed`, y el tope por invocación (defecto 500) acota la duración. Cambiarlo exige enmienda de contrato (0.2.0, 202) por /architect y firma de Neo.

## Hallazgos
- INFO R5-RD-01: `src/domain/shared/terms.ts` (022) conserva `HOUSEHOLD_TERM` = "Manada" para otros textos del servidor; no es parte de T3767 pero podría contradecir "Tipi" en otras plantillas/mensajes. Revisar con /zion o /sati si Neo quiere unificar.
- INFO R5-RD-02: la ruta valida origen ajeno (403) antes del rol; orden documentado en comentario y coherente con el resto de rutas admin.

## Gates (etapa 1, CLAUDE.md §7; sin test:gate, maxForks 2)
- `npx tsc --noEmit`: 0 errores.
- vitest dirigido: t3768 api, t3767 api/unit, t3629, t3630 (5 archivos, 38 pruebas verdes); t1846 (integration) y t1525-registro-central-rutas (security) 2 archivos, 14 verdes.
- `bash scripts/verify-oracles.sh`: CUMPLE (1232 archivos, 0 débiles).
- `bash scripts/verify-traceability.sh --feature 023`: CUMPLE (pureza 0).

Sin [x], sin push, sin edición de código ni contratos.
