# Acta /architect — Visto bueno de actualizacion de t1525 y t1846 (015, Bloque F) — 2026-11-29

Autor: /architect (subagente, dispatch de Morpheus). HEAD a09b250. Sin editar codigo, tests ni contratos. Autoriza Neo (actualizar sin relajar aserciones).

## 1. Veredicto
VISTO BUENO LIMPIO. Las 7 operaciones nuevas del registro son exactamente las 7 operaciones del contrato `admin-governance.openapi.yaml` 0.3.0 (`x-sdd-status: APPROVED`, firmado por Neo en d0d9f32). El paso de 30 a 37 es expansion legitima; ninguna operacion existente cambia de conjunto de roles (diff de `admin-role-registry.ts` = solo 9 lineas anadidas: 2 comentarios + 7 filas).

## 2. Evidencia contrato -> registro (7 de 7, todas `SUPER_ONLY`)
| operationId (contrato 0.3.0) | metodo | ruta en registro | rol contrato | rol registro |
|---|---|---|---|---|
| listAdministratorPersons | GET | /api/admin/administrators/persons | SUPER_ADMIN raiz; OPERATOR/SUPPORT 403 | SUPER_ONLY |
| setAdministratorPersonId | PUT | /api/admin/administrators/{adminId}/person-id | SUPER_ADMIN raiz | SUPER_ONLY |
| createGovernanceStepUp | POST | /api/admin/governance/step-up | SUPER_ADMIN raiz | SUPER_ONLY |
| getSoloArbitration | GET | /api/admin/disputes/{disputeId}/solo-arbitration | SUPER_ADMIN raiz | SUPER_ONLY |
| enableSoloArbitration | POST | /api/admin/disputes/{disputeId}/solo-arbitration | SUPER_ADMIN raiz | SUPER_ONLY |
| cancelSoloArbitration | DELETE | /api/admin/disputes/{disputeId}/solo-arbitration | SUPER_ADMIN raiz (sesion + CSRF, sin step-up) | SUPER_ONLY |
| executeSoloArbitration | POST | /api/admin/disputes/{disputeId}/solo-arbitration/execute | SUPER_ADMIN raiz | SUPER_ONLY |

Contrato: servers `/api` + paths `/admin/...`. `updateAdminParameter` (care.absence_min_inactive_days) esta REFERENCIADA, no redefinida: no anade ruta (PUT /api/admin/parameters/{key} ya existia, OPERATIONS). Es la unica operacion de la feature con acceso OPERATOR y no es nueva.
No es regresion de permisos: todas las nuevas son mas restrictivas (SUPER_ONLY, raiz exigida ademas en el manejador); no se abrio ninguna ruta a OPERATOR/SUPPORT y ninguna de las 30 previas cambio.

Nota de higiene documental (no bloquea): el titulo de la seccion 0.3.0 del README de contratos (linea 57) aun dice `DRAFT`/"la firma Neo"; el contrato y el commit d0d9f32 ya la dan por APPROVED. /architect lo alinea en el cierre si Neo lo pide; sin impacto en las pruebas.

## 3. Valores exactos para keymaker

### 3.1 tests/security/t1525-registro-central-rutas-h7-011.security.spec.ts (2 pruebas: "ni huerfanas ni fantasmas" y "ninguna ruta literal fuera de la matriz"; la 2a de modulo unico tambien debe cubrirlo)
Causa: la prueba solo suma a la matriz 011 las 9 de disputas (012). Debe sumar tambien el contrato 015, sin tocar aserciones:
- Anadir tras DISPUTE_OPS: leer `specs/015-invitaciones-cuidador-qr-admin/contracts/openapi/admin-governance.openapi.yaml` con el mismo patron (paths -> `/api${path}`, metodos GET/POST/PUT/PATCH/DELETE) => `GOVERNANCE_OPS` (7 elementos).
- Incluir `GOVERNANCE_OPS` en `MATRIX_KEYS`, en el bucle de la prueba "modulo unico" (`text.includes(op.path)`) y en el `known` de la prueba de rutas literales.
- Conteo esperado de declaradas: 21 (011, incluye 2 publicas) + 9 (012) + 7 (015) = 37 claves, menos las 2 publicas filtradas en `declared`. Las aserciones `toEqual([])`, `toHaveLength(1)` y el 404 uniforme quedan IGUALES.
- Prueba de roles (`x-sdd-role-matrix` de 011): NO cambia (solo mira MATRIX de 011).
- No usar lista fija de rutas: derivarla del contrato (igual que disputas) para que sea fuente de verdad.

### 3.2 tests/integration/t1846-rutas-admin-por-rol-013.spec.ts (2 pruebas)
- Prueba "cero endpoints nuevos" (titulo y aserciones): `toHaveLength(30)` -> `37`; `new Set(keys).size` -> `37`. Titulo: "exactamente las 37 operaciones (30 previas + 7 de gobernanza 015)". Recomendado, para no relajar: anadir aserción de que las 7 nuevas son exactamente esta lista ordenada (METODO ruta):
  - `DELETE /api/admin/disputes/{disputeId}/solo-arbitration`
  - `GET /api/admin/administrators/persons`
  - `GET /api/admin/disputes/{disputeId}/solo-arbitration`
  - `POST /api/admin/disputes/{disputeId}/solo-arbitration`
  - `POST /api/admin/disputes/{disputeId}/solo-arbitration/execute`
  - `POST /api/admin/governance/step-up`
  - `PUT /api/admin/administrators/{adminId}/person-id`
  Mantener la lista `forbidden` (`sections`, `suggestions`, `sugerencias`, `legal`, `terms`, `privacy`): ninguna ruta nueva la contiene.
- Conjunto de prefijos (4 primeros segmentos): 10 en total, ordenados: `/api/admin/about`, `/api/admin/administrators`, `/api/admin/auth`, `/api/admin/disputes`, `/api/admin/governance` (NUEVO), `/api/admin/me`, `/api/admin/parameters`, `/api/admin/pending-count`, `/api/admin/registrations`, `/api/admin/session`.
- Segunda prueba afectada (matriz rol x fila, "TODA fila del registro"): `rows.length === registro - 3` no cambia; ahora recorre las 37 filas. Los valores calculados salen de `adminRouteAccess` (SUPER_ONLY): OPERATOR y SUPPORT deben recibir 403 `ERR-ADM11-ROLE-NOT-AUTHORIZED` en las 7 (esto es la comprobacion de no regresion de permisos). Para SUPER_ADMIN el test (sesion de delegado no raiz) exige solo "ni 403-de-rol ni 404 uniforme"; si algun manejador responde 404 uniforme con id inexistente (como `documentedMissing` de GET disputas/{id}), keymaker NO debe aceptarlo en silencio: si ocurre, escalar a /architect (caso del contrato, no relajar a ciegas). Una respuesta 403 generica del manejador por no ser raiz (sin codigo ROLE) es esperable y valida.
- GET_MATRIX: sin cambios obligatorios (opcional: no anadir).

## 4. Fuera de alcance / no cambia
Sin cambio de contrato, de roles ni de conteo de errores. Sin tocar src, contratos ni tasks.md. Neo es el unico que marca [x].
