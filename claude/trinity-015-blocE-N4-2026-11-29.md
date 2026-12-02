# Acta Trinity — Bloque E, revalidación corta N4 (token en el cuerpo) — Feature 015 (#90)

- Fecha: 2026-11-29 · HEAD `ce21e46` · Solo lectura (sin ediciones en src/, tests/, specs/).
- Alcance: `POST /care-links/open`, `/care-links/log`, `/care-links/log/revert` (contrato 0.2.0, esquema 0.2.0, spec REQ-ENL15-002/007, INV-ENL15-005..010). Evaluación de contrato + código base vigente (`cloud-logging.ts`, `csrf-guard.ts`, `security-headers.ts`). No existe aún código de las rutas `care-links` en `src/` (solo tipos generados): lo no verificable en código queda como prueba obligatoria para el Keymaker.

## Veredicto: CUMPLE CON RESERVAS (0 BLOQUEANTE · 0 ALTA · 2 MEDIA · 3 BAJA · 2 INFO)

N4 cierra H-05 (token fuera de ruta/consulta) y la parte de contrato de H-01/H-06/H-07. Los tres POST no llevan token en URL: ninguna ruta tiene parámetro (`/care-links/open`, `/log`, `/log/revert`); `CareLinkCreated.path` = `/c/#<43>` (fragmento).

## 1. Token fuera de la URL; cuerpo; cabeceras
- Token fuera de URL: PASS (openapi `paths` sin parámetros de token; `care-links.openapi.yaml` descripción y `description` de cada operación "Token en el CUERPO (D5)").
- Cuerpo JSON `additionalProperties:false`, `token` string; el tipo `CareLinkToken` fija 43 car. base64url = 32 bytes CSPRNG = 256 bits (`care-link.schema.json` `CareLinkToken`). El servidor no valida formato en borde (404 uniforme): correcto. PASS.
- Cabeceras no-store/noindex/no-referrer: declaradas en 200/201/204 y en `PublicProblem` (403, 409, 422), `PublicRateLimited` (429), `LinkNotFound` (404); INV-ENL15-005 extiende a 5xx, HEAD, OPTIONS, rutas desconocidas y shell `/c/*`. PASS en contrato. Reservas: M-1, B-1, B-2.
- Código vigente: `security-headers.ts:38` ya pone `Referrer-Policy: no-referrer` global; `Cache-Control`/`X-Robots-Tag` del espacio y `/c/*` aún no existen (Keymaker, T2052).

## 2. Redacción de logs y persistencia cliente
- `cloud-logging.ts:127-128` `serializeRequest` solo emite método + plantilla de ruta (`routeOptions.url`) o `UNROUTED_URL`: el cuerpo y la URL real no se registran; con el token en cuerpo el riesgo de log es bajo. PASS.
- Contrato exige redactor por forma de `/c/<seg>` y `/api/care-links/<seg>` y del campo `token` (REQ-ENL15-007, INV-ENL15-006, NFR-015-005). En código **no existen aún**: `EMERGENCY_PATH_PATTERN` (`cloud-logging.ts:66-71`) cubre solo `/e/` y `/api/emergency/`; `SHARED_PATH_PATTERN` (`:58`) solo `/shared/`; `SENSITIVE_FIELDS` (`:75`) no contiene `token`. Ver M-1.
- H-19 / INV-ENL15-010 cubre el token de **creación** (no persistir). No cubre el token que la SPA pública lee del fragmento. Ver M-2.

## 3. CSRF residual (rutas POST públicas sin sesión)
Riesgo residual **bajo / aceptable**:
- CSRF clásico requiere autoridad ambiente (cookie). Las rutas públicas no usan cookie (`security: []`, INV-ENL15-002/008, `credentials:'omit'`); la autoridad es el token en el cuerpo, que un atacante cross-site no conoce (256 bits; si lo conoce, no necesita CSRF).
- `X-Argos-Request: 1` obligatorio (`csrf-guard.ts:24-28`; las rutas `care-links` no están en las exenciones, así que se aplica; contrato `CsrfHeader`): cabecera personalizada fuerza preflight CORS; no hay CORS permisivo evaluado. Sirve de defensa en profundidad, no de secreto.
- Límites: IP antes de resolver (alto) y por token tras resolver (`CARE_LINK_WRITES_PER_TOKEN_PER_HOUR`); contador creado solo con token válido (sin crecimiento por tokens falsos). Orden 403 (cabecera) → 429 IP → 404 → 429 token: el 403 no es oráculo del token.
- Acciones limitadas a DONE de rutinas de una mascota y revertir lo propio; impacto acotado. Residual: INFO-1, B-3.

## 4. Hallazgos

### MEDIA
- **M-1 (MEDIA) — Redactor por forma del token aún sin implementar y `token` no está en `SENSITIVE_FIELDS`** (`src/infrastructure/http/cloud-logging.ts:58,66-71,75`). Con el token en cuerpo, la fuga realista es por un registro/serializador de error que incluya el cuerpo o un mensaje de validación que lo repita, y por `/c/<seg>`/`/api/care-links/<seg>` mal enrutados. Acción (Keymaker, T2052): añadir `token` a `SENSITIVE_FIELDS`, patrones `/c/` y `/api/care-links/` sin anclar y con `%2f`, y un patrón de valor `[A-Za-z0-9_-]{43}` tras la clave `token` en texto serializado; pruebas: cuerpo con token en logs de acceso/error/auditoría, mensajes 422/400 que no repitan valores del cuerpo, `instance` constante.
- **M-2 (MEDIA) — Falta norma sobre dónde guarda el token la SPA pública receptora** (`spec.md:124,129,141`). INV-ENL15-010 solo cubre el token de creación. Tras `replaceState` a `/c/` el token solo existe en el estado de la SPA: debe vivir solo en memoria JS (no `localStorage`/`sessionStorage`/IndexedDB/cookie/URL), con consecuencia de UX explícita (recargar = volver a abrir el enlace compartido). Acción: Architect añade la frase a INV-ENL15-010 (o INV nuevo) y Keymaker prueba (H-19 extendido). Si no se formaliza, queda a criterio del implementador.

### BAJA
- **B-1 (BAJA) — Errores de infraestructura sin cobertura explícita**: 400 por JSON ilegible, 413 por cuerpo grande, 415 por tipo de contenido y 5xx no figuran en `care-links.openapi.yaml` (solo en prosa de INV-ENL15-005). Acción: prueba de cabeceras en 400/413/415/5xx y `bodyLimit` bajo (p. ej. ≤ 4 KiB) en las tres rutas para evitar trabajo previo a resolver el token; `token` `maxLength:256` es solo documental.
- **B-2 (BAJA) — 403 CSRF se lanza en un `onRequest` global** (`csrf-guard.ts:28`), antes del plugin del espacio; sus cabeceras no-store/noindex/no-referrer dependen de un hook global de `onSend`/`onRequest` por prefijo, no del plugin. Acción: prueba específica de 403 sin `X-Argos-Request` con las tres cabeceras.
- **B-3 (BAJA) — Contadores de límite por IP/token**: IP efectiva tras proxy (Cloudflare/Cloud Run) y multi-instancia (H-20, ya a `/link`); no es regresión de N4.

### INFO
- **I-1**: el historial del navegador y vistas previas de mensajería ven `/c/#<token>`; el fragmento no llega al servidor ni a `Referer`, y `replaceState` reduce, no elimina, la exposición local (aceptado por D5 = A).
- **I-2**: abrir no tiene efectos (sin "primer uso"), un bot de previsualización que ejecute JS no consume nada.

## 5. Tabla de vectores
| Vector | Estado |
|---|---|
| Token en URL/Referer/historial servidor | PASS (diseño) |
| Entropía y almacenamiento (256 bits, SHA-256 en BD) | PASS (contrato) |
| Cabeceras 200/404/429/403/5xx y `/c/*` | PASS en contrato; verificar en código (M-1, B-1, B-2) |
| Redacción de logs | PASS parcial: serializador seguro; redactor/campo pendientes (M-1) |
| Persistencia cliente (H-19) | Reserva (M-2) |
| CSRF / abuso | Residual bajo |

## 6. Pruebas exigidas (tras implementar, `tests/security/`)
1. Ninguna petición/URL/`Referer`/log contiene el token (cuerpo en las tres rutas).
2. Cabeceras en 200/201/204/403/404/422/429/400/413/415/5xx, HEAD, OPTIONS y `/c/*`.
3. 404 byte a byte idéntico (ausente, corto, 300 car., vencido, revocado, ajeno en revert).
4. Redactor: `token` en objeto anidado y texto; `/c/<seg>`, `/api/care-links/<seg>`, `%2f`.
5. Con cookie `argos_session` presente: resultado y autoría idénticos; sin `Set-Cookie`.
6. Almacenamiento del navegador vacío tras abrir y tras crear.

