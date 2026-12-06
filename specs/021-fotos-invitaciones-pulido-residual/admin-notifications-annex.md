# Anexo — Campana de `/admin` con estado «leído» persistente (Delta 021-quinquies) `[GH:#139]`

> **Estado: `DRAFT — pendiente de firma de Neo` (Nivel 2: tabla nueva).** Aditivo: no modifica contratos APPROVED/LOCKED ni migraciones desplegadas. Autor: `/architect`, 2026-12-04. Origen: directiva de Neo del 2026-12-04 (persistir en BD la campana de `/admin` dentro de 021).

## 1. En lenguaje llano
Hoy la campana de `/admin` (T3043, `NotificationBell.tsx`) calcula sus avisos al abrirse (solicitudes de registro pendientes y disputas abiertas) y recuerda lo «leído» solo en memoria: al recargar vuelve todo a «No leída». Este delta guarda en la base de datos **qué avisos ha leído cada administrador y cuándo**. Los avisos siguen saliendo de sus fuentes reales (solicitudes y disputas); no se duplican ni se copian.

## 2. Decisiones (técnicas del arquitecto; sin producto nuevo)
| Id | Decisión | Alternativa descartada |
|---|---|---|
| **DD-21-26** | **Persistir solo el estado de lectura**, por administrador, en una tabla nueva `admin_notification_reads`, y **mantener los eventos derivados** de sus fuentes (solicitudes y disputas). La clave del evento es `REGISTRATION:<id>` o `DISPUTE:<id>`. El «actor» es el `admin_id` de la sesión (quien marca como leído); los tiempos son `read_at` (cuándo se leyó) y `event_created_at` (cuándo nació el evento, para la retención). | **Tabla de eventos (`admin_notifications`) con productores**: obligaría a tocar los flujos APPROVED de registro y disputas (015/011), a un relleno inicial y a resolver desincronía con la fuente. Sobredimensionado para el alcance (anti-overengineering). Si Neo quiere historial de eventos resueltos, es un delta posterior aditivo sobre esta misma tabla. |
| **DD-21-27** | **Sin clave foránea sobre `admin_id`** (precedente INV-ADM9-002 y DD-21-18): el id del administrador puede venir de `admin_identities`, `admin_delegates` o `admin_credentials` (Bloque O); no existe una tabla única a la que apuntar. Tampoco hay FK al evento (la fuente vive en otras tablas y puede archivarse). | FK a una sola tabla de administradores (rompe con los delegados y las cuentas con contraseña). |
| **DD-21-28** | **Retención de 90 días** por `event_created_at` (purga por lotes con el planificador de purgas existente). Pasados 90 días el evento ya no se lista en la campana (ventana de la lista), así que su marca no hace falta. Máximos: 200 claves por `PUT`; el `GET` devuelve como mucho 500 claves. | Sin purga (crecimiento sin cota). |
| **DD-21-29** | **Degradación**: si la lectura/escritura del estado falla, la campana sigue mostrando los eventos y marca en memoria (comportamiento actual de T3043) con aviso `StatusBubble`; nunca se pierde un evento por fallar la persistencia (EDGE-021-033). No se usa `localStorage` ni cookies nuevas. | Bloquear la campana si falla la BD. |
| **DD-21-30** | **Preferencias**: los dos interruptores de notificación de `admin_profiles` (I-bis, DD-21-17: solicitudes pendientes y disputas abiertas) siguen siendo el único filtro de *qué eventos se listan*; esta tabla no guarda preferencias. Un evento filtrado por preferencia no se escribe como leído por defecto. | Duplicar preferencias en la tabla nueva. |

## 3. Reconciliación con lo ya diseñado
- **I-bis (T3130..T3149)**: `admin_profiles` (PG 0050 / SQLite 0054) guarda nombre y preferencias; esta tabla es independiente (otro ciclo de vida: alta masiva de filas, purga por lotes). No se tocan los contratos `admin-profile`; no hay dependencia de código, solo de **orden de migración**.
- **Bloque N (PG 0048 / SQLite 0052) y Bloque O (PG 0049 / SQLite 0053)**: reservadas. La numeración de este delta es la **siguiente libre: PostgreSQL `0051`, SQLite `0055`**. Verificado en disco (2026-12-04): SQLite llega a `0051_users_terms_acceptance.sql` y PostgreSQL a `0047_users_terms_acceptance.sql`; `0050` PG / `0054` SQLite **ya están reservados por I-bis (T3133)**, por eso este delta NO usa esos números. Si Neo descarta N u O, `/architect` renumera antes de T3157 (T3153 lo comprueba); la numeración sin huecos entre migraciones desplegadas es responsabilidad de T3157.
- **T3043/T3151/T3040**: la campana, el perfil de cabecera y el nombre real no cambian de aspecto; solo cambia de dónde sale lo «leído».
- **Sesión admin**: todas las rutas pasan por la puerta única de sesión de administración (`argos_admin_session`); con `argos_session` responden el 404 uniforme (INV-021-005, EDGE-021-030).

## 4. Modelo de datos (SQL propuesto)
Archivos: `0051_admin_notification_reads.sql` (PostgreSQL) y `0055_admin_notification_reads.sql` (SQLite). Solo `CREATE TABLE`/`CREATE INDEX`; **ningún `ALTER`, `UPDATE` ni `DROP`**, sin relleno de datos (fila ausente = no leído).

```sql
-- SQLite (STRICT). En PostgreSQL: TEXT -> text, fechas -> timestamptz.
CREATE TABLE admin_notification_reads (
  admin_id         TEXT NOT NULL CHECK (length(admin_id) = 36),        -- sujeto = sesión de administración (INV-021-014); sin FK (DD-21-27)
  event_key        TEXT NOT NULL CHECK (length(event_key) BETWEEN 3 AND 80),  -- 'REGISTRATION:<id>' | 'DISPUTE:<id>'; el dominio valida prefijo y forma (sin CHECK de catálogo)
  event_created_at TEXT NOT NULL,                                       -- ISO-8601 UTC del evento; base de la retención (DD-21-28)
  read_at          TEXT NOT NULL,                                       -- ISO-8601 UTC; cuándo lo leyó este administrador
  PRIMARY KEY (admin_id, event_key)
) STRICT, WITHOUT ROWID;
CREATE INDEX admin_notification_reads_event_created_at ON admin_notification_reads (event_created_at);
```
- `PUT` es idempotente: `INSERT ... ON CONFLICT (admin_id, event_key) DO NOTHING` (la primera lectura gana; `read_at` no se reescribe).
- Sin PII: la clave contiene solo ids opacos de solicitud/disputa; ni correo, ni nombre, ni IP, ni valores en la auditoría (solo conteo).
- Paridad SQLite/PostgreSQL: mismos nombres, CHECK e índice; el analizador de paridad existente la comprueba (T3156).

## 5. API (contrato `admin-notifications`, 0.1.0 DRAFT, a crear en T3155)
| Operación | Ruta | Notas |
|---|---|---|
| `getAdminNotificationReadState` | `GET /api/admin/notifications/read-state` | 200 `{ "readKeys": string[≤500] }` solo del `admin_id` de la sesión y dentro de la ventana de 90 días. |
| `markAdminNotificationsRead` | `PUT /api/admin/notifications/read` | Cuerpo `{ "events": [{ "key", "createdAt" }] }` (1..200, `additionalProperties: false`, sin `adminId`); `X-Argos-Request` y origen propio; 200 `{ "marked": n }` (idempotente; 0 si ya estaban). 422 `ERR-SCHEMA-VALIDATION-FAILED` con clave de forma inválida, duplicada o con prefijo desconocido. |
- Los tres roles (SUPER_ADMIN, OPERATOR, SUPPORT) leen y marcan **solo lo propio** (filas nuevas en `x-sdd-role-matrix`); no existe lectura del estado de otro administrador.
- Límite: el limitador por administrador de las rutas de admin ya existente; sin límite nuevo propio.
- Sin errores nuevos (se reutilizan el 404 uniforme, 403 de origen, 422 de esquema).

## 6. Invariantes, escenarios y criterios (alta en `spec.md`, historia `US-021-P`)
- **REQ-ADM21-015**: el estado «leído» de la campana de `/admin` persiste por administrador en BD y sobrevive a recarga, a otra sesión y a otro navegador del mismo administrador.
- **INV-021-014**: el sujeto es siempre el `admin_id` de la sesión; ninguna ruta, consulta ni cuerpo admite otro id; un administrador no lee ni escribe la lectura de otro.
- **EDGE-021-033**: fallo de persistencia ⇒ la campana conserva el comportamiento en memoria y avisa; el siguiente `PUT` reintenta (idempotente).
- **EDGE-021-034**: evento resuelto (solicitud aprobada/disputa cerrada) ⇒ deja de listarse; su marca queda hasta la purga de 90 días sin efecto visible.
- **EDGE-021-035**: «Marcar todo como leído» con más de 200 eventos ⇒ el cliente envía lotes de ≤ 200; un lote parcial fallido no revierte los anteriores.
- **NFR-021-010**: extensión acotada de NFR-021-006/008 solo para este delta: **1 contrato nuevo DRAFT** (`admin-notifications`: 1 OpenAPI + 1 esquema) y **1 migración aditiva por motor** (tabla única); sin cambios en contratos APPROVED/LOCKED.
- **SC-021-018**: marcar leídas, recargar y entrar desde otro navegador deja las mismas filas «leídas»; con dos administradores cada uno ve solo las suyas.

## 7. Plan de despliegue y reversa
Migración aditiva: copia previa de la base antes de aplicar en producción (política de `/rama`), sin relleno. Reversa: la tabla puede quedar sin uso (la campana vuelve a memoria al revertir el cliente) y se elimina en una migración posterior si se descarta; no se hace `DROP` en este delta.

## 8. Pregunta abierta para Neo (H-M021q-02) — NO resuelta por `/architect`
**TO: Neo (Andrés Vallejo — Level 2)**

**Contexto.** NFR-021-005 (spec) y AD-21-07 (plan, `LOCKED`) fijan «cero contratos nuevos» en 021, y la cabecera de `tasks.md` dice «Contratos: ninguno». Los deltas posteriores ya crearon contratos DRAFT (`terms-acceptance` NFR-021-006, `avatar-focus`, `admin-profile` NFR-021-008, `admin-credentials` NFR-021-009) y este delta añade `admin-notifications` (NFR-021-010, T3155) y enmienda 004/002 (T3169). El gate de `/mouse` marcó que ninguna regla enmienda formalmente NFR-021-005 / AD-21-07.

**Pregunta.** ¿Autorizas que NFR-021-005 y AD-21-07 se lean como «cero contratos nuevos **en el alcance original**; los deltas bis..quinquies añaden los contratos DRAFT listados, cada uno firmado por Neo en su tarea de gobierno (T3005, T3090, T3130, T3110, T3153, T3168)»?
1. **Sí, enmendar** NFR-021-005 y AD-21-07 con esa salvedad (Nivel 2: lo redacta `/architect` y lo firmas tú).
2. **No**: la campana persistida (y/o el delta 004/002) pasan a una feature 022 y se retiran de 021.
3. **Otra** redacción que indiques.

**Recomendación del arquitecto (no vinculante):** opción 1, porque las firmas por delta ya existen y evitan trabajo duplicado. Hasta tu respuesta, NFR-021-005 y el plan **no se tocan** y T3153/T3168 siguen sin firma.

## 8.1 Resolución de H-M021q-02 (Neo eligió la opción 1, 2026-12-05) y enmienda E-021-01 — `APROBADA por Neo el 2026-12-05`
**TO: Neo (Andrés Vallejo — Level 2)** · Autor: `/architect`, 2026-12-05. **Enmienda E-021-01 aprobada por Neo (Nivel 2) el 2026-12-05**; `spec.md` y `plan.md` ya reflejan el texto de reemplazo (sin cambio de estado de ningún documento). La firma de tareas de gobierno T3153 y T3168 sigue siendo de Neo y no se ha marcado.

**Enmienda E-021-01 — texto de reemplazo de NFR-021-005 (`spec.md`, línea «NFR-021-005»):**
> **NFR-021-005**: cero contratos formales nuevos **en el alcance original** (bloques A–F, D-E 5): sin JSON en `contracts/` para esos bloques; las actas son Markdown en `claude/`. **Salvedad (E-021-01, H-M021q-02 opción 1):** los contratos DRAFT de los deltas posteriores — `terms-acceptance` (NFR-021-006), `avatar-focus` (Bloque N), `admin-profile` (NFR-021-008), `admin-credentials` (NFR-021-009) y `admin-notifications` (NFR-021-010) — y el delta aditivo 004/002 de `assignments-read-annex.md` (T3169, MINOR de 004 a 3.6.0) **quedan fuera del conteo «cero contratos nuevos»**; cada uno nace en `DRAFT`, se firma por Neo en su tarea de gobierno (T3005, T3090, T3130, T3110, T3153, T3168) y no altera ningún contrato `APPROVED`/`LOCKED` salvo el delta de T3169. `specs/001..020/contracts/**` permanecen intocables fuera de T3169; `src/generated/**` solo lo escribe `compile-contracts.sh`.

**Enmienda E-021-01 — texto de reemplazo de AD-21-07 (`plan.md`, línea «AD-21-07»):**
> **AD-21-07 Cero contratos en el alcance original**: el acta de migración es Markdown; `verify-traceability --feature 021` opera sin `contracts/` en esos bloques (precedente 018). **Salvedad (E-021-01):** los contratos DRAFT de los deltas bis..quinquies no cuentan en «cero contratos nuevos». `compile-contracts.sh` gana la rama aditiva `--feature 021` (hecha por `/architect` el 2026-12-05 con mandato de Neo): fusiona los catálogos 004..020 + 021, compila los cuatro OpenAPI y esquemas vigentes a `src/generated/v43/` y se niega a escribir sobre `api`, `errors`, `machines`, `schemas`, `ops`, `catalogs` y `v31..v42`; las demás ramas del script no cambian de comportamiento. Sustituye en `tasks.md` las menciones «Contratos: ninguno» y «`compile-contracts.sh`, que 021 no ejecuta».

**Efecto en disco de la opción 1 (hecho; E-021-01 aprobada):** (a) `compile-contracts.sh --feature 021` operativo (verificado a un directorio de ensayo; `src/generated/**` sin tocar); (b) T3111 ejecutada como DRAFT: `contracts/openapi/admin-credentials.openapi.yaml`, `contracts/schemas/admin-credentials.schema.json`, `contracts/errors/admin-credentials.error-catalog.json` y `x-sdd-role-matrix` de 5 filas dentro del OpenAPI; (c) desbloqueados T3131 (reconciliación de 428 y correo en `admin-profile`), T3153/T3155 y T3168/T3169 ahora que E-021-01 está aprobada.

**Aprobación registrada:** aprobada por Neo el 2026-12-05 (orden directa transmitida por `/morpheus`); texto aplicado en `spec.md` NFR-021-005 y `plan.md` AD-21-07. Casilla formal `[x] Firmada` — Firmada por Neo el 2026-12-05 (orden directa de Neo, Nivel 2, registrada por `/architect`).
