# Diagnóstico 021 (T3021, #138, REQ-PER21-003) — cold start y cascadas de las vistas principales

Autor: /keymaker · 2026-12-04 · Solo lectura (sin datos de usuario). Método: lectura estática del código de presentación y trazado de las peticiones por vista (rama 021-fotos-invitaciones-pulido-residual, base 4dd581b).

## Límite declarado
No se midieron tiempos reales de cold start (el servidor dormido es un hecho de hosting, no reproducible en local) ni tiempos de red. Este acta lista la **topología de peticiones** (qué espera a qué). Los tiempos de pared quedan para la verificación manual de T3033 / Playwright. El aviso de 4 s (T3030) ya cubre la percepción del cold start; lo que sigue reduce el número de viajes en serie después de que el servidor despierta.

## Peticiones por vista (tras el montaje, ya con sesión)
| Vista | Peticiones (S = en serie tras la anterior, P = en paralelo) |
|---|---|
| Mascotas (`PetsPage`) | `GET /households` (P) · `GET /pets` tarjetas (P) · **`GET /pets` otra vez** al llegar `/households` (S, redundante) · `GET /pets/{id}/dashboard` (S tras tarjetas, necesita id) · tras el dashboard: ownership, estado QR, assignments (P entre sí) |
| Mascotas con `?pet=<id>` (enlace de notificación) | `GET /households` (S) · luego **un `GET` de tarjetas por contexto en serie** (`locatePetContext`: Mis mascotas, Tipi 1, Tipi 2…) (S x N) |
| Tipis (`HouseholdsPage`) | `GET /households` + `GET /invitations` (P, ya en `Promise.all`) · `GET /pets` propias (P) · por detalle: `GET /households/{id}/pets` (P) y **otro `GET /pets` propias** (duplicado, 2.ª instancia del hook) · ownership por mascota (S tras la lista, en paralelo entre sí) |
| Solicitudes | `Promise.all` por grupo (ya paralelo) |
| Sesión | `GET /auth/me` previo a todo (necesario: autoridad de sesión) |

## Hallazgos
1. **H-PER-1 (cascada real):** `locatePetContext` recorre los contextos con `await` dentro de un `for`; con N Tipis son N viajes en serie antes de poder pintar la ficha de un enlace de notificación. Las lecturas son independientes. -> T3026: «Mis mascotas» se consulta primero (si la mascota está allí no se pregunta por ningún Tipi, regla de REQ-NOT16-009) y los Tipis salen a la vez; el resultado sigue siendo el primer contexto, en el orden de las opciones, que contiene la mascota.
2. **H-PER-2 (lectura duplicada):** `loadCards` dependía de la identidad de `options`; al llegar `/households` se relanzaba `GET /pets` ya en vuelo. -> T3026: `options` se lee por ref; la lectura depende del contexto elegido.
3. **H-PER-3 (lectura duplicada entre vistas):** `useOwnedPets` leía `GET /pets` sin caché, dos veces en Tipis y sin reutilizar lo ya cargado en Mascotas. -> T3026: pasa por la caché SWR con el mismo recurso (`/pets?`) y la misma forma que las tarjetas; la vuelta Mascotas -> Tipis la pinta al instante y revalida.

## Dependencias que NO se paralelizan (y por qué)
- Dashboard tras tarjetas: necesita el id de la mascota activa.
- Ownership / QR / assignments tras el dashboard: la petición depende del rol y del permiso (`assignPetToHouseholds`) que trae el dashboard; adelantarlas sería pedir sin saber si el rol puede leerlas (seguridad, T3061).
- `GET /auth/me` previo: autoridad de la sesión.
- Co-propiedad por mascota tras la lista de mascotas del Tipi: necesita los ids.

## Fuera de alcance / no hecho
- Medición de tiempos y cold start real: T3033 / Playwright.
- Consolidar endpoints (p. ej. un solo `GET` agregado) cambiaría contratos: no se propone aquí.

## Observaciones BAJA corregidas en el mismo bloque
- (a) `HouseholdsPage`: si fallaba la primera lectura, el esqueleto seguía visible junto al error. Ahora `showListSkeleton(loaded, loadFailed)`; no se marca `loaded` para no afirmar «Aún no perteneces a ningún Tipi» ante un error.
- (b) H-T3022-1: `swrRead` evicta la entrada de la lectura que devuelve 403 o 404 (otros errores conservan el dato previo).

Nota: la prueba `notification-center-016` (REQ-NOT16-009) esperaba parar en el primer Tipi que contiene la mascota; ahora se consultan todos los Tipis a la vez y gana el primero en orden. Se ajustó solo ese `calls` esperado.
