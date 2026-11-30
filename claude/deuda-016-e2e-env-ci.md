# DEUDA-016-E2E-ENV-CI — Variables del e2e de la ficha QR en CI

Registrada: 2026-11-30 por /morpheus, según decisión de Neo (Logos, firma del Bloque D de la Feature 016).
Estado: ABIERTA. No bloquea la Feature 016 en local.

El e2e `tests/e2e/notificaciones-016/notificaciones-016-bloque-d.spec.ts` necesita `PHONE_HMAC_KEY` y `ARGOS_PUBLIC_BASE_URL`. Sin ellas las rutas de la ficha QR no se registran y devuelven 404.

Hoy se pasan por el entorno del comando:
`PHONE_HMAC_KEY=e2e-phone-hmac-key-0123456789abcdef0123456789 ARGOS_PUBLIC_BASE_URL=http://127.0.0.1:5981 E2E_API_PORT=3981 E2E_WEB_PORT=5981 npx playwright test tests/e2e/notificaciones-016 --project=chromium`

Pendiente: que `playwright.config.ts` (o el workflow de CI) aporte ambas variables. No se toca `playwright.config.ts` en esta feature (Neo, Nivel 2, decisión a).
