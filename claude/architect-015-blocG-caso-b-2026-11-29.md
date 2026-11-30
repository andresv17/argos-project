# Acta /architect — Feature 015, Bloque G (GH #111), enmienda Caso B de texto — 2026-11-29

- Rama `015-invitaciones-cuidador-qr-admin`, HEAD de partida `9095ec0`. Sin cambios en `src/`, `tests/`, `terraform/`, `tasks.md` ni `data-model.md`. Sin commit, sin push, sin `[x]`.
- Insumos: adenda VR-1..VR-5 de `claude/decisiones-neo-015-2026-11-29.md`, actas `/rama` (T2090) y `/sati` (T2090).

## 1. Aplicado (solo lo aprobado por Neo)
| ID | Dónde | Efecto |
|---|---|---|
| VR-1 / R-U1 / R-U5 | spec REQ-PUB15-002, INV-PUB15-002, SC; openapi `getPublicStats`; schema `PublicStats` | Paso 10 a la baja; umbral sobre bruto; el redondeo nunca anula un valor válido. D-G2 resuelta. |
| VR-2 | spec REQ-PUB15-002; openapi; schema | Dueño = usuario `ACTIVE` (con o sin mascotas); mascotas de dueños `ACTIVE`, incluidas fallecidas, sin desglose. |
| VR-3 | spec REQ-PUB15-004; openapi `getAdminVisitsBySource` | Retención `promo_visits` 400 días (`day < hoy_Bogotá − 400`); rango `from`/`to` máx. 400 días, 422 si excede (el 422 ya existía en la forma). |
| VR-4 | spec REQ-PUB15-004; openapi | `/admin` sin umbral; copy explícito de nombre de campaña; prohibido nombres de personas/mascotas como fuente; `OTRAS` reservada y fuera del tope de 20 (H-RAMA-T2090-08). |
| VR-5 | spec REQ-PUB15-003 | Exclusión en `terraform/logging.tf` de `httpRequest.requestUrl:"/api/public/visits"` y landing con `src=`. **Tarea de infraestructura identificada: `T2100` (`/link`)**, precondición de activación, no bloquea merge. Terraform NO editado. |
| Medias /rama | spec REQ-PUB15-003; openapi `recordPromoVisit` | Limitador: HMAC-SHA-256 con clave aleatoria efímera al arranque (no derivada de `ARGOS_AUDIT_HMAC_SECRET`), sin loguear clave/hash/IP; `fetch` con `referrerPolicy: 'no-referrer'` y `credentials: 'omit'`. Limitador por instancia documentado (H-RAMA-09). |
| H-G1 (ALTA sati) | spec REQ-PUB15-003 y SC | Corrección de spec explícita: la landing no tiene ruta propia; `src` se captura en el primer render de la raíz de rutas, por encima de `Guard` y antes de `Navigate`, un solo POST, y se quita de la URL con `replaceState`. Criterio (e) de prueba roja para T2091. |
| Q15-14 / H-G4 | spec REQ-PUB15-001 | `package.json` `1.0.0` -> `0.15.0` (retroceso de SemVer firmado; solo T2092 lo toca). |

## 2. Contrato
- `public-metrics.openapi.yaml` 0.2.0 -> **0.2.1 DRAFT** (`PATCH`, `supersedes 0.2.0`); `public-metrics.schema.json` 0.1.0 -> **0.1.1 DRAFT** (`PATCH`). Solo descripciones; forma y `additionalProperties:false` intactas; `error-catalog.json` sin cambio. Neo firma `APPROVED`. `src/generated/` no se toca; Keymaker no consume 0.2.1/0.1.1 antes de la firma (la forma es idéntica, así que no hay impacto en la compilación).
- `contracts/README.md`: sección de la enmienda PATCH del Bloque G.

## 3. Pendiente de Neo (Nivel 2) — NO resuelto
- **D-G1**: endpoint o claves de catálogo (`PUBLIC_STATS_THRESHOLD`, `PROMO_SOURCES`) para editar umbral y lista blanca en `/admin`, y que `getAdminVisitsBySource` devuelva todas las fuentes de la lista con `total: 0`. Cambia el contrato; queda explícito en spec (INV-PUB15-002 bloque «Pendiente de Neo»). Recomendación de /sati: claves de catálogo + filas con 0. Hasta su firma, T2093..T2095 no deben asumir nada.
- Cifras del limitador por IP (VR-6 de /rama, ventana ≤ 24 h, tope): decisión del Architect, **no fijada aún**; la propongo al abrir T2094: ventana 24 h, tope de 600 POST por IP y día (cifra de trabajo, parámetro de `feature-015-limits.ts`). Neo puede ajustar.

## 4. Observaciones fuera de alcance de esta misión
- `data-model.md` (Bloque G) aún dice «retención propuesta: 400 días» y nombra `public.stats_threshold`/`public.promo_sources`; alinear (retención firmada; claves dependen de D-G1) en el siguiente paso. `plan.md` ADR-015-11 puede citar paso 10 y HMAC.
- Copy de UI de /sati (D-G3 landing = `/login`, D-G4 hoja impresa) no se tocó.

## 5. Verificación
- `bash scripts/verify-traceability.sh --feature 015`: **CUMPLE** (189/189 IDs propios mapeados; pureza 0 violaciones). JSON y YAML parsean.

FROM: Architect (/architect)
TO: Morpheus
STATUS: Validation Required
DETAILS: enmienda de texto aplicada; D-G1 pendiente de Neo.
RECOMMENDED NEXT STEP: Morpheus escala D-G1 a Neo; firmar 0.2.1/0.1.1; luego T2091.
