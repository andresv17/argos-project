# Acta /oracle — Feature 015, Bloque G (GH #111), cierre de etapa 1 (T2098) — 2026-11-29

Rama `015-invitaciones-cuidador-qr-admin`, HEAD `e5dfb45` (cambios de los keymakers A..D SIN commit). Sin edición de src/tests/contratos, sin commit, sin push, sin [x], sin test:gate (reservado a T2102).

## 1. Alcance en disco
Propios del Bloque G (verificados por diff/untracked):
- Nuevos: `src/app-version.d.ts`, `src/application/ports/promo-visit.port.ts`, `src/application/use-cases/public-metrics-use-cases.ts`, `src/domain/platform/{promo-source,public-metrics-parameters,public-stats}.ts`, `src/infrastructure/config/app-version.ts`, `src/infrastructure/http/promo-visit-rate-limit.ts`, `routes/{public-metrics,version}.routes.ts`, repos promo (memoria, sqlite, postgres), migraciones SQLite 0046 y PG 0042, `src/presentation/admin/{PromoPanel,PromoParameterEditors,promo-api,promo-view}`, `src/presentation/web/{promo-visit,use-public-stats}.ts`, `components/{AppVersion,PublicStatsBlock}.tsx`; 7 suites nuevas (promo-visit-capture-015, t2095-promo-ui-015, public-metrics-015.api, promo-visits-persistence-015, promo-catalog-015, version-unica-015, e2e promo-metricas-015).
- Modificados: package.json (solo `version` 1.0.0 -> 0.15.0), vite.config.ts (define), scripts/build-server.mjs (define), repositories.port, maintenance-use-cases (purga), admin-parameter-catalog, feature-015-limits, admin-role-registry (+2), app.ts, `src/generated/v39/*` (compile-contracts 0.2.2/0.1.2), AdminPortal/ParametersPanel/admin-sections/parameters-api/parameters-view/styles.css, App.tsx, LegalFooter, AuthPages, contratos/spec/data-model (D-G1 del Architect), y los oráculos 7->9 y pines de migración (lista en §5).
AJENO al bloque (no contado): `.claude/settings.json`, `CLAUDE.md`, `.gitignore`, `playwright.config.ts` (proyectos Firefox/móvil de 007 T1035), `specs/005-.../tasks.md`, bitácoras `claude/log-*`, `logos.json*`, `scripts/logos.py`, `.claude/hooks/logos-stop-guard.mjs`, `.claude/skills/superdesign/`, `Claude outputs/`, handovers/actas/inbox/deuda de otras features. Nota: el diff de `claude/decisiones-neo-015-*.md` y de contratos admin ya vigentes de F no entra al bloque.

## 2. Gates de etapa 1 (una sola vez cada uno)
| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | rc 0 |
| `npx vitest run` (19 patrones dirigidos) | 45 archivos, 838 verdes, 45 omitidas (PG sin TEST_DATABASE_URL), 0 rojas. Incluye promo-visit-capture 11, public-metrics-015.api 22, t2095-promo-ui 13, persistencia promo 6, promo-catalog 39, version-unica 7, t1846 9, presentation-architecture 4, t778 5 |
| `verify-oracles.sh` | 785 archivos, 0 débiles, CUMPLE |
| `verify-traceability.sh --feature 015` | CUMPLE (189/189 IDs propios; pureza 0 violaciones) |
| e2e `promo-metricas-015` (3491/5491) | 12/12 verdes (320/1024/1280) |
| e2e legacy `t1269` + `t1307` (3492/5492) | 19 verdes, **2 rojas** (ver M-G1 y B-G5) |
| `npm run test:gate` | NO ejecutado (T2102) |

## 3. Veredicto por punto de revisión de los keymakers
1. **Rango de /admin (`to-from <= 400`)**: CUMPLE. `public-metrics-use-cases.ts` (`toEpochDays(end)-toEpochDays(start) > 400` => 422; `from > to` => 422). Es inclusivo en ambos extremos (hasta 401 días civiles), coherente con la retención de `data-model.md:104` (purga `day < hoy-400`, se conserva `hoy-400`) y con el e2e a 399 días. El spec dice «acotado a 400 días» sin precisar inclusión: INFO (aclarar texto en el cierre si Neo lo desea).
2. **Limitador cuenta los 422**: CUMPLE. En `public-metrics.routes.ts` `limiter.hit()` precede a `recordPromoVisit` (validación), de modo que todo POST cuenta, incluido el que acaba en 422; es lo que dice REQ-PUB15-003 («600 POST por IP y día»). El 601 devuelve 429 sin sumar ni prolongar (test SC-015-051 verde). El guard CSRF global responde 403 antes y no cuenta (aceptable: no llega a la ruta).
3. **GET /api/public/stats sin limitador (contrato declara 429)**: CUMPLE CON RESERVAS (BAJA, B-G2). El spec (REQ-PUB15-002) no exige limitador; el endpoint lee de caché de 3600 s y de parámetros con TTL 60 s, por lo que no es amplificable. El contrato referencia `RateLimited` en `/public/stats` (openapi líneas 56 y 75 son stats y visits) pero ningún código lo emite; desalineación declarativa menor.
4. **SUPPORT con lista blanca de visitas**: CUMPLE CON RESERVAS (BAJA, B-G1). SUPPORT no lee `/api/admin/parameters` (403), así que el select de QR se arma desde las filas de visitas (`qrSources` = filas no OTRAS). Esas filas incluyen fuentes históricas ya retiradas de la lista; elegirlas da 422 del servidor (`createAdminPromoQr` valida contra la lista vigente). El servidor protege, solo hay fricción de UX; el copy `QR_NO_SOURCES_SUPPORT` cubre la lista vacía.
5. **Leyenda «Escanéame para conocer Tipi»**: CUMPLE CON RESERVAS (BAJA, B-G3). `promo-view.ts:27`. El acta `/sati` propuso «Escanéalo para conocer Tipi» (D-G4, copy de trabajo, Neo puede cambiarla sin tocar contrato); el keymaker la cambió a «Escanéame» sin dejar decisión. No está en el spec. Neo debe fijarla; no bloquea.
6. **Doble consulta StrictMode**: CUMPLE. `main.tsx` (web y admin) usa StrictMode, que solo duplica efectos en desarrollo; la captura de `?src=` está protegida por guarda de módulo (`captured`) y el e2e comprueba 1 solo POST; los GET duplicados (stats x2, visitas) son lecturas idempotentes. Sin efecto en producción. INFO: la captura ocurre en el render de `App` (efecto lateral en render, justificado por H-G1 y cubierto por prueba).
7. **Clave HMAC en primer uso**: CUMPLE (INFO, B-G4). `promo-visit-rate-limit.ts` toma la clave de `SecureTokenPort.nextConfirmationToken()` la primera vez que se usa (el spec dice «al arrancar el proceso»). Es efímera, solo en memoria, no derivada de `ARGOS_AUDIT_HMAC_SECRET`, no persistida ni registrada; el adaptador de producción es `crypto-secure-token.adapter.ts`. La diferencia (perezosa vs arranque) no altera ninguna garantía; la razón (no desplazar la secuencia de tokens de pruebas) está documentada en el encabezado del módulo.

## 4. Otras verificaciones
- `src/app-version.d.ts` está en `src/` raíz (declara `__APP_VERSION__`), ya no en `src/presentation`; `presentation-architecture` 4/4 verde. CUMPLE.
- `GET /api/version` devuelve solo `{version}` desde `config/app-version.ts`; `package.json`=0.15.0 es el único cambio permitido del archivo (diff de 1 línea); pin SHA de t778 actualizado con motivo (Q15-14).
- `/api/public/*` sin cookie; `POST` 204 idéntico; admin con `no-store` y CSP de API; rutas admin 2 en `ALL_ROLES` con visto bueno del Architect.

## 5. Oráculos 7->9 y legacy: sin relajar
Diff de `tests/` revisado línea a línea. Todos los cambios son desplazamientos o ampliaciones exactas: ORDER y CATALOG de 7 a 9 claves (t1258, t1269 unit, t1307 unit, `.at(-1)` -> `.at(-3)` en absence-min-inactive-days-015 y admin-governance-parameter-015), pines de última migración (0046/0042, `at(-N)`, 53 tablas, 42 claves de RepositorySet, schema-parity con `promo_visits`), t1846 37 -> 39 con lista exacta de las 2 operaciones y prefijo `/api/admin/promo`, t1525 suma `PROMO_OPS` (2) con `toHaveLength(2)` y `text.includes(path)`, t1841/t2078 por la sección «Visitas y QR» (SUPPORT 3 -> 4 con lista exacta), t778 hash. No se eliminó ni suavizó ninguna aserción (`toEqual`, `toHaveLength`, 403/404 uniformes intactos). CUMPLE. Los mocks e2e t1269/t1307 solo añaden las 2 filas.

## 6. Hallazgos
**CRIT / ALTA**: ninguno.

**MEDIA**
- **M-G1** `tests/e2e/admin/t1269-editor-parametros.spec.ts:101` (`[REQ-CFG9-001]` subfase 5b): `expect(getByRole('textbox')).toHaveCount(1)` ahora recibe 3 (álbum + `public.stats_threshold` + `public.promo_sources`, ambos `type="text"` editables en `PromoParameterEditors.tsx:76`). Causa directa del Bloque G (D-G1) y NO estaba reportada por keymaker (solo editó los mocks). La intención de la prueba (las claves `writable=false` no tienen campo) sigue cumplida; el conteo es obsoleto. Requiere autorización de Neo/Architect para actualizar el conteo a 3 (o filtrar por claves no editables); yo no edito tests. Es el mismo patrón que la deuda legacy del Bloque F.

**BAJA**
- **B-G1** SUPPORT: select de QR puede ofrecer fuentes retiradas (`promo-view.ts:84-85`) => 422 del servidor.
- **B-G2** `GET /api/public/stats` sin limitador aunque el contrato referencia 429; nada lo emite.
- **B-G3** Leyenda impresa «Escanéame» difiere de «Escanéalo» propuesto por `/sati` (D-G4); pendiente de Neo.
- **B-G5** (preexistente, Bloque F, ya reportado) e2e t1269 `[NFR-009-001]` texto al 200 % a 320 px, `scrollWidth > innerWidth` (478 en F). No se midió si el Bloque G lo empeora; sigue rojo.

**INFO**
- I-G1 Rango 400 días es inclusivo (hasta 401 días civiles), coherente con la retención.
- I-G2 HMAC en primer uso, no al arrancar; sin efecto de seguridad.
- I-G3 StrictMode solo duplica lecturas en desarrollo.
- I-G4 Recorrido manual con navegador y umbral >= 60 s no se hizo a mano (T2096); lo cubren e2e y la prueba de invalidación de caché [D-G1].
- I-G5 Contratos `public-metrics` 0.2.2 / 0.1.2 siguen `DRAFT` (firma de Neo en el cierre); PG real no ejecutado (45 omitidas, sin TEST_DATABASE_URL).

## 7. Veredicto del bloque: **CUMPLE CON RESERVAS**
0 CRIT / 0 ALTA / 1 MEDIA (M-G1, aserción legacy de e2e obsoleta por el Bloque G, requiere autorización de Neo para actualizar) / 4 BAJA / 5 INFO. Todos los gates de etapa 1 verdes (tsc, vitest 838, oráculos, trazabilidad, e2e nuevo 12/12). Las 2 e2e legacy rojas son una nueva por G (M-G1) y una heredada de F (B-G5). No se repite ronda de /oracle por BAJA/INFO; M-G1 es de test, no de código ni contrato.
