# Acta /trinity — Bloque E (024, #190, T3996) — 2026-12-14
Worktree argos-wt-024, HEAD e3127ba. Revisión estática de seguridad; sin cambios a src, tests ni specs.

## Veredicto: APROBADO sin CRIT/ALTA/MEDIA. 1 BAJA, 2 INFO.

## Verificado (archivo:línea)
- oauth-landing.ts:17 CSP exacta de INV-024-008 (`default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`), sin `'unsafe-inline'`, sin script.
- oauth-landing.ts:25-33,47-49 destinos: lista cerrada `as const` de 7 literales; la función los valida en ejecución (`includes`) y el tipo impide texto libre. El HTML solo interpola `target` (constante, `&` escapado), `STYLESHEET_PATH` y `LOGO_PATH` (constantes). Ningún dato de petición (`code`, `state`, `error`) entra al HTML.
- oauth-landing.ts:37-44 cabeceras `cache-control: no-store`, `referrer-policy: no-referrer`, `x-content-type-options: nosniff`, CSP, `text/html; charset=utf-8`. Meta refresh a destino constante (:52); `<meta name=referrer>`; logo con `referrerpolicy="no-referrer"` (:56) y el enlace también (:58).
- public/oauth-continuando.css: sin `@import`, sin `url()`, sin fuentes externas (font stack del sistema); coincide con `style-src 'self'`.
- google-auth.routes.ts:85-104 callback: `applyOauthLandingHeaders` se aplica antes de todos los caminos de éxito; `code`/`state` solo van a `bounded()` y al caso de uso, nunca a la respuesta. Cookie de sesión vía `setSessionCookie` (session-auth.ts:52): `httpOnly`, `sameSite: 'strict'`, `path: '/'`, `secure` en Cloud. `argos_oauth` queda `lax` con Path acotado (correcto: debe viajar en el retorno cross-site de Google).
- admin.routes.ts:95-111 callback admin: mismos `applyOauthLandingHeaders`; `argos_admin_session` `sameSite: 'strict'`, `path: /api/admin`, `httpOnly` (:59). Reutiliza la misma CSP.
- EDGE-024-011: en el módulo no hay texto «ARGOS» en el HTML (solo «Tipi»); los fallos salen por el manejador común (problem-details.ts, sin eco de parámetros) y admin responde `uniformNotFound`. El texto del mensaje de error no menciona ARGOS en los archivos revisados.
- Riesgo de log de plataforma: CONFIRMADO. La URL con `?code=…&state=…` queda en `run.googleapis.com/requests` de Cloud Run (fuera del control de la app; documentado en cloud-logging.ts:8-9 y oauth-landing.ts:9). La app no registra `code`/`state` (serializador de petición reduce a método y ruta con plantilla). Mitigantes: `code` de un solo uso, atado a PKCE y a la cookie `argos_oauth`; el state se compara con la cookie. Riesgo bajo.
- Semgrep 1.186.0 con `p/typescript` + `p/secrets` sobre oauth-landing.ts, google-auth.routes.ts y admin.routes.ts: 110 reglas, 0 hallazgos. (El CSS no tiene reglas aplicables.)

## Hallazgos
- BAJA-1 (oauth-landing.ts:17 vs :56) — `img-src 'self'` es lo requerido y suficiente; sin defecto. Nota de robustez: la CSP depende de que `/oauth-continuando.css` y `/brand/…svg` los sirva el mismo origen; si un CDN/otro host sirve `public/`, la pantalla se vería sin estilo y sin romper seguridad. Sin acción salvo confirmar en despliegue (Link).
- BAJA-2 (admin.routes.ts:104-107) — el camino de fallo del callback admin (`uniformNotFound`) no pasa por `applyOauthLandingHeaders`; no refleja entrada y es un 404 uniforme, así que no hay fuga. Solo se anota por si se quiere `no-store`/`no-referrer` también en el fallo (verificar que el 404 uniforme ya los lleve; no comprobado en ejecución).
- INFO-1 — URL con `code`/`state` en el log de plataforma (INV-024-008, límite explícito). Recomendación formal para /link: valorar el enmascaramiento o exclusión del query del callback en el sink/exclusión de logs de Cloud Logging (`/api/auth/google/callback`, `/api/admin/auth/google/callback`), o confirmar que el riesgo residual es aceptable.
- INFO-2 — El `meta refresh` es el mecanismo que mantiene `SameSite=Strict` (spike T3992); un 302 directo perdería la cookie en Firefox/Safari. No cambiar a 302.

## No verificado
- Comportamiento en ejecución real (cabeceras en respuesta HTTP real, 404 uniforme de admin, mensaje de fallo de runtime); no se ejecutaron tests ni arrancó el servidor.
- Que `registerStaticAssets` sirva `/oauth-continuando.css` y el logo con MIME correcto y `nosniff` (no leído).
- Configuración real de logs en GCP (solo lectura del código y spec).
