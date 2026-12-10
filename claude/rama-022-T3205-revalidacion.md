# Revalidación corta /rama — T3205 (Feature 022), solo ALTA H-01..H-05 y MEDIA H-04, H-06, H-07

**Fecha**: 2026-12-07 · **Rama**: `022-integracion-llm-ia-pulido` · **HEAD**: 46f2432
**Informe revisado**: `claude/rama-022-T3205-datos.md` (NO CUMPLE, 0 CRIT, 4 ALTA, 8 MEDIA, 2 BAJA, 2 INFO)
**Documentos leídos**: `specs/022-integracion-llm-ia-pulido/spec.md` (D22-14..16, REQ-SUG22-004/005/012, REQ-IAD22-010/012, INV-022-001/008/009, NFR-022-006, EDGE-022-015), `data-model.md` (`ai_usage`, `ai_consents`, `suggestion_groups`, `suggestions`, matriz de retención), `plan.md` (AD-22-06, AD-22-08, AD-22-10), `tasks.md` (T3203, T3266, T3268, T3275, T3281, T3316, T3331).
**Alcance**: solo lectura de diseño. Sin cambios en specs ni en `src/`, sin commit, sin `[x]`, sin push.

---

## Veredictos por ALTA

| Id | Veredicto | Motivo breve |
|---|---|---|
| H-01 | **CERRADA** | REQ-SUG22-012 se reescribe como borrado único sin desvinculación. `suggestions.user_id` es `ON DELETE CASCADE` (data-model), y T3316 lo recoge. |
| H-02 | **CERRADA** | El vector vive en `suggestion_groups.embedding`. Se borra con el grupo si quedan sin autores; se anula si el grupo conserva otros autores. El título generado sigue la misma regla y el público curado se borra con el grupo (T3316, EDGE-022-015). Quedan dos huecos menores, ver N-1 y N-2. |
| H-03 | **CERRADA** | `ai_consents` tiene `user_id REFERENCES cuenta ON DELETE CASCADE` en ambos motores (data-model, T3268). INV-022-009 exige 0 filas tras el borrado, con prueba PG y SQLite. |
| H-04 | **PARCIAL** (MEDIA) | Cerrado: borrado explícito de `ai_usage` OWNER en la transacción de baja, con barrido de 35 días (matriz, T3268). Abierto: los rechazos del dominio (REQ-IAD22-010, tope 3×) no tienen clave ni columna en `ai_usage` ni en ninguna tabla. Ver N-3. El VET queda fuera por el Bloque G diferido. |
| H-05 | **ABIERTA** | Cerrado: el adaptador Gemini API queda prohibido para datos de usuario (NFR-022-006, T3266 con prueba de host regional, D22-14). Abierto: no entrenamiento, retención del proveedor y registros de abuso no son invariante ni requisito verificable. T3281 lo deja como «a confirmar», y T3203 no exige cita documental fechada. Ver N-4. |

**Veredicto global de las ALTA**: 3 CERRADAS (H-01, H-02, H-03) y 1 ABIERTA (H-05). H-04 queda parcial.

## Revalidación de MEDIA

- **H-06 (región y transferencia): CERRADA en diseño con condición previa.** D22-15 fija `us-central1` (spec, data-model, T3281). La revisión jurídica queda como condición previa de T3275, no de la spec. Falta declarar dónde se almacenan los textos y consentimientos (ver N-5).
- **H-07 (retención sin parámetro, disparador ni base): CERRADA.** Constante `SUGGESTION_RETENTION_MONTHS = 12` en código, base `suggestions.created_at`, barrido diario de mantenimiento con plazo ≤ 24 h (INV-022-008, T3316). F2 sin reintento, así que no hay filas `PENDING`/`FAILED`. La reapertura de grupos cerrados ya no afecta al texto porque la retención no depende del estado del grupo (REQ-SUG22-012 quitó «al cerrar el grupo»). La purga de grupos abiertos (H-14) queda cubierta por la misma regla uniforme.

---

## Huecos nuevos (no estaban en el informe original)

- **N-1 (MEDIA): grupos fusionados y `merged_into`.** La regla «un grupo sin sugerencias vinculadas se borra» (data-model) no dice si cuentan las sugerencias de grupos fusionados en él, aunque la demanda sí los cuenta. Si el destino `B` se queda sin autores propios mientras su fuente `A` aún tiene autores, B se borra y A queda apuntando a un destino inexistente. Además, `merged_into` no declara `ON DELETE`. Corrección propuesta: «sin autores» incluye autores de grupos fusionados en él (recursivo); `merged_into` con `ON DELETE SET NULL` o bloqueo explícito. Añadir a T3316 y a la prueba de grupo sin autores.
- **N-2 (MEDIA): título «recortado» no anulado.** `data-model` define `title` como «generado por IA **o recortado**», pero REQ-SUG22-012 y T3316 anulan solo el «título generado». Un recorte del cuerpo es texto del autor. Corrección: anular también el título recortado cuando el grupo conserve autores.
- **N-3 (MEDIA): dónde viven los rechazos del dominio.** REQ-IAD22-010 cuenta los rechazos con tope 3× (y T3264 los prueba), pero `ai_usage` solo tiene `count` y `cost_micros`. Sin clave de `scope` ni `subject_key` para rechazos, el tope no puede implementarse ni borrarse con la cuenta. Corrección: definir la fila `scope='OWNER'` con marca de rechazo o un scope `REFUSAL`, con borrado en la transacción de baja y 35 días de retención.
- **N-4 (MEDIA, refuerza H-05): invariante del proveedor.** Propuesta de INV-022-010 (o ampliación de NFR-022-006): «ningún texto de usuario se usa para entrenar modelos del proveedor; retención de solicitudes y respuestas del proveedor según la cita fechada de T3203; registros de abuso declarados». T3203 debe exigir esa cita con fuente y fecha, y el aviso (T3281) debe enunciarla en lenguaje llano. Esto cierra H-05 y es decisión de producto/jurídica para Neo cuando T3203 tenga cita.
- **N-5 (MEDIA): ubicación del almacenamiento no declarada.** La matriz y el texto de T3281 declaran dónde se procesa (`us-central1`), pero no dónde se guardan `suggestions`, `suggestion_groups` y `ai_consents`. Según el informe previo, Neon sirve la producción (la región de Neon viene de `specs/003-cloud-gcp/research.md`; no la he reverificado en esta revalidación). El aviso debe declarar también el país de almacenamiento.
- **N-6 (BAJA): numeración de migraciones.** `tasks.md` T3268 cita PG `0052` y SQLite `0056`, pero el data-model reserva `0052/0053` y `0056/0057`. Aclarar qué migración corresponde a `ai_usage` y cuál a `ai_consents`.
- **N-7 (BAJA): re-embedding.** AD-22-08/T3331 regeneran el embedding si cambia `ai.embedding_model`. Debe quedar explícito que el re-embedding solo usa textos vivos de sugerencias del grupo y nunca reconstruye un vector anulado con texto ya borrado.
- **Pendiente de H-08 (no revalidado)**: copias de base de datos, logs y exportación del usuario siguen sin fila en la matriz. Se mantiene MEDIA fuera de esta revalidación.

---

## Decisiones que siguen abiertas para Neo
1. H-05 / N-4: cita del proveedor (T3203) y aceptación del invariante de no entrenamiento.
2. N-5: país y región de almacenamiento para el aviso (complementa D22-15).
3. N-1 y N-2: son correcciones de diseño sin decisión de producto; /architect puede aplicarlas.

## Recomendación de cambios mínimos antes de la firma (T3207)
- data-model: regla de grupo sin autores incluye fusionados; `merged_into ON DELETE SET NULL`; anulación de título recortado; fila de rechazos con retención.
- spec: INV-022-010 de proveedor (no entrenamiento y retención citada).
- tasks: T3203 exige cita fechada; T3316 incluye N-1 y N-2; T3268 aclara numeración y rechazos.

---

**Veredicto de la revalidación**: H-01, H-02, H-03 CERRADAS; H-05 ABIERTA; H-04 PARCIAL. H-06 y H-07 CERRADAS en diseño. Sin hallazgos CRIT. Hay 4 huecos nuevos MEDIA (N-1..N-5, uno de ellos refuerza H-05) y 2 BAJA. Sin ronda de auditoría adicional (NFR-022-003).
