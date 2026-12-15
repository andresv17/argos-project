# Implementation Plan: Pulido UX/UI y gestión de /admin (Feature 024)

**Estado**: `DRAFT` (Architect, 2026-12-14). Nada `APPROVED` ni `LOCKED` (potestad de Neo). Entrada: `spec.md` (REQ, INV, EDGE, SC, decisiones D24-01..16). Plantilla: `specs/023-invitaciones-carne-novedades-pulido/plan.md`.

## Resumen técnico
Feature de pulido y cierre de deuda sobre el stack vigente (Node 22, TypeScript, Hexagonal: `domain` → `application` → `infrastructure` y `presentation`; SQLite en local y PostgreSQL en producción con paridad). **Cero dependencias nuevas** (NFR-024-003): HKDF sale de `node:crypto`. Tres piezas nuevas de persistencia (`admin_quota_reset_log`, `users.last_active_at`, `usage_daily_counters`), más `registration_tickets` y `registration_summary_state` (D24-09 = B y D24-12 = A decididas). Sin `email_blocklist` ni `PENDING_EMAIL` (D24-04 = A y D24-08 = A). Todo lo demás es presentación, copy o corrección.

## Constitution Check
| Principio | Cumplimiento |
|---|---|
| II. Capas puras y trazabilidad (INV-ARCH-001/002/006) | Reglas nuevas (costo, derivación de claves, guarda de último método de acceso) viven en `domain`/`application` como funciones puras; la UI solo las invoca. `@implements` por ID en `src/`, título de `it/test` en `tests/`. |
| III. IDs vigentes y retirados | Prefijos propios `CTA24|USR24|ACC24|CRD24|OAU24|PAR24|UXC24|UXS24|ABO24|NAV24|NOV24|CAR24|EST24|COS24|SEC24`, más `NFR/INV/EDGE/SC-024-NNN`; cargados en `verify-traceability.sh` por T3901. |
| IV. Compuerta por tarea | Un gate por bloque; `test:gate` una vez en T4205 (CLAUDE.md §7). |
| Tecnología y estructura (Nivel 2) | Sin cambios de stack ni de estructura de repositorio; el secreto nuevo `argos-master-key` y su creación en producción (T4175) son Nivel 2 de Neo (orden explícita). |

## Topología y decisiones de arquitectura (ADR)

**ADR-024-01 — Paginación de `/admin → Gestión de usuarios` sin ruta nueva.** El contrato 0.1.3 ya pagina por cursor (`limit` 1..50, defecto 20). Se conserva el cursor (estable ante altas y bajas concurrentes) y el cliente usa un **«Cargar más» acumulativo** (20 por pulsación; solo guarda el último cursor; sin pila de cursores ni Anterior/Siguiente) [ENMIENDA-NEO-2026-12-14]. Alternativa descartada: `offset`/`page` (salta o repite filas con cambios concurrentes), pila de cursores con Anterior/Siguiente (sustituida por decisión de Neo según el prototipo aprobado) y precarga de páginas (rompe «solo bajo demanda»).

**ADR-024-02 — Historial de reinicios de cuota.** Tabla `admin_quota_reset_log` escrita en la **misma unidad de trabajo** que el reinicio (EDGE-024-003). Sin texto libre ni correos: solo referencias opacas, función, instante y valores. Lectura por `GET /admin/users/{userRef}/quota-resets` (D24-02 A). Alternativa descartada: registrar en la tabla de auditoría genérica (mezcla retenciones y no se consulta por usuario con índice).

**ADR-024-03 — `last_active_at`.** Columna en `users`, escrita con una sentencia condicional atómica disparada desde la validación de sesión, sin bloquear la petición: `UPDATE users SET last_active_at = :now WHERE id = :id AND (last_active_at IS NULL OR last_active_at < :now - 1h OR día civil America/Bogota distinto)`. Conciliación de D24-16 [DECISION-NEO-2026-12-14]: como máximo **una escritura por hora UTC** por usuario, más una adicional al cambiar el día civil de Bogotá (a lo sumo una al día) para no perder la transición de día. Solo se expone en el DTO de `/admin` y solo a `SUPER_ADMIN` y `OPERATOR`. Una prueba estática impide el símbolo en superficies de usuario (INV-024-002).

**ADR-024-04 — Estadísticas.** Tabla `usage_daily_counters(day, metric, total)` (día civil `America/Bogota`) con `UPSERT … total = total + 1`. Instrumentación vía puerto `UsageCounterPort` invocado **después** del éxito del caso de uso y envuelto en `try/catch` con tiempo límite: un fallo se pierde y se registra en métrica técnica, nunca falla la operación (EDGE-024-017). «Usuarios activos» diario y mensual se **cuentan al escribir** `last_active_at`: la escritura condicional que cambia el día o el mes civil de Bogotá incrementa su contador (una persona cuenta una vez por día y por mes; sin recálculo en lote, que una columna sobrescrita no permite). MVP: los 8 contadores existentes más activos; escaneos de QR fuera (backlog). Alternativa descartada: eventos por persona (privacidad) y servicio externo (costo).

**ADR-024-05 — Costo mensual en el cliente.** `estimateMonthlyUserCost` es una función pura sobre los valores que `/admin → Parámetros` ya tiene (incluidos los borradores sin guardar); la vista previa no consulta al servidor. Aritmética de texto sin coma flotante (patrón de `scene-limits-view.ts`). Alternativa descartada: endpoint de cálculo (latencia en cada tecla y duplicación de reglas).

**ADR-024-06 — Credenciales de cuentas solo-Google (#180).** El restablecimiento reutiliza `password_resets` y el mismo limitador y 202 neutro: solo cambia la rama de `password-reset-use-cases.ts` para cuentas sin hash. «Crear contraseña» exige un grant de re-autenticación con Google de vida corta (patrón de `account-google-deletion-use-cases.ts`). «Desvincular Google» valida en `domain` la invariante INV-024-005 (hay contraseña local y correo local) y resuelve el correo de aviso antes de borrar la identidad. Dos plantillas nuevas en `email-transactional` 0.1.5.

**ADR-024-07 — «Cuenta en revisión» (D24-09 = B, decidida).** Cookie `HttpOnly; Secure; SameSite=Strict` con un identificador de 256 bits; solo se guarda su SHA-256 y la vigencia es 14 días. `GET /auth/registration-status` responde únicamente al portador y con 404 indistinto en cualquier otro caso; el ticket se consume al iniciar sesión (el `GET` no consume). Degrada a botón «Iniciar sesión» sin cookie (EDGE-024-010).

**ADR-024-08 — Callback de Google (D24-10 = B sujeto al spike).** Hipótesis a falsar en el spike T3992: el `meta refresh` existe porque una cadena de redirecciones iniciada en `accounts.google.com` no envía la cookie `SameSite=Strict` en la petición final. Se rebrandea a «Tipi» de inmediato (T3991); se implementa la pantalla Tipi (B) salvo que el spike demuestre que A conserva la sesión (T3993).

**ADR-024-09 — Parámetros de correo editables (#188).** El catálogo ya declara `writable: true`; el defecto es de presentación (`ParametersPanel.tsx`, `others.map` solo renderiza `<Chips>`). Se reutiliza el editor de enteros/booleanos que ya sirve a los otros parámetros; sin contrato nuevo (`admin-parameters` 1.16.0 sin cambios). El resumen tras el enfriamiento (D24-12 A) usa el barrido de 016 y la reserva real es un UPDATE condicional atómico sobre esa misma fila de estado (`registration_summary_state`): `UPDATE ... SET next_due_at=<siguiente> WHERE next_due_at=$1` con `$1` = el `next_due_at` leído; gana quien obtiene `rowCount`/`changes` = 1 y los demás no envían. No se reserva en `notification_email_dispatch`.

**ADR-024-10 — Crema → Superdesign.** Un único componente o clase compartida (tokens de `/sati`) para campos y cajas de confirmación, y una prueba estática que falla si reaparece `bg-cream`/`bg-pastel-cream` en esos elementos. El fondo de página `clay` queda fuera.

**ADR-024-11 — Consolidación de secretos (D24-14 = A, implementada en 024).** `deriveSecret(master, purpose, purposeVersion)` con HKDF-SHA256 (RFC 5869): `salt` fijo del servicio, `info = argos|v1|<propósito>|k<N>` con propósito de **enum cerrado** (`audit`, `share-ip`, `phone`, `scene-quota`, `invite`, `invite-email-enc`, `unsubscribe`, `suppression`, `registration-ticket` [ENMIENDA-TRINITY-HKDF-024: noveno propósito, no reutiliza `audit`]), longitud 32 bytes. La maestra son 32 bytes aleatorios decodificados (base64url); su versión va en el secreto y en `ARGOS_MASTER_KEY_VERSION`, no en `info`. **Falla cerrada** en producción (sin maestra válida no arranca y no cae a los secretos legados). Migración gradual con `*_PREV` y, en búsquedas por hash, doble cálculo `IN (h_nueva, h_prev)`; la clave vieja no se retira hasta la purga más larga (36 meses). Se derivan los secretos propios; los emitidos por terceros quedan en Secret Manager. Ver `research.md` §R-SEC24.

## Estructura de archivos (a crear o tocar por `/keymaker`; este paquete no toca `src/`)
- `src/domain/`: invariante de último método de acceso; `estimateMonthlyUserCost`; `deriveSecret`; reglas de retención.
- `src/application/`: casos de uso de restablecimiento solo-Google, creación de contraseña, desvinculación, registro de reinicios de cuota, lectura de historial, contadores, estado de registro.
- `src/infrastructure/`: migraciones PG y SQLite (ver `data-model.md`), repositorios PG, SQLite y memoria, rutas HTTP, plantillas de correo, callbacks de Google.
- `src/presentation/web/` y `src/presentation/admin/`: UI de los bloques A..N.
- `tests/`: suites dirigidas por bloque; sin tocar suites ajenas.

## Riesgos principales
| Riesgo | Mitigación |
|---|---|
| Tickets, bloqueos y estados nuevos revelan existencia de cuentas | INV-024-004; respuestas uniformes y 404 indistinto; `/trinity` T3905 y T3959. |
| `last_active_at` filtrado hacia el usuario | INV-024-002 con prueba estática (T3935) y dictamen de `/rama` (T3934). |
| Instrumentar estadísticas degrada flujos críticos | Best-effort con tiempo límite; pérdida aceptada (EDGE-024-017). |
| Consolidar secretos invalida hashes vivos | Transición con `*_PREV` (EDGE-024-018); Terraform solo con orden de Neo (T4175). |
| Paridad PG omitida en local | Se declara en el acta que PG sin `TEST_DATABASE_URL` no cuenta como verde local. |
| Dos instancias de Cloud Run | Reservas por clave en resúmenes y cálculo diario (EDGE-024-014); límites en memoria ×2 documentados (S-3). |

## Orden de ejecución y compuertas recomendadas
Gobierno (T3900..T3908) → A → B → C → D → E → F → G → H → I → J → K → L → M → N → O → cierre. Revisores previos al código: `/mifune` (T3902) → `/lock` (T3903) → `/rama` (T3904) y `/trinity` (T3905) en paralelo → `/mouse` (T3906, una sola vez) → Neo (T3907). Esperas de Neo que quedan: firma de contratos (B, C, D, M), confirmación del spike en E (T3993), validación visual de prototipos (incl. L) y la orden de crear `argos-master-key` (O, T4175).
