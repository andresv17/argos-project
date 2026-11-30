# Acta de Decisiones Nivel 2 — Feature 015 (`Q15-01..Q15-14`)

- **Autoridad:** Neo (Sovereign Level 2 Authority / Project Lead)
- **Fecha:** 2026-11-29
- **Rama:** `015-invitaciones-cuidador-qr-admin`
- **Paquete aprobado:** `specs/015-invitaciones-cuidador-qr-admin/` (`spec.md`, `plan.md`, `tasks.md` en `APPROVED`; `contracts/` queda en `DRAFT` hasta dictámenes `T2002` `/trinity`, `T2003` `/rama` y `T2004` `/lock`).

## Resoluciones en bloque (todas las opciones recomendadas)

| ID | Issue | Decisión | Resumen aprobado |
|---|---|---|---|
| `Q15-01` | `#110` | **A** | El servidor decide: cookie 24 h + 30 min inactividad; cliente limpia y muestra aviso al primer `401` (sin sondeo ni foco; `INV-AUTH2-002` intacto). |
| `Q15-02` | `#97` | **A** | Lista corta de países (`+57` por defecto, `+52`, `+1`, `+34`, `+54`, `+56`, `+51`, `+593`) + opción «Otro». |
| `Q15-03` | `#88` | **A** | Mínimo 3 caracteres, máx 8 sugerencias, búsqueda por prefijo, solo cuentas `ACTIVE`, solo titulares, sin exponer estado de cuenta, límite 30/min existente. |
| `Q15-04` | `#88` | **A** | Invitaciones enviadas: pendientes + últimos 30 días de vencidas, canceladas y rechazadas. |
| `Q15-05` | `#90` | **A** | Tope de **3** enlaces temporales activos por mascota. |
| `Q15-06` | `#90` | **A** | Vigencia máxima **7 días** (opciones `24 h`, `48 h`, `72 h`, `7 días`). |
| `Q15-07` | `#90` | **A** | Alcance del enlace: **una mascota** (minimiza superficie pública y conserva contrato actual sin reabrir Architect). |
| `Q15-08` | `#90` | **A** | Operaciones permitidas: solo `DONE` y deshacer lo propio dentro de 10 min (sujeto a dictamen clínico `/maggie`). |
| `Q15-09` | `#91` | **A** | `ABSENCE_MIN_INACTIVE_DAYS`: mín `14`, máx `180`, defecto **`30`** días. |
| `Q15-10` | `#91` | **B** | Arbitraje con admin único: ventana de **5 días**, doble step-up, cancelable, paso automático a control dual estricto al existir `>= 2` admins con `person_id` distinto. |
| `Q15-11` | `#91` | **A** | `person_id`: lo escribe el `SUPER_ADMIN` raíz con botón «Generar». |
| `Q15-12` | `#111` | **A** | Umbral de conteo público: configurable en `/admin`, defecto `50`, mínimo editable `10`. |
| `Q15-13` | `#111` | **A** | Fuentes `?src=`: lista blanca editable en `/admin`, máx `20`, formato `^[a-z0-9_-]{1,24}$`, el resto se agrega en `OTRAS`. |
| `Q15-14` | `#111` | **A** | SemVer antes de Feature 019: `package.json` como fuente única, pre-1.0 con `0.<feature>.0` (`0.15.0`). |

## Firma
- `T2000` firmada `[x]` en `specs/015-invitaciones-cuidador-qr-admin/tasks.md`.
- `contracts/` se firmará a `APPROVED` tras recibir dictámenes `T2002` (`/trinity`), `T2003` (`/rama`) y `T2004` (`/lock`).


---

## Adenda Nivel 2 — Resoluciones de Dictámenes Fase 0 (`D1..D9`, 2026-11-29)

| ID | Origen | Decisión | Resolución |
|---|---|---|---|
| `D1` | `Q15-15`, A-2 `/rama` | **A** | Al purgar un enlace (30 d), sustituir `performed_by_label` por marcador genérico `"Cuidador temporal"`. |
| `D2` | `Q15-16`, A-3 `/rama` + `EDGE-055` `/lock` | **A + A** | Fila uniforme para todo `202` en lista saliente de invitaciones + tope diario por usuario e IP (~300/día) en autocompletado. |
| `D3` | `EDGE-022`, H-02 `/trinity` | **A** | Al salir o ser removido el creador, revocar sus enlaces temporales vigentes de inmediato. |
| `D4` | `EDGE-050` `/lock`, H-10 `/trinity` | **A** | Contar como admin activo solo a quien tenga sesión Google verificada; riesgo residual de `person_id` asignado por el raíz aceptado y documentado. |
| `D5` | H-05 `/trinity` | **A** | Token en fragmento `/c/#<token>` (no en ruta `/c/<token>`). |
| `D6` | `EDGE-044` `/lock` | **B** | **NO usar listener `pageshow`** (prohibido por `INV-AUTH2-002` en `session-client.spec.ts:79` y `ui-invitation-logs.security.spec.ts:49`); mitigar BFCache/«Atrás» con `Cache-Control: private, no-store`. |
| `D7` | `T2003` `/rama` | **B** | Mantener `T2003 [ ]` hasta que `/architect` aplique A-1..A-3 y `/rama` revalide en corto. |
| `D8` | `Q15-10` / `ENT-06` | **A** | Actualizar contrato a ventana de `120 h` (5 días). |
| `D9` | `T2001` / `/architect` Caso B | **A** | Autorizado `/architect` a mapear los 7 IDs huérfanos en `tasks.md`, resolver duplicado `InviteeSuggestion` con 004 y añadir `components.parameters.CsrfHeader` en OpenAPI 015. |


---

## Adenda Nivel 2 — Cierre de Fase 0 y Firma de Contratos (`N2..N7`, 2026-11-29)

| ID | Origen | Decisión | Resolución |
|---|---|---|---|
| `N2` | `T2003` `/rama` | **A** | `username_typed` en invitaciones sin resolver solo lo ve quien invita; los demás co-propietarios ven `"Invitación enviada por otro titular"`. |
| `N3` | A-1 `/rama` | **A** | Al borrar una cuenta, sus registros de cuidado quedan con la etiqueta `"Usuario eliminado"` (`CARE_AUTHOR_DELETED_LABEL`). |
| `N4` | D5 `/trinity` | **A** | Aceptadas las 3 rutas `POST` con token en el cuerpo (`/care-links/open`, `/care-links/log`, `/care-links/log/revert`); revalidación corta de `/trinity` solo sobre esas 3 rutas antes de `T2052`. |
| `N5` | Contratos 015 | **A** | Firmados los 11 contratos de `specs/015-invitaciones-cuidador-qr-admin/contracts/` a `APPROVED` y `T2001..T2005` a `[x]` (Fase 0 cerrada `6/79`). |
| `N6` | Residuales | **A** | Aceptados los 4 residuales documentados (`EDGE-043`, `EDGE-044` mitigado con `no-store`, `EDGE-053`, revocación al abrir disputa `CHIP_*` fuera de 015). |
| `N7` | Enmienda 012 | **A** | `/architect` verifica si 012 requiere enmienda MINOR para `"Otra persona del hogar"` / `EDGE-057` y la presenta antes de `T2050` si hace falta (sin bloquear Bloques A–D). |


---

## Adenda Nivel 2 — Resoluciones Bloque C (`#88`, `C1..C9`, 2026-11-29)

| ID | Origen | Decisión | Resolución |
|---|---|---|---|
| `C1` | T-C1 / A-3 | **A** | `SentInvitation.username` nullable + `ownerNotice` enumerado (sin texto UI en el dato); enmienda de contrato autorizada. |
| `C2` | T-C3 | **A** | Orden de comprobaciones: `403 CSRF → 401 → 404 → 429 → 422`. |
| `C3` | A-1 `/rama` | **A** | Retención uniforme de 30 días para filas reales y no resueltas en co-propiedad (misma clave de purga). |
| `C4` | A-2 / T-C2 | **A** | Ambos tipos de fila con `username` normalizado en minúsculas. |
| `C5` | M-1 `/rama` | **A** | **Aplicada en disco por Neo (Nivel 2):** recurso `google_logging_project_exclusion.co_owner_invitees_search_requests` añadido a `terraform/logging.tf`. |
| `C6` | M-3 `/rama` | **A** | Tope diario por IP solo como HMAC con clave, ámbito nuevo, retención 1–2 días. |
| `C7` | M-4 / M-5 | **A** | Documentar finalidad y tratamiento de terceros sin cuenta (Ley 1581/2012) y **excluir** `username_typed` de terceros de la exportación del invitador. |
| `C8` | D-1..D-3 `/sati` | **A** | 8 sugerencias en co-propiedad y 5 en Tipi (contrato 004); copy «Vencida»; texto único de 429 («Demasiadas búsquedas, prueba más tarde»). |
| `C9` | T2030/T2031 | **A** | Tras revalidación corta `PASS` de `/rama` (`A-1..A-3`, `M-1..M-3`), vía libre para encadenar `T2032..T2039`; Neo firma `[x]` y enmienda `APPROVED` al cierre de Bloque C. |


---

## Adenda Nivel 2 — Contratos 0.3.0 y Enmienda 012 Bloque C (`D1..D5`, 2026-11-29)

| ID | Origen | Decisión | Resolución |
|---|---|---|---|
| `D1` | Contratos 0.3.0 | **A** | Firmados a **`APPROVED`** `invitations-sent.schema.json` y `invitations.openapi.yaml` (v0.3.0, `oneOf` `username`/`ownerNotice`). |
| `D2` | `C10` / 012 | **A** | Aprobada enmienda MINOR de 012 (`pet-co-owner.schema.json` `0.1.0 → 0.2.0`): `OwnershipState.coOwners` solo filas `ACTIVE`/`PROMOTED` + entero `pendingInvitations`; la lista de invitaciones sale solo de `invitations.openapi.yaml`. |
| `D3` | M-4 Ley 1581 | **A** | Nota de diseño sobre personas sin cuenta validada tal cual (dictamen jurídico definitivo en `T1803`, no bloquea `T2035`). |
| `D4` | `EDGE-015-056` | **A** | Mantener `409 ERR-OWN12-ALREADY-OWNER` al invitar a quien ya es propietario y ajustar `EDGE-015-056` en `spec.md` de 015. |
| `D5` | `EDGE-015-058` | **A** | Confirmado que el `username` se libera al borrar la cuenta (prueba actual correcta). |


---

## Adenda Nivel 2 — Hallazgos Oracle Bloque C y Firma Enmienda 012 0.2.0 (`HC1..HC4`, 2026-11-29)

- **`H-C1 = A`:** Exclusión en autocompletado de co-propiedad solo para principal y co-propietarios `ACTIVE` (no filtra invitados pendientes de otro titular).
- **`H-C2 = A`:** «Invitaciones enviadas» del Tipi visible también para `ADMIN` (coherente con contrato `0.3.0` y `T2038`).
- **`H-C3 = A`:** `coOwners` filtrando solo `ACTIVE` aceptado (subconjunto seguro de `0.2.0`).
- **`H-C4 = A`:** No-atomicidad menor del tope `~300/día` en PostgreSQL y paridad PG en CI aceptados como residual declarado.
- **`FIRMA012 = A`:** `specs/012-multiduenio-microchip-cuidador/contracts/schemas/pet-co-owner.schema.json` (`0.2.0`) firmado a **`APPROVED`** en disco.


---

## Adenda Nivel 2 — Condiciones Clínicas `/maggie` Bloque E (`#90`, `MAG-E-01..09`, 2026-11-29)

- **`MAG-Q1 = A`:** Opt-in explícito por rutina para medicación en enlaces temporales (por defecto apagado).
- **`MAG-Q2 = A`:** Alergias críticas NO visibles por defecto en enlaces temporales.
- **`MAG_OK = A`:** Autorizado `/architect` a incorporar `MAG-E-01..09` a `spec.md` y `T2052..T2060` (junto con las 2 medias de `/trinity`: redactor de logs para el token en cuerpo y token solo en memoria de la SPA limpiando `#token` del hash).
- **`T2051` firmada `[x]`** (`/maggie` + `/link` `31e1af4` verificados).


---

## Adenda Nivel 2 — Aprobación Enmienda MINOR 0.4.0 Bloque E (`ENM-015-04`, 2026-11-29)

- **`ENM-015-04 = A` (APROBADA):** Autorizada la enmienda MINOR `0.4.0` (`care_link_routine_optins`, operaciones `listCareLinkRoutineOptIns` / `setCareLinkRoutineOptIn`, `RevertCareLinkEntryRequest.confirmNotGiven`, evento/motivo `PET_DECEASED` en `STATE-CARELINK15-001`; sin códigos de error nuevos ni cambios en 012/014).
- Corrección de estado HTTP (`409` en `ERR-CAR12-ROUTINE-STALE`, `80a7e46`) validada.
- `/architect` aplica `0.4.0` y `/keymaker` encadena `T2052..T2062`; Neo firma el estatus `APPROVED` de los archivos `0.4.0` y `[x]` de `T2050, T2052..T2062` al cierre del Bloque E.

## Adenda Bloque E — Diseño `/sati` (`D1..D6`), purga (`P1`) y `0.4.0` (`P2`) — 2026-11-29
- **D1 = A:** pantalla pública uniforme única («Este enlace ya no está activo», `INV-ENL15-001`, sin distinguir caducado/revocado/fallecido/inexistente).
- **D2 = A:** opt-in de medicación en fieldset único dentro de «Enlaces temporales» + insignia de solo lectura en la lista de rutinas.
- **D3 = A:** añadir `eligible: boolean` e `ineligibleReason` (enum nullable) a `CareLinkRoutineOptIn` en el contrato `0.4.0` (DRAFT) para mantener única fuente de verdad en servidor.
- **D4 = A:** revocar en 1 clic sin diálogo de confirmación (spec).
- **D5 = A:** rutinas `OVERDUE` que no son `MEDICATION` conservan botón «Marcar como hecha» con insignia «Atrasada» (`MAG-E-09` aplica solo a `MEDICATION`).
- **D6 = A:** avisos de privacidad en pantalla pública («No muestra alergias ni historial médico.» + nota de pie «Algunas rutinas pueden no aparecer…») y en diálogo del titular («díselas aparte», sin sugerir escribirlas en instrucciones públicas).
- **P1 (purga):** ratificados `CARE_LINK_PURGE_DAYS=30`, `CARE_LINK_AUDIT_RETENTION_DAYS=365`, lote `100`.
- **P2 (`0.4.0`):** `/architect` incorpora `D3 = A` a `0.4.0` (DRAFT); `/keymaker` autorizado a compilar `src/generated/v39` y completar `T2057..T2062`. Neo firma `0.4.0` a `APPROVED` + `[x]` del Bloque E al cierre del bloque.
- **Canal Logos / `stash@{0}`:** `logos.json` vivo en disco es la versión vigente (`max_iteraciones` ampliado a `200`); autorizado `git stash drop stash@{0}`. Prohibido `git stash -u` / `--include-untracked` en el repo.

## Adenda Cierre Bloque E (`#90`, `1551f47`) — 2026-11-29
- **Opción A (`test:gate` 9388 OK / 2 timing jitter ajenos a 015):** aceptados como residual de carga `t1238-portal-admin-009.security.spec.ts` y `t591-revalidacion.security.spec.ts` (verificados en disco **37/37 verdes** en aislamiento).
- **Contratos `0.4.0`:** `care-links.openapi.yaml`, `care-link.schema.json`, `care-link.machine.json` y `contracts/README.md` firmados a **`APPROVED`**.
- **Tareas firmadas `[x]`:** `T2050` y `T2052..T2062` (`52 [x] / 27 [ ]` en `tasks.md`).
- **Ratificaciones y residuales:** `P-1` ratificado (409 con etiqueta a sesión, anónimo a enlace), `B-5` aceptado («Revertido por otra persona»), `S-3 BAJA` aceptado (límites en memoria por instancia, seguimiento en fase B), `PostgreSQL T2055` aceptado como condición de fase B (paridad PG en CI antes de desplegar), `946d3ed` (`t1429`/`t1613`/`emergency-migration-012` → `0044_care_links`) aprobado, stashes de ramas 006 intactos.

## Adenda Bloque F (`#91` — Gobernanza `/admin`, dictámenes `T2070..T2072` y contratos `0.3.0`) — 2026-11-29
- **1. `N2-A` = A:** retención de auditoría del arbitraje solitario en **24 meses** (alineado con la purga vigente de auditoría; sin exención ad hoc).
- **2. `N2-B` = A:** conservar el motivo en auditoría tras borrado de cuenta del titular con advertencia en UI (sin Caso B sobre 012).
- **3. Defecto `care.absence_min_inactive_days` = A:** sembrar **`30`** días (fiel a `Q15-09`) y declararlo explícitamente en la migración/catálogo.
- **4. Contratos `admin-governance` `0.3.0`:** `admin-governance.openapi.yaml`, `admin-governance.schema.json` y `admin-solo-arbitration.machine.json` firmados a **`APPROVED`**.
- **5. Dudas `/sati` (`D1..D9`) = A en todas:** diseño condicionado a `/rama`; insignia por disputa sin lista nueva de decisiones; texto genérico «Requiere control dual»; rango `14–180` como ayuda previa; cuenta atrás estática sin `aria-live`; confirmación en línea al ejecutar y ninguna al cancelar; ningún desenlace preseleccionado; panel dentro del expediente sin sección nueva.
- **Tareas firmadas `[x]`:** `T2070`, `T2071`, `T2072` (`55 [x] / 24 [ ]` en `tasks.md`). `.git/index.lock` residual (0 bytes, sin procesos `git`) eliminado.

## Adenda Cierre Bloque F (`#91`, `a09b250` — legacy obsoletas, `INFO-3`, `S-3`) — 2026-11-29
- **A = A:** autorizada actualización mínima (sin relajar aserciones) de los 6 archivos legacy (`t1258`, `t1269` unit, `t1307` unit, `co-ownership-012` inyectando piso 14 en `T1625 H-09`, `t1525` y `t1846` con visto bueno previo de `/architect` o `/trinity` por las 7 operaciones nuevas) y revisión de los e2e hermanos `t1269` y `t1307`.
- **B = A (`INFO-3`):** `OPERATOR` conserva permiso de edición de `care.absence_min_inactive_days` (`REQ-ADM15-001` / `INV-ADM15-002`).
- **C = A (`S-3`):** residual multi-instancia (limitadores y grants en memoria) aceptado y diferido a `T2100`.
- Ratificados `04f5d09` (migraciones `0045`/`0041`) y las 4 decisiones de `T2077` (`TRI-F-05`, `instance '/governance'`, `ADMIN_SOLO_PEERS_STATE`, `MOOT 200`).
- **Opción (b) cierre Bloque F (`fd6ad0a`):** los 6 archivos legacy (`129/129`, incluyendo `t1846` `9/9` con `ROOT_ONLY`) y `20/21` e2e `t1269`/`t1307` en verde; la única prueba roja (`t1269 [NFR-009-001]` texto 200 % a 320 px, `scrollWidth 478 vs 320`) es defecto preexistente de `AdminPortal.tsx:162-166` (Feature 010, no causado por 015) y queda documentada como deuda **`DEUDA-010-ADMIN-HEADER-200PCT`** (para cierre/backlog fuera de Bloque F). **Firmadas `[x]` `T2073..T2082`** (`65 [x] / 14 [ ]` en `tasks.md`).

## Adenda Bloque G (`#111` — SemVer, métricas públicas y QRs promocionales, `/rama T2090` `VR-1..VR-5`) — 2026-11-29
- **VR-1 (paso de redondeo):** **paso `10`** (redondeo a la baja al múltiplo de 10; umbral comparado sobre el bruto `R-U1`; nunca altera visibilidad `R-U5`).
- **VR-2 (definición de dueño/mascotas):** dueño = usuario `ACTIVE`; mascotas de dueños `ACTIVE` cuentan (incluyendo fallecidas), sin desglose.
- **VR-3 (retención y rango):** `promo_visits` retenido **400 días** (`day < hoy_Bogota - 400`), y rango `from`/`to` en `/admin` acotado a **400 días** (`422` si excede).
- **VR-4 (`/admin`):** sin umbral en `/admin`, con copy de campaña genérica (prohibido usar nombres de personas como fuente).
- **VR-5 (`ALTA-01`):** aprobada exclusión en `terraform/logging.tf` para `/api/public/visits` y solicitudes de landing con `src=` (precedente `/co-owner-invitees`; precondición de activación en producción verificada en `T2100`, no bloquea merge); `fetch` de la landing con `referrerPolicy: 'no-referrer'`.
- **Medias `/rama`:** limitador por IP con **HMAC-SHA-256 de clave aleatoria efímera al arranque** (no derivada de `ARGOS_AUDIT_HMAC_SECRET`, sin loguear clave/hash/IP).
- **1. `D-G1` = SÍ:** claves de catálogo editables en `/admin` (`PUBLIC_STATS_THRESHOLD` y `PROMO_SOURCES`, siguiendo la convención de claves del catálogo) y `getAdminVisitsBySource` devuelve fuentes configuradas sin visitas con `total: 0`. Autorizada de antemano la actualización mínima de los oráculos de conteo de catálogo (`7 -> 9`) en `t1258`, `t1269` y `t1307` sin borrar ni relajar aserciones.
- **2. Contratos `public-metrics`:** `/architect` aplica `D-G1` + alinea `data-model.md`; `/keymaker` autorizado a compilar `src/generated/v39` y ejecutar `T2091..T2098` sin pausa intermedia (Neo firma el estatus `APPROVED` final junto con `T2091..T2098 [x]` al cierre del Bloque G).
- **3. Limitador por IP `POST /api/public/visits`:** ventana **24 h**, tope **600 POST/IP/día** (`429` con `Retry-After` sin sumar).
- **4. `D-G3` = SÍ:** bloque de métricas públicas solo en `/login`.
- **5. `D-G4`:** leyenda impresa aprobada: `«Escanéame para conocer Tipi»`.
- **Tarea firmada `[x]`:** `T2090` (`66 [x] / 13 [ ]`).

## Adenda Cierre Bloque G (`#111`, `T2091..T2098`) — 2026-11-29
- **1. `M-G1` (`t1269-editor-parametros.spec.ts:101`):** autorizada actualización de `1` a `3` textboxes (por las dos claves nuevas editables `public.stats_threshold` y `public.promo_sources`, sin relajar aserciones). Residuales `B-G1`, `B-G2` y `B-G5` (`DEUDA-010-ADMIN-HEADER-200PCT`) aceptados sin micro-rondas.
- **2. Leyenda impresa:** se mantiene **`«Escanéame para conocer Tipi»`** (`D-G4`).
- **3. Firmas soberanas:** `public-metrics.openapi.yaml` (`0.2.2`) y `public-metrics.schema.json` (`0.1.2`) firmados a **`APPROVED`**; `T2091..T2098` firmadas `[x]` en `tasks.md` (**`74 [x] / 5 [ ]`** — Bloques A–G 100 % cerrados; solo cierre final `T2100..T2104`).

## Adenda T2100 (`/link` — Despliegue y Operación) — 2026-11-29
- **(a) `terraform plan/apply` (`terraform/logging.tf`):** lo ejecuta Neo como precondición de activación en producción (archivo commiteado en la rama 015).
- **(b) Duplicados `lower(admin_identities.person_id)` antes de PG 0041:** verificación operativa a cargo de Neo antes del despliegue en producción.
- **(c) `max_instance_count`:** se mantiene en `2`; residual `S-3` aceptado (falla cerrada por instancia).
- **(d) `ARGOS_TRUST_PROXY_HOPS`:** confirmado `1` (sin Cloudflare delante por ahora).
- **(e) `ARGOS_SHARE_PETS_CREATE_ENABLED=true`:** confirmado intencional (cutover 012 en vivo).
- **(f) `git push` / PR / despliegue:** retenidos hasta cierre verde de `T2101` + `T2102` (los ejecuta/autoriza Neo en `T2103`).
- **Tarea firmada `[x]`:** `T2100` (`75 [x] / 4 [ ]`).

## Adenda Cierre T2102 (`947fad8` — Remediación `ALTA-1..4` y `MEDIA-2`) — 2026-11-29
- **MEDIA-2 (`ui-invitation-logs.security.spec.ts:64`):** autorizada inclusión de `App.tsx`, `promo-visit.ts` y `use-public-stats.ts` en la lista blanca de `fetch` tras revisión breve de `/trinity` (con aserciones específicas `credentials: 'omit'`, sin `notifyActivity`, sin cookies, `referrerPolicy: 'no-referrer'` en `promo-visit.ts`; sin relajar `INV-AUTH2-002`).
- **ALTA-1 y ALTA-2:** autorizada refactorización de entropía en `admin-governance-stepup-store.ts` y `src/domain/admin/person-id.ts` inyectando puerto (`SecureTokenPort`/`IdGeneratorPort`), eliminando `node:crypto` del dominio y `randomBytes` fuera de adaptadores (visto bueno `/architect` + `/trinity`, sin cambio de contratos).
- **ALTA-4 (`EDGE-015-060`):** autorizada prueba real de integración/API demostrando aprobación conjunta con `>=2` titulares `ACTIVE` sin crear fila en «Invitaciones enviadas».
- **ALTA-3 (`SDD_STRICT_EVIDENCE=1`):** autorizado etiquetado de evidencia (`@implements` en `src/` e IDs en `it`/`test` de `tests/`) hasta lograr `rc=0 CUMPLE`.
- **Revalidación corta (CLAUDE.md §7.3):** `SDD_STRICT_EVIDENCE=1 verify-traceability`, `tsc`, vitest dirigido, `verify-oracles`, `verify-ci-ready` (4/4) y cierre `/oracle` (sin repetir `npm run test:gate` completo). Confirmado `package.json#version = 0.15.0` intencional (`Q15-14`).
- **DECISIÓN 1 (`NFR-015-006` y `SC-015-053`) = A:** exclusión explícita y acotada a 015 en `scripts/verify-traceability.sh` con justificación escrita (son requisitos puramente de proceso/gobernanza, no código en `src/`; precedente `NO_OWN_CATALOG` de 013/014; evita `@implements` artificiales en `src/`).
- **DECISIÓN 2 (`EDGE-015-009`):** errata firmada y aplicada por Neo en `specs/015-invitaciones-cuidador-qr-admin/spec.md:97` (`250 ms` → `300 ms`, heredado de 008 `t1191`/`SC-008-054`).
- **Cierre Técnico Feature 015 (`c3282ad`):** `/oracle` `T2102` revalidación corta **`CUMPLE`** (`claude/oracle-015-T2102-revalidacion-2026-11-29.md`), `SDD_STRICT_EVIDENCE=1` **`218/218 CUMPLE`**, `verify-ci-ready.sh` **`LISTO PARA CI` (4/4)**. Firmadas `[x]` **`T2101` y `T2102`** (**`77 [x] / 2 [ ]`** en `tasks.md`; solo `T2103 [HUM]` PR y `T2104 [HUM]` cierre/despliegue pendientes de Neo).
