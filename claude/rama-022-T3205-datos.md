# Revisión /rama T3205 — Datos, retención, borrado y proveedor (Feature 022)

**Fecha**: 2026-12-07 · **Rama**: `022-integracion-llm-ia-pulido` · **Tipo**: solo lectura (sin commit, sin cambios en specs ni `src/`, sin `[x]`, sin push)
**Documentos revisados**: `specs/022-integracion-llm-ia-pulido/{spec,data-model,plan,tasks}.md` (spec `DRAFT`, decisiones D22-01..13 pendientes de Neo).
**Precedentes verificados en código**: `src/infrastructure/persistence/postgres/migrations/0001_baseline.sql`, `0009_home_scenes.sql`, `0022_scene_limits_reset.sql` (FK `ON DELETE CASCADE` a `users`); `src/infrastructure/persistence/sqlite/sqlite-database.ts:141` (`foreign_keys = ON`); `src/application/use-cases/account-use-cases.ts:264-270` (borrado de cuenta); `terraform/scheduler.tf` (job `argos-maintenance` cada 15 min); `src/infrastructure/adapters/vertex-scene-image-generator.adapter.ts` y `gemini-api-scene-image-generator.adapter.ts` (dos rutas de proveedor en escena).

**Aviso de alcance**: no verifiqué en esta revisión la política vigente de Google (entrenamiento, retención de *prompts* para monitorización de abuso, región). Eso lo debe citar `/merovingian` en T3203 con fuente y fecha. Lo que sigue sobre el proveedor es lo que la spec debe exigir, no una afirmación sobre Google.

**Premisa corregida**: el encargo indicaba «no hay vectores en Neon» (D22-02 A). El `data-model.md` sí almacena un vector en Neon: `suggestion_groups.embedding` como `REAL[]` (PG) y JSON `TEXT` (SQLite). Sin `pgvector` no hay índice vectorial, pero el vector es un dato derivado del texto del usuario y entra en el alcance de retención y olvido.

**Veredicto**: NO CUMPLE en el diseño actual. Sin hallazgos CRIT. Hay 4 ALTA que exigen decisión de Neo (Nivel 2 / producto / jurídico) antes de pasar la spec a `APPROVED`.

**Contadores**: 0 CRIT · 4 ALTA · 8 MEDIA · 2 BAJA · 2 INFO.

---

## Hallazgos

### H-RAMA-T3205-01 — ALTA — Borrado en cascada y «desvinculación del autor» son incompatibles
- **Dónde**: `spec.md` REQ-SUG22-012 («borrado en cascada con la cuenta y desvinculación del autor sin romper el grupo»); `data-model.md` (`suggestions.user_id` con `ON DELETE CASCADE`).
- **Problema**: la cascada borra la fila `suggestions` (y con ella el texto). «Desvincular» implica conservar la fila con `user_id = NULL`. Las dos cosas no pueden ser ciertas a la vez. El texto está en el propio `REQ-SUG22-012` como dato a retirar.
- **Riesgo**: `/keymaker` implementará una u otra según el día; T3316 no dice cuál.
- **Recomendación**: decidir con Neo (propuesta **D22-14**). Propuesta de `/rama`: cascada completa (se borra el texto del autor); el grupo sobrevive solo si tiene otras sugerencias vivas o título público curado; la demanda se recalcula. Eliminar la opción de conservar texto huérfano: un texto sin autor sigue siendo dato personal indirecto (el propio `data-model` lo dice).

### H-RAMA-T3205-02 — ALTA — Derivados del texto (vector y título) sobreviven al borrado
- **Dónde**: `data-model.md` `suggestion_groups.embedding` (vector) y `suggestion_groups.title` (generado por IA a partir del texto); no aparecen en la cascada ni en la purga de REQ-SUG22-012.
- **Problema**: al borrar la cuenta o purgar el texto, el vector y el título del grupo quedan en Neon. El vector se calcula sobre el texto del autor y el título resume ese texto. Ambos son datos derivados de dato personal. El `REQ-SUG22-012` menciona «texto y vector», pero el modelo no dice dónde vive el vector por sugerencia (es por grupo).
- **Recomendación** (para D22-14 y la spec):
  1. Mover el *embedding* a nivel de sugerencia (columna en `suggestions`, borrada con la fila), o bien recalcular el del grupo a partir de las sugerencias vivas al borrar. Elegir una sola opción en el `data-model`.
  2. El `title` generado por IA se regenera al borrar una sugerencia del grupo, o se borra si el grupo queda sin sugerencias vivas. Un título que sobrevive al autor debe ser el curado (`public_title`), nunca el generado.
  3. Un grupo sin sugerencias vivas y sin `public_title` se elimina.

### H-RAMA-T3205-03 — ALTA — `ai_consents` no se borra con la cuenta
- **Dónde**: `data-model.md` `ai_consents` (`user_id`, `notice_version`, `granted_at`; PK compuesta) sin FK ni `ON DELETE`. `account-use-cases.ts:264-270` borra sesiones, tokens y límites, pero no contempla estas tablas.
- **Problema**: cada fila es un dato personal (usuario + aceptación de aviso de IA) sin plazo y sin borrado asociado a la cuenta. Es el incumplimiento más directo del derecho al olvido en el modelo propuesto.
- **Precedente en el repo**: `0022_scene_limits_reset.sql` declara `user_id ... REFERENCES users (id) ON DELETE CASCADE`. Basta replicarlo.
- **Recomendación**: FK `ON DELETE CASCADE` en PG 0052 y SQLite 0056 (no depender solo del código de `deleteAccount`), más prueba de cuenta borrada sin filas residuales en ambos motores. Si Neo quiere conservar prueba de consentimiento tras la baja, es decisión de producto con base jurídica (D22-14), no un valor por defecto.

### H-RAMA-T3205-04 — MEDIA — `ai_usage` por usuario sin vínculo de borrado
- **Dónde**: `data-model.md` `ai_usage`: `scope='OWNER'`, `subject_key = user_id`, PK `(scope, subject_key, day)`, retención 35 días.
- **Problema**: `subject_key` es polimórfico (user_id o hash de token) y no tiene FK. Al borrar la cuenta quedan contadores con su `user_id` hasta 35 días. Además, REQ-IAD22-010 cuenta los rechazos del dominio «siempre que haya habido llamada al LLM», pero el modelo no dice dónde se guardan esos rechazos.
- **Recomendación**: borrar explícitamente las filas `scope='OWNER' AND subject_key = user_id` dentro de `deleteAccount` (misma transacción) y añadir la prueba. Definir la tabla o columna de rechazos y su plazo. Para `VET`, el hash del token queda huérfano al revocar el enlace: fijar plazo igual a 35 días tras revocación.

### H-RAMA-T3205-05 — ALTA — Proveedor: no entrenamiento, retención del proveedor y tratamiento de datos no están fijados como invariante
- **Dónde**: `spec.md` INV-022-001..008 no contienen nada sobre el proveedor; D22-01 elige REST (sin decir de qué producto de Google); D22-10 deja modelo y región para T3203; `plan.md` no menciona el régimen de datos.
- **Problema**: la spec exige ausencia de datos personales hacia el proveedor (INV-022-001) pero no exige que el proveedor no entrene con ellos ni fija qué retención aplica del lado del proveedor. El repo tiene **dos rutas de Google** para generación de imagen en escena: `vertex-scene-image-generator.adapter.ts` y `gemini-api-scene-image-generator.adapter.ts` (`SCENE_GEMINI_API_PROVIDER_ID`). Ambas pueden tener regímenes de datos distintos. Un adaptador reutilizado por error llevaría texto de usuarios a una ruta sin el tratamiento que se asume.
- **Recomendación**:
  1. Nuevo invariante **INV-022-009**: el texto de usuario y el resumen clínico solo se envían a Vertex AI con el régimen de tratamiento de datos que cite T3203 (fuente y fecha). Prohibido reutilizar el adaptador de Gemini API (AI Studio) para estos datos. La conformidad se verifica con prueba de configuración que rechace ese adaptador.
  2. T3203 entrega la cita documental (no entrenamiento, retención de *prompts* y de respuestas, cualquier registro de abuso) con fecha. Sin esa cita, D22-05/D22-11 no pasan a Neo como cumplidas.
  3. El aviso de proveedor (REQ-IAD22-006 y REQ-SUG22-012) debe enunciar esos tres puntos en lenguaje llano.

### H-RAMA-T3205-06 — MEDIA — Región y transferencia internacional
- **Dónde**: `spec.md` «región por defecto `us-central1`» (riesgo recogido por `/merovingian`); `terraform/buckets*.tf` en `us-central1`; Neon en `aws-us-east-2` (`specs/003-cloud-gcp/research.md`).
- **Problema**: los datos de mascotas (salud) y los textos de usuarios saldrían del país del usuario hacia EE. UU. Hay que decidir y documentar la región y la base de la transferencia. Esta revisión no es dictamen jurídico; si el proyecto está sujeto a la Ley 1581 de 2012 de Colombia, la transferencia debe figurar en el aviso y su base debe revisarse.
- **Recomendación**: D22-15 para Neo, con revisión jurídica. La región de Vertex se fija en la lista cerrada (ya prevista en T3266), con `us-central1` solo si la revisión lo acepta. El aviso declara el país receptor.

### H-RAMA-T3205-07 — MEDIA — La retención de sugerencias no tiene parámetro, disparador ni base de cálculo
- **Dónde**: REQ-SUG22-012 («purga a 12 meses o al cerrar el grupo, valor parametrizable»); AD-22-10 y `data-model.md` (catálogo `suggestions.*` sin plazo); T3316.
- **Problema**:
  1. No hay parámetro de catálogo para el plazo (AD-22-10 lista `suggestions.enabled`, `daily_limit`, `pending_cap`, `header_text`).
  2. «Al cerrar el grupo» borra el texto de grupos `Done`/`Declined`. Si un grupo cerrado se reabre a `Pending Review` (la spec no lo prohíbe), queda sin texto. Hay que prohibir la reapertura o definir su tratamiento.
  3. No se define si la antigüedad se mide desde `suggestions.created_at` o desde el grupo.
  4. Las filas `PENDING`/`FAILED` (reintento de AD-22-06) no tienen plazo máximo propio.
  5. El disparador no está declarado. El único barrido existente es `argos-maintenance` (`terraform/scheduler.tf`, cada 15 min); debe nombrarse en T3316.
- **Recomendación**: parámetro `suggestions.retention_months` en AD-22-10; base = `suggestions.created_at`; reapertura prohibida o sin texto; plazo máximo de reintento; purga en el barrido de mantenimiento, con recuento sin texto en logs.

### H-RAMA-T3205-08 — MEDIA — Copias, recuperación puntual y exportación del usuario
- **Dónde**: `spec.md` no menciona copias ni exportación; 021 dejó la copia de usuario («backup 3.5.0», según el log de `/rama` del 2026-12-04).
- **Problema**: el borrado en la base no elimina el dato de copias y recuperaciones puntuales del proveedor de base de datos, ni de logs de Cloud Logging, durante sus plazos de retención. El derecho al olvido es efectivo en la base activa de inmediato, y en copias solo cuando expiran. Eso debe declararse, no ocultarse. Además, si la exportación del usuario incluye sus sugerencias o sus contadores, la spec no lo dice.
- **Recomendación**: definir en la spec si la exportación incluye `suggestions` (sí, derecho de acceso) y `ai_consents`/`ai_usage` (decidir). Declarar en el aviso y en el acta de T3275 los plazos de copias y de logs.

### H-RAMA-T3205-09 — MEDIA — INV-022-001 no es verificable tal como está escrito
- **Dónde**: INV-022-001 («ningún dato personal del usuario ... sale hacia el modelo de *embeddings* ni hacia el LLM»); REQ-SUG22-005 («nunca nombre, correo, mascotas ni identificadores»); EDGE-022-014 (inyección indirecta por notas clínicas de texto libre).
- **Problema**: el cuerpo de una sugerencia es texto libre que el propio usuario escribe; puede contener su nombre, un correo o un teléfono. Las notas clínicas de texto libre pueden contener nombres de dueño o de veterinario. Ningún resumen determinista lo evita. Un espía (SC-022-008) no puede probar «ausencia total» de datos personales sobre texto libre.
- **Recomendación**: reescribir INV-022-001 como minimización verificable:
  1. Redacción determinista de correos, teléfonos y patrones de identificador antes de enviar; el nombre de la mascota se sustituye (AD-22-04).
  2. Aviso al usuario: «no escribas datos personales».
  3. Riesgo residual declarado y aceptado por Neo.
  4. SC-022-008 se define contra el patrón de redacción (prueba con texto centinela), no contra la ausencia de cualquier dato personal.

### H-RAMA-T3205-10 — MEDIA — Consentimiento para la clasificación (F2) no existe
- **Dónde**: `ai_consents` (E) y REQ-IAD22-012 solo cubren el asistente. REQ-SUG22-012 pide «aviso de proveedor versionado para sugerencias (la IA recibe su texto)», sin requisito de consentimiento explícito.
- **Problema**: F2 envía el texto del usuario al proveedor. Sin consentimiento previo, esa llamada no debe ocurrir. Además, el aviso de IA está en `PENDING_LEGAL_VALIDATION` (ya escalado como H-RAMA-T3068-01, ALTA, en `claude/log-rama.md`).
- **Recomendación**: extender REQ-IAD22-012 a F2 con su propia versión de aviso. Sin consentimiento, la sugerencia se guarda y queda `PENDING` sin llamada al proveedor (F1 funciona sin IA). Bloquear la publicación de F2 hasta que el aviso esté validado.

### H-RAMA-T3205-11 — MEDIA — Carrera entre la clasificación y el borrado de cuenta
- **Dónde**: AD-22-06 (clasificación síncrona con presupuesto de 6 s y barrido de reintento); T3331.
- **Problema**: si el clasificador termina después de que la cuenta se borre, puede reinsertar un grupo o un vector ya sin autor. El barrido de reintento puede reprocesar filas borradas.
- **Recomendación**: escritura condicionada en una transacción: la sugerencia debe existir y pertenecer al usuario al escribir; prueba de carrera (borrado durante la llamada simulada). Añadir a T3331 y T3316.

### H-RAMA-T3205-12 — MEDIA — Ausencia de persistencia del asistente: correcta en el esquema, faltan guardas
- **Dónde**: INV-022-004; `data-model.md` (no hay tabla de conversación; `ai_usage` solo guarda contadores). Correcto.
- **Problema**: el esquema no persiste la conversación, pero no hay guardas sobre el cliente ni sobre los registros:
  1. El historial de hasta 6 turnos (D22-09) vive «solo en memoria del cliente». Falta prohibir `localStorage`, `sessionStorage` e `IndexedDB` para el chat, con prueba estática del estilo de `ui-invitation-logs.security.spec`.
  2. Hay que reconfirmar que el registro de peticiones solo guarda método y URL (precedente verificado en la revisión de 2026-12-04 de `/rama`) y que los errores del proveedor (T3266) no incluyen cuerpo.
  3. Caché de la respuesta: `swr-cache` es solo en memoria (021), pero la respuesta del asistente no debe pasar por él ni por caché HTTP.
- **Recomendación**: añadir a T3272 las pruebas de almacenamiento web y de logs con texto centinela. Añadir el invariante explícito: «el asistente no persiste ni en servidor ni en cliente más allá de la sesión de la pestaña».

### H-RAMA-T3205-13 — BAJA — Vista de `/admin` sobre el texto de sugerencias
- **Dónde**: REQ-SUG22-012 («`/admin` ve el texto sin autor ni correo»); REQ-SUG22-006 (acceso a textos originales).
- **Problema**: la promesa depende de que el contrato de respuesta admin excluya `user_id` y correo. No está dicho en el contrato ni en la spec. Tampoco se dice si cada lectura de texto por administrador se audita (solo ids y contador, nunca el texto).
- **Recomendación**: el contrato `suggestions` debe excluir `user_id` y correo en las respuestas de administrador, con prueba. Decidir la auditoría de lectura (recomendado: contador y `admin_id`, sin texto).

### H-RAMA-T3205-14 — BAJA — Cupo derivado frente a la purga
- **Dónde**: REQ-SUG22-009 (cupo derivado por grupo efectivo); EDGE-022-007 (fusiones).
- **Problema**: si la purga de 12 meses borra texto de grupos aún abiertos, el cupo de pendientes de ese usuario cambia sin relación con su actividad. Conviene aclarar que la purga no aplica a grupos en `Pending Review`, `Planned` o `In Progress`, salvo el plazo máximo general.
- **Recomendación**: aclarar en REQ-SUG22-012 que el plazo aplica también a grupos abiertos, y que el cupo se recalcula sin contar filas purgadas. Decidir con Neo (puede formar parte de D22-14).

### H-RAMA-T3205-15 — INFO — Operadores: ¿personas reales?
- **Dónde**: REQ-SUG22-003 (mensajes iniciales «Mara, Munchies, Pancho y Mota»); REQ-SUG22-011 y D22-12 (fotos de operadores).
- **Problema**: si los operadores son personas reales, su nombre y su foto son dato personal de personal de Neo y requieren su consentimiento de imagen. Si son personajes o mascotas del equipo, no hay problema. No se puede determinar desde el disco.
- **Recomendación**: que Neo confirme la naturaleza de los operadores antes de cargar fotos (D22-12).

### H-RAMA-T3205-16 — INFO — Verificado sin hallazgos
- FK `ON DELETE CASCADE` a `users` en PG es patrón existente (0001, 0009, 0022); SQLite tiene `foreign_keys = ON` (`sqlite-database.ts:141`). La cascada de `suggestions.user_id` es viable en ambos motores.
- `deleteAccount` existe y tiene un punto natural para añadir `ai_usage`/`suggestions` si no hubiera cascada (`account-use-cases.ts:264-270`).
- El modelo no tiene tabla de conversación; `ai_usage` guarda solo contadores con clave primaria compuesta.
- El barrido de mantenimiento existe (`argos-maintenance`, cada 15 min) y puede alojar la purga.

---

## Qué debe cambiar en la spec y en las tareas

**`spec.md`**
1. REQ-SUG22-012: resolver la contradicción cascada/desvinculación (H-01); fijar el borrado del vector y del título (H-02); parámetro `suggestions.retention_months` y base de cálculo (H-07); reapertura prohibida o sin texto; disparador en el barrido de mantenimiento.
2. INV-022-001: reescribir como minimización verificable (H-09).
3. INV-022-008: hoy es una remisión. Hacerla medible con una matriz de datos (ver abajo).
4. Nuevo INV-022-009: régimen del proveedor, no entrenamiento, región en lista cerrada, prohibición de la ruta Gemini API para datos de usuario (H-05, H-06).
5. REQ-IAD22-012: extender a F2 con aviso propio y consentimiento previo a la llamada (H-10).
6. Decisiones nuevas para Neo: **D22-14** (retención, cascada frente a conservación de consentimientos, copias y exportación, reapertura), **D22-15** (región y transferencia, con revisión jurídica), **D22-16** (consentimiento para F2 y estado del aviso legal).
7. D22-02: corregir la redacción «sin vectores en Neon» por «sin índice vectorial en Neon; el vector se almacena como arreglo numérico y entra en retención» (premisa corregida arriba).

**`data-model.md`**
1. `ai_consents`: `user_id REFERENCES users ON DELETE CASCADE` en ambos motores (H-03).
2. `ai_usage`: borrado explícito de filas `OWNER` en la cuenta; plazo tras revocación para `VET`; dónde viven los rechazos (H-04).
3. `suggestion_groups.embedding` y `title`: mover el vector a `suggestions` o definir el recálculo; regla de borrado de título (H-02).
4. Añadir la matriz de datos: por tabla, dato, base, retención, borrado al borrar cuenta, borrado en purga, presencia en copias. Es el entregable que hace medible INV-022-008.
5. Parámetro `suggestions.retention_months` en el catálogo (AD-22-10).

**`plan.md`**
- AD-22-10: añadir `suggestions.retention_months`.
- Nueva AD: régimen de datos del proveedor y ruta única (Vertex) para datos de usuario.

**`tasks.md`**
1. **T3316** (retención y olvido): ampliar el alcance. Incluir cascada en ambos motores, derivados (vector y título), grupos sin sugerencias vivas, plazo parametrizable en el barrido de mantenimiento, exportación, y la prueba de carrera de H-11. Hoy solo menciona «purga y borrado de cuenta»; eso no cubre H-02, H-03, H-07 ni H-11.
2. **T3268** (migraciones `ai_usage`/`ai_consents`): FK `ON DELETE CASCADE` en `ai_consents`; prueba de cuenta borrada sin filas residuales en PG y SQLite; cableado en `deleteAccount` para `ai_usage` (H-03, H-04).
3. **T3266** (adaptadores): prueba de configuración que rechace el adaptador Gemini API para datos de usuario (H-05); errores sin cuerpo (H-12).
4. **T3203** (`/merovingian`): exigir la cita documental fechada de no entrenamiento, retención del proveedor y región (H-05, H-06). Hoy solo pide modelo, región y cobertura de `aiplatform.user`.
5. **T3272** (seguridad): pruebas de almacenamiento web (sin `localStorage`/`sessionStorage`/`IndexedDB` para el chat) y de logs con texto centinela (H-12); espía de carga útil definido contra el patrón de redacción (H-09).
6. **T3331** (clasificador): escritura condicionada y prueba de carrera (H-11); consentimiento previo a la llamada (H-10).
7. **Tarea nueva** antes de T3275 (acta de activación): matriz de retención y texto de copias y logs para el aviso (H-06, H-08). Propuesta: T3275b.
8. **T3207** (firma de Neo): no debe firmarse con D22-14..16 abiertas (H-01, H-05, H-06, H-10).

---

## Decisiones que necesita Neo (Nivel 2 / producto / jurídico)
- **D22-14**: cascada o conservación del texto y del vector al borrar la cuenta; qué pasa con consentimientos y contadores; plazo de retención (valor inicial propuesto 12 meses) y su base; reapertura de grupos cerrados; tratamiento de copias y exportación. Relacionado con H-01, H-02, H-03, H-04, H-07, H-08, H-14.
- **D22-15**: región de Vertex y transferencia internacional (H-06). Requiere revisión jurídica antes de decidir.
- **D22-16**: consentimiento previo para F2 y estado del aviso legal. El aviso ya está `PENDING_LEGAL_VALIDATION` (H-10, y H-RAMA-T3068-01 escalado el 2026-12-04).
- Confirmación de la naturaleza de los operadores (H-15).

## Resumen de severidades
| Id | Sev. | Tema |
|---|---|---|
| H-01 | ALTA | Cascada frente a «desvinculación» (REQ-SUG22-012) |
| H-02 | ALTA | Vector y título derivados sobreviven al borrado |
| H-03 | ALTA | `ai_consents` sin FK ni borrado con la cuenta |
| H-04 | MEDIA | `ai_usage` por usuario sin vínculo de borrado; rechazos sin tabla |
| H-05 | ALTA | Proveedor: no entrenamiento, retención y ruta Gemini API no fijadas |
| H-06 | MEDIA | Región y transferencia internacional |
| H-07 | MEDIA | Retención sin parámetro, disparador ni base de cálculo |
| H-08 | MEDIA | Copias, logs y exportación del usuario |
| H-09 | MEDIA | INV-022-001 no verificable con texto libre |
| H-10 | MEDIA | Consentimiento para F2 inexistente |
| H-11 | MEDIA | Carrera clasificación frente a borrado de cuenta |
| H-12 | MEDIA | Persistencia del asistente correcta en esquema; faltan guardas de cliente y logs |
| H-13 | BAJA | Contrato de administrador debe excluir `user_id` y correo |
| H-14 | BAJA | Purga de grupos abiertos y cupo derivado |
| H-15 | INFO | Naturaleza de los operadores |
| H-16 | INFO | Verificado sin hallazgos (FK en ambos motores, `deleteAccount`, sin tabla de conversación, barrido de mantenimiento) |

**Veredicto de la revisión**: NO CUMPLE en el diseño actual (0 CRIT). La ausencia de persistencia del asistente sí se cumple en el esquema. Las ALTA deben resolverse en la spec (H-01, H-02, H-03) y con decisión de Neo (H-05, junto con D22-15). Sin rondas de auditoría adicionales (NFR-022-003).
