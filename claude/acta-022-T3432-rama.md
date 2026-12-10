# Acta /rama — T3432 · Enmienda E1 de la feature 022 · revisión previa a la firma

- **Fecha**: 2026-12-09 · **Rol**: `/rama` (privacidad, retención y datos personales) · **Modo**: solo lectura. No se editaron specs, contratos ni `src/`. No se hizo commit ni push. No se marcó ninguna tarea.
- **Documentos leídos**: `claude/registro-proceso-argos.md`, `claude/log-rama.md`, `CLAUDE.md`, `spec.md` (sección «Enmienda E1», D22-17..19, REQ-IAD22-016..023, REQ-SUG22-017, INV-022-012..015, EDGE-022-018..021, SC-022-011/012), `data-model.md` (§E1 y matriz), `ai-notice-unified.md`, `ai-notice-retention.md` (§2.3, §3, H-08), los cuatro contratos DRAFT (`ai-assistant` 0.4.0, `admin-ai-history-parameters`, `suggestions` 0.6.0, `ai-consent` 0.1.0), `tasks.md` (T3432, T3435, T3447), D6-17 y REQ-ESC6-025 de la spec 006, y `claude/rama-022-H08-copias-logs.md` con el informe `/link` de H-08.
- **Hechos verificados en disco**:
  - `dumps/` en GCS con retención de 14 días y `soft delete = 0 s` (H-08, verificado por `/link` el 2026-12-07).
  - Neon con ventana PITR de 6 horas, solo rama `production`, sin snapshots ni exportaciones programadas (H-08, verificado por Neo).
  - Cloud Logging `_Default` de 30 días.
  - D6-17 es la opción A (SC-ESC6-047): al salir un miembro, la imagen se retira de la vista y se purga de inmediato.
  - Según el gate 003 (H-RAMA-004), el dump era manual y sin cadencia. No lo he reverificado.
- **Aviso sobre el alcance**: los dictámenes jurídicos son orientativos y de diseño. La base legal y la jurisdicción las confirma un abogado (punto 1). Las referencias legales de este acta no son consulta jurídica.

## Resumen de veredictos

| # | Punto | Veredicto |
|---|---|---|
| 1 | Base legal del consentimiento único (tres finalidades) | **REQUIERE REVISIÓN JURÍDICA** |
| 2 | Cifrado de columna en `ai_assistant_turns` | APROBADO CON CONDICIONES (sin cifrado de columna en esta entrega) |
| 3 | Copias `dumps/` (14 d) y PITR (6 h) como plazo máximo | APROBADO CON CONDICIONES (nota exacta en §3) |
| 4 | Borrado del historial al perder el acceso a la mascota | APROBADO CON CONDICIONES (recomendación: borrado inmediato) |
| 5 | Sugerencias ya enviadas tras el retiro | APROBADO CON CONDICIONES (+ revisión jurídica de la base) |
| 6 | Auditoría sin texto (INV-022-004 / `ai_usage`) | APROBADO CON CONDICIONES (menor: prueba y fila de matriz) |
| 7 | Retiro: borrado, purga de Escenas, plazo ≤ 24 h | APROBADO CON CONDICIONES (corregir referencia a D6-17 e incoherencia con EDGE-022-020) |

**Estado global**: no firmar todavía. La firma de T3431 queda condicionada a (a) la revisión jurídica del punto 1 y de las preguntas J1..J5, y (b) la incorporación de las condiciones C-marcadas abajo. El resto de puntos es aprobable con esas condiciones.

---

## 1. Base legal del consentimiento único — REQUIERE REVISIÓN JURÍDICA

**Fundamento técnico (en disco)**:
- `ai-notice-unified.md` §1 propone una sola casilla «Acepto las funciones de IA (Escenas, Asistente y Sugerencias)» para tres finalidades distintas. Dos de ellas tratan texto libre. El Asistente puede recibir y guardar preguntas con posibles datos de salud de la mascota o del propio dueño.
- Puntos favorables, confirmados: la casilla no está premarcada, está separada de Términos, no bloquea el uso del resto de Tipi, el aviso a existentes no es consentimiento tácito y los consentimientos antiguos `ASSISTANT`/`SUGGESTIONS` no se reutilizan (D22-19, EDGE-022-020).
- La zona horaria del proyecto es `America/Bogota` (`data-model.md`, cuota diaria). Sugiere como marco principal la Ley 1581 de 2012 (autorización previa, expresa e informada; datos sensibles, art. 5, incluidos los de salud). Si hay usuarios en el EEE, aplica además el RGPD (art. 7, consentimiento específico; art. 9, datos de salud). **La jurisdicción la confirma el abogado.**

**Preguntas para revisión jurídica**:
- **J1**: ¿Una sola casilla para tres finalidades cumple el requisito de finalidad específica, o deben ser casillas separadas? **Recomendación técnica**: tres casillas no premarcadas (o una principal y dos secundarias), separadas de Términos. El coste de cambio es bajo porque el texto ya tiene la estructura.
- **J2**: ¿El texto libre del Asistente, que puede contener datos de salud, exige una autorización expresa separada para datos sensibles?
- **J3**: Base legal para conservar las sugerencias ya enviadas tras el retiro (punto 5) y para qué queda la fila de `ai_consents` tras el retiro. Mi recomendación técnica es conservar solo la fecha de retiro como prueba del consentimiento, hasta la baja de la cuenta. Es decisión de Neo y del abogado.
- **J4**: Suficiencia del aviso único a usuarios existentes (banner no bloqueante, casilla sin premarcar, sin efecto por no responder).
- **J5**: Derecho de acceso. La exportación `3.5.0` no incluye historial, sugerencias ni consentimiento (`ai-notice-retention.md` §3.1). El historial sí es accesible por `GET .../assistant/history`. El abogado debe confirmar si el derecho de acceso exige incluir también la exportación.

---

## 2. Cifrado de columna en `ai_assistant_turns` — APROBADO CON CONDICIONES

**Análisis**: el texto de preguntas (≤ 500) y respuestas (≤ 4000) puede contener datos de salud. La retención es de 10 turnos o 30 días, lo primero, y el texto no pasa a `ai_usage` ni a logs. Un cifrado de columna con clave en Secret Manager protegería las copias de `dumps/` y el PITR frente a lectura sin clave. Pero añade gestión de claves, impacto en índices y en la carga del contexto, y no protege frente a un atacante que ya tiene acceso a la aplicación.

**Recomendación**: no cifrar la columna en esta entrega. Basta con retención corta, borrado completo y control de acceso. Revisar la decisión si se da cualquiera de estos casos: (a) se añade acceso de soporte o de `/admin` a los turnos; (b) se añade exportación del historial; (c) J2 exige protección reforzada.

**Condiciones**:
- **C2.1**: ningún endpoint de `/admin`, soporte ni exportación lee `ai_assistant_turns`. Debe ser un invariante escrito, con prueba.
- **C2.2**: prueba de canario: el texto centinela de pregunta y respuesta no aparece en logs ni en auditoría.
- **C2.3**: confirmar el cifrado en reposo de Neon y de GCS. **[Fuente externa, no verificada en este acta]**.
- **C2.4**: el registro de decisión deja escrito que el cifrado de columna se revisa si cambian (a), (b) o (c).

---

## 3. Copias `dumps/` y PITR como plazo máximo — APROBADO CON CONDICIONES

**Análisis**: una copia se crea antes o después del borrado. Si contiene el dato, su vida restante tras el borrado es como máximo 14 días. El historial de Neon tiene un tope de 6 horas. Como el turno vive como máximo 30 días en producción, la exposición total máxima desde la creación del dato es de unos 44 días. Documentar ese plazo máximo es aceptable, siempre que se cumplan las condiciones C3.

**Texto exacto de la nota** (sustituye en `ai-notice-unified.md` §1, párrafo «Qué guardamos de tus preguntas», y en `ai-notice-retention.md` §3.2, en lugar de la línea «Copias de seguridad» actual):

> **Copias de seguridad:** si borras tus preguntas o eliminas tu cuenta, el dato puede seguir en las copias de seguridad de la base de datos durante hasta 14 días después de ese borrado. El proveedor de la base de datos conserva además un historial de cambios de hasta 6 horas para poder recuperar la base ante un fallo. Transcurridos esos plazos, el dato ya no se conserva en Tipi ni en sus copias.

La línea actual «Las copias de respaldo que contienen tus datos se borran automáticamente a los 14 días» induce a error, porque sugiere un plazo contado desde el borrado. Debe retirarse.

**Condiciones**:
- **C3.1**: añadir la nota exacta arriba a §1 del aviso y reemplazar la línea de §3.2.
- **C3.2**: el texto de §1 «se borran solas» debe leerse junto con la nota. No puede quedar un «se borran» sin el caveat de copias.
- **C3.3**: toda restauración de un dump o del PITR debe reaplicar los borrados posteriores (cuentas, turnos y consentimientos) antes de volver a producción. El hallazgo H-RAMA-004 del gate 003 lo exigía con la condición C5 (reaplicación de lápidas). **No verificado que 022 lo cumpla.** Es condición previa al despliegue de E, no a la firma.

---

## 4. Borrado del historial al perder el acceso a la mascota — APROBADO CON CONDICIONES

**Recomendación: borrar de inmediato.** El historial del Asistente tiene como finalidad la conversación sobre una mascota concreta. Si el usuario ya no tiene acceso a esa mascota, la finalidad desaparece, y conservar 30 días datos clínicos de una mascota ajena no tiene justificación. El coste es bajo porque el patrón ya existe en D6-17 (opción A) y REQ-ESC6-025.

**Condiciones**:
- **C4.1**: en la misma transacción que pierde el acceso se borran las filas `ai_assistant_turns` de `(user_id, pet_id)`. Los casos son: salida o expulsión del hogar (REQ-HOUSE2-002), pérdida de la titularidad o del Propietario Legal, eliminación de la mascota y transferencia si existe.
- **C4.2**: la regla se escribe como requisito propio y con prueba en PG y SQLite.
- **C4.3** (solo si Neo rechaza el borrado inmediato): el aviso debe decir que el historial de una mascota que deja de ser tuya se borra en el plazo de retención, y `/rama` lo registra como excepción aceptada.

---

## 5. Sugerencias ya enviadas tras el retiro — APROBADO CON CONDICIONES

**Dictamen**: conservar el texto de las sugerencias hasta 12 meses es admisible si el usuario lo sabe en el momento del retiro. Pero el vector (`embedding`) y el título generado son derivados producidos por IA. Tras el retiro no deben seguir tratándose con IA.

Además, hay dos huecos en lo escrito. `REQ-IAD22-023` y la confirmación de retiro de `ai-notice-unified.md` §2 no mencionan las sugerencias. Y ningún contrato leído (`suggestions` 0.6.0) da al propio usuario una forma de borrar una sugerencia suya.

**Condiciones**:
- **C5.1**: el retiro anula `embedding` y título generado de los grupos donde el usuario tenga sugerencias, con la misma regla que REQ-SUG22-012. Los grupos conservan texto y `public_title`.
- **C5.2**: la confirmación de retiro y el aviso §1 dicen: «Tus sugerencias ya enviadas se conservan hasta 12 meses, salvo que las borres o elimines tu cuenta».
- **C5.3**: el usuario puede borrar sus propias sugerencias. Si no existe la operación, `/architect` la añade (derecho de supresión). **[Pendiente de confirmación en el contrato `suggestions`]**.
- **C5.4**: la base jurídica de la conservación tras el retiro pasa a J3.

---

## 6. Auditoría sin texto — APROBADO CON CONDICIONES (menor)

**Verificado en diseño**:
- `ai_usage` (`data-model.md`, sección E): columnas `scope`, `subject_key` (`user_id`, `ASSISTANT`/`SUGGESTIONS`/`VET`, o vacía), `day`, `kind`, `count`, `cost_micros`. No hay columna de texto. `subject_key` es un identificador, no un dato del contenido, y se borra con la cuenta (INV-022-009).
- INV-022-012 prohíbe el texto en auditoría, `ai_usage`, logs y web storage. El contrato `ai-assistant` 0.4.0 lo repite.
- Las auditorías de sugerencias (`suggestions` 0.2.0 y 0.3.0) registran acción, recuentos y `scope`, sin texto, título, autor ni correo.

**Huecos**: ningún contrato define una acción de auditoría para el uso del asistente. La garantía descansa en la prohibición, sin prueba ni fila en la matriz.

**Condiciones**:
- **C6.1**: prueba de canario (texto centinela de pregunta, respuesta y sugerencia) que compruebe su ausencia en `admin_audit_entries` y en `ai_usage`, en PG y SQLite.
- **C6.2**: añadir a la matriz de `data-model.md` una fila de auditoría de IA: qué se registra (acción, identificador, sin texto).

---

## 7. Retiro: borrado, purga de Escenas y plazo ≤ 24 h — APROBADO CON CONDICIONES

**Coherencia con D6-17**: la coherencia de fondo existe, pero la referencia es errónea. D6-17 (opción A) regula la salida de un miembro. La purga al retirar el consentimiento está en **REQ-ESC6-025**: purga inmediata con `media_deletion_queue`, sin periodo de gracia. `REQ-IAD22-023` y `ai-notice-unified.md` §2 citan D6-17 para el retiro; deben citar REQ-ESC6-025.

**Plazo ≤ 24 h**:
- Turnos: el borrado debe hacerse en la misma transacción del retiro, no en el barrido diario de ≤ 24 h.
- Imágenes de Escenas: `media_deletion_queue` se ejecuta en el ciclo `argos-maintenance` cada 15 minutos (`scheduler.tf`, verificado por `/link` en H-08). El plazo típico es de 15 minutos y el máximo ≤ 24 h, que cumple.

**Incoherencia detectada**: EDGE-022-020 dice que «Escenas sigue si conserva el consentimiento de escena de 006». Pero `REQ-IAD22-023` y INV-022-014 dicen que el retiro «revoca todo». Si el retiro no revoca el consentimiento de 006, el usuario retira «todo» y las Escenas siguen funcionando. Eso contradice la retirada del consentimiento.

**Condiciones**:
- **C7.1**: el retiro en «Mi perfil» también fija `revokedAt` en los `SceneConsent` del usuario (`HOUSEHOLD_PHOTO` y `PET_PHOTOS`). EDGE-022-020 se reescribe en consecuencia.
- **C7.2**: `REQ-IAD22-023` y la confirmación de retiro citan REQ-ESC6-025, no D6-17.
- **C7.3**: la confirmación de retiro nombra lo que se borra (turnos del Asistente e imágenes de Escenas) y lo que se conserva (sugerencias, según C5.2). Y dice si la fila de `ai_consents` se conserva (J3).

---

## Condiciones consolidadas

| Id | Condición | Responsable |
|---|---|---|
| J1..J5 | Revisión jurídica (base legal, datos sensibles, conservación tras retiro, aviso a existentes, acceso) | Abogado, a instancia de Neo |
| C2.1..C2.4 | Control de acceso a turnos, canario en logs, verificación de cifrado en reposo, condición de revisión | Architect (texto), Keymaker (prueba) |
| C3.1..C3.3 | Nota exacta de copias, retirar la línea actual, reaplicación de borrados tras restauración | Architect (texto), Link (procedimiento) |
| C4.1..C4.3 | Borrado de turnos al perder acceso a la mascota | Architect (REQ), Neo (decisión) |
| C5.1..C5.4 | Anular vector y título al retirar, texto de confirmación, borrado propio de sugerencias | Architect, Neo |
| C6.1..C6.2 | Prueba de canario en auditoría y `ai_usage`; fila de matriz | Keymaker, Architect |
| C7.1..C7.3 | Revocar 006 en el retiro, referencia a REQ-ESC6-025, confirmación explícita | Architect, Neo |

Todas las condiciones son de texto de specs o de pruebas. Ninguna requiere cambios de código antes de la firma, salvo C2.2, C3.3 y C6.1, que son pruebas para la implementación de T3435.

## Estado de la tarea

- T3432 no se marca. El techo de un agente es `REVIEW` y la marca es de Neo.
- No se tocaron specs, contratos, `src/` ni `tasks.md`. No hubo commit ni push.
