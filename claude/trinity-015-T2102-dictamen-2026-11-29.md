# /trinity — Dictamen T2102 (feature 015, MEDIA-2) — 2026-11-29
Solo lectura (HEAD 947fad8 + cambios sin commit de Bloque G). No se editó código ni tests.

## 1. Evidencia por archivo (fetch en la interfaz)
- `src/presentation/web/promo-visit.ts`: único `fetch` real de las tres fuentes con escritura. L42-48: `POST /api/public/visits`, `credentials: 'omit'` (L44), `referrerPolicy: 'no-referrer'` (L45), `X-Argos-Request: '1'` (L46), cuerpo `{ src }` recortado a 64 (L17, L27). Ruta relativa, sin `notifyActivity`, sin cookie ni almacenamiento (`document.cookie`/`localStorage` ausentes), sin timers, resultado ignorado (`.catch`). Una sola vez (guarda de módulo L22, L34).
- `src/presentation/web/use-public-stats.ts`: L30 `GET /api/public/stats`, `credentials: 'omit'`, solo `Accept`. Sin `notifyActivity`, sin cookie, sin timers (un único `useEffect` al montar, sin dependencias; no hay sondeo). GET: no requiere `X-Argos-Request`. Respuesta validada con `parsePublicStats` (enteros >= 0). Sin `referrerPolicy`: no era exigible (la regla `no-referrer` se pidió para promo-visit.ts; el GET no lleva token ni `src`). Observación BAJA: añadir `referrerPolicy: 'no-referrer'` sería higiene gratuita, no bloquea.
- `src/presentation/web/App.tsx`: NO llama a fetch por su cuenta. L76 solo inyecta `globalThis.fetch(input, init)` como `fetchImpl` de `capturePromoVisit`; el `init` (con `credentials: 'omit'`, `no-referrer`) lo fija promo-visit.ts. Es la única razón por la que entra en la lista (el regex `\bfetch\b` casa `globalThis.fetch`). Sin `notifyActivity`, sin credentials propio, sin cookie. Observación BAJA: la llamada ocurre en el cuerpo del render (efecto en render), protegida por la guarda de módulo; no es riesgo de seguridad.

## 2. Dictamen
(a) CUMPLE. Los tres archivos respetan INV-AUTH2-002: sin `notifyActivity` (por tanto no renuevan sesión), `credentials: 'omit'` donde hay petición propia, `referrerPolicy: 'no-referrer'` en promo-visit.ts, sin cookie, sin timers/sondeo/focus/visibilidad (las otras aserciones del archivo de prueba siguen verdes: ninguno usa `setTimeout`/`setInterval`).
(b) La lista blanca puede ampliarse SIN relajarla, siempre que se añadan aserciones de contenido por archivo (patrón TRI-02), no solo nombres.
(c) Sin bloqueos.

## 3. Aserción que debe quedar (L64, orden `sort()` por UTF-16: 'App.tsx' antes de minúsculas; 'use-public-stats.ts' antes de 'user-avatar-api.ts' porque '-' < 'r')
```ts
expect(files.filter((f) => /\b(fetch|XMLHttpRequest)\b/.test(f.text)).map((f) => f.path).sort()).toEqual(['App.tsx', 'care-api.ts', 'care-link-api.ts', 'care-link-public-api.ts', 'chip-api.ts', 'co-ownership-api.ts', 'emergency-api.ts', 'media-api.ts', 'pages/AboutPage.tsx', 'promo-visit.ts', 'scene-api.ts', 'share-api.ts', 'use-public-stats.ts', 'user-avatar-api.ts']);
```
Y, justo debajo del bloque de AboutPage, aserciones de contenido (comentario: "T2095 (015, #111; /trinity T2102, precedente TRI-02; requiere visto bueno de /architect")):
```ts
const promo = files.find((f) => f.path === 'promo-visit.ts')!.text;
expect(promo).not.toMatch(/notifyActivity|credentials\s*:\s*['"](include|same-origin)['"]|localStorage|sessionStorage|indexedDB|document\.cookie|https?:\/\/|setTimeout|setInterval/);
expect([...promo.matchAll(/credentials\s*:\s*['"]omit['"]/g)]).toHaveLength(1);
expect(promo).toMatch(/referrerPolicy: 'no-referrer'/);
expect(promo).toMatch(/'X-Argos-Request':\s*'1'/);
const publicStats = files.find((f) => f.path === 'use-public-stats.ts')!.text;
expect(publicStats).not.toMatch(/notifyActivity|credentials\s*:\s*['"](include|same-origin)['"]|localStorage|sessionStorage|indexedDB|document\.cookie|https?:\/\/|setTimeout|setInterval|method: '(POST|PUT|PATCH|DELETE)'/);
expect([...publicStats.matchAll(/credentials\s*:\s*['"]omit['"]/g)]).toHaveLength(1);
const appRoot = files.find((f) => f.path === 'App.tsx')!.text;
expect(appRoot).not.toMatch(/notifyActivity|credentials\s*:|XMLHttpRequest/);
expect([...appRoot.matchAll(/\bfetch\b/g)]).toHaveLength(1);
```
Nota: el `.sort()` de la aserción de `setTimeout` (L56) no cambia; los tres archivos no lo usan. Si /architect/Neo prefiere no tocar App.tsx en la lista, la alternativa es mover el `globalThis.fetch` a promo-visit.ts (default de `fetchImpl`), fuera de alcance de esta revisión.

## 4. Punto 2 (entropía SecureTokenPort en person-id.ts y admin-governance-stepup-store.ts)
El acta `claude/architect-015-T2102-entropia-2026-11-29.md` NO existe aún. No se emite visto bueno. Condiciones de seguridad que se exigirán al revisarla (adelanto, no dictamen): fuente CSPRNG (`crypto.randomBytes`/`randomUUID`) detrás del puerto, sin `Math.random`/`Date.now` como entropía; fallo del puerto = denegar (nunca valor por defecto ni reintento con fuente débil); tokens/ids de paso-up no registrados en logs; igualdad de comparación en tiempo constante donde se compare un token; el dominio (`person-id.ts`) recibe el puerto por inyección sin importar `node:crypto` (pureza de capa); doble inyectable en pruebas con valores deterministas solo en tests; sin cambiar la longitud/formato de ids existentes sin migración.

FROM: /trinity
TO: Morpheus
STATUS: Validation Required
DETAILS: Acta en claude/trinity-015-T2102-dictamen-2026-11-29.md. (a) CUMPLE: promo-visit.ts L42-48 (omit, no-referrer, X-Argos-Request), use-public-stats.ts L30 (omit, GET, sin actividad), App.tsx L76 solo inyecta fetch sin credentials propio; ninguno usa notifyActivity, cookie ni timers. (b) La lista blanca se amplía a 14 entradas (texto exacto en el acta) mas aserciones de contenido por archivo, sin relajar. (c) Sin bloqueos; dos observaciones BAJA (referrerPolicy opcional en stats; fetch en render de App). Punto 2: el acta de entropía no existe; sin visto bueno, condiciones adelantadas.
RECOMMENDED NEXT STEP: /keymaker aplica la aserción y las aserciones de contenido del acta en ui-invitation-logs.security.spec.ts (con visto bueno de /architect y Neo); tras generar el acta de entropía, re-despachar /trinity para el punto 2.
