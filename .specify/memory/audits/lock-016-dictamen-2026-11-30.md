# Dictamen /lock (EDGE, devil's advocate) — Feature 016 Centro de Notificaciones Tipi

- **Fecha**: 2026-11-30
- **Rol**: `/lock` (Commander Lock), modo lectura. Ningún archivo de `src/`, `tests/`, contratos ni `specs/` se modificó. Sin commit ni push.
- **Tareas cubiertas**: T2204 (`/lock` sobre `EDGE-016-001..024`) y T2230 (`/trinity` + `/lock` de Bloque C, parte `/lock`).
- **Estado de la feature**: `DRAFT`. No hay código de producto de notificaciones (`grep -ril notification src/` vacío). El dictamen recae sobre `spec.md`, `plan.md`, `data-model.md`, `tasks.md` y `contracts/`.
- **Fuentes leídas**: `spec.md`, `plan.md`, `tasks.md`, `data-model.md`, `contracts/openapi/notifications.openapi.yaml`, `claude/entorno-y-lecciones.md`, `~/.claude/skills/lock/SKILL.md`. Código de referencia: `src/infrastructure/persistence/postgres/postgres-unit-of-work.ts` (candado asesor global), `src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts` (`BEGIN IMMEDIATE`), `src/infrastructure/persistence/memory/in-memory-unit-of-work.ts` (borrador transaccional).

## 1. Veredicto en claro

El diseño es sólido en lo estructural (emisión en la misma transacción, idempotencia por `dedupe_key`, destino enumerado, lista blanca de `params`). Los fallos que quedan son **de definición**, no de implementación: tres claves de emisión o de resolución están mal definidas y producen avisos erróneos (resucitados, colapsados o huérfanos). Hasta corregirlos, T2221 y T2231 no deben escribirse sobre la spec actual, porque las pruebas heredarían los mismos vacíos.

Recuento: **5 ALTA**, **9 MEDIA**, **2 BAJA** en hallazgos propios. Además, **6 puntos verificados como mitigados** (sección 4), que no son hallazgos.

## 2. Hallazgos

Formato: escenario reproducible (Input + Estado → Fallo), fuente en disco, mitigación determinista y prueba sugerida.

### ALTA

**L16-01 — La resolución por ancla colapsa solicitudes distintas (REQ-EMI16-007, ADR-016-05).**
- Input + Estado: U es titular de P1 y P2. Dos `OWNER_REQUEST_PENDING` (una por mascota) apuntan ambas a `SOLICITUDES` con `target_ref = 'aprobaciones'` (spec, tabla de catálogo; `data-model`: `target_ref` puede ser ancla).
- Fallo: al aprobar la solicitud de P1, `resolveByTarget(target_kind, target_ref)` marca leída también la de P2. U ve «Sin novedades» con una solicitud de P2 todavía abierta.
- Causa: `resolveByTarget` resuelve por tipo de destino y no por el origen concreto.
- Mitigación: persistir `source_id` (UUID de la solicitud o del registro origen) y resolver por `source_id`, no por ancla. El ancla queda solo para navegación.
- Prueba: añadir a T2231 (4) y a T2272. Propuesta de EDGE-016-025.

**L16-02 — «Pendiente de acción» se deriva de `read_at`, no del estado de la fuente (REQ-NOT16-003, Q16-05, REQ-EMI16-007).**
- Input + Estado: U abre un aviso `ACTION_REQUIRED` de una solicitud que sigue pendiente.
- Fallo: `read_at` se fija al abrir, el aviso sale de «Pendientes de acción» y el icono puede pasar a «sin novedades». La solicitud solo sigue visible en `/solicitudes`. La sección de la bandeja y el icono dejan de reflejar la acción real.
- Contradicción interna: la spec llama «pendiente» a algo que se apaga al abrirlo. Q16-05 A dice «conserva los pendientes … hasta que se resuelvan **o se abran**», lo que confirma el efecto, pero choca con el nombre de la sección y con «el icono sigue “con novedades” mientras haya algo que exige acción».
- Mitigación: definir pendiente = `ACTION_REQUIRED` cuya fuente sigue abierta (no solo no leída). Esto debe ser decisión de Neo en Q16-05, no un detalle de `/keymaker`.
- Prueba: EDGE-016-026 propuesto.

**L16-03 — Avisos huérfanos: `pet_id` y `household_id` son opcionales aun cuando el aviso nombra una mascota (data-model, Bloque B; EDGE-016-002/003).**
- Input + Estado: `CHIP_CLAIM_RECEIVED` tiene `target_kind = SOLICITUDES#disputas`, así que no tiene `pet_id` por destino. El `params` lleva `petName`. Se elimina la mascota P.
- Fallo: la cascada por FK no alcanza la fila (`pet_id = NULL`). La fila persiste con el nombre de la mascota, cuenta en el badge y apunta a un destino inexistente. Lo mismo para `OWNER_REQUEST_PENDING` de eliminar/transferir mascota y para cualquier aviso de solicitud sobre una mascota que luego se borra.
- Mitigación: regla de dominio y `CHECK` de coherencia: si el `type` lleva `petName`, `pet_id` es obligatorio; si lleva contexto de hogar, `household_id` es obligatorio. Paridad en memoria, SQLite y PG (T2221).
- Prueba: T2281 (4) debe cubrir avisos de solicitud además de los de Modo Cuidador. Propuesta de EDGE-016-027.

**L16-04 — `actorLabel` de terceros sobrevive a la eliminación de la cuenta del actor (EDGE-016-004, REQ-RET16-003, data-model «No se guarda `actor_user_id`»).**
- Input + Estado: U1 y U2 son miembros del mismo hogar. U2 registra una toma, así que U1 recibe `actorLabel = nombre de U2`. U2 elimina su cuenta.
- Fallo: la cascada borra las filas donde U2 es **destinatario**, pero las filas de U1 con el nombre de U2 persisten hasta 60 días (Q16-01 A). Nombre de una persona que ya no está en el sistema, en la bandeja de otra persona. Sin `actor_user_id` no hay forma de localizarlas por FK.
- Impacto: minimización y supresión de datos de tercero (revisar con el dictamen de `/rama`, T2203, sin asumir la norma aquí).
- Mitigación: `actor_user_id` nullable con `ON DELETE SET NULL` y, al eliminar cuenta o salir de hogar, borrado o anonimización de `params.actorLabel` por actor. Alternativa: no persistir nombres de actor y usar etiqueta genérica.
- Prueba: EDGE-016-028 propuesto. Coordinar con L16-15.

**L16-05 — Reemisión tras purga y clave de ocurrencia sin definir (ADR-016-04, REQ-EMI16-008, EDGE-016-018, Q16-09).**
- La clave `CARE_ROUTINE_OVERDUE:<petId>:<ocurrencia>` no define `ocurrencia`. Dos lecturas posibles, ambas malas:
  - (a) `ocurrencia` = `due_at` de la ocurrencia. Input: rutina vencida hace 90 días, sin marcar. Día 1 el barrido emite (no leída). Día 61 la purga borra la fila (60 días desde `created_at`). Día 62 el barrido ve la misma ocurrencia vencida, la clave ya no existe, se inserta y se **re-notifica**.
  - (b) `ocurrencia` = día del barrido. Fallo: un aviso nuevo cada día por cada rutina vencida. Viola «una vez» y el dedupe no lo impide.
- Mitigación: definir `ocurrencia = due_at` y guardar marca de emisión (tombstone) no purgable con la fila, o limitar el barrido a una ventana menor que la retención. Se necesita watermark por rutina para no escanear todo en cada pasada (ver L16-08).
- Prueba: EDGE-016-029 propuesto (el barrido tras purga no recrea aviso).

### MEDIA

**L16-06 — Clave de vacuna sin fecha (`VACCINE_DUE_SOON:<registro>:<umbral>`).** Input: se edita la fecha de la vacuna a otra futura. Fallo: la clave es la misma, no hay aviso nuevo para la fecha real. Mitigación: incluir la fecha de vencimiento en la clave. Propuesta EDGE-016-030.

**L16-07 — Contador desincronizado por respuestas fuera de orden (REQ-NOT16-004, Q16-07 A).** Input: un `GET summary` del poll de T0 queda en vuelo; el usuario marca leída en T1; la respuesta del poll llega después con el conteo antiguo. Fallo: el icono vuelve a «N sin leer» hasta el siguiente ciclo de 60 s. Mitigación: secuencia por petición o `AbortController`; solo se aplica la respuesta de la última petición emitida, y la mutación de lectura actualiza el estado local. Prueba: T2272 (6) y EDGE-016-031 propuesto.

**L16-08 — El barrido puede bloquear las escrituras de los usuarios (verificado en `postgres-unit-of-work.ts`).** Toda transacción de escritura toma `pg_advisory_xact_lock` global, con `lock_timeout` de 10 s. Input: el barrido o la purga corren todos los lotes en una sola transacción. Fallo: las mutaciones de usuario agotan el `lock_timeout` (SQLSTATE 55P03). Además, con Q16-13 B (cron cada 15 min) el barrido se ejecuta cuatro veces más por hora sobre todo el universo, lo que hace el coste O(total). Mitigación: una transacción por lote (≤ `NOTIFICATION_PURGE_BATCH`), barrido incremental con watermark, y límite de tiempo por paso. Prueba: EDGE-016-032 propuesto. Verificar en T2234 y T2282 que cada lote usa su propia UoW (`maintenance-use-cases.ts` no se comprobó línea a línea).

**L16-09 — La purga borra avisos de acción abiertos (Q16-01 A se aplica a todas las categorías).** Input: solicitud `ACTION_REQUIRED` sin resolver, no leída durante 60 días. Fallo: la fila se purga. La solicitud sigue en `/solicitudes`, pero el icono y el conteo pierden la señal de acción. Mitigación: excluir de la purga los `ACTION_REQUIRED` con fuente abierta (depende de L16-02). Propuesta EDGE-016-033.

**L16-10 — El resumen cuenta avisos cuyo destino ya no es accesible.** Deriva de L16-03. `INV-NOT16-002` revalida el acceso solo al servir el destino, no en `GET summary`. Input: U pierde acceso a P, la fila aún existe. Fallo: el badge dice «N sin leer» y al abrir el aviso aparece «Ya no tienes acceso». Mitigación: el resumen y el listado filtran por acceso vigente. Propuesta EDGE-016-036.

**L16-11 — Lectura de un aviso purgado o eliminado (openapi `/read`).** La spec define 404 para ajeno o inexistente, y EDGE-016-005 exige idempotencia. Input: doble clic mientras la purga borra la fila. Fallo: la UI recibe error en una acción idempotente. Mitigación: definir la respuesta para id purgado (200 sin cambios o 204) y que el cliente lo trate como éxito, sin que deje de ser un 404 uniforme para ajenos. Propuesta EDGE-016-037. Severidad MEDIA por la UX de error, sin impacto de seguridad.

**L16-12 — Contraste y técnica del icono Tipi (REQ-NOT16-008, NFR-016-001, EDGE-016-022; SVG verificados en el zip).**
- Punto `#F26B1D`: contraste calculado ≈ 3,05:1 sobre blanco puro y ≈ 2,6:1 sobre `#EEEEEE`. Por debajo de 3:1 en cualquier fondo que no sea blanco puro. El punto es el único indicador de «novedades» además de la insignia, así que el fallo es relevante.
- Trazo `currentColor`: en `<img>` no se hereda. Sobre tema oscuro el trazo sale negro y sobre fondo oscuro es casi invisible (contraste ≈ 1:1).
- Modo inline: el gradiente tiene `id="llama"` fijo. Si el icono aparece dos veces en la página hay ids duplicados, y el namespacing de ids choca con «sin modificar» (`Q16-03`).
- Mitigación: `/sati` debe decidir y medir. Opciones: (a) variante inline con ids únicos documentada como transformación; (b) dos SVG por tema; (c) contorno de contraste en CSS. Añadir prueba de contraste en claro y oscuro a T2272. Propuesta EDGE-016-035.

**L16-13 — Integridad de los activos (zip ausente o alterado).** El archivo `tipi-notificacion-final.zip` está en la raíz **sin versionar** (`git ls-files` no lo lista, no está ignorado). La spec no registra hash. Contenido verificado: dos SVG de 24×24 con `role="img"`, sin `<script>`, sin `<image>` externa, sin `<foreignObject>`. Hashes SHA-256 de referencia:
- `tipi-notificacion-final.zip` = `f08be0e1d452c79d09ba8b03a024a4649e0e3f90c76bcbc0155f508b8bdb56e9`
- `tipi-notif-con-novedades.svg` = `657f13b23aed443addbbd3b16eb9c548437502fc8405ce6a978e4f95231204b2`
- `tipi-notif-sin-novedades.svg` = `f4447dee061405b9ca6032494d699ee4b742d3bfd9fea9e535dd7bf27b45eac2`

Riesgo: en otro clon o tras una limpieza del directorio raíz, T2273 no puede copiar y no hay forma de comprobar que el SVG es el aprobado. Mitigación: T2273 verifica los hashes antes de copiar; Neo confirma los hashes en T2270 y decide si el zip se versiona. Prueba: script de verificación de hash en T2276.

**L16-14 — Cuentas no `ACTIVE` pueden recibir filas en la emisión (EDGE-016-020).** Este punto es sobre todo de cobertura: EDGE-016-020 aparece solo en T2221 (API), no en T2231 (emisión). Un usuario `PENDING` o `REJECTED` podría recibir una fila en la emisión y verla cuando pase a `ACTIVE`. Mitigación: el emisor excluye cuentas no `ACTIVE` además de la API. Propuesta EDGE-016-038.

**L16-15 — `actorLabel` es texto libre del titular (Q16-10 A, INV-NOT16-001).** El titular puede escribir cualquier etiqueta de enlace temporal. Input: etiqueta «Chip 982000123456789». Fallo: el microchip completo entra en `params`, lo que `INV-NOT16-001` prohíbe. La lista blanca no valida el contenido de los valores. Mitigación: validar formato de `actorLabel` (longitud máxima y rechazo de secuencias de dígitos ≥ 7 o de patrones de teléfono) o usar etiqueta cerrada (Q16-10 B). Prueba: EDGE-016-034 propuesto.

### BAJA

**L16-16 — Lectura tras purga y `read-all` concurrente.** Verificado seguro por diseño (escrituras serializadas, `read-all` marca solo lo existente). Solo requiere documentar la respuesta de L16-11.

**L16-17 — Desfase del cron entre entornos.** Con Q16-13 B, Cloud Scheduler corre cada 15 min pero la instancia SQLite local sigue con `scheduleMaintenance` cada 24 h. Las pruebas locales no reproducen la cadencia de producción. Documentar en `quickstart.md` §G.

## 3. Cobertura de EDGE-016-001..024 contra la spec

Todos los EDGE aparecen en `spec.md` y tienen al menos una tarea. La tabla indica si la **definición** basta para que el test sea determinista.

| EDGE | Estado | Nota |
|---|---|---|
| 001 | OK | Bandeja vacía. |
| 002, 003, 004 | Insuficiente | Cubren solo el destinatario. Ver L16-03, L16-04. |
| 005 | OK | Idempotencia de `read`. Ver L16-11 para purga. |
| 006 | Insuficiente | Depende de la resolución por ancla. Ver L16-01, L16-02. |
| 007 | Insuficiente | La clave no define ocurrencia. Ver L16-05. |
| 008 | OK | Ventana de coalescencia por clave `QR_SCANNED:<tarjeta>:<ventana>`. Requiere que la ventana sea un bucket fijo, no «60 min desde el primero». Precisarlo. |
| 009 | OK | Sin relleno al reactivar. |
| 010 | OK (mitigado) | Ver sección 4. |
| 011 | OK | `99+` y nombre accesible. |
| 012 | OK | Keyset estable ante purga. Ver sección 4. |
| 013 | OK | `422 ERR-NOT16-INVALID-CURSOR`. |
| 014 | Insuficiente | Badge cuenta inaccesibles. Ver L16-10. |
| 015 | OK | `QR_SCANNED` sin datos del escáner. |
| 016 | Insuficiente | `actorLabel` libre. Ver L16-15. |
| 017 | Insuficiente | Erasure y `N-1`. Ver L16-04 y Q16-10. |
| 018 | Insuficiente | Reintento OK. Barrido sin cota de transacción y sin clave de ocurrencia. Ver L16-05, L16-08. |
| 019 | OK | Hora en `America/Bogota` desde UTC. |
| 020 | Gap de cobertura | Sin prueba en emisión. Ver L16-14. |
| 021 | OK | Una fila por (destinatario, evento). |
| 022 | Insuficiente | Sin prueba de contraste ni de id duplicado. Ver L16-12. |
| 023 | OK | Escape y foco. |
| 024 | OK | Revierte en cliente. |

## 4. Puntos verificados como mitigados (no son hallazgos)

- **Concurrencia en emisión y preferencias (EDGE-016-010)**: las escrituras en PostgreSQL toman `pg_advisory_xact_lock` global tras `BEGIN`, y SQLite usa `BEGIN IMMEDIATE`. La preferencia leída dentro del `work` queda serializada con el `PUT` de preferencias. Condición: que T2253 lea la preferencia dentro de la UoW de la mutación.
- **Carrera entre emisión y salida o remoción de miembro**: serializada por el mismo candado. Condición: que nunca se decidan destinatarios leyendo fuera de la UoW.
- **Atomicidad (REQ-EMI16-006)**: existe rollback en los tres motores. Memoria usa borrador con `faultInjector`, SQLite hace `ROLLBACK`, PG hace `ROLLBACK` con la convención C-6. Condición: los casos de uso de QR y de enlace temporal deben correr dentro de UoW (verificar en T2232 y T2242).
- **Reintentos y ráfagas (EDGE-016-007, 018)**: `UNIQUE (recipient_user_id, dedupe_key)` con `ON CONFLICT DO NOTHING`. Condición: la memoria respeta la misma unicidad (T2221, paridad). Sujeto a L16-05 y L16-06 en cuanto a la definición de clave.
- **Paginación keyset con purga concurrente (EDGE-016-012)**: el cursor `(created_at, id)` no depende de que la fila siga existiendo, así que una fila purgada entre páginas no provoca duplicados ni saltos.
- **Doble lectura (EDGE-016-005)**: el openapi define `read_at` estable en lecturas repetidas.

## 5. Mandatos propuestos (sin aplicar)

Estos cambios son para `/architect` (Caso B, `MAX_HOPS = 2`), que los incorporará a `spec.md` y `data-model.md`. Este dictamen no toca esos archivos.

1. **Clave de origen**: `source_id` en `notifications`; `resolveByTarget` resuelve por `source_id` (L16-01).
2. **Pendiente**: definido por fuente abierta, no por `read_at` (L16-02). Decisión de Neo sobre Q16-05.
3. **Coherencia de referencia**: `pet_id` y `household_id` obligatorios cuando el `type` lleva el contexto (L16-03).
4. **Actor**: `actor_user_id` con `SET NULL` y borrado de `actorLabel` al eliminar cuenta o salir (L16-04). Validar con `/rama` (T2203).
5. **Claves**: `CARE_ROUTINE_OVERDUE` con `ocurrencia = due_at` y tombstone no purgable (L16-05); `VACCINE_DUE_SOON` incluye fecha (L16-06).
6. **Barrido**: una UoW por lote, watermark y límite de tiempo (L16-08).
7. **Purga**: excluye `ACTION_REQUIRED` abiertos (L16-09).
8. **Resumen**: filtra por acceso vigente (L16-10).
9. **Lectura purgada**: respuesta definida (L16-11).
10. **Icono**: decisión de `/sati` con medición de contraste y variante de id (L16-12). Hashes del zip en T2270 y T2273 (L16-13).
11. **`actorLabel`**: validación de contenido (L16-15).

Nuevos EDGE propuestos (numeración provisional, para que `/architect` la confirme): EDGE-016-025 (resolución por origen), 026 (pendiente por fuente abierta), 027 (aviso de solicitud sobre mascota eliminada), 028 (actor eliminado), 029 (sin recreación tras purga), 030 (fecha de vacuna editada), 031 (respuesta de contador antigua), 032 (barrido sin bloquear escritores), 033 (purga de acción abierta), 034 (`actorLabel` con microchip o teléfono), 035 (contraste del punto y id de gradiente), 036 (contador con acceso vigente), 037 (lectura de aviso purgado), 038 (emisión a cuenta no `ACTIVE`).

Tareas a revisar: T2221 y T2231 (pruebas), T2232 y T2253 (emisión y UoW), T2234 y T2282 (barrido y purga), T2272 (cliente), T2273 y T2276 (activos). Ninguna tarea se marca `[x]`.

## 6. Decisiones que requieren a Neo

- **Q16-05**: qué significa «pendiente de acción» cuando el usuario abre el aviso (L16-02).
- **Q16-01**: si `ACTION_REQUIRED` abierta se purga (L16-09).
- **Q16-10**: `actorLabel` libre o cerrado, y erasure del actor (L16-04, L16-15).
- **Q16-13**: el cron cada 15 min aumenta el coste del barrido y exige el watermark de L16-08.
- **Q16-03 / T2270**: confirmar los SHA-256 de la sección 2 (L16-13).

## 7. Límites de este dictamen

- Es un análisis de diseño sobre documentos `DRAFT`. No reproduce fallos en ejecución porque no hay código de la feature.
- No se leyó línea a línea `maintenance-use-cases.ts` ni los casos de uso de QR y de enlace temporal. Las condiciones de la sección 4 quedan para la verificación de T2232, T2242 y T2282.
- Las cifras de contraste son cálculos de luminancia relativa sobre los colores declarados; deben confirmarse con la herramienta de `/sati`.
- La referencia normativa de la supresión de datos de terceros (L16-04) requiere dictamen de `/rama`.
