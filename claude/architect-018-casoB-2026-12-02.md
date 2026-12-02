# Architect — Caso B del Bloque B (Feature 018) — 2026-12-02
Solo decisión y propuesta. Sin cambios de código ni de pruebas.

## Decisión 1 — t2538 b2: 403 genérico vs ERR-AUTH-CSRF-REJECTED en mutaciones de gobernanza y disputas

### Hechos en disco
- `admin.routes.ts` (9 sitios, L138-274) lanza `DomainError('ERR-AUTH-CSRF-REJECTED')` ante `hasForeignOrigin`.
- `admin-governance.routes.ts:72` (`forbidden`) y `admin-disputes.routes.ts:47` responden 403 `about:blank` / `Forbidden`, sin `code`. En gobernanza `instance` es constante (`RATE_LIMITED_INSTANCE`), para que el cuerpo sea idéntico entre rutas y recursos (TRI-F-05, TRI-F-23). El mismo `forbidden` sirve al 403 de rol/potestad y al de Origin ajeno.
- `INV-ADM15-004` (spec 015, LOCKED) fija "403 genérico de /admin" para gobernanza.
- `REQ-ADM9-005` y `SC-009-014` (spec 009, APPROVED) exigen que la mutación con origen ajeno "se rechace". No exigen un código. Con Origin ajeno, el 403 genérico ya cumple REQ-ADM9-005/SC-009-014.
- El error `ERR-AUTH-CSRF-REJECTED` ya sale, en todas las mutaciones, de la guarda global (`csrf-guard.ts`) cuando falta `X-Argos-Request: 1` (caso (b) de t2538, verde). Solo el caso de Origin ajeno con cabecera presente difiere.
- `step-up` (`admin-disputes.routes.ts:~112-118`) valida el esquema (strictBody/requireId/action, 422) ANTES de `hasForeignOrigin`. La prueba envía `body: {}`, así que ese endpoint responde 422 y no 403: es una brecha real de orden, independiente de la elección A/B. `extend-freeze` sí comprueba el Origin primero.

### Opciones
- **A. Mantener el 403 genérico en gobernanza y disputas; ajustar la prueba.** Respeta INV-ADM15-004 (LOCKED) y TRI-F-05/23 sin tocar contratos. No distingue "Origin ajeno" de "rol insuficiente" para quien ataca, lo cual es el objetivo de la no-enumeración. Costo: la prueba deja de ser uniforme (dos clases de respuesta).
- **B. Unificar a ERR-AUTH-CSRF-REJECTED en todo /admin.** Uniforme para el cliente, pero (1) cambia el cuerpo de error de rutas con contrato LOCKED 015 (INV-ADM15-004, TRI-F-05/23); (2) un 403 con código distinto al 403 de rol revela por qué se rechazó, con lo que un atacante con sesión robada puede diferenciar "no soy autorizado" de "Origin mal"; (3) requiere modificar tests de 015 que fijan el cuerpo idéntico. Es un cambio de contrato de error de un documento LOCKED.

### Recomendación: A, más un arreglo de orden en step-up
Cambio exacto:
1. **Código (`/keymaker`)**: `src/infrastructure/http/routes/admin-disputes.routes.ts`, ruta `POST /api/admin/disputes/:disputeId/step-up`: mover `if (hasForeignOrigin(request)) return forbidden(request, reply);` al inicio del handler, antes de `disputeId(request)`/`strictBody`/`requireId`. Orden resultante: 403 CSRF (guarda global) → 403 Origin → sesión/rol → 422. Coherente con `extend-freeze` y con el orden `403 → 401 → 404 → 429 → 422` (C2, spec 015). No altera INV-ADM15-004 (el 403 sigue siendo el genérico). Un Origin ajeno nunca llega a validar el esquema ni a emitir grant.
2. **Prueba (`/seraph`, dueño de t2538)**: `tests/security/t2538-admin-blindaje-018.security.spec.ts`, bloque (b2) L90-100. Dividir las expectativas: operaciones registradas en `admin.routes.ts` => 403 `ERR-AUTH-CSRF-REJECTED`; las 10 operaciones de `admin-governance.routes.ts` y `admin-disputes.routes.ts` (lista explícita `GENERIC_403`, derivable por prefijo `/api/admin/governance*` y `/api/admin/disputes*` de la matriz) => 403 con `type: 'about:blank'`, `title: 'Forbidden'`, SIN `code`, sin identificadores ni la ruta en el cuerpo. Añadir una aserción de que el cuerpo del 403 de Origin ajeno es igual al del 403 de rol (no-enumeración). Cabecera `cache-control: no-store`.
3. **Sin cambios** en spec 009, spec 015, `error-catalog.json` ni OpenAPI. Opcional (no obligatorio): una nota en `claude/entorno-y-lecciones.md` o en el plan 018 de que "en /admin, Origin ajeno devuelve ERR-AUTH-CSRF-REJECTED en `admin.routes` y el 403 genérico en gobernanza/disputas por INV-ADM15-004".
4. Gates de la etapa: `npx tsc --noEmit`, vitest dirigido (t2538 + suites de disputas/gobernanza 015), `verify-oracles.sh`, `verify-traceability.sh --feature 018`.

### Escalada a Neo
- **No requiere escalada para A**: no modifica ningún contrato APPROVED ni LOCKED. La interpretación "REQ-ADM9-005 no exige un código" es literal del texto.
- **Requiere escalada a Neo solo si se elige B**: cambia el contrato de error de rutas gobernadas por INV-ADM15-004 (015, LOCKED) y por pruebas TRI-F-05/23. `/architect` no lo decide.

## Decisión 2 — H-018-B6-01b: bloqueo por identificador usable como DoS (`auth-policies.ts:120-136`)

### Hechos en disco
- INV-AUTH-005 (spec 001, `Approved`): 5 fallos por `username` en 15 min => `ERR-AUTH-TOO-MANY-ATTEMPTS`, sin verificar contraseña; los rechazados no se registran; el éxito borra los fallos; aplica también a usuarios inexistentes (no enumeración).
- `spec.md` 001 L280 ya recoge como **trade-off aceptado**: "(a) el bloqueo de INV-AUTH-005 permite a un tercero bloquear durante 15 minutos a un username conocido". Es decir, el DoS por cuenta está documentado y firmado desde 001; no es una brecha nueva.
- B9 ya añadió `LoginIpRateLimiter` (30 fallos/15 min por IP, 429 `ERR-RATE-LIMITED`, antes de scrypt). Eso limita la tasa de quien intenta bloquear muchas cuentas desde una IP, pero no impide bloquear una cuenta concreta con 5 fallos.

### Opciones
- **1. Límite solo por IP.** Quita el DoS por identificador, pero permite fuerza bruta distribuida (botnet) contra una cuenta sin freno por cuenta, y se debilita INV-AUTH-005 y su no-enumeración. Cambia un invariante APPROVED.
- **2. Por par IP+identificador.** El atacante ya no bloquea a la víctima desde otra IP, pero un atacante distribuido tiene 5 intentos por IP por cuenta (fuerza bruta efectiva a escala) y el dueño cambia de IP (móvil/CGNAT) con contador separado. Tabla `login_attempts` gana una columna `ip` (migración PG+SQLite), la IP se almacena como dato personal (rama/privacidad, TRI-privacidad de B5) y cambia INV-AUTH-005, Gherkin 001 y el contrato de `login_attempts`.
- **3. Mantener solo por identificador (estado actual), con justificación.** Es el trade-off 001-L280 aceptado; la mitigación nueva (límite por IP de B9) acota al atacante individual (30 fallos/15 min = a lo sumo 6 cuentas bloqueadas por IP y ventana). El bloqueo cuesta 15 min y se autolibera; no hay compromiso de datos. La única defensa por cuenta contra fuerza bruta distribuida sigue vigente.

### Recomendación: 3, con confirmación explícita de Nivel 2
- Mantener INV-AUTH-005 sin cambios. No hay edición de código ni de contratos.
- Pedir a Neo que **reafirme el trade-off (a) de 001** ahora que existe el límite por IP, para cerrar H-018-B6-01b como "riesgo residual aceptado" y no como defecto. Eso es lo único que requiere Nivel 2: aceptar el riesgo residual (cualquier opción 1 o 2 requeriría Nivel 2 porque modifica INV-AUTH-005, invariante de spec 001 APPROVED, además de una migración).
- Mejoras opcionales de bajo costo sin tocar el invariante, para el backlog (no Bloque B): aviso al usuario legítimo (correo/notificación de bloqueo) y alerta operativa si > N cuentas se bloquean desde una IP; ambas requieren spec propia.
- Dejar registrado en `specs/018-seguridad-2-0` (sección de riesgos residuales/hallazgos) la entrada "H-018-B6-01b: aceptado, ver 001 L280".

## Resumen de escaladas
| Decisión | Escala a Neo | Motivo |
|---|---|---|
| 1 (opción A + reorden de step-up) | No | Sin cambio de contrato. |
| 1 (si se prefiere B) | Sí | Cambia contrato de error LOCKED (015, INV-ADM15-004; TRI-F-05/23). |
| 2 (opción 3, recomendada) | Sí, para reafirmar riesgo residual | Trade-off 001-L280; cerrar el hallazgo como aceptado. |
| 2 (opciones 1 o 2) | Sí | Modifica INV-AUTH-005 (001 APPROVED) y migración. |
