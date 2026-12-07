# T3281 — Aviso de proveedor, matriz de retención y pantalla de consentimiento (BORRADOR)

- **Estado**: `DRAFT` — **borrador pendiente de Neo**. No firma nada; no cambia estados normativos; T3281 NO se marca `[x]`. Autor: `/architect`, 2026-12-07. Revisión de `/rama` pendiente.
- Feature 022 · Bloque E · Consumen este texto: T3270 (UI del chat), T3279 (Manada), T3315 (sugerencias, F), T3316 (retención).
- Fuentes: `spec.md` (D22-08, D22-14, D22-15, D22-16, INV-022-008/009/010, NFR-022-006), `data-model.md`, `claude/merovingian-022-T3203-cita.md` (consultada 2026-12-07), `claude/rama-022-T3205-revalidacion.md`, prototipo `claude/prototipos/022-27-asistente-ficha.html` (texto de `/sati`, ya aprobado, «aviso» de la ficha).
- **Pendientes abiertos (marcados en el texto)**: **N-5** (país/región donde se guardan los datos) y **H-08** (copias de BD, registros y exportación del usuario). Más los puntos «a confirmar» de INV-022-010.

---

## 1. Versionado

| Constante | Valor propuesto | Regla |
|---|---|---|
| `NOTICE_VERSION` (asistente, propósito `ASSISTANT`) | `assistant-1` | Precedente `SCENE_NOTICE_VERSION` (constante de código, no variable de entorno). Cambiar el texto, el proveedor o la región sube la versión e invalida consentimientos previos (se pide de nuevo). |
| `NOTICE_VERSION` (sugerencias, propósito `SUGGESTIONS`) | `suggestions-1` | D22-16. Rechazarlo **no** impide enviar una sugerencia; solo desactiva la clasificación/agrupación con IA (F2). |
| Nota | El prototipo de `/sati` muestra «versión 1»: la UI debe mostrar el texto sin el identificador interno; `assistant-1` es la clave persistida en `ai_consents.notice_version`. | |

La versión **solo cambia** cuando se modifica la sección 2 (A o B) por un hecho nuevo confirmado (p. ej. cerrar un «a confirmar», N-5 o H-08). Un cambio de redacción sin cambio de significado lo decide Neo.

---

## 2. Texto del aviso de proveedor (borrador)

Regla de redacción (INV-022-010; `/rama` N-4): el aviso **afirma solo lo confirmado** en la cita de T3203; lo no confirmado queda como `[A CONFIRMAR]` en este borrador y **no se publica** hasta cerrarse (ver §2.3). Lenguaje llano, sin códigos internos, sin nombre de modelo.

### 2.A Asistente (`assistant-1`) — cuerpo del aviso

> **Antes de empezar: aviso de privacidad**
>
> Para responderte, Tipi envía un resumen clínico de la mascota (sin su nombre propio ni el tuyo) a un proveedor externo de inteligencia artificial, Google (Vertex AI). El resumen no incluye tu nombre, tu correo ni datos de otras mascotas.
>
> **Qué guardamos.** Tipi no guarda tus preguntas ni las respuestas: solo cuenta cuántas preguntas haces cada día.
>
> **Entrenamiento.** Según la documentación oficial de Google Cloud, Google no usa estos datos para entrenar ni ajustar sus modelos sin tu permiso previo ni el de Tipi. Tipi no ha dado ese permiso.
>
> **Registros del proveedor.** Google puede registrar las preguntas y respuestas para detectar abusos y conservarlas hasta 90 días en la misma región donde se procesan.
>
> **Dónde se procesa.** En Estados Unidos (región us-central1, Iowa). `[N-5 PENDIENTE: dónde se guardan los datos de Tipi — ver §2.3]`
>
> **No sustituye al veterinario.** Las respuestas son orientativas.
>
> Puedes retirar tu consentimiento cuando quieras desde tu cuenta. Si el aviso cambia, te lo volveremos a pedir.
>
> [ Acepto y quiero preguntar ]

Notas de trazabilidad (no se muestran al usuario):
- «sin su nombre propio ni el tuyo»: el `ClinicalSummary` va sin identificadores (INV-022-001/002, D22-08). Si la UI prefiere la fórmula aprobada de `/sati` («un resumen clínico de la mascota … no incluye tu nombre, tu correo ni datos de otras mascotas»), se conserva esa y se omite el paréntesis; Neo elige (decisión 5).
- «Tipi no ha dado ese permiso» es afirmación **propia de ARGOS**, no de Google; basta con que Neo la autorice (decisión 6); si no, se elimina la frase y queda solo la cláusula de la fuente.
- «Google (Vertex AI)»: nombra al proveedor; sin modelo ni versión (D22-10: el modelo es parámetro).
- «hasta 90 días»: clasificación del modelo **por exclusión** en la página de abuso (T3203 C2); si `/link` o Neo la contradicen, se reescribe y sube la versión.
- «us-central1»: **con la nota del endpoint global** — el aviso solo vale mientras el endpoint sea regional `us-central1`; el endpoint `global` no ofrece garantía de residencia y **no debe usarse** si se cita residencia (T3203 C4; NFR-022-006). Si algún día se usara `global`, el aviso debe llevar otra versión (precedente `SCENE_GLOBAL_NOTICE_VERSION = '3-global'`; p. ej. `assistant-1-global`) y texto sin garantía de región.

### 2.B Sugerencias (`suggestions-1`) — variaciones sobre 2.A

Mismo bloque «Entrenamiento», «Registros del proveedor», «Dónde se procesa» y `[N-5]`; sustituir:
- Qué sale: «Tipi envía **el texto de tu sugerencia** (sin tu nombre ni tu correo) a Google para clasificarla y agruparla con otras parecidas.»
- Qué guardamos: «Tipi **guarda tu sugerencia** (texto) y un vector numérico derivado de ella durante **12 meses** o hasta que elimines tu cuenta; luego se borra. El equipo de Tipi la ve **sin tu nombre ni tu correo**.» (D22-14, REQ-SUG22-012).
- Opcionalidad: «Si no aceptas, puedes enviar tu sugerencia igual; solo no se analizará con inteligencia artificial.» (D22-16).
- Sin frase «no sustituye al veterinario».

### 2.3 Lo NO confirmado — no se afirma en el aviso (INV-022-010)

| Ref. | Punto | Estado | Qué ocurre con el aviso |
|---|---|---|---|
| i | Si el registro de abuso puede desactivarse o ARGOS está exenta | A confirmar (T3203, `/link`) | El aviso dice «puede registrar … hasta 90 días»; no promete que no se registre. |
| ii | Ubicación de la caché implícita | A confirmar | No se menciona; sin afirmación de «no se guarda». |
| iii | Flash-Lite 3.1 servible en `us-central1` con endpoint regional (contradicción modelo/ubicaciones) | A confirmar (prueba de solo lectura de `/link`, T3271) | Condición previa de T3275; si falla, cambia región y versión del aviso. |
| iv | *Embeddings* (D22-02) en `us-central1` | A confirmar | Solo afecta a 2.B: no se afirma región de los vectores hasta confirmar. |
| v | Cobertura de `roles/aiplatform.user` | A confirmar | Operativo, no del texto. |
| **N-5** | **País y región donde Tipi guarda los datos** (`suggestions`, `suggestion_groups`, `ai_consents`) | **PENDIENTE (abierto)** | Referencia no reverificada: Neon `aws-us-east-2` (Ohio, EE. UU.) según `specs/003-cloud-gcp/plan.md` (D-02). Hasta confirmación de Neo/`/link`, la línea queda `[N-5 PENDIENTE]`; **no se publica el aviso con el corchete**. Propuesta de texto cuando se confirme: «Tipi guarda tus datos en Estados Unidos (…).» |
| **H-08** | Copias de BD, registros y exportación del usuario | **PENDIENTE (abierto)** | Ver §3, filas marcadas. El aviso de copias (§3.2) lleva la línea `[H-08 PENDIENTE]`. |
| Jurídico | Revisión de transferencia internacional (D22-15) | Pendiente; condición previa de T3275 | No bloquea el borrador ni el driver `fake`. |

---

## 3. Matriz de retención por tabla (D22-14; deriva de `data-model.md`)

### 3.1 Matriz

| Tabla / dato | Contenido | Retención | Borrado con la cuenta | Mecanismo | Referencia |
|---|---|---|---|---|---|
| `ai_usage` scope `OWNER` (`kind` `CALL` y `REFUSAL`) | contadores por usuario y día; **nunca texto** | 35 días | **Sí, explícito** (sin FK) | borrado dentro de la transacción de baja de cuenta + barrido de 35 días | INV-022-004, INV-022-009, H-04/N-3 (filas `REFUSAL` incluidas) |
| `ai_usage` scope `GLOBAL` / `COST` | contadores y costo agregado, sin dato personal | 35 días | no aplica | barrido de 35 días | AD-22-10 |
| `ai_consents` | `notice_version`, `purpose`, `granted_at` | mientras exista la cuenta | **Sí** | FK `user_id` `ON DELETE CASCADE` (PG y SQLite) | H-03, INV-022-009 |
| `suggestions` | `body` (texto ≤ 1 000; dato personal indirecto) | **12 meses** desde `created_at`; constante `SUGGESTION_RETENTION_MONTHS = 12` (no es parámetro) | **Sí** | FK `ON DELETE CASCADE` + barrido diario de mantenimiento (plazo ≤ 24 h tras vencer) | REQ-SUG22-012, INV-022-008 |
| `suggestion_groups` | `embedding`, `title` (generado o recortado), `public_title`, estado | hasta quedarse sin autores | **Sí, si queda sin autores** | borrado del grupo; si continúa con otros autores, `embedding` y `title` se **anulan** al borrar cualquiera de sus sugerencias; «sin autores» incluye autores de grupos fusionados (recursivo); `merged_into` `ON DELETE SET NULL` | N-1, N-2, T3316 |
| `suggestion_operators` | nombre de presentación, mensaje, foto (texto de cara al usuario, no personas) | indefinida; sin dato personal | no aplica | gestión en `/admin` | data-model |
| Preguntas y respuestas del asistente | **no se persiste** (ni BD, ni web storage, ni registros) | 0 | no aplica | INV-022-004 | D22-08 |
| Proveedor (Google, Vertex AI) | preguntas/resúmenes enviados; registro de abuso | **hasta 90 días** en la misma región (`us-central1`) por el registro de abuso; ARGOS no controla su borrado; `[A CONFIRMAR]` si puede desactivarse y la caché | **No** (fuera del control de Tipi) | el derecho al olvido no alcanza a la copia del proveedor dentro de ese plazo | INV-022-010, T3203 C2; **N-4/H-05 abierto hasta cita completa** |
| **Copias de la base de datos (`pg_dump` en GCS, respaldos del proveedor de BD)** | puede contener los datos anteriores hasta rotar | **`[H-08 PENDIENTE]`** (plazo de rotación de `dumps/` y de los respaldos de Neon sin fijar para 022) | **`[H-08 PENDIENTE]`** | por definir (`/rama` + `/link`) | H-08 |
| **Registros de la aplicación (Cloud Run / Cloud Logging)** | el diseño prohíbe texto de preguntas/respuestas y sugerencias en registros | **`[H-08 PENDIENTE]`** plazo de registros | n/a si se cumple la prohibición | prueba de T3272 ya cubre el texto del asistente; falta para sugerencias | H-08 |
| **Exportación de datos del usuario** | si incluye `suggestions`/`ai_consents` | **`[H-08 PENDIENTE]`** (¿entran en la exportación?) | n/a | por definir | H-08 |

### 3.2 Texto de copias del aviso (para asistente y sugerencias)

> **Cuánto tiempo se conservan tus datos**
>
> - **Preguntas y respuestas del asistente:** no se guardan en Tipi. Solo guardamos cuántas preguntas haces por día, y ese contador se borra a los 35 días o cuando eliminas tu cuenta.
> - **Tu consentimiento:** se guarda mientras tengas cuenta y se borra al eliminarla. Puedes retirarlo cuando quieras.
> - **Tus sugerencias** (solo si las envías): se conservan 12 meses y se borran al cumplirse el plazo o cuando eliminas tu cuenta. Si una sugerencia ya se agrupó con otras, lo derivado de la tuya (el vector y el título automático) se elimina contigo; el grupo solo se mantiene mientras otras personas conserven sugerencias en él.
> - **En Google:** durante el procesamiento, Google puede conservar una copia técnica hasta 90 días con fines de detección de abusos, dentro de la misma región. Tipi no puede borrarla antes; no se usa para entrenar sus modelos sin permiso previo.
> - **Copias de seguridad:** `[H-08 PENDIENTE: «Las copias de seguridad que contengan estos datos se sobrescriben en un plazo de X días.»]`
> - **Eliminar tu cuenta** borra tus sugerencias, tu consentimiento y tus contadores de uso en Tipi (la copia técnica del proveedor sigue el plazo de arriba).

Condición: la frase de copias de seguridad **no se publica** hasta cerrar H-08; sin ella el aviso no debe afirmar que el borrado es total.

### 3.3 Prueba local de la tarea (según tasks.md)

`grep` de cada tabla del data-model en la matriz: `ai_usage`, `ai_consents`, `suggestion_groups`, `suggestions`, `suggestion_operators` presentes (más asistente, proveedor, copias, registros y exportación). Revisión de `/rama`: pendiente.

---

## 4. Pantalla de consentimiento (texto aprobado por `/sati`)

Origen: `claude/prototipos/022-27-asistente-ficha.html`, escena 1 «Vacío con aviso de consentimiento» (aprobada por `/sati`; la aprobación formal de Neo para T3270 sigue su curso). **Texto del prototipo, sin cambios**, salvo el cuerpo ampliado de §2.A que **reemplaza** la línea del proveedor cuando Neo apruebe esta enmienda:

| Elemento | Texto | Comportamiento |
|---|---|---|
| Encabezado | «Antes de empezar: aviso de privacidad» | `role=group` etiquetado; versión interna no visible. |
| Cuerpo (prototipo) | «Para responderte, Tipi envía un resumen clínico de la mascota a un proveedor externo de inteligencia artificial. El resumen no incluye tu nombre, tu correo ni datos de otras mascotas, y Tipi no guarda tus preguntas ni las respuestas.» | Sustituible por §2.A (más detalle) — decisión 5. |
| Retiro | «Puedes retirar tu consentimiento cuando quieras desde tu cuenta. Si el aviso cambia, te lo volveremos a pedir.» | Retiro: `[A DEFINIR por T3270/T3268]` si el retiro vive en la cuenta o en el propio panel (la ruta de consentimiento del contrato `ai-assistant` 0.1.0 ya expone `GET/POST`; el borrado/retiro no está en este borrador). |
| Botón | «Acepto y quiero preguntar» | Al aceptar, foco al campo de pregunta; `POST /api/assistant/consent` con `noticeVersion = assistant-1`. |
| Vacío tras el aviso | «Aún no hay mensajes. Cuando aceptes el aviso, puedes empezar.» | Campo y «Enviar» inactivos con la razón visible: «Acepta el aviso de arriba para poder escribir.» |
| Aviso fijo | «No sustituye al veterinario» (siempre visible sobre el chat) | REQ-IAD22-006. |
| Enlace | «Cuánto tiempo se conservan tus datos» → texto de §3.2 | Desplegable o enlace; no figura en el prototipo. |

Para sugerencias (T3315): mismo patrón, aviso §2.B, botón «Acepto» y alternativa «No, enviar sin análisis con IA» (D22-16).

---

## 5. Decisiones que necesita Neo (Nivel 2)

1. Aprobar `assistant-1` y `suggestions-1` como identificadores de versión.
2. Aprobar el texto de §2.A y §2.B tal como está, o ajustarlo.
3. Aprobar la matriz §3.1 y el texto de copias §3.2 (en particular «Google … hasta 90 días» con clasificación por exclusión).
4. **N-5**: confirmar país/región de almacenamiento (¿Neon `aws-us-east-2`?) para reemplazar `[N-5 PENDIENTE]`.
5. Mantener la fórmula corta de `/sati` o adoptar el cuerpo ampliado (§2.A).
6. Autorizar la frase «Tipi no ha dado ese permiso» (afirmación propia de ARGOS).
7. **H-08**: fijar plazo de rotación de copias y registros y si la exportación incluye estos datos (puede delegar en `/rama` + `/link`).
8. Dónde vive el retiro del consentimiento (cuenta o panel).

Cierre: este documento **no** firma ni cierra T3281; N-5 y H-08 siguen abiertos; INV-022-010 sigue «parcialmente confirmado».
