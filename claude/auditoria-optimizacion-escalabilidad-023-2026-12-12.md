# Auditoría Integral de Optimización, Arquitectura, Escalabilidad y Regresión de Seguridad — Proyecto Argos / Tipi (`023`)

- **Rama base auditada:** `023-invitaciones-carne-novedades` (`3bcf6c5`) — **intacta, sin modificaciones ni commits**
- **Rama aislada con Fase 1 (Quick Wins):** `perf/audit-quick-wins-023` (`5ca0e15`, 5 commits atómicos)
- **Fecha:** 2026-12-12
- **Entorno de pruebas:** Local aislado (`127.0.0.1` + SQLite temporal en `/tmp`; cero escrituras ni pruebas de carga contra producción)

---

## 1. Resumen Ejecutivo

### Diagnóstico general
Argos/Tipi exhibe una **disciplina de ingeniería y seguridad excepcional** derivada de su enfoque *Spec-Driven Development* (1,114 archivos de prueba, >14,400 tests, 0 oráculos débiles, 0 hallazgos en SAST y secretos, paridad estricta SQLite/PostgreSQL y defensa en profundidad en CSRF, CSP, RBAC y cifrado AES-256-GCM en `023`).

Sin embargo, el crecimiento acumulativo a lo largo de 23 features generó **deuda estructural silenciosa y cuellos de botella concretos para escalar**:

1. **Serialización global en PostgreSQL (`PostgresUnitOfWork`):** 385 invocaciones a `runInTransaction` (incluyendo casi todas las lecturas) frente a solo 9 a `runReadOnly` adquieren el candado asesor global `pg_advisory_xact_lock(0x4152474f53)` + 3 `SET LOCAL` secuenciales (5 RTT por petición). Esto serializa 100 % del tráfico de todos los usuarios en cola única.
2. **Duplicación masiva de validadores generados (`validators.cjs`):** El bundle de servidor empaquetaba **15 copias independientes** de `src/generated/vNN/schemas/validators.cjs` en CommonJS no tree-shakeable (**28.6 MB de 37.0 MB**, 77.3 % del código fuente del servidor).
3. **Bundle monolítico y activos pesados en Frontend (mitigado en Fase 1):** `main.js` pesaba **1,084.76 kB** (306.75 kB gzip) al importar estáticamente las 25 páginas + dos catálogos de errores completos (`v42` y `v46`). `public/brand/tipi-login.jpg` pesaba **2.34 MB** y las imágenes/fuentes públicas salían con `Cache-Control: no-cache`.
4. **Cascada de peticiones en carga inicial del portal:** Abrir `/` dispara **14 peticiones HTTP** entre `SessionProvider`, `AppShell`, `NotificationCenter`, `AiConsentBanner` y `PetsPage` (incluyendo un `GET /api/households` duplicado).
5. **Infraestructura Cloud Run vs. ejecución post-respuesta y rate limiting:** `terraform/cloud_run.tf` usa `cpu_idle = true` (CPU estrangulada al terminar la respuesta HTTP) mientras los envíos de correo y notificaciones usan `setImmediate` (`emitAfterResponse`), y `max_instance_count = 2` duplica el cupo efectivo de los 14 rate limiters en memoria.
6. **Hallazgo crítico de regresión preexistente en `023-invitaciones-carne-novedades`:** Al ejecutar la suite completa sobre la rama base sin cambios, **25 archivos de prueba (33 tests) ya fallan** por cambios recientes de la feature `023` (`pet-card-render.ts` con `setTimeout`/`fetch`, `email-cipher.ts` importando `node:crypto` en `src/domain/`, avisos a `stderr` en arranque, y pruebas de Terraform/paleta desactualizadas). **Ningún fallo nuevo fue introducido por Fase 1.**

---

### Métricas Comparativas: Línea Base vs. Post-Fase 1

| Métrica | Línea base (`3bcf6c5`) | Post-Fase 1 (`5ca0e15`) | Variación |
| --- | ---: | ---: | ---: |
| **Chunk principal SPA (`main-*.js`)** | 1,084.76 kB (306.75 kB gzip) | **288.51 kB (91.64 kB gzip)** | **-73.4 % raw / -70.1 % gzip** |
| **Carga inicial QR público `/e/:token` (gzip, caché fría)** | 306.75 kB | **154.9 kB** (`main`+`react`+`router`+`Emergency`) | **-49.5 %** |
| **Carga inicial `/login` (gzip, caché fría)** | 306.75 kB | **173.2 kB** (`main`+`react`+`router`+`Auth`+`validators`) | **-43.5 %** |
| **Chunk `novedades-content-*.js`** | 143.61 kB (46.37 kB gzip) | **1.94 kB (1.01 kB gzip)** | **-98.6 %** |
| **Alertas Vite > 500 kB / mixed import** | 1 warning (> 500 kB) | **0 warnings** | Eliminado |
| **Imágenes estáticas JPEG (`public/brand` + `public/suggestions`)** | 3,852.6 KB (3.67 MiB) | **796.5 KB (778 KiB)** | **-79.3 % (-3.06 MB)** |
| **Imagen de login (`public/brand/tipi-login.jpg`)** | 2,451.5 KB (1792×2400) | **256.4 KB (1000×1340)** | **-89.5 % (-2.19 MB)** |
| **`Cache-Control` en `/fonts/*`, `/brand/*`, `/ui/*`, `/suggestions/*`** | `no-cache` | `public, max-age=604800, stale-while-revalidate=86400` | Caché 7 d + SWR |
| **Bundle servidor (`dist-server/` total)** | 44 MB (`server.js` 26 MB) | **28 MB (`server.js` 17 MB)** | **-36.4 % (-16 MB)** |
| **Cold start local `server.js` (media de 3 corridas)** | 538.2 ms | **496.3 ms** | **-7.8 % (-41.9 ms)** |
| **Líneas de código muerto / exports eliminados** | 44 dead exports verificados | **-109 líneas en código muerto (neto -79 LOC total)** | Limpiado (0 regresiones) |
| **Tiempo de build (`npm run build`)** | 22.09 s (`vite` 3.39 s) | **20.02 s (`vite` 3.28 s)** | **-9.4 %** |
| **Suite de tests (`vitest`, 1,114 archivos / 15,190 tests)** | 1,084 pass / 25 fail preexistentes (14,419 pass / 33 fail / 738 skip, 821.3 s) | **1,084 pass / 25 fail preexistentes** (14,419 pass / 33 fail / 738 skip, 715.9 s) | **0 regresiones** (-12.8 % duración con 3 workers) |
| **Cobertura global (`src/domain` + `src/application`)** | Heredada de `023` (Fase 1 no añade ramas en `domain`/`application`) | **Lines 98.65 % · Stmts 98.65 % · Funcs 99.46 % · Branches 94.59 %** (12,903/13,640) | **-0.41 % (-56 ramas) heredado de `023`** (ver §6) |
| **Dependencias `package.json` sin uso** | 0 (13 prod, 25 dev todas usadas) | 0 | Sin cambios |
| **Oráculos débiles / SAST / Secretos** | 0 / 0 / 0 | **0 / 0 / 0** | CUMPLE |

---

### Top 5 Prioridades Pendientes (Fases 2 y 3)

1. **[P0 — Escalabilidad BD / Fase 3]** Migrar las consultas puras de lectura de `runInTransaction` a `runReadOnly` (y eliminar o granular por agregado el `pg_advisory_xact_lock` global + agrupar los 3 `SET LOCAL` en una sola consulta `set_config`).
2. **[P0 — Infraestructura / Fase 3]** Desacoplar envíos post-respuesta (`emitAfterResponse` / `deliverAfterResponse`) de `setImmediate` a Cloud Tasks o desactivar `cpu_idle = true` en Cloud Run para evitar pérdida/timeouts de correos y notificaciones.
3. **[P1 — Build Servidor / Fase 2]** Migrar los validadores generados de servidor a ESM (`validators.mjs`) o consolidar el esquema canónico vigente para eliminar **~25 MB** de `validators.cjs` duplicados en `dist-server/`.
4. **[P1 — BD / Fase 2]** Añadir índices en 10+ claves foráneas críticas sin índice líder (`notifications`, `ai_assistant_turns`, `care_action_photos`, `owner_requests`, `care_log_entries`), eliminar `timestamp::timestamptz` en `audit_log` y paginar `GET /api/pets/:id/dashboard` y `/api/admin/signup-requests/accepted`.
5. **[P1 — Regresiones preexistentes de `023`]** Resolver los 25 tests rotos heredados en `023-invitaciones-carne-novedades` (en especial `pet-card-render.ts`, `email-cipher.ts` en `domain`, trazabilidad/seguimiento git de `email-invitations-0.2.0.openapi.yaml` y tests de Terraform/paleta) antes de hacer merge a `main`.

---

## 2. Resumen de Cambios Aplicados en la Rama (Fase 1 — Quick Wins)

Todos los cambios viven exclusivamente en `perf/audit-quick-wins-023` en **5 commits atómicos**, sin tocar archivos sucios preexistentes del árbol de trabajo ni la rama `023-invitaciones-carne-novedades`:

### Commit 1 + Commit 5: `da32a84` + `5ca0e15` — Limpieza de exports muertos verificados
- **Impacto neto:** 21 archivos limpiados, `-109 / +2` líneas (`44` exports muertos eliminados).
- **Justificación:** Mediante análisis AST sobre todo `src/`, `tests/` y `scripts/` (verificando 0 referencias externas, 0 referencias internas y 0 etiquetas `@implements` exclusivas), se retiraron 44 constantes/funciones sin uso (entre ellas 17 en [parameters-view.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/admin/parameters-view.ts), 4 en [governance-view.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/admin/governance-view.ts), `SceneRateLimitedError` y `householdPhotoKeyOf` en [scene-use-cases.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/application/use-cases/scene-use-cases.ts)). En `5ca0e15` se restauraron [index.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/application/ports/index.ts) y `browserThumbnailPort` en [photo-thumbnail.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/web/photo-thumbnail.ts) tras detectar en la corrida completa que `t826-pureza-escena-006.spec.ts` y `t1538-foto-hogar-miniatura-011.spec.ts` verifican su presencia por texto fuente (ambos en verde tras restaurar: 22/22 tests).

### Commit 2: `d0e6435` — `perf(web): deduplicate ERROR_CATALOG v46 and enable route-level code splitting`
- **Archivos:**
  - [error-translator.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/web/error-translator.ts) y [api.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/web/api.ts): Unificación en `generated/v46/errors/error-codes.ts` (superconjunto 100 % exacto de las 124 claves de `v42` + 36 códigos de `023`), eliminando 76 KB duplicados del bundle.
  - [App.tsx](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/web/App.tsx): *Code-splitting* por ruta con `React.lazy` + `<Suspense>` para las 20 pantallas no-SSR, conservando estáticas solo `PrivacyPolicyPage`, `TermsPage` y `AboutBySession` (preservando tests síncronos `renderToStaticMarkup` y límites de clases en `t3014`).
  - [vite.config.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/vite.config.ts): `manualChunks` separando `vendor-react`, `vendor-router` y `validators` para maximizar retención en caché del navegador y eliminar el warning > 500 kB.
- **Resultado:** `main-*.js` bajó de **1,084.76 kB** (306.75 kB gzip) a **288.51 kB** (91.64 kB gzip).

### Commit 3: `3c42d1a` — `perf(assets): optimize public JPEGs, preload fonts, cache static media, and memoize AppShell contexts`
- **Archivos:**
  - `public/brand/tipi-login.jpg` (2.34 MB → 250 KB) y `public/suggestions/{header,mara,mota,munchies,pancho}.jpeg` (1.37 MB → 527 KB): Re-dimensionado proporcional a densidad Retina (2x–3x) y compresión JPEG q80–82 (-3.06 MB totales).
  - [AuthPages.tsx](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/web/pages/AuthPages.tsx) y [AboutPage.tsx](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/web/pages/AboutPage.tsx): `loading="lazy" decoding="async"` en la imagen de login (evita descarga en móvil `< 1024 px` donde el panel está oculto) y `decoding="async"` en Acerca de.
  - [index.html](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/index.html): `<link rel="preload" as="font" type="font/woff2" crossorigin>` para `Inter` 400 y 600.
  - [static-assets.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/infrastructure/http/plugins/static-assets.ts): `Cache-Control: public, max-age=604800, stale-while-revalidate=86400` para `/fonts/`, `/brand/`, `/ui/` y `/suggestions/`, manteniendo `no-cache` estricto en `index.html`, `admin.html` y fallback SPA, e `immutable` (1 año) en `/assets/*`.
  - [AppShell.tsx](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/web/pages/AppShell.tsx): Memoización con `useMemo` de los valores de `PendingRequestsContext.Provider` y `UserAvatarContext.Provider` para evitar re-renders en cascada al navegar.

### Commit 4: `9abd3fd` — `perf(server): enable whitespace and syntax minification in server esbuild bundle`
- **Archivo:** [build-server.mjs](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/scripts/build-server.mjs)
- **Justificación:** Activa `minifyWhitespace: true` y `minifySyntax: true` (sin mangling de identificadores, preservando stack traces legibles y el mejor rendimiento de parseo V8 medido: `minify: true` completo subía el cold start a 647.5 ms mientras `whitespace+syntax` lo bajó a **496.3 ms**, -7.8 %, y redujo `dist-server/` de **44 MB a 28 MB**).

---

## 3. Verificación de Regresión de Seguridad

### 3.1 Escaneo de Dependencias (SCA — `npm audit`)
- **Producción (`npm audit --omit=dev`):** **2 vulnerabilidades moderadas** (0 altas, 0 críticas):
  - `glob <= 14.0.5` (vía `@fastify/static/node_modules/glob`) — GHSA-qxr8-q827-836c / GHSA-c6wh-w8c3-cv3g. Riesgo explotable **muy bajo** en Argos porque `@fastify/static` opera sobre `dist/` sin patrones controlados por usuario.
  - `minimatch 7.0.0–11.0.7` — ReDoS en `globparts` (GHSA-g3hv-75wg-m249). Remediación segura disponible vía `npm audit fix` en un PR dedicado de mantenimiento de lockfile.
- **Desarrollo (`npm audit` total):** 16 vulnerabilidades (4 críticas, 1 alta, 11 moderadas), todas confinadas a herramientas de dev/test (`vitest 2.1.9`, `tinypool`, `vite 5.4.21`, `esbuild`, `@stryker-mutator`, `cross-spawn`). Ninguna llega a la imagen final del [Dockerfile](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/Dockerfile). Recomendación: planificar upgrade a `vite 6` + `vitest 3` en Fase 2/mantenimiento.

### 3.2 Secretos y SAST
- **`node scripts/scan-secrets.mjs repo`:** **0 hallazgos.**
- **Escaneo regex en los últimos 40 commits (`src/`, `terraform/`, `scripts/`, `.github/`):** **0 secretos filtrados.**
- **SAST estático (`scripts/lib/ci-ready-sast-static.mjs` — `dynamic-code`, `html`, `entropia`, `process.env`, `owner-compare`):** **0 hallazgos.**

### 3.3 Revisión de Control de Acceso (RBAC / IDOR / Headers / Rate Limiting) en `023`
| Superficie revisada (`023`) | Estado | Evidencia |
| --- | :---: | --- |
| Fotos de cuidado (`care-photo.routes.ts`, `care-action-photo-use-cases.ts`) | **OK** | `requireSession`, `Cache-Control: no-store`, `Vary: Cookie`, body limit `2 MiB + 1`, validación de firma mágica (no `Content-Type`). Lectura restringida a `ctx.titular` (`OWNER`/`CO_OWNER`); cuidadores y ajenos reciben 404 uniforme. Cuota diaria atómica (`bumpDay`). |
| Invitaciones por correo cifradas (`email-invitations*.routes.ts`, `email-invitation-use-cases.ts`) | **OK** | AES-256-GCM con AAD `{ id, inviterUserId }`; fallo cerrado sin clave; `GET /invitations/email` con `no-store` solo para `inviterUserId === userId` y estado `PENDING` vigente; `resend`/`revoke` validan `inviterUserId === userId` + 404 uniforme + cooldown 60 s + tope 5 reenvíos + rate limit por IP. |
| Gestión de usuarios admin (`admin-users.routes.ts`, `admin-gate.ts`) | **OK** | Puerta única `admin-gate.ts` deny-by-default con resolución de rol desde BD en cada petición; verificación de `hasForeignOrigin` + CSRF global + `AdminGovernanceRateLimiter` por admin e IP + `Cache-Control: no-store` + CSP estricta. |
| Verificación de correo, reset y listas (`email-verification`, `password-reset`, `email-lists`) | **OK** | Respuestas neutras anti-enumeración (`202` / `404` uniforme), límites de cuerpo explícitos (`4 KB` / `64 KB`), firma Svix verificada en webhook, CSRF global activo con exenciones estrictamente acotadas (RFC 8058 y webhook firmado). |
| Cabeceras de seguridad y sesión (`security-headers.ts`, `session-auth.ts`) | **OK** | CSP estricta intacta (`frame-ancestors 'none'`, `object-src 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, cookies `HttpOnly; SameSite=Strict`, restricción `mustChangePassword` aplicada por defecto en `requireSession`. |

### 3.4 Regresiones Preexistentes Detectadas en `023-invitaciones-carne-novedades` (Acción Requerida)
1. **Violación de frontera UI (`REQ-UI-002` / `INV-AUTH2-002`):** `src/presentation/web/pet-card-render.ts` llama directamente a `fetch` y `setTimeout`, rompiendo `presentation-architecture.spec.ts`, `ui-invitation-logs.security.spec.ts` y `session-client.spec.ts`.
2. **Violación de pureza de dominio (`INV-ARCH-004`):** `src/domain/invitations/email-cipher.ts` importa `node:crypto` y `src/domain/novedades/novedades-content.ts` importa `../../../content/novedades.json`, rompiendo `layer-dependencies.spec.ts`.
3. **Archivo de contrato sin seguimiento git:** `specs/023-invitaciones-carne-novedades-pulido/contracts/openapi/email-invitations-0.2.0.openapi.yaml` es leído por `t3790-correo-cifrado-023.api.spec.ts` pero no está en git (`verify-ci-ready.spec.ts` falla).
4. **Tests desactualizados tras `3bcf6c5` y `e0e3ea4`:** 6 suites de Terraform/deploy (`argos-invite-email-enc-key`), `audit-secret.security.spec.ts`, `build-server.spec.ts` (`console.warn` a `stderr`), `t1407` (paleta Terracota/hex), `postgres-repositories-part3.spec.ts` (conteo de repositorios), y 5 suites de conteo/orden de parámetros/migraciones.

---

## 4. Perfilado de Carga Local (SQLite Efímero en `127.0.0.1`)

Ejecutado contra una instancia local de `createProductionApp` con base temporal en `/tmp` (1 usuario activo, 1 mascota, 10 registros de peso):

| Endpoint | Concurrencia | Solicitudes | Éxito | Throughput | p50 | p95 | p99 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `GET /healthz` | 20 | 200 | 100 % | 4,811 req/s | 2.93 ms | 13.98 ms | 19.03 ms |
| `GET /api/public/stats` | 20 | 200 | 100 % | 5,970 req/s | 3.03 ms | 4.47 ms | 5.16 ms |
| `GET /api/auth/me` | 20 | 200 | 100 % | 3,456 req/s | 4.63 ms | 10.07 ms | 10.24 ms |
| `GET /api/pets` | 20 | 200 | 100 % | 3,333 req/s | 5.51 ms | 7.41 ms | 10.07 ms |
| `GET /api/pets/:id/dashboard` | 20 | 200 | 100 % | 3,603 req/s | 5.25 ms | 6.25 ms | 8.10 ms |
| **`GET /api/pets/:id/dashboard`** | **50** | **250** | **100 %** | **3,554 req/s** | **7.32 ms** | **57.85 ms** | **58.84 ms** |
| `POST /api/pets/:id/records/weights` | 10 | 50 | 100 % | 1,674 req/s | 5.64 ms | 6.36 ms | 7.04 ms |

**Observación clave de escalabilidad:** Incluso en SQLite local (latencia de disco ~0.1 ms), `GET /api/pets/:id/dashboard` exhibe un salto de **8x en latencia p95** (6.25 ms → 57.85 ms) al subir de c=20 a c=50 por la serialización de `BEGIN IMMEDIATE` + 6 consultas secuenciales de módulos clínicos. En producción sobre Neon PostgreSQL (RTT 5–20 ms), `pg_advisory_xact_lock` global + 5 RTT de preámbulo por transacción multiplican este cuello de botella exponencialmente desde ~15–20 usuarios simultáneos.

---

## 5. Plan de Acción Detallado para Ejecutar por Aparte (Fases 2 y 3)

### Matriz Impacto vs. Esfuerzo

```mermaid
quadrantChart
    title Matriz Impacto vs Esfuerzo (Fases 2 y 3)
    x-axis Bajo Esfuerzo --> Alto Esfuerzo
    y-axis Bajo Impacto --> Alto Impacto
    quadrant-1 Proyectos Estrategicos
    quadrant-2 Prioridad Inmediata
    quadrant-3 Baja Prioridad
    quadrant-4 Evaluar / Postergar
    "F3.1 runReadOnly en lecturas": [0.42, 0.96]
    "F3.2 Desacoplar emitAfterResponse (Cloud Tasks)": [0.55, 0.92]
    "F2.1 Unificar validators ESM servidor": [0.48, 0.88]
    "F2.2 Indices FK + query audit_log": [0.30, 0.82]
    "F3.3 Agrupar SET LOCAL + quitar lock global": [0.78, 0.95]
    "F3.4 Bootstrap API (14->2 reqs)": [0.62, 0.84]
    "F2.3 Paginar dashboard y signups": [0.52, 0.76]
    "F2.4 Consolidar 21 clientes HTTP y 14 limiters": [0.68, 0.72]
    "F2.5 Modularizar paginas monoliticas": [0.75, 0.65]
    "F3.5 Rate limiters distribuidos (Redis)": [0.85, 0.74]
    "F2.6 Limpiar componentes test-only + CSS fixed": [0.25, 0.45]
```

---

### FASE 2 — Refactors Estructurales, Modularización y Redundancias

#### F2.1 Eliminar los 15 bundles CommonJS `validators.cjs` duplicados en el servidor (-25 MB en `dist-server/`)
- **Impacto:** Alto | **Esfuerzo:** Medio | **Riesgo de regresión:** Medio
- **Archivos exactos:**
  - [scripts/compile-contracts.sh](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/scripts/compile-contracts.sh)
  - [scripts/codegen.mjs](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/scripts/codegen.mjs)
  - `src/generated/v*/index.ts` y consumidores en `src/domain/**` y `src/application/**`
- **Descripción técnica:** Actualmente cada feature compiló un archivo CommonJS `validators.cjs` (1.25–2.53 MB cada uno; 28.6 MB totales) que `esbuild` no puede *tree-shake*. Cambiar la generación/importación del servidor a los ya existentes `validators.mjs` (ESM con `export function validateX(...)`) y marcar `"sideEffects": false` en el paquete de validadores generados, o compilar un único módulo de esquemas consolidado por contrato activo.
  ```ts
  // Antes (arrastra 1.8 MB completos de CJS aunque solo se use 1 validador):
  import validators from './schemas/validators.cjs';
  // Después (ESM puro, tree-shakeable por esbuild):
  export { validateCreatePetInput } from './schemas/validators.mjs';
  ```
- **Criterio de verificación:** `dist-server/` baja de 28 MB a **< 8 MB**; `server.js` cold start < 300 ms; `npm run compile:contracts`, `tsc --noEmit` y toda la suite de contratos/validación pasan al 100 %.

#### F2.2 Añadir índices en claves foráneas críticas y corregir consulta no indexable en `audit_log`
- **Impacto:** Alto | **Esfuerzo:** Bajo-Medio | **Riesgo de regresión:** Bajo
- **Archivos exactos:**
  - Nueva migración pareada `src/infrastructure/persistence/postgres/migrations/0077_perf_fk_indexes.sql` y `src/infrastructure/persistence/sqlite/migrations/0081_perf_fk_indexes.sql`
  - [postgres-repositories.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/infrastructure/persistence/postgres/postgres-repositories.ts) (línea 947: quitar cast `timestamp::timestamptz`)
  - [postgres-care-link-repositories.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/infrastructure/persistence/postgres/postgres-care-link-repositories.ts) (líneas 39–46: reemplazar `for` de `UPDATE` por `WHERE id = ANY($4::text[])`)
  - [schema-parity.spec.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/tests/integration/persistence/schema-parity.spec.ts) (`CANONICAL_INDEXES`)
- **Descripción técnica:**
  ```sql
  -- Migración aditiva (en PG producción aplicar con CREATE INDEX CONCURRENTLY si el volumen crece)
  CREATE INDEX IF NOT EXISTS notifications_pet_id ON notifications (pet_id) WHERE pet_id IS NOT NULL;
  CREATE INDEX IF NOT EXISTS notifications_household_id ON notifications (household_id) WHERE household_id IS NOT NULL;
  CREATE INDEX IF NOT EXISTS notifications_actor_user_id ON notifications (actor_user_id) WHERE actor_user_id IS NOT NULL;
  CREATE INDEX IF NOT EXISTS ai_assistant_turns_pet_id ON ai_assistant_turns (pet_id);
  CREATE INDEX IF NOT EXISTS care_action_photos_entry_id ON care_action_photos (care_log_entry_id);
  CREATE INDEX IF NOT EXISTS owner_requests_target_user ON owner_requests (target_user_id) WHERE target_user_id IS NOT NULL;
  CREATE INDEX IF NOT EXISTS care_log_entries_performed_user ON care_log_entries (performed_by_user_id) WHERE performed_by_user_id IS NOT NULL;
  CREATE INDEX IF NOT EXISTS rate_limit_events_subject_user ON rate_limit_events (subject_user_id) WHERE subject_user_id IS NOT NULL;
  ```
  En `postgres-repositories.ts:947`, reemplazar `timestamp::timestamptz > $4::timestamptz` por `timestamp > $4` (formato ISO-8601 UTC canónico comparable lexicográficamente) y añadir índice compuesto `(entity_type, entity_id, timestamp)`.
- **Criterio de verificación:** `schema-parity.spec.ts` en verde; `EXPLAIN ANALYZE` en PostgreSQL muestra *Index Scan* en `DELETE FROM pets`, `DELETE FROM users` y consulta de auditoría por entidad; cero *Seq Scan* en tablas hijas.

#### F2.3 Paginación y consulta paralela/acotada en endpoints de listado sin tope
- **Impacto:** Alto | **Esfuerzo:** Medio | **Riesgo de regresión:** Medio (cambios en contrato OpenAPI si altera forma de respuesta)
- **Archivos exactos:**
  - [postgres-repositories.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/infrastructure/persistence/postgres/postgres-repositories.ts) (líneas 668–675: `listAllRecords`)
  - [sqlite-repositories.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/infrastructure/persistence/sqlite/sqlite-repositories.ts)
  - [admin-users-use-cases.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/application/use-cases/admin-users-use-cases.ts) (`ListAcceptedSignupsUseCase` sin cursor/límite)
  - [PetDashboard.tsx](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/web/components/PetDashboard.tsx)
- **Descripción técnica:**
  1. En `listAllRecords(petId)` (actualmente 6 `SELECT` secuenciales sin `LIMIT`), ejecutar los 6 módulos con un único `UNION ALL` (1 RTT en lugar de 6) o paginar por pestaña/módulo bajo demanda (`GET /api/pets/:id/records/:module?cursor=&limit=50`).
  2. Agregar paginación por cursor (`cursor`, `limit=50`, máx `100`) a `GET /api/admin/signup-requests/accepted`.
- **Criterio de verificación:** `GET /api/pets/:id/dashboard` con 500 registros clínicos por mascota mantiene payload < 100 KB y p95 < 15 ms; contratos OpenAPI actualizados y validados.

#### F2.4 Consolidar duplicación en clientes HTTP frontend (21 archivos, 2,866 LOC) y rate limiters HTTP (14 archivos, 805 LOC)
- **Impacto:** Medio-Alto | **Esfuerzo:** Medio-Alto | **Riesgo de regresión:** Medio
- **Archivos exactos:**
  - Frontend: `src/presentation/web/*-api.ts` (20 archivos) + [api.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/web/api.ts)
  - Backend: `src/infrastructure/http/*-rate-limit.ts` (12 archivos) + `emergency-scan-limiter.ts` + `keyed-hour-limiter.ts` + [bounded-map.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/infrastructure/http/bounded-map.ts)
- **Descripción técnica:**
  1. Extraer una primitiva única `createWebTransport({ credentials, notifyActivity })` en `src/presentation/web/http-transport.ts` que encapsule `X-Argos-Request: 1`, `credentials: 'same-origin'`, `notifyActivity()`, parsing seguro de `problem+json` y mapeo de errores, reduciendo ~1,200 LOC repetidos y centralizando las reglas de `ui-invitation-logs.security.spec.ts`.
  2. Consolidar los 14 limitadores en memoria en una única clase parametrizable `SlidingWindowMemoryLimiter<TScope>` sobre `BoundedMap` con configuración declarativa `{ windowMs, maxHits, maxEntries, errorFactory }`.
- **Criterio de verificación:** Reducción neta > 1,000 LOC; todas las suites de seguridad (`ui-invitation-logs.security.spec.ts` y suites de rate-limit) pasan al 100 %.

#### F2.5 Modularización de componentes y repositorios monolíticos
- **Impacto:** Medio | **Esfuerzo:** Alto | **Riesgo de regresión:** Bajo-Medio
- **Archivos exactos:**
  - Frontend: [HouseholdsPage.tsx](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/web/pages/HouseholdsPage.tsx) (955 LOC → extraer `HouseholdCard.tsx`, `HouseholdDetailTabs.tsx`, `AssignMyPetsPanel.tsx`, `CreateHouseholdModal.tsx` y memoizar `assignedIds`/`householdPets` en JSX); [AccountPage.tsx](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/web/pages/AccountPage.tsx) (730 LOC → dividir por pestaña Perfil/Seguridad/Correo/IA); [PetsPage.tsx](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/web/pages/PetsPage.tsx) (711 LOC, 11 `useEffect` → extraer hook `usePetWorkspaceData` con cancelación en todos los efectos, incluido el `GET /households` de la línea 106); [view-model.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/web/view-model.ts) (665 LOC → dividir por dominio `pet-view-model.ts`, `household-view-model.ts`, `alert-view-model.ts`).
  - Backend: [sqlite-repositories.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/infrastructure/persistence/sqlite/sqlite-repositories.ts) (1,519 LOC), [postgres-repositories.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/infrastructure/persistence/postgres/postgres-repositories.ts) (1,032 LOC), [in-memory-unit-of-work.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/infrastructure/persistence/memory/in-memory-unit-of-work.ts) (1,686 LOC) → dividir por agregado (`users`, `pets`, `records`, `households`, `media`) como ya se hizo para `notifications`, `care`, `ai` y `email`.
- **Criterio de verificación:** Ningún archivo no generado supera ~450 LOC; cobertura global de ramas ≥ 95 % preservada.

#### F2.6 Retiro de módulos de producción solo referenciados en tests y mejora de scroll móvil
- **Impacto:** Bajo-Medio | **Esfuerzo:** Bajo | **Riesgo de regresión:** Bajo
- **Archivos exactos:**
  - Evaluar retiro o archivo de [AccordionBlock.tsx](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/admin/AccordionBlock.tsx), [AdminInfoTip.tsx](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/admin/AdminInfoTip.tsx), [HomeSceneImage.tsx](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/web/components/HomeSceneImage.tsx) y [absence-dispute-use-cases.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/application/use-cases/absence-dispute-use-cases.ts) (actualmente solo importados por tests, nunca montados en producción).
  - [styles.css](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/web/styles.css) (línea 89): reemplazar `background-attachment: fixed;` en `body` por un pseudo-elemento `body::before { position: fixed; inset: 0; z-index: -1; }` o fondo estático en móvil (`< 768 px`) para evitar repintado completo de viewport en cada frame de scroll (mejora INP/FPS móvil).
- **Criterio de verificación:** Auditoría de DevTools Layers sin *paint flashing* al hacer scroll; tests actualizados tras decisión de producto sobre módulos sin ruta.

---

### FASE 3 — Escalabilidad Avanzada, Caché y Concurrencia

#### F3.1 Migrar todas las lecturas puras de `runInTransaction` a `runReadOnly` (Desbloqueo inmediato de concurrencia en PostgreSQL)
- **Impacto:** Crítico | **Esfuerzo:** Medio | **Riesgo de regresión:** Bajo-Medio
- **Archivos exactos:**
  - `src/application/use-cases/pet-use-cases.ts` (`ListMyPetsUseCase`, `PetDashboardUseCase`)
  - `src/application/use-cases/household-use-cases.ts` (`ListMyHouseholdsUseCase`, `GetHouseholdUseCase`, `GetHouseholdPetsUseCase`, `ListMyInvitationsUseCase`)
  - `src/application/use-cases/auth-use-cases.ts` (`GetCurrentSessionUseCase`; y en `AuthenticateRequestUseCase`, evitar `UPDATE sessions SET last_activity_at` cuando `now - lastActivityAt < 60s` — *throttled sliding renewal*, reduciendo escrituras en BD en **> 90 %**)
  - `src/application/use-cases/care-action-photo-use-cases.ts` (`GetCareActionPhotoUseCase`, `ListCareActionPhotosUseCase`)
  - `src/application/use-cases/email-invitation-use-cases.ts` (`ListEmailInvitationsUseCase`, `ValidateInvitationTokenUseCase`)
  - `src/application/use-cases/media-use-cases.ts` (`ListMediaUseCase`, `GetMediaAccessUseCase`, `GetAlbumLimitsUseCase`)
  - `src/application/use-cases/admin-users-use-cases.ts`, `admin-registration-use-cases.ts`, `suggestions-use-cases.ts`
- **Descripción técnica:** De 385 llamadas a `runInTransaction`, >120 son lecturas puras que hoy compiten por el candado global `pg_advisory_xact_lock(0x4152474f53)`. Enrutar lecturas puras a `runReadOnly` (`BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY`, sin advisory lock) permite concurrencia paralela real de lectura en Neon PostgreSQL.
- **Criterio de verificación:** Pruebas de concurrencia contra PostgreSQL (`TEST_DATABASE_URL`) demuestran que una escritura lenta no bloquea `GET /api/pets`, `GET /api/pets/:id/dashboard` ni `GET /api/households`; pruebas de `INV-AUTH2-002` verifican la semántica de inactividad de 30 min.

#### F3.2 Eliminar `pg_advisory_xact_lock` global y agrupar `SET LOCAL` en `PostgresUnitOfWork`
- **Impacto:** Crítico | **Esfuerzo:** Alto | **Riesgo de regresión:** Alto (toca invariantes `INV-ARCH-005` / `REQ-PG-004`)
- **Archivos exactos:**
  - [postgres-unit-of-work.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/infrastructure/persistence/postgres/postgres-unit-of-work.ts)
  - `tests/integration/persistence/postgres-concurrency.spec.ts`
- **Descripción técnica:**
  1. **Reducción de RTT (inmediato dentro de Fase 3):** Combinar los 3 `SET LOCAL` + `pg_advisory_xact_lock` en una única sentencia `SELECT set_config('lock_timeout', $1, true), set_config('statement_timeout', $2, true), set_config('idle_in_transaction_session_timeout', $3, true)` (pasa de 4 RTT a **1 RTT** por transacción, ahorrando 15–60 ms por petición en Neon).
  2. **Locking granular por agregado:** Sustituir el candado global `0x4152474f53` por `pg_advisory_xact_lock(hashtextextended(scopeKey, 0))` (por `user:<id>`, `pet:<id>` o `household:<id>`) en operaciones aisladas por entidad, apoyado en las restricciones `UNIQUE` y `SELECT ... FOR UPDATE` ya existentes en el esquema. Reservar el candado global únicamente para operaciones multi-tenant (mantenimiento/cuotas globales).
- **Criterio de verificación:** Suite completa contra PostgreSQL real (`TEST_DATABASE_URL`) en verde incluyendo `postgres-concurrency.spec.ts`, `sentinels-018-bloqueB-cuota-concurrencia.security.spec.ts` y `t1293-tope-fotos-concurrente-009.spec.ts`; prueba k6/autocannon de 50 usuarios concurrentes distintos con throughput > 5x respecto al lock global.

#### F3.3 Fiabilidad de tareas post-respuesta en Cloud Run (`cpu_idle = true` vs. `emitAfterResponse`)
- **Impacto:** Crítico (operativo) | **Esfuerzo:** Medio | **Riesgo de regresión:** Medio
- **Archivos exactos:**
  - [server.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/infrastructure/http/server.ts) (líneas 242–254: `emitAfterResponse`)
  - [email-invitation-use-cases.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/application/use-cases/email-invitation-use-cases.ts) (`deliverAfterResponse`)
  - [notification-email-dispatch.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/application/use-cases/notification-email-dispatch.ts)
  - [terraform/cloud_run.tf](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/terraform/cloud_run.tf) (línea 65: `cpu_idle = true`)
  - [terraform/cloud_tasks.tf](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/terraform/cloud_tasks.tf)
- **Descripción técnica:** Con `cpu_idle = true`, Cloud Run estrangula la CPU apenas se envía la respuesta HTTP 202, poniendo en riesgo la entrega de correos de invitación/notificación en `setImmediate` y causando timeouts de 2 s. Dos alternativas claras:
  - **Opción A (Recomendada para escalar):** Despachar correos transaccionales y notificaciones asíncronas mediante **Cloud Tasks** (ya aprovisionado en `terraform/cloud_tasks.tf` para escenas!) con reintentos exponenciales y cola dedicada.
  - **Opción B (Mitigación rápida):** Si se mantiene entrega en proceso, ejecutar con `cpu_idle = false` (o `min_instance_count = 1` en horario pico) o esperar en la ruta con timeout acotado de 1.5 s para correos críticos.
- **Criterio de verificación:** Prueba en staging con tráfico esporádico (scale-to-zero activo): 100 % de invitaciones por correo y notificaciones entregadas sin mensajes `[notifications] emisión best-effort abandonada por plazo`.

#### F3.4 Endpoint consolidado de arranque del portal (`/api/portal/bootstrap`) + caché de parámetros
- **Impacto:** Alto | **Esfuerzo:** Medio | **Riesgo de regresión:** Bajo
- **Archivos exactos:**
  - Nueva ruta `src/infrastructure/http/routes/bootstrap.routes.ts` + caso de uso `GetPortalBootstrapUseCase`
  - [AppShell.tsx](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/web/pages/AppShell.tsx) y [PetsPage.tsx](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/presentation/web/pages/PetsPage.tsx)
  - [email-invitation-use-cases.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/application/use-cases/email-invitation-use-cases.ts) (`readEmailInvitationParameters` leyendo de `deps.platformParameters` cacheado 60 s en lugar de 4 consultas directas por petición)
- **Descripción técnica:** Consolidar las 8 lecturas iniciales del marco (`households`, conteos de invitaciones/solicitudes, `avatarMeta`, `suggestionsEnabled`, `notificationsUnreadCount`, `aiConsent`) en una única consulta `runReadOnly` (`GET /api/portal/bootstrap` con `Cache-Control: private, no-store`), eliminando el `GET /api/households` duplicado entre `AppShell` y `PetsPage` y reduciendo el arranque del portal de **14 peticiones a 2–3 peticiones**.
- **Criterio de verificación:** Reducción verificada en DevTools Network / Playwright de 14 → ≤ 3 peticiones en carga inicial de `/`; mejora medible en LCP/TTI.

#### F3.5 Rate limiting distribuido, compresión HTTP y pruebas de carga continuas en CI
- **Impacto:** Medio-Alto | **Esfuerzo:** Alto | **Riesgo de regresión:** Bajo-Medio
- **Archivos exactos:**
  - `src/infrastructure/http/*-rate-limit.ts` (puerto `RateLimitStorePort` con adaptador Redis/Upstash/Memorystore para `max_instance_count > 1`)
  - [app.ts](file:///Users/andresvalejo/Documents/Tecnica/Proyecto%20Argos/src/infrastructure/http/app.ts) (evaluar `@fastify/compress` con Brotli/Gzip solo para respuestas JSON/estáticas públicas — **excluyendo** respuestas autenticadas si aplica mitigación BREACH, o delegando explícitamente en Cloudflare con verificación en staging)
  - `.github/workflows/load-smoke.yml` (nuevo workflow opcional con `k6` o script Node contra instancia local en CI con umbrales de regresión: `p95 < 50 ms`, `error_rate = 0 %`)
- **Criterio de verificación:** Con 2+ réplicas en staging, un ataque de fuerza bruta repartido entre réplicas recibe `429` exactamente al alcanzar el umbral contractual (no `2 × umbral`); smoke test de carga en CI valida presupuestos de latencia p95/p99.

---

## 6. Estado del Gate de Calidad Final

> [!IMPORTANT]
> **Transparencia sobre el Gate de Calidad (`perf/audit-quick-wins-023` vs. rama base `023-invitaciones-carne-novedades`):**
> - **Build de producción (`npm run build`):** **PASS** (0 errores TypeScript, 0 warnings Vite).
> - **Notice Gate / Oracle Gate / Traceability Gate (`002`, `003`, `006`, `023` strict):** **PASS** (1,254 suites, 0 oráculos débiles, 0 violaciones de pureza).
> - **Secretos (`scan-secrets.mjs repo`) y SAST estático:** **PASS** (0 hallazgos).
> - **Regresiones introducidas por Fase 1:** **0** (los 1,084 archivos / 14,419 tests que pasaban en la línea base pasan al 100 % tras `5ca0e15`).
> - **Bloqueadores preexistentes heredados de `023-invitaciones-carne-novedades` (fuera de alcance de Fase 1):**
>   1. **25 archivos / 33 tests ya fallaban en la rama base `3bcf6c5`** (listados en §3.4: `pet-card-render.ts`, `email-cipher.ts` en `domain`, `email-invitations-0.2.0.openapi.yaml` sin commit, tests de Terraform/paleta/parámetros).
>   2. **Cobertura global de ramas en `94.59 %` (`12,903 / 13,640`)** — **56 ramas (-0.41 %) por debajo del 95 % local** (líneas: **98.65 %**, sentencias: **98.65 %**, funciones: **99.46 %**). Fase 1 no agregó ni una sola línea ni rama en `src/domain/` o `src/application/` (de hecho eliminó 3 funciones muertas); el déficit proviene de los nuevos casos de uso de `023` y ramas defensivas heredadas (`absence-dispute-use-cases.ts` 73.3 %, `email-verification-use-cases.ts` 84.7 %, `care-action-photo-use-cases.ts` 84.9 %, `notification-email-dispatch.ts` 87.8 %, `email-invitation-use-cases.ts` 88.3 %). Añadir ~60 ramas de test unitario sobre esos 5 módulos en `023` devuelve la cobertura de ramas a **≥ 95.0 %**.
