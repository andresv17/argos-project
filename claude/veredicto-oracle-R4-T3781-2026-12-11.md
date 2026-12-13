# Acta /oracle T3781: validación del sub-bloque R4 (feature 023)

Fecha: 2026-12-11. Rama 023-invitaciones-carne-novedades. Commits: 5bb1bb3, ba5ca9d, 4bbf8ca, f04e0af, 8013ab4, f6f06ee. Auditoría forense en disco, sin modificar código.

## Veredicto: PASS
**CRIT 0 | ALTA 0 | MEDIA 0 | BAJA 2 | INFO 4.** Las condiciones de /rama y /trinity (M-R4-02, H-R4-A/B, H-R4-C) son condiciones de R5 o de despliegue, no bloquean R4.

## Gates de la etapa 1 (ejecutados en esta auditoría)
| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | 0 errores |
| vitest dirigido (maxForks 2): t3761 api, t3761 repos, t3765, t3764, t3752, t3753 | 6 archivos, 69/69 verdes |
| `bash scripts/verify-oracles.sh` | CUMPLE (1226 archivos, 0 débiles; pureza 0) |
| `bash scripts/verify-traceability.sh --feature 023` | CUMPLE |
No se ejecutó `test:gate` ni suite completa. Preexistentes ajenos a R4 (no se re-ejecutaron, registrados por encargo): `ui-invitation-logs.security.spec` (finder-contact-api.ts) y `presentation-architecture.spec` (FinderContactsPanel).

## Higiene de commits
- Ningún commit de R4 toca `contracts/**` ni `src/generated/**` (`git diff --name-only 5bb1bb3^ f6f06ee` filtrado: vacío).
- Sin claves en el repo: búsqueda de `whsec_<base64>` y `re_<token>` en src, scripts, tests y .env.example: 0. `.env.example` solo nombres. Los secretos de desarrollo (`development-only-...`) están en `unsubscribe-token.ts:24-25` y la configuración los prohíbe con `EMAIL_DRIVER=resend` y `NODE_ENV=production` (`email-lists-config.ts:39`).
- f04e0af y f6f06ee tocan solo `claude/log-keymaker.md`.

## Verificación por punto
(a) **M-R4-01 conforme.** `email-lists.ts:90` y `:98` (baja) y `:116-117` (validate): el token se verifica primero y `ipLimiter.consume` vive solo en `failed()` (`:102-103`, `:122-123`). Un token válido no consume cupo. El 404 uniforme se mantiene (`unsubscribeInvalid`, todo fallo: firma, tema, usuario inexistente). Prueba t3761:160 (100 bajas válidas = 204 con tope 2; inválidas = 429) y :113 (404 uniforme).
(b) **B-R4-02 conforme.** `bodyLimit: 4096` en `email-lists.routes.ts:62` (unsubscribe) y `:68` (validate); webhook 65 536 en `:78`. Prueba t3761:176; 413 del webhook en :368.
(c) **B-R4-03 conforme.** `server.ts:212`: con Resend y base no https, `console.warn` fijo, sin imprimir la URL ni PII. Falla cerrado intacto (prueba t3761:236).
(d) **Webhook conforme.** `resend-webhook-verifier.adapter.ts`: HMAC-SHA-256 sobre `id.timestamp.` + cuerpo crudo (`:57`), tolerancia 5 min en ambos sentidos (`:56`), `timingSafeEqual` sin salida anticipada (`:63`), proveedor distinto de `resend` o secreto ausente = `null` = 401 `ERR-AUTH-UNAUTHENTICATED` (`email-lists.ts:171`). Anti-replay: `provider_event_id = svix-id:índice` PK con `ON CONFLICT DO NOTHING` (SQLite repo :31; prueba t3761:310 "el repetido no duplica", :334 cubre cuerpo alterado, marca vencida y futura, proveedor desconocido).
(e) **Token de baja conforme.** `unsubscribe-token.ts`: clave propia con derivación por dominio, `_VERSION` en el token y solo valida la vigente (`:65`), comparación constante, tope 512, cualquier fallo = `null`. Distinta de las claves de invitación, auditoría y supresión (`email-lists-config.ts:47-48`). Sin enumeración: respuesta idéntica y nunca devuelve correo ni estado.
(f) **csrf-guard conforme.** Exime solo la ruta exacta `/api/email/unsubscribe` (`csrf-guard.ts:18-23`, `Set` con comparación exacta tras quitar la consulta) y el prefijo `/api/email/webhooks/` (`:25`, `:34`). `/api/email/unsubscribe/validate` y las rutas de cuenta conservan CSRF.
(g) **Supresión conforme.** Solo HMAC de la dirección normalizada (`unsubscribe-token.ts` hashSuppressedAddress); solo `Permanent` es HARD_BOUNCE (`verifier:30`); `email.complained` = COMPLAINT; el resto (SOFT_BOUNCE, DELIVERED, OTHER) retorna sin efecto (`email-lists.ts:173`). Pruebas t3761:266-291 y :324.
(h) **M-R4-02** (consent_at sin verificar el correo): no está corregido y no debe estarlo en R4 (R4 no envía Novedades). Queda como **condición de entrada de R5/T3768**: enviar Novedades solo a cuentas con correo verificado.
(i) **H-R4-A/B (rotación) y H-R4-C (logs, T3774)**: condiciones antes de rotar claves o de desplegar el endpoint; no bloquean R4. Reflejadas como pendientes en este acta.

## Hallazgos
### BAJA
- **B-R4-ORA-01 Tolerancia y rotación sin `_PREV`.** `unsubscribe-token.ts:65` y los `isSuppressed` por versión vigente: rotar la clave invalida los enlaces de baja ya enviados y desactiva la supresión previa. Es H-R4-A/B de /rama; aceptado como condición, pero antes de la primera rotación o de R5 debe resolverse (implementar `_PREV` o prohibir rotar en el runbook, decisión de Neo).
- **B-R4-ORA-02 Límite del webhook antes de la firma.** `email-lists.ts:169` (1000/h por IP, B-R4-01 de trinity) depende de `trustProxy` por saltos con `ORIGIN_VERIFY_SECRET`. Sin ese despliegue, `request.ip` sería el proxy. Mantener la comprobación en la lista de despliegue de T3774.
### INFO
- **I-ORA-01** `consume` ocurre tras `readIpLimit` (consulta a `admin_parameters`) solo en el camino de fallo; un atacante con tokens inválidos provoca una lectura por solicitud hasta el tope; el tope y `bodyLimit 4096` lo acotan.
- **I-ORA-02** Spec REQ-INV23-023 dice `GET .../validate`; contrato y código usan `POST` (`email-lists.routes.ts:68`). Alinear el texto del spec (I-R4-06 de trinity).
- **I-ORA-03** El prefijo `/api/email/webhooks/` exime CSRF para todo verbo; hoy solo existe el POST. Cualquier ruta futura bajo ese prefijo nacería sin CSRF ni sesión (I-R4-03 de trinity).
- **I-ORA-04** Condición de despliegue H-R4-C (ALTA operativa, T3774): excluir `POST /api/email/unsubscribe?token=` de Cloud Logging antes de publicar el endpoint; la URL del `List-Unsubscribe` lleva el token en la consulta por RFC 8058.

## Pendientes fuera de R4
M-R4-02 (R5/T3768); H-R4-A/B rotación (Neo, decisión 5 del dictamen); H-R4-C (T3774); textos de Política §9:233 y §12 (rama, Neo). Sin [x] marcados, sin push, sin logos.json.
