# Plan: Invitaciones por correo, carné, novedades y pulido (Feature 023)

**Estado**: `APPROVED` (2026-12-10, firmado por Neo, T3509; propuesta de `/architect` 2026-12-09). **Enmienda E1 (2026-12-10)** por decisiones firmadas de Neo (D23-19..D23-22; ver `spec.md` y `data-model.md`). **Enmienda E4 (2026-12-11, D23-26):** Neo anula D23-01 A y amplía el Bloque F al alcance completo de #76 (R1..R7, T3735..T3789, REQ-INV23-012..030); spec, plan y tasks siguen `APPROVED` hasta que Neo ratifique E4 re-firmando T3509. **Spec**: `spec.md` · **Tareas**: `tasks.md` · **Contratos**: `contracts/README.md` (los nuevos y las enmiendas de E4 en `DRAFT`, sin firma).

## Enfoque
Diez requerimientos de GitHub más un bug reportado por Neo (bloque K, sin GH), en once bloques independientes. Pila vigente (TypeScript, Hono, SQLite/PostgreSQL, React/Vite). **Sin dependencias nuevas** salvo el proveedor real de correo (D23-03): se elige **tras el veredicto de `/merovingian` (T3623)**, queda tras `EmailSenderPort` y hasta entonces solo existen adaptadores nulo y memoria. Decisiones D23-01..D23-18 aprobadas por Neo el 2026-12-09 (texto final en `spec.md`).

## Constitution Check
- Capas: reglas de cupo mensual, edad 18+ (solo al ingresar la fecha opcional en «Mi cuenta», E2), vencimiento de traza y retención viven en `domain`/`application` (puras y testeables); el correo es un adaptador tras `EmailSenderPort` en `infrastructure`; las rutas solo orquestan. Cumple `.specify/memory/constitution.md` (arquitectura limpia).
- SDD: los siete contratos 023 nacen `DRAFT` y solo Neo los pasa a `APPROVED`; `specs/001..022/contracts/**` y `src/generated/**` intocables hasta las firmas. Objetos de esquema cerrados (`additionalProperties: false`).
- Nivel 2: **0 dependencias nuevas**; el proveedor real de correo (D23-03) requiere el veredicto de `/merovingian` y la autorización de Neo; PDF del carné queda diferido por la misma razón (D23-13).
- Privacidad: fecha de nacimiento (opcional desde E2, solo en «Mi cuenta») solo en cuenta viva y nunca en logs ni API pública (D23-04); traza de eliminados 36 meses sin correo ni fecha (D23-05); contacto del lector 45 días (D23-14); foto de la acción de cuidado sin purga, visible solo para dueño y quien la subió (D23-12, simplificada por Neo 2026-12-11); revisión de `/trinity` y `/rama` antes de dar por cerrado cada bloque afectado.
- Cero Dead UI, puertos aislados, sin `pkill`; límites en memoria ×2 documentados (S-3); cuotas y contadores del asistente en base de datos.

## Orden y dependencias
1. Gobierno (T3501..T3509): rama, soporte `--feature 023` del script, strategic gates, firma de Neo.
2. A Auth (#169) → correo obligatorio y único, login dual y (E2) fecha de nacimiento opcional en «Mi cuenta», base de C.
3. B Cupo mensual (#163) → base de los resets de D.
4. C Gestión de usuarios (#164) → usa A (correo, baja) y B/D (resets).
5. D Parámetros y Sugerencias (#165).
6. E Pulido (#160) (independiente; puede ir en paralelo a C/D por otro agente).
7. F Correo de Tipi (#76) (depende de A: correo obligatorio y registro con `?invite=`; E1: incluye la verificación de correo por enlace de los registros nuevos, T3810..T3812). **E4 (D23-26): se amplía por sub-bloques** con `/oracle` por sub-bloque: R1 restablecimiento de contraseña (T3735..T3742, T3778) → R2 correos de cuenta (T3743..T3748, T3779) → R3 canal de correo con opt-in (T3749..T3756, T3780) → R4 listas y baja RFC 8058 (T3757..T3766, T3781; el webhook espera a T3624) → R5 otras acciones con correo (T3767..T3770, T3782) → R6 control operativo (T3771..T3773, T3783) → R7 plataforma y cierre (T3774..T3777, T3784). El catálogo de plantillas de R2 (`email-transactional`) se firma antes del aviso de cambio de clave de R1; el parámetro de aviso a administradores y el modo de envío de R6 (T3771) preceden a T3745 y T3772. T3776 consolida R1..R6 y lo listan T3790 y T3638.
8. G Contacto del lector (#141), H Carné (#103), I Foto cuidador (#112), J Novedades (#113): independientes entre sí.
9. K Caché de «Deja tu sugerencia» (sin GH, bug de Neo): solo cliente; reutiliza `swr-cache.ts` y `about-cache.ts`; coordinar con T3559 (E) para no duplicar la corrección del parpadeo.
10. Cierre: `test:gate` una vez, versión 1.4.0, PR, rotación de bitácoras.

## Datos (ver `data-model.md`)
Migraciones aditivas por motor (siguiente número libre a confirmar por `/keymaker`; PG desde `0057`, SQLite desde `0061` según la 022): `users.birth_date`, `auth_identities.email` y `users.primary_email_source`, índices únicos de correo (E1), `email_verification_tokens`, `user_existence_trace` (historial 36 meses; reserva del username 30 días con `reserved_until`; enmienda 2026-12-13, migración PG 0077 / SQLite 0081),  `email_invitations`, `password_reset_tokens` (E4), `notification_email_preferences` (E4), `email_subscriptions` y `email_suppressions` (E4), `emergency_finder_contacts`, `care_action_photos`, claves `ai.owner.monthly_quota` y `email.*` en el catálogo, contador mensual del asistente en `ai_usage`.

## Estrategia de contratos
**Enmienda 2026-12-13 (Neo, decisiones 1 y 4):** dos DRAFT sin firma más: `account-email-verification` 0.1.0 (`POST /account/email/verification`, verificación del correo local bajo demanda, REQ-AUT23-015; reutiliza la tabla, el emisor y `verifyEmail` de T3810, sin migración ni errores nuevos; limitadores existentes) y `auth-password-reset` 0.1.1 (solo el texto «Olvidé mi contraseña»). Firmas T3834 y T3838; implementación T3835/T3836, auditoría T3837 (`/trinity`).
**E4 (D23-26):** cinco contratos nuevos `DRAFT` (`auth-password-reset` 0.1.0, `email-transactional` 0.1.0, `notification-email-preferences` 0.1.0, `email-subscriptions` 0.1.0, `email-provider-webhooks` 0.1.0) y tres enmiendas por versión nueva (`auth-registration` 0.6.0, `admin-parameters` 1.16.0, `error-catalog` 0.2.6; la 0.2.5 no se emite porque el tope diario del contacto QR reutiliza `ERR-RATE-LIMITED`); se compilan a `src/generated/v46` solo tras las firmas (T3784). Original: siete contratos nuevos `DRAFT` (el bloque K y el vaciado masivo de D23-18 B no añaden contrato) (aditivos MINOR; ninguno edita archivos firmados). Se compilan hacia `src/generated/` con `compile-contracts.sh --feature 023` solo tras firma de Neo, por `/keymaker` (T de compilación en tasks).

## Seguridad y privacidad (auditorías)
`/trinity` (E4: restablecimiento, webhook de rebotes y quejas, token y HMAC de baja, enumeración por respuesta), `/seraph` (E4: carreras y reuso del token de reset): login dual y por correo, restablecimiento administrativo, endpoint público de contacto, foto por enlace temporal, token de invitación. `/rama` (E4: defecto `true` del correo de QR para cuentas existentes, contenido de cada correo, supresión, retención de bajas y rebotes): fecha de nacimiento opcional, correo obligatorio, trazabilidad de eliminados (36 meses y reserva del username de 30 días), datos del lector (45 días), retención de fotos (fin de enlace o 90 días). `/lock`: casos límite de invitaciones y carné. `/mifune`: simplicidad de alcance. `/merovingian`: dependencias.

## Compuertas (CLAUDE.md §7)
Por bloque: `npx tsc --noEmit`, `vitest` dirigido, `bash scripts/verify-oracles.sh`, `bash scripts/verify-traceability.sh --feature 023` (requiere T3502). `npm run test:gate` solo en T3792. Cada tarea cierra primero con su **prueba local**.

## Estrategia de pruebas
- Unit/vitest dirigido por bloque (dominio puro: edad 18+, cupo mensual, traza y reserva del username, token de invitación, función pura del carné, versión de novedades, caché de sesión).
- Integración con SQLite y adaptadores nulo/memoria de correo; Playwright dirigido en puertos aislados (`E2E_API_PORT`, `E2E_WEB_PORT`) para registro, `/admin`, invitaciones, carné y foto; recorrido visual a 320 y 1280 px en el bloque E.
- Gates de etapa 1 por bloque (`npx tsc --noEmit`, `vitest` dirigido, `verify-oracles`, `verify-traceability --feature 023`); cierre estricto (`SDD_STRICT_EVIDENCE=1`) en T3791.
- `npm run test:gate` una sola vez (T3792). Paridad PG omitida sin `TEST_DATABASE_URL` no cuenta como verde local y se declara en cada gate con persistencia.

## Riesgos
- #76 es el más grande. **E4:** con D23-26 el Bloque F crece a ≈ 43 tareas nuevas y 8 contratos entre nuevos y enmendados; se ejecuta por sub-bloques R1..R7 con `/oracle` por sub-bloque. Dos puertas críticas: consentimiento y supresión de listas (`/rama`) y el webhook sin firma válida (`/trinity`). El proveedor real (T3624) bloquea el webhook y cualquier envío real; el resumen periódico de salud y vacunas queda fuera (`backlog-futuro.md`). El defecto `true` del correo de `QR_CONTACT_LEFT` cambia el comportamiento de cuentas existentes (decisión de Neo; revisión de `/rama`). Rutas del Issue vs rutas reales de la SPA: `spec.md` D23-26 b.
- `verify-traceability.sh` hoy no reconoce 023 (T3502).
- E1: sin re-aceptación de Términos (D23-21); la Política de Datos se actualiza (D23-22) y requiere validación de Neo (T3808).
- E1: correo único con mensaje «ya está en uso» revela la existencia de un correo en registro y vinculación (excepción de Neo a INV-023-004); mitigación: limitador por IP; riesgo residual de ocupar el correo ajeno con una cuenta `PENDING` sin verificar (EDGE-023-022, T3805).
- E1: dos correos por cuenta (local y Google) y correo principal: toda notificación usa `resolvePrimaryEmail`.
- Límites en memoria ×2 con `max_instance_count = 2` (S-3): los nuevos limitadores (invitación, contacto, foto) heredan la salvedad; documentar en el cierre.
- **Enmienda E2 (D23-23, Neo 2026-12-10)**: el registro (local y Google) deja de pedir fecha de nacimiento (solo `adultDeclaration: true`); `users.birth_date` se conserva NULL por defecto y se escribe solo con `PUT /account/birth-date` (opcional, ≥ 18 si se ingresa). Impacto: `auth-registration` 0.3.0 `DRAFT` (retira `birthDate` de `registerUser` y `chooseGoogleUsername`; añade `setBirthDate`); sin cambio en `error-catalog` (`ERR-SCHEMA-VALIDATION-FAILED` cubre la fecha inválida). Riesgo: `src/`/`tests/` de 0.2.0 aún exigen `birthDate`; los reconcilia `/keymaker` tras la firma de T3813 (T3515, T3518, T3521).
- **Enmienda E3 (D23-24, Neo 2026-12-10)**: el perfil propio (`SelfEmailsDelta`, `toSelfProfile`) añade solo `birthDateSet: boolean` (`birth_date IS NOT NULL`, readOnly, `no-store`); nunca la fecha (INV-023-001). Impacto: `auth-registration` 0.4.0 `DRAFT` (firma T3816); `PUT /account/birth-date` y registro sin cambio; sin cambio en `error-catalog`. T3815 lee `birthDateSet` al recargar «Mi cuenta» tras la firma de T3816; `/keymaker` recompila contratos solo tras la firma.
