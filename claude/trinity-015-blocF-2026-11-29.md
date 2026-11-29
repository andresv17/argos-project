# Acta Trinity — Bloque F (#91, Gobernanza /admin) — Feature 015 — T2070

- Fecha: 2026-11-29 · Rama 015-invitaciones-cuidador-qr-admin · Solo lectura sobre src/tests/contracts (acta única escrita a disco; sin git). Dictamen previo a código: no existe aún código de las rutas de gobernanza; lo no verificable en código queda como prueba roja obligatoria (T2073).
- Fuentes: `tasks.md` T2070..T2082; `contracts/openapi/admin-governance.openapi.yaml` (APPROVED), `schemas/admin-governance.schema.json`, `state-machines/admin-solo-arbitration.machine.json` (`STATE-ADMSOLO15-001` 0.2.0 APPROVED), `errors/error-catalog.json`; spec REQ-ADM15-001..004, INV-ADM15-001..006, EDGE-015-050..054; decisiones `Q15-09..11`, `D4`, `D8`; base vigente `assertStepUpGrant` / `admin-stepup-store.ts` (012).
- Nota de acta: `tasks.md` T2070 pide el acta en `.specify/memory/audits/trinity-015-bloqueF-<fecha>.md`; por orden de Morpheus se escribe aquí. Morpheus decide si la copia al ruta de auditoría.

## Veredicto: CUMPLE CON RESERVAS (0 BLOQUEANTE · 0 ALTA · 4 MEDIA · 4 BAJA · 2 INFO). Sin bloqueantes Nivel 2.

El diseño es sólido: acciones de step-up propias ligadas a `(adminId, targetId, acción)`, desenlace sellado, doble step-up, cancelación como sentido seguro, orden de comprobaciones 403→401→403 rol→403 step-up→404→422→409→429 y bloqueo de gobernanza común. Las reservas son precisiones de contrato (Nivel 1, `/architect` Caso B) y pruebas obligatorias para T2073.

## 1. Modelo de amenazas

| Amenaza | Vector | Control exigido |
|---|---|---|
| A1 Escalada por la vía solitaria | OPERATOR/SUPPORT o usuario normal llama a enable/execute/cancel/lecturas | Solo SUPER_ADMIN raíz; raíz derivado en servidor de `admin_identities`, nunca de cuerpo/cabecera |
| A2 Reuso/confusión de step-up | Grant de `enable_solo` usado para `execute_solo`, otra disputa, otro admin; replay; carrera de doble envío | Grant (adminId, targetId, acción), un solo uso, atómico, 5 min |
| A3 Auto-arbitraje | Raíz titular o con `person_id` coincidente con una parte | Parte por cuenta **y** `person_id`, falla cerrado, revalidado al ejecutar |
| A4 Acortar/eludir ventana | Ejecutar antes de 120 h; reenviar `executesAfter`; reloj | Instante solo del servidor, persistido al habilitar |
| A5 Cambio de desenlace | Mutar `outcome` entre habilitar y ejecutar | Sellado; ejecución sin parámetro de desenlace |
| A6 Oscilación / Sybil | Alternar `person_id`, invitar y desactivar admins para reabrir habilitaciones o fabricar dual | Tope por disputa conservado; solo sesión Google verificada cuenta; comparación normalizada |
| A7 CSRF | Mutación desde sitio ajeno con cookie de `/admin` | `X-Argos-Request` + SameSite=Strict + Path=/api/admin |
| A8 Enumeración | Distinguir disputa/admin/person_id existente por códigos, textos o tiempos | 403 antes de 404 para no-raíz; 404 uniforme; 409 sin poseedor |
| A9 Fuga en logs/auditoría | `person_id` completo, grant, motivo libre, cookie | Redacción por campo y por forma; máscara solo si longitud ≥ 24 |
| A10 Fuerza bruta / DoS | Reverificación de step-up, sondeo de `person_id`, spam de habilitar/cancelar | Límites por admin e IP, antes de la verificación costosa |
| A11 Manipulación del parámetro | Valor fuera de rango, no entero, DB manipulada, bajar el piso para disparar disputas | Rango en servidor + clamp al leer + motivo al bajar |

## 2. Hallazgos

### MEDIA
- **M-1 — Contradicción de visibilidad del `person_id`.** `admin-governance.openapi.yaml` (listAdministratorPersons) dice «siempre enmascarado»; spec REQ-ADM15-002 dice «el valor completo solo al SUPER_ADMIN raíz»; `INV-ADM15-006` dice «ninguna vista… muestra más del 25 %». Recomendación (Caso B a `/architect`, Nivel 1): el valor completo aparece **una sola vez**, en la respuesta de la operación que lo fija («Generar»/PUT), y toda lectura posterior va enmascarada. Hasta aclararlo, T2073 prueba la lectura más estricta (enmascarada siempre).
- **M-2 — Límite 429 al final del orden de comprobaciones.** El contrato ordena `…→409→429`. Para `createGovernanceStepUp` (reverifica identidad) el límite debe aplicarse **antes** de la reverificación y contar intentos fallidos; si va al final, la reverificación es un oráculo de fuerza bruta y un vector de DoS. Recomendación: límite por admin+IP antes de la reverificación en step-up y en `PUT person-id`; el resto puede conservar el orden. Caso B a `/architect` (aclaración de contrato, sin código nuevo de catálogo).
- **M-3 — Definición de «parte del conflicto» incompleta.** La regla cubre cuentas implicadas (solicitante y target). Recomendación: parte = solicitante, target y **todos los titulares vigentes de la mascota**, por `users.id` y por `person_id`, comparación normalizada, falla cerrado si el mapeo no se puede determinar, evaluada al habilitar **y de nuevo al ejecutar** (el `person_id` puede cambiar en 120 h). Si Neo/Architect prefieren el alcance estricto del spec, documentar. Sin decisión Nivel 2: la opción recomendada es la amplia.
- **M-4 — Normalización de `person_id` para unicidad y parte.** El formato `^[A-Za-z0-9_-]{8,64}$` es sensible a mayúsculas: `AbC…` y `abc…` serían dos «personas» (evasión de `dual` y de parte-del-conflicto, EDGE-015-050). Recomendación: unicidad y comparaciones por forma canónica (minúsculas); el valor se conserva como se escribió. Con el índice `UNIQUE` parcial heredado de `0037/0033` esto implica índice sobre `lower(person_id)` (SQLite y PostgreSQL con paridad). Caso B a `/architect` y `/rama` (T2071).

### BAJA
- **B-1** `listAdministratorPersons` revela a quien lo lee el conteo de administradores con `person_id`; está limitado al raíz (correcto). Prueba de 403 para OPERATOR/SUPPORT con la misma respuesta que ante cualquier recurso inexistente.
- **B-2** El grant de step-up debe ligarse además a la **sesión de admin** emisora (id de sesión, no solo `adminId`); no es explícito en el contrato. Defensa en profundidad contra un grant filtrado desde otra sesión del mismo admin.
- **B-3** Almacén de grants y limitadores en memoria (`admin-stepup-store.ts`): con varias instancias falla cerrado (403 y se pide otro grant), y los límites son por instancia. Ya cubierto por la nota de despliegue de T2100 (`/link`, H-20); no es regresión.
- **B-4** Cancelar sin step-up (H-12) puede ser un DoS de una sesión robada (cancelar legítimas). Aceptable por el sentido seguro; compensar con auditoría y límite de tasa propio. La re-habilitación sí exige step-up y consume el tope de 2.

### INFO
- **I-1** Riesgo Sybil/dual por cuentas y no por personas: residual aceptado por Neo (`D4`). Los controles de esta acta (M-4, solo sesión Google verificada) lo acotan, no lo eliminan.
- **I-2** Con un único administrador toda la autoridad es una persona; la vía solitaria con 120 h, doble step-up, cancelación y auditoría es la compensación aprobada (Q15-10 = B).

## 3. Invariantes de seguridad que `/keymaker` debe probar en T2073 (pruebas rojas, ID `TRI-F-nn`)

### Autoridad y roles (A1; INV-ADM15-002)
- **TRI-F-01** `enableSoloArbitration`, `executeSoloArbitration`, `cancelSoloArbitration`, `getSoloArbitration`, `listAdministratorPersons`, `setAdministratorPersonId`, `createGovernanceStepUp`: `OPERATOR`, `SUPPORT`, usuario normal y sin sesión reciben 403/401 según el orden del contrato; ningún permiso nuevo en la matriz de 011/012 (regresión de matriz completa).
- **TRI-F-02** La identidad «raíz» se resuelve en servidor desde `admin_identities`; un cuerpo, cabecera o parámetro que declare rol/raíz/`adminId` no cambia el resultado (mass assignment: cuerpos con `additionalProperties:false` → 422 ante campos extra como `adminId`, `executesAfter`, `outcome` en execute, `person_id` ajeno).
- **TRI-F-03** El rol y el estado activo se revalidan en cada petición y al consumir el grant: un admin degradado o desactivado entre emitir y usar el grant recibe 403 y el grant no surte efecto.
- **TRI-F-04** `OPERATOR` edita el parámetro; no gestiona `person_id` ni habilita el arbitraje; `SUPPORT` no edita el parámetro (INV-ADM15-002).

### Step-up (A2; INV-ADM15-003/004)
- **TRI-F-05** Matriz de rechazo del `StepUpGrant`, todas con 403 genérico de `/admin` **sin código de catálogo** y cuerpo idéntico entre sí: grant de `enable_solo` en `execute_solo`; de `execute_solo` en `enable_solo`; de otra disputa; de `set_person_id` de otro `adminId`; reutilizado; vencido (5 min + 1 s con `ClockPort`); inexistente; de otra sesión (B-2); de otro admin.
- **TRI-F-06** Un solo uso atómico: dos peticiones simultáneas con el mismo grant → exactamente una procede (el efecto se aplica una vez). El grant se consume también cuando la precondición posterior falla (409/422): falla cerrada, hay que emitir otro.
- **TRI-F-07** Habilitar y ejecutar usan dos grants distintos (`enable_solo` ≠ `execute_solo`); no existe grant para `cancel_solo` y cancelar sin grant funciona con sesión + CSRF (H-12).
- **TRI-F-08** El identificador del grant es CSPRNG ≥ 128 bits, no aparece en URL, logs, auditoría ni respuestas de error.

### Desenlace, ventana y estado (A4, A5; INV-ADM15-003/005)
- **TRI-F-09** `outcome` ∈ {`REJECT`,`ADD_CO_OWNER`,`REQUEST_CHANGE_PRINCIPAL`}; otro valor → 422. Ejecutar aplica exactamente el sellado; el cuerpo de execute no acepta `outcome` (422 si llega). No hay vía para mutar `solo_outcome` sin cancelar (UPDATE directo vía API imposible; prueba de repositorio).
- **TRI-F-10** `solo_executes_after` = habilitación + 120 h, calculado por el servidor y persistido; a 119 h 59 min 59 s → `ERR-ADM15-SOLO-WINDOW-OPEN`; a 120 h exactas ejecuta; cambiar el parámetro o el reloj de la configuración después de habilitar no mueve la ventana ya sellada.
- **TRI-F-11** Tope `ADMIN_SOLO_ENABLES_PER_DISPUTE` = 2: la 3.ª habilitación → `ERR-ADM15-SOLO-LIMIT`, incluida la oscilación `SUPERSEDED_BY_DUAL` ↔ `BLOCKED` y el ciclo cancelar/rehabilitar (el contador se conserva en CANCELLED→BLOCKED y en DUAL_LOST).
- **TRI-F-12** Ejecutar una disputa ya ejecutada, cancelada, `MOOT` o `SUPERSEDED_BY_DUAL` → `ERR-ADM15-SOLO-NOT-AVAILABLE`, sin segundo efecto; `expectedVersion` desfasado → 409.
- **TRI-F-13** Solo `CHIP_APPROPRIATION` en `UNDER_REVIEW`; cualquier otra disputa/tipo/estado → mismo resultado no revelador (ver TRI-F-24).
- **TRI-F-14** Al ejecutar se revalidan bajo el bloqueo por mascota y el de gobernanza: `dual = false`, raíz con `person_id` propio, no-parte (TRI-F-15), target sigue siendo el sujeto, solicitudes selladas vigentes; si falla algo → `MOOT` o NOT-AVAILABLE, sin aplicar el desenlace parcialmente (atomicidad: todo o nada, auditoría incluida).

### Parte del conflicto y `person_id` (A3, A6; REQ-ADM15-004, EDGE-015-050/052/054)
- **TRI-F-15** El raíz que es cuenta solicitante, cuenta target o titular de la mascota queda bloqueado; también si su `person_id` coincide con el de alguna parte aunque la cuenta difiera; también por diferencia solo de mayúsculas (M-4); y si el mapeo `admin_identities`↔`users` no se puede determinar → bloquea (falla cerrado). Se prueba al habilitar y de nuevo al ejecutar tras cambiar el `person_id` entre ambos.
- **TRI-F-16** Raíz sin `person_id`: enable → NOT-AVAILABLE/bloqueada, indicador «falta tu `person_id`» en lectura, sin mensaje que revele los de otros (EDGE-015-054).
- **TRI-F-17** `setAdministratorPersonId`: solo raíz; step-up `set_person_id` ligado al `adminId` destino; formato `^[A-Za-z0-9_-]{8,64}$` (422 sin repetir el valor); motivo obligatorio al cambiar o quitar un valor existente; «Generar» con CSPRNG de 18 bytes → 24 caracteres base64url, dos generaciones consecutivas distintas, no `Math.random`.
- **TRI-F-18** Unicidad sin oráculo: `409 ERR-ADM15-PERSON-ID-TAKEN` con cuerpo, cabeceras y `instance` independientes de quién lo posee (propio, de otro activo, de invitado pendiente, de desactivado); mismo código/forma para colisión por mayúsculas; el mensaje no contiene el valor ni el poseedor. Comparación de tiempo de respuesta no distinguible por tamaño de diferencia (prueba de no-ramificación observable, mínimo igualdad de forma de respuesta).
- **TRI-F-19** Conteo `dual`: solo cuentan administradores con fila en `admin_identities` (sesión Google verificada), no desactivados, con `person_id` válido y **distinto en forma canónica**; invitaciones pendientes, desactivados y `person_id` duplicado por mayúsculas no cuentan. `dual` se evalúa en lectura y se repite bajo el bloqueo (EDGE-015-051, dos conexiones PostgreSQL: o gana EXECUTE_SOLO y la segunda activación no deshace el efecto aplicado, o gana la activación y EXECUTE_SOLO → NOT-AVAILABLE; nunca ambos efectos).
- **TRI-F-20** Las copias seudónimas congeladas (`resolved_by_person_id`) no se reescriben al cambiar un `person_id` (EDGE-015-052).

### CSRF y sesión (A7)
- **TRI-F-21** Toda mutación (`POST step-up`, `PUT person-id`, `POST enable`, `POST cancel`, `POST execute`, edición del parámetro) sin `X-Argos-Request` → 403 `ERR-AUTH-CSRF-REJECTED` **antes** de resolver sesión y sin efectos; con cookie de usuario normal (no `argos_admin_session`) no hay autoridad; la cookie de admin es `SameSite=Strict`, `Path=/api/admin`, `HttpOnly`, `Secure` en producción; ningún GET/HEAD/OPTIONS muta; todas las respuestas `Cache-Control: no-store`.

### Enumeración (A8)
- **TRI-F-22** Orden estricto: la respuesta de un no-raíz es idéntica (403) para disputa/admin existente e inexistente (el rol se comprueba antes que la existencia).
- **TRI-F-23** Para el raíz: `adminId` inexistente, desactivado o ajeno en `person-id`, y `disputeId` inexistente o de otro tipo/otro hogar, devuelven el mismo 404 byte a byte (cuerpo, cabeceras, `instance` constante).
- **TRI-F-24** Una disputa existente en estado incorrecto responde con el código de catálogo del contrato (NOT-AVAILABLE) sin filtrar datos de la disputa (nombres, `person_id`, otros admins) en el cuerpo del error.

### Logging y auditoría (A9; INV-ADM15-006)
- **TRI-F-25** Máscara: longitud ≥ 24 → `abc…xyz` (≤ 25 % del valor visible); longitud < 24 → ningún fragmento (solo «asignado»); probar longitudes 8, 23, 24, 64; el valor completo no aparece en auditoría, logs de acceso/error, mensajes 422/409, lecturas posteriores (M-1) ni en `listAdministratorPersons`.
- **TRI-F-26** `cloud-logging.ts`: añadir a la redacción `personId`, `person_id`, `stepUpGrantId`/`grantId`, `reason`/`motivo` (texto libre, puede contener datos personales) y la cookie de admin; prueba con objeto anidado y texto serializado; ni cuerpo ni valores de validación se repiten en errores.
- **TRI-F-27** Auditoría inmutable de enable/execute/cancel/set_person_id/parámetro: quién (`adminId`), `person_id` como copia seudónima, instantes, motivo, desenlace sellado, estado de los demás administradores al habilitar, acción de step-up usada; sin permitir UPDATE/DELETE desde la API; retención `ARBITER_AUDIT_RETENTION_DAYS = 1095` (T2071).

### Límites de tasa (A10)
- **TRI-F-28** `createGovernanceStepUp`: límite por admin y por IP aplicado **antes** de la reverificación, con intentos fallidos contados (M-2); 429 `ERR-RATE-LIMITED` con `Retry-After` y cuerpo sin información de la causa.
- **TRI-F-29** Límites propios en `PUT person-id`, enable, execute y cancel (cancel más holgado, B-4); el contador no crece por peticiones rechazadas por CSRF/rol (no se puede agotar el límite del raíz sin su sesión).
- **TRI-F-30** Contadores por clave de admin autenticado, no por valor controlado por el cliente; IP efectiva con `ARGOS_TRUST_PROXY_HOPS` (T2100).

### Parámetro `care.absence_min_inactive_days` (A11; INV-ADM15-001)
- **TRI-F-31** Entero estricto: rechazar `13`, `181`, `30.5`, `"30"` en JSON, `1e1`, `0x1e`, `030`, `null`, vacío, negativo, `NaN`, desbordamiento → 422 `ERR-ADM15-PARAM-OUT-OF-RANGE`; los límites inferior 14 y superior 180 se aceptan; el servidor no deja el valor fuera de rango aunque el cliente lo envíe (INV-ADM15-001).
- **TRI-F-32** Defensa al leer: valor corrupto en `platform_parameters` (texto no numérico, fuera de rango) → `absence-trigger` usa el defecto 30 y no el valor corrupto; nunca por debajo de 14.
- **TRI-F-33** Bajar el valor exige motivo; cambio inmediato en el evaluador; disputa abierta conserva su sellado (el cambio no reevalúa retroactivamente); auditoría con valor anterior, nuevo, quién, cuándo, motivo.

## 4. Riesgo residual y decisiones
- Sin bloqueantes Nivel 2 ni autorizaciones nuevas para Neo: `Q15-09..11`, `D4`, `D8` ya cubren el alcance.
- Para `/architect` (Caso B, Nivel 1, antes de T2073): M-1 (visibilidad del valor), M-2 (límite antes de la reverificación), M-3 (alcance de «parte»; opción recomendada: amplia), M-4 (forma canónica del `person_id`; coordinar con `/rama` por el índice en T2071). Si `/architect` no los incorpora al contrato, `/keymaker` aplica las lecturas estrictas indicadas y lo registra.
- Riesgo Sybil residual (`D4`) y despliegue multi-instancia (T2100) sin cambios.
