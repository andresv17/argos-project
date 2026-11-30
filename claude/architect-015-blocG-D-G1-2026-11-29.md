# Acta /architect — Feature 015, Bloque G (GH #111), aplicación de D-G1 = SÍ — 2026-11-29

- Rama `015-invitaciones-cuidador-qr-admin`, HEAD `e5dfb45`. Sin cambios en `src/`, `tests/`, `src/generated/`, `tasks.md` ni `terraform/`. Sin commit, sin push, sin `[x]`, sin `APPROVED`.
- Autoridad: Neo (Nivel 2) aprobó `D-G1 = SÍ` y las cifras del limitador (adenda Bloque G 1–5).

## 1. Convención real del catálogo (verificada en disco)
`src/domain/platform/admin-parameter-catalog.ts` (`ADMIN_PARAMETER_KEYS`, orden fijo) + `platform-parameters.ts`; claves en minúscula con punto (`album.*`, `scene.*`, `care.absence_min_inactive_days`); valor = texto canónico; `valueType` ∈ {INTEGER, BOOLEAN, STRING, JSON_BLOCKS}; edición por `PUT /api/admin/parameters/{key}` (`updateAdminParameter`, cuerpo `{ value: texto }`, `If-Match`/412, 422 `ERR-SCHEMA-VALIDATION-FAILED`); acceso `OPERATIONS` (`SUPER_ADMIN`, `OPERATOR`; `SUPPORT` 403). Precedente `care.absence_min_inactive_days`: se añade al catálogo cerrado **sin editar el contrato de 009/011**. Por eso `PUBLIC_STATS_THRESHOLD` y `PROMO_SOURCES` son los **defectos en código** (`feature-015-limits.ts`) y las **claves** de catálogo son `public.*` (nombres que ya constaban en `data-model.md`).

## 2. Claves exactas
| Clave de catálogo | `valueType` | Defecto (constante) | Restricciones |
|---|---|---|---|
| `public.stats_threshold` | `INTEGER` | `50` (`PUBLIC_STATS_THRESHOLD`) | `10..10000`; texto `^[1-9][0-9]{1,4}$`; `constraints: { min: 10, max: 10000 }` |
| `public.promo_sources` | `STRING` | `instagram,facebook,whatsapp,folleto,veterinaria` (`PROMO_SOURCES`) | `src1,src2,…` sin espacios, minúsculas; 1..20 fuentes distintas (`PROMO_SRC_MAX_DISTINCT`, `OTRAS` no cuenta); cada una `^[a-z0-9_-]{1,24}$`; `otras` reservada; máx. 499 caracteres |
Orden en el catálogo: posiciones 8 y 9, tras `care.absence_min_inactive_days`. Fila ausente/ilegible/fuera de rango = defecto (`INV-CFG9-003`). Sin siembra de fila (rige el defecto). Sin tabla ni migración de esquema. Cuerpo de edición `{ "value": "<texto>" }` (forma 009). Errores: **sin códigos nuevos** (`422 ERR-SCHEMA-VALIDATION-FAILED`, `412 ERR-ADMIN-PARAMETER-PRECONDITION-FAILED`, `403` de rol).
Reglas de comportamiento fijadas: la caché de `getPublicStats` se invalida al cambiar el umbral efectivo (rige en ≤ 60 s); quitar una fuente de la lista conserva su historial y sus visitas nuevas van a `OTRAS`.

## 3. `getAdminVisitsBySource`
Una fila por cada fuente configurada, en el orden de la lista, con `total: 0` si no tiene visitas; luego fuentes históricas retiradas con visitas en el rango (alfabético); al final `OTRAS` solo si tiene visitas. Máx. 200 filas (sin cambio de forma).

## 4. Limitador (reflejado en spec REQ-PUB15-003 y contrato)
Ventana 24 h por clave HMAC-SHA-256 efímera; 600 `POST`/IP/día; el 601 → `429 ERR-RATE-LIMITED` con `Retry-After` sin sumar ni prolongar la ventana. Constantes `PROMO_VISITS_PER_IP_PER_DAY = 600`, `PROMO_VISITS_WINDOW_HOURS = 24` (en `feature-015-limits.ts`, no del catálogo de `/admin`).

## 5. Archivos editados
`specs/015-.../spec.md` (REQ-PUB15-002/003/004, bloque D-G1 resuelto, constantes, SC `(i)(j)(k)`), `data-model.md` (retención 400 d, claves, `promo_visits(src, day, count)`), `contracts/openapi/public-metrics.openapi.yaml`, `contracts/schemas/public-metrics.schema.json`, `contracts/README.md`, esta acta, `claude/log-architect.md`, `claude/registro-proceso-argos.md`.

## 6. Versiones finales (todas `DRAFT`; firma de Neo al cierre del Bloque G)
- `public-metrics.openapi.yaml`: **0.2.1 → 0.2.2** (`PATCH`, `supersedes 0.2.1`; `x-sdd-status` corregido de `APPROVED` a `DRAFT`). Forma sin cambios; las claves de catálogo no son operaciones nuevas.
- `public-metrics.schema.json`: **0.1.1 → 0.1.2** (`PATCH` aditivo: `$defs` `PromoSourcesParameterValue` y `StatsThresholdParameterValue` como formato normativo; ningún `$ref` existente cambia).
- `error-catalog.json`: sin cambio. `admin-governance` y 009/011/012: sin cambio. `src/generated/` no tocado: `/keymaker` compila `v39` con 0.2.2/0.1.2.

## 7. Oráculos de conteo de catálogo 7 → 9 (autorizado por Neo; lo ejecuta /keymaker, sin relajar aserciones)
1. `tests/integration/api/t1258-parametros-admin-009.api.spec.ts` línea 23: añadir `'public.stats_threshold', 'public.promo_sources'` al final de `ORDER` (la usan las aserciones `toEqual(ORDER)` de las líneas 93 y 124). Comprobar que el cuerpo de las pruebas de escritura no asuma 7.
2. `tests/unit/presentation/t1269-editor-parametros-009.spec.ts`: añadir dos vistas (`public.stats_threshold`: value/default `'50'`, `constraints {min:10,max:10000}`, `writable:true`; `public.promo_sources`: value/default la lista, `constraints {}`) a `CATALOG`; línea ~53 título «nueve claves» y `toEqual` de claves con las dos nuevas al final; línea 199 `toHaveLength(7)` → `toHaveLength(9)` y título «nueve vistas».
3. `tests/unit/t1307-imagenes-que-caben-009.spec.ts` línea 62: `toHaveLength(7)` → `toHaveLength(9)` y título («9: … 015 con care.absence_min_inactive_days, public.stats_threshold y public.promo_sources»).
4. Hermanos (mismo patrón que Bloque F): `tests/e2e/admin/t1269-editor-parametros.spec.ts` (línea 27) y `tests/e2e/admin/t1307-imagenes-que-caben.spec.ts` (línea 19): añadir las dos filas de catálogo al mock (comentario «catálogo de 9 claves»); sin ellas el cliente rechaza el catálogo (`parameters-api.ts:95`, `items.length !== PARAMETER_KEYS.length`).
Código de cliente asociado (T2095): `PARAMETER_KEYS` y `KEY_LABEL` incorporan las dos claves. Etiquetas sugeridas (copy genérico, sin nombres de personas): «Mínimo de cuentas para mostrar las cifras públicas», «Fuentes permitidas para las visitas por QR».

## 8. Operaciones nuevas en `/api/admin/*` — visto bueno para t1525 y t1846
- **Esta decisión (D-G1) no añade ninguna operación**: las claves usan `PUT /api/admin/parameters/{key}` y `GET /api/admin/parameters`, ya registradas (`OPERATIONS`).
- **Bloque G sí suma 2 operaciones** ya declaradas en `public-metrics.openapi.yaml` (desde 0.1.0) cuando T2094 las registre en `admin-role-registry.ts`: `GET /api/admin/promo/visits` (`getAdminVisitsBySource`) y `POST /api/admin/promo/qr` (`createAdminPromoQr`), ambas `ALL_ROLES` (spec REQ-PUB15-004: lectura para `SUPER_ADMIN`/`OPERATOR`/`SUPPORT`; el QR no escribe estado). **Visto bueno breve del Architect:** las 2 son exactamente las del contrato; no abren ninguna ruta a roles con menos permisos que los declarados y no cambian el acceso de ninguna previa.
  - `t1846` (`tests/integration/t1846-rutas-admin-por-rol-013.spec.ts`): `37 → 39` (`toHaveLength` y `Set.size`), título «37 previas + 2 de promoción 015»; prefijos 10 → 11 con `/api/admin/promo` (nuevo); lista exacta de las 2 nuevas: `GET /api/admin/promo/visits`, `POST /api/admin/promo/qr`; la matriz rol × fila recorre 39 filas y los tres roles deben recibir 200/permitido (no `403`) en ambas; `forbidden` se mantiene.
  - `t1525` (`tests/security/t1525-registro-central-rutas-h7-011.security.spec.ts` y el integration de catálogo si aplica): sumar `PROMO_OPS` (2) derivado de `public-metrics.openapi.yaml` filtrando `/admin/*` (los 3 paths públicos `/version`, `/public/stats`, `/public/visits` NO son `/api/admin`); total declaradas 21 + 9 + 7 + 2 = 39 (menos las 2 públicas filtradas de 011). Aserciones `toEqual([])`, `toHaveLength(1)` y 404 uniforme quedan IGUALES. Nota: `GET /api/admin/promo/visits` y `POST /api/admin/promo/qr` exigen sesión de /admin y `X-Argos-Request` en la escritura; `POST /api/public/visits` sigue fuera del registro de /admin.

## 9. Verificación
`bash scripts/verify-traceability.sh --feature 015`: **CUMPLE** (189/189 IDs propios; pureza 0 violaciones). JSON y YAML de los contratos parsean. Ninguna ejecución de pruebas (compuerta de etapa 1 no aplica a edición documental).

FROM: Architect (/architect)
TO: Morpheus
STATUS: Validation Required
DETAILS: D-G1 aplicada en spec, data-model y contratos DRAFT (openapi 0.2.2, schema 0.1.2); claves `public.stats_threshold` y `public.promo_sources`; limitador 24 h/600 reflejado.
RECOMMENDED NEXT STEP: Morpheus despacha /keymaker T2091..T2098 consumiendo 0.2.2/0.1.2 y actualizando los oráculos 7 -> 9 de la sección 7; Neo firma los contratos y [x] al cierre del Bloque G.
