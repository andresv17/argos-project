# Acta Sentinels — Feature 018, Bloque B, TERCERA PASADA (2026-12-02)

FROM: Sentinels (/sentinels, haiku) · TO: Morpheus · STATUS: Validation Required
Rama: 018-seguridad-2-0 · Solo local (127.0.0.1, puerto 3599, BD SQLite desechable en scratchpad). Sin commit, sin push, sin [x]. Sin cambios en src/, terraform/, .github/, tasks.md ni specs.
Scripts y salidas: `claude/evidencia-018-tercera-pasada/` (sin cookies ni contraseñas; verificado con grep).

## Veredicto

| Hallazgo | Estado tras la remediación de keymaker (B9) | Medición en vivo |
|---|---|---|
| H-018-B6-04 (requestTimeout sin límite, `app.ts:96-99`) | **Verificado: cierra en plazo** | Cuerpo detenido sobre login: 408 y cierre a **64,7 s** (run 1) y **64,2 s** (run 2). Ventana esperada 60–65 s. |
| H-018-B6-03 (cuerpos detenidos agotan el cupo de subidas, `media.routes.ts:49-83`, `app-config.ts:431`) | **Verificado: cupo por usuario y corte por inactividad funcionan** | 4 cuerpos detenidos de A: 2 retenidos (cortados a **10,0 s** por inactividad), 2 rechazadas con 429 `ERR-RATE-LIMITED` al instante. Subida legítima de B mientras A tenía 2 retenidas: **201**. Subida legítima de A con su cupo lleno: 429 (control). Tras el corte: A **201**, B **201**. |

Conclusión: ninguno de los dos hallazgos queda abierto por comportamiento en vivo. No hay rojas nuevas.

## H-018-B6-04 — medición de requestTimeout

- Configuración efectiva: `requestTimeout` = `HTTP_REQUEST_TIMEOUT_MS` = 60 000 ms (`app-config.ts:433`, valor por defecto de `buildApp`). `headersTimeout` = 30 000 ms y `connectionsCheckingInterval` = 5 000 ms (derivados en `app.ts:96-99`).
- Método: `POST /api/auth/login` con `Content-Length` 4096, se envía 1 KiB y no se termina el cuerpo. Ruta elegida porque no tiene guarda de inactividad propia; así se aísla `requestTimeout`.
- Resultados: run 1 `responseAfterMs` 64 731, `closedAfterMs` 64 737, status 408 (`claude/evidencia-018-tercera-pasada/timeout-login-run1.json`). Run 2 64 187 / 64 193, status 408 (`timeout-login-run2.json`).
- Lectura: el cierre llega a 60 s + desfase del intervalo de comprobación (≤ 5 s). Las dos muestras caen entre 64,2 y 64,7 s, cerca del tope de 65 s. Dentro del plazo, pero sin margen amplio: si Morpheus quiere holgura, bajar `HTTP_REQUEST_TIMEOUT_MS` o el intervalo es decisión de Neo/keymaker, no de esta pasada.
- Subida de medios con cuerpo detenido (`timeout-media-run1.json`): cierre a **10 008 ms** (`ECONNRESET`), cortado por la guarda de inactividad (`media.routes.ts:71`), antes que `requestTimeout`.
- Antes de B9 (auditoría profunda): sin cierre a 70 s. Ahora se cierra a 64,2–64,7 s. Hallazgo cerrado por comportamiento.

## H-018-B6-03 — cupo por usuario 2 de 4 e inactividad 10 s

- Configuración: `ARGOS_MEDIA_MAX_CONCURRENT_UPLOADS` = 4 (`app-config.ts:229`); cupo por usuario `max(1, floor(4/2))` = 2 (`media.routes.ts:53`); inactividad `MEDIA_UPLOAD_BODY_IDLE_MS` = 10 000 (`app-config.ts:431`).
- Escenario (`slots-run1.json`): A abre 4 subidas con cuerpo detenido (5 MiB declarados, 1 KiB enviado). Resultado: retenidas 1 y 2 (ECONNRESET a 10 007 y 10 006 ms, cortadas por el servidor); rechazadas 3 y 4 con 429 `ERR-RATE-LIMITED` a 5-6 ms.
- Con las dos retenidas de A activas (medido a 1,5 s): subida legítima de B = **201** (14 ms). Subida legítima de A = **429** (control negativo correcto).
- Tras el corte: subida legítima de A = **201** (7 ms) y de B = **201** (4 ms). Los slots se liberan al cortar la conexión.

Residuales (no son hallazgos nuevos, para decisión de Morpheus/Neo):
1. Un usuario con goteo lento (1 byte cada < 10 s) puede mantener 2 de 4 slots ocupados de forma indefinida con nuevas conexiones; `requestTimeout` acota cada una a ~64 s. Otros usuarios conservan 2 slots. Es el diseño pactado, pero el usuario ruidoso degrada solo sus propias subidas.
2. Cloud Run con `max_instance_count = 2` (regla S-3 de 015): el cupo es por proceso; el tope global efectivo es ×2 y el por usuario también ×2 entre instancias. No medido en esta pasada (una sola instancia local).

## Gates de etapa 1 (sobre el estado actual, sin cambios de código)

- `npx tsc --noEmit`: RC 0 (`tsc.log`).
- `vitest` dirigido: `keymaker-018-b6-03-cupo-por-usuario`, `keymaker-018-b9-remediacion`, `sentinels-018-bloqueB-uploads`: **3 archivos, 19/19 PASS** (`vitest-dirigido.log`).
- `bash scripts/verify-oracles.sh`: RC 0, 914 archivos, **0 débiles, CUMPLE** (`verify-oracles.log`).
- `bash scripts/verify-traceability.sh --feature 018`: RC 0, **CUMPLE**, pureza 0 violaciones (`verify-traceability-018.log`).

## Entorno y limitaciones

- Servidor propio en 127.0.0.1:3599 (`tsx`, `loadAppConfig` con SQLite en scratchpad, `ARGOS_MEDIA_DRIVER=memory`, `ARGOS_SCENE_DRIVER=fake`). Cerrado al terminar por su PID; no se usó `pkill`. Puertos 3100, 5173, 3199, 3299 y 3399 no tocados.
- Usuarios de prueba: `dast-local-018` (ya existente en la copia de la BD profunda) y dos usuarios nuevos creados solo en la BD desechable, activados en esa copia (`setup-usuarios.mjs`). Mascotas creadas en esa BD. Ninguna petición a producción ni a `*.run.app`.
- Limitación: una sola instancia, sin Cloud Run ni Cloud Armor. La ventana de `requestTimeout` se midió con dos muestras.

## Recomendación

Cerrar H-018-B6-03 y H-018-B6-04 en el registro de hallazgos de Morpheus (verificados). Tarea T2566 sigue dependiente de decisión de Morpheus: los probes viven en `claude/evidencia-018-tercera-pasada/` y no son specs de vitest; si se quieren en el gate, promoverlos a spec con socket real (asignar a /keymaker). Neo decide si acepta los residuales 1 y 2.

FROM: Sentinels · TO: Morpheus · STATUS: Validation Required
RECOMMENDED NEXT STEP: `/morpheus` registra H-018-B6-03 y H-018-B6-04 como verificados en vivo; `/keymaker` promueve `tercera-live.mjs` a spec con socket real si Morpheus lo pide; Neo decide la aceptación de los residuales 1 y 2.
