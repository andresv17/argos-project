# Acta de seguridad y SAST: feature 023, sub-bloque R4 (T3766, parte de /trinity)

Fecha: 2026-12-11. Rama 023-invitaciones-carne-novedades. Commits auditados: 5bb1bb3, ba5ca9d, 4bbf8ca (cabeza f04e0af). Solo lectura de `src/` y `contracts/`; sin ejecutar PG real (sin verificar).

## Veredicto
**Conteo: CRIT 0 | ALTA 0 | MEDIA 2 | BAJA 3 | INFO 6.** Sin hallazgos que bloqueen el cierre de R4; las dos MEDIA deben decidirse antes de R5 (T3768, envío de Novedades). Un diseño sólido en firma, token, supresión y falla cerrado.

## SAST
`semgrep scan --config tests/security/sast-rules/` (5 reglas del repo: code-injection, dangerous-html, entropy-outside-adapters, owner-compare, process-env) sobre 14 archivos tocados (token, pie, rutas, verificador, casos de uso, signup, config, csrf-guard, adaptador Resend, repos PG/SQLite/memoria, UnsubscribePage, email-lists-api): **0 resultados, 0 errores de escaneo**.

## Hallazgos

### MEDIA
- **M-R4-01 Límite por IP en la baja puede dejar sin atender la baja de clientes de correo legítimos.** `src/application/use-cases/email-lists.ts:89` consume el límite (defecto 60/h, `:37`, `:78-81`) ANTES de verificar el token, también con token válido. Los POST de Un clic de Gmail/Yahoo/Apple salen de pocas IP compartidas; tras un envío de Novedades la baja masiva recibiría 429 y la baja no se haría efectiva (INV-023-013, requisito de remitentes masivos de Gmail/Yahoo). Recomendación: consumir el límite solo cuando el token NO verifica (la verificación HMAC es barata y un token válido no se puede fabricar), o subir mucho el tope para token válido. Mismo patrón en `ValidateUnsubscribeTokenUseCase` (`:107`).
- **M-R4-02 Alta de Novedades en el registro sin prueba de titularidad del correo.** `email-lists-signup.ts` / `auth-use-cases.ts:146` guardan `consent_at` con `newsletterOptIn` de un registro cuyo correo aún no se verificó; un tercero puede inscribir la dirección de otra persona. R4 no envía Novedades (lo hace R5), así que no hay daño aún. Recomendación para T3768/R5: enviar Novedades solo a cuentas con correo verificado (o doble opt-in) y anotarlo en el diseño; sin eso el `consent_at` no prueba consentimiento (RGPD).

### BAJA
- **B-R4-01 Límite del webhook consumido antes de la firma.** `email-lists.ts:157` (1000/h por IP). Correcto con `trustProxy` por saltos (en producción `ORIGIN_VERIFY_SECRET` es obligatorio, `app-config.ts:590-591`, y `server.ts:299` activa los saltos). Si se desplegara sin ellos, `request.ip` sería el proxy y cualquiera agotaría el cupo, perdiendo eventos de supresión (Resend reintenta). Recomendación: contar solo fallos de firma, o ignorar el límite con firma válida.
- **B-R4-02 `POST /api/email/unsubscribe` sin `bodyLimit` propio.** `email-lists.routes.ts:61` hereda el límite global (1 MiB, Fastify) en una ruta pública sin sesión; el recorte a 2048 B se hace tras almacenar el cuerpo (`:26`). Recomendación: `bodyLimit: 4096` en la ruta (como el webhook) y `validate`.
- **B-R4-03 Con `ARGOS_PUBLIC_BASE_URL` http el correo de notificación/lista no sale y no se avisa.** Falla cerrado correcto (`list-email-footer.ts:20` exige `https://`; `notification-email-dispatch.ts:64` descarta; el adaptador lanza `MISSING_UNSUBSCRIBE`, `resend-email-sender.adapter.ts:36`), pero producción acepta http (`app-config.ts:321`) y el descarte es silencioso. Recomendación: error o aviso de arranque si `EMAIL_DRIVER=resend` y la base no es https (sin PII).

### INFO
- **I-R4-01 Firma del webhook conforme.** `resend-webhook-verifier.adapter.ts`: cabeceras `svix-id/timestamp/signature` (`:52-54`), lista `v1,...` separada por espacios (`:59-60`), HMAC-SHA-256 sobre `id.timestamp.` + cuerpo crudo (`:57`), clave base64 tras `whsec_` (`:45-47`), `timingSafeEqual` sin salida anticipada (`:63`), tolerancia 5 min en ambos sentidos (`:56`), límites de longitud (`:55`), secreto ausente o ilegible = 401 (`:51`). Proveedor distinto de `resend` = `null` = 401 uniforme (`email-lists.ts:160`). Cuerpo ≤ 64 KB con 413 (`email-lists.routes.ts:19,77`). Anti-replay: ventana de 5 min más PK `provider_event_id` = `svix-id:índice` con `ON CONFLICT DO NOTHING` (migración PG 0073 / SQLite 0077; `postgres-email-lists-repository.ts` insert); la repetición dentro de la ventana es idempotente. Sin PII en logs: el serializador de `req` registra solo método y plantilla de ruta, sin consulta (`cloud-logging.ts:166`); `err` sin mensaje.
- **I-R4-02 Token de baja correcto.** `unsubscribe-token.ts`: HMAC-SHA-256 con clave derivada por prefijo de dominio (`:53`), clave propia (`ARGOS_UNSUBSCRIBE_HMAC_SECRET`), distinta de invitaciones, auditoría y supresión (`email-lists-config.ts:47-48`), `_VERSION` en el token y solo valida la vigente (`:65`), comparación en tiempo constante (`:46-51`), tope de longitud 512 (`:61`), cualquier fallo = `null` = 404 uniforme (`email-lists.ts:48,91`); consulta con usuario inexistente = el mismo 404, sin oráculo (la firma impide fabricar tokens). Idempotente (204 repetido; `set(false)` es UPDATE sin efecto si ya está de baja). Token en consulta (RFC 8058) y en JSON/form; el instance del 404 excluye la consulta (`problem-details.ts:56`); el pie usa fragmento `#token=` y la página lo borra de la URL (`UnsubscribePage.tsx:99-103`); `Cache-Control: no-store` y `Referrer-Policy: no-referrer` (`email-lists.routes.ts:46-49`). Un GET no da de baja (solo POST), así que los escáneres de enlaces no desuscriben. Ya hay prefijo y versión: rotar exige subir la versión (runbook).
- **I-R4-03 Exenciones de CSRF.** `csrf-guard.ts:22` exime la ruta exacta `/api/email/unsubscribe` y `:25,41` el prefijo `/api/email/webhooks/` (cualquier verbo). `/api/email/unsubscribe/validate` NO está exento (exige `X-Argos-Request`; la SPA lo envía) y las rutas de cuenta usan sesión + CSRF global. Hoy el prefijo solo tiene la ruta POST; una ruta futura bajo ese prefijo nacería sin CSRF ni sesión (recordarlo al añadir proveedores).
- **I-R4-04 Supresión sin texto en claro.** `hashSuppressedAddress` HMAC con clave propia (`unsubscribe-token.ts:74-76`), normalización NFC/trim/minúsculas, CHECK `length(email_hash)=64`, sin FK. Rebote `Permanent` = duro; cualquier otro tipo = `SOFT_BOUNCE`, no suprime (`verifier:30`; `email-lists.ts:162`). `scope 'ALL'` solo bloquea `HARD_BOUNCE` (repos PG `isSuppressed` hardOnly), por lo que la queja no bloquea reset ni verificación (`email-verification-use-cases.ts:79`, `transactional-email.ts:64`, `email-invitation-use-cases.ts:136`); notificaciones/listas usan `MARKETING` (rebote duro o queja). Rotar `ARGOS_SUPPRESSION_HMAC_SECRET_VERSION` deja de reconocer supresiones previas (puede reenviar a rebotadas; documentarlo en runbook). Un evento con varios `to` suprime a todas (hoy se envía a una sola dirección).
- **I-R4-05 `consent_at` y purga de 24 meses.** El alta escribe `consent_at`; la baja conserva `consent_at` y actualiza `updated_at` (migración 0072/0076); `purgeUnsubscribedBefore` borra solo `subscribed=0` con 730 días, `email_suppressions` por `MAX(created_at)` de la dirección, enganchado a `maintenance-use-cases.ts:799`, por lotes. Reaparecer tras el alta reescribe `consent_at` (por diseño). Tras 24 meses una dirección con rebote duro puede volver a recibir envíos.
- **I-R4-06 Desvíos menores.** REQ-INV23-023 dice `GET .../validate`; el contrato aprobado y el código usan `POST` (`email-lists.routes.ts:67`): alinear el texto del spec. El `userId` interno va en el token (base64url, no secreto, solo da la capacidad de bajar de lista a ese usuario). Un webhook con firma inválida no deja traza ni contador: no hay alerta de abuso (decisión de observabilidad para R6).

## Verificación del encargo (resumen)
| Punto | Resultado |
|---|---|
| Firma Svix (id.timestamp.cuerpo crudo, v1, whsec_, timingSafeEqual, 5 min) | Conforme |
| Anti-replay por svix-id y provider_event_id | Conforme (PK + ON CONFLICT) |
| Proveedor ≠ resend = 401 uniforme; límite 64 KB | Conforme |
| Sin PII en logs / token fuera de logs | Conforme (solo plantilla de ruta) |
| Token HMAC clave propia + _VERSION; 404 uniforme; idempotencia | Conforme |
| Token en consulta/JSON/form sin filtrar | Conforme (fragmento, no-store, no-referrer) |
| Exención CSRF mínima | Conforme (I-R4-03) |
| Supresión HMAC, SOFT_BOUNCE no suprime, queja no bloquea reset/verificación | Conforme |
| consent_at y purga 24 meses | Conforme |
| ARGOS_PUBLIC_BASE_URL http falla cerrado | Conforme con aviso (B-R4-03) |
| SAST semgrep | 0 hallazgos |

Gates ejecutados por esta auditoría: solo semgrep (sin cambios de código; sin tsc/vitest). Sin push, sin [x], sin `src/` ni `contracts/**` modificados.
