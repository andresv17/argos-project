# Aviso unificado de IA `ai-1` — texto de diseño `APPROVED` (Architect 2026-12-09, decisiones D22-17, D22-18 y D22-19 de Neo; **aprobado por Neo (Nivel 2) 2026-12-09 como diseño; NO publicado: no vigente en producción hasta resolver J1–J5 (T3453)**)

- **Condición previa de publicación (D22-21, dirección de Neo 2026-12-09, igual que D22-15)**: las preguntas jurídicas **J1–J5** de `/rama` (acta `claude/acta-022-T3432-rama.md`) deben resolverse con revisión jurídica **antes de habilitar las funciones de IA al público en producción**. **No bloquean desarrollo, pruebas locales ni cuentas de desarrollo.** Hasta entonces este texto se marca «pendiente de revisión jurídica» y no se publica en producción (T3453).
- **Casilla única (dirección de Neo, D22-19)**: UNA sola casilla general para Escenas, Asistente y Sugerencias; el detalle de cada función se desarrolla en **Términos y Condiciones** y en la **Política de Privacidad** (§1 es el resumen en pantalla; el texto fuente completo pasa a esas páginas legales con T3447/T3441).
- **Estado**: diseño `APPROVED` (Neo, Nivel 2, 2026-12-09, T3431); texto publicado aún sin cambiar. Hasta la promoción de T3447 y J1–J5 rigen `assistant-1` y `suggestions-1` de `ai-notice-retention.md` (`APPROVED`, intacto). Este documento propone la versión **`ai-1`** (propósito `AI`, contrato `ai-consent` 0.1.0).
- **Por qué sube la versión**: el texto vigente del asistente afirma «Tipi no guarda tus preguntas ni las respuestas» y el de sugerencias «puedes enviar tu sugerencia igual»; ambos dejan de ser ciertos (D22-17, D22-18). Un cambio material invalida los consentimientos previos (regla de §1 de `ai-notice-retention.md`): los consentimientos antiguos del asistente y de sugerencias no se reutilizan.
- Regla de redacción heredada (INV-022-010): solo se afirma lo confirmado; lenguaje llano, sin códigos internos ni nombre de modelo. Lo no confirmado de `ai-notice-retention.md` §2.3 se mantiene como está.

## 1. Cuerpo del aviso (registro y aviso único para usuarios existentes)

> **Funciones de inteligencia artificial de Tipi**
>
> Si lo aceptas, podrás usar tres funciones que usan inteligencia artificial de un proveedor externo, Google (Vertex AI): **Escenas**, el **Asistente IA** y las **Sugerencias**.
>
> **Qué sale hacia Google.** Para el Asistente, un resumen clínico de la mascota (sin su nombre propio ni el tuyo) y tu pregunta. Para Sugerencias, el texto de tu sugerencia (sin tu nombre ni tu correo). Para Escenas, lo que ya describe el aviso de Escenas. Nunca tu nombre, tu correo ni datos de otras mascotas.
>
> **Qué guardamos de tus preguntas al Asistente.** Tipi guarda en sus servidores tus preguntas y las respuestas del Asistente, separadas por mascota, para que veas la conversación cuando vuelvas. Se conservan hasta **[N] mensajes** o **[D] días**, lo que se cumpla primero, y luego se borran solas. También se borran cuando retiras este consentimiento, eliminas tu cuenta **o dejas de tener acceso a esa mascota** (por ejemplo, si sales del hogar o te quitan el acceso, o la mascota se elimina o se transfiere: en ese momento se borra la conversación de esa mascota), y puedes borrarlas tú cuando quieras. Se guardan en Tipi, no en tu navegador. [N] y [D] se muestran con los valores vigentes de `/admin` (defecto 10 y 30).
>
> **Qué guardamos de tus sugerencias.** Tipi guarda tu sugerencia y un vector numérico derivado durante **12 meses** o hasta que elimines tu cuenta. El equipo la ve sin tu nombre ni tu correo. Si retiras tu consentimiento, tus sugerencias ya enviadas se conservan hasta 12 meses, salvo que las borres o elimines tu cuenta; lo que la IA derivó de ellas (el vector y el título automático) se elimina. Puedes borrar tus sugerencias cuando quieras.
>
> **Copias de seguridad:** si borras tus preguntas o eliminas tu cuenta, el dato puede seguir en las copias de seguridad de la base de datos durante hasta 14 días después de ese borrado. El proveedor de la base de datos conserva además un historial de cambios de hasta 6 horas para poder recuperar la base ante un fallo. Transcurridos esos plazos, el dato ya no se conserva en Tipi ni en sus copias.
>
> **Entrenamiento, registros del proveedor y dónde se procesa**: mismos párrafos aprobados de `ai-notice-retention.md` §2.A («Entrenamiento», «Registros del proveedor», «Dónde se procesa y se guarda»).
>
> **No sustituye al veterinario.** Las respuestas del Asistente son orientativas.
>
> **Es opcional.** Si no aceptas, el resto de Tipi funciona igual; las tres funciones de IA quedarán desactivadas. Puedes activarlas o retirar tu consentimiento cuando quieras en **Mi perfil › Inteligencia artificial**. Si el aviso cambia, te lo volveremos a pedir.
>
> [ ] Acepto las funciones de IA (Escenas, Asistente y Sugerencias) — *casilla propia, sin marcar de antemano, separada de los Términos y Condiciones*

## 2. Dónde se muestra

- **Registro** (correo y primer acceso con Google): casilla clara con el texto «Acepto activar las funciones de IA de Tipi (Escenas, Asistente y Sugerencias) (opcional)» y enlace «Ver aviso». No marcarla **no** impide registrarse.
- **Usuarios existentes sin consentimiento**: **un solo** aviso/enlace no bloqueante (banner o enlace en el portal) que abre este mismo aviso con el botón «Acepto». Las pantallas de Escenas, Asistente y Sugerencias ya no muestran avisos propios: solo explican que falta activar la IA y enlazan a ese aviso único.
- **Mi perfil › Inteligencia artificial**: estado (activas / desactivadas, fecha), botón «Activar», botón «Retirar mi consentimiento» (con la confirmación de abajo) y enlace «Cuánto tiempo se conservan tus datos». **Se quitan** los botones de retiro de Escenas, Asistente y Sugerencias.

**Confirmación de retiro (texto propuesto, C5.2, C7.3):**

> **Vas a retirar tu consentimiento de IA.** Al confirmar: (1) se **borran** tus preguntas y respuestas del Asistente, de todas tus mascotas; (2) se **borran** las imágenes que Escenas generó para ti y se desactiva Escenas; (3) se **elimina** lo que la IA derivó de tus sugerencias (el vector y el título automático). **Se conserva** el texto de tus sugerencias ya enviadas hasta 12 meses, salvo que las borres o elimines tu cuenta, y la fecha en que retiraste el consentimiento, mientras tengas cuenta [conservación de la fecha sujeta a J3]. Las copias de seguridad pueden conservar los datos borrados hasta 14 días; el historial de recuperación de la base, hasta 6 horas. Para volver a usar las funciones de IA tendrás que aceptar de nuevo.

Referencias técnicas del retiro: purga de imágenes por REQ-ESC6-025 (no D6-17); se revoca también el consentimiento de escena de 006 (C7.1).

## 3. Texto de Sugerencias sin consentimiento (reemplaza el aviso y `SUGGESTIONS_NOTICE_LEGAL_LEAD`)

- Caja de texto y «Enviar» **deshabilitadas** con la razón visible: «Para enviar una sugerencia necesitas activar las funciones de IA. Tus sugerencias se clasifican y agrupan con inteligencia artificial para que el equipo las atienda mejor.» y botón/enlace «Activar funciones de IA» (abre el aviso único).
- `SUGGESTIONS_NOTICE_LEGAL_LEAD` (antes, vigente: «Si no aceptas, puedes enviarla igual; solo no se analiza con IA. Más detalle en los») → (nuevo, propuesto): «Las sugerencias se clasifican y agrupan con inteligencia artificial, por eso necesitas activar las funciones de IA. Más detalle en los». El texto «No, enviar sin análisis con IA» de `ai-notice-retention.md` (§2.3, T3315) **desaparece**.

## 4. Actualización propuesta de la matriz de retención (se promueve a `data-model.md` y `ai-notice-retention.md` §3.1 con la firma)

| Tabla | Dato | Retención | Borrado con la cuenta | Mecanismo |
|---|---|---|---|---|
| `ai_assistant_turns` (nueva) | texto de pregunta y respuesta del asistente del dueño, por usuario y mascota | **N turnos o D días, lo primero** (defecto 10 y 30; `/admin`) | sí (`ON DELETE CASCADE` + borrado explícito probado) | purga al insertar + lectura que no sirve vencidos + barrido diario (≤ 24 h) + borrado al retirar el consentimiento + borrado por mascota (cascade) + borrado a petición |
| Copias de la BD (`dumps/`) y PITR | pueden contener `ai_assistant_turns` | 14 días (`dumps/`) y 6 h (PITR) | no directo; rota por plazo | sin cambio; **`/rama` debe declararlo en el aviso o aceptarlo** |
| `ai_consents` | versión, propósito `AI` y fecha | mientras exista la cuenta | sí | `ON DELETE CASCADE` |
| Auditoría de IA (`admin_audit_entries`, `ai_usage`) | acción, identificador y recuentos; **nunca texto** (INV-022-016) | según la tabla | sí (`subject_key` con la cuenta) | prueba de canario en PG y SQLite (T3450) |

Borrado del historial: además de lo anterior, **inmediato al perder el acceso a la mascota** (REQ-IAD22-024).

**Resultado de `/rama` (acta `claude/acta-022-T3432-rama.md`)**: puntos 2–7 APROBADOS CON CONDICIONES (incorporadas aquí: nota de copias en §1, borrado al perder acceso, sugerencias tras el retiro, confirmación de retiro); punto 1 REQUIERE REVISIÓN JURÍDICA = J1–J5, **condición previa de publicación en producción (D22-21), no bloqueo de firma ni de desarrollo**:
- **J1** finalidad específica con una sola casilla para tres funciones (Neo decidió una casilla; `/rama` recomienda tres); **J2** datos de salud en texto libre del Asistente; **J3** base para conservar sugerencias y la fecha de retiro tras el retiro; **J4** suficiencia del aviso único a usuarios existentes; **J5** derecho de acceso y exportación (la exportación 3.5.0 no incluye historial, sugerencias ni consentimiento).

Preguntas originales para **`/rama`** (ya respondidas por el acta): (1) base legal del consentimiento único para tres finalidades en un acto; (2) texto libre con posibles datos de salud de la mascota o personales del dueño en `ai_assistant_turns` (¿cifrado de columna?, ¿acceso de soporte?); (3) borrado del historial al perder el acceso a la mascota; (4) copias de seguridad (arriba); (5) sugerencias ya enviadas al retirar el consentimiento (propuesta: se conservan hasta 12 meses); (6) el registro de auditoría **no** guarda texto (ya incluido en los contratos).
