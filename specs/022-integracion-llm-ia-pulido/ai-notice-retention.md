# T3281 — Aviso de proveedor, matriz de retención y pantalla de consentimiento (APROBADO por Neo; H-08 CERRADO con datos de Neon 2026-12-08)

- **Estado**: `APPROVED por Neo (Nivel 2), 2026-12-07` — las 8 decisiones de §5 resueltas (ver §5). **H-08 CERRADO el 2026-12-08** con los datos reales verificados por Neo en la consola de Neon (`argos-project`, `aws-us-east-2`) y por `/link` en GCP (ver §3.2). Proveedor único: Vertex AI. **Nota de región (orden de Neo 2026-12-09, Nivel 2): `global` de Google Cloud, no `us-central1`** (Neo verificó 200 OK de `gemini-3.1-flash-lite` y `gemini-3.5-flash-lite` en `global`; `us-central1` devolvió 404); el endpoint `global` NO ofrece garantía de residencia regional y el texto legal (Política de Privacidad §12) lo dice. Antes: `us-central1` (orden de Neo 2026-12-08, Opción A; D22-14/15, NFR-022-006). **Condición previa para encender en producción: revisión jurídica del texto D22-15 (`global`, sin residencia); no bloquea el uso local.** T3281 NO se marca `[x]`: la marca Neo tras revisar. Autor: `/architect`, 2026-12-07. Revisión de `/rama`: junto con H-08.
- Feature 022 · Bloque E · Consumen este texto: T3270 (UI del chat), T3279 (Manada), T3315 (sugerencias, F), T3316 (retención).
- Fuentes: `spec.md` (D22-08, D22-14, D22-15, D22-16, INV-022-008/009/010, NFR-022-006), `data-model.md`, `claude/merovingian-022-T3203-cita.md` (consultada 2026-12-07), `claude/rama-022-T3205-revalidacion.md`, prototipo `claude/prototipos/022-27-asistente-ficha.html` (texto de `/sati`, ya aprobado, «aviso» de la ficha).
- **Pendientes abiertos (marcados en el texto)**: **H-08 CERRADO 2026-12-08** (copias de BD, registros y exportación del usuario). **N-5 CERRADO** por Neo (Neon `aws-us-east-2`, Ohio, EE. UU.). Más los puntos «a confirmar» de INV-022-010.

---

## 1. Versionado

| Constante | Valor propuesto | Regla |
|---|---|---|
| `NOTICE_VERSION` (asistente, propósito `ASSISTANT`) | `assistant-1` (vigente; **propuesta `assistant-2`, ver §6.3**) | Precedente `SCENE_NOTICE_VERSION` (constante de código, no variable de entorno). Cambiar el texto, el proveedor o la región sube la versión e invalida consentimientos previos (se pide de nuevo). |
| `NOTICE_VERSION` (sugerencias, propósito `SUGGESTIONS`) | `suggestions-1` (vigente; **propuesta `suggestions-2`, ver §6.3**) | D22-16. Rechazarlo **no** impide enviar una sugerencia; solo desactiva la clasificación/agrupación con IA (F2). |
| Nota | El prototipo de `/sati` muestra «versión 1»: la UI debe mostrar el texto sin el identificador interno; `assistant-1` es la clave persistida en `ai_consents.notice_version`. | |

La versión **solo cambia** cuando se modifica la sección 2 (A o B) por un hecho nuevo confirmado (p. ej. cerrar un «a confirmar», N-5 o H-08). Un cambio de redacción sin cambio de significado lo decide Neo.

---

## 2. Texto del aviso de proveedor (aprobado por Neo, 2026-12-07)

Regla de redacción (INV-022-010; `/rama` N-4): el aviso **afirma solo lo confirmado** en la cita de T3203; lo no confirmado queda como `[A CONFIRMAR]` y **no se afirma** en el aviso (ver §2.3). Lenguaje llano, sin códigos internos, sin nombre de modelo.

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
> **Dónde se procesa y se guarda.** El procesamiento de la inteligencia artificial lo realiza Google en la ubicación «global» de Google Cloud, sin región ni país fijos. Tipi guarda sus propios datos en Estados Unidos (Ohio).
>
> **No sustituye al veterinario.** Las respuestas son orientativas.
>
> Puedes retirar tu consentimiento cuando quieras desde este mismo panel. Si el aviso cambia, te lo volveremos a pedir.
>
> [ Acepto y quiero preguntar ]

Notas de trazabilidad (no se muestran al usuario):
- «sin su nombre propio ni el tuyo»: el `ClinicalSummary` va sin identificadores (INV-022-001/002, D22-08). **Decisión 5 (Neo): se adopta el cuerpo ampliado de esta sección**, que reemplaza la fórmula corta del prototipo.
- «Tipi no ha dado ese permiso» es afirmación **propia de ARGOS**, no de Google; **autorizada por Neo (decisión 6, 2026-12-07)**.
- «Google (Vertex AI)»: nombra al proveedor; sin modelo ni versión (D22-10: el modelo es parámetro).
- «hasta 90 días»: clasificación del modelo **por exclusión** en la página de abuso (T3203 C2); si `/link` o Neo la contradicen, se reescribe y sube la versión.
- «us-central1»: **SUPERADO el 2026-12-09 (orden de Neo: se usa `global`; este texto ya no cita región).** Histórico: el aviso solo valía mientras el endpoint fuese regional `us-central1`; el endpoint `global` no ofrece garantía de residencia y **no debe usarse** si se cita residencia (T3203 C4; NFR-022-006). Si algún día se usara `global`, el aviso debe llevar otra versión (precedente `SCENE_GLOBAL_NOTICE_VERSION = '3-global'`; p. ej. `assistant-1-global`) y texto sin garantía de región.

### 2.B Sugerencias (`suggestions-1`) — variaciones sobre 2.A

Mismo bloque «Entrenamiento», «Registros del proveedor» y «Dónde se procesa y se guarda» (incluido el almacenamiento en Estados Unidos, Ohio, N-5 cerrado); sustituir:
- Qué sale: «Tipi envía **el texto de tu sugerencia** (sin tu nombre ni tu correo) a Google para clasificarla y agruparla con otras parecidas.»
- Qué guardamos: «Tipi **guarda tu sugerencia** (texto) y un vector numérico derivado de ella durante **12 meses** o hasta que elimines tu cuenta; luego se borra. El equipo de Tipi la ve **sin tu nombre ni tu correo**.» (D22-14, REQ-SUG22-012).
- Opcionalidad: «Si no aceptas, puedes enviar tu sugerencia igual; solo no se analizará con inteligencia artificial.» (D22-16).
- Sin frase «no sustituye al veterinario».
- Retiro del consentimiento: botón/opción en el propio panel de sugerencias (decisión 8).

### 2.3 Lo NO confirmado — no se afirma en el aviso (INV-022-010)

| Ref. | Punto | Estado | Qué ocurre con el aviso |
|---|---|---|---|
| i | Si el registro de abuso puede desactivarse o ARGOS está exenta | A confirmar (T3203, `/link`) | El aviso dice «puede registrar … hasta 90 días»; no promete que no se registre. |
| ii | Ubicación de la caché implícita | A confirmar | No se menciona; sin afirmación de «no se guarda». |
| iii | Flash-Lite 3.1 servible en `us-central1` con endpoint regional (contradicción modelo/ubicaciones) | A confirmar (prueba de solo lectura de `/link`, T3271) | Condición previa de T3275; si falla, cambia región y versión del aviso. |
| iv | *Embeddings* (D22-02) en `us-central1` | A confirmar | Solo afecta a 2.B: no se afirma región de los vectores hasta confirmar. |
| v | Cobertura de `roles/aiplatform.user` | A confirmar | Operativo, no del texto. |
| **N-5** | País y región donde Tipi guarda los datos (`suggestions`, `suggestion_groups`, `ai_consents`) | **CERRADO por Neo, 2026-12-07** | Neon `aws-us-east-2` (Ohio, EE. UU.), conforme a `specs/003-cloud-gcp/plan.md` (D-02). El aviso dice «Tipi guarda sus propios datos en Estados Unidos (Ohio)». Sin corchete pendiente. |
| **H-08** | Copias de BD, registros y exportación del usuario | **CERRADO por Neo, 2026-12-08** | Datos reales: Neon solo rama `production`, ventana PITR de 6 horas, sin snapshots ni exports programados; `dumps/` en GCS con retención de 14 días y `soft delete = 0 s`; Cloud Logging `_Default` de 30 días (verificado por `/link`). El aviso de copias (§3.2) ya no lleva corchetes `[H-08 PENDIENTE]`. |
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
| Proveedor (Google, Vertex AI) | preguntas/resúmenes enviados; registro de abuso | **hasta 90 días** en la ubicación `global` de Google Cloud (sin residencia regional) por el registro de abuso; ARGOS no controla su borrado; `[A CONFIRMAR]` si puede desactivarse y la caché | **No** (fuera del control de Tipi) | el derecho al olvido no alcanza a la copia del proveedor dentro de ese plazo | INV-022-010, T3203 C2; **N-4/H-05 abierto hasta cita completa** |
| **Copias de la base de datos (`pg_dump` en GCS, respaldos del proveedor de BD)** | puede contener los datos anteriores hasta rotar | `dumps/` en GCS: **14 días** (retención con `soft delete = 0 s`); Neon: solo la rama `production` con ventana de recuperación (PITR) de **6 horas**; sin ramas de respaldo, snapshots ni exportaciones programadas | **No directo**: se aplican los plazos anteriores | `dumps/` rota por la regla de retención del bucket; la ventana PITR de Neon expira sola | H-08 CERRADO 2026-12-08 |
| **Registros de la aplicación (Cloud Run / Cloud Logging)** | el diseño prohíbe texto de preguntas/respuestas y sugerencias en registros | Cloud Logging `_Default`: **30 días** (verificado por `/link`) | n/a si se cumple la prohibición | prueba de T3272 ya cubre el texto del asistente; falta para sugerencias | H-08 CERRADO 2026-12-08 |
| **Exportación de datos del usuario** (`POST /api/backup/export`, sobre `3.5.0`) | mascotas del usuario y sus 6 colecciones clínicas (`RECORD_MODULES`); **NO incluye sugerencias, consentimiento (`ai_consents`) ni contadores (`ai_usage`)** (orden de Neo, 2026-12-07) | n/a (descarga; sin plazo en servidor) | n/a | verificado en código: `backup-use-cases.ts:202-259` y `record-invariants.ts:222-273`; `grep` de `suggest\|assistant\|ai_usage\|ai_consent` en `backup-use-cases.ts`, `backup.routes.ts` y `domain/backup/*.ts` = 0 resultados (`claude/rama-022-H08-copias-logs.md` §2). Ampliarla exigiría nueva versión del sobre | H-08 (parte exportación CERRADA por orden de Neo) |

### 3.2 Texto de copias del aviso (aprobado por Neo; copias y registros con datos reales, H-08 CERRADO 2026-12-08)

> **Cuánto tiempo se conservan tus datos**
>
> - **Preguntas y respuestas del asistente:** no se guardan en Tipi. Solo guardamos cuántas preguntas haces por día, y ese contador se borra a los 35 días o cuando eliminas tu cuenta.
> - **Tu consentimiento:** se guarda mientras tengas cuenta y se borra al eliminarla. Puedes retirarlo cuando quieras desde este mismo panel.
> - **Tus sugerencias** (solo si las envías): se conservan 12 meses y se borran al cumplirse el plazo o cuando eliminas tu cuenta. Si una sugerencia ya se agrupó con otras, lo derivado de la tuya (el vector y el título automático) se elimina contigo; el grupo solo se mantiene mientras otras personas conserven sugerencias en él.
> - **En Google:** durante el procesamiento, Google puede conservar una copia técnica hasta 90 días con fines de detección de abusos, dentro de la misma región (regla de hasta 90 días de abuso, aprobada por Neo). Tipi no puede borrarla antes; no se usa para entrenar sus modelos sin permiso previo.
> - **Copias de seguridad:** «Las copias de respaldo que contienen tus datos se borran automáticamente a los 14 días.» (verificado en el bucket real por `/link`: retención de 14 días en `dumps/`, `soft delete = 0 s`).
- **Registros técnicos:** «Tipi conserva registros técnicos de funcionamiento durante 30 días. Los registros no contienen el texto de tus preguntas ni de tus sugerencias.» (verificado por `/link`: Cloud Logging `_Default` de 30 días). La segunda frase es afirmación de diseño (INV-022-004) y la redacción de `SENSITIVE_FIELDS` para rutas del asistente está sin revisar (V8).
- **Historial de recuperación de la base de datos (Neon):** «Para poder recuperar la base de datos ante un fallo, el proveedor de la base de datos conserva un historial de cambios de hasta 6 horas.» (verificado por Neo en la consola de Neon: solo existe la rama `production`, ventana PITR de 6 horas; sin snapshots ni exportaciones programadas. No se afirman otras copias).
- **Eliminar tu cuenta** borra tus sugerencias, tu consentimiento y tus contadores de uso en Tipi (la copia técnica del proveedor sigue el plazo de arriba).

- **Descarga de tus datos:** «La exportación que descargas desde tu cuenta incluye tus mascotas y sus registros. No incluye tus sugerencias, tu consentimiento ni tus contadores de uso.» (verificado en código; orden de Neo, 2026-12-07).

**Propuesta `DRAFT` de la Enmienda E1 (Architect 2026-12-09, condición C3.1 de `/rama` T3432; NO vigente: el texto aprobado de arriba rige hasta la firma de Neo en T3431 y su promoción en T3447).** Al promoverse la versión `ai-1`, la línea «Copias de seguridad» de arriba (y la frase equivalente del bloque legal §6.2, punto 7: «Las copias de respaldo que contienen tus datos se borran automáticamente a los 14 días») se **sustituyen** por esta nota exacta, porque la actual sugiere un plazo contado desde el borrado:

> **Copias de seguridad:** si borras tus preguntas o eliminas tu cuenta, el dato puede seguir en las copias de seguridad de la base de datos durante hasta 14 días después de ese borrado. El proveedor de la base de datos conserva además un historial de cambios de hasta 6 horas para poder recuperar la base ante un fallo. Transcurridos esos plazos, el dato ya no se conserva en Tipi ni en sus copias.

No puede quedar un «se borran solas» sin esta nota (C3.2). Las líneas de «Preguntas y respuestas del asistente: no se guardan» y «Tus sugerencias» de esta sección dejan de ser ciertas con la enmienda E1 y se reemplazan por los párrafos de `ai-notice-unified.md` §1. Toda restauración de una copia reaplica los borrados posteriores (C3.3, REQ-IAD22-026, T3454).

**Cierre de H-08 (orden de Neo, 2026-12-08):** los plazos de 14 días (`dumps/` en GCS), 30 días (Cloud Logging `_Default`) y 6 horas (PITR de Neon) quedan confirmados con datos reales y dejan de ser borrador. Sigue vigente: no usar «borrado total» ni «no guardamos copias»; no afirmar exportaciones, snapshots ni ramas de respaldo de Neon (no existen). La publicación en producción del driver real sigue condicionada por T3275 (acta de Neo y revisión jurídica D22-15).

### 3.3 Prueba local de la tarea (según tasks.md)

`grep` de cada tabla del data-model en la matriz: `ai_usage`, `ai_consents`, `suggestion_groups`, `suggestions`, `suggestion_operators` presentes (más asistente, proveedor, copias, registros y exportación). Revisión de `/rama`: pendiente (junto con H-08).

---

## 4. Pantalla de consentimiento (texto aprobado por `/sati` y por Neo)

Origen: `claude/prototipos/022-27-asistente-ficha.html`, escena 1 «Vacío con aviso de consentimiento» (prototipo firmado por Neo 2026-12-07, T3260). **Texto del prototipo, salvo el cuerpo ampliado de §2.A que lo reemplaza (decisión 5, aprobada)**:

| Elemento | Texto | Comportamiento |
|---|---|---|
| Encabezado | «Antes de empezar: aviso de privacidad» | `role=group` etiquetado; versión interna no visible. |
| Cuerpo (prototipo) | «Para responderte, Tipi envía un resumen clínico de la mascota a un proveedor externo de inteligencia artificial. El resumen no incluye tu nombre, tu correo ni datos de otras mascotas, y Tipi no guarda tus preguntas ni las respuestas.» | **Reemplazado por §2.A** (decisión 5 aprobada). |
| Retiro | «Puedes retirar tu consentimiento cuando quieras desde este mismo panel. Si el aviso cambia, te lo volveremos a pedir.» | **Decisión 8 (Neo)**: el retiro vive en el propio panel (botón/opción en la vista del asistente y en la de sugerencias). Implica operación de retiro (borrado de la fila de `ai_consents` del propósito) a cargo de T3268/T3270; el contrato `ai-assistant` 0.1.0 deberá cubrirla (a verificar por `/keymaker`/`/architect` al implementar). |
| Botón | «Acepto y quiero preguntar» | Al aceptar, foco al campo de pregunta; `POST /api/assistant/consent` con `noticeVersion = assistant-1`. |
| Vacío tras el aviso | «Aún no hay mensajes. Cuando aceptes el aviso, puedes empezar.» | Campo y «Enviar» inactivos con la razón visible: «Acepta el aviso de arriba para poder escribir.» |
| Aviso fijo | «No sustituye al veterinario» (siempre visible sobre el chat) | REQ-IAD22-006. |
| Enlace | «Cuánto tiempo se conservan tus datos» → texto de §3.2 | Desplegable o enlace; no figura en el prototipo. |

Para sugerencias (T3315): mismo patrón, aviso §2.B, botón «Acepto» y alternativa «No, enviar sin análisis con IA» (D22-16).

---

## 5. Decisiones de Neo (Nivel 2, 2026-12-07) — resueltas

1. `assistant-1` y `suggestions-1`: **aprobadas**.
2. Texto de §2.A y §2.B: **aprobado** con lo confirmado y «a confirmar» marcado.
3. Matriz §3.1 y texto de copias §3.2: **aprobados**, incluida la regla de hasta 90 días de abuso.
4. **N-5**: **CERRADO** — Neon `aws-us-east-2` (Ohio, EE. UU.), conforme a `specs/003-cloud-gcp/plan.md`. Prohibido publicar con `[N-5 PENDIENTE]`.
5. Cuerpo ampliado (§2.A): **adoptado**.
6. «Tipi no ha dado ese permiso»: **autorizada**.
7. **H-08**: **CERRADO 2026-12-08** con datos reales de Neon (PITR 6 h), GCS `dumps/` (14 d) y Cloud Logging `_Default` (30 d); exportación cerrada el 2026-12-07.
8. Retiro del consentimiento: **en el propio panel** (botón/opción en asistente y sugerencias).

Cierre: este documento **no** cierra T3281 (`[ ]` hasta que Neo la marque tras revisar); INV-022-010 sigue «parcialmente confirmado».

---

## 6. Pulido UX del aviso (#27, #34) — `DRAFT` propuesto por `/architect`, 2026-12-08, por orden literal de Neo; firma Neo

Orden: el aviso en pantalla se reduce a **1–2 líneas claras** con enlace a Términos y Condiciones / Política de Privacidad; el detalle técnico se traslada a un bloque legal del mismo documento. Los §2 a §4 quedan como **texto fuente completo**; al aprobarse este §6, la pantalla muestra §6.1 y el contenido de §2.A/2.B/3.2 pasa a ser el texto para las páginas legales (§6.2). Solo se afirma lo verificado: Vertex AI `us-central1` único, Neon `aws-us-east-2` con PITR 6 h, `dumps/` en GCS 14 d, Cloud Logging `_Default` 30 d, hasta 90 d de registro de abuso del proveedor (regla aprobada).

### 6.1 Texto en pantalla (sustituye al cuerpo largo de §2.A/§2.B en la UI)

| Aviso | Texto (2 líneas) | Enlace |
|---|---|---|
| Asistente (`assistant-2`) | «Para responderte, Tipi envía un resumen clínico de tu mascota, sin nombres, a Google (Vertex AI) y no guarda tus preguntas ni las respuestas.» / «Es orientativo y no sustituye al veterinario. Más detalle en los **Términos y Condiciones** y la **Política de Privacidad**.» | «Términos y Condiciones» → `/terminos`; «Política de Privacidad» → `/privacidad` (rutas existentes; abren en pestaña nueva para no perder el consentimiento en curso) |
| Sugerencias (`suggestions-2`) | «Para clasificar tu sugerencia, Tipi envía su texto, sin tu nombre ni tu correo, a Google (Vertex AI), y la guarda para el equipo de Tipi.» / «Si no aceptas, puedes enviarla igual; solo no se analiza con IA. Más detalle en los **Términos y Condiciones** y la **Política de Privacidad**.» | igual |

Se conservan sin cambio los controles ya aprobados: encabezado «Antes de empezar: aviso de privacidad» (asistente), botones de aceptar/alternativa y la opción de retirar el consentimiento en el panel (decisión 8). La pantalla **no** contiene «vector», «12 meses», «14 días», «30 días», «6 horas» ni «descarga»; el desplegable «Cuánto tiempo se conservan tus datos» (§3.2) deja de estar en la pantalla y pasa a las páginas legales. Verificación a cargo de `/keymaker`/`/oracle`: `grep -n "vector\|12 meses"` sobre `assistant-view.ts`, `suggestions-view.ts` y `SuggestionsScreen.tsx` debe dar 0 en los textos mostrados (hoy dan resultados: `assistant-view.ts:41` y `suggestions-view.ts:87`; tarea de implementación pendiente, no tocada aquí).

### 6.2 Bloque para Términos y Condiciones / Política de Privacidad (texto legal; no se muestra en la pantalla de consentimiento)

> **Inteligencia artificial: tratamiento y conservación de datos**
>
> 1. **Proveedor y lugar.** El procesamiento de inteligencia artificial lo realiza Google (Vertex AI) en la ubicación «global» de Google Cloud, en la que el procesamiento no queda fijado a una región ni a un país; puede realizarse en Estados Unidos u otros países donde Google opera, lo que supone una transferencia internacional. Tipi guarda sus propios datos en Estados Unidos (Ohio).
> 2. **Asistente.** Se envía un resumen clínico de la mascota sin su nombre propio ni el tuyo, sin tu correo ni datos de otras mascotas. Tipi no guarda tus preguntas ni las respuestas; solo cuenta cuántas preguntas haces por día, y ese contador se borra a los 35 días o cuando eliminas tu cuenta.
> 3. **Sugerencias.** Se guarda el texto de tu sugerencia y un vector numérico derivado de ella durante 12 meses o hasta que elimines tu cuenta; luego se borra. El equipo de Tipi la ve sin tu nombre ni tu correo. Si se agrupó con otras, lo derivado de la tuya (el vector y el título automático) se elimina contigo; el grupo solo se mantiene mientras otras personas conserven sugerencias en él.
> 4. **Entrenamiento.** Según la documentación oficial de Google Cloud, Google no usa estos datos para entrenar ni ajustar sus modelos sin permiso previo; Tipi no ha dado ese permiso.
> 5. **Registros del proveedor.** Google puede registrar preguntas y respuestas para detectar abusos y conservarlas hasta 90 días en la ubicación donde se procesan. Tipi no puede borrarlas antes.
> 6. **Consentimiento.** Se guarda mientras tengas cuenta y se borra al eliminarla; puedes retirarlo cuando quieras desde el panel. Si el aviso cambia, te lo volveremos a pedir.
> 7. **Copias y registros de Tipi.** Las copias de respaldo que contienen tus datos se borran automáticamente a los 14 días. Tipi conserva registros técnicos de funcionamiento durante 30 días, sin el texto de tus preguntas ni de tus sugerencias. Para poder recuperar la base de datos ante un fallo, el proveedor de la base de datos conserva un historial de cambios de hasta 6 horas.
> 8. **Eliminar tu cuenta** borra tus sugerencias, tu consentimiento y tus contadores de uso en Tipi (la copia técnica del proveedor sigue el plazo del punto 5).
> 9. **Descarga de tus datos.** La exportación que descargas desde tu cuenta incluye tus mascotas y sus registros; no incluye tus sugerencias, tu consentimiento ni tus contadores de uso.

Ubicación: este bloque es la fuente; se implementa como sección en `src/presentation/web/content/legal/privacy-content.ts` (y la referencia de uso en `terms-content.ts`), tarea de `/keymaker` (no se toca `src/` aquí). Reglas de redacción heredadas: no usar «borrado total» ni «no guardamos copias»; no afirmar exportaciones, snapshots ni ramas de respaldo de Neon; los textos de §3.2 siguen siendo la fuente de cada plazo. Revisión jurídica D22-15 pendiente (condición previa de T3275).

### 6.3 Versión propuesta: subir a `assistant-2` y `suggestions-2` (decisión de Neo)

- **Propuesta:** sí subir. Motivo: la regla de §1 exige subir la versión al cambiar el texto aprobado, y aquí no es solo redacción: el contenido que el usuario ve al consentir deja de enumerar plazos, vector y copias y los remite a páginas legales; el consentimiento previo se dio sobre el texto largo.
- **Costo de subir: prácticamente nulo hoy.** El asistente nace apagado (`ai.owner.enabled = false`) y el driver real está condicionado a T3275 (no publicado); no hay consentimientos de uso real que invalidar (solo los de pruebas con driver `fake`; no verificado en la base de producción: confirmar con una consulta de solo lectura a `ai_consents` si Neo lo exige).
- **Alternativa (si Neo prefiere mantener):** conservar `assistant-1`/`suggestions-1`, aceptable solo si se confirma que `ai_consents` está vacía en producción y se declara el cambio como «redacción sin cambio de significado» (§1, lo decide Neo). No recomendada: deja el historial de consentimientos ambiguo sobre qué texto se aceptó.
- Efecto en código (a cargo de `/keymaker`, no aquí): `ASSISTANT_NOTICE_VERSION`, `SUGGESTIONS_NOTICE_VERSION` y las pruebas que los fijan.

