# Mifune · T3206 · Filtro KISS sobre Feature 022 (alcance y contratos)

- **Fecha**: 2026-12-07
- **Rama**: `022-integracion-llm-ia-pulido`
- **Fuentes leídas**: `specs/022-integracion-llm-ia-pulido/{spec,plan,tasks}.md`, `contracts/README.md`
- **Restricciones**: solo lectura de specs y src; sin commit, sin `[x]`, sin push, sin cambios de contrato.
- **Alcance del filtro**: cortes D22-07 y diferimientos aprobados por Neo (F3 de #34, asistente junto a Escena, rol veterinario con cuenta, Bloque G completo de #28). Núcleo de referencia: A..E + F1 + F2.

## 0. Nota de versión (commit 1ae968d)

Este informe se hizo sobre la spec y el tasks de `d86a5c8`. El commit `1ae968d` (`/architect`) registra la validación de Neo de D22-01..D22-13 y añade la sección «Diferido» con G, F3, asistente junto a Escena, rol veterinario con cuenta y D22-02 B / D22-03 B/C. Confirma el núcleo A..E + F1 + F2 y el coste máximo inicial de US$ 5/mes. Además fija una sola mascota por consulta del asistente. Lo que sigue sigue vigente, con una diferencia: en `tasks.md` G (T3380..T3387) todavía está listado como tarea activa. Hay que moverlo a diferido (H-01) aunque la decisión ya esté tomada. Confirmo también que `ERR-SCHEMA-VALIDATION-FAILED` está en el catálogo compartido.

## 1. Veredicto

El plan es viable, pero tiene más piezas de las que pide el núcleo. El núcleo sigue siendo A..E + F1 + F2 con **2 contratos** (`ai-assistant` 0.1.0 y `suggestions` 0.1.0). Dos cosas están todavía en el documento como si estuvieran dentro y no lo están: el Bloque G y el contrato `ai-assistant` 0.2.0 (T3380..T3387). La mayor parte del sobrediseño está en F2 (clasificación) y en la capa de cuotas y guardias de E, no en los contratos.

Sin recortes, el número de tareas de los bloques A..F queda en 92 (100 menos las 8 de G). Con las simplificaciones de la sección 4 bajaría a unas 80-82.

## 2. Hallazgos priorizados

### P1 · Estructural (cambiar antes de la firma de Neo, T3207)

**H-01 · El Bloque G sigue dentro de `tasks.md`, `spec.md` y `contracts/README.md`.** Es diferimiento aprobado, pero el documento lo trata como alcance de 022.
- Eliminar o mover a "Diferido" (en el mismo formato de `tasks.md`): T3380, T3381, T3382, T3383, T3384, T3385, T3386, T3387.
- Eliminar el contrato `ai-assistant` 0.2.0 (`POST /api/shared/{token}/assistant`) de `contracts/README.md` y de `plan.md`.
- Retirar de AD-22-10 `ai.vet.enabled` y `ai.vet.daily_quota`.
- Reducir INV-022-005 a dos interruptores (`ai.owner.enabled`, `suggestions.enabled`).
- Diferir REQ-VET22-001..005, EDGE-022-011, SC-022-009 y el `Closes #28` del PR (T3404).
- Ahorro: 1 contrato, 1 firma de Neo (T3381), 8 tareas. Riesgo de no hacerlo: `/keymaker` podría empezar T3382 sin darse cuenta.
- Precaución: el núcleo debe dejar `POST /api/pets/{petId}/assistant` sin prefijos de enlace, para que un 0.2.0 futuro sea aditivo. No hace falta reservar nada más.

**H-02 · Los contratos quedan en 2, no en 3.** Recomendación de `/architect`: mantener `ai-assistant` 0.1.0 y `suggestions` 0.1.0 y reducir su superficie:
- `ai-assistant` 0.1.0: quitar `ERR-AI-QUESTION-INVALID` y usar `ERR-SCHEMA-VALIDATION-FAILED`, que ya existe en el catálogo de errores compartido (verificado en `specs/001-pet-health-tracker/contracts`). Fusionar consentimiento en el propio `POST` (campo de aceptación) si es posible, para no tener endpoint de consentimiento aparte. Mantener `GET /api/assistant/status` (interruptor, cuota restante, versión del aviso).
- `suggestions` 0.1.0: `GET /api/suggestions/config` y `GET /api/suggestions/roadmap` son públicas o casi públicas (cabecera y bloque «En esto estamos trabajando»). Propuesta: un solo `GET /api/suggestions/public` con `{enabled, headerText, roadmap}`. El resto (admin, operadores, `PATCH`, fusión, parámetros) sigue en el mismo contrato.
- Esto no cambia el número de contratos, pero reduce endpoints, errores y pruebas de matriz de roles.

**H-03 · La clasificación de F2 tiene tres mecanismos para el mismo caso (`PENDING`).** AD-22-06 (sincrónica con 6 s), T3332 (barrido de reintento con tope, patrón 016) y el botón «Reclasificar» en `/admin`. Para el núcleo basta con uno.
- Propuesta: mantener la clasificación sincrónica con presupuesto de 6 s. Si falla, la sugerencia queda `Otro`, grupo propio, visible en `/admin` con el filtro Categoría. El administrador clasifica a mano (ya incluido en F1: categoría manual). Eliminar T3332 y el botón «Reclasificar».
- Cambio de texto necesario: INV-022-006 y REQ-SUG22-004 hablan de "marcada para reintento". Hay que reescribirlo como "marcada como sin clasificar y visible en `/admin`". Es un cambio de requisito; lo decide `/architect`, y si Neo lo quiere mantener, la alternativa es el barrido, no ambos.
- Quitar también la «categoría sutil en la respuesta si llegó a tiempo» (T3331). Mostrar la categoría solo en `/admin` reduce estados de UI y superficie WCAG.

**H-04 · La capa de cuotas de E tiene cinco mecanismos para un mismo objetivo (REQ-IAD22-011).** Por usuario, por IP, por alta reciente de cuenta, reserva mínima por usuario y alerta de presupuesto. El núcleo necesita:
- Cuota por usuario y día (ya en REQ-IAD22-004).
- Tope global diario (ya).
- Limitador por IP reutilizando el existente (ya hay precedente de PN-11).
- Diferir "alta reciente" y "reserva mínima". Son defensas válidas frente a cuentas desechables (EDGE-022-013), pero añaden tablas y reglas. Si Neo acepta el riesgo residual, se documenta como diferido. La "alerta de presupuesto" es operativa (`/link`), no código.
- Esto es decisión de Neo junto con `/trinity` (ALTA 3 de su revisión). No lo cierro yo.

**H-05 · Dos contadores para lo mismo en E (REQ-IAD22-010).** El rechazo de dominio no consume cuota de preguntas, pero tiene tope propio (3× la cuota) y se cuenta. Propuesta: una sola tabla `ai_usage` con columna `kind` (`answer` | `refusal`) y dos límites. Eliminar la enmienda en REQ-IAD22-003 y fundirla en el texto original.

**H-06 · Guardia por patrones de inyección (AD-22-05, REQ-IAD22-009) duplica defensas.** Una lista de patrones conocidos es frágil y no sustituye a la defensa estructural (delimitación, sistema sin datos sensibles, salida JSON con esquema cerrado).
- Mantener: límite de longitud, caracteres de control, delimitación del texto del usuario y de las notas clínicas, esquema cerrado de salida, prompt de sistema sin secretos.
- Quitar como componente: lista de patrones de inyección y "filtro de salida contra eco del prompt". Conviértanse en casos del corpus adversarial de T3272 (prueba, no capa de producción).

**H-07 · Modelo de datos de sugerencias (F1) con cadenas de fusión.** `suggestion_groups` + `suggestions` + `suggestion_operators` (T3311), más EDGE-022-007 (cadenas, ciclos) y la derivación del cupo de pendientes siguiendo `merged_into` (AD-22-07).
- Propuesta: fusionar solo a un grupo líder que no esté él mismo fusionado (una sola profundidad). Con eso desaparecen los ciclos y el seguimiento recursivo; el cupo de pendientes es un join de un nivel. EDGE-022-007 pasa a "rechazar fusionar con un grupo ya fusionado".
- Tablas: `suggestions` con `group_id` al líder y campos de grupo (estado, prioridad, categoría, título público) en el líder. Puede quedarse en dos tablas (`suggestions`, `suggestion_operators`). La decisión es de `/architect`; el ahorro es de una tabla y de la lógica de cadenas.

### P2 · Simplificaciones de bloque (recomendadas, sin cambiar requisitos de Neo)

**H-08 · Términos «Manada» (AD-22-03, T3242..T3246).** Tres copias (`web/terms.ts`, `admin/terms.ts` y la constante del servidor) con prueba de paridad. Propuesta: un único módulo compartido (`src/domain/shared/terms.ts`, al lado de `date-utils.ts`, que ya es precedente de uso compartido), importado desde web, admin y servidor. Se elimina la prueba de paridad y las dos copias. Verificar contra INV-ARCH antes de cambiar (lo confirma `/architect`).
- Tareas de copy: T3243..T3246 (4) pueden ser dos lotes (pantallas web; admin + servidor).

**H-09 · Parámetros de catálogo (AD-22-10).** Quedan 10 en el núcleo (12 menos los 2 de `ai.vet.*`). Mantener todos: son costo o interruptor. `ai.embedding_model` solo se usa en F2; si F2 se difiere, sale con él.

**H-10 · Caché de «Acerca de» (T3235, REQ-PUL22-004).** Propone SWR en memoria (`swr-cache`, 021), `ETag` y `Cache-Control` con revalidación. Son dos capas. Basta con `swr-cache` más el `ETag` que ya existe en `admin/about-api.ts`. Quitar el cambio de `Cache-Control` si no es necesario para la prueba de EDGE-022-002.

**H-11 · Diseño `/sati` redundante.** T3221 (selector de foto en `PetForm`) puede reutilizar el componente de recorte del avatar de edición (T3223 ya lo dice): prescindible. T3248 (revisión de «Manada» en pantalla) puede fundirse con la revisión humana T3251. T3260 (chat) y T3302 (sugerencias) se mantienen.

**H-12 · Tareas partidas sin necesidad.**
- Bloque A: T3211 (rojo) y T3213 (cobertura de cada fallo) se pueden fundir en una tarea roja con todas las aserciones.
- Bloque C: T3230 (inventario) puede fundirse con T3231; T3232..T3235 (cuatro cambios pequeños) pueden ser un solo `[IMPL]` con cuatro sub-puntos.
- Bloque F: T3314 propone un campo `orden` de operadores (no está en REQ-SUG22-003). Quitarlo, ordenar por nombre.
- Retención (T3316, REQ-SUG22-012): fijar 12 meses como constante, no como parámetro. Autor con `ON DELETE SET NULL` en lugar de borrado en cascada manual. Consultar a Neo si el valor parametrizable es imprescindible.

**H-13 · Bloque A (#157).** No es alcance: T3210..T3217 son correctos y el contrato `admin-profile` no cambia. Solo se sugiere la fusión de H-12. T3216 es condicional (solo si la causa es de datos).

### P3 · Aceptado, sin cambio

- Bloque B (#154) en dos pasos (AD-22-02): correcto y sin contrato nuevo.
- Bloque C sin contratos: correcto.
- F1 sin IA como núcleo: correcto, es el corte D22-07 que protege la entrega.
- Dos migraciones por motor en E (`ai_usage`, `ai_consents`) y dos en F (`suggestion_*`): aceptable, aditivas.
- Terms en el servidor: la constante separada solo sobra si se acepta H-08.

## 3. Qué queda en el núcleo A..E + F1 + F2

| Bloque | Tareas | Contratos | Notas |
|---|---|---|---|
| A (#157) | T3210..T3217 | ninguno | Hotfix independiente. H-12 funde T3211 y T3213. |
| B (#154) | T3220..T3227 | ninguno | Sin contrato. Quitar T3221 (H-11). |
| C (#155) | T3230..T3238 | ninguno | Fusionar IMPL (H-12, H-10). |
| D (#151) | T3240..T3251 | ninguno | Un módulo de términos (H-08). |
| E (#27) | T3260..T3275 | `ai-assistant` 0.1.0 | Cuotas simplificadas (H-04, H-05, H-06). |
| F0..F1 (#34) | T3300..T3318 | `suggestions` 0.1.0 | Sin cadenas de fusión (H-07). Operadores sin orden (H-12). |
| F2 (#34) | T3330..T3334 | (mismo) | Sin barrido ni reclasificar (H-03). |
| Cierre | T3400..T3407 | — | Cierre con 022 sin G (H-01). |

**Fuera del núcleo (diferido, según Neo):** F3 (adjunto de captura, sin tareas en `tasks.md`), asistente junto a Escena (D22-05 B, no aparece), rol veterinario con cuenta (D22-06 B, no aparece), Bloque G completo (T3380..T3387) y el contrato `ai-assistant` 0.2.0.

## 4. Cambios sugeridos para /architect

1. Retirar G de `tasks.md`, `spec.md`, `plan.md` y `contracts/README.md` (o moverlo a sección "Diferido"). Ver H-01.
2. Mantener 2 contratos (`ai-assistant` 0.1.0, `suggestions` 0.1.0). Reducir endpoints (H-02): quitar `ERR-AI-QUESTION-INVALID` por `ERR-SCHEMA-VALIDATION-FAILED`; fusionar consentimiento; `suggestions/public` en lugar de config + roadmap.
3. Reescribir INV-022-006 y REQ-SUG22-004 sin "marcada para reintento" y eliminar T3332 y el botón «Reclasificar» (H-03). Decisión de Neo si se quiere mantener el barrido.
4. Fundir REQ-IAD22-010 en REQ-IAD22-003 (H-05).
5. Eliminar de AD-22-05 la lista de patrones y el filtro de eco (H-06); mover esos casos al corpus de T3272.
6. Simplificar REQ-IAD22-011: quitar "alta reciente" y "reserva mínima" a diferido; pedir a Neo la aceptación del riesgo residual (H-04).
7. F1: fusión de un solo nivel, sin cadenas ni ciclos; ajustar EDGE-022-007 y AD-22-07 (H-07).
8. Módulo único de términos en `src/domain/shared/terms.ts` (H-08), previa verificación de INV-ARCH.
9. Fundir tareas según H-12 y retirar T3221, T3248 (en T3251) y el `orden` de operadores.
10. Actualizar AD-22-10 (10 parámetros en el núcleo) y los oráculos de conteo de T3267 y T3312.

## 5. Decisiones que no tomo yo (Neo, Nivel 2 o producto)

- Aceptar o no el riesgo residual de H-04 (sin "alta reciente" ni "reserva mínima").
- Mantener o no el barrido de reintento de F2 (H-03).
- Fijar retención de 12 meses como constante o parámetro (H-12).
- Confirmar que G queda diferido de forma explícita en la firma de T3207.

## 6. Bitácora de cierre

- Sin cambios en `specs/` ni `src/`.
- Sin commit, sin push, sin `[x]`.
- Única escritura en disco: este informe y las entradas de `claude/log-mifune.md` y `claude/registro-proceso-argos.md`.
