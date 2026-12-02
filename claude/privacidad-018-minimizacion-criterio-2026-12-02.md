# /rama · Feature 018 · T2548 · Criterio de minimización de campos de respuesta de la API

- Fecha: 2026-12-02 · Rama: `018-seguridad-2-0` · Tarea: T2548 (`[GH:#30]`, REQ-SEC18-005, criterio B5 de minimización), agentes `/rama` + `/keymaker`.
- Naturaleza: criterio verificable para `/keymaker`. Sin cambios en `src/`, `tests/`, `terraform/`, `.github/`, `tasks.md` ni specs. Sin `[x]`, sin commit, sin push.
- Base: inventario `claude/privacidad-018-inventario-2026-12-02.md` (§2 y §5, H-INV-01..09).

## 1. Regla general (lo que se mide)

Un campo de respuesta es **candidato a eliminar o restringir** cuando cumple al menos una de estas condiciones:

- **R1 · Sin consumidor**: ningún archivo de `src/presentation/web/` lee ese campo (comprobación por búsqueda del nombre de la propiedad, sin contar tests).
- **R2 · Fuera de rol**: es dato personal o clínico (salud, teléfono, correo, identificador interno de otra persona) y el rol que lo recibe no tiene el permiso de lectura correspondiente en `src/domain/access/rbac.ts`.
- **R3 · Duplicado**: el mismo dato viaja en otro campo de la misma respuesta.
- **R4 · Identificador interno sin acción**: un id interno (UUID de usuario, de membresía, de co-propietario) viaja pero el cliente no lo usa para ninguna acción ni comparación.

Un campo **no** es candidato si tiene consumidor real y está justificado por la finalidad de la pantalla. La lista de §4 recoge los que sí cumplen una regla, y §5 los que se revisaron y se mantienen para evitar falsos positivos.

## 2. Prueba que lo verifica (para `/keymaker`)

Tres pruebas, en este orden:

1. **Prueba de conjunto de claves por endpoint y rol** (`vitest`, nuevo `tests/security/rama-018-t2548-minimizacion.security.spec.ts` o el que decida `/keymaker`): para cada endpoint de §4, con sesiones de OWNER, CAREGIVER, READER y sin rol, el JSON de respuesta debe tener exactamente el conjunto de claves permitido por la columna «Permitido». Un campo prohibido presente o un campo sin consumidor falla la prueba.
2. **Prueba de consumidor** (`vitest` o script `node`): para cada campo marcado «R1» en §4, buscar en `src/presentation/web/**/*.{ts,tsx}` (excluidos `*.spec.*`) la propiedad. Si aparece, el campo se retira de §4 antes de tocarlo; si no aparece, la prueba 1 lo verifica como ausente.
3. **Prueba negativa de presencia por rol** para MIN-01 (alergias): READER recibe `criticalAllergies` = `[]`; OWNER, ADMIN y CAREGIVER reciben la lista. Criterio idéntico al de `care-routine-use-cases.ts:198` (`criticalAllergies: null`).

Las pruebas se ejecutan en el gate de etapa 1 del bloque (`tsc`, `vitest` dirigido, `verify-oracles.sh`, `verify-traceability.sh --feature 018`), no en la suite completa (CLAUDE.md §7).

## 3. Mapa de roles y lectura (base para R2)

Fuente: `src/domain/access/rbac.ts`.

| Permiso | Roles que lo tienen | Línea |
|---|---|---|
| `READ_ALERTS` | OWNER, ADMIN, CAREGIVER | `rbac.ts:43` |
| `READ_MEDIA` | OWNER, ADMIN, CAREGIVER, READER | `rbac.ts:59` |
| Lectura de la mascota (`requireReadablePet`) | Cualquier rol efectivo no nulo, incluido READER | `use-case-support.ts:417-423` |

Consecuencia: READER puede leer la ficha de la mascota pero **no** tiene `READ_ALERTS`. Cualquier dato clínico que la ficha entregue a READER sin filtro es R2.

## 4. Candidatos (campo, endpoint, regla, criterio)

Severidad propuesta: ALTA / MEDIA / BAJA. «Acción» indica qué hace `/keymaker`.

| ID | Endpoint | Campo (ruta:línea) | Regla | Sev. | Acción propuesta | Permitido tras remediar | Prueba |
|---|---|---|---|---|---|---|---|
| **MIN-01** | `GET /api/pets/{petId}/dashboard` (`routes/pets.routes.ts:51`) | `profile.criticalAllergies` (`pet-use-cases.ts:241, 246`) | R2 | **ALTA** (H-INV-01) | Devolver `[]` (resolución Neo iter 133; esquema APPROVED array 0..5) si el rol no tiene `READ_ALERTS`. Mismo patrón que `care-routine-use-cases.ts:198` | OWNER/ADMIN/CAREGIVER: lista. READER: `[]` | Prueba 3 de §2 |
| **MIN-02** | `GET /api/pets/{petId}/dashboard` y `GET /api/pets` (listado de tarjetas, `routes/pets.routes.ts:35`) | `profile.ownerUserId` (`use-case-support.ts:495`, `pet-use-cases.ts:246`) | R3 (duplica `owner.userId`, `household-policies.ts:426`) y R4 | MEDIA | Quitar `ownerUserId` de `profile` si ningún consumidor lo lee; el cliente usa `owner.userId` | `owner.userId` solamente | Prueba 1 (ausencia) + prueba 2 |
| **MIN-03** | `GET /api/pets/{petId}/dashboard` | `profile.biography` a READER (`pet-use-cases.ts:246`) | R2 parcial (texto libre que puede contener datos del titular) | BAJA | Confirmar con Neo si READER debe leer la biografía. Si no, `null` para READER (D-A) | Según D-A | Prueba 1 por rol |
| **MIN-04** | `GET /api/emergency/{token}` y `GET /e/{token}` (superficie pública, `emergency.routes.ts:4`) | `contactPhones` (`emergency-use-cases.ts:285`) | R2 (teléfono a escáner anónimo) | **Decisión Neo** (D-2) | Sin acción por /keymaker hasta decisión. Si se mantiene: máximo un teléfono y solo con consentimiento vigente (`pet_emergency_phone_consents`) | Según D-2 | Prueba de tope y de consentimiento vigente |
| **MIN-05** | `GET /api/notifications` y `GET /api/notifications/summary` (`notifications.routes.ts:95`) | `items[].params` copiado entero (`notification-use-cases.ts:27-29`) | R2 y R4 (el tipo `NotificationParams` puede llevar `actorLabel`, nombres y textos clínicos; no verificado, §7) | MEDIA | Lista blanca de claves de `params` por `type`; cualquier otra clave se omite | Lista blanca por tipo (la define `/keymaker` leyendo `notification.port.ts`) | Prueba de conjunto de claves de `params` por `type` |
| **MIN-06** | `/api/care-links/**` (superficie pública del enlace temporal, `care-links.routes.ts:3`) | `routines[].doseAmount`, `doseUnit`, `kind` (`care-link-use-cases.ts:129`) | R2 parcial (dosis de medicación a quien tiene el enlace) | MEDIA | Incluir dosis solo en rutinas con opt-in (`care_link_routine_optins`); en las demás omitir `doseAmount` y `doseUnit` | Dosis solo con opt-in | Prueba con y sin opt-in |
| **MIN-07** | `GET /api/admin/administrators/persons` (`admin-governance.routes.ts:113`) | Campos de `person` no verificados (§7) | R4 probable (identificador interno de persona) | BAJA | Revisar campo por campo con el contrato `admin-governance.openapi.yaml`; retirar lo que la pantalla de administración no lee | Por definir tras revisión | Prueba 1 y 2 |
| **MIN-08** | `GET /api/pets/{petId}` y `GET /api/pets` | `profile.avatarVersion`, `profile.life_status` a READER | No hay regla R1-R4 cumplida | — | **No es candidato**: se lista para dejar constancia de que se revisó | — | — |

Notas por candidato:

- **MIN-01**: es la única ALTA de minimización de API. Se apoya en H-INV-01 y en `rbac.ts:43`. Requiere confirmar que la pantalla de READER no muestra alergias (búsqueda en `src/presentation/web` de `criticalAllergies`). Si la pantalla sí las muestra, la decisión pasa a Neo (D-1).
- **MIN-02**: BAJA en riesgo, MEDIA en limpieza. Es el caso típico de R3.
- **MIN-05**: sin el contenido real de `NotificationParams` no se puede cerrar. `/keymaker` debe leer `src/application/ports/notification.port.ts` antes de escribir la lista blanca.
- **MIN-07**: sin el campo exacto no se puede redactar la prueba. Queda como revisión, no como cambio.

## 5. Revisados y mantenidos (no son candidatos)

Estos campos aparecen en endpoints sensibles, pero tienen consumidor y finalidad. Se listan para evitar falsos positivos.

| Campo | Endpoint | Justificación | Evidencia de consumidor |
|---|---|---|---|
| `userId` y `username` de miembros de hogar | `GET /api/households` | El cliente compara por `userId` (quién soy, quién es titular) y muestra `@username` | `presentation/web/view-model.ts:477,494,499`; `pages/HouseholdsPage.tsx:75,132,166,178`; `components/TransferOwnership.tsx:31-33` |
| `userId` y `username` de co-propietarios ACTIVE | `GET /api/pets/:petId/ownership` (`co-ownership.routes.ts:24`) | Gestión de co-propiedad; solo ACTIVE (C10 = A de 015) | `components/CoOwners.tsx:154,217`; `co-ownership-use-cases.ts:370-384` |
| `invitedByUsername` | `GET /api/co-owner-invitations`, `GET /api/pets/:petId/ownership` (`co-ownership.routes.ts:24`) | Informa a quien recibe la invitación quién la envió | `co-ownership-use-cases.ts:282` |
| `owner.displayName` y `owner.userId` (`ownerTag`) | Detalle y listado de mascotas | Identifica al titular en la ficha compartida | `household-policies.ts:426`; `pet-use-cases.ts:238` |
| `email` en `GET /api/auth/me` | `GET /api/auth/me` | Solo el titular, perfil propio (`use-case-support.ts:319-322`) | Mantener |
| `userId` en `care` (presentAccess) | acceso de cuidador (caso de uso `care-support.ts:141`) | Gestión de cuidadores | `care-support.ts:141-142`; `components/CarePanel.tsx:454,492,506,535` |
| `chipLast4` | `GET /api/chip-claims` | Últimos 4 dígitos, solo de solicitudes propias | `chip-claim-use-cases.ts:144`, `:160-164` |
| `username` y `requestedAt` de registros pendientes | Portal admin | Aprobación de cuentas (009) | `admin-registration-use-cases.ts:73` |
| `email` de delegados admin | Portal admin | Gestión de accesos del portal | `admin-delegate-use-cases.ts:83` |
| `loggedBy` (etiqueta del enlace) | Enlace temporal | Etiqueta elegida por el titular, no un dato nuevo | `care-link-use-cases.ts:252, 296` |
| Alertas sanitarias para OWNER/ADMIN/CAREGIVER | Detalle de mascota | Ya neutralizadas para READER (`sanitaryAlertViewFor`) | `pet-use-cases.ts:243` |

## 6. Decisiones que requieren Neo

- **D-A** Biografía de la mascota (MIN-03): ¿la ve READER?
- **D-1** Alergias (MIN-01): confirmar que READER no las necesita.
- **D-2** Teléfono en la ficha pública (MIN-04): mantener, enmascarar o retirar.
- Los puntos D-3..D-9 del inventario siguen abiertos y no cambian este criterio.

## 7. Límites

- No se verificó el contenido de `NotificationParams` ni de `NotificationView` completo (MIN-05).
- No se verificó la respuesta real de `GET /api/admin/administrators/persons` (MIN-07).
- No se revisó el consumidor de `profile.ownerUserId` campo a campo en `src/presentation/web` (MIN-02): es una búsqueda que debe ejecutar `/keymaker` con la prueba 2 de §2.
- Los endpoints de §4 y §5 se citan por ruta de router y caso de uso; no se ejecutó el servidor ni se generó la respuesta real.
- La búsqueda de consumidores excluye tests, como indica §2.

## 8. Relación con otras tareas

- T2547 (logs) no depende de este criterio.
- T2569 (revalidación acotada H-01..H-10) no cubre MIN-*: será un chequeo aparte de `/rama` tras la implementación de `/keymaker`.

FROM: Rama · TO: Morpheus · STATUS: Validation Required · DETAILS: criterio T2548 con 8 candidatos (MIN-01 ALTA, MIN-02/05/06 MEDIA, MIN-03/07 BAJA, MIN-04 decisión Neo, MIN-08 descartado), 11 campos mantenidos con evidencia de consumidor, y 3 pruebas verificables. Sin implementar.
