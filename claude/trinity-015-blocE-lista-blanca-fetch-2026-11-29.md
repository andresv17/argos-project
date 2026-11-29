# Trinity 015 Bloque E: excepcion de lista blanca fetch (INV-AUTH2-002), 2026-11-29

Veredicto: APROBADO con aserciones propias (precedente TRI-02, AboutPage).

## Evidencia en codigo
- care-link-api.ts: transporte `createCareSend` (care-api.ts:177-206): X-Argos-Request, sin credentials explicito, `notifyActivity()` tras cada respuesta. Sesion del titular. No usa almacenes. Token de creacion solo en la respuesta.
- care-link-public-api.ts: unico `fetch` con `credentials: 'omit'`, `cache: 'no-store'`, `referrerPolicy: 'no-referrer'`, POST, token solo en cuerpo, sin notifyActivity, sin almacenes, sin temporizadores.
- Ninguno usa setInterval, EventSource, setTimeout, eventos de foco (los otros tests de la suite siguen en verde).

## Aserciones a anadir (exactas)
Lista blanca: anadir 'care-link-api.ts' y 'care-link-public-api.ts' (orden alfabetico, tras 'care-api.ts').
- care-link-api.ts: includes `createCareSend`; NO match /notifyActivity/ propio no es exigible (hereda del transporte) pero SI: not /https?:\/\/|setTimeout|setInterval/; not /credentials\s*:/ ; not /localStorage|sessionStorage|indexedDB|document\.cookie/; toMatch /baseUrl = '\/api'/.
- care-link-public-api.ts: not /notifyActivity|createCareSend|from '\.\/(api|care-api)/; not /credentials\s*:\s*['"](include|same-origin)['"]/; matchAll credentials 'omit' length 1; toMatch /credentials: 'omit', cache: 'no-store',\s*referrerPolicy: 'no-referrer'/; toMatch /'X-Argos-Request':\s*'1'/; not /https?:\/\/|setTimeout|setInterval/; not /localStorage|sessionStorage|indexedDB|document\.cookie/; not /method: '(GET|PUT|PATCH|DELETE)'/; las tres rutas `/care-links/open|log|log\/revert` y ninguna ruta con token interpolado (not /\$\{token\}|\+ token/); baseUrl = '/api'.
- Opcional: ningun fichero de src/presentation/web (salvo comentarios) escribe el token en almacenes: cubierto por M-2 (pendiente de Architect/Keymaker en la SPA /c/).

## No relajar
- El regex general de fetch/XMLHttpRequest y el `toEqual` de la lista (no pasar a toContain).
- Los tests de sondeo/foco/temporizadores y de X-Argos-Renewal.
- La exigencia `credentials 'omit'` solo en el cliente publico; el del titular NO debe declarar credentials.

## Reservas heredadas (sin cambio)
M-1 (redactor de logs) y M-2 (token solo en memoria en la SPA publica) siguen abiertos segun acta N4.
