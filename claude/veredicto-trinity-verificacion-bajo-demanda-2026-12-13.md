# Veredicto /trinity — T3837 verificación de correo bajo demanda (0743734..HEAD, 2026-12-13)

Veredicto: APROBADO CON CONDICIONES (CRIT 0, ALTA 0, MEDIA 0, BAJA 2, INFO 3). Solo lectura; sin cambios en src/tests/specs.

## Verificado sin hallazgo
1. Ruta (account.routes.ts:50-55): `onRequest` (sesión + CSRF) antes de leer el cuerpo; actúa solo sobre `request.userId`; cuerpo con cualquier propiedad -> 422 (email-verification-use-cases.ts, `empty`); 202 vacío con `cache-control: no-store`. Sin IDOR.
2. Límites: IP 10/h (`ipLimiter.consume`, antes de validar el cuerpo) y 60 s por cuenta con `latestCreatedAt(userId)` (por usuario, NO por correo): cambiar de correo local no lo elude. El 429 solo depende de filas de la propia cuenta; no filtra nada ajeno.
3. Token: `emitEmailVerification` genera token aleatorio, persiste solo `hashInviteToken`, `invalidateForUser` consume los anteriores, TTL de parámetro (24 h); consumo de un uso en `VerifyEmailUseCase` (`consume` atómico + 404 uniforme). El log de fallo (`email_verification_send_failed`) solo lleva `reason` y `providerStatus`: sin token ni correo.
4. Bandera apagada: la verificación solo ejecuta `markEmailVerified`; no cambia estado de cuenta. `approvalBlockedByVerification` (email-verification-use-cases.ts:191) sigue exigiendo `required`; con la bandera apagada no hay bloqueo ni desbloqueo. Efecto colateral deseado: `emailVerifiedAt` habilita restablecer clave (password-reset) y suscripciones (notification-email-preferences); es lo que el titular pide con ese botón.
5. MEDIA-2 sigue cerrada: `git diff 0743734..HEAD -- src/application/use-cases/password-reset-use-cases.ts` está vacío (0 bytes); password-reset-use-cases.ts:90 conserva `!viaGoogle && emailVerifiedAt === undefined -> null`.
6. Guardia de compile-contracts.sh (línea ~2477): el relajamiento es `route === '/account/email/verification'` (igualdad exacta, mismo patrón que `/admin/`), 4xx con descripción no vacía. Acotado a esa ruta; no afecta a otras. No abre hueco: los códigos ERR-* citados siguen validándose contra el catálogo, y 2xx/5xx no se relajan. INFO: no distingue método, pero la ruta solo tiene POST.
7. Frontend (AccountEmailVerification.tsx): mensaje uniforme «Si el correo puede verificarse…»; el 429 de cuenta (<=60 s) muestra el mismo texto uniforme y el de IP (>60 s) un texto sin promesa de envío; no hay `console`/logs; la dirección del titular se muestra solo en pantalla (sin atributos `title`/`data-*`). Sin hallazgo.

## Hallazgos
- BAJA-1 (oráculo de estado de envío, email-verification-use-cases.ts `RequestOwnEmailVerificationUseCase.execute`, ~líneas 137-156): la 2.ª petición dentro de 60 s da 429 solo si la 1.ª realmente emitió token; si el envío está pausado, no hay envío conectado, no hay correo local o ya está verificado, no se escribe nada y la 2.ª vuelve a dar 202. Un titular puede inferir «hubo emisión» vs «no» (y de paso el estado global de `email.sending_paused`), contra la promesa de 202 indistinguible del contrato. Mitigado: solo ve su propia cuenta; la UI lo enmascara. Recomendación: aceptar y documentar, o contar el enfriamiento también en los caminos sin emisión (p. ej. contador en memoria por cuenta). No bloquea.
- BAJA-2 (diferencia de tiempo): el camino con emisión hace invalidate+insert en transacción; los demás no. Diferencia de milisegundos observable solo por el propio titular. Misma mitigación/aceptación que BAJA-1.
- INFO-1: carrera de dos peticiones simultáneas pueden pasar ambas la lectura de `latestCreatedAt` (sin bloqueo); `invalidateForUser` deja un solo token vigente y el límite por IP acota el abuso. Sin impacto de seguridad.
- INFO-2: el 429 por cuenta también se dispara por el token emitido por registro/cambio de correo (comportamiento esperado, solo propia cuenta).
- INFO-3: la ruta cobra cupo IP antes de validar el cuerpo (un 422 también gasta cupo); aceptable.

## Condición
Registrar BAJA-1/BAJA-2 como riesgo aceptado o deuda (decisión de Morpheus/Neo); sin cambios de código obligatorios para cerrar T3837.
