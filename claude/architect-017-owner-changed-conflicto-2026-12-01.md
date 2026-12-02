# Architect 017 — DEUDA-017-OWNER-CHANGED-CONFLICT: eliminar la subclase privada (2026-12-01)

## Veredicto
Solucion minima: **sin cambios de contrato ni de catalogo**. En `lockOwnerThenPet` lanzar directamente `new DomainErrorV31('ERR-REC-CONFLICT')` (import de `../../generated/v31/index.ts`) y borrar la clase `OwnerChangedConflict` y el import `ERROR_CATALOG_V31`. **No requiere Nivel 2.**

## Evidencia en disco
- `ERR-REC-CONFLICT` existe en el catalogo 3.1.0 (004) y en v31..v41 de `src/generated`; NO en el catalogo raiz 002 (`src/generated/errors`, v3.3.0). No hace falta ampliarlo: el codigo ya tiene dueno (004, MINOR 3.1.0) y la clase generada de v31 ya lo construye con titulo, estado 409, `detailTemplate` e `invariantRef` del catalogo.
- Precedente identico y vigente: `record-use-cases.ts:229` lanza `new DomainErrorV31('ERR-REC-CONFLICT')`; `media-use-cases.ts` lanza `DomainErrorV31('ERR-MEDIA-QUOTA-EXCEEDED')` dentro de la misma transaccion que llama a `lockOwnerThenPet`.
- La capa HTTP ya reconoce V31: `problem-details.ts` (`toDomainError`, `problemBodyOf`, `sendProblem`) hace `instanceof` de la clase raiz Y de `DomainErrorV31` (lineas 16, 58-59, 76, 83). El 409 con el mismo cuerpo RFC 9457 sale igual.
- El unico llamador de `lockOwnerThenPet` es `media-use-cases.ts:179` (subida de medios); no hace `instanceof DomainError` raiz ni captura por clase. Los `instanceof DomainError` raiz de `care-log`, `owner-request`, `backup` y `chip-ip-rate-limit` filtran codigos propios (`ERR-CAR12-*`, `ERR-OWN12-*`, `ERR-INTERNAL-UNEXPECTED`) y no tocan este camino.
- Por tanto la premisa de la deuda ("los casos de uso comprueban instanceof del base") no afecta a este lanzamiento: la subclase solo existia para pasar un test que asevera la clase raiz.

## Por que no las otras vias
- Ampliar el constructor/catalogo raiz 002: exige tocar `specs/002/.../error-catalog.json` (LOCKED, de otra feature) y regenerar `src/generated/errors`. Innecesario y fuera de mandato.
- Delta en `specs/017.../contracts/errors/`: ese catalogo es incremental de A2 (codigos de limite de escena, DRAFT, pendiente de Neo); meter un codigo que ya es de 004 duplicaria su definicion. Descartado.
- Mapear a una clase existente que pase `instanceof` raiz: no hay clase raiz que conozca el codigo; se mantendria el truco con `Object.assign`. Descartado.

## Unico cambio no trivial (test, no contrato)
`tests/security/t2314-error-5xx-logs-017.security.spec.ts:216-232` asevera `toBeInstanceOf(DomainError)` (raiz). Debe pasar a `DomainErrorV31` (import desde `src/generated/v31/index.ts`), conservando `code === 'ERR-REC-CONFLICT'` (reforzar: `toBe`, no solo `not.toBe(INTERNAL)`), `status 409` y el `detail` del catalogo. Es la aserciones de un detalle de implementacion, no un contrato LOCKED; el cambio es de /keymaker.

## Mision para keymaker (unica, ~3 archivos)
1. `src/application/use-cases/use-case-support.ts`: borrar `OwnerChangedConflict` y el import `ERROR_CATALOG as ERROR_CATALOG_V31` (si nadie mas lo usa; verificar con grep); importar `DomainError as DomainErrorV31` de `../../generated/v31/index.ts`; `throw new DomainErrorV31('ERR-REC-CONFLICT')`; actualizar el JSDoc (AD-17-07 se conserva, `@implements ERR-REC-CONFLICT`).
2. `tests/security/t2314-...security.spec.ts`: aserciones como arriba. Opcional de bajo costo: una asercion en el e2e/integracion HTTP de subida no hace falta; el cuerpo 409 ya lo cubre `problem-details`.
3. `claude/deuda-017-pulido.md`: marcar la deuda RESUELTA con el commit.
Gates de etapa (CLAUDE.md §7.1): `npx tsc --noEmit`; vitest dirigido a t2314 security, t601-candado-mascota, t600 y la suite de problem-details; `verify-oracles.sh`; `verify-traceability.sh --feature 017`. Sin `test:gate`, sin [x], sin push. Un commit local `refactor(017): DEUDA-017-OWNER-CHANGED-CONFLICT lanza DomainErrorV31 (sin subclase privada)`.

## Riesgo
Bajo: mismo status, titulo, detalle e invarianteRef (los toma de la misma entrada del catalogo); solo cambia la clase concreta, ya aceptada por la capa HTTP. Unico punto a vigilar: que ningun `catch` en `media-use-cases`/uow dependa de la clase raiz (verificado: no hay).
