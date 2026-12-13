# Plan de Fases 2 y 3 de escalabilidad (post-023) — Architect, 2026-12-12

> Solo planificación. Fuente: `claude/auditoria-optimizacion-escalabilidad-023-2026-12-12.md` §5. Verificado contra disco en la rama `perf/audit-quick-wins-023` @ `5ca0e15`. No se tocó código, contratos ni specs.
> Numeración: `specs/` llega a 023; 024 está reservada por `claude/inbox-feature-024.md` (GH #175..#183, UX/Admin/Auth). Este plan usa **025+**.

## 0. Hallazgos de código que corrigen o matizan la auditoría

1. **`runReadOnly` YA existe** en `PostgresUnitOfWork` (feature 005: `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY`, mismos `SET LOCAL`, sin advisory lock) y está en el puerto (`unit-of-work.port.ts:49`, **opcional**: `runReadOnly?`). Ya lo usan `shared-view`, `share-pets`, `care-link`, `email-lists`, `notification-use-cases`, `notification-email-preferences`, con *fallback* `runInTransaction` si el UoW no lo implementa. F3.1 no crea mecanismo: **migra llamadores** (hay 385 `runInTransaction` en `src/application`, la auditoría estima >120 lecturas puras; falta inventario verificable).
2. **El candado global es ADR-003-04** (`specs/003-cloud-gcp/plan.md:118`), no la constitución. La constitución (`INV-ARCH-005`, línea 251) solo exige `runInTransaction(fn)` asíncrono; no fija el advisory lock. Quitarlo = **enmienda a ADR-003-04** (spec 003) y a `REQ-PG-004`; el propio ADR lo llama "el cambio más delicado" y sus alternativas descartadas incluyen `FOR UPDATE` por fila ("exige analizar los ~66 métodos de repositorio").
3. **Candado global tiene tres consumidores semánticos** que F3.2 debe preservar: (a) paridad con `BEGIN IMMEDIATE` de SQLite; (b) `boundedLockWait` / `OWNERSHIP_LOCK_TIMEOUT_MS` (3 s) -> `ERR-OWN12-RETRYABLE` (REQ-OWN12-011, orden "global y luego mascotas en pet_id ASC"); (c) `lockTimeoutMs` del barrido 016 (REQ-EMI16-008) y `purgeExpired`. Cuotas (`sentinels-018-bloqueB-cuota-concurrencia`, `t1293-tope-fotos-concurrente-009`) dependen hoy de la serialización total: son invariantes de **cuota global/por usuario**, no por agregado.
4. **`validators.cjs` es salida de `scripts/codegen.mjs`** (líneas 238-250 y 615): ya se emite `validators.mjs` (para Vite) **y** `validators.cjs`; `src/generated/**/index.ts` hace `export * from './schemas/validators.cjs'`. `build-server.mjs` ya tiene `splitting`, `minifyWhitespace/Syntax`. El `dist-server/` actual no existe en disco (no se pudo medir 28 MB aquí).
5. **`cpu_idle = true`** está en `terraform/cloud_run.tf:65`, **blindado por test** (`tests/unit/terraform-cloud-run.spec.ts:53`) y declarado en `specs/003-cloud-gcp/plan.md:85,105` como "Único modo con cupo gratuito verificado" (REQ-CLD-002, enmienda 006 N2-05/N2-11). Cambiarlo es Nivel 2 por constitución (Technology Stack / terraform / costo).

## 1. Tabla por ítem

Esfuerzo: S ≤ 1 día, M 2-4 días, L 1+ semana. Riesgo: B/M/A.

| Ítem | Qué es | Esfuerzo | Riesgo | ¿Cambia contrato? | ¿ADR? | ¿Nivel 2 de Neo? | Dependencias |
|---|---|---|---|---|---|---|---|
| F2.1 | Dejar de bundlear `validators.cjs` en servidor (usar `.mjs`/tree-shaking) | M | M | **No** (contratos JSON/OpenAPI intactos). Cambia **salida generada** (`src/generated/**` re-emitida) y su `.d.mts` | No (nota en plan de la feature) | **No** de costo; sí aviso: toca `scripts/` y todo `src/generated/` (regeneración masiva, diff enorme) | Ninguna; independiente. Verificar `compile-contracts.sh` y tests que importan `.cjs` |
| F2.2 | Índices FK + cast `timestamp::timestamptz` en `audit_log` + `UPDATE` en bucle | S-M | B | No (esquema BD, no contrato HTTP). Migraciones pareadas PG 0077+/SQLite 0081+ | No | **Sí si hay migración PG a prod**: ya hay precedente (Neo exige corrida PG 0075/0076 antes de desplegar). Orden de despliegue = Neo | Migraciones 0075/0076 (cifrado correo) aplicadas primero; numeración de migraciones libre tras ellas |
| F2.3 | Paginar `listAllRecords`, dashboard y `signup-requests/accepted` | M | M | **Sí** si cambia forma de respuesta: `OpenAPI` del dashboard y de admin (versión nueva -> firma de Neo, `APPROVED`) | No | **Sí** (contrato) | Pisa con 024 [GH:#179] (paginación en Gestión de usuarios): **fusionar con 024**, no duplicar |
| F2.4 | Transporte HTTP único frontend + `SlidingWindowMemoryLimiter` | M-L | M | No (refactor interno) | No | No | Suites de seguridad de rate-limit; conviene antes de F3.5 |
| F2.5 | Modularizar páginas y repositorios monolíticos | L | B-M | No | No | No | Mejor tras congelar 023/024 (alto riesgo de conflictos de merge con ramas de feature) |
| F2.6 | Retirar módulos test-only + `background-attachment: fixed` | S | B | No (retiro puede exigir cerrar `REQ-*` huérfanos; `HomeSceneImage` y `absence-dispute` tienen trazabilidad) | No | **Sí para el retiro** (decisión de producto: módulos sin ruta); el CSS no | `verify-traceability.sh` |
| F3.1 | Migrar lecturas puras a `runReadOnly` + *throttle* de renovación de sesión | M | M-A (ver §2) | No (HTTP igual). **Sí semántico** si se throttlea `lastActivityAt`: toca `INV-AUTH2-002` (spec 002) | Sí, breve (ADR de "qué es lectura pura" y de snapshot REPEATABLE READ) | **El throttle de sesión: Sí** (cambia regla de inactividad firmada; recomiendo separarlo) | Inventario de lecturas; tests contra PG real |
| F3.2 | (a) 4 RTT -> 1 (`set_config`); (b) lock granular por agregado | (a) S; (b) L | (a) B; (b) **A** | No | (a) No; (b) **Sí**: enmienda a ADR-003-04 / REQ-PG-004 | (a) No; (b) **Sí, recomiendo tratarlo como Nivel 2** (cambia garantía de consistencia firmada) | (a) ninguna; (b) F3.1, suite PG real obligatoria |
| F3.3 | `cpu_idle` vs `emitAfterResponse`/`deliverAfterResponse` | M | M-A | No (HTTP igual) | Sí (cómo se entrega post-respuesta) | **Sí, firma de Neo**: costo cloud y terraform (constitución) | F3.4 no; Cloud Tasks ya aprovisionado (cola `argos-scene`) pero **no** reutilizable tal cual (ver §4) |
| F3.4 | `GET /api/portal/bootstrap` + caché de parámetros 60 s | M | B | **Sí**: endpoint nuevo = OpenAPI nueva versión (firma `APPROVED` de Neo) | No | **Sí** (contrato) | F3.1 (usa `runReadOnly`); coordinar con 024 UX para no rehacer `AppShell` dos veces |
| F3.5 | Rate limit distribuido (Redis), compresión, k6 en CI | L | M | No para limiter/CI; compresión puede afectar cabeceras (seguridad, BREACH) | Sí (puerto `RateLimitStorePort`) | **Sí**: Redis/Memorystore = dependencia externa y costo (Nivel 2); hoy `max_instance_count = 2` | F2.4 |

## 2. Análisis prioritario F3.1 + F3.2 (consistencia y concurrencia)

**Qué hay hoy** (`postgres-unit-of-work.ts`):
- `runInTransaction`: `BEGIN` (READ COMMITTED) + 3 `SET LOCAL` + (opcional `SET LOCAL lock_timeout`) + `pg_advisory_xact_lock(0x4152474f53)` + trabajo + `COMMIT` = 5 viajes mínimos (4 antes del trabajo). Cada lectura y escritura de toda la plataforma se serializa tras un único candado.
- `runReadOnly`: `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY` + 3 `SET LOCAL`, sin candado; una escritura falla con 25006.

**Qué cambia semánticamente en F3.1 (si se migra una lectura):**
1. Aislamiento pasa de "READ COMMITTED serializado por candado" a "snapshot REPEATABLE READ sin candado": ya no ve la cola de escritores; lee una instantánea consistente **anterior** a escrituras en vuelo. Correcto para listados; **incorrecto** para *read-modify-write* disfrazado de lectura (cualquier caso de uso que lee y luego escribe en la misma `runInTransaction`, o cuya autorización depende de un estado que otro acaba de mutar).
2. `AuthenticateRequestUseCase` escribe `lastActivityAt` por diseño (INV-AUTH2-002: toda petición válida renueva). No es lectura pura. Throttlear a 60 s relaja una regla de inactividad **firmada** (30 min, spec 002 / constitución línea 338). El efecto práctico es mínimo (30 min vs 60 s de granularidad) pero **cambia un invariante normativo**: recomendar tratarlo aparte y con firma.
3. Casos con orden de efectos entre `runInTransaction` y `emitAfterResponse` (p. ej. `deliverAfterResponse` relee `invitationsBlocked` dentro de `runInTransaction`): son migrables a `runReadOnly`, pero cambia la ventana de lectura de la pausa (H-07). Revisar uno a uno.
4. Con `runReadOnly` opcional en el puerto, el *fallback* mantiene SQLite/memoria igual; la suite de conformidad x3 debe verificar el mismo resultado en los tres.

**F3.2(a) (set_config en una sentencia):** cambia el protocolo de sesión pero no la semántica de datos. Ojo: `lock_timeout` debe fijarse **antes** del advisory (REQ-PG-004/012); `set_config(..., true)` es local de transacción (compatible PgBouncer). Los tests que afirman la secuencia exacta de SQL (hay specs que inspeccionan las sentencias) cambian: aceptable. Riesgo bajo, ahorro de ~3 RTT. **Puede ir antes del merge de 023**, aunque la rama es de 023/perf: preferible un commit separado.

**F3.2(b) (candado por agregado):** es la tarea de mayor riesgo del plan.
- Rompe la suposición "un solo escritor" sobre la que se escribieron ~66 métodos de repositorio, cuotas globales (fotos, escena, IA, cuota por correo), `purgeExpired`, barrido 016, y la regla de propiedad (global -> mascotas ASC).
- Operaciones multi-agregado (compartir mascota entre hogares, transferencia de propiedad, borrado de cuenta) requieren orden total de adquisición de varios candados (riesgo de deadlock); hoy el candado global lo evita por construcción.
- Tests actuales (`postgres-concurrency`, `sentinels-018-bloqueB`, `t1293`) validan serialización global; pasan a ser pruebas de propiedades por agregado, y exigen PG real (`TEST_DATABASE_URL`) en CI, que según CLAUDE.md §7 no corre en bloques intermedios.
- **Sí requiere ADR** (enmienda a ADR-003-04, spec 003) y revisión de `/trinity` (cuotas = control de abuso y costo) y `/smith` (carreras). Recomiendo: **no hacerlo** hasta que F3.1 + F3.2(a) midan que el cuello de botella sigue ahí. Con `max_instance_count = 2` y "<= 3 usuarios" (ADR-003-04) el beneficio actual es hipotético; F3.1 elimina la mayor parte de la contención (las lecturas dejan de competir por el candado) sin tocar la serialización de escrituras.

## 3. F2.1 — `validators.cjs` (build, no contrato)

- Origen: `codegen.mjs` genera `validators.cjs` (`standaloneCode`) y `validators.mjs` (`toEsmStandalone`); cada `src/generated/vNN/index.ts` hace `export * from './schemas/validators.cjs'`. esbuild envuelve cada CJS (`__commonJS`) sin *tree-shake*, y 15 versiones coexisten porque el código importa `generated/vNN` por feature (p. ej. `DomainErrorV38`).
- Vía 1 (menor): en `codegen.mjs` emitir `export * from './schemas/validators.mjs'` y su declaración `.d.mts`; recompilar `src/generated/**`. Cambia **generados**, no contratos; no necesita firma de contrato. Riesgo: el comentario H-112-1 dice que el `.mjs` existe porque Vite dev no carga exports nombrados de CJS -> el `.mjs` ya es usable; verificar que `tsc` resuelva `.d.mts` y que los tests que importan `validators.cjs` por ruta (grep a ejecutar al implementar) no se rompan.
- Vía 2 (mayor): `alias`/plugin esbuild en `build-server.mjs` que redirija `*/validators.cjs` -> `*/validators.mjs` **solo en el bundle de servidor**, sin tocar `src/generated`. Es un cambio de build puro, de menor diff y reversible; **recomiendo empezar por esta**. Verificar que `standaloneCode(createAjv(true))` produzca ESM equivalente (mismas `formats`/keywords) con un test de paridad sobre los esquemas de cada versión.
- Criterio de salida: `dist-server/` medible antes/después con `du -sh` (hoy no hay `dist-server` en disco; medir en el lote). Es un cambio de build **sin contrato**: lo ejecuta `/keymaker` con gates de etapa 1; `/link` revisa el Dockerfile/imagen. No requiere Nivel 2.

## 4. Análisis de F3.3 — `cpu_idle = true` vs. post-respuesta

**Evidencia de código:**
- `server.ts:242-254` define `emitAfterResponse`: `setImmediate` + `Promise.race([task(), 2 s])`; al vencer registra `[notifications] emisión best-effort abandonada por plazo` y **descarta** (no reintenta, no persiste).
- Consumidores del hook (`grep emitAfterResponse src`): `notification-emitter.ts` (emisión best-effort de notificaciones: `qr-notifications.ts` QR_SCANNED/QR_AUTO..., `ownership-notifications.ts`), `notification-email-dispatch.ts:105` (correo de notificaciones), `transactional-email.ts:72`, `email-verification-use-cases.ts:85` (verificación de correo), `admin-pending-notice.ts:58` (aviso a admin), `email-invitation-use-cases.ts:167` (`deliverAfterResponse`, invitaciones por correo). Si el hook no está definido, cae a `void Promise.resolve().then(task)` (también post-respuesta).
- `deliverAfterResponse` **comprueba suppression y `invitationsBlocked` al enviar**, y un fallo solo escribe `email_invitation_send_failed` en log (sin reintento): el contrato 023 devuelve `202 ACCEPTED` uniforme (misma latencia exista o no la cuenta, INV-020-005), de modo que **no puede esperarse en la ruta sin romper esa uniformidad ni la anti-enumeración**.

**Riesgo con `cpu_idle = true` (CPU solo durante peticiones):** al terminar la respuesta, si no hay otra petición en curso (con `max_instance_request_concurrency = 20` y poco tráfico, es el caso normal), Cloud Run estrangula la CPU y puede congelar o terminar la instancia (escala a 0, `min_instance_count = 0`). La tarea de 2 s corre sin CPU: el `setTimeout` de 2 s puede dispararse tarde o la instancia reciclarse -> **correos de verificación, invitaciones y notificaciones perdidos o retrasados, sin traza**. Hoy el síntoma sería intermitente y difícil de reproducir (más probable con tráfico esporádico, es decir, en producción real de bajo tráfico). Evidencia indirecta: el propio código fija un plazo de 2 s "abandona y registra", reconociendo pérdida aceptable en `REQ-EMI16-009` solo para **notificaciones in-app best-effort**; los **correos** (verificación, invitación) no son best-effort desde el punto de vista del usuario.

**Garantías que el código exige hoy:**
| Tarea | Garantía exigida | Tolerancia a pérdida |
|---|---|---|
| Notificación in-app (QR, propiedad) | best-effort firmada (REQ-EMI16-009, plazo 2 s, se abandona y registra) | Aceptada (documentada) |
| Correo de notificación | misma ruta; se entrega tras commit | Aceptada con registro |
| Verificación de correo | el usuario espera el correo | **No documentada como aceptada**: pérdida = fricción de alta/recuperación |
| Invitación por correo (023) | `202` uniforme; reevalúa pausa y rebote al enviar | Fallo registrado, sin reintento; pérdida silenciosa |
| Aviso admin | informativo | Aceptable |
| Auditoría | **no** pasa por este hook (el `RepositoryAuditLogAdapter` escribe dentro de la UoW); no afectada | n/a (verificar en implementación que ninguna auditoría use `emitAfterResponse`) |

**Opciones:**
- **A. Cloud Tasks para correos** (outbox): requiere nueva cola (o reutilizar `argos-scene`, **no recomendable**: tiene `max_attempts = 1`, 2 dispatches concurrentes y 1/s, y su worker `/internal/scene-worker` es de escena), tabla *outbox* en la UoW para atomicidad con el commit (si no, se reintroduce la pérdida), endpoint interno OIDC, y el token de invitación **no puede viajar en claro** en la tarea (el token se genera en la petición; habría que persistirlo cifrado o regenerarlo, con impacto en `ARGOS_INVITE_EMAIL_ENC_KEY` y en trinity). Esfuerzo L, cambia diseño de seguridad y añade costo/servicios: Nivel 2.
- **B. `cpu_idle = false`** (CPU siempre asignada): una línea de terraform + actualizar `terraform-cloud-run.spec.ts` + `plan.md` de 003. Costo: se factura CPU/memoria mientras la instancia vive; con `min_instance_count = 0` solo mientras existe, pero con tareas post-respuesta pegadas el cupo gratuito de 003 ("Único modo con cupo gratuito verificado") deja de aplicar a esa instancia. Sigue sin garantizar entrega si la instancia se termina (SIGTERM/escala a 0) durante la tarea.
- **C. Mitigación sin infraestructura**: esperar el envío en la ruta con *timeout* acotado solo para correos críticos (verificación). Rompe la uniformidad de latencia de las invitaciones 023 (INV-020-005): **descartar** para invitaciones; viable solo para verificación.
- **D. Híbrido recomendado**: (1) mantener `cpu_idle = true`; (2) hacer **tabla outbox + barrido** para correos (reutilizando el mecanismo de barrido de 016), con reintento acotado y atomicidad con el commit; (3) o, si Neo prioriza simplicidad, B con `min_instance_count = 0`. Se necesita medir primero: ¿hay hoy evidencia de pérdida? Revisar logs de Cloud Run por `abandonada por plazo` y `email_invitation_send_failed` antes de decidir.

**¿Es Nivel 2?** Sí: `terraform/` + costo cloud + Technology Stack (constitución Nivel 2), y la regla de CLAUDE.md "Autorizar dependencias externas de Nivel 2". No es decisión técnica de Morpheus. Opción A o Cloud Tasks nuevo = además dependencia/servicio. El `apply` lo ejecuta Neo.

## 5. Secuencia propuesta de lotes

Convención: lotes de "perf" como features cortas con su propio `spec.md` mínimo (sin contrato nuevo salvo indicado), numeradas **025+**. 024 queda para el inbox de UX/Admin ya cargado.

| Lote | Contenido | ¿Antes del merge de 023? | Motivo |
|---|---|---|---|
| **P0 (sin feature, commits sueltos en la rama perf)** | F2.6 solo la parte CSS (`background-attachment`) y F3.2(a) (`set_config` en 1 RTT) | **Sí** (opcional, tras verde de gates) | Cambios acotados, sin contrato ni Nivel 2; bajo riesgo. Excepción: F3.2(a) toca un archivo que 023 ya modificó migraciones/cifrado alrededor; si Neo prefiere congelar 023, pasa a P1 |
| **025 — Build y datos (F2.1 + F2.2)** | F2.1 vía 2 (alias esbuild) con test de paridad; F2.2 migraciones pareadas 0077/0081 + `schema-parity` | **No**: F2.2 añade migraciones y 023 trae 0075/0076 (PG) y 0079/0080 (SQLite) aún sin aplicar en prod; encadenar sin merge crea riesgo de colisión de numeración y de despliegue | Depende de que Neo aplique 0075/0076 primero |
| **026 — Concurrencia de lectura (F3.1 sin throttle de sesión)** | Inventario + migración de lecturas puras a `runReadOnly` por módulos (pet, household, media, admin-lecturas); pruebas PG real de "escritura lenta no bloquea lectura" | **No** | Toca >20 casos de uso de dominios que 023/024 siguen modificando; conflictos de merge y revalidación de oracle |
| **027 — Bootstrap (F3.4) + paginación (F2.3)** | `GET /api/portal/bootstrap`, `listAllRecords` en 1 RTT, paginación admin | **No** (y coordinar con 024 [GH:#179] y AppShell) | Contrato nuevo `OpenAPI` firmado por Neo; paginación de Gestión de usuarios se absorbe en 024, aquí solo `signup-requests/accepted` y dashboard |
| **028 — Entrega post-respuesta (F3.3)** | Según decisión de Neo (ver §6, D1) | **No** | Terraform + ADR + posible outbox; medir primero con logs |
| **029 — Refactors (F2.4, F2.5, F2.6 resto)** | Transporte HTTP único, limiter único, modularización, retiro de módulos | **No**; después de 024 | Alto riesgo de conflictos con ramas de feature |
| **030 — Escalabilidad horizontal (F3.5)** | Redis, compresión, k6 | **No** | Dependencia externa y costo; solo cuando `max_instance_count > 2` sea decisión de negocio |
| **F3.2(b)** | Candado por agregado | **No, diferido sin fecha** | Ver §2: condicionado a mediciones post-026 y a ADR/firma de Neo |

Orden de dependencias: P0 -> 025 -> 026 -> 027; 028 en paralelo desde 025 (tras decisión D1); 029 después de 024; 030 al final. F3.1 throttle de sesión sale de 026 y va a una decisión propia (D3).

## 6. Decisiones que deben ir a Neo (numeradas, con recomendación)

1. **D1 — `cpu_idle` y entrega post-respuesta (F3.3).** Opciones: (A) Cloud Tasks + outbox, (B) `cpu_idle = false`, (D) híbrido outbox+barrido propio. **Recomendación:** antes de gastar, que Neo autorice a `/link` a **leer** logs de Cloud Run (solo lectura) por `abandonada por plazo` y `email_invitation_send_failed` de los últimos 30 días; si hay pérdida real, elegir **D** (outbox reutilizando el barrido de 016, sin servicio nuevo); si no hay evidencia, **dejar `cpu_idle = true`** y documentar la pérdida como riesgo aceptado. No recomiendo reutilizar la cola `argos-scene`.
2. **D2 — ¿Aprueba enmendar ADR-003-04 (candado global) para F3.2(b)?** **Recomendación: no ahora.** Aprobar F3.1 y F3.2(a) primero; reevaluar F3.2(b) con mediciones (p95 de escrituras concurrentes) y solo si el tráfico lo justifica (hoy ≤ 3 usuarios, max 2 instancias).
3. **D3 — Throttle de renovación de sesión (F3.1, INV-AUTH2-002).** Cambia la regla firmada de renovación (granularidad 60 s). **Recomendación:** aprobar, porque el cambio funcional es imperceptible (inactividad 30 min) y elimina la mayoría de escrituras por petición; requiere enmienda mínima a spec 002 y test de `INV-AUTH2-002` actualizado. Si Neo prefiere no tocar autenticación, F3.1 se hace igual sin el throttle (la ganancia en lecturas es independiente).
4. **D4 — Contratos nuevos/versión (F3.4 bootstrap, F2.3 paginación de dashboard y de `signup-requests/accepted`).** Requieren firma `APPROVED` de Neo sobre las nuevas versiones OpenAPI. **Recomendación:** firmar solo el bootstrap (alto impacto, bajo riesgo); la paginación del dashboard puede resolverse con `UNION ALL` interno sin cambiar contrato; la de admin se absorbe en 024 [GH:#179].
5. **D5 — Migraciones de F2.2 a producción.** **Recomendación:** que Neo aplique primero 0075/0076 (ya pendientes) y luego 0077; en PG usar `CREATE INDEX CONCURRENTLY` si el volumen crece (con tablas actuales pequeñas, `CREATE INDEX` normal basta).
6. **D6 — Retiro de módulos test-only (F2.6).** Decisión de producto de Neo sobre `AccordionBlock`, `AdminInfoTip`, `HomeSceneImage`, `absence-dispute-use-cases`. **Recomendación:** retirar `AccordionBlock` y `AdminInfoTip` si no hay plan de uso; **conservar** `absence-dispute` y `HomeSceneImage` hasta confirmar que no están en el roadmap (tienen REQ asociados).
7. **D7 — Redis/Memorystore para rate limit distribuido (F3.5).** Dependencia externa y costo recurrente. **Recomendación: no** mientras `max_instance_count = 2`; el límite efectivo hoy es `2 x umbral` en el peor caso, aceptable con tráfico actual. Reevaluar al subir a más réplicas.
8. **D8 — Numeración y apertura de features.** Autorizar a Morpheus a abrir 025..030 como el plan de §5 (o fusionar 025+026 en una sola feature). **Recomendación:** 025 y 026 separadas (riesgos distintos), 027 junto con el cierre de 024 para no duplicar `AppShell`.

## 7. Riesgos de la decisión cloud (`cpu_idle`) con evidencia de código

| Decisión | Riesgo | Evidencia |
|---|---|---|
| Mantener `cpu_idle = true` sin cambios | Pérdida silenciosa de correos y notificaciones con tráfico bajo (probable en producción real); la causa no deja traza distinguible de un envío exitoso | `server.ts:242-254` (race 2 s, solo `console.error` en timeout); `email-invitation-use-cases.ts:153-169` (catch -> log, sin reintento); `terraform/cloud_run.tf:53,65` (`min_instance_count = 0`, `cpu_idle = true`) |
| `cpu_idle = false` | Costo continuo mientras haya instancia; pierde cupo gratuito documentado; no cubre terminación de instancia; hay que romper el blindaje del test | `specs/003-cloud-gcp/plan.md:85,105`; `tests/unit/terraform-cloud-run.spec.ts:45-53`; REQ-CLD-002 |
| Cloud Tasks para correos | Token de invitación en el cuerpo de la tarea o persistido; atomicidad commit/encolado; cuota y costo; cola nueva (la de escena tiene `max_attempts = 1` y 1/s) | `terraform/cloud_tasks.tf:11-22`; el token se genera en la petición (`deliverAfterResponse(delivery.token)`); 023 cifrado con `ARGOS_INVITE_EMAIL_ENC_KEY` ya pendiente de crear |
| Esperar el correo en la ruta | Rompe uniformidad de latencia/anti-enumeración (`INV-020-005`) y aumenta p95 | `email-invitation-use-cases.ts:152` ("misma latencia exista o no la cuenta") |
| Outbox + barrido propio (recomendada) | Más código y migración (tabla); necesita lock del barrido (016 usa `lockTimeoutMs`) y retención del token cifrado; semántica "al menos una vez" (posible duplicado) | `postgres-unit-of-work.ts` (`lockTimeoutMs` REQ-EMI16-008); `notification-email-dispatch.ts:105` |

Pasos de verificación sin cambiar nada: (1) logs Cloud Run (solo lectura) de los 2 mensajes anteriores; (2) en staging con scale-to-zero, enviar N invitaciones espaciadas > 15 min y contar correos recibidos en Resend (`list-emails`) vs. 202 emitidos.

## 8. Qué NO se verificó

- No se midió `dist-server/` (no existe en disco) ni el número exacto de lecturas puras entre los 385 `runInTransaction`: el inventario es el primer entregable de 026.
- No se leyó la colección completa de tests que importan `validators.cjs` por ruta directa (grep a ejecutar al implementar 025).
- No se ejecutó ningún comando de nube; la evidencia de `cpu_idle` es de código y plan 003, no de logs de producción.

FROM: Architect
TO: Morpheus
STATUS: Validation Required
