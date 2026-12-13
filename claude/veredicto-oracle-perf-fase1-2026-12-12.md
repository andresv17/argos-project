# Veredicto Oracle — Fase 1 perf (rama `perf/audit-quick-wins-023`, base `3bcf6c5`, 2026-12-12)

Modo SOLO LECTURA (git show/diff/grep). Sin tests ni gates ejecutados (van tras el lote). Fuente contrastada: `claude/auditoria-optimizacion-escalabilidad-023-2026-12-12.md` §2-§3.

## Hechos transversales (verificados en disco)
- `git diff 3bcf6c5 5ca0e15 --stat -- tests specs claude package.json package-lock.json` = vacío. Ningún commit toca spec, contrato, tasks, trazabilidad ni dependencias. `src/generated/**` sin diff (no hay edición manual).
- `git diff 3bcf6c5 5ca0e15 -- src/infrastructure/http` solo toca `static-assets.ts` y `google-auth.routes.ts` (borra `ACCOUNT_PATH`, sin usos). `security-headers.ts`, `admin-gate.ts`, cookies, CSRF y rate limits: sin diff. CSP (`default-src 'self'`) intacta y cubre el preload de fuentes.
- `da32a84` + `5ca0e15`: `ports/index.ts` y `photo-thumbnail.ts` quedan byte a byte iguales a `3bcf6c5` (neto cero); el diff neto real es 21 archivos.

## Tabla por commit
| Commit | Clasificación | Evidencia |
|---|---|---|
| `da32a84` (exports muertos) | REQUIERE_AJUSTE (solo orden/agrupación) | Quita `ports/index.ts` y `browserThumbnailPort`, que `t826`/`t1538` leen por texto; solo `5ca0e15` lo repara. Solo es válido junto con `5ca0e15`. |
| `d0e6435` (catálogo + code splitting) | REQUIERE_AJUSTE (dividir y corregir) | Ver abajo A1-A3. |
| `3c42d1a` (imágenes, preload, caché, memo) | REQUIERE_AJUSTE (dividir) + DECISION_NEO parcial (TTL 7 d) | Ver abajo B1-B2. |
| `9abd3fd` (minify servidor) | SEGURO_CHERRY_PICK (hallazgo INFO) | 2 líneas en `scripts/build-server.mjs:40-41`. |
| `5ca0e15` (restaura barrel y thumbnail) | REQUIERE_AJUSTE (va pegado a `da32a84`) | Restituye exactamente lo retirado. |

## 1. Exports muertos (`da32a84`+`5ca0e15`)
- `git grep -w` sobre `src tests scripts specs` en `5ca0e15` de los 44 símbolos retirados: 0 usos en código o tests. Solo hay menciones en prosa de specs: `RESET_HINT` (013 `tasks.md:45` T1824, `research.md:146`), `AI_KEY_LABEL`/`ai-parameters-view.ts:44-45` (023 `research.md:56`), `BLOCKS_HEADING` (017 `spec.md:222`, REQ-ADM17-008, cita normativa por nombre) y `AI_QUOTA_DAY_TIMEZONE`/`SUGGESTION_QUOTA_DAY_TIMEZONE` (claves de contrato OpenAPI 022; el contrato es independiente del export). El texto visible de BLOCKS_HEADING sigue en `ParametersPanel.tsx:289` y `parameters-view.ts:19`.
- No hay `@implements` huérfanos ni referencias a `ports/index.ts` en `tests/**` en `5ca0e15`.
- Alcance: borra copy de UI de administración (`PHOTO_LOWER_HINT`, `RESET_*`, `ABSENCE_*`, `validateQuota`, `personFailureText`) sin valor de rendimiento; es mantenimiento ajeno al objetivo perf.
- Ajuste exacto: (a) cherry-pick de `da32a84` y `5ca0e15` consecutivos, o `cherry-pick -n` de ambos y un único commit (nunca `da32a84` solo: rompe `t826` y `t1538`); (b) opcional, recomendado: excluir `parameters-view.ts`, `governance-view.ts` y `ai-parameters-view.ts` (copy de UI con cita en specs y zona de 023, `REQ-ADM23-004/005`). El resto es riesgo bajo.

## 2. `d0e6435`
- Catálogo (SEGURO): v46 tiene 160 claves y v42 124; ninguna falta y los 124 valores comunes son idénticos (comparación por clave en `5ca0e15`). `src/generated` sin diff. Cambios mínimos en `api.ts` (3 líneas) y `error-translator.ts` (1 línea). Efecto: la SPA ahora traduce 36 códigos de 023 que antes degradaba al genérico (positivo). `t2314` sigue comparando contra v42 (subconjunto), sin efecto.
- Code splitting: `Guard`, redirecciones (`routeRedirect`) y `PrivacyPolicyPage`/`TermsPage`/`AboutBySession` siguen síncronos. `Guard` se renderiza dentro del `Suspense` de `App` (queda cubierto). `t2013f` y `t3579` renderizan `Guard` solo en estados ANONYMOUS/AUTHENTICATED (no tocan lazy).
- Hallazgos:
  - A1 (MEDIA): no existe ningún `ErrorBoundary` en `src` (grep vacío). `SessionUnverifiedPage` (estado E4: red caída o 5xx en `/auth/me`, REQ-SES15-004) pasó a `lazy` (y arrastra `AuthPages`): en el único escenario en que se muestra, la red probablemente falla y el chunk no carga, así que no se pinta nada. Lo mismo pasa tras un despliegue con pestañas abiertas (chunk con hash viejo da 404 `text/plain` desde `static-assets`).
  - A2 (BAJA): un solo `Suspense` en la raíz de `Routes`; la primera navegación a una ruta lazy dentro del `AppShell` sustituye todo por «Cargando…» (parpadeo del marco). Mejor un `Suspense` interior alrededor del `Outlet` de `PortalLayout`.
  - A3 (INFO): rutas públicas `/e/:token` y `/c/*` ahora cargan un chunk extra (el informe mide 154.9 kB gzip, aceptable). `manualChunks` `validators` apunta a `/src/generated/**/schemas/validators*`; el módulo es autónomo (ajv standalone) y no altera el orden de `validators` (solo `validation.ts` lo importa vía `v41`). El portal `/admin` también recibe `vendor-react` compartido (sin riesgo; los chunks viven en `/assets`).
- Ajustes exactos: (1) dividir: cherry-pick separado de `api.ts`+`error-translator.ts` (seguro) y de `App.tsx`+`vite.config.ts`; (2) mantener `SessionUnverifiedPage` con import estático (o precargarlo), (3) añadir `ErrorBoundary` con recarga única ante `ChunkLoadError` alrededor del `Suspense`, (4) mover un `Suspense` interior al `Outlet` de `PortalLayout`, (5) como la regla SDD exige prueba, añadir un spec (Keymaker) que fije que `SessionUnverifiedPage`/`Guard` no suspenden. Mientras no se haga, no entra el cambio de `App.tsx`.
- Conflicto con 023: ALTO en `App.tsx` (bloque de imports reescrito de las 20 páginas más `PortalLayout`/rutas `/novedades`, REQ-UXP23-001/005, SC-023-005 en cabecera `@implements`). BAJO en `api.ts`/`error-translator.ts`. `ui-invitation-logs.security.spec` cuenta `fetch` en `App.tsx` y no cambia.

## 3. `3c42d1a`
- Imágenes: `public/brand/tipi-login.jpg` (foto local de Neo, 019/D-A, ya pública desde `13be616`) y `public/suggestions/{header,mara,mota,munchies,pancho}.jpeg` (fotos por defecto del equipo de Sugerencias, `23f7d3b`). Eran públicos antes; la recodificación (EXIF mínimo, 1000x1340 y 480x596) no amplía la exposición. Sin fotos de usuarios/mascotas de la plataforma: las subidas por usuarios viven bajo `/api/**` con `no-store`, fuera de `/fonts|/brand|/ui|/suggestions`. Foto de cuidado: `care-photo.routes.ts` `no-store`+`Vary: Cookie`; QR/carné/invitaciones: rutas `/api` o `/c/*` (`no-store`). Ninguna ruta sensible cae bajo los 4 prefijos.
- `static-assets.ts`: prefijo con separador final (`/brand/` no casa `/brand-x`); `index.html`, `admin.html` y fallback SPA siguen `no-cache` (`setNotFoundHandler` sin cambio); `/assets/` sigue inmutable. Rutas de `woff2` reales (`public/fonts/inter-latin-400|600-normal.woff2`, usadas por `styles.css:20,28`). `useMemo` de `AppShell`: dependencias correctas (`refresh` es `useCallback`, los setters son de `useState`).
- B1 (DECISION_NEO): `max-age=604800` (7 d) sobre nombres sin hash (`/brand/*.svg`, `/ui/*.svg`, `/suggestions/*.jpeg`). Cualquier cambio de marca/iconos (023 trabaja paleta y `tipi-notif-*`) queda desfasado hasta 7+1 días en clientes con caché. Decisión de producto: mantener 7 d, bajar (p. ej. 1 d) o versionar con hash. Además no hay spec que fije esta cabecera: pedir test (Keymaker) antes del cierre.
- B2 (INFO): las fotos del equipo cambian de resolución; conviene que Neo las vea una vez.
- Ajuste: cherry-pick separado de `static-assets.ts` (tras decisión B1) y del resto (imágenes, `index.html`, `AboutPage`, `AuthPages`, `AppShell`). Conflicto con 023: MEDIO en `AppShell.tsx` y `AuthPages.tsx` (cambios de 1-2 líneas, pero archivos calientes de 023); BAJO en el resto.

## 4. `9abd3fd`
- `minifyWhitespace`+`minifySyntax` no renombran identificadores (`DomainError` fija `this.name` con literal); `grep` en `src` no encuentra `.stack` ni `Function.toString` usados por el código ni por tests; `build-server.spec.ts` solo busca `import type` y arranca el bundle. Hallazgo INFO: sin sourcemap, los stack traces de Cloud Run quedan en líneas muy largas (menos legibles). Conflicto 023: ninguno.

## 5. Seguridad y SDD
- Sin debilitamiento de CSP, cabeceras, cookies, CSRF, `admin-gate.ts` ni rate limits (diff de `src/infrastructure/http` acotado a `static-assets.ts` y `ACCOUNT_PATH`). Ningún cambio SDD (ver hechos transversales). La afirmación del informe sobre la suite (0 regresiones) no se reverificó: va en los gates.

## Veredicto global
PASS CON CONDICIONES (0 CRIT/ALTA, 1 MEDIA A1, 1 DECISION_NEO B1, resto BAJA/INFO). Lote recomendado, en este orden:
1. `9abd3fd` (limpio).
2. Parte de catálogo de `d0e6435` (`api.ts`, `error-translator.ts`): `git cherry-pick -n d0e6435` y `git restore --staged --worktree App.tsx vite.config.ts` (o `git checkout`) antes de commitear; con la autorización de Neo para tocar el índice.
3. `3c42d1a` sin `static-assets.ts`.
4. `da32a84` + `5ca0e15` (neto), excluyendo preferiblemente los 3 `*-view.ts` de admin.
5. Pendientes con ajuste: `App.tsx`+`vite.config.ts` (A1-A3) y `static-assets.ts` (B1, tras decisión de Neo). Mejor tras cerrar 023 por el riesgo de conflicto en `App.tsx`.
Gates tras el lote (etapa 1): `npx tsc --noEmit`, vitest dirigido (`t826`, `t1538`, `t1444`, `t1411`, `promo-visit-capture-015`, `t2013f`, `t3579`, `t2314`, `t3713`, `build-server`), `verify-oracles.sh`, `verify-traceability.sh --feature 023`.
