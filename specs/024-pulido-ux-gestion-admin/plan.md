# Implementation Plan: Pulido UX/UI y gestión de /admin (Feature 024)

**Estado**: `DRAFT` (Architect, 2026-12-14). Nada `APPROVED` ni `LOCKED` (potestad de Neo). Entrada: `spec.md` (REQ, INV, EDGE, SC, decisiones D24-01..16). Plantilla: `specs/023-invitaciones-carne-novedades-pulido/plan.md`.

## Resumen técnico
Feature de pulido y cierre de deuda sobre el stack vigente (Node 22, TypeScript, Hexagonal: `domain` → `application` → `infrastructure` y `presentation`; SQLite en local y PostgreSQL en producción con paridad). **Cero dependencias nuevas** (NFR-024-003): HKDF sale de `node:crypto`. Tres piezas nuevas de persistencia (`admin_quota_reset_log`, `users.last_active_at`, `usage_daily_counters`) y tres condicionales a decisiones de Neo (`email_blocklist`, `registration_tickets`, estado previo a la cola). Todo lo demás es presentación, copy o corrección.

## Constitution Check
| Principio | Cumplimiento |
|---|---|
| II. Capas puras y trazabilidad (INV-ARCH-001/002/006) | Reglas nuevas (costo, derivación de claves, guarda de último método de acceso) viven en `domain`/`application` como funciones puras; la UI solo las invoca. `@implements` por ID en `src/`, título de `it/test` en `tests/`. |
| III. IDs vigentes y retirados | Prefijos propios `CTA24|USR24|ACC24|CRD24|OAU24|PAR24|UXC24|UXS24|ABO24|NAV24|NOV24|CAR24|EST24|COS24|SEC24`, más `NFR/INV/EDGE/SC-024-NNN`; cargados en `verify-traceability.sh` por T3901. |
| IV. Compuerta por tarea | Un gate por bloque; `test:gate` una vez en T4205 (CLAUDE.md §7). |
| Tecnología y estructura (Nivel 2) | Sin cambios de stack ni de estructura de repositorio; el secreto nuevo `argos-master-key` y el despliegue (T4175) son Nivel 2 de Neo. |

## Topología y decisiones de arquitectura (ADR)

**ADR-024-01 — Paginación de `/admin → Gestión de usuarios` sin ruta nueva.** El contrato 0.1.3 ya pagina por cursor (`limit` 1..50, defecto 20). Se conserva el cursor (estable ante altas y bajas concurrentes) y el cliente mantiene una **pila de cursores** para Anterior/Siguiente. Alternativa descartada: `offset`/`page` (salta o repite filas con cambios concurrentes) y precarga de páginas (rompe «solo al cambiar de página»).

**ADR-024-02 — Historial de reinicios de cuota.** Tabla `admin_quota_reset_log` escrita en la **misma unidad de trabajo** que el reinicio (EDGE-024-003). Sin texto libre ni correos: solo referencias opacas, función, instante y valores. Lectura por `GET /admin/users/{userRef}/quota-resets` (D24-02 A). Alternativa descartada: registrar en la tabla de auditoría genérica (mezcla retenciones y no se consulta por usuario con índice).

**ADR-024-03 — `last_active_at`.** Columna en `users`, escrita como máximo una vez por hora por usuario mediante comparación en la propia sentencia (`UPDATE … WHERE last_active_at IS NULL OR last_active_at < :now - 1h`), disparada desde la validación de sesión, sin bloquear la petición. Solo se expone en el DTO de `/admin`. Una prueba estática impide el símbolo en superficies de usuario (INV-024-002).

**ADR-024-04 — Estadísticas.** Tabla `usage_daily_counters(day, metric, total)` con `UPSERT … total = total + 1`. Instrumentación vía puerto `UsageCounterPort` invocado **después** del éxito del caso de uso y envuelto en `try/catch` con tiempo límite: un fallo se pierde y se registra en métrica técnica, nunca falla la operación (EDGE-024-017). «Usuarios activos» se calcula una vez al día desde `last_active_at` por el barrido existente y se guarda solo como número. Alternativa descartada: eventos por persona (privacidad) y servicio externo (costo).

**ADR-024-05 — Costo mensual en el cliente.** `estimateMonthlyUserCost` es una función pura sobre los valores que `/admin → Parámetros` ya tiene (incluidos los borradores sin guardar); la vista previa no consulta al servidor. Aritmética de texto sin coma flotante (patrón de `scene-limits-view.ts`). Alternativa descartada: endpoint de cálculo (latencia en cada tecla y duplicación de reglas).

**ADR-024-06 — Credenciales de cuentas solo-Google (#180).** El restablecimiento reutiliza `password_resets` y el mismo limitador y 202 neutro: solo cambia la rama de `password-reset-use-cases.ts` para cuentas sin hash. «Crear contraseña» exige un grant de re-autenticación con Google de vida corta (patrón de `account-google-deletion-use-cases.ts`). «Desvincular Google» valida en `domain` la invariante INV-024-005 (hay contraseña local y correo local) y resuelve el correo de aviso antes de borrar la identidad. Dos plantillas nuevas en `email-transactional` 0.1.5.

**ADR-024-07 — «Cuenta en revisión» (D24-09).** Opción recomendada B: cookie `HttpOnly; SameSite=Strict` con un identificador de 256 bits; solo se guarda su SHA-256 y la vigencia es 14 días. `GET /auth/registration-status` responde únicamente al portador y con 404 indistinto en cualquier otro caso. Degrada a botón «Iniciar sesión» sin cookie (EDGE-024-010). Si Neo elige A, no hay migración ni ruta.

**ADR-024-08 — Callback de Google (D24-10).** Hipótesis a falsar en el spike T3992: el `meta refresh` existe porque una cadena de redirecciones iniciada en `accounts.google.com` no envía la cookie `SameSite=Strict` en la petición final. Se rebrandea a «Tipi» de inmediato (T3991) y la decisión A/B espera la evidencia.

**ADR-024-09 — Parámetros de correo editables (#188).** El catálogo ya declara `writable: true`; el defecto es de presentación (`ParametersPanel.tsx`, `others.map` solo renderiza `<Chips>`). Se reutiliza el editor de enteros/booleanos que ya sirve a los otros parámetros; sin contrato nuevo (`admin-parameters` 1.16.0 sin cambios). El resumen tras el enfriamiento (D24-12 A) usa el barrido de 016 y la reserva por clave de `notification_email_dispatch`.

**ADR-024-10 — Crema → Superdesign.** Un único componente o clase compartida (tokens de `/sati`) para campos y cajas de confirmación, y una prueba estática que falla si reaparece `bg-cream`/`bg-pastel-cream` en esos elementos. El fondo de página `clay` queda fuera.

**ADR-024-11 — Consolidación de secretos (D24-14 A).** `deriveSecret(master, purpose, version)` con HKDF-SHA256 (RFC 5869): `salt` fijo del servicio, `info = "argos/<purpose>/v<version>"`, longitud 32 bytes. Se derivan los secretos propios (HMAC y claves de cifrado); los emitidos por terceros se quedan en Secret Manager. La verificación prueba la clave nueva y luego `*_PREV` durante la ventana de vida de cada hash. Ver `research.md` §R-SEC24 para costos y riesgos.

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
Gobierno (T3900..T3908) → A → B → C → D → E → F → G → H → I → J → K → L → M → N → O → cierre. Revisores previos al código: `/mifune` (T3902) → `/lock` (T3903) → `/rama` (T3904) y `/trinity` (T3905) en paralelo → `/mouse` (T3906, una sola vez) → Neo (T3907). Bloques con espera de Neo: C (D24-08/09), E (D24-10), K (D24-11), L (imagen), O (D24-14).
