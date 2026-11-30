# Acta /architect — Feature 015, remediación T2102 (ALTA-1 / ALTA-2): entropía fuera de dominio y de http (2026-11-29)

HEAD 947fad8. Solo lectura: no se editó código, pruebas ni contratos.

## 1. `src/domain/admin/person-id.ts` (ALTA-2, INV-ARCH-004)

- Usa exactamente `randomBytes` de `node:crypto` (línea 10), solo como valor por defecto del parámetro `entropy` de `generatePersonId` (línea 38). Todo lo demás del archivo es puro.
- `generatePersonId` NO tiene llamadores en `src/` (verificado con grep): el servidor nunca genera `person_id`; el botón «Generar» de la UI usa `crypto.getRandomValues` en `src/presentation/admin/governance-api.ts` con su propio `nosemgrep`. Solo la usan `tests/unit/admin-person-id-015.spec.ts`. El riesgo en producción es nulo.
- Puerto que lo sustituye: `OneTimeTokenEntropyPort` (`src/domain/auth/one-time-token.ts:24`, `nextEntropyBytes(length): Uint8Array`). Es un puerto DE DOMINIO (el dominio puede importarlo sin violar INV-ARCH-004), ya tiene adaptador de producción (`CryptoOneTimeTokenEntropyAdapter`, `src/infrastructure/adapters/crypto-one-time-token-entropy.adapter.ts`, ya permitido por Semgrep por estar en adapters/) y dobles en pruebas. `SecureTokenPort` e `IdGeneratorPort` NO sirven: el primero devuelve strings de 32 bytes y el segundo UUID, y ninguno da 18 bytes crudos; usarlos cambiaría longitud y alfabeto (24 caracteres base64url, 144 bits, TRI-F-17/RD-05).
- Semántica conservada: 18 bytes -> `Buffer.from(bytes).toString('base64url')` -> 24 caracteres; mismo código de codificación; el determinismo lo da quien inyecta la fuente.
- Firma exacta tras el cambio (parámetro OBLIGATORIO, sin valor por defecto, y sin `import` de `node:crypto`; `Buffer` es global, no import):

```ts
import type { OneTimeTokenEntropyPort } from '../auth/one-time-token.ts';

export function generatePersonId(entropy: OneTimeTokenEntropyPort): string {
  return Buffer.from(entropy.nextEntropyBytes(PERSON_ID_GENERATED_BYTES)).toString('base64url');
}
```

- Alternativa descartada: dejar el parámetro como función `(bytes:number)=>Uint8Array` y mover solo el default. Se prefiere el puerto nombrado porque ya existe, evita pasar un `randomBytes` suelto y se compone con `CryptoOneTimeTokenEntropyAdapter` sin código nuevo de infraestructura. Si /keymaker prefiere cero cambios de firma en las pruebas, puede conservar el tipo funcional `entropy: (bytes: number) => Uint8Array` sin default; ambas son aceptables para el dominio, la recomendada es el puerto.
- El dominio recibe la fuente como PARÁMETRO (inyección en el llamador); no recibe el valor ya generado. Los llamadores futuros (ninguno hoy) usarán `generatePersonId(new CryptoOneTimeTokenEntropyAdapter())` desde la composición/infraestructura.
- Efecto en pruebas (`tests/unit/admin-person-id-015.spec.ts`): el test de la línea 73 pasa una función y el de la 80 también; con la firma del puerto hay que adaptarlas a `{ nextEntropyBytes: (n) => ... }`. El test de la línea 85 llama `generatePersonId()` SIN argumento (CSPRNG real) y se rompería (parámetro obligatorio): debe pasar `new CryptoOneTimeTokenEntropyAdapter()` (las pruebas pueden importar infraestructura). Con la alternativa funcional sin default, solo cambia la línea 85 (pasar `(n) => new Uint8Array(randomBytes(n))` o el adaptador). El `.spec` dice «API supuesta»; ajuste de pruebas es de /keymaker, no cambia comportamiento.

## 2. `src/infrastructure/http/admin-governance-stepup-store.ts:39` (ALTA-1, regla `argos-no-entropy-outside-adapters`)

- `randomBytes(24).toString('base64url')` genera el `grantId`: 24 bytes (192 bits, >= 128), 32 caracteres base64url. Es el valor por defecto del parámetro `newId` de `issue()`.
- No hace falta un adaptador nuevo ni mover la clase: la regla Semgrep exime solo `src/infrastructure/adapters/`, y `http/` NO lo está. Se corrige quitando el default y haciendo `newId` OBLIGATORIO, como ya hace el almacén de 012 (`admin-stepup-store.ts:21`, `newId: () => string` requerido, inyectado por la ruta con `useCases.newId`). Se elimina el import de `randomBytes`.
- Firma tras el cambio: `issue(binding: GovernanceGrantBinding, now: string, newId: () => string)`.
- Dónde se inyecta: único llamador de `issue` es `src/infrastructure/http/routes/admin-governance.routes.ts:129` (`stepUps.issue({...}, useCases.nowIso())`). Hay que pasar el tercer argumento. Puerto elegido: `SecureTokenPort.nextConfirmationToken()` (CSPRNG de 32 bytes, 43 caracteres base64url, 256 bits; cumple el patrón del contrato `^[A-Za-z0-9_-]{8,64}$`). `registerAdminGovernanceRoutes` recibe hoy `{ useCases }: RouteContext`, que no expone tokens; opciones, de menor a mayor intrusión:
  1. (recomendada) añadir a `app.ts:142` un cuarto/quinto argumento: `registerAdminGovernanceRoutes(app, context, limiter, new AdminGovernanceStepUpStore(), () => deps.tokens.nextConfirmationToken())`, o más simple, que la ruta reciba un parámetro `newGrantId: () => string` y lo pase en `issue`. `deps.tokens` ya se usa en `app.ts:150` (`PromoVisitRateLimiter`), por lo que no hay cableado nuevo.
  2. Exponer `newGrantId` en `UseCases` junto a `newId` (`routes/use-cases.ts:272`), más invasivo; no recomendado.
- Por qué NO `IdGeneratorPort.nextId()` ni `deps.admin.entropy`: `nextId` devuelve UUID v4 (122 bits < 128 exigidos por INV-ADM15-004/TRI-F-05) y en pruebas consumiría la secuencia `DeterministicIdAdapter(GENERATED_IDS)` desplazando ids de entidades (cae al fallback `9999...`). `deps.admin.entropy` es `SequentialEntropy` compartida con la sesión y el `argos_admin_oauth` de administración: consumirla desplazaría esos valores deterministas. `nextConfirmationToken` lleva contador PROPIO en `SequentialTokenAdapter` (`confirmations`), separado del de sesión (`counter`).
- Cambio de forma observable: el `grantId` pasa de 32 a 43 caracteres. Es opaco, cumple el patrón y límite (8..64) del esquema; el cliente solo lo reenvía. Si se quisiera conservar exactamente 24 bytes/32 caracteres habría que añadir un método al puerto (cambio de puerto, mayor impacto): no se recomienda.
- Observación (no bloqueante): `src/domain/sharing/share-token.ts:6` menciona `randomBytes` solo en un comentario; no es violación. `src/infrastructure/adapters/*` con `randomBytes` están correctamente exentos.

## 3. Contrato y comportamiento

- Contrato `admin-governance` 0.3.0 (`specs/015-.../contracts/openapi/admin-governance.openapi.yaml`, versión 0.3.0; esquema `admin-governance.schema.json`): `grantId`/`stepUpGrantId` son `string` con `pattern ^[A-Za-z0-9_-]{8,64}$`. Ni 24 bytes (32 caracteres) ni 43 caracteres salen del patrón; ningún campo, código, estado ni máquina cambia. No hay edición de contratos ni recompilación. CONFIRMADO: sin cambio de contrato.
- Step-up: `claim`/`issue` no se tocan salvo el origen del id. Se conservan: ligado a `(adminId, targetId, acción, sessionHash)` (B-2), un solo uso con consumo síncrono atómico, ventana de 5 minutos, cuota por administrador, purga, 403 genérico. El cambio no afecta ninguna de esas ramas. CONFIRMADO.
- Dominio: `generatePersonId` no tiene llamadores productivos; ningún flujo del servidor cambia.

## 4. Pruebas que dependen de secuencias deterministas

- Grants de gobernanza: ninguna prueba compara un `grantId` generado por el servidor con un literal (los `grant-inexistente-01` y `grant-abcdefgh` de `tests/security/exploits/admin-governance-015.security.spec.ts` y `t2078-governance-api-015.spec.ts` son valores inventados, no emitidos; el `grant-0001-` del e2e viene de un servidor falso del propio test, sin tocar `SequentialTokenAdapter`). No hay prueba que construya `AdminGovernanceStepUpStore` directamente ni llame a `issue()` (grep en `tests/`: ninguna).
- Pines de `auth.api.spec.ts` (`token-0001`, `token-0002`: líneas 33, 112, 120, 163): vienen de `nextSessionToken` y contador `counter`. Usar `nextConfirmationToken` para los grants NO los altera, porque el contador `confirmations` es independiente. Tampoco hay pruebas que fijen `confirm-0001...` fuera de `tests/fixtures/test-doubles.ts` (grep). `use-cases.spec.ts:114` (`token-0002`) igualmente intacta.
- Riesgo residual bajo: pruebas que mezclen en un mismo harness un grant de gobernanza y una confirmación de respaldo (`Sha256BackupTokenAdapter(tokens)` comparte `SequentialTokenAdapter`); no se encontró ninguna. Mitigación si aparece: en esas pruebas inyectar un `newGrantId` propio.
- Pruebas de dominio de person-id: solo `admin-person-id-015.spec.ts` líneas 73, 80, 85 (ver §1). `t2078-governance-api-015.spec.ts:167` usa la función de presentación, no la de dominio: sin impacto.
- Estructurales: `tests/unit/layer-dependencies.spec.ts:40` (dominio solo importa de domain/generated) pasa tras quitar `node:crypto` (el `import type` del puerto es de `domain`). Semgrep: tras el cambio no queda `randomBytes` en `src/domain` ni `src/infrastructure/http`.
- Sugerencia de prueba nueva (opcional, de /keymaker): un caso en `admin-person-id-015.spec.ts` que verifique que el dominio no importa `node:crypto` ya lo cubre `layer-dependencies`; no hace falta duplicar.

## 5. Gates de la etapa (CLAUDE.md §7.1)
`npx tsc --noEmit`; `vitest` dirigido a `tests/unit/admin-person-id-015.spec.ts`, `tests/unit/layer-dependencies.spec.ts`, `tests/integration/api/admin-governance-*-015.api.spec.ts`, `tests/security/exploits/admin-governance-015.security.spec.ts`, `tests/integration/admin-governance-races-015.spec.ts` y `tests/integration/api/auth.api.spec.ts`; `bash scripts/verify-oracles.sh`; `bash scripts/verify-traceability.sh --feature 015`; y el escaneo Semgrep del repo (regla `argos-no-entropy-outside-adapters`). Sin `test:gate` completo.

FROM: /architect
TO: Morpheus
STATUS: Validation Required
DETAILS: Diseño de T2102, sin cambio de contrato 0.3.0 ni del comportamiento de step-up; acta en `/Users/andresvalejo/Documents/Tecnica/Proyecto Argos/claude/architect-015-T2102-entropia-2026-11-29.md`.
 (1) `src/domain/admin/person-id.ts`: eliminar `import { randomBytes } from 'node:crypto'`; añadir `import type { OneTimeTokenEntropyPort } from '../auth/one-time-token.ts'`; nueva firma `generatePersonId(entropy: OneTimeTokenEntropyPort): string { return Buffer.from(entropy.nextEntropyBytes(PERSON_ID_GENERATED_BYTES)).toString('base64url'); }` (parámetro obligatorio, 18 bytes, 24 caracteres base64url, misma semántica). Sin llamadores en `src/`; adaptador de producción ya existente `CryptoOneTimeTokenEntropyAdapter`. Ajustar `tests/unit/admin-person-id-015.spec.ts` líneas 73, 80 (pasar `{ nextEntropyBytes }`) y 85 (pasar `new CryptoOneTimeTokenEntropyAdapter()`).
 (2) `src/infrastructure/http/admin-governance-stepup-store.ts`: eliminar import de `randomBytes`; `issue(binding, now, newId: () => string)` con `newId` obligatorio. `src/infrastructure/http/routes/admin-governance.routes.ts:129`: pasar el generador como tercer argumento; la ruta recibe `newGrantId: () => string` por parámetro y `src/infrastructure/http/app.ts:142` lo cablea con `() => deps.tokens.nextConfirmationToken()` (`SecureTokenPort`; 43 caracteres, dentro de `^[A-Za-z0-9_-]{8,64}$`). No usar `IdGeneratorPort` (UUID de 122 bits y desplaza ids deterministas) ni `deps.admin.entropy` (desplaza la secuencia de sesión de admin).
 (3) Pruebas en riesgo: solo las 3 de person-id; los pines `token-000N` de `auth.api.spec` no cambian (contador de sesión independiente del de confirmación); ninguna prueba compara un `grantId` emitido con un literal.
RECOMMENDED NEXT STEP: Despachar `/keymaker` para T2102 con este diseño (archivos: `person-id.ts`, `admin-governance-stepup-store.ts`, `admin-governance.routes.ts`, `app.ts`, `admin-person-id-015.spec.ts`), gates de etapa de §5 y luego `/oracle` (revalidación corta de ALTA-1/ALTA-2, `MAX_RETRY = 1`).
