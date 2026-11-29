# Implementation Plan: Invitaciones, Cuidador 2.0, Ficha QR y gobernanza /admin (Feature 015)

**Estado**: `APPROVED` (Fase 0 `T2000` firmada por Neo Nivel 2, 2026-11-29) · **Spec**: `spec.md` · **Rama**: `015-invitaciones-cuidador-qr-admin` (base `e5878bc`) · **Input**: `claude/inbox-feature-015.md`.
**Orden de bloques (Neo)**: `#110 → #97 → #88 → #89 → #90 → #91 → #111`. Las decisiones `Q15-01..Q15-14` se resuelven en bloque en la Fase 0 antes del primer bloque que las usa.

## Resumen técnico

Siete ítems, tres naturalezas: **(1) correcciones de cliente** sin contrato (`#110`, `#97`, `#89`); **(2) extensiones de contrato sobre capacidades existentes** (`#88` listas salientes y autocompletado de co-propiedad; `#91` parámetro y `person_id` de `/admin`); **(3) capacidades nuevas con datos** (`#90` enlace temporal con token, `#91` arbitraje solitario, `#111` contadores públicos). Arquitectura limpia vigente (`domain` puro → `application` casos de uso → `infrastructure` adaptadores/HTTP → `presentation` SPA); sin capas nuevas, sin dependencias npm nuevas (`NFR-015-003`).

## Verificación de la Constitución (`.specify/memory/constitution.md`)

| Principio | Cumplimiento |
|---|---|
| II Arquitectura en capas (`INV-ARCH-001..006`) | Reglas de enlace, arbitraje y umbral en `src/domain` (puras, sin `node:`; SHA-256 por `hashToken` del dominio); puertos nuevos para reloj y generador de tokens (ya existen `ShareTokenGeneratorPort`, `ClockPort`); HTTP y SQL solo en infraestructura |
| III IDs y trazabilidad | Prefijos propios `SES15|QR15|INV15|CUI15|ENL15|ADM15|PUB15`; `verify-traceability.sh --feature 015` exige soporte previo (T2001) |
| IV TDD y compuerta por tarea | Pruebas rojas por bloque antes de implementar; compuerta de etapa 1 entre bloques; `test:gate` solo en T2102 |
| Contratos | Esquemas con `additionalProperties: false`; `x-sdd-metadata` y `x-sdd-error`; contratos incrementales, **sin editar** 012 ni 014 |
| Dependencias (Nivel 2) | Ninguna nueva (`NFR-015-003`) |

## Decisiones de arquitectura (ADR)

- **ADR-015-01 — 401 global en el cliente, no en cada llamada.** El cliente HTTP (`api.ts`) incorpora un `onUnauthorized` único (middleware de `openapi-fetch`) que `SessionProvider` suscribe; deduplica por **generación de sesión** (contador en memoria, `EDGE-015-042`; bandera + microtarea dentro de la generación) y compara la identidad de cada `GET /auth/me` (`EDGE-015-043`). La mitigación de «Atrás»/BFCache es solo `Cache-Control: private, no-store` en respuestas autenticadas (`INV-SES15-003`, `D6`). *Descartado*: sondeo/renovación al foco y `pageshow` (violan `INV-AUTH2-002`); cambiar la cookie (depende de `Q15-01`); máquina `STATE-SES15-001` (justificado en `contracts/README.md`).
- **ADR-015-02 — `refresh()` en `SessionState`.** Se añade `refresh(): Promise<void>` que repite `GET /auth/me` y actualiza `user`/`times` (reutiliza el efecto de arranque extraído a una función). Es explícito y disparado por acciones de la persona (`REQ-QR15-001`). *Descartado*: refresco automático por foco.
- **ADR-015-03 — Teléfono E.164 compuesto en cliente.** Módulo puro `phone-e164.ts` (`composeE164`, `splitE164`, `COUNTRY_DIALS`); el servidor sigue siendo la autoridad de validación (sin cambio de contrato).
- **ADR-015-04 — Autocompletado por alcance.** `InviteeCombobox` recibe un **adaptador de búsqueda** (`search(q): Promise<Candidate[]>`) en lugar de `householdId`; dos adaptadores: `searchHouseholdInvitees` (existente) y `searchPetCoOwnerInvitees` (nuevo). Un solo componente, una sola política (`Q15-03`) en dominio: `src/domain/sharing/invitee-search-policy.ts` (puro: mínimo de caracteres, normalización, tope).
- **ADR-015-05 — Lista saliente derivada, con fila uniforme para todo `202` en co-propiedad (`D2`).** Co-propiedad: `pet_co_owners` (estados `INVITED/EXPIRED/CANCELLED/DECLINED`, vida de datos `E-3`) **más** la tabla aditiva `co_owner_invitation_unresolved` para destinos inexistentes, no elegibles o ya propietarios, de modo que la lista no sea un oráculo de existencia (`INV-INV15-001`); Tipi: tabla de invitaciones de 002, sin cambio. Endpoints `…/sent` de lectura filtrados por invitador/entidad, más `cancelSentCoOwnerInvitation` uniforme; expiración perezosa en lectura y al aceptar. Tope diario `INVITEE_SEARCH_DAILY_CAP = 300` por usuario e IP en el autocompletado. *Descartado*: no listar destinos no resueltos (deja el oráculo).
- **ADR-015-06 — Enlace temporal = capacidad con token, no un rol.** Tabla `care_links` (hash del token, `pet_id`, `label`, vigencia, estado); rutas públicas en un **plugin propio sin `onRequest` de sesión** (`care-link.routes.ts`), con el token en el **fragmento** `/c/#<token>` y en el **cuerpo** de `POST /care-links/open|log|log/revert` (`D5`), redacción **por forma** en el logger (`cloud-logging.ts`) y un espacio `/api/care-links/**` con `404` uniforme y cabeceras `no-store/noindex/no-referrer` en toda respuesta (`INV-ENL15-005..006`). Autoría en `care_log_entries` mediante `performed_by_link_id` + `performed_by_label` y `CHECK` de tres casos válidos (usuario | enlace | anonimizada), ver data-model.md:44. La **lógica de ocurrencias, ventana de 24 h, tolerancia, unicidad por serie y reversión de 10 min se reutiliza** de `src/domain/care/*` (sin duplicar); el caso de uso del enlace es un adaptador delgado sobre `createCareLogEntry`/`revertCareLogEntry` con un «actor» polimórfico (`{ kind: 'USER', id } | { kind: 'LINK', id, label }`).
- **ADR-015-07 — Estado del enlace derivado.** `ACTIVE` ⇔ `revoked_at IS NULL AND now < expires_at`; `EXPIRED`/`REVOKED` se derivan en lectura (sin cron); la purga la hace el mantenimiento existente (`CARE_LINK_PURGE_DAYS`).
- **ADR-015-08 — Parámetro editable por catálogo cerrado.** Clave `care.absence_min_inactive_days` en `admin-parameter-catalog.ts` (entero, rango `[14, MAX]`, defecto por `Q15-09`); `absence-trigger.ts` deja de leer la constante y recibe el valor por parámetro (inyección en el caso de uso; la constante queda como defecto). Sin migración (`platform_parameters` guarda texto, `INV-CFG9-003`).
- **ADR-015-09 — `person_id` por operación propia.** `setAdministratorPersonId` (solo raíz, step-up, validación de formato y unicidad, auditoría con valor enmascarado solo si longitud ≥ 24, step-up de acción propia); `inviteAdminDelegate` admite `personId` opcional (misma validación). Reutiliza el `UNIQUE` parcial de `0037`/`0033`.
- **ADR-015-10 — Arbitraje solitario como máquina explícita.** `STATE-ADMSOLO15-001` sobre la disputa (`owner_requests`, `CHIP_DISPUTE/CHIP_APPROPRIATION`): columnas `solo_enabled_at`, `solo_executes_after` (120 h), `solo_enabled_by_admin_id`, `solo_enable_count`, `solo_cancelled_at`, `solo_outcome` (sellado al habilitar); la transición a dual es **por lectura** (conteo de administradores activos con sesión Google verificada y `person_id` distinto, `D4`; sin cron), recalculada dentro de la transacción de ejecución bajo un bloqueo de gobernanza común (`EDGE-015-051`). El step-up usa acciones propias (`set_person_id`, `enable_solo`, `execute_solo`; `INV-ADM15-004`) y cancelar no lo exige. `/trinity` y `/rama` dictaminan antes de código.
- **ADR-015-11 — Métricas públicas por lectura agregada con cache de servidor; visitas por contador diario.** `GET /public/stats`: `COUNT(DISTINCT)` sobre `users`/`pets`, cache en memoria por `PUBLIC_STATS_CACHE_SECONDS`, redondeo a la baja y umbral. Visitas: tabla `promo_visits(src, day, count)` con `UPSERT` incremental; sin IP, sin agente, sin cookie.
- **ADR-015-12 — Versión única.** `package.json#version` → `vite.config.ts` (`define __APP_VERSION__`) y servidor (`readFileSync` en arranque, expuesto por `GET /api/version`); prueba que fija igualdad entre ambos (`PUB15-001`).
- **ADR-015-13 — Impresión.** No se rehace la hoja A6; se añade prueba e2e de «1 página» (PDF con `preferCSSPageSize`) y, solo si falla, se ajusta `styles.css`.
- **ADR-015-14 — Núcleo de sesión puro `session-core.ts` (Bloque A, CC-K1, 2026-11-29, `/architect`; decisión de diseño interno, **no** de contrato).** `src/presentation/web/session-core.ts` exporta `createSessionCore(api)` (sin React ni DOM) y `SessionProvider` (`session.tsx`) lo **envuelve** (suscripción con `useSyncExternalStore`/estado + delegación; mantiene la API pública de `SessionState` y añade `refresh()` de ADR-015-02 y `retry()`). Interfaz confirmada tal como la fija T2011: `getState()` → `{ status: LOADING|ANONYMOUS|AUTHENTICATED|UNVERIFIED, user, generation, notice: 'expired'|'identity-changed'|null }`; `api` (cliente con middleware `onUnauthorized`: toda acción pasa por él); `start()`, `retry()`, `refresh()`, `login()`; `consumeNavigation()` entrega **una sola vez** `{ to: '/login', replace: true, state: { reason } }` (estado de navegación, nunca query: sustituye la lectura de `?reason=expired` prevista en T2013); `subscribe(listener)`. Reglas: `generation` sube con cada login y con cada cambio de identidad (`EDGE-015-042/043`); un `401` solo actúa con `status = AUTHENTICATED` y generación vigente (login fallido y rutas públicas no, `REQ-SES15-003`); `UNVERIFIED` = red/`5xx` en `GET /auth/me` (`REQ-SES15-004`). **Prohibido** en `session-core.ts`: `addEventListener`, temporizadores (`setTimeout/setInterval`), `online`, `pageshow`, `visibilitychange`, `focus` (`INV-AUTH2-002`, `INV-SES15-002`, `D6`). *Motivo*: permite probar E1..E5 sin jsdom ni dependencias nuevas (`NFR-015-003`). *Descartado*: lógica en el efecto de `SessionProvider` (no verificable sin DOM).

## Estructura de módulos (nuevos o tocados; `src/` solo lo toca `/keymaker`)

```text
src/domain/platform/feature-015-limits.ts         (nuevo, constantes)
src/domain/care/care-link.ts                      (nuevo, estado derivado, TTL, etiqueta NFC, tope)
src/domain/care/care-actor.ts                     (nuevo, actor polimórfico USER|LINK)
src/domain/sharing/invitee-search-policy.ts       (nuevo, política Q15-03)
src/domain/admin/solo-arbitration.ts              (nuevo, STATE-ADMSOLO15-001, conteo dual)
src/domain/admin/person-id.ts                     (nuevo, formato y máscara)
src/domain/public/promo-source.ts                 (nuevo, validación de ?src=)
src/domain/public/public-stats.ts                 (nuevo, umbral y redondeo)
src/application/use-cases/care-link-use-cases.ts  (nuevo)
src/application/use-cases/admin-governance-use-cases.ts (nuevo)
src/application/use-cases/public-metrics-use-cases.ts   (nuevo)
src/infrastructure/http/routes/{care-links,invitations-sent,admin-governance,public-metrics}.routes.ts
src/infrastructure/persistence/{sqlite,postgres}/migrations/  (E: care_links + autoría; F: columnas solo_*; G: promo_visits)
src/presentation/web/{session-core.ts (nuevo, ADR-015-14), phone-e164.ts, session.tsx, api.ts, components/{AccountPhone,EmergencyCard,InviteeCombobox,CoOwners,CarePanel,SentInvitations,CareLinks}.tsx, pages/{CareLinkPage,AdminAdministrators,AdminParameters,AdminPromo}.tsx}
```

## Bloques, dependencias y orden [GH:#110] [GH:#97] [GH:#88] [GH:#89] [GH:#90] [GH:#91] [GH:#111]

```text
Fase 0 (Neo + dictámenes + soporte de scripts)  ->  A [GH:#110] -> B [GH:#97] -> C [GH:#88] -> D [GH:#89] -> E [GH:#90] -> F [GH:#91] -> G [GH:#111] -> Cierre [GH:#110, #97, #88, #89, #90, #91, #111]
```

- **Bloques A [GH:#110] y B [GH:#97]** comparten `session.tsx`: A introduce el manejo global del `401` y el arranque tripartito; B añade `refresh()` sobre ese mismo módulo (B depende de A).
- **Bloques C [GH:#88] y E [GH:#90]** comparten el contexto de la ficha (Propietarios y Cuidador): no se solapan archivos de componentes salvo `PetsPage`; se secuencian como aprobó Neo.
- **Bloque D [GH:#89]** precede a **E [GH:#90]**: la «próxima rutina» y el copy de límites se reutilizan en la vista del enlace.
- **C [GH:#88], E [GH:#90], F [GH:#91], G [GH:#111]** llevan una migración cada una (`C`: `co_owner_invitation_unresolved`); `E` modifica `care_log_entries` (la tabla más sensible): traza solo con `care_links.id`, sin label ni derivados (`N-1`), del enlace (`REQ-ENL15-008`, T2053/T2054/T2055/T2057) y vencimientos con reloj del servidor en `America/Bogota` (`NFR-015-004`, T2053/T2054/T2055/T2058 y G T2091/T2093); plan de despliegue **rodante** (columna nullable + `CHECK` en dos pasos, `deploy-rolling-bloque-E.md` a cargo de `/link` en T2051). Condición: tras aplicar el `CHECK`, ninguna instancia sin el marcador «Usuario eliminado» puede borrar cuentas con registros de cuidado; el despliegue debe ser rodante y el marcador debe estar desplegado antes del `CHECK`.

## Verificación local primero (regla de Neo, vale para todas las tareas de implementación)

Orden explícito en **cada** tarea `[IMPL]`: (1) **prueba local del Keymaker** (`npx tsc --noEmit` y `npx vitest run <archivos del bloque>`; para UI además verificación manual guiada con la quickstart del bloque); (2) **compuertas de etapa** (`bash scripts/verify-oracles.sh`, `bash scripts/verify-traceability.sh --feature 015`); (3) **e2e dirigido** del bloque con puertos aislados (`E2E_API_PORT`, `E2E_WEB_PORT`; prohibido `pkill`); (4) `/oracle` por bloque. `npm run test:gate` solo en T2102.

## Sincronización con GitHub Projects

- Al **iniciar** un bloque y tras **cada** `[x]` que cambie `/neo`: `node scripts/gh-project-sync.mjs sync --tasks specs/015-invitaciones-cuidador-qr-admin/tasks.md` (lo ejecuta `/morpheus`; tarea `[GOV]` de cierre de cada bloque la registra).
- `[GH:#N]` se conserva en cada encabezado de bloque, User Story y tarea. La tarea `[HUM]/[GOV]` T2103 asocia el **Linked PR** a cada tarea e issue (`Closes #88 #89 #90 #91 #97 #110 #111`).

## Riesgos principales

1. `#90`: superficie pública sin cuenta (token, abuso, filtración por `Referer`/logs); mitigación: `/trinity` antes de código, redacción en logger, 404 uniforme, tope y tasa.
2. `#90`: cambio de `care_log_entries` en producción; mitigación: migración aditiva con `CHECK` diferido, despliegue rodante.
3. `#91`: arbitraje con un solo administrador reduce el control dual; mitigación: ventana de 120 h, doble step-up con acciones propias, desenlace sellado, cancelable, paso automático a dual, `/trinity` + `/rama`; **riesgo residual aceptado por Neo** (`D4`: `person_id` autoafirmado).
4. `#110`: causa raíz no confirmada; mitigación: diagnóstico con prueba roja (T2011) antes de decidir el arreglo.
5. `#88`: oráculo de existencia de `username` por autocompletado y por la lista saliente; mitigación: `Q15-03`, tope diario ~300 y fila uniforme para todo `202` (`D2`).
6. Cambio de comportamiento del defecto de `ABSENCE_MIN_INACTIVE_DAYS` (14 → 30 si Neo elige `Q15-09` = A): decisión explícita de Neo.
7. Soporte de `--feature 015` en `verify-traceability.sh` y `compile-contracts.sh` (T2001) es prerrequisito de toda compuerta.
