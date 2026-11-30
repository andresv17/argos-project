# Contratos de la Feature 015

**Estado**: `APPROVED` (todos los contratos de 015 firmados por Neo Nivel 2, 2026-11-29: base 0.2.0, enmienda Bloque C `0.3.0` + `012` `pet-co-owner.schema.json 0.2.0`, y enmienda Bloque E `0.4.0` con `D3 = A`). Contratos **incrementales**: no editan los de 001..014 (los de 012 y 014 quedan intactos). Compilan con `bash scripts/compile-contracts.sh --feature 015` (soporte en la tarea `T2001`) hacia `src/generated/` (nunca se edita a mano).

## Índice por bloque

| Bloque | Issue | Contrato | Archivo |
|---|---|---|---|
| A | `[GH:#110]` | **Sin cambio de contrato** (comportamiento del cliente: manejo global del `401` y arranque tripartito; `GET /auth/me` y la cookie de sesión no cambian; solo se exige `Cache-Control: private, no-store` en respuestas autenticadas, `INV-SES15-003`) | — |
| B | `[GH:#97]` | **Sin cambio de contrato** (el teléfono se compone en cliente; el endpoint de 012 y `ERR-QR12-PHONE-INVALID` no cambian) | — |
| C | `[GH:#88]` | OpenAPI + esquemas (incluye `cancelSentCoOwnerInvitation`; el esquema de sugerencias se llama `PetInviteeSuggestion` para no duplicar `InviteeSuggestion` de 004) | `openapi/invitations.openapi.yaml`, `schemas/invitations-sent.schema.json` |
| D | `[GH:#89]` | **Sin cambio de contrato** (presentación; reutiliza `nextCareOccurrence` y las constantes de 012) | — |
| E | `[GH:#90]` | OpenAPI, esquema, máquina de estados | `openapi/care-links.openapi.yaml`, `schemas/care-link.schema.json`, `state-machines/care-link.machine.json` (`STATE-CARELINK15-001`) |
| F | `[GH:#91]` | OpenAPI, esquema, máquina de estados | `openapi/admin-governance.openapi.yaml`, `schemas/admin-governance.schema.json`, `state-machines/admin-solo-arbitration.machine.json` (`STATE-ADMSOLO15-001`) |
| G | `[GH:#111]` | OpenAPI + esquema | `openapi/public-metrics.openapi.yaml`, `schemas/public-metrics.schema.json` |
| Todos | — | Catálogo de errores incremental | `errors/error-catalog.json` (7 códigos: `ERR-ENL15-*`, `ERR-ADM15-*`) |

## Reglas de forma (verificadas por `/oracle`)
- Todo `object` con `properties` declara `"additionalProperties": false`; cotas numéricas y de longitud explícitas; `x-sdd-metadata` en cada archivo.
- `application/problem+json` (RFC 9457) para todos los errores; códigos heredados sin redefinir (ver `inherited` del catálogo).
- Cabeceras: toda respuesta autenticada lleva `Cache-Control: private, no-store` (o `no-store`); **todas** las respuestas públicas del enlace (también 403, 404, 429 y 5xx) y el shell `/c/*` llevan `Cache-Control: no-store`, `X-Robots-Tag: noindex` y `Referrer-Policy: no-referrer` (`INV-ENL15-005`).
- Los cuatro OpenAPI declaran `components.parameters.CsrfHeader` (`X-Argos-Request`, `const: '1'`), el mismo patrón que 012 (`D9`).

## Decisiones de Neo incorporadas (2026-11-29)
`Q15-01..Q15-14` resueltas (todas A salvo `Q15-10` = B, ventana de **120 h**) y adenda `D1..D9` (`claude/decisiones-neo-015-2026-11-29.md`). Cifras vigentes en los esquemas: vigencias `24/48/72/168 h`, tope 3 enlaces, sugerencias `≤ 8` con tope diario 300 por usuario e IP, parámetro `[14, 180]` (defecto 30), umbral 50. Si Neo cambia alguna, el Architect enmienda el contrato (MINOR) **antes** de que el Keymaker lo consuma.

## Cambios de la enmienda Caso B (0.2.0)
- **Enlace temporal (`D3`, `D5`, `H-01`, `H-06`, `H-07`, `H-09`, `H-19`)**: el token va en el **fragmento** `/c/#<token>` y en el **cuerpo** de `POST /care-links/open`, `POST /care-links/log` y `POST /care-links/log/revert` (ya no en la ruta); todas las respuestas del espacio y el shell `/c/*` llevan las tres cabeceras; 404 uniforme ante cualquier fallo del token, `HEAD`, `OPTIONS` y rutas desconocidas; `loggedBy` genérico; revocación automática al salir/ser removido el creador; purga con marcador «Cuidador temporal» (`D1`).
- **Invitaciones (`D2`)**: fila uniforme para todo `202`, `cancelSentCoOwnerInvitation` y tope diario `INVITEE_SEARCH_DAILY_CAP = 300`.
- **Enmienda Caso B Bloque C (0.3.0, `DRAFT` hasta la firma de Neo; adenda `C1..C9`)**: `invitations-sent.schema.json` y `invitations.openapi.yaml` pasan de `APPROVED` a `DRAFT`: `SentInvitation.username` nullable + `ownerNotice` (`SENT_BY_OTHER_OWNER`, `C1`), orden `403 CSRF → 401 → 404 → 429 → 422` y sin `403` por potestad (`C2`), `username` en minúsculas (`C4`), `429` sin distinguir contador y 8/5 sugerencias (`C8`). Al firmarse, Neo vuelve ambos a `APPROVED`; el Keymaker no consume `0.3.0` antes (`T2033` depende de la firma).
- **Enmienda MINOR de 012 (`C10` = A / `D2` = A, `DRAFT` hasta la firma de Neo al cerrar el Bloque C)**: `specs/012-multiduenio-microchip-cuidador/contracts/schemas/pet-co-owner.schema.json` pasa de 0.1.0 `APPROVED` a **0.2.0 `DRAFT`** (`change_type: MINOR`, `supersedes: 0.1.0`): `OwnershipState.coOwners` contiene solo filas `ACTIVE`/`PROMOTED` (sin `username` ni `userId` de invitados pendientes) y se añade `OwnershipState.pendingInvitations` (entero 0..2, obligatorio). `co-ownership.openapi.yaml` de 012 no cambia (referencia el esquema). Las invitaciones salientes salen solo de `invitations.openapi.yaml`. Cambio de implementación para `T2033` (`co-ownership-use-cases.ts:335-362`, `coOwnerView` `:168-179`, `CoOwners.tsx`). Ningún otro cambio en 012; el `/keymaker` no consume 0.2.0 antes de la firma.
- **`EDGE-015-056` (`D4` = A)**: invitar a quien ya es propietario principal o co-propietario `ACTIVE` devuelve `409 ERR-OWN12-ALREADY-OWNER` (ya normado en 012, sin código nuevo) y no crea fila; es información de un titular sobre su propia mascota, no de un tercero.
- **Gobernanza (`D4`, `D8`, `H-03`, `H-04`, `H-08`, `H-12`, `H-19`, `M-5`)**: ventana 120 h; `createGovernanceStepUp` con acciones propias; `outcome` sellado; máscara solo si longitud ≥ 24; cancelar sin step-up; lecturas solo `SUPER_ADMIN` raíz.
- **`STATE-SES15-001` (ENT-04) — justificación de su ausencia**: el Bloque A es comportamiento del cliente sin transición de servidor ni contrato (la cookie, `GET /auth/me` y los códigos de error no cambian). Las transiciones de sesión se fijan como **modelo normativo del cliente** en `spec.md` (User Story 1: estados `LOADING/AUTHENTICATED/ANONYMOUS/UNVERIFIED`, `sessionGeneration`, `EDGE-015-042/043/044`, `INV-SES15-003`) y las prueba `T2011`; una máquina JSON adicional obligaría a `compile-contracts.sh`/`verify-traceability.sh` a compilar un contrato que ningún servidor consume. Si Neo prefiere el artefacto formal, se crea como MINOR sin cambiar el comportamiento.

## Riesgo residual aceptado por Neo (`D4`)
El `person_id` es autoafirmado por el `SUPER_ADMIN` raíz; el control dual no puede probar que dos administradores sean personas distintas. Mitigado (solo cuentan administradores con sesión Google verificada, auditoría reforzada) y aceptado.

## Extensiones sin edición de contratos firmados
- `care.absence_min_inactive_days` se añade al **catálogo cerrado** de parámetros de `/admin` (`admin-parameter-catalog.ts`, 009/011) y a `listAdminParameters`; la operación `updateAdminParameter` no se redefine.
- `care_log_entries` gana autoría por enlace (`data-model.md`); la lectura del historial de 012 (`listCareLog`) mostrará el nombre visible de la autoría por enlace sin cambiar su esquema público (el campo de autor ya es un nombre visible); si el esquema de 012 no admite el sufijo «(enlace temporal)», se registra como enmienda MINOR de 012 **a firmar por Neo** (Caso B, `T2054`).

## Riesgo de contrato abierto
`CareLinkOccurrence.loggedBy` (vista anónima) ya no entrega nombres de cuentas (`INV-ENL15-009`); el historial con sesión de 012 mantiene el nombre visible con el sufijo «(enlace temporal)» para la autoría por enlace. `/trinity` validó en `T2002` que no se filtre `username`, correo ni id.

## Enmienda MINOR 0.4.0 `DRAFT` del Bloque E — APLICADA (opt-in de medicación; `ENM-015-04 = A`, Neo Nivel 2, 2026-11-29; **estatus `APPROVED` lo firma Neo al cierre del Bloque E**)

**Aplicada** a los tres archivos (`change_type: MINOR`, `supersedes: 0.2.0`, `status: DRAFT`, versión `0.4.0`; la `0.3.0` corresponde a las invitaciones del Bloque C). `error-catalog.json` **no cambia** (sin códigos nuevos; `ERR-CAR12-ROUTINE-STALE` se mantiene en `409`). No se tocan 012 ni 014 ni `src/generated/` (lo compila `/keymaker`, autorizado por Neo a consumir 0.4.0). El opt-in por rutina (`MAG-E-01`, `Q15-15` = A) se guarda en 015 (`care_link_routine_optins`, `data-model.md`) para no tocar 012.

1. `care-links.openapi.yaml`: operaciones de titular (sesión, `X-Argos-Request` en la escritura, solo titulares) `listCareLinkRoutineOptIns` (`GET /pets/{petId}/care-links/routine-optins`) y `setCareLinkRoutineOptIn` (`PUT /pets/{petId}/care-links/routine-optins/{routineId}` con `{ "enabled": boolean }`; solo rutinas `MEDICATION` activas; clase distinta = `422 ERR-SCHEMA-VALIDATION-FAILED`; rutina ajena = `404 ERR-PET-NOT-FOUND`); parámetro `RoutineId`; descripción de `revertCareLinkEntry` con la regla de `confirmNotGiven`.
2. `care-link.schema.json`: `CareLinkRoutineOptIn { routineId, enabled, enabledAt|null, eligible, ineligibleReason|null }` (**D3 = A**, Neo 2026-11-29: elegibilidad calculada en servidor como única fuente de verdad; enum `ineligibleReason` = nombres reales del dominio `care-link-medication.ts`: `NOT_OPTED_IN` (opt-in apagado), `RECENT_VERSION` (cambio de menos de 14 días), `FUTURE_EFFECTIVE` (empieza más adelante), `DOSE_ABOVE_THRESHOLD` (umbral de dosis de 012), `EXPIRED` (ya terminó); `null` si `eligible = true`), `CareLinkRoutineOptInList` y `SetCareLinkRoutineOptInRequest { enabled }` (objetos cerrados); `RevertCareLinkEntryRequest` gana `confirmNotGiven` (boolean, **opcional en el esquema, obligatorio `true` en dominio cuando la rutina es `MEDICATION`**, de lo contrario `422 ERR-SCHEMA-VALIDATION-FAILED`) (`MAG-E-03`). `CareLinkOccurrence` no cambia (el `OVERDUE` de `MEDICATION` se deriva de `status` y `class`, `MAG-E-09`).
3. `care-link.machine.json` (`STATE-CARELINK15-001`): motivo `PET_DECEASED` en `revokeReasons` y evento `PET_DECEASED` `ACTIVE -> REVOKED` (`MAG-E-08`); `PET_DELETED` sigue `ACTIVE -> PURGED`.
4. `error-catalog.json`: **sin código nuevo** (se reutilizan `ERR-CAR12-OUT-OF-WINDOW` para `late = 1` y `ERR-CAR12-ROUTINE-STALE` para rutina no habilitada).

Compilación: `bash scripts/compile-contracts.sh --feature 015` (a cargo de `/keymaker`, hacia `src/generated/v39`). Al firmar el cierre, Neo marca los tres archivos 0.4.0 `APPROVED`.

## Enmienda MINOR 0.3.0 `DRAFT` del Bloque F (gobernanza) — APLICADA (Architect 2026-11-29, Caso B; **estatus `APPROVED` lo firma Neo**)

`admin-governance.openapi.yaml`, `schemas/admin-governance.schema.json` y `state-machines/admin-solo-arbitration.machine.json` pasan de `0.2.0` `APPROVED` a `0.3.0` `DRAFT` (`change_type: MINOR`, `supersedes: 0.2.0`). `error-catalog.json` **no cambia** (sin códigos nuevos). Origen: actas `/trinity` (`M-1..M-4`), `/rama` (`RD-02/03/05/06/07/10/11/18`) y `/sati` (`H-F2`).
1. **`M-1`/`RD-02`**: `setAdministratorPersonId` responde `AdministratorPersonAssignment` (`AdministratorPersonView` + `personId`): el valor completo viaja **una sola vez**, solo al raíz; `listAdministratorPersons` y toda lectura posterior van enmascaradas; **no existe** operación de lectura del valor completo.
2. **`M-2`**: el `429` va **antes** de la reverificación en `createGovernanceStepUp` y de consumir el grant en `setAdministratorPersonId`, y cuenta intentos fallidos (solo tras CSRF, sesión y rol).
3. **`M-3`**: «parte del conflicto» = solicitante, target y todos los titulares vigentes, por `users.id` y `person_id` canónico, falla cerrada, revalidada al ejecutar (`409 ERR-ADM15-SOLO-NOT-AVAILABLE` sin efecto parcial).
4. **`M-4`/`RD-18`**: forma canónica en minúsculas; índice `UNIQUE` parcial sobre `lower(person_id)` en SQLite `0045` y PostgreSQL `0041` (ver `data-model.md`).
5. **`RD-06`/`RD-07`/`RD-10`**: motivos fuera de logs, notificaciones y exportación; motivo obligatorio al bajar el parámetro; cancelar y `SUPERSEDED_BY_DUAL` no fijan `resolved_at`.
6. **PENDIENTE DE NEO (sin decidir aquí)**: `N2-A` (retención de la auditoría solitaria), `N2-B` (motivo tras borrar cuenta), confirmación de sembrar el defecto `30` sobre el `14` vigente (`H-F2`/`D4` de `/sati`) y `D1..D9` de UI de `/sati`. El Keymaker no consume `0.3.0` antes de la firma de Neo.

## Enmienda PATCH del Bloque G (`public-metrics.openapi.yaml 0.2.1`, `public-metrics.schema.json 0.1.1`) `DRAFT` — APLICADA (Architect 2026-11-29, Caso B; **estatus `APPROVED` lo firma Neo**)

Solo texto, sin cambiar la forma de ninguna operación ni esquema (`change_type: PATCH`, `supersedes` 0.2.0 / 0.1.0). Origen: adenda `VR-1..VR-5` de Neo y actas `/rama` y `/sati` del Bloque G.
1. `getPublicStats`: paso de redondeo **10** a la baja, umbral sobre el bruto, el redondeo nunca anula un valor válido (`VR-1`); dueño = `ACTIVE`, mascotas de dueños `ACTIVE` incluidas fallecidas, sin desglose (`VR-2`).
2. `getAdminVisitsBySource`: sin umbral; rango `from`/`to` máximo 400 días (`422`); retención de `promo_visits` 400 días (`VR-3`, `VR-4`).
3. `recordPromoVisit`: limitador con HMAC-SHA-256 de clave efímera aleatoria (no derivada de `ARGOS_AUDIT_HMAC_SECRET`; sin loguear clave, hash ni IP).
4. **`D-G1` resuelta (Neo = SÍ), ver la enmienda 0.2.2 / 0.1.2 más abajo.** `error-catalog.json` no cambia. `src/generated/` no se toca; el Keymaker compila `v39` con 0.2.2/0.1.2 (autorizado por Neo) y consume el `DRAFT`.

## Enmienda PATCH `D-G1` del Bloque G (`public-metrics.openapi.yaml 0.2.2`, `public-metrics.schema.json 0.1.2`) `DRAFT` — APLICADA (Architect 2026-11-29; `D-G1` = SÍ de Neo; **estatus `APPROVED` lo firma Neo al cierre del Bloque G**)

Supera 0.2.1 / 0.1.1. `change_type: PATCH`: **ninguna operación ni esquema de respuesta cambia de forma**; sin códigos de error nuevos (`error-catalog.json` intacto: un valor inválido de las claves nuevas es el `422 ERR-SCHEMA-VALIDATION-FAILED` ya vigente de `updateAdminParameter`).
1. **Claves de catálogo (no son operaciones nuevas)**: `public.stats_threshold` (`INTEGER`, defecto 50, `10..10000`) y `public.promo_sources` (`STRING`, lista `a,b,c` en minúsculas sin espacios, 1..20 fuentes distintas, cada una `^[a-z0-9_-]{1,24}$`, `otras` reservada, defecto `instagram,facebook,whatsapp,folleto,veterinaria`) se agregan al **catálogo cerrado** de `/admin` y a `listAdminParameters` (misma extensión «sin edición de contratos firmados» que `care.absence_min_inactive_days`; `updateAdminParameter` de 009/011 REFERENCIADA, no redefinida; **ninguna ruta nueva en `/api/admin/*` por esta decisión**). Catálogo: 7 → **9** claves. Cuerpo de edición: `{ "value": "<texto>" }` (forma de 009, no la forma entera de `care.absence_min_inactive_days`). Acceso: el del catálogo (`SUPER_ADMIN` y `OPERATOR` editan; `SUPPORT` `403`).
2. `getAdminVisitsBySource`: una fila por cada fuente configurada, también con `total: 0`, en el orden de la lista; luego fuentes históricas retiradas con visitas; `OTRAS` solo si tiene visitas.
3. `recordPromoVisit`: ventana 24 h, tope 600 `POST` por IP y día, `429` con `Retry-After` sin sumar.
4. `public-metrics.schema.json`: `$defs` aditivos `PromoSourcesParameterValue` y `StatsThresholdParameterValue` (formato normativo del texto de las claves); ningún `$ref` existente cambia. `x-sdd-status` del openapi corregido a `DRAFT` (decía `APPROVED` por arrastre).
5. **Operaciones nuevas de `/api/admin/*` del Bloque G** (ya declaradas desde 0.1.0, aún sin registro): `GET /api/admin/promo/visits` y `POST /api/admin/promo/qr` (clase `ALL_ROLES`). El registro de rutas y los oráculos `t1525`/`t1846` deben contarlas al implementarse `T2094` (ver acta `claude/architect-015-blocG-D-G1-2026-11-29.md`).
