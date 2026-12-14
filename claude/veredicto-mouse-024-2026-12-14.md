# Veredicto /mouse — Feature 024 (Pulido UX/UI y gestión de /admin)

- **Fecha**: 2026-12-14
- **Rama / commit auditado**: `024-pulido-ux-gestion-admin` @ `f7582a7`
- **Paquete**: `specs/024-pulido-ux-gestion-admin/` (spec.md, plan.md, tasks.md, data-model.md, research.md, quickstart.md, contracts/)
- **Alcance**: estructural únicamente (trazabilidad 1:1 spec↔tasks, huérfanos, contratos, plantilla). Sin evaluación de lógica de negocio ni de producto. Sin ejecución de tests. Sin edición de spec/plan/tasks/contratos. Sin commit ni push.

## Resultado

**BLOCKED (Requiere corrección de Architect)**

Tres requisitos/invariantes/edges activos de spec.md no tienen tarea en tasks.md (huérfanos), y dos IDs retirados siguen como líneas de tarea abiertas. El resto de la estructura está conforme.

## Defectos (numerados)

1. **Huérfano — REQ-CTA24-004** (activo, definido en `spec.md:99`). No aparece en ninguna línea de `tasks.md`. Es la regla de autoeliminación con hogar o mascotas compartidos (EDGE-024-021). Corrección: añadir tarea `[GH:#192]` en el Bloque A (o cita explícita en T existente) que lo cubra.
2. **Huérfano — INV-024-009** (activo, definido en `spec.md:206`). Ninguna tarea lo cita. Corrección: asignar tarea (p. ej. dentro de Bloque C o D, según el destino de la bandera de aviso) que lo pruebe.
3. **Huérfano — EDGE-024-028** (activo, definido en `spec.md:236`; doble consumo del ticket entre pestañas, D24-09 = B). El rango `EDGE-024-001..018` de `tasks.md:46` no lo cubre. Corrección: añadir tarea en Bloque C (`[GH:#193]`) que lo cubra.
4. **ID retirado todavía como tarea abierta — T3957 y T3958** (`tasks.md:96-97`). Están marcadas `[ ]` con «NO APLICA», lo que deja dos casillas abiertas en el conteo de tareas y en la sincronización GitHub (`gh-project-sync sync`). Corrección: quitarlas del listado de tareas y dejar la nota de retirada en el texto de `spec.md:116` (ya existe), o marcarlas fuera del formato de tarea.
5. **Observación (no bloqueante) — alcance del gate**: `scripts/verify-traceability.sh --feature 024` reporta «80 IDs vigentes» (66 REQ + 9 INV + STATE/errores). Los `EDGE-024-*`, `SC-024-*` y `NFR-024-*` (≈ 50 IDs) quedan fuera del universo del gate, así que el gate no verifica su trazabilidad a código. Esto es un tema del script, no del documento; conviene que `/architect` o `/morpheus` lo sepan antes del cierre.
6. **Observación (no bloqueante) — cobertura de plan.md**: muchos REQ de presentación (p. ej. `REQ-UXC24-001..010`, `REQ-NAV24-*`, `REQ-OAU24-*`) no se citan en plan.md, data-model.md ni research.md. Mouse exige cobertura en tasks.md; plan.md solo la pide para decisiones técnicas. Se anota por si Neo quiere trazabilidad completa en el plan.

## Verificaciones que pasan

- **Trazabilidad spec→tasks**: 138 IDs distintos citados en spec.md. Todos los REQ, SC, NFR y EDGE activos aparecen en tasks.md salvo los defectos 1-3. Las referencias a `INV-023-004/008/012`, `REQ-AUT23-012`, `REQ-USR23-001` y `T3570..T3838` son citas heredadas de 023 de contexto, no requisitos de 024; no cuentan como huérfanos.
- **Sin duplicados de tarea**: 156 tareas `T39xx/T40xx/T41xx/T42xx`, sin IDs repetidos.
- **Referencias de tarea**: todo T-ID citado en spec/plan/tasks/data-model/research/quickstart existe como tarea, salvo los 8 IDs de 023 citados como herencia (`T3570, T3585, T3737, T3808, T3830, T3833, T3834, T3838`). Son históricos de 023, no de 024.
- **[GH:#N]**: los 17 números (#175..#183, #188..#195) aparecen en encabezados de bloque (`tasks.md:22-41` y encabezados `## Bloque`), y cada tarea etiquetada hereda el número de su bloque. #179 está en el encabezado del Bloque B (`tasks.md:63`). Las tareas sin GH son solo las de gobierno (T3900..T3908, T4200..T4210) y el Bloque O `[sin GH]` (T4170..T4177), conforme a `tasks.md:5` y `spec.md` (Mapa GH).
- **Retirados**: `EDGE-024-006` y `EDGE-024-024` están marcados RETIRADO/NO APLICA en spec.md (`:214`, `:232`), sin tarea activa. `email_blocklist` y `PENDING_EMAIL` solo aparecen como notas explícitas de retirada en spec.md (`:59`, `:63`, `:91`), plan.md (`:6`), data-model.md (`:14`) y contracts/README.md (`:19`). Ninguna referencia activa.
- **Casillas [x]**: ninguna. Todas las tareas son `[ ]`. Las menciones de `[x]` en spec.md y tasks.md son texto, no marcas.
- **Contratos DRAFT**: los cinco `openapi/*.yaml` y `errors/error-catalog.json` tienen `status: DRAFT` y `approval: null`. Ningún contrato figura como APPROVED ni LOCKED.
- **Cierre de objetos y límites**: en `account-credentials`, `admin-usage-stats`, `admin-users` y `auth-registration-status` todos los objetos declaran `additionalProperties: false` (conteo de objetos = conteo de cierres) y existen límites `minimum` y `enum`. `email-transactional-0.1.5` es un delta sin `paths` ni objetos, declarado así en su propia cabecera; no aplica la regla de cierre.
- **Códigos de error**: los cinco `ERR-*` citados en el paquete están en `error-catalog.json`. Cada contrato OpenAPI declara respuestas 4xx.
- **Plantilla de tarea**: las 156 tareas tienen `Prueba local`, `Agente:` y `Linked PR`. Los tipos usados (`GOV|HUM|ARCH|LOCAL|IMPL|TEST|AUDIT|DESIGN|CONTRACT|LINK`) pertenecen al formato declarado en `tasks.md:9`.
- **Gate estructural**: `bash scripts/verify-traceability.sh --feature 024` sale con código 1 y reporta 9/80 trazados y **71 FAIL**. Los 71 tienen el mismo motivo, «sin @implements en src/; sin título it/test en tests/». No hay ningún fallo de documento. El gate falla solo por evidencia de código, que es lo esperado en un paquete DRAFT sin implementar.

## Próximo paso recomendado

Devolver a `/architect` la lista de defectos 1 a 4 para su corrección en spec.md y tasks.md (sin tocar contratos). Tras la corrección, volver a ejecutar esta validación estructural una sola vez antes de autorizar a `/keymaker`. Los puntos 5 y 6 no bloquean; se pasan a `/morpheus` como observaciones.

## Notas de proceso

- Mouse no escribió bitácora ni bus central en esta corrida, porque la misión pidió escribir solo esta acta. La regla del bus de CLAUDE.md §3 queda pendiente para que `/morpheus` la registre si lo considera necesario.
- No se editó ningún archivo de `specs/024-pulido-ux-gestion-admin/`. No se hizo commit ni push.
