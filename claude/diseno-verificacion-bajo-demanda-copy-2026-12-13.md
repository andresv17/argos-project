# Acta de diseño — Verificación de correo local bajo demanda y copy «Olvidé mi contraseña» (2026-12-13)

Autor: /architect · Orden: Neo vía Morpheus (decisiones 1 y 4) · Estado: DRAFT, sin firma, sin commit.

## Tarea 1 — Verificación bajo demanda (REQ-AUT23-015)
- **Problema:** con `email.verification_required` apagado, `issueEmailVerification` devuelve `null` (`email-verification-use-cases.ts`, comprobación `!params.required`); el correo local no se puede verificar y `password-reset-use-cases.ts` (MEDIA-2 /trinity) no envía a un correo local sin verificar.
- **Diseño:** `POST /account/email/verification` (`requestOwnEmailVerification`), junto a `/account/primary-email` y `/account/birth-date` (mismo `onRequest` de sesión + CSRF global de `account.routes.ts`).
  - Sin cuerpo útil: no recibe correo ni identificador; actúa solo sobre `request.userId`. Un cuerpo con propiedades = 422.
  - Emite con una variante «bajo demanda» de `issueEmailVerification` (omite `required`, mantiene: correo local presente, sin `emailVerifiedAt`, `deps.email` conectado). Entrega con `deliverEmailVerification` (ya respeta PAUSED y supresión). El token se confirma con el `verifyEmail` existente (sin ruta nueva de confirmación).
  - Respuesta: 202 vacío uniforme siempre (haya o no emisión), `Cache-Control: no-store`. 401 sin sesión; sesión restringida por clave temporal rechazada como el resto de `/account/*`; 429 por límite.
- **Rate limit: SÍ.** Reutiliza la clase existente `InvitationIpLimiter` (`email-invitation-use-cases.ts`; la misma de `resend`, 10/hora por IP) y añade enfriamiento de 60 s por cuenta calculado con el `createdAt` del último token (lectura aditiva en `EmailVerificationRepositoryPort`, detalle de /keymaker; sin tabla ni parámetro nuevos). No se crea clase de limitador nueva.
- **No reabre MEDIA-2:** (1) emitir exige sesión del titular y solo para su propio correo local; no hay camino para disparar correos a terceros ni para verificar el correo de otro; (2) `password-reset-use-cases.ts` no cambia: sigue enviando solo a correo verificado (local con `emailVerifiedAt` o el de Google). Lo único que cambia es que el titular legítimo tiene cómo verificar. `approvalBlockedByVerification` tampoco cambia (las cuentas PENDING no tienen sesión).
- **Enmienda a REQ-AUT23-010:** «apagado no escribe nada» queda acotado a registro nuevo, cambio de correo local y bloqueo de aprobación; la ruta nueva SÍ escribe un token con la bandera apagada, solo por acción explícita del titular.
- **UI (T3836):** «Mi cuenta», correo local sin verificar: «Sin verificar» + botón «Verificar correo» SIEMPRE; mensaje neutro y enfriamiento visible. `/sati` no se redisparó: es un botón en una pantalla ya prototipada; si Neo quiere prototipo, decidirlo en la firma.
- **Riesgo anotado:** si Neo enciende la bandera después, las cuentas PENDING con token no se ven afectadas (no pueden llamar la ruta); las ACTIVE no pasan por `approvalBlockedByVerification`.

## Tarea 2 — Copy «Olvidé mi contraseña» (decisión 4)
- `auth-password-reset-0.1.0` está **APPROVED** (T3737): NO se editó. Se creó `auth-password-reset-0.1.1.openapi.yaml` DRAFT (PATCH; único cambio: `x-sdd-derived (d)`, más metadatos de versión/estado y nota). Diff verificado contra 0.1.0; YAML parsea.
- `spec.md` (D23-19 y tabla de rutas y REQ-INV23-014) y `tasks.md` (T3736 y T3740) ahora dicen «Olvidé mi contraseña». T3738/T3739 no mencionaban el literal. El código ya lo trae (commit 0b9d90e).

## Tarea 3 — Verificaciones de la ronda anterior (sin editar)
- `admin-users-0.1.3`: `x-sdd-status: DRAFT`; contiene `TEST_ACCOUNT` y «30 dias»; YAML parsea. OK.
- `specs/023`: `spec.md` D23-05 (b)/(c), `plan.md`, `tasks.md` T3586/T3830 y `data-model.md` reflejan «30 días» (reserva) y 36 meses (historial). OK.

## Archivos tocados
- Nuevos: `specs/023-.../contracts/openapi/account-email-verification-0.1.0.openapi.yaml` (DRAFT), `.../auth-password-reset-0.1.1.openapi.yaml` (DRAFT), este acta.
- Editados con reemplazos acotados: `specs/023-.../spec.md` (REQ-AUT23-010 enmendado, REQ-AUT23-015, EDGE-023-031, SC-023-015, copy), `tasks.md` (T3834..T3838 nuevas sin marcar; Dep de T3633; copy en T3736/T3740), `plan.md` (Estrategia de contratos), `contracts/README.md` (2 filas + nota), `claude/log-architect.md`, `claude/registro-proceso-argos.md`.
- No tocado: WIP de Neo (FinderContactsPanel, finder-contact-texts, notification-routes, t3656, .claude/settings.json), `src/`, contratos APPROVED.

## Firmas de Neo, en este orden
1. **T3834** `account-email-verification` 0.1.0 (habilita T3835/T3836; sin él no hay código).
2. **T3838** `auth-password-reset` 0.1.1 (solo copy; independiente, puede ir en cualquier momento; el código ya tiene el texto).
3. Ya pendientes de la ronda anterior: **T3831** `admin-users` 0.1.3.
Ningún error nuevo: `error-catalog` no cambia. Tras las firmas, /keymaker añade los contratos a `scripts/compile-contracts.sh` (cierre T3784).
