# Implementation Plan: Centro de Notificaciones Tipi (Feature 016)

**Estado**: `APPROVED` (firmado por Neo, Nivel 2, 2026-11-30; enmienda Caso B y decisiones `Q16-01..Q16-16` aplicadas) · **Spec**: `spec.md` · **Rama**: `016-centro-notificaciones-tipi` (base `fe8f97c`, 015 cerrada en `main` por PR #124) · **Input**: `claude/inbox-feature-016.md` (`[GH:#87]`, `[GH:#95]`, `[GH:#96]`).
**Orden de bloques**: `A (#87) → B (#95) → C (#95) → D (#95) → E (#96) → F (#87) → G (#96)`. Neo resolvió `Q16-01..Q16-16` (Logos iter 38; valores en `spec.md`, «Decisiones firmadas por Neo 2026-11-30»); los SVG de F están confirmados (`Q16-03` = A) y T2270 solo espera su firma `[x]`. Los dictámenes de Fase 0 (`sati`, `trinity`, `rama`, `lock`, `mifune`, 2026-11-30) ya están en `.specify/memory/audits/` y esta enmienda los incorpora (registro en `spec.md`).

## Resumen técnico

Tres ítems, una capacidad: **un centro de notificaciones** con (1) una sección **Solicitudes** autónoma (solo cliente, reutiliza endpoints de 012/008), (2) un **modelo persistente** `notifications` con emisión **transaccional** desde los casos de uso existentes (con tres excepciones best-effort) y un barrido idempotente acotado dentro del mantenimiento, y (3) **preferencias** y **retención**. Arquitectura limpia vigente (`domain` puro → `application` casos de uso → `infrastructure` adaptadores/HTTP → `presentation` SPA); sin capas nuevas, sin dependencias npm nuevas (`NFR-016-003`), sin job nuevo.

## Verificación de la Constitución (`.specify/memory/constitution.md`)

| Principio | Cumplimiento |
|---|---|
| II Arquitectura en capas (`INV-ARCH-001..006`) | Catálogo, tabla de `params`, destino, claves de dedupe y reglas de preferencia/destinatarios en un único `src/domain/notifications/notification-policy.ts` (puro, sin `node:`); `NotificationRepositoryPort` en `application/ports`; SQL solo en infraestructura; constantes en `feature-016-limits.ts` |
| III IDs y trazabilidad | Prefijos propios `SOL16|NOT16|EMI16|PRE16|RET16`; `verify-traceability.sh --feature 016` (soporte ya presente en el script; evidencia de código pendiente hasta implementar) |
| IV TDD y compuerta por tarea | Pruebas rojas por bloque antes de implementar; `[LOCAL]` antes de toda compuerta; `test:gate` solo en T2288 |
| Contratos | Esquemas con `additionalProperties: false`; `x-sdd-metadata` y `x-sdd-error`; contratos incrementales (`0.1.1` DRAFT), **sin editar** 012 ni 015 |
| Dependencias (Nivel 2) | Ninguna nueva (`NFR-016-003`) |

## Decisiones de arquitectura (ADR)

- **ADR-016-01 — Una tabla, categorías por columna, texto en cliente, `params` por `type`.** `notifications` guarda `type`, `category`, `target_kind`, `target_ref`, `pet_id`, `household_id`, `source_id`, `params` (JSON acotado a `NOTIFICATION_PARAMS_MAX_BYTES`, **tabla cerrada por `type`**, `TEXT_POLICY` y rechazo de ≥ 7 dígitos), `dedupe_key`, `created_at`, `read_at`, `resolved_at` (fuente abierta, `Q16-05` = C) y `actor_user_id` (`ON DELETE SET NULL`, `Q16-16` = B). El **texto** lo compone la SPA con plantillas por `type`: no se persiste prosa. *Descartado*: guardar el mensaje ya redactado (fuga por texto libre); tabla por categoría.
- **ADR-016-02 — Emisión por helper en la misma transacción, sin bus de eventos; tres excepciones (ver ADR-016-12).** `emitNotifications(repositorios, evento)` se invoca desde los casos de uso que ya mutan. Atomicidad gratuita; un `params` inválido omite la fila sin abortar la mutación. *Descartado*: bus de eventos o cola; emitir tras el commit (salvo las tres excepciones).
- **ADR-016-03 — Destinatarios por reglas de acceso existentes y matriz tipo × rol.** El resolutor puro usa `canActOnPet`, permisos de cuidado y pertenencia al hogar, **dentro de la misma UoW**, siempre resta al autor y a cuentas no `ACTIVE`, deduplica por usuario y distingue *clase miembro* de *solicitud dirigida* (sin `pet_id`, sin `petName`).
- **ADR-016-04 — Idempotencia por `dedupe_key` opaca.** `UNIQUE (recipient_user_id, dedupe_key)` con `INSERT … ON CONFLICT DO NOTHING` y comprobación equivalente en memoria. Claves y ocurrencia definidas en `REQ-EMI16-011`: `<type>:<id de origen>`; `CARE_ROUTINE_OVERDUE:<rutina>:<due_at>`; vacunas **con la fecha de vencimiento**; `QR_SCANNED:<ficha interna>:<bucket fijo>` (nunca token ni hash); referencia opaca SHA-256 para enlaces.
- **ADR-016-05 — Resolución automática de pendientes por `source_id`.** `resolveBySource(source_id)` marca leídas las `ACTION_REQUIRED` de **esa** solicitud en la misma transacción (`REQ-EMI16-007`); queda prohibido resolver por ancla o `target_kind` (`L16-01`). Con `Q16-05` = C (firmada) `resolveBySource` fija `resolved_at` y `read_at`, y «pendiente» es `resolved_at IS NULL`.
- **ADR-016-06 — Preferencias en tabla propia; fila ausente = todo activo.** `notification_preferences (user_id PK, caregiver, activity, health_qr, updated_at)`; sin columna para `ACTION_REQUIRED`. El helper lee la preferencia **dentro de la UoW**. **Migraciones**: **una** por motor (`0047` / `0043`) con ambas tablas (`Q16-15` = A, firmada; no existen `0048` ni `0044`). Un único puerto de repositorio con los métodos de preferencias (P4).
- **ADR-016-07 — Barrido acotado en `runMaintenance`, sin job nuevo.** Pasos: `CARE_ROUTINE_OVERDUE`, `CARE_LINK_EXPIRING`, `VACCINE_DUE_SOON`, `DEWORMING_DUE_SOON`, reconciliación de `CHIP_CLAIM_RECEIVED` y la purga. **Una UoW por lote** (≤ 500), `lock_timeout` corto (el candado asesor global de PostgreSQL), presupuesto de tiempo por paso, **ventana de emisión** de 14 días (< retención mínima) para que purga y barrido no se realimenten, destinatarios con el acceso vigente al ejecutarse, el fallo de un lote no aborta el mantenimiento; los 5 conteos del contrato 003 no cambian. **Hallazgo y decisión**: el cron actual es diario (`0 6 * * *`) y la gracia de rutina es de minutos; `Q16-13` = B: cron `*/15 * * * *` del **mismo** job (cambio de Nivel 2: `/link` lo prepara en T2286 y Neo lo aplica en el cierre). *Descartado*: job nuevo (prohibido); *tombstone* por tabla (más estado que la ventana); emisión perezosa dentro de un `GET`.
- **ADR-016-08 — Destino enumerado con `target_ref` de formato fijo; la SPA compone la ruta.** `target_kind` ∈ catálogo cerrado; `target_ref` UUID v4 / ancla de catálogo / `null` según el kind; tabla cerrada `kind → ruta` con `encodeURIComponent`; ninguna URL en datos; destino neutro ante ref inválida. El destino se **revalida** en cada consulta con el predicado de acceso único (ADR-016-13).
- **ADR-016-09 — Bandeja por cursor (keyset) sin firma.** Orden `(created_at DESC, id DESC)`; cursor `base64url({createdAt, id})` con parseo estricto (≤ 200 caracteres), sin `recipient` ni `section` incrustados; filtro de sesión **siempre** en la consulta; `422 ERR-NOT16-INVALID-CURSOR` solo para mal formado (una clave efímera por proceso daría falsos `422` con 2 instancias). Dos secciones con `section=pending|recent`; resumen (`unread`, `pendingAction`) en una consulta con índice parcial y el mismo predicado de acceso que la lista. El resumen devuelve `unread`, `pendingAction` y `attention`; `/mifune` P8 (fundir `summary` en la lista) no aplica (`Q16-07` = A). Lista, resumen y lectura comparten además el predicado de vigencia de `Q16-01` = A.
- **ADR-016-10 — Icono con activos sin modificar, cargado con `<img>`.** Los dos SVG se copian tal cual a `public/brand/` tras verificar sus SHA-256; el estado lo decide el conteo del resumen; `<img alt="" aria-hidden="true" width="24" height="24">` dentro del botón (nombre accesible en el `<button>`), trazo negro/casi negro (`Q16-03` = A, firmado), etiqueta de respaldo «Avisos» ante `onError`; sin SVG inline (sin colisión de `id="llama"`). El componente del icono vive **dentro de `NotificationCenter.tsx`** (`/mifune` P9).
- **ADR-016-11 — Sondeo fijo opcional, nunca por foco.** `Q16-07` = A: temporizador de 60 s con jitter ±10 % mientras la app está montada; se detiene ante `401` y al cerrar sesión (`session.tsx`), respeta `Retry-After`; prohibidos `pageshow`/`visibilitychange`/`focus` (`INV-AUTH2-002`); el tick lee `document.hidden` y no sondea con la pestaña oculta (firmado); solo se aplica la respuesta de la última petición emitida.
- **ADR-016-12 — Excepciones best-effort a la atomicidad.** `QR_SCANNED`, `QR_AUTO_DEACTIVATED` y `CHIP_CLAIM_RECEIVED` se emiten **fuera de la ruta crítica** (después de la respuesta, UoW propia, fallo registrado sin identificadores): el endpoint público del QR no escribe por intento inválido ni por escaneo (coalescencia en memoria por ficha y bucket fijo; excepción documentada a `QR12-007 de 012`) y `createChipClaim` mantiene coste síncrono constante entre chip existente e inexistente (`CHP12-005 de 012`); la reconciliación del barrido cubre el aviso de reclamación perdido. Excepción documentada a `REQ-EMI16-006`.
- **ADR-016-13 — Acceso vigente por un único predicado y borrado transaccional.** `list`, `summary`, `markRead` y `markAllRead` comparten el predicado `JOIN`/`EXISTS` en la misma consulta (sin N+1); `markRead` es un único `UPDATE … WHERE … RETURNING` con `404` byte-idéntico; todo cambio de acceso borra los avisos asociados en la misma transacción (matriz de casos). Sin ETag/304; `no-store` también en `4xx`/`5xx`.
- **ADR-016-14 — Límites y tope de almacenamiento.** Limitador en memoria por instancia (hasta ×2 con `max_instance_count = 2`), orden `403 → 401 → 429 → 404 → 422`, cifras firmadas por Neo: 120/min lectura, 60/min mutación, 30/min de `404`; tope `NOTIFICATION_MAX_PER_RECIPIENT = 500`. Sin coalescencia con `count` (descartada: complejidad frente a la idempotencia por evento).

## Estructura de módulos (nuevos o tocados; `src/` solo lo toca `/keymaker`)

```text
src/domain/notifications/notification-policy.ts                                     # catálogo, tabla de params por type, destinatarios (matriz tipo x rol), dedupe, formato de target_ref (puros; recipients fundido, P10)
src/domain/platform/feature-016-limits.ts                                           # constantes
src/application/ports/notification.port.ts                                          # NotificationRepositoryPort único (incluye preferencias, P4)
src/application/use-cases/{notification-use-cases.ts, notification-emitter.ts, notification-sweep.ts}
src/application/use-cases/maintenance-use-cases.ts                                  # + purga y barrido (sin cambiar los 5 conteos)
src/infrastructure/persistence/{memory,sqlite,postgres}/*notification-repositor*.ts
src/infrastructure/persistence/sqlite/migrations/0047_notifications_016.sql         # crea notifications y notification_preferences (Q16-15 = A)
src/infrastructure/persistence/postgres/migrations/0043_notifications_016.sql       # crea notifications y notification_preferences (Q16-15 = A)
src/infrastructure/persistence/postgres/postgres-maintenance.ts                     # + paso de purga por lotes (ctid)
src/infrastructure/http/routes/notifications.routes.ts
src/presentation/web/{notifications-api.ts, notification-target.ts, pages/SolicitudesPage.tsx}
src/presentation/web/components/{NotificationCenter.tsx, NotificationPreferences.tsx, RequestCards*.tsx}   # el icono vive dentro de NotificationCenter (P9)
public/brand/{tipi-notif-sin-novedades.svg, tipi-notif-con-novedades.svg}          # copiados sin modificar tras verificar SHA-256 (Q16-03)
specs/016-centro-notificaciones-tipi/contracts/**                                   # DRAFT 0.1.1
scripts/{verify-traceability.sh, compile-contracts.sh}                              # solo T2201 (/keymaker), salida src/generated/v40
```
Sin `CHECK IN` del catálogo de `type` en SQL (P5): el catálogo vive solo en dominio. Migraciones y numeración: verificar en disco al escribir (`/rama`); hoy libres SQLite `0047` y PostgreSQL `0043` (una migración por motor; no se usan `0048`/`0044`).

## Bloques, dependencias y orden [GH:#87] [GH:#95] [GH:#96]

| Bloque | Issue | Depende de | Dictámenes previos (`Q16-14` = A: Fase 0 + verificación ligera) | Contrato |
|---|---|---|---|---|
| Fase 0 | `#87 #95 #96` | — | `/trinity` (T2202), `/rama` (T2203), `/lock` (T2204), `/mifune` (T2205): actas emitidas 2026-11-30; `/mouse` (T2206) | Neo firma (T2200) |
| A | `#87` | Fase 0 | `/sati` (T2210) | No |
| B | `#95` | Fase 0 | dictámenes de Fase 0 (T2202, T2203); sin acta propia | `notifications.openapi.yaml`, `notification.schema.json`, `STATE-NOTIF16-001` |
| C | `#95` | A, B | verificación ligera `/trinity` + `/lock` (T2230) | No |
| D | `#95` | C | verificación ligera `/trinity` + `/rama` (T2240) | No |
| E | `#96` | B, C | `/sati` (T2250) | `notification-preferences.schema.json` (mismo OpenAPI) |
| F | `#87` | A, B, E, T2270 (firma de Neo; SVG confirmados) | `/sati` (T2271) | No |
| G | `#96` | B | dictamen de Fase 0 (T2203); sin acta propia | No |
| Cierre | todos | todos | `/link` (T2286), `/mifune` + `/oracle` (T2287), `/oracle` suite (T2288) | Compila `v40` |

Los bloques C y D no dependen de la interfaz; A y G pueden avanzar en paralelo con C/D si `/morpheus` lo decide (sin compartir archivos).

## Verificación local primero (regla de Neo, vale para todas las tareas de implementación)

Cada bloque `[IMPL]` tiene una tarea `[LOCAL]` (T2214, T2225, T2235, T2244, T2255, T2276, T2283): `npx tsc --noEmit`, `vitest` por archivos del bloque y recorrido manual de `quickstart.md` a 320/1024/1280 px. **Ninguna** compuerta, e2e ni `/oracle` antes de que esa tarea esté en verde. Etapa 1 de `CLAUDE.md` §7 entre bloques; `npm run test:gate` solo en T2288.

## Sincronización con GitHub Projects

`/morpheus` ejecuta `node scripts/gh-project-sync.mjs sync --tasks specs/016-centro-notificaciones-tipi/tasks.md` al **iniciar** cada bloque, **tras cada `[x]`** que marque Neo y al **cerrar** cada bloque (tareas `[GOV]` de cierre). Etiquetas `[GH:#87]`, `[GH:#95]`, `[GH:#96]` en cada encabezado y cada tarea.

## Riesgos principales

| Riesgo | Mitigación |
|---|---|
| Fuga de privacidad por texto o `params` (microchip, teléfono, contraparte en disputas, escáner del QR) | Tabla de `params` por `type` que falla cerrado, `TEXT_POLICY`, rechazo de ≥ 7 dígitos, matriz tipo × rol, texto en cliente, pruebas `INV-NOT16-001` |
| Oráculo de existencia del microchip por temporización o amplificación de escritura por el QR público | `ADR-016-12` (emisión best-effort, coste síncrono constante, coalescencia en memoria) y prueba por espías |
| Aviso de rutina vencida tardío por el cron diario | `Q16-13` = B (cron `*/15`; cambio de Nivel 2 aplicado por Neo en el cierre) |
| Barrido o purga bloquean escrituras de usuarios (candado asesor global) | UoW por lote, `lock_timeout` corto, ventana de emisión, presupuesto por paso, `EDGE-016-032` |
| Re-emisión de avisos purgados | Ventana de 14 días < retención mínima y `due_at` como ocurrencia; prueba purga → barrido = 0 |
| Ruido (ráfagas, escaneos QR) y almacenamiento | `dedupe_key` por ocurrencia, bucket fijo de `QR_SCANNED`, tope de 500 por destinatario, preferencias por categoría |
| Aviso huérfano o a quien perdió acceso | Borrado transaccional por pérdida de acceso (matriz de casos), cascadas, predicado de acceso único en lista y resumen |
| Disparidad SQLite/PostgreSQL/memoria | Suite de paridad compartida (T2220, T2280) con los mismos `CHECK` en `0043` |
| Etiqueta del enlace temporal vs `N-1`/`D1` de 015 | `Q16-10` = B («Cuidador temporal», sin `care_link_id`) |
| Activos de icono sin confirmar (`tipi-notificacion-final.zip`, sin versionar) | `Q16-03` = A: confirmados por Neo; T2273 verifica los SHA-256 antes de copiar, no modifica los SVG y añade el zip a `.gitignore` |
| `AppShell` denso en 320 px (no hay menú colapsable) | `/sati` (T2210) decide quinto enlace en `flex-wrap`; panel definido a 320 px (T2271); objetivo táctil 48 px |
| Contrato 0.1.1 sin firmar | Todos los contratos de 016 siguen `DRAFT`; `APPROVED`/`LOCKED` solo por Neo (T2200) |
