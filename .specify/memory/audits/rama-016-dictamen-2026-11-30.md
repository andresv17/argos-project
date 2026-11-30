# Dictamen /rama — Feature 016 (Centro de Notificaciones Tipi)

**Fecha**: 2026-11-30 · **Rama**: `016-centro-notificaciones-tipi` (HEAD `fe8f97c`) · **Modo**: solo lectura, sin commit, sin edición de código, contratos, spec, tasks ni `[x]`.
**Tareas cubiertas**: T2203 (dictamen de datos y retención), T2220 (modelo y API, bloque B), T2240 (QR y Actividad, bloque D), T2280 (retención, bloque G).
**Documentos leídos**: `spec.md` (REQ-NOT16/EMI16/PRE16/RET16, INV-NOT16-001..006, Q16-01/08/10/13), `plan.md` (ADR-016-01..11), `data-model.md`, `tasks.md` (T2221..T2291), `research.md`, `claude/entorno-y-lecciones.md`.
**Contrastado con el disco**: `src/domain/platform/feature-015-limits.ts` (`CARE_LINK_PURGE_DAYS = 30`), `src/application/use-cases/maintenance-use-cases.ts` (purga de enlaces, L379–398), `src/infrastructure/persistence/sqlite/sqlite-database.ts` (L141–142: `foreign_keys = ON`, `secure_delete = ON`), `src/infrastructure/persistence/{sqlite,postgres}/*repositories*` (`DELETE FROM users|pets|households`), migraciones SQLite `0043`–`0046` y PostgreSQL `0039`–`0042`, `src/generated/v39/machines/care-link.machine.ts` (D1).

## Veredicto (en lenguaje claro)

**CONDICIONADO.** El diseño de datos es sólido en lo esencial: categorías y destinos enumerados, lista blanca de `params` que falla cerrado, texto compuesto en cliente, `dedupe_key` con `UNIQUE`, cascadas con `foreign_keys` activo y borrado seguro en SQLite. Antes de implementar hay que cerrar cuatro puntos: la etiqueta del enlace temporal (H-16-01, bloqueante), el tope real de retención (H-16-02), la reemisión tras purga (H-16-03) y la copia de dato clínico (H-16-04). El resto son precisiones de contrato.

## Tabla de hallazgos

| ID | Severidad | Tema | Afecta | Propuesta |
|---|---|---|---|---|
| H-16-01 | **ALTA** | Etiqueta del enlace temporal: opción A de Q16-10 contradice D1 de 015 | Q16-10, T2203, T2233, REQ-EMI16-003, SC-016-010 | Q16-10 = **B** («Cuidador temporal»). Alternativa A′ solo con cambio de modelo (ver abajo) |
| H-16-02 | MEDIA | Retención sin tope absoluto para notificaciones leídas | Q16-01, REQ-RET16-001, T2280, T2282, SC-016-019 | Predicado único `created_at < now−60d OR (read_at NOT NULL AND read_at < now−30d)` |
| H-16-03 | MEDIA | El barrido puede reemitir avisos ya purgados | T2234, REQ-EMI16-008, EDGE-016-018, ADR-016-04 | Ventana de emisión del barrido o tombstone por ocurrencia; prueba purga → barrido = 0 filas |
| H-16-04 | MEDIA | Copia de dato clínico (`medicationName`, `doseText`) fuera de la retención de la rutina | Q16-08, INV-NOT16-001, T2233 | Q16-08 = B; si Neo elige A, sin `doseText` y con el tope de H-16-02 |
| H-16-05 | BAJA | `CHECK` de `params` (≤512) y de `dedupe_key` solo declarados para SQLite | data-model, T2223, T2226 | Mismos `CHECK` en PostgreSQL `0043`, y prueba de paridad que los verifique |
| H-16-06 | BAJA | `<tarjeta>` del `dedupe_key` de `QR_SCANNED` sin definir | plan ADR-016-04, D de REQ-EMI16-005 | Definir como id interno de la ficha; nunca token ni `token_hash` (015 guarda SHA-256) |
| H-16-07 | BAJA | Borrado por pérdida de acceso enumerado solo para co-propiedad y hogares | REQ-RET16-003, T2283, EDGE-016-002 | Matriz de casos con prueba por caso y borrado por (`recipient`, `pet_id`) y (`recipient`, `household_id`) |
| H-16-08 | BAJA | Cadencia del barrido (Q16-13) | Q16-13, T2290 | Sin objeción de privacidad; ver nota en el apartado de cadencia |

## Detalle de los hallazgos

### H-16-01 — ALTA — Etiqueta del enlace temporal y `N-1` de 015

- **Hecho (015)**: al purgar un enlace temporal, `care_log_entries.performed_by_label` pasa a «Cuidador temporal» y `performed_by_link_id` a `NULL` en la misma transacción (D1; `care-link.machine.ts`; `CARE_LINK_PURGE_DAYS = 30` desde `min(expires_at, revoked_at)`). La intención declarada de 015 es que la identidad que el titular puso al enlace desaparezca a los 30 días del fin del enlace.
- **Hecho (016, opción A de Q16-10)**: `actorLabel` = «María» se copia a `params` y vive hasta 60 días desde `created_at` (o hasta ~90 si se lee tarde, ver H-16-02). Como la acción puede ocurrir al final de la vigencia del enlace, la notificación sobrevive **al menos 30 días más** que la etiqueta que 015 ya borró de la trazabilidad.
- **Por qué importa**: la persona señalada por la etiqueta es un tercero sin cuenta, que nunca consintió que su nombre viviera en un segundo almacén con retención distinta. Contradice la promesa de 015 de forma silenciosa.
- **Opciones**:
  - **B (recomendada por /rama)**: `actorLabel` = «Cuidador temporal» para avisos de enlace. Se pierde el ejemplo «María (enlace temporal) registró…» del spec (SC-016-010 se reescribe). Cero deuda y sin cambio de modelo.
  - **A′ (solo si Neo acepta cambiar el modelo)**: añadir `care_link_id TEXT NULL REFERENCES care_links(id) ON DELETE SET NULL` a `notifications` y, en `purgeDueCareLinks` (D1), sustituir `params.actorLabel` por «Cuidador temporal» en las notificaciones de ese enlace dentro de la misma transacción. Requiere migración adicional y una prueba de paridad más; es decisión de Architect (Caso B) y de Neo.
  - **A tal cual**: no recomendada.
- **Bloqueo**: T2233 no debe implementarse con la opción A.

### H-16-02 — MEDIA — Tope de retención para notificaciones leídas

- **Hecho**: Q16-01 (A) dice «leídas 30 días desde `read_at`; no leídas 60 días desde `created_at`». Una notificación leída el día 59 no está en el borrado de no leídas (no lo estaba al leerse) y se borra el día 89. El spec no declara el tope absoluto que un usuario puede esperar.
- **Propuesta**: un único predicado de purga: `created_at < now−60d OR (read_at IS NOT NULL AND read_at < now−30d)`. Así la vida máxima de cualquier aviso es 60 días desde su creación, y la lectura solo puede acortarla.
- **Prueba**: en SC-016-019 y T2281, añadir el caso «creada día 0, leída día 59 → borrada el día 60» y «leída día 10 → borrada el día 40».

### H-16-03 — MEDIA — Reemisión de avisos purgados

- **Hecho**: `dedupe_key` solo es única mientras la fila existe. El barrido de `CARE_ROUTINE_OVERDUE` (T2234) se describe como «por lotes e idempotente», pero no define qué ocurrencias revisa. Una rutina vencida y no atendida durante más de 60 días se volvería a emitir tras la purga, con nueva fila y nuevo aviso sin fin.
- **Propuesta**: el barrido solo considera ocurrencias con vencimiento dentro de una ventana fija (p. ej. `NOTIFICATION_RETENTION_UNREAD_DAYS − 30` días), o bien registra una marca de ocurrencia (tombstone) que la purga no borra. La misma regla aplica a `VACCINE_DUE_SOON` y `DEWORMING_DUE_SOON`.
- **Prueba nueva**: ejecutar purga y después barrido; el número de filas nuevas debe ser 0.

### H-16-04 — MEDIA — Dato clínico en una segunda copia

- **Hecho**: `medicationName` y `doseText` (p. ej. «Amoxicilina 250 mg») se guardan en `params`, con retención propia. No se corrigen si la toma se revierte (`CARE_DOSE_REVERTED`) ni si la rutina cambia.
- **Análisis**: los destinatarios ya ven la rutina, así que la exposición no cambia, pero sí la duración: un dato de salud vive 60 días fuera de su registro origen.
- **Propuesta**: Q16-08 = **B** («registró una toma de Luna»). Si Neo elige A, retirar `doseText` de la lista blanca y aplicar H-16-02. Mantener la regla de que `CARE_*` solo va a quien tiene permiso de lectura de la rutina en el momento de emitir.

### H-16-05 — BAJA — Paridad de restricciones

- **Hecho**: el data-model fija `CHECK (length(params) <= 512)` y `CHECK (length(dedupe_key) BETWEEN 1 AND 128)` para SQLite. PostgreSQL no lo indica.
- **Propuesta**: mismos `CHECK` en PostgreSQL `0043`, y que T2226 compare también esas restricciones. El dominio sigue siendo la primera barrera.

### H-16-06 — BAJA — Identificador de tarjeta en `QR_SCANNED`

- **Hecho**: `QR_SCANNED:<tarjeta>:<ventana>` no define `<tarjeta>`. El token QR se guarda solo como hash (015: `pet_emergency_cards.token_hash`, SHA-256).
- **Propuesta**: `<tarjeta>` = id interno de la ficha. Prohibido usar el token o su hash. Añadir prueba: ninguna `dedupe_key` contiene el token ni el hash.

### H-16-07 — BAJA — Alcance del borrado por pérdida de acceso

- **Hecho**: REQ-RET16-003 cubre salida, remoción, revocación, eliminación de cuenta y de mascota. T2283 solo nombra co-propiedad y hogares. Las cascadas cubren la eliminación de mascota y de cuenta (verificado: `foreign_keys = ON`, `DELETE FROM users|pets|households` en ambos motores).
- **Propuesta**: matriz de casos (salir de co-propiedad, remoción, transferencia, cierre de hogar, revocación de invitación aceptada, eliminación de cuenta por flujo local y por Google) con una prueba por caso. Borrado por (`recipient_user_id`, `pet_id`) y por (`recipient_user_id`, `household_id`), que ya tienen índice en el data-model.

### H-16-08 — BAJA — Cadencia (Q16-13)

- **Privacidad**: con A (diario) el aviso de rutina y la purga se retrasan hasta 24 h. Eso alarga la vida máxima en ese margen, aceptable si se documenta. Con B (`*/15`) no hay objeción de privacidad, pero `runMaintenance` completo se ejecuta cuatro veces más por hora; exige que todos sus pasos sean idempotentes (los de 015 lo son) y que H-16-03 esté aplicado. Si B se elige, el cambio de cron sigue siendo Nivel 2 (`/link`, T2290).

## Verificaciones que pasan

| Control | Resultado |
|---|---|
| Colisión de migraciones | **PASS**. SQLite `0047` y `0048`, PostgreSQL `0043` y `0044` no existen en `main`, `origin/*`, ramas locales ni 015/016. Última SQLite `0046_promo_visits.sql` y última PostgreSQL `0042_promo_visits.sql`, como declara el data-model. Migraciones aditivas, sin `DROP` ni reconstrucción. |
| Cascadas por FK | **PASS** con condición. `foreign_keys = ON` en SQLite (`sqlite-database.ts:141`); PostgreSQL por FK. Requiere la prueba de paridad de T2281. |
| Borrado seguro | **PASS**. `secure_delete = ON` en SQLite (`sqlite-database.ts:142`); PostgreSQL por lotes `ctid` ya en uso. |
| Borrado de cuenta | **PASS**. `DELETE FROM users` real (no anonimizado) en ambos motores, así que la cascada aplica. |
| Idempotencia | **PASS** con H-16-03. `UNIQUE (recipient_user_id, dedupe_key)` con `ON CONFLICT DO NOTHING`. |
| Lista blanca de `params` | **PASS** por diseño (falla cerrado; sin microchip, teléfono, correo, contraparte ni datos del escáner). Pendiente de implementación. |
| Dato de IP o agente en `QR_SCANNED` | **PASS** por diseño (INV-NOT16-006). |
| Purga fuera de los 5 conteos y sin auditoría | **PASS** por diseño (REQ-RET16-002). |
| Existencia actual de notificaciones en `src/` | Sin código: el dictamen es sobre diseño (`DRAFT`). |

## Decisiones que requieren a Neo

- **Q16-10**: B (recomendado por /rama) o A′ (cambio de modelo). Opción A descartada. Bloqueante para T2203 y T2233.
- **Q16-01**: aprobar el predicado único de H-16-02 como parte de la opción A.
- **Q16-08**: B (recomendado), o A sin `doseText` con H-16-02.
- **Q16-13**: A o B. Sin objeción de privacidad en ninguna de las dos.

## Recomendación de acción (no ejecutada)

1. `/architect` (Caso B) recoge H-16-01..H-16-07 y actualiza spec, data-model y tasks. No corresponde a `/rama` editar esos documentos.
2. `/trinity` confirma H-16-04 y H-16-06, que tocan secreto y dato clínico.
3. Cuando el Architect cierre los hallazgos, `/rama` revisa de nuevo T2203 (tarea [ARCH], solo dictamen).
4. Nada se marca `[x]` ni se aprueba desde este dictamen. Esa decisión es de Neo (Nivel 2).

## Nota de límite

Este dictamen se apoya en el diseño `DRAFT` y en el código de 015 leído en disco. No hay implementación de 016, así que las verificaciones de paridad real (T2226, T2281) quedan pendientes. Severidades según la escala de Rama: ALTA bloquea la tarea afectada; MEDIA exige cambio antes de su bloque; BAJA es precisión de contrato.
