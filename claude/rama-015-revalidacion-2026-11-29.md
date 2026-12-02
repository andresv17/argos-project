# Acta /rama — Revalidación corta · Feature 015 (A-1, A-2, A-3, M-2, M-5 y retención)

- **Fecha:** 2026-11-29 · **Rama:** `015-invitaciones-cuidador-qr-admin` · **HEAD:** `5143c12` + cambios sin commit del architect en `specs/015-invitaciones-cuidador-qr-admin/`.
- **Pedido por:** Morpheus (revalidación corta del dictamen `claude/rama-015-2026-11-29.md`, T2003).
- **Alcance:** solo lectura en disco de `data-model.md`, `spec.md`, `tasks.md`, `plan.md`, `contracts/schemas/admin-governance.schema.json`, `contracts/openapi/admin-governance.openapi.yaml`, `claude/decisiones-neo-015-2026-11-29.md` (adenda D1..D9) y de las migraciones/código existentes de 012/011 que tocan `care_log_entries` y mantenimiento. No revisado: trinity, lock. No se editó `specs/015`, `contracts/`, `src/` ni `tests/`. Sin `[x]` (T2003 sigue `[ ]`), sin commit, sin push.

## Veredicto

**CONDICIONADO.** Tres de los cinco puntos quedan cerrados en diseño (A-2, A-3 en su núcleo, M-5). El punto A-1 **no está resuelto**: el caso «autoría por enlace purgado» del `CHECK` no cubre el borrado de la cuenta del autor, que el esquema existente resuelve con `ON DELETE SET NULL` y deja ambas columnas de autor nulas y la etiqueta nula. Bloquea la firma de `data-model.md` y T2055 (migración del `CHECK`). M-2 cierra la retención pero introduce un hallazgo nuevo ALTA (hash del `label` sin clave).

## Estado por punto

| Punto | Estado | Evidencia (archivo:línea) |
|---|---|---|
| **A-1** CHECK de autoría vs purga | **ABIERTO (ALTA)** | Caso (3) «enlace purgado» añadido en `data-model.md:44`, `spec.md:122`. Pero el caso (1) exige `performed_by_user_id` no nula, y el esquema existente borra al autor con `performed_by_user_id … ON DELETE SET NULL` (`src/infrastructure/persistence/sqlite/migrations/0039_care_mode.sql:47`; idéntico en `postgres/migrations/0035_care_mode.sql:47`). Las filas de usuario no tienen `performed_by_label` (es NULL). Al borrar la cuenta: user NULL, link NULL, label NULL → ningún caso válido → el `CHECK` rompe el borrado de cuenta o deja filas inválidas. `account-use-cases.ts` y `account-google-deletion-use-cases.ts` no tocan `care_log_entries` (verificado por grep). La hipótesis de `T2055` (`data-model.md:44`) es exactamente este fallo, no un supuesto a comprobar: está confirmado por el esquema. |
| **A-2** Label de tercero tras purga | **CERRADO en diseño** | `D1` (`claude/decisiones-neo-015-2026-11-29.md:38`); `data-model.md:37` (UPDATE a «Cuidador temporal» antes del DELETE, en transacción por lotes e idempotente), `:43` (`CARE_LINK_PURGED_LABEL`), `spec.md:122` (REQ-ENL15-009), `spec.md:179`. Retención acotada: nombre visible como máximo hasta vencer + 30 d (`CARE_LINK_PURGE_DAYS = 30`); después solo queda el marcador. Pendiente de código en T2055. Ver también N-1, que reintroduce el nombre por otra vía. |
| **A-3** Oráculo en «Invitaciones enviadas» | **CERRADO en diseño (núcleo); residual N-2** | `D2` (`decisiones:39`); `spec.md:90` (REQ-INV15-002, una fila por cada `202`), `spec.md:94` (INV-INV15-001); tabla `co_owner_invitation_unresolved` en `data-model.md:7-18`, con columnas `pet_id`, `inviter_user_id`, `username_typed`, `created_at`, `expires_at`, `cancelled_at`; migración aditiva en Bloque C (`tasks.md:77`, T2033, y `data-model.md:5`); acceso por la misma lectura que la lista saliente (titular y co-propietarios `ACTIVE`, `spec.md:90`). Dato nuevo `username_typed`: base legal = ejecución de la invitación pedida por el propio invitador (dato introducido por él, no captado de terceros); minimización razonable (solo texto normalizado, sin relación con cuentas, sin estado); purga a 30 d desde `min(expires_at, cancelled_at)` (`data-model.md:18`) coherente con la ventana de `Q15-04`. **Pero** la purga no está en el mantenimiento existente tal como dice la tabla (ver N-3) y la visibilidad es más amplia de lo que parece (ver N-2). |
| **M-2** Traza de enlaces | **CERRADO en retención; NUEVO ALTA en el hash (N-1)** | Hash del `label` en vez de texto (`data-model.md:47`, `spec.md:121`, `tasks.md:105`). Retención `CARE_LINK_AUDIT_RETENTION_DAYS = 365` como valor de trabajo (`spec.md:121`, `spec.md:179`, `data-model.md:47`). Coherente. El hash, sin embargo, no cumple la intención de D1 (ver N-1). |
| **M-5** Generación de `person_id` y máscara | **CERRADO** | CSPRNG ≥ 128 bits, 18 bytes → 24 caracteres `base64url` (144 bits, sin relleno porque 18 es múltiplo de 3): `spec.md:141`, `contracts/schemas/admin-governance.schema.json:70`. Máscara solo con longitud ≥ 24: `spec.md:141`, `INV-ADM15-006` (`spec.md:149`), `data-model.md:52`, `admin-governance.schema.json:79` (`personIdMasked` maxLength 12, `null` si < 24), `admin-governance.openapi.yaml:37`. Con 24 caracteres la máscara `abc…xyz` revela 6/24 = 25 %, en el límite de INV-ADM15-006 y no por encima. Residual BAJA (ver B-2). |

## Retención: coherencia entre spec.md, data-model.md y tasks.md

| Concepto | Valor | Dónde | Estado |
|---|---|---|---|
| Purga de `care_links` | 30 d desde `min(expires_at, revoked_at)` | `spec.md:122`, `:179`; `data-model.md:37`; `care-link.machine.json:21`; `plan.md:28`; `tasks.md:106` | Coherente |
| Traza de auditoría de enlaces | 365 d (`CARE_LINK_AUDIT_RETENTION_DAYS`) | `spec.md:121`, `:179`; `data-model.md:47`; `tasks.md:105` (T2054) | Coherente (pero ver N-1) |
| Registros de cuidado con autoría de enlace | 365 d / 1095 d (`MEDICATION`) desde `occurrence_date` | `spec.md:122` → `REQ-CAR12-007` (`specs/012…/spec.md:106`) | Coherente |
| Invitaciones no resueltas | 30 d desde `min(expires_at, cancelled_at)` | `data-model.md:18`; `spec.md` Q15-04 (`decisiones:15`) | Coherente en valor; incoherente en mecanismo (N-3) |
| Traza de arbitraje | `ARBITER_AUDIT_RETENTION_DAYS = 1095` | solo `tasks.md:120` (T2071); **no** figura en la lista de constantes de `spec.md:179` | Incoherente (B-1) |
| Analítica pública `promo_visits` | 400 d | solo `data-model.md:75` («valor de /rama, T2090»); no figura en `spec.md:179` | Sin fijar en spec (B-3) |

## Hallazgos nuevos

### ALTA

**N-1 · El hash del `label` sin clave reintroduce el nombre del tercero (M-2, D1).**
`spec.md:121`, `data-model.md:47` y `tasks.md:105` fijan «hash SHA-256 del `label`» en la traza de auditoría con retención de 365 d. Un SHA-256 sin clave sobre texto libre corto y de baja entropía («María — fin de semana», «Juan», «Abuela Rosa») es reversible por diccionario, y la traza guarda además `pet_id` y el creador. Resultado: el nombre de la tercera persona puede recuperarse hasta 365 d después de que D1 lo haya retirado de `care_log_entries` y `care_links` (30 d). La traza sobrevive 335 d más que el nombre que D1 quería borrar.
- Recomendación (elegir una, cambio de contrato, Caso B): (a) no guardar ningún derivado del `label` en la traza y usar solo `care_links.id` (UUID, sin dato personal); o (b) HMAC-SHA256 con clave de servidor rotable (mismo patrón que `PHONE_HMAC_KEY`), con la clave fuera de la traza. Recomiendo (a): el UUID ya identifica el enlace y no requiere clave ni rotación. Corregir también la frase de `data-model.md:47` («no se describe como seudonimizada» debe quedar acompañada de la razón).

**A-1 (reabierto) · Borrado de la cuenta del autor incumple los tres casos válidos del `CHECK`.**
Ver la tabla. Reproducción en disco: fila de usuario → borrar `users` → `performed_by_user_id` pasa a NULL (`0039_care_mode.sql:47`), `performed_by_link_id` ya era NULL, `performed_by_label` era NULL → ninguna de las tres combinaciones de `data-model.md:44` coincide.
- Recomendación (`/architect`, Caso B, antes de firmar `data-model.md`): añadir un cuarto caso válido, o lo que es más limpio, que el borrado de cuenta de 012 escriba en la misma transacción `performed_by_label` (por ejemplo, un marcador «Usuario eliminado», constante nueva) sobre las filas de ese usuario, de modo que la tabla de casos siga siendo de tres. Decisión de texto para el architect; no requiere decisión de Neo salvo que quiera un marcador distinto de «Cuidador temporal». Prueba obligatoria en T2055: borrar un cuidador con registros propios y comprobar `CHECK` íntegro.

### MEDIA

**N-2 · El `username_typed` no resuelto es visible a todos los co-propietarios del pet.**
`spec.md:90` (REQ-INV15-002) devuelve «solo filas creadas por el solicitante o por su hogar/mascota», y la lista de co-propiedad lista una fila por cada `202`. Un co-propietario ve, por tanto, los `username` tecleados por otro co-propietario que no corresponden a ninguna cuenta. Para destinos reales el `username` ya es conocido por el grupo; para no resueltos es un dato de un tercero sin cuenta (posiblemente un nombre o correo mal escrito) que se expone a personas que no lo introdujeron.
- Recomendación: que la fila no resuelta muestre a co-propietarios un marcador genérico (sin `username_typed`) y solo el invitador vea el texto, o documentarlo como decisión de Neo. Requiere Caso B.

**N-3 · La purga de 30 d de `co_owner_invitation_unresolved` no existe en el mantenimiento actual.**
`data-model.md:18` y `tasks.md:77` (T2033) dicen «purga por el mantenimiento existente». En disco, el mantenimiento purga `household_invitations` terminales a los 90 d (`src/infrastructure/persistence/postgres/postgres-maintenance.ts:8`, `:51`; `src/application/use-cases/maintenance-use-cases.ts:3`) y no contiene ninguna referencia a la tabla de co-propiedad no resuelta. La purga a 30 d es, por tanto, un job nuevo, y la tabla no tiene aún regla de purga implementada.
- Recomendación: que `data-model.md` y T2033 digan «job nuevo de purga a 30 d» y que T2037/T2039 verifiquen el borrado con prueba. Confirmar también la retención de `household_invitations` (90 d) frente a la ventana de 30 d de la lista.

**N-4 · Retención de la traza de arbitraje no unificada (M-2 pidió alinear).**
`tasks.md:120` (T2071) fija `ARBITER_AUDIT_RETENTION_DAYS = 1095`; la traza de enlaces es 365. No hay en la spec una decisión que explique por qué difieren ni que la constante exista en `spec.md:179`. Clasifico como BAJA-MEDIA y lo integro en B-1.

### BAJA

- **B-1:** `ARBITER_AUDIT_RETENTION_DAYS` solo aparece en `tasks.md:120`; añadirla a `spec.md:179` o retirarla de T2071 (ver N-4).
- **B-2:** Q15-11 (`spec.md:249`) describe el «Generar» sin CSPRNG ni origen (cliente o servidor). El requisito sí está en `spec.md:141` y en el schema (`:70`). Añadir a Q15-11 la fuente (p. ej. `crypto.getRandomValues` en cliente con validación en servidor) para que no quede a criterio del implementador.
- **B-3:** `promo_visits` 400 d (`data-model.md:75`) no figura en la lista de constantes de `spec.md:179`. Añadirla.
- **B-4:** `data-model.md:18` dice «no guarda relación alguna con cuentas» y la misma tabla tiene `inviter_user_id` con FK a `users`. Precisar «ninguna relación con la cuenta del destinatario».
- **B-5:** `care_log_entries.reverted_by_user_id` y `reverted_by_link_id` son `ON DELETE SET NULL` (`0039:53`; `data-model.md:45`). Tras purgar el enlace o borrar un usuario, una reversión queda con `reverted_at` no nulo y sin autor. No es un `CHECK` roto (el `CHECK` existente solo exige `reverted_at` no nulo para `revert_reason`), pero la UI puede mostrar «revertido por» vacío. Documentar el texto de fallback.

## Qué no se ha tocado

- Sin edición de `specs/015`, `contracts/`, `src/`, `tests/`. Sin marcar `[x]`. Sin commit ni push.
- No se revisó código de implementación de 015 (no existe todavía). Los puntos de implementación quedan como requisitos de T2055, T2033, T2037, T2039.

## Recomendación de decisiones

1. **A-1 (ALTA):** `/architect` (Caso B) corrige el caso de borrado de cuenta antes de firmar `data-model.md` y antes de T2055.
2. **N-1 (ALTA):** decidir traza por UUID sin hash (recomendado) o HMAC con clave. Puede ser decisión de architect con aviso a Neo si cambia `D1`.
3. **N-2 (MEDIA):** decidir si `username_typed` se muestra solo al invitador. Pregunta para Neo (Nivel 2) o decisión de architect con acta.
4. **N-3 (MEDIA):** corregir el texto «mantenimiento existente» y registrar el job nuevo.
5. **N-4 / B-1..B-5:** coherencia de constantes en `spec.md:179` y textos.

## Estado del trabajo

- T2003: sigue `[ ]` (solo Neo puede marcarlo). Esta acta sirve de evidencia de la revalidación; el veredicto es CONDICIONADO por A-1 (ALTA) y N-1 (ALTA).
- Bloquea hasta corregir: firma de `data-model.md`, T2055 (migración con `CHECK`), T2052 y T2071 (en la parte de retención de auditoría).
