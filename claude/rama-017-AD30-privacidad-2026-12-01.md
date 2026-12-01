# Acta /rama — Cuota por correo `scene_email_quota_usage` (AD-17-30, REQ-BUG17-014)

- Fecha: 2026-12-01
- Rama: `017-pulido-post-pruebas-reales` (HEAD 89a9575 al inicio)
- Alcance: dictamen de privacidad y datos. Sin cambios de código, contratos ni specs. Lo aplica `/architect` tras esta acta.
- Dependencias de Neo (Nivel 2): ver §6.
- Estado: dictamen emitido. T2420 y T2421 siguen `[ ]`; no se marca nada como COMPLETED.

## Evidencia leída en disco

- `specs/017-pulido-post-pruebas-reales/data-model.md` (sección cuota por correo), `spec.md` (REQ-BUG17-014, EDGE-017-020/021, SC-017-022, AD-17-28/30), `tasks.md` (T2420, T2421), `plan.md`.
- `claude/decisiones-neo-017-A2-2026-11-30.md`: decisión (c), cuota ligada al correo, no al hogar.
- Auditoría y clave HMAC existente: `ARGOS_AUDIT_HMAC_SECRET` (`.env.example`, `Dockerfile`, `terraform/README.md` §REQ-PG-016). Regla de la máquina de estados `auth-session.machine.json`: `reuseOfSecret` = el secreto se usa **únicamente** para el HMAC de auditoría, nunca para sesión, respaldo ni CSRF.
- Restauración: `terraform/README.md` (paso 3 de REQ-PG-016): rotar `ARGOS_AUDIT_HMAC_SECRET` rompe la restauración. Dumps semanales `pg_dump` en `dumps/` con vida de 14 días (`terraform/buckets.tf`).
- Respaldo exportable: `terraform/README.md` ("Fuera del respaldo exportable"): `ExportBackupUseCase` no incluye `scene_*`, `home_scenes` ni `household_photos`. `specs/017.../contracts/schemas/backup-envelope-v34.schema.json`: el sobre 3.4.0 tiene `schemaVersion`, `exportedAt`, `pets`, `records`; no contiene correo ni la tabla nueva.
- `users.email` es nullable (`sqlite/migrations/0002_account_identity.sql`; `postgres/migrations/0001_baseline.sql`). Existe el caso de usuario sin correo.
- Cuota actual: `scene_quota_carry` (`sqlite/migrations/0013_home_scenes.sql`), sin FK a usuarios en la cascada de hogar.
- Numeración libre confirmada: SQLite último `0048_scene_attempt_cost.sql`; PostgreSQL último `0044_scene_attempt_cost.sql`. Por tanto `0049` y `0045` están libres.
- Seudonimización existente: `audit_log` usa `HMAC-SHA256(ARGOS_AUDIT_HMAC_SECRET, userId)` (`specs/004.../common.schema.json`, `audit-entry.schema.json`).

Nota de método: la tabla y el código de cuota aún no existen (T2421 pendiente). Los puntos de "nunca en logs / nunca en PG/SQLite" son **requisitos de diseño verificables**, no hechos ya comprobados en código. Se fijan como criterios de T2420.

---

## 1. Correo como clave: HMAC y alternativas

### Dictamen 1.1: HMAC-SHA256 en hex (64 caracteres): **APROBADO CON CONDICIONES**

Condiciones:

1. **Secreto propio, no el de auditoría.** No reutilizar `ARGOS_AUDIT_HMAC_SECRET`. Su contrato dice que se usa únicamente para auditoría, y el runbook de restauración ya depende de él. Crear un secreto dedicado, por ejemplo `ARGOS_SCENE_QUOTA_HMAC_SECRET`, con las mismas reglas: ≥ 32 bytes decodificados en hex, generado localmente, guardado en Secret Manager (`terraform/secret_manager.tf`) e inyectado en Cloud Run, nunca en la imagen ni en `.env` versionado. Derivar una subclave con HKDF desde el de auditoría tampoco es aceptable, porque el contrato prohíbe cualquier otro uso del secreto de auditoría.
2. **Arranque cerrado.** Fuera de `NODE_ENV=test`, si falta el secreto o es inválido la aplicación no arranca (mismo patrón que la auditoría). Prohibido un fallback silencioso a hash sin clave.
3. **Entrada canónica con prefijo de dominio.** El texto a HMACar es `mail:<correo normalizado en minúsculas, sin espacios>` para la clave por correo, y `user:<userId>` para el fallback. El prefijo separa espacios de nombres (un `user:` nunca puede ser un correo válido). Normalización idéntica a la del correo de identidad, sin quitar puntos de Gmail (eso cambiaría el significado para otros proveedores; es un riesgo de abuso residual, ver §5).
4. **CHECK de formato en la base de datos.** Además de la longitud, exigir hex en minúsculas: SQLite `CHECK (length(email_key) = 64 AND email_key NOT GLOB '*[^0-9a-f]*')`; PostgreSQL `CHECK (email_key ~ '^[0-9a-f]{64}$')`. Así un error de código que inserte un correo en claro de 64 caracteres falla en la base de datos. Sin esta regla, `length = 64` no protege nada.

### Dictamen 1.2: rotación del secreto

- Rotar el secreto **re-claves todas las filas**. Como el correo en claro no se guarda, no hay forma de recalcular las claves: tras rotar, la cuota de la ventana en curso queda en cero para todos los usuarios. Las ventanas futuras no se ven afectadas.
- Es, por tanto, un **reinicio global de cuota** y debe tratarse como acción de Nivel 2 con procedimiento escrito: (a) solo por incidente de fuga del secreto, (b) anotado en la bitácora de `/admin` o auditoría, (c) comunicado si hay abuso. No es una rotación rutinaria.
- Un secreto dedicado aísla la rotación: rotar el de cuota **no** rompe la restauración de auditoría (`terraform/README.md` REQ-PG-016). Sí afecta a la restauración de dumps en lo que toca a cuota: tras restaurar sin el mismo secreto, las filas de la tabla quedan inservibles (cuota en cero), sin exponer datos.
- Si se quiere rotación sin reinicio, haría falta una columna `key_version` y doble lectura durante una ventana. Eso es un cambio de migración (Nivel 2) y **no se recomienda ahora**: el coste de un reinicio puntual es bajo frente al de otra migración.

### Dictamen 1.3: pérdida del secreto

Sin el secreto las filas son inútiles, pero no revelan nada. Efecto: reinicio de cuota. Aceptable. Se debe guardar copia en el gestor de secretos del operador, fuera del repositorio.

### Dictamen 1.4: alternativa, hash sin secreto (SHA-256 del correo): **RECHAZADA**

- El espacio de correos es pequeño y enumerable. Quien lea la base (o un dump de 14 días, o la base viva) calcula el hash de cualquier correo candidato en milisegundos. El hash sin clave es **seudónimo revertible**, no anonimización. Con datos de un correo conocido, la clave equivale a un identificador en claro.
- Además, la cuota quedaría expuesta a cualquier lector de la base sin ningún control adicional.

### Dictamen 1.5: correo en claro fuera de la tabla (verificado por diseño, a confirmar en T2420)

| Destino | Dictamen | Base |
|---|---|---|
| Tabla `scene_email_quota_usage` (SQLite/PG) | Solo `email_key` (HMAC). Sin correo | CHECK de §1.1 |
| Logs (`problem-details.ts`, rutas, AD-17-03) | No se registra correo ni clave. Solo `code`, plantilla de ruta y `requestId` | AD-17-03; NFR-017-002 |
| Auditoría (`audit_log`) | No se audita el consumo de cuota por correo. Las ediciones de límites auditan clave, acción, fecha y autor (REQ-BUG17-012) | AD-17-28 |
| Respaldo exportable (`ExportBackupUseCase`, sobre 3.4.0) | La tabla no entra: el sobre excluye `scene_*` y no tiene campo de correo | terraform/README.md; schema 3.4.0 |
| Mensajes de error y respuestas HTTP | Texto estático sin eco de datos (AD-17-07 / NFR-017-002). Prohibido interpolar el correo o la clave | AD-17-07 |
| Dumps `pg_dump` (14 días) y PITR | Contienen la clave HMAC, no el correo. Misma retención que el resto de filas de escena | terraform/buckets.tf |
| Pruebas y fixtures | Solo correos ficticios; no se escriben trazas con correos reales | T2420 criterio (2) |

Advertencia: la tabla `users` ya guarda el correo en claro (producto existente). La nueva tabla **no debe** duplicarlo. Si `/keymaker` necesita el correo para calcular la clave, debe calcularlo en memoria y descartarlo.

---

## 2. Retención al borrar la cuenta: opción A vs opción B

### Dictamen 2.1: opción **A** (la fila permanece hasta el fin de su ventana y la purga el mantenimiento) para claves por correo: **RECOMENDADA**

Justificación:

- **Abuso (decisivo).** La decisión (c) de Neo liga la cuota al correo para impedir que el consumo se reinicie al borrar y recrear. Con B, cualquier usuario agotado borra la cuenta, la recrea con el mismo correo y recupera la cuota del mes. Eso anula la decisión de Neo, el criterio de `EDGE-017-021` y el control de costo USD del techo. B deja la cuota a un clic.
- **Minimización (RGPD art. 5.1.c y 5.1.e).** La fila que queda es mínima: `email_key` seudónimo, un contador y una ventana. Sin correo, sin identidad, sin hogar ni escenas. Su vida está acotada por la ventana (`DAY` ≤ 1 día, `WEEK` ≤ 7 días, `MONTH` ≤ 31 días, más la latencia del mantenimiento). No hay retención indefinida.
- **Base jurídica.** Prevenir el uso abusivo de un servicio con costo variable (interés legítimo, art. 6.1.f) durante una ventana corta y declarada. Hay que describirlo en la política de privacidad como dato de control de cuota con plazo máximo de la ventana.
- **Ejercicio de supresión (art. 17).** La cuenta y todos sus datos se borran. La fila pseudónima residual no se puede relacionar con la persona sin la clave, y sigue siendo dato personal seudonimizado mientras la clave exista. Se informa de ese plazo y de su motivo en la respuesta al derecho.

Condiciones de A:

1. **Plazo máximo explícito**: la fila no sobrevive a la ventana. La purga borra `window_key < ventana actual`. La lectura ya ignora ventanas pasadas, así que la purga es higiene, no requisito de corrección.
2. **Purga robusta**: la purga corre en `/internal/maintenance` (rutina existente, una sola). Si falla, el riesgo es solo de retención, no de cuota. Registrar el número de filas purgadas sin claves.
3. La política de privacidad debe describir el plazo máximo (una ventana) y su finalidad.

### Dictamen 2.2: opción **B** (borrar la fila con la cuenta): **RECHAZADA para claves por correo**

Reinicia la cuota por borrado y recreación. Contradice (c) y EDGE-017-021. Solo es aceptable como excepción de §2.3.

### Dictamen 2.3: excepción para usuarios sin correo (clave `user:<userId>`): **B** (borrar con la cuenta)

- El `userId` es un UUID interno que nunca se reutiliza. Al borrar la cuenta, la clave queda huérfana y no puede volver a aparecer, así que borrar la fila no abre ningún abuso.
- Borrar la fila con la cuenta minimiza sin coste de seguridad. Es la mejor opción privacy-wise en ese caso.
- Efecto conocido que hay que aceptar y documentar: una cuenta sin correo puede borrarse y crear otra sin correo para obtener cuota nueva. Es un límite de identidad que ya existe hoy para estas cuentas, no nace de la tabla. Se lleva a la lista de riesgos residuales (§5).

Resumen de retención:

| Clave | Al borrar la cuenta | Purga |
|---|---|---|
| `mail:` (HMAC de correo) | Se conserva hasta el fin de la ventana (A) | Mantenimiento |
| `user:` (HMAC de userId, sin correo) | Se borra con la cuenta (B) | Inmediata en la cascada de cuenta |

### Pendiente de implementar (para `/architect`)

- En `DeleteAccountUseCase`, al borrar una cuenta sin correo: `DELETE` de la fila `user:<userId>`. Con correo: no tocar la tabla.
- Cambiar el texto de `REQ-BUG17-014` y `EDGE-017-021` para reflejar este dictamen: retención de la clave por correo hasta el fin de la ventana; la clave `user:` se borra con la cuenta.

---

## 3. Usuario sin correo: `user:<userId>` como clave

### Dictamen 3.1: **es dato personal (seudonimizado)**

- `userId` es identificador de una cuenta de persona física. Vinculado a la tabla `users`, permite identificar a una persona (RGPD art. 4.1 y considerando 26). Un HMAC de él es seudónimo, no anónimo, y sigue siendo dato personal mientras la clave exista.
- Por eso se trata igual que la clave por correo: mismo secreto dedicado, sin entrada en logs, auditoría, respaldo exportable ni en claro; CHECK hex en base de datos.

### Dictamen 3.2: tratamiento

1. El fallback usa el **mismo** secreto dedicado (§1.1) y el prefijo `user:` (§1.1.3). No se usa un hash sin clave.
2. Retención B (§2.3): se borra con la cuenta.
3. No se incluye en el sobre de respaldo ni en el resumen compartido.
4. Mensajes de error sin el `userId`.

### Dictamen 3.3: nota de diseño

La clave `user:` no es una clave de correo. Si el usuario después añade un correo, su clave cambia a `mail:` y el consumo previo no se transfiere (efecto ya conocido en `REQ-BUG17-014`). Aceptable: es coherente con el dictamen de cambio de correo.

---

## 4. Migraciones aditivas SQLite 0049 y PostgreSQL 0045 sin backfill

### Dictamen 4.1: **APROBADO** con las condiciones siguientes

- **Aditiva y reversible**: solo `CREATE TABLE` y un índice por `window_key`. No altera `0013`, `0048` ni `0044`. Revertir = `DROP TABLE` y volver a la fuente anterior (`scene_quota_carry`, que sigue existiendo).
- **Sin backfill (correcto por privacidad)**: un backfill exigiría calcular el HMAC del correo dentro de la migración, es decir, poner el secreto en la base o en un script de migración. Prohibido: el secreto no entra nunca en SQL ni en migraciones. Por tanto el consumo previo no se migra (`Q17-A2-04`). Efecto: en el despliegue, la cuota de la ventana en curso vuelve a su valor inicial para todos. Es un reinicio puntual y debe anotarse en las notas de versión.
- **Sembrado de `scene.global_quota_max = 80`**: `INSERT ... ON CONFLICT DO NOTHING` (AD-17-29), sin datos personales. Puede ir en la migración o en la semilla de arranque; un solo mecanismo.

### Dictamen 4.2: compatibilidad con `backup-envelope`

- El sobre `3.4.0` (y los `3.3.0`..`1.0.0` que sigue importando) **no contiene** la tabla ni sus datos. La migración no cambia el formato del sobre, así que **no se requiere bump de versión** del sobre ni nueva elevación.
- Importar un sobre no restaura cuota: las filas de escena no viajan en el sobre (`terraform/README.md`). Esto es correcto por privacidad y no cambia.
- Restaurar un `pg_dump` sí trae filas de la tabla (claves HMAC). Para cuentas que se borraron después del dump, la fila puede volver dentro de su ventana. Es la misma ventana residual de A; no crea cuentas. El runbook REQ-PG-016 debe citar la tabla nueva en el paso 3 (hoy solo limpia `scene_*` por cascada); como no tiene FK, **no la limpia la cascada**. Recomendación: la fila se purga por ventana vencida, sin acción manual.

### Dictamen 4.3: paridad memoria / SQLite / PostgreSQL

- Mismas columnas, PK `(email_key, window_key)`, CHECK de longitud y de hex en los tres.
- Incremento atómico: `INSERT ... ON CONFLICT DO NOTHING` seguido de `UPDATE ... WHERE consumed < max` (mismo patrón que el cupo global). Verificar en SQLite y PostgreSQL con `TEST_DATABASE_URL`, no solo en memoria.
- Tipo de `updated_at`: texto ISO UTC en SQLite; `TIMESTAMPTZ` en PostgreSQL.

Condición: **la firma de Neo (Nivel 2) para la migración sigue requerida**, según la fila «Dependencias (Nivel 2)» de `plan.md` y la nota de `data-model.md` ("solo tras el dictamen de `/rama` y la firma de Neo"). Este dictamen no la sustituye.

---

## 5. Riesgos residuales (aceptados o a decidir)

1. **Gmail y alias de punto**: `a.b@gmail.com` y `ab@gmail.com` son cuentas distintas. Un abusador puede crear alias. Es abuso, no privacidad. Canonicalizar puntos cambia el significado para otros proveedores: no se recomienda ahora.
2. **Cuentas sin correo** pueden borrarse y recrearse para obtener cuota nueva (§2.3). Aceptado; límite de identidad existente.
3. **Reinicio de cuota en el despliegue** (§4.1). Aceptado y anotado.
4. **Rotación del secreto** reinicia la cuota (§1.2). Procedimiento de Nivel 2.
5. **Restauración de dumps** puede devolver filas de cuota de cuentas borradas tras el dump (dentro de la ventana). Aceptado.

---

## 6. Decisiones que requieren a Neo (Nivel 2)

1. **Firma de la migración** SQLite `0049` y PostgreSQL `0045` (dependencia Nivel 2 declarada en `plan.md`). Sin firma no se implementa T2421.
2. **Nuevo secreto de infraestructura** `ARGOS_SCENE_QUOTA_HMAC_SECRET` en Secret Manager (`terraform/secret_manager.tf`) y en el workflow de despliegue. Es un cambio de infraestructura que `CLAUDE.md` no lista expresamente en Nivel 2, pero añade un secreto y una variable de arranque. Recomendación: que Neo lo autorice explícitamente antes de tocar Terraform.
3. **Procedimiento de rotación** (§1.2): confirmar que una rotación reinicia la cuota del periodo en curso y que se registra como acción de administración.
4. **Texto de la política de privacidad**: plazo máximo de la ventana para la clave de cuota tras borrar la cuenta (§2.1), para que Neo lo apruebe.

---

## 7. Recomendaciones concretas para /architect (no aplicadas aquí)

- REQ-BUG17-014 y EDGE-017-021: fijar retención A para `mail:` y B para `user:`; prefijos de dominio en la entrada del HMAC; secreto dedicado.
- data-model.md: cambiar el texto de `email_key` (HMAC con secreto dedicado y prefijo `mail:`), añadir CHECK de hex, y la regla de borrado para `user:`.
- T2420: añadir criterios (a) CHECK rechaza un correo en claro de 64 caracteres; (b) arranque falla sin el secreto fuera de test; (c) la fila `user:` se borra con la cuenta; (d) la fila `mail:` se purga al vencer la ventana y se conserva al borrar la cuenta; (e) ningún log contiene la clave ni el correo (comprobación por búsqueda en la salida de pruebas).
- T2421: sin backfill; no incluir el secreto en migraciones; nota de reinicio de cuota en el despliegue.
- Runbook REQ-PG-016: añadir la tabla de cuota al paso de revisión de restauración, con la nota de que no tiene FK y su purga es por ventana.

## Veredicto resumido

| Punto | Dictamen |
|---|---|
| 1. Clave | **HMAC-SHA256 con secreto dedicado** (no el de auditoría), con prefijo de dominio y CHECK hex. Hash sin secreto rechazado |
| 2. Retención al borrar la cuenta | **Opción A** para correo (fila hasta el fin de la ventana). **B** solo para la clave `user:` |
| 3. Usuario sin correo | **Dato personal seudonimizado**; mismo secreto; se borra con la cuenta |
| 4. Migraciones 0049 / 0045 | **Aprobadas** como aditivas, sin backfill; sin cambio de sobre; paridad con CHECK y pruebas en PG. Requiere firma de Neo |
